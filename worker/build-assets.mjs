import {readFile,writeFile} from 'node:fs/promises';
const assets = [['html','index.html'],['css','style.css'],['appJs','app.js']];
const output = await Promise.all(assets.map(async ([name,file])=>'export const '+name+' = '+JSON.stringify(await readFile(new URL('./web/'+file,import.meta.url),'utf8'))+';'));
await writeFile(new URL('./assets.mjs',import.meta.url),'// Generated from worker/web files by worker/build-assets.mjs\n'+output.join('\n')+'\n');
