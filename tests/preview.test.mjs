import test from 'node:test';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {mkdtemp,rm} from 'node:fs/promises';import os from 'node:os';import {buildWiki} from '../build.mjs';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
test('HTTP entrypoint serves separate articles, assets, search and proper 404',async(t)=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'carrot-wiki-http-'));await buildWiki({outDir:dir});t.after(()=>rm(dir,{recursive:true,force:true}));
 const child=spawn(process.execPath,['preview.mjs'],{cwd:root,env:{...process.env,WIKI_PORT:'0',WIKI_DIST_DIR:dir},stdio:['ignore','pipe','pipe']});
 t.after(()=>child.kill());const origin=await new Promise((resolve,reject)=>{let text='';const timer=setTimeout(()=>reject(new Error('preview timeout')),5000);child.stdout.on('data',bytes=>{text+=bytes;const match=text.match(/http:\/\/127\.0\.0\.1:(\d+)\/wiki/);if(match){clearTimeout(timer);resolve('http://127.0.0.1:'+match[1])}});child.on('error',e=>{clearTimeout(timer);reject(e)});child.on('exit',code=>{clearTimeout(timer);reject(new Error('preview exit '+code))})});
 const page=await fetch(origin+'/wiki/mods/voicechat');assert.equal(page.status,200);assert.match(await page.text(),/VoiceChat/);
 const css=await fetch(origin+'/wiki/assets/wiki.css');assert.equal(css.status,200);assert.match(css.headers.get('content-type'),/text\/css/);
 const data=await fetch(origin+'/wiki/search-index.json');assert.equal(data.status,200);assert.ok((await data.json()).some(x=>x.slug==='rules'));
 const missing=await fetch(origin+'/wiki/unrecognized');assert.equal(missing.status,404);assert.match(await missing.text(),/404/);
 const internal=await fetch(origin+'/../content/rules.md');assert.equal(internal.status,404);
});

