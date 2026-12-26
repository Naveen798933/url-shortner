import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import worker from './index.mjs';
const dir=mkdtempSync(join(tmpdir(),'linklite-'));
const file=join(dir,'links.db');
let db=new DatabaseSync(file);
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
let allowed=true;
const env={
  PUBLIC_ORIGIN:'https://nvln.pages.dev',
  LEGACY_ORIGIN:'https://linklite.test',
  DB:{prepare(sql){let params=[];const stmt=db.prepare(sql);const query={bind(...v){params=v;return query},async first(){return stmt.get(...params)??null},async all(){return {results:stmt.all(...params)}}};return query;}},
  CREATE_LIMITER:{async limit(){return {success:allowed}}}
};
const fetch=(path,options)=>worker.fetch(new Request('https://linklite.test'+path,options),env);
const post=(payload,header={})=>fetch('/api/url/shorten',{method:'POST',headers:{'Content-Type':'application/json',...header},body:JSON.stringify(payload)});
const result=async(path,status=200,options)=>{const res=await fetch(path,options);assert.equal(res.status,status,path);return res;};
const stats=async code=>await(await result('/api/url/stats/'+code)).json();
try{
  assert.deepEqual(await(await result('/healthz')).json(),{ready:true,database:'D1'});
  assert.match(await(await result('/')).text(),/Create a short link/);
  assert.match(await(await result('/app.js')).text(),/shorten-form/);
  const bad=['javascript:alert(1)','https://localhost/','http://127.0.0.1/','https://user:pass@example.com','https://linklite.test/test','https://nvln.pages.dev/test'];
  for(const longUrl of bad)assert.equal((await post({longUrl})).status,400);
  for(const customAlias of ['api','my link','a/'.repeat(33)])assert.equal((await post({longUrl:'https://example.com/',customAlias})).status,400);
  assert.equal((await post({longUrl:'https://example.com/'},{Origin:'https://other.com'})).status,403);
  assert.equal((await fetch('/api/url/shorten',{method:'POST',headers:{'Content-Type':'application/json'},body:'not json'})).status,400);
  assert.equal((await post({longUrl:'https://example.com/',extra:'a'.repeat(9000)})).status,413);
  const created=await post({longUrl:'https://example.com/path/to/a/longer/page?test=1',customAlias:'Portfolio'});
  assert.equal(created.status,201);
  const {urlCode,shortUrl,clicks}=await created.json();
  assert.equal(urlCode,'portfolio');assert.equal(shortUrl,'https://nvln.pages.dev/portfolio');assert.equal(clicks,0);
  assert.equal((await post({longUrl:'https://example.com/path/to/a/longer/page',customAlias:'PORTFOLIO'})).status,409);
  assert.equal((await post({longUrl:'https://example.com/'})).status,422);
  assert.equal((await post({longUrl:'https://example.com/abc',customAlias:'very-long-custom-alias'})).status,422);
  const generated=await post({longUrl:'https://github.com/Naveen798933'});assert.equal(generated.status,201);const item=await generated.json();assert.match(item.urlCode,/^[a-z0-9]{5}$/);assert.ok(item.shortUrl.length<item.longUrl.length);assert.equal(item.charactersSaved,item.longUrl.length-item.shortUrl.length);
  const shortDomainRequest=await worker.fetch(new Request('https://nvln.pages.dev/'+item.urlCode),env);assert.equal(shortDomainRequest.status,302);assert.equal(shortDomainRequest.headers.get('Location'),'https://github.com/Naveen798933');
  assert.equal((await result('/portfolio',302,{method:'HEAD'})).headers.get('Location'),'https://example.com/path/to/a/longer/page?test=1');
  assert.equal((await stats('portfolio')).clicks,0);
  const redirected=await result('/PORTFOLIO',302);
  assert.equal(redirected.headers.get('Location'),'https://example.com/path/to/a/longer/page?test=1');assert.equal(redirected.headers.get('Cache-Control'),'no-store');
  assert.equal((await stats('portfolio')).clicks,1);
  const redirects=await Promise.all(Array.from({length:30},()=>fetch('/portfolio')));
  assert.ok(redirects.every(r=>r.status===302));assert.equal((await stats('portfolio')).clicks,31);
  db.close();db=new DatabaseSync(file);assert.equal((await stats('portfolio')).clicks,31);assert.ok((await stats('portfolio')).lastClickedAt);
  await result('/nonexistent',404);await result('/api/url/stats/nonexistent',404);await result('/api/url/shorten',405);
  allowed=false;assert.equal((await post({longUrl:'https://example.com/'})).status,429);
  console.log('PASS: health, frontend, URL validation, alias validation, JSON/body limits, origin validation, custom/random codes, conflict, HEAD, redirects, atomic increments, persisted data after DB reopen, 404/405 and rate limit.');
}finally{db.close();rmSync(dir,{recursive:true,force:true});}
