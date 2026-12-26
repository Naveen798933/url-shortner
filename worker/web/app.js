'use strict';
const $=id=>document.getElementById(id);
let currentCode='',busy=false;
const publicOrigin=document.body.dataset.publicOrigin||location.origin;
const knownOrigins=new Set([publicOrigin,document.body.dataset.legacyOrigin,location.origin]);
function message(id,text,error=false){const el=$(id);el.textContent=text;el.classList.toggle('error',error);}
function show(record){
  currentCode=record.urlCode;$('stats-code').value=record.shortUrl;$('short-url').href=record.shortUrl;$('short-url').textContent=record.shortUrl;
  $('destination').textContent=record.longUrl;$('clicks-count').textContent=new Intl.NumberFormat().format(record.clicks);
  $('created-at').textContent=new Date(record.createdAt).toLocaleString();$('last-clicked').textContent=record.lastClickedAt?new Date(record.lastClickedAt).toLocaleString():'Not yet';
  const saved=record.charactersSaved??(record.longUrl.length-record.shortUrl.length);
  $('savings').textContent=saved>0?`${saved} characters saved · ${Math.round(saved/record.longUrl.length*100)}% shorter`: 'Existing link · original URL is shorter';
  $('result').hidden=false;
}
async function api(path,options={}){
  const response=await fetch(path,{...options,cache:'no-store'});
  let data;try{data=await response.json();}catch{throw new Error('Service is unavailable. Try again later.');}
  if(!response.ok)throw new Error(data.error||'Something went wrong.');return data;
}
function codeFrom(input){
  const value=input.trim();let code=value;
  if(value.includes('://')){const url=new URL(value);if(!knownOrigins.has(url.origin))throw new Error('Use a link created on this service.');code=url.pathname.replace(/^\/|\/$/g,'');}
  code=code.toLowerCase();if(!/^[a-z0-9_-]{1,64}$/.test(code))throw new Error('Enter a short URL or valid alias.');return code;
}
function working(state){busy=state;['submit-btn','stats-btn','refresh-btn','copy-btn'].forEach(id=>$(id).disabled=state);}
$('origin-prefix').textContent=new URL(publicOrigin).host+'/';
function lengthPreview(){
  const input=$('long-url').value.trim(),alias=$('custom-alias').value.trim();
  if(!input){$('length-preview').textContent='';return;}
  try{
    const long=new URL(input).href.length;
    const budget=long-publicOrigin.length-2, length=alias.length||Math.min(5,Math.max(4,budget));
    const short=publicOrigin.length+1+length;
    $('length-preview').textContent=short<long?long+' → '+short+' characters · save '+(long-short)+' or more': 'This destination is too short for the selected alias.';
  }catch{$('length-preview').textContent='';}
}
$('long-url').addEventListener('input',lengthPreview);$('custom-alias').addEventListener('input',lengthPreview);
$('shorten-form').addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;working(true);message('create-status','Creating link…');message('stats-status','');
  try{const longUrl=$('long-url').value.trim(),customAlias=$('custom-alias').value.trim();const data=await api('/api/url/shorten',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({longUrl,customAlias})});show(data);message('create-status','Your short link is ready to share.');}
  catch(e){message('create-status',e.message,true);}finally{working(false);}
});
async function lookup(input){if(busy)return;working(true);message('stats-status','Loading analytics…');try{const code=codeFrom(input);const data=await api('/api/url/stats/'+encodeURIComponent(code));show(data);message('stats-status','Analytics updated.');}catch(e){message('stats-status',e.message,true);}finally{working(false);}}
$('stats-form').addEventListener('submit',event=>{event.preventDefault();lookup($('stats-code').value);});
$('refresh-btn').addEventListener('click',()=>{if(currentCode)lookup(currentCode);});
$('copy-btn').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('short-url').href);message('stats-status','Short link copied.');}catch{message('stats-status','Clipboard unavailable: select the displayed link to copy it.',true);}});
