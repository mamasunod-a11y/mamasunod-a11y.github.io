import {mountWikiTools} from './wiki-tools-v2.mjs';
import {createRouteExit} from './route-transition.mjs';
const routeExit=createRouteExit();
import {beginPageProgress,finishPageProgress,shouldShowNavigation} from './page-progress.mjs';
let stopTools=mountWikiTools(document),epoch=0,controller=null,committed=location.href,saveTimer=0;
const shell=()=>document.querySelector('[data-wiki-layout]');
const wikiPath=p=>/^\/wiki(?:\/[a-z0-9_-]+)*\/?$/.test(p);
const page=()=>shell()?.querySelector('[data-wiki-article]');
function saveScroll(){if(committed!==location.href)return;try{history.replaceState({...history.state,carrotScrollY:scrollY},'',location.href)}catch{}}
function active(oldNav,newNav){
 for(const a of oldNav.querySelectorAll('a[href]')){const match=[...newNav.querySelectorAll('a[href]')].find(x=>x.getAttribute('href')===a.getAttribute('href'));if(match?.hasAttribute('aria-current'))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
}
async function navigate(to,{pop=false,top=0}={}){
 const seq=++epoch,token=beginPageProgress();controller?.abort();controller=new AbortController();
 if(!pop){saveScroll();history.pushState({carrotScrollY:0},'',to.href)}
 const old=page(),exitReady=routeExit.begin(old);
 try{
  const response=await fetch(to.href,{signal:controller.signal,credentials:'omit'});if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw Error('Wiki page unavailable');
  const parsed=new DOMParser().parseFromString(await response.text(),'text/html');
  const next=parsed.querySelector('[data-wiki-article]'),nextNav=parsed.querySelector('[data-wiki-nav]'),nextToc=parsed.querySelector('.wiki-doc-toc');
  if(!next||!nextNav||!nextToc||!parsed.documentElement.dataset.titleRu||!parsed.documentElement.dataset.titleEn)throw Error('Not a Wiki document');
  await exitReady;if(seq!==epoch)return;await routeExit.depart();if(seq!==epoch)return;
  stopTools();
  const content=document.importNode(next,true);old.replaceWith(content);
  const oldNav=shell().querySelector('[data-wiki-nav]');active(oldNav,nextNav);
  const opts=oldNav.querySelector('[data-wiki-toggle]');if(matchMedia('(max-width:720px)').matches)opts?.setAttribute('aria-expanded','false');
  shell().querySelector('.wiki-doc-toc').replaceWith(document.importNode(nextToc,true));
  document.documentElement.dataset.titleRu=parsed.documentElement.dataset.titleRu;document.documentElement.dataset.titleEn=parsed.documentElement.dataset.titleEn;
  document.title=(document.documentElement.lang==='en'?document.documentElement.dataset.titleEn:document.documentElement.dataset.titleRu)+' · Carrot Wiki';
  content.classList.add('carrot-article-enter');stopTools=mountWikiTools(document);committed=location.href;
  if(!to.hash)scrollTo({top,behavior:'instant'});
 }catch(err){if(seq!==epoch||err.name==='AbortError')return;location.replace(to.href)}
 finally{if(seq===epoch){routeExit.clear();finishPageProgress(token)}}
}
try{history.scrollRestoration='manual'}catch{}
document.addEventListener('click',e=>{
 const a=e.target instanceof Element?e.target.closest('a[href]'):null;if(!a)return;
 let to;try{to=new URL(a.href,location.href)}catch{return}
 if(!wikiPath(to.pathname)||!shouldShowNavigation(to.href,location.href,{button:e.button,ctrlKey:e.ctrlKey,metaKey:e.metaKey,altKey:e.altKey,shiftKey:e.shiftKey,defaultPrevented:e.defaultPrevented,target:a.target,download:a.hasAttribute('download')}))return;
 e.preventDefault();navigate(to);
});
window.addEventListener('scroll',()=>{if(!saveTimer)saveTimer=setTimeout(()=>{saveTimer=0;saveScroll()},250)},{passive:true});
window.addEventListener('popstate',e=>{const to=new URL(location.href),old=new URL(committed);if(to.pathname===old.pathname&&to.search===old.search){committed=location.href;return}if(wikiPath(to.pathname))navigate(to,{pop:true,top:Number(e.state?.carrotScrollY)||0});else location.reload()});
window.addEventListener('hashchange',()=>{const a=new URL(committed),b=new URL(location.href);if(a.pathname===b.pathname&&a.search===b.search)committed=location.href});
document.addEventListener('contextmenu',e=>{if(!(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false])')))e.preventDefault()});
document.body.classList.add('carrot-static-enter');setTimeout(()=>document.body.classList.remove('carrot-static-enter'),550);

function toggleStaticMenu(open,focus=false){
 const header=document.querySelector('.site-header'),buttons=header?.querySelectorAll('[data-static-dock-menu]'),btn=[...buttons??[]].find(b=>b.getClientRects().length>0);if(!header||!btn)return;
 header.classList.toggle('mobile-menu-open',open);buttons.forEach(b=>b.setAttribute('aria-expanded',String(open)));
 if(open&&focus)requestAnimationFrame(()=>header.querySelector('.nav-panel a')?.focus());
 else if(!open&&focus)btn.focus();
}
document.addEventListener('click',e=>{
 const target=e.target instanceof Element?e.target:null;
 const button=target?.closest('[data-static-dock-menu]');
 if(button){toggleStaticMenu(button.getAttribute('aria-expanded')!=='true',e.detail===0);return}
 if(!target?.closest('.site-header')||target?.closest('.site-header a[href]'))toggleStaticMenu(false);
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.querySelector('[data-static-dock-menu][aria-expanded=true]')){e.preventDefault();toggleStaticMenu(false,true)}});
