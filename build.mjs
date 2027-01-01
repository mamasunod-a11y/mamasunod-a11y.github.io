import {mkdir,readFile,writeFile,copyFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createWikiStore,escapeHtml as e} from './adapter.mjs';
import {renderMdx} from './mdx-render.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const canonical='https://mc-carrot.party';
const H=(ru,en)=>'<span data-language="ru" lang="ru">'+e(ru)+'</span><span data-language="en" lang="en">'+e(en)+'</span>';
const route=slug=>slug==='introduction'?'/wiki/':'/wiki/'+slug;
function visibleWikiPages(pages,config){const hidden=new Set(Array.isArray(config.hidden)?config.hidden:[]);return pages.filter(p=>!hidden.has(p.slug));}
function sidebarNavigation(pages,config,current){
 pages=visibleWikiPages(pages,config);
 const bySlug=new Map(pages.map(p=>[p.slug,p])),seen=new Set();
 const entry=x=>typeof x==='string'?{slug:x}:x;
 const link=x=>{const p=bySlug.get(x?.slug);if(!p||seen.has(p.slug))return '';seen.add(p.slug);return '<a class="wiki-nav-link"'+(p.slug===current?' aria-current="page"':'')+' href="'+route(p.slug)+'">'+H(x.titleRu||p.titleRu,x.titleEn||p.titleEn)+'</a>'};
 const categorized=(ru,en,items)=>{const body=items.map(link).join('');return body?'<div class="wiki-nav-group"><p>'+H(ru,en)+'</p>'+body+'</div>':''};
 const standalone=(config.standalone||[]).map(entry).map(link).join('');
 let html=standalone?'<div class="wiki-nav-standalone">'+standalone+'</div>':'';
 const categories=config.categories||[];
 const explicit=new Set(categories.flatMap(c=>(c.items||[]).map(entry).map(x=>x?.slug)));
 for(const c of categories){
  const items=(c.items||[]).map(entry);
  if(typeof c.folder==='string')for(const p of pages)if(!explicit.has(p.slug)&&(c.folder?p.slug.startsWith(c.folder+'/'):!p.slug.includes('/')))items.push({slug:p.slug});
  html+=categorized(c.titleRu,c.titleEn,items);
 }
 const remaining=pages.filter(p=>!seen.has(p.slug));
 html+=categorized('Другое','Other',remaining.filter(p=>!p.slug.includes('/')).map(p=>({slug:p.slug})));
 for(const prefix of [...new Set(remaining.filter(p=>p.slug.includes('/')).map(p=>p.slug.split('/')[0]))]){
  const label=prefix.split('-').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' ');
  html+=categorized(label,label,remaining.filter(p=>p.slug.startsWith(prefix+'/')).map(p=>({slug:p.slug})));
 }
 return html;
}

function wikiHeader(slug){
 const I=name=>name==='messages'?'<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 4h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 4v-4H3V6a2 2 0 0 1 1-2z"></path><path d="M7 8h8m-8 4h5"></path></svg>':'<span class="ui-icon ui-'+name+'" aria-hidden="true"></span>';
 const nav=[['/wiki/start','door-open','Как зайти','How to join'],['/shop','shopping-bag','Магазин','Shop'],['/map','map-marker','Карта','Map'],['/wiki/','book-open-cover','Вики','Wiki'],['/statistics','chart-histogram','Статистика','Statistics'],['/reviews','messages','Отзывы','Reviews'],['/report','ticket','Тикеты','Tickets']];
 const mobile=[['/','home','Главная','Home'],['/map','map-marker','Карта','Map'],['/wiki/','book-open-cover','Вики','Wiki'],['/shop','shopping-bag','Магазин','Shop']];
 const link=([url,glyph,ru,en],dock=false)=>'<a '+(dock?'class="mobile-dock-tab" ':'')+'href="'+url+'"'+(dock&&url==='/wiki/'?' aria-current="page"':'')+'>'+I(glyph)+H(ru,en)+'</a>';
 return '<header class="site-header carrot-wiki-header"><div class="nav-bar" data-nav><a class="brand" href="/"><img src="/wiki/assets/carrot-icon.png" width="30" height="30" alt=""><span>carrot</span></a><button class="nav-toggle" type="button" aria-expanded="false" aria-controls="nav-panel" data-static-dock-menu>'+I('menu-burger')+'<span class="visually-hidden">'+H('Меню','More')+'</span></button><div class="nav-panel" id="nav-panel"><nav aria-label="Main"><ul class="nav-links">'+nav.map(x=>'<li>'+link(x)+'</li>').join('')+'</ul></nav><div class="nav-actions"><button class="language" type="button" data-lang-toggle aria-label="Switch language">'+I('globe')+H('EN','RU')+'</button><a class="btn btn-primary btn-small" href="/dashboard">'+I('user')+H('Кабинет','Account')+'</a></div></div></div><nav class="mobile-dock" aria-label="Bottom navigation">'+mobile.map(x=>link(x,true)).join('')+'<button class="mobile-dock-tab mobile-more" data-static-dock-menu type="button" aria-expanded="false" aria-controls="nav-panel">'+I('menu-burger')+H('Меню','More')+'</button></nav></header>';
}

function wikiFooter(pages){
 const docLinks=[['privacy','Конфиденциальность','Privacy'],['terms','Пользовательское соглашение','Terms of use'],['code','Кодекс','Code of conduct'],['contacts','Контакты','Contacts'],['cookies','Cookie','Cookies'],['offer','Оферта','Offer'],['refund','Возврат','Refunds']];
 const link=(url,ru,en,external=false)=>'<a href="'+url+'"'+(external?' target="_blank" rel="noopener noreferrer"':'')+'>'+H(ru,en)+'</a>';
 return '<footer class="site-footer"><div class="wrap"><div class="footer-bg"><div class="footer-brand"><a class="footer-wordmark" href="/">carrot</a><p class="footer-credit">'+H('сайт был сделан :','site by :')+' <a href="https://guns.lol/p0ps1p0p" target="_blank" rel="noopener noreferrer">p0p1p0ps</a></p></div><div class="footer-links"><div class="footer-group footer-group--docs"><h2>'+H('документы','documents')+'</h2><nav class="footer-docs">'+docLinks.filter(([id])=>pages.some(p=>p.slug==='docs/'+id)).map(([id,ru,en])=>link('/wiki/docs/'+id+'/',ru,en)).join('')+'</nav></div><div class="footer-group footer-group-list"><h2>'+H('информация','information')+'</h2><nav class="footer-list">'+link('/wiki/','википедия','wiki')+link('/wiki/rules/','правила','rules')+link('/reviews','отзывы','reviews')+link('/report','жалобы','support')+link('https://discord.gg/CcySMkuZnk','discord','discord',true)+link('https://t.me/mc_carrot','telegram','telegram',true)+link('https://www.youtube.com/channel/UCGCYP8dbcfGNzPZdjOXa1SQ','youtube','youtube',true)+'</nav></div><div class="footer-group footer-group-list"><h2>Carrot</h2><nav class="footer-list">'+link('/brandbook','брендбук','brandbook')+link('/developers','разработчикам','developers')+'</nav></div></div></div><p class="footer-note">We are in no way affiliated with or endorsed by Mojang, AB. <span class="icon-credit">· Uicons by <a href="https://www.flaticon.com/uicons" target="_blank" rel="noopener noreferrer">Flaticon</a></span></p></div></footer>';
}

function layout({page,pages,sidebar,kind='article'}){
 const slug=page?.slug??'',titleRu=page?.titleRu??(kind==='404'?'404 — Страница не найдена':'Введение'),titleEn=page?.titleEn??(kind==='404'?'404 — Page not found':'Introduction');
 const categories=sidebar.categories||[];
 const category=categories.find(c=>(c.items||[]).some(x=>(typeof x==='string'?x:x?.slug)===slug))??categories.find(c=>typeof c.folder==='string'&&(c.folder?slug.startsWith(c.folder+'/'):!slug.includes('/')));
 const categoryRu=category?.titleRu??(slug.startsWith('mods/')?'Игровой контент':slug.startsWith('docs/')?'Документы':'Основное');
 const categoryEn=category?.titleEn??(slug.startsWith('mods/')?'Game content':slug.startsWith('docs/')?'Documents':'Essentials');
 const breadcrumb='<nav class="wiki-breadcrumb" aria-label="Breadcrumb"><a href="/">'+H('Главная','Home')+'</a><span>/</span><a href="/wiki/">Wiki</a><span>/</span><span>'+H(categoryRu,categoryEn)+'</span></nav>';
 const title=slug==='rules'?'<section class="wiki-rules-overview"><p class="wiki-rules-eyebrow">Carrot Wiki</p><h1>'+H(titleRu,titleEn)+'</h1><p class="wiki-rules-description">'+H('Правила сервера Carrot MC. Выбери раздел, чтобы быстро перейти к нему.','Carrot MC server rules. Choose a section to jump to it.')+'</p><nav class="wiki-rule-links" data-wiki-rule-links aria-label="Rule sections"></nav></section>':'<h1>'+H(titleRu,titleEn)+'</h1>';
 const main=breadcrumb+title+'<div class="wiki-doc-body article">'+(kind==='article'?'<div data-language="ru" lang="ru">'+page.htmlRu+'</div><div data-language="en" lang="en">'+page.htmlEn+'</div>':kind==='404'?'<p>'+H('Кажется, эта страница ещё не выросла.','Looks like this page has not grown yet.')+'</p><a class="button" href="/wiki/">'+H('Назад в базу знаний','Back to knowledge base')+'</a>':'')+'</div>';
 const editPath=kind==='article'?'content/'+page.slug.split('/').map(encodeURIComponent).join('/')+'.mdx':null;
 const editLink=editPath?'<div class="wiki-doc-edit"><a href="https://github.com/mamasunod-a11y/mamasunod-a11y.github.io/edit/main/'+editPath+'" target="_blank" rel="noopener noreferrer">'+H('Редактировать на GitHub','Edit on GitHub')+' ↗</a></div>':'';
 const fullUrl=canonical+(slug?route(slug):'/wiki');
 return '<!doctype html><html lang="ru" data-title-ru="'+e(titleRu)+'" data-title-en="'+e(titleEn)+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#080808"><title>'+e(titleRu)+' · Carrot Wiki</title><meta name="description" content="'+e(titleRu+' — база знаний Carrot MC')+'"><link rel="canonical" href="'+fullUrl+'"><link rel="icon" href="/wiki/assets/carrot-icon.png"><link rel="stylesheet" href="/wiki/assets/wiki.css"><link rel="stylesheet" href="/wiki/assets/wiki-reference.css"><link rel="stylesheet" href="/wiki/assets/wiki-sidebar-v3.css"><link rel="stylesheet" href="/wiki/assets/wiki-article-v3.css"><link rel="stylesheet" href="/wiki/assets/wiki-rules.css"><link rel="stylesheet" href="/wiki/assets/page-progress.css"><script type="module" src="/wiki/assets/page-progress.mjs"></script><script src="/wiki/assets/wiki-search-v2.js" defer></script><script type="module" src="/wiki/assets/smooth-scroll.mjs"></script><link rel="stylesheet" href="/wiki/assets/navigation-polish.css"><link rel="stylesheet" href="/wiki/assets/header-icons.css"><link rel="stylesheet" href="/wiki/assets/mobile-dock.css"><script type="module" src="/wiki/assets/wiki-navigation-v4.mjs"></script><link rel="stylesheet" href="/wiki/assets/wiki-chrome-v3.css"><link rel="stylesheet" href="/wiki/assets/wiki-footer.css"><link rel="stylesheet" href="/wiki/assets/wiki-layout-v4.css"></head><body data-current-lang="ru"><div id="page-progress" data-state="loading" role="progressbar" aria-label="Загрузка страницы"><span></span></div><noscript><style>#page-progress{display:none}</style></noscript><a class="skip" href="#main">'+H('К содержанию','Skip to content')+'</a>'+wikiHeader(slug)+'<div class="shell wiki-doc-shell" data-wiki-layout><aside class="wiki-doc-nav" data-wiki-nav><button type="button" class="wiki-doc-toggle" data-wiki-toggle aria-expanded="false" aria-controls="wiki-nav-content">'+H('Разделы Wiki','Wiki sections')+'</button><div class="wiki-nav-content" id="wiki-nav-content"><div class="search wiki-search"><label class="wiki-search-label" for="wiki-search">'+H('Поиск по вики','Search the wiki')+'</label><div class="wiki-search-field"><svg class="wiki-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.9"></circle><path d="m16 16 4.5 4.5"></path></svg><input class="wiki-nav-search" type="search" id="wiki-search" data-wiki-search placeholder="..." autocomplete="off" aria-controls="wiki-search-results"></div><div id="wiki-search-results" role="status" aria-live="polite"></div></div><nav aria-label="Wiki">'+sidebarNavigation(pages,sidebar,slug)+'</nav></div></aside><main id="main" class="wiki-doc-main" data-wiki-article>'+main+editLink+'</main><aside class="wiki-doc-toc"><button type="button" class="wiki-doc-toggle" data-wiki-toggle aria-expanded="false" aria-controls="wiki-toc-links">'+H('На этой странице','On this page')+'</button><div id="wiki-toc-links" class="wiki-toc-content"><p class="wiki-toc-title">'+H('На этой странице','On this page')+'</p><nav data-wiki-toc aria-label="Table of contents"></nav></div></aside></div>'+wikiFooter(pages)+'</body></html>';
}

function previewHtml(html){
 return html
  .replace('</head>','<meta name="robots" content="noindex,nofollow"></head>')
  .replace(/href="(\/(?!\/)[^"]*)"/g,(all,url)=>/^\/wiki(?:\/|$)/.test(url)?all:'href="'+canonical+url+'"');
}
export async function buildWiki({outDir=path.join(here,'dist'),dataDir=path.join(here,'content')}={}){
 const store=createWikiStore({dataDir,github:null});const meta=await store.listPages();const pages=await Promise.all(meta.map(async x=>{const page=await store.getPage(x.slug);return {...page,htmlRu:await renderMdx(page.markdownRu,{lang:"ru"}),htmlEn:await renderMdx(page.markdownEn,{lang:"en"})}}));
 pages.sort((a,b)=>a.slug==='introduction'?-1:b.slug==='introduction'?1:a.slug.localeCompare(b.slug));
 const introduction=pages.find(p=>p.slug==='introduction');if(!introduction)throw Error('Missing content/introduction.mdx');
 const sidebar=JSON.parse(await readFile(path.join(here,'sidebar.json'),'utf8'));
 const dir=path.resolve(outDir);await mkdir(path.join(dir,'wiki','assets'),{recursive:true});
 const write=async(rel,content)=>{const target=path.join(dir,...rel.split('/'));await mkdir(path.dirname(target),{recursive:true});await writeFile(target,content,'utf8')};
 await write('.nojekyll','');await write('index.html','<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Carrot Wiki</title><link rel="stylesheet" href="/wiki/assets/wiki.css"></head><body><main class="shell"><a href="/wiki/">Открыть Wiki / Open Wiki</a></main></body></html>');
 await write('wiki/index.html',previewHtml(layout({page:introduction,pages,sidebar})));await write('404.html',previewHtml(layout({pages,sidebar,kind:'404'})));await write('wiki/404.html',previewHtml(layout({pages,sidebar,kind:'404'})));
 for(const page of pages.filter(p=>p.slug!=='introduction'))await write('wiki/'+page.slug+'/index.html',previewHtml(layout({page,pages,sidebar})));
 await write('wiki/search-index.json',JSON.stringify(visibleWikiPages(pages,sidebar).map(p=>({slug:p.slug,titleRu:p.titleRu,titleEn:p.titleEn,textRu:p.markdownRu,textEn:p.markdownEn}))));
 const assets=await readdir(path.join(here,'assets'),{withFileTypes:true});
 for(const a of assets){if(a.isFile()&&/^(wiki\.(css|js)|wiki-search-v2\.js|smooth-scroll\.mjs|wiki-tools\.mjs|wiki-tools-v[23]\.mjs|wiki-navigation-v[234]\.mjs|route-transition\.mjs|navigation-polish\.css|header-icons\.css|mobile-dock\.css|uicons-bold-rounded\.woff2|wiki-reference\.css|wiki-sidebar-v[23]\.css|wiki-article-v[23]\.css|wiki-rules\.css|wiki-layout-v4\.css|wiki-chrome-v[23]\.css|wiki-footer\.css|page-progress\.(mjs|css)|carrot-icon\.png|unbounded-(latin|cyrillic)\.woff2|dynapuff-latin\.woff2)$/.test(a.name))await copyFile(path.join(here,'assets',a.name),path.join(dir,'wiki','assets',a.name))}
 const images=[...new Set(pages.flatMap(page=>Array.from(
  (page.htmlRu+page.htmlEn).matchAll(/<img [^>]*?src="\/wiki\/assets\/uploads\/([0-9a-f]{64}\.(?:png|jpg|webp|gif))"/g),m=>m[1]
 )))];if(images.length)await mkdir(path.join(dir,'wiki','assets','uploads'),{recursive:true});
 // A fresh custom store seeds article text only. Resolve bundled images by verified hash.
 const bundled=createWikiStore({github:null}),local=new Set(await store.listMedia());
 for(const name of images){
  const image=await (local.has(name)?store:bundled).getMedia(name);
  await writeFile(path.join(dir,'wiki','assets','uploads',name),image.bytes);
 }
 return {outDir:dir,count:pages.length};
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){const result=await buildWiki(process.env.WIKI_DATA_DIR?{dataDir:process.env.WIKI_DATA_DIR}:{});console.log('Built '+result.count+' Wiki articles in '+result.outDir)}




