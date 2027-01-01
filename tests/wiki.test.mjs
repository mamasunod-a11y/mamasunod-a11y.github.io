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
 for(const s of ['', '../rules', '/rules', 'mods/../../x','mods//x','mods\\rules','rules.mdx','%2e%2e/test','mods/con','assets','index','404','x?y']) assert.throws(()=>validateSlug(s),{status:400});
});
test('local store seeds content, saves revision and history without publishing',async(t)=>{
 const root=await temp(t); const store=createWikiStore({dataDir:path.join(root,'content'),github:null});
 const list=await store.listPages(); assert.ok(list.some(x=>x.slug==='rules')); assert.ok(list.some(x=>x.slug==='mods/voicechat'));
 const old=await store.getPage('rules'); assert.ok(old.revision); assert.ok(old.markdownEn);
 const next=await store.savePage('rules',{...old,titleRu:'Новые правила',markdownRu:'# Правила\nТест.'},{actorId:'owner'});
 assert.notEqual(next.revision,old.revision); assert.equal((await store.getPage('rules')).titleRu,'Новые правила');
 assert.match(await readFile(path.join(root,'content','rules.mdx'),'utf8'),/Тест/);
 assert.match(await readFile(path.join(root,'history','rules',old.revision+'.mdx'),'utf8'),/carrot:ru/);
 await assert.rejects(store.savePage('rules',{...old,titleRu:'Повтор'}),{status:409});
 await assert.rejects(store.getPage('../bad'),{status:400});
});
test('new nested page, field limits and marker injection',async(t)=>{
 const root=await temp(t); const store=createWikiStore({dataDir:path.join(root,'content'),github:null});
 assert.equal(await store.getPage('mods/new-one'),null);
 const next=await store.savePage('mods/new-one',{titleRu:'Мод',titleEn:'Mod',markdownRu:'Текст',markdownEn:'Text'});
 assert.equal(next.slug,'mods/new-one');
 await assert.rejects(store.savePage('bad',{titleRu:'A',titleEn:'B',markdownRu:'{/* carrot:en */}',markdownEn:'text'}),{status:400});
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
 const old=await store.getPage('rules');oldText=await readFile(path.join(root,'content','rules.mdx'),'utf8');
 const page=await store.savePage('rules',{...old,markdownRu:'**новое**'});
 assert.deepEqual(hits.map(x=>x.method),['GET','PUT']); assert.equal(JSON.parse(hits[1].body).sha,'remote'); assert.match(Buffer.from(JSON.parse(hits[1].body).content,'base64').toString(),/новое/);
 assert.equal((await store.getPage('rules')).revision,page.revision);
});
test('static build outputs canonical paths, RU EN content, 404 and search index',async(t)=>{
 const root=await temp(t); const out=path.join(root,'out'); await buildWiki({outDir:out});
 const article=await readFile(path.join(out,'wiki','rules','index.html'),'utf8');
 assert.match(article,/data-title-ru="[^"]+"/); assert.match(article,/data-title-en="[^"]+"/); assert.match(article,/lang="ru"/); assert.match(article,/lang="en"/); assert.match(article,/https:\/\/mc-carrot.party\/wiki\/rules/);
 assert.match(await readFile(path.join(out,'wiki','index.html'),'utf8'),/data-wiki-search/);
 assert.ok(JSON.parse(await readFile(path.join(out,'wiki','search-index.json'),'utf8')).some(x=>x.slug==='content/voice-chat'));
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
 const body='![sample]('+result.url+')';
 await store.savePage('photo',{titleRu:'A',titleEn:'B',markdownRu:body,markdownEn:body});
 const out=path.join(root,'dist');await buildWiki({outDir:out,dataDir:dir});
 assert.deepEqual(await readFile(path.join(out,'wiki/assets/uploads',result.name)),png);
});
test('GitHub edit link targets the actual source of each Wiki article',async(t)=>{
 const root=await temp(t),out=path.join(root,'out');await buildWiki({outDir:out});
 const nested=await readFile(path.join(out,'wiki','mods','voxy','index.html'),'utf8');
 assert.match(nested,/https:\/\/github\.com\/mamasunod-a11y\/mamasunod-a11y\.github\.io\/edit\/main\/content\/mods\/voxy\.mdx/);
 assert.match(nested,/Редактировать на GitHub/);
 const intro=await readFile(path.join(out,'wiki','index.html'),'utf8');
 assert.match(intro,/edit\/main\/content\/introduction\.mdx/);
});
test('all Wiki pages include Carrot footer navigation and notice',async(t)=>{
 const root=await temp(t),out=path.join(root,'out');await buildWiki({outDir:out});
 const page=await readFile(path.join(out,'wiki','rules','index.html'),'utf8');
 assert.match(page,/<footer class="site-footer">/);assert.match(page,/href="\/wiki\/docs\/privacy\/"/);
 assert.match(page,/footer-wordmark/);assert.match(page,/https:\/\/discord\.gg\/CcySMkuZnk/);
 assert.match(page,/wiki-footer\.css/);assert.ok((await readFile(path.join(out,'wiki','assets','wiki-footer.css'),'utf8')).includes('45vw'));
}); 
test('introduction is an editable MDX article rendered at the original Wiki home with bilingual content and no duplicate navigation',async(t)=>{
 const root=await temp(t),content=path.join(root,'content'),out=path.join(root,'out');
 const store=createWikiStore({dataDir:content,github:null});
 const intro=await store.getPage('introduction');
 assert.ok(intro,'introduction must be stored as content');
 await store.savePage('introduction',{...intro,markdownRu:'Тест введения\n\n<Callout>Важная информация</Callout>',markdownEn:'Intro test'});
 await buildWiki({outDir:out,dataDir:content});
 const html=await readFile(path.join(out,'wiki','index.html'),'utf8');
 assert.match(html,/Тест введения/);assert.match(html,/Intro test/);assert.match(html,/class="wiki-callout"/);
 assert.match(html,/edit\/main\/content\/introduction\.mdx/);
 assert.equal((html.match(/class="wiki-nav-link"[^>]+aria-current="page"/g)||[]).length,1);
 assert.ok(JSON.parse(await readFile(path.join(out,'wiki','search-index.json'),'utf8')).some(x=>x.slug==='introduction'));
 assert.match(await readFile(path.join(content,'introduction.mdx'),'utf8'),/Тест введения/);
});
test('MDX safely renders declarative components and refuses executable or unsafe JSX',async()=>{
 const {renderMdx}=await import('../mdx-render.mjs');
 assert.match(await renderMdx('<Callout title="Notice">Hello</Callout>'),/class="wiki-callout"/);
 assert.match(await renderMdx('<Button href="/wiki/" text="Open" />'),/href="\/wiki\/"/);
 assert.doesNotMatch(await renderMdx('[unsafe](javascript:alert)'),/href=/);
 for(const bad of ['{process.env}', 'export const x = 1', '<script>bad</script>', '<Callout title={1}>Bad</Callout>', '<Button href="https://example.com" onClick="bad" />'])await assert.rejects(renderMdx(bad));
});
test('standalone information and rules appear before named categories without duplicates',async(t)=>{
 const root=await temp(t),out=path.join(root,'out');
 await buildWiki({outDir:out});
 const html=await readFile(path.join(out,'wiki','index.html'),'utf8');
 const nav=html.match(/<nav aria-label="Wiki">([\s\S]*?)<\/nav>/)[1];
 assert.match(nav,/wiki-nav-standalone[\s\S]*?href="\/wiki\/information"[\s\S]*?href="\/wiki\/rules"[\s\S]*?wiki-nav-group/);
 assert.equal((nav.match(/href="\/wiki\/rules"/g)||[]).length,1);
 assert.match(await readFile(path.join(out,'wiki','information','index.html'),'utf8'),/edit\/main\/content\/information\.mdx/);
});
test('Wiki uses a wider sidebar, polished search and no global draft banner while preserving robots metadata',async(t)=>{
 const root=await temp(t),out=path.join(root,'out');await buildWiki({outDir:out});
 const html=await readFile(path.join(out,'wiki','index.html'),'utf8');
 assert.doesNotMatch(html,/wiki-preview-notice/);assert.match(html,/noindex,nofollow/);
 assert.match(html,/wiki-search-field/);assert.match(html,/wiki-search-icon/);assert.match(html,/aria-controls="wiki-search-results"/);
 const css=await readFile(path.join(out,'wiki','assets','wiki-sidebar-v2.css'),'utf8');
 assert.match(css,/300px/);assert.match(css,/focus-within/);assert.match(css,/@media/);
});
test('search script publishes a versioned asset and sends introduction to the actual Wiki home',async(t)=>{
 const root=await temp(t),out=path.join(root,'out');await buildWiki({outDir:out});
 const html=await readFile(path.join(out,'wiki','index.html'),'utf8');
 assert.match(html,/\/wiki\/assets\/wiki-search-v2\.js/);
 const js=await readFile(path.join(out,'wiki','assets','wiki-search-v2.js'),'utf8');
 assert.match(js,/p\.slug==='introduction'\?'\/wiki\/'/);
 assert.match(js,/\.sort\(/);
});

test('sidebar spacing stylesheet is served and separates standalone links from categories',async(t)=>{
 const root=await temp(t),out=path.join(root,'out');await buildWiki({outDir:out});
 const page=await readFile(path.join(out,'wiki','index.html'),'utf8');assert.match(page,/wiki-sidebar-v3\.css/);
 const css=await readFile(path.join(out,'wiki','assets','wiki-sidebar-v3.css'),'utf8');assert.match(css,/flex-direction:column;gap:1\.55rem/);assert.match(css,/wiki-nav-standalone/);
});


test('Wiki articles omit update timestamp from public HTML and ship Markdown heading dividers',async(t)=>{
 const root=await temp(t),out=path.join(root,'out');await buildWiki({outDir:out});
 const article=await readFile(path.join(out,'wiki','information','index.html'),'utf8');assert.doesNotMatch(article,/class="updated"|<time datetime=/);assert.match(article,/wiki-article-v3\.css/);
 const css=await readFile(path.join(out,'wiki','assets','wiki-article-v3.css'),'utf8');assert.match(css,/\.wiki-doc-body h1,\.wiki-doc-body h2\{[^}]*border-bottom:1px solid/);
});

test('GitHub-flavored Markdown renders responsive tables, task lists, footnotes and strikethrough',async()=>{
 const {renderMdx}=await import('../mdx-render.mjs');
 const source='| Item | Count |\n| --- | ---: |\n| Carrot | 5 |\n\n- [x] Done\n- [ ] Todo\n\n~~Old~~\n\nRead this[^note].\n\n[^note]: Example note.\n\nhttps://example.com/';
 const html=await renderMdx(source,{lang:'ru'});
 assert.match(html,/class="wiki-table-scroll"/);assert.match(html,/<table>/);assert.match(html,/<th[^>]+data-align="right">Count<\/th>/);
 assert.match(html,/type="checkbox"/);assert.match(html,/<del>Old<\/del>/);assert.match(html,/href="#wiki-ru-fn-note"/);assert.match(html,/id="wiki-ru-fnref-note"/);assert.match(html,/href="https:\/\/example.com\//);
 const en=await renderMdx(source,{lang:'en'});assert.match(en,/href="#wiki-en-fn-note"/);
});
test('rules have their own bilingual overview and generated section links without date or color switch',async(t)=>{
 const root=await temp(t),out=path.join(root,'out');await buildWiki({outDir:out});
 const rules=await readFile(path.join(out,'wiki','rules','index.html'),'utf8');
 assert.match(rules,/class="wiki-rules-overview"/);assert.match(rules,/data-wiki-rule-links/);assert.match(rules,/wiki-navigation-v4\.mjs/);
 assert.doesNotMatch(rules,/class="updated"|<time datetime=/);
 const intro=await readFile(path.join(out,'wiki','index.html'),'utf8');assert.doesNotMatch(intro,/class="wiki-rules-overview"/);
 const tools=await readFile(path.join(out,'wiki','assets','wiki-tools-v2.mjs'),'utf8');assert.match(tools,/data-wiki-rule-links/);
});
test('configured Wiki categories match the article breadcrumbs and sidebar',async(t)=>{
 const out=path.join(await temp(t),'out');await buildWiki({outDir:out});
 for(const [slug,ru,en] of [['content/crafts','Игровые механики','Game content'],['security/account-safety','Безопасность аккаунта','Account security'],['articles/useful-commands','Игровые механики','Game content'],['docs/contacts','Документы','Documents']]){
  const page=await readFile(path.join(out,'wiki',slug,'index.html'),'utf8');
  const breadcrumb=page.match(/<nav class="wiki-breadcrumb".*?<\/nav>/s)?.[0]??'';
  assert.ok(breadcrumb.includes(ru)&&breadcrumb.includes(en),slug+' has incorrect breadcrumb');
 }
});


test('legacy mods category is consolidated without breaking old routes',async(t)=>{
 const out=path.join(await temp(t),'out');await buildWiki({outDir:out});
 const page=await readFile(path.join(out,'wiki','index.html'),'utf8');const nav=page.match(/<nav aria-label="Wiki">([\s\S]*?)<\/nav>/)?.[1]??'';
 assert.match(nav,/Игровые механики/);assert.match(nav,/href="\/wiki\/content\/carrot-chat"/);assert.match(nav,/href="\/wiki\/mods\/emotecraft"/);assert.doesNotMatch(nav,/href="\/wiki\/mods\/(carrot-voice|voicechat|voxy)"|>Mods<\/span>/);
 const search=JSON.parse(await readFile(path.join(out,'wiki','search-index.json'),'utf8'));assert.ok(search.some(p=>p.slug==='content/voice-chat'));assert.ok(!search.some(p=>p.slug==='mods/voicechat'||p.slug==='mods/voxy'));assert.match(await readFile(path.join(out,'wiki','mods','voicechat','index.html'),'utf8'),/VoiceChat/);
});

test('empty language cannot replace a page or reach the publishing adapter',async t=>{
 const root=await temp(t),store=createWikiStore({dataDir:path.join(root,'content'),github:null});
 const old=await store.getPage('start');
 for(const field of ['markdownRu','markdownEn']){
  await assert.rejects(store.savePage('start',{...old,[field]:'  \n '}),{status:400});
  assert.equal((await store.getPage('start')).revision,old.revision);
 }
});
test('onboarding has actionable destinations and MDX rejects empty links outside code',async()=>{
 const {renderMdx}=await import('../mdx-render.mjs');
 const page=await createWikiStore({github:null}).getPage('start');
 for(const md of [page.markdownRu,page.markdownEn]){
  assert.doesNotMatch(md,/\]\(\s*\)/);
  assert.match(await renderMdx(md),/href="\/apply"/);
 }
 for(const md of ['[dead]()','![dead]()','<Button href="" text="Open" />'])await assert.rejects(renderMdx(md),/destination/);
 assert.match(await renderMdx('`[code]()`'),/code/);
});
test('current introduction and information link to existing destinations',async()=>{
 const store=createWikiStore({github:null});
 for(const slug of ['introduction','information']){
  const page=await store.getPage(slug);
  for(const body of [page.markdownRu,page.markdownEn]){
   assert.match(body,/\]\(\/map\)/);
   assert.doesNotMatch(body,/\/wiki\/mods\/(voxy|voicechat|carrot-voice)/);
   for(const [,href] of body.matchAll(/\]\(\/wiki\/([a-z0-9/-]+)\)/g))assert.ok(await store.getPage(href.replace(/\/$/,'')),href);
  }
 }
});
test('queued Wiki changes recheck authorization after async reads, before any publication',async t=>{
 const root=await temp(t);
 for(const media of [false,true]){
  let allowed=true;
  const requests=[];
  const store=createWikiStore({dataDir:path.join(root,'content'),github:{repo:'owner/wiki',token:'test-only'},
   fetchImpl:async(url,options)=>{
    requests.push(options.method||'GET');
    allowed=false;
    return new Response('{}',{status:options.method==='PUT'?200:404});
   }});
  const authorize=async()=>{if(!allowed)throw Object.assign(Error('Session revoked'),{status:403})};
  const op=media?store.saveMedia({type:'image/png',bytes:Buffer.from('89504e470d0a1a0a','hex')},{authorize}):
   store.savePage('new-article',{titleRu:'Тест',titleEn:'Test',markdownRu:'Текст',markdownEn:'Text'},{authorize});
  await assert.rejects(op,{status:403});
  assert.deepEqual(requests,['GET']);
  assert.equal(await store.getPage('new-article'),null);
  assert.deepEqual(await store.listMedia(),[]);
 }
});

test('static output excludes unreferenced media',async t=>{
 const root=await temp(t),dataDir=path.join(root,'content'),outDir=path.join(root,'out');
 const store=createWikiStore({dataDir,github:null});
 const image=await store.saveMedia({type:'image/png',bytes:Buffer.from('89504e470d0a1a0a','hex')});
 await buildWiki({dataDir,outDir});
 await assert.rejects(readFile(path.join(outDir,'wiki/assets/uploads',image.name)),{code:'ENOENT'});
});
