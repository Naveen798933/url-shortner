import { html, css, appJs } from './assets.mjs';

const CODE = /^[a-z0-9_-]{1,64}$/;
const RESERVED = new Set(['api','healthz','preview','favicon','robots','index','assets','admin','login','report','stats','app','style','www']);
const MAX_BODY = 8192;
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
const DEFAULT_CODE_LENGTH = 5;
const MIN_CODE_LENGTH = 4;
function serviceOrigins(env, url){
  const canonical = new URL(env.PUBLIC_ORIGIN || url.origin).origin;
  return {canonical, allowed: new Set([canonical, url.origin, ...(env.LEGACY_ORIGIN ? [new URL(env.LEGACY_ORIGIN).origin] : [])])};
}
const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"
};
function respond(body, status=200, extra={}) { return new Response(body,{status,headers:{...headers,...extra}}); }
function json(body,status=200,extra={}){return respond(JSON.stringify(body),status,{'Content-Type':'application/json; charset=utf-8',...extra});}
function fail(message,status=400,extra={}){return json({error:message},status,extra);}
function validCode(value){return CODE.test(value)&&!RESERVED.has(value);}
function normalizeDestination(value,origins){
  if(typeof value!=='string'||value.trim().length===0||value.length>2000)return null;
  try{
    const u=new URL(value.trim());
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.href.length>2000)return null;
    const h=u.hostname.toLowerCase().replace(/\.$/,'');
    // Only public DNS names: do not create links to local names or literal IP addresses.
    if([...origins].some(origin=>new URL(origin).hostname.toLowerCase()===h)||!h.includes('.')||h.startsWith('[')||/^\d+(\.\d+){3}$/.test(h)||/(^|\.)(localhost|local|internal|test|invalid|example|onion|lan|home|arpa)$/.test(h))return null;
    return u.href;
  }catch{return null;}
}
async function readJson(request){
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))throw new Error('Send application/json.');
  if(Number(request.headers.get('Content-Length')||0)>MAX_BODY)throw new Error('Request is too large.');
  const reader=request.body?.getReader();if(!reader)throw new Error('Request body is required.');
  const decoder=new TextDecoder();let size=0;let data='';
  try{
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();throw new Error('Request is too large.');}data+=decoder.decode(value,{stream:true});}
    data+=decoder.decode();
    const parsed=JSON.parse(data);
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('Send a JSON object.');
    return parsed;
  }finally{reader.releaseLock();}
}
function generateCode(length){
  // Rejection sampling avoids modulo bias.
  let code='';
  while(code.length<length){
    for(const n of crypto.getRandomValues(new Uint8Array(16))){
      if(n<252)code+=ALPHABET[n%36];
      if(code.length===length)return code;
    }
  }
}
function record(row,origin){const shortUrl=origin+'/'+row.code;return {urlCode:row.code,longUrl:row.long_url,shortUrl,charactersSaved:row.long_url.length-shortUrl.length,clicks:row.clicks,createdAt:row.created_at,lastClickedAt:row.last_clicked_at};}
async function shorten(req,env,url,service){
  const origin=req.headers.get('Origin');
  if(origin&&origin!==url.origin)return fail('Cross-origin creation is not allowed.',403);
  const key=req.headers.get('CF-Connecting-IP')||'unknown';
  if(!env.CREATE_LIMITER)return fail('Link creation is temporarily unavailable.',503);
  const {success}=await env.CREATE_LIMITER.limit({key});
  if(!success)return fail('Too many requests. Try again in one minute.',429,{'Retry-After':'60'});
  let payload;try{payload=await readJson(req);}catch(e){return fail(e.message==='Request is too large.'?e.message:'Enter a valid JSON request.',e.message==='Request is too large.'?413:400);}
  const longUrl=normalizeDestination(payload.longUrl,service.allowed);
  if(!longUrl)return fail('Enter a valid public HTTP or HTTPS URL (max 2,000 characters). Local addresses, IP addresses, credentials and recursive links are not allowed.');
  const alias=payload.customAlias;
  if(alias!==undefined&&typeof alias!=='string')return fail('Custom alias must be text.');
  const custom=(alias||'').trim().toLowerCase();
  if(custom&&!validCode(custom))return fail('Use 1–64 letters, numbers, underscores or hyphens; reserved aliases are not available.');
  const maxCodeLength=longUrl.length-service.canonical.length-2;
  if(custom && custom.length>maxCodeLength)return fail('That alias would make the short link as long as or longer than the original. Pick a shorter alias or leave it blank.',422);
  if(!custom && maxCodeLength<MIN_CODE_LENGTH)return fail('This URL is already too short to reduce with our free domain. Paste a longer URL or use a very short custom alias.',422);
  const codeLength=Math.min(DEFAULT_CODE_LENGTH,maxCodeLength);
  for(let n=0;n<12;n++){
    const code=custom||generateCode(codeLength);
    if(!validCode(code))continue;
    const row=await env.DB.prepare('INSERT INTO links (code,long_url) VALUES (?,?) ON CONFLICT(code) DO NOTHING RETURNING code,long_url,clicks,created_at,last_clicked_at').bind(code,longUrl).first();
    if(row)return json(record(row,service.canonical),201);
    if(custom)return fail('This alias is already in use. Choose another.',409);
  }
  return fail('Unable to allocate a new code. Try again.',503);
}
async function handle(request,env){
  const url=new URL(request.url),path=url.pathname,method=request.method;
  const service=serviceOrigins(env,url);
  if(path==='/healthz'&&method==='GET'){
    await env.DB.prepare('SELECT code FROM links LIMIT 1').all();
    return json({ready:true,database:'D1'});
  }
  if(path==='/'||path==='/index.html'){
    if(!['GET','HEAD'].includes(method))return fail('Method not allowed.',405,{Allow:'GET, HEAD'});
    return respond(method==='HEAD'?null:html.replace('PUBLIC_ORIGIN_PLACEHOLDER',service.canonical).replace('LEGACY_ORIGIN_PLACEHOLDER',env.LEGACY_ORIGIN||url.origin),200,{'Content-Type':'text/html; charset=utf-8'});
  }
  if(path==='/style.css'||path==='/app.js'){
    if(!['GET','HEAD'].includes(method))return fail('Method not allowed.',405,{Allow:'GET, HEAD'});
    return respond(method==='HEAD'?null:path==='/style.css'?css:appJs,200,{'Content-Type':path==='/style.css'?'text/css; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'public, max-age=300'});
  }
  if(path==='/robots.txt')return respond('User-agent: *\nDisallow: /\n',200,{'Content-Type':'text/plain; charset=utf-8'});
  if(path==='/favicon.ico')return respond(null,204);
  if(path==='/api/url/shorten')return method==='POST'?await shorten(request,env,url,service):fail('Method not allowed.',405,{Allow:'POST'});
  const stats=path.match(/^\/api\/url\/stats\/([a-zA-Z0-9_-]{1,64})$/);
  if(stats){
    if(method!=='GET')return fail('Method not allowed.',405,{Allow:'GET'});
    const code=stats[1].toLowerCase();
    if(!validCode(code))return fail('Link not found.',404);
    const row=await env.DB.prepare('SELECT code,long_url,clicks,created_at,last_clicked_at FROM links WHERE code=?').bind(code).first();
    return row?json(record(row,service.canonical)):fail('Link not found.',404);
  }
  const route=path.match(/^\/([a-zA-Z0-9_-]{1,64})\/?$/);
  if(route&&validCode(route[1].toLowerCase())){
    if(!['GET','HEAD'].includes(method))return fail('Method not allowed.',405,{Allow:'GET, HEAD'});
    const code=route[1].toLowerCase();
    const query=method==='HEAD'?'SELECT long_url FROM links WHERE code=?':"UPDATE links SET clicks=clicks+1,last_clicked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE code=? RETURNING long_url";
    const row=await env.DB.prepare(query).bind(code).first();
    if(!row)return fail('Short link not found.',404);
    // Revalidate stored destination; never fetch it or proxy remote content.
    if(!normalizeDestination(row.long_url,service.allowed))return fail('This destination is unavailable.',410);
    return respond(null,302,{Location:row.long_url});
  }
  return fail('Not found.',404);
}
export default {async fetch(request,env){
  try{return await handle(request,env);}
  catch(error){console.error(JSON.stringify({event:'shortener_request_error',type:error?.name||'Error'}));return fail('Service temporarily unavailable. Please try again.',503);}
}};
