import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,symlink} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createWikiStore,renderMarkdown,validateSlug} from '../adapter.mjs';
import {buildWiki} from '../build.mjs';
async function temp(t){const dir=await mkdtemp(path.join(os.tmpdir(),'carrot-wiki-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir}
test('nested slug and traversal validation',()=>{
 assert.equal(validateSlug('mods/voicechat'),'mods/voicechat');
 for(const s of ['', '../rules', '/rules', 'mods/../../x','mods//x','mods\\rules','rules.md','%2e%2e/test','mods/con','assets','index','404','x?y']) assert.throws(()=>validateSlug(s),{status:400});
});
test('local store seeds content, saves revision and history without publishing',async(t)=>{
 const root=await temp(t); const store=createWikiStore({dataDir:path.join(root,'content'),github:null});
 const list=await store.listPages(); assert.ok(list.some(x=>x.slug==='rules')); assert.ok(list.some(x=>x.slug==='mods/voicechat'));
 const old=await store.getPage('rules'); assert.ok(old.revision); assert.ok(old.markdownEn);
 const next=await store.savePage('rules',{...old,titleRu:'Новые правила',markdownRu:'# Правила\nТест.'},{actorId:'owner'});
 assert.notEqual(next.revision,old.revision); assert.equal((await store.getPage('rules')).titleRu,'Новые правила');
 assert.match(await readFile(path.join(root,'content','rules.md'),'utf8'),/Тест/);
 assert.match(await readFile(path.join(root,'history','rules',old.revision+'.md'),'utf8'),/carrot:ru/);
 await assert.rejects(store.savePage('rules',{...old,titleRu:'Повтор'}),{status:409});
 await assert.rejects(store.getPage('../bad'),{status:400});
});
test('new nested page, field limits and marker injection',async(t)=>{
 const root=await temp(t); const store=createWikiStore({dataDir:path.join(root,'content'),github:null});
 assert.equal(await store.getPage('mods/new-one'),null);
 const next=await store.savePage('mods/new-one',{titleRu:'Мод',titleEn:'Mod',markdownRu:'Текст',markdownEn:'Text'});
 assert.equal(next.slug,'mods/new-one');
 await assert.rejects(store.savePage('bad',{titleRu:'A',titleEn:'B',markdownRu:'<!-- carrot:en -->',markdownEn:'text'}),{status:400});
 await assert.rejects(store.savePage('bad',{titleRu:'A',titleEn:'B',markdownRu:'x'.repeat(150001),markdownEn:'text'}),{status:400});
});
test('sanitizer prevents XSS, preserves Markdown and legitimate links',()=>{
 const html=renderMarkdown('# A\n\n<script>alert(1)</script>\n\n[bad](javascript:alert) [okay](https://www.example.com/)\n\n- **good**\n- `code`\n\n```js\n<img src=x onerror=alert(1)>\n```');
 assert.match(html,/<h1>A<\/h1>/); assert.match(html,/&lt;script&gt;/); assert.doesNotMatch(html,/<script|href="javascript|<img/);
 assert.match(html,/<a href="https:\/\/www.example.com\//); assert.match(html,/<strong>good<\/strong>/); assert.match(html,/<code>code<\/code>/); assert.match(html,/<ul>/);
});
test('configured remote revision conflict fails before local save',async(t)=>{
 const root=await temp(t); const hits=[];
 const mocked=async(url,opts={})=>{hits.push({url,method:opts.method||'GET'});return new Response(JSON.stringify({sha:'remote',encoding:'base64',content:Buffer.from('different').toString('base64')}),{status:200})};
 const store=createWikiStore({dataDir:path.join(root,'content'),github:{repo:'owner/wiki',token:'fake-local-test'},fetchImpl:mocked});
 const old=await store.getPage('rules');
 await assert.rejects(store.savePage('rules',{...old,titleRu:'Edit'}),{status:409});
 assert.deepEqual(hits.map(x=>x.method),['GET']); assert.equal((await store.getPage('rules')).revision,old.revision);
});
test('configured mock GitHub commit sends one canonical markdown file',async(t)=>{
 const root=await temp(t); const hits=[]; let oldText;
 const mocked=async(url,opts={})=>{
  hits.push({url,method:opts.method||'GET',body:opts.body});
  if(!opts.method||opts.method==='GET')return new Response(JSON.stringify({sha:'remote',encoding:'base64',content:Buffer.from(oldText).toString('base64')}),{status:200});
  return new Response(JSON.stringify({commit:{sha:'test-commit'}}),{status:200});
 };
 const store=createWikiStore({dataDir:path.join(root,'content'),github:{repo:'owner/wiki',token:'fake-local-test'},fetchImpl:mocked});
 const old=await store.getPage('rules');oldText=await readFile(path.join(root,'content','rules.md'),'utf8');
 const page=await store.savePage('rules',{...old,markdownRu:'**новое**'});
 assert.deepEqual(hits.map(x=>x.method),['GET','PUT']); assert.equal(JSON.parse(hits[1].body).sha,'remote'); assert.match(Buffer.from(JSON.parse(hits[1].body).content,'base64').toString(),/новое/);
 assert.equal((await store.getPage('rules')).revision,page.revision);
});
test('static build outputs canonical paths, RU EN content, 404 and search index',async(t)=>{
 const root=await temp(t); const out=path.join(root,'out'); await buildWiki({outDir:out});
 const article=await readFile(path.join(out,'wiki','rules','index.html'),'utf8');
 assert.match(article,/data-title-ru="[^"]+"/); assert.match(article,/data-title-en="[^"]+"/); assert.match(article,/lang="ru"/); assert.match(article,/lang="en"/); assert.match(article,/https:\/\/mc-carrot.party\/wiki\/rules/);
 assert.match(await readFile(path.join(out,'wiki','index.html'),'utf8'),/data-wiki-search/);
 assert.ok(JSON.parse(await readFile(path.join(out,'wiki','search-index.json'),'utf8')).some(x=>x.slug==='mods/voicechat'));
 assert.match(await readFile(path.join(out,'404.html'),'utf8'),/404/);
 assert.ok((await readFile(path.join(out,'wiki','mods','emotecraft','index.html'),'utf8')).length>100);
});


test('existing page update requires current revision, not just an omitted revision',async(t)=>{const root=await temp(t);const store=createWikiStore({dataDir:path.join(root,'content'),github:null});const old=await store.getPage('rules');const {revision,...fields}=old;await assert.rejects(store.savePage('rules',{...fields,titleRu:'Missing revision'}),{status:409})});


test('configured remote deleted article is not silently recreated',async(t)=>{const root=await temp(t);const calls=[];const store=createWikiStore({dataDir:path.join(root,'content'),github:{repo:'owner/wiki',token:'fake-local-test'},fetchImpl:async(url,opts={})=>{calls.push(opts.method||'GET');return new Response('{}',{status:404})}});const old=await store.getPage('rules');await assert.rejects(store.savePage('rules',{...old,titleRu:'Edit'}),{status:409});assert.deepEqual(calls,['GET']);});



test('new editor category appears in browse navigation and own route',async(t)=>{const root=await temp(t);const content=path.join(root,'content');const store=createWikiStore({dataDir:content,github:null});await store.savePage('guides/first-build',{titleRu:'Первая постройка',titleEn:'First build',markdownRu:'Тест',markdownEn:'Test'});const out=path.join(root,'out');await buildWiki({outDir:out,dataDir:content});const index=await readFile(path.join(out,'wiki','index.html'),'utf8');assert.match(index,/href="\/wiki\/guides\/first-build"/);assert.match(await readFile(path.join(out,'wiki','guides','first-build','index.html'),'utf8'),/First build/);});



test('wiki media is content addressed, raster only, and portable to static build',async(t)=>{
 const root=await temp(t);const dir=path.join(root,'content');const store=createWikiStore({dataDir:dir,github:null});
 const png=Buffer.from('89504e470d0a1a0a00000000','hex');const result=await store.saveMedia({bytes:png,type:'image/png'});
 assert.match(result.url,/^\/wiki\/assets\/uploads\/[a-f0-9]{64}\.png$/);
 assert.deepEqual((await store.getMedia(result.name)).bytes,png);
 assert.equal((await store.saveMedia({bytes:png,type:'image/png'})).name,result.name);
 await assert.rejects(store.saveMedia({bytes:Buffer.from('<svg>'),type:'image/svg+xml'}),{status:415});
 await assert.rejects(store.getMedia('../x.png'),{status:404});
 const out=path.join(root,'dist');await buildWiki({outDir:out,dataDir:dir});
 assert.deepEqual(await readFile(path.join(out,'wiki/assets/uploads',result.name)),png);
});
test('GitHub edit link targets the actual source of each Wiki article',async(t)=>{
 const root=await temp(t),out=path.join(root,'out');await buildWiki({outDir:out});
 const nested=await readFile(path.join(out,'wiki','mods','voxy','index.html'),'utf8');
 assert.match(nested,/https:\/\/github\.com\/mamasunod-a11y\/mamasunod-a11y\.github\.io\/edit\/main\/content\/mods\/voxy\.md/);
 assert.match(nested,/Редактировать на GitHub/);
 const intro=await readFile(path.join(out,'wiki','index.html'),'utf8');
 assert.match(intro,/edit\/main\/build\.mjs/);
});
test('all Wiki pages include Carrot footer navigation and notice',async(t)=>{
 const root=await temp(t),out=path.join(root,'out');await buildWiki({outDir:out});
 const page=await readFile(path.join(out,'wiki','rules','index.html'),'utf8');
 assert.match(page,/<footer class="site-footer">/);assert.match(page,/href="\/wiki\/docs\/privacy\/"/);
 assert.match(page,/footer-wordmark/);assert.match(page,/https:\/\/discord\.gg\/CcySMkuZnk/);
 assert.match(page,/wiki-footer\.css/);assert.ok((await readFile(path.join(out,'wiki','assets','wiki-footer.css'),'utf8')).includes('45vw'));
});