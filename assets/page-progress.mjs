// A truthful indeterminate navigation indicator, independent of background polling.
export function shouldShowNavigation(href,current,flags={}){
 if(flags.defaultPrevented||flags.ctrlKey||flags.metaKey||flags.shiftKey||flags.altKey||flags.download||
    (flags.button!==undefined&&flags.button!==0)||(flags.target&&flags.target.toLowerCase()!=='_self'))return false;
 try{
  const from=new URL(current),to=new URL(href,from);
  if(!/^https?:$/.test(to.protocol)||to.origin!==from.origin)return false;
  return to.pathname!==from.pathname||to.search!==from.search;
 }catch{return false}
}
let generation=0,hideTimer=0,completeTimer=0,fadeTimer=0,watchdog=0,installed=false;
const bar=()=>typeof document==='undefined'?null:document.getElementById('page-progress');
function clearTimers(){clearTimeout(hideTimer);clearTimeout(completeTimer);clearTimeout(fadeTimer);clearTimeout(watchdog);hideTimer=completeTimer=fadeTimer=watchdog=0}
export function beginPageProgress(){
 const token=++generation,b=bar();clearTimers();if(!b)return token;
 b.setAttribute('aria-label',document.documentElement.lang==='en'?'Loading page':'Загрузка страницы');
 b.setAttribute('aria-hidden','false');if(b.dataset.state!=='loading')b.firstElementChild.style.removeProperty('transform');b.dataset.state='loading';
 return token;
}
export function finishPageProgress(token=generation){
 if(token!==generation)return;
 const b=bar();if(!b||b.dataset.state!=='loading')return;
 clearTimers();
 const fill=b.firstElementChild,position=getComputedStyle(fill).transform;
 fill.style.transform=position==='none'?'scaleX(.08)':position;
 b.dataset.state='finishing';void fill.offsetWidth;
 const stillCurrent=()=>token===generation;
 requestAnimationFrame(()=>{
  if(!stillCurrent()||b.dataset.state!=='finishing')return;
  fill.style.transform='scaleX(1)';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  completeTimer=setTimeout(()=>{
   if(!stillCurrent())return;
   b.dataset.state='full';fill.style.transform='scaleX(1)';
   fadeTimer=setTimeout(()=>{
    if(!stillCurrent())return;
    b.dataset.state='done';b.setAttribute('aria-hidden','true');
    hideTimer=setTimeout(()=>{if(stillCurrent())b.dataset.state='idle'},200);
   },150);
  },reduced?0:230);
 });
}

export function installPageProgress({staticPage=false}={}){
 if(installed)return;installed=true;const initial=beginPageProgress();
 window.addEventListener('click',e=>{
  const a=e.target instanceof Element?e.target.closest('a[href]'):null;if(!a)return;
  queueMicrotask(()=>{
   if(!shouldShowNavigation(a.href,location.href,{button:e.button,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey,altKey:e.altKey,defaultPrevented:e.defaultPrevented,target:a.target,download:a.hasAttribute('download')}))return;
   const token=beginPageProgress();watchdog=setTimeout(()=>finishPageProgress(token),20000);
  });
 });
 window.addEventListener('pageshow',e=>{if(e.persisted){++generation;clearTimers();const b=bar();if(b){b.dataset.state='idle';b.setAttribute('aria-hidden','true')}}});
 if(staticPage){if(document.readyState==='complete')finishPageProgress(initial);else window.addEventListener('load',()=>finishPageProgress(initial),{once:true})}
}
if(typeof document!=='undefined'&&document.body?.hasAttribute('data-current-lang'))installPageProgress({staticPage:true});
