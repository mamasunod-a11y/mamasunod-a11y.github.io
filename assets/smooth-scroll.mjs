// Gentle page-wheel easing. Portfolio-style wheel and trackpad easing; touch, keyboard and inner scrollers stay native.
export function isSmoothWheel(e){
 const dy=Math.abs(e.deltaY),dx=Math.abs(e.deltaX||0);
 return Number.isFinite(dy)&&Number.isFinite(dx)&&dy>0&&dx<=dy&&
  !e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&[0,1,2].includes(e.deltaMode);
}

export function wheelPixels(e,lineHeight=32,pageHeight=800){
 return e.deltaY*(e.deltaMode===1?lineHeight:e.deltaMode===2?pageHeight:1);
}
export function clampScroll(top,max){return Math.max(0,Math.min(Math.max(0,max),top))}
export function scrollStep(current,target,dt){
 return Math.abs(target-current)<=.5?target:current+(target-current)*(1-Math.pow(.9,Math.max(0,Math.min(64,dt))/(1000/60)));
}
export function installSmoothScroll(win=window){
 const doc=win.document,motion=win.matchMedia('(prefers-reduced-motion: reduce)'),coarse=win.matchMedia('(pointer: coarse)');
 let frame=0,target=null,current=0,lastApplied=0,previous=0;
 const root=()=>doc.scrollingElement||doc.documentElement;
 const maximum=()=>Math.max(0,root().scrollHeight-win.innerHeight);
 const cancel=()=>{if(frame)win.cancelAnimationFrame(frame);frame=0;target=null;previous=0};
 function passThrough(e){
  for(const el of e.composedPath()){
   if(!(el instanceof win.Element))continue;
   if(el===doc.body||el===doc.documentElement)break;
   if(el.matches('input,textarea,select,option,iframe,canvas:not([data-world-canvas]),[contenteditable]:not([contenteditable=false]),[role=dialog],dialog,[data-native-scroll]'))return true;
   const style=win.getComputedStyle(el);
   if(/^(auto|scroll|overlay)$/.test(style.overflowY)&&el.scrollHeight>el.clientHeight+1)return true;
   if(/^(contain|none)$/.test(style.overscrollBehaviorY)&&el.scrollHeight>el.clientHeight)return true;
  }
  return false;
 }
 function tick(now){
  frame=0;if(target===null)return;
  if(motion.matches||Math.abs(win.scrollY-lastApplied)>2){cancel();return}
  target=clampScroll(target,maximum());
  const dt=previous?now-previous:1000/60;previous=now;
  current=scrollStep(current,target,dt);
  win.scrollTo({top:current,behavior:'instant'});
  lastApplied=win.scrollY;
  if(current===target){cancel();return}
  frame=win.requestAnimationFrame(tick);
 }
 function wheel(e){
  if(motion.matches||coarse.matches||!e.cancelable||e.defaultPrevented||!isSmoothWheel(e)||passThrough(e)){cancel();return}
  if(target!==null&&Math.abs(win.scrollY-lastApplied)>2)cancel();
  const actual=win.scrollY,limit=maximum();
  const line=32;
  const delta=wheelPixels(e,line,win.innerHeight);
  const base=target===null?actual:target,next=clampScroll(base+delta,limit);
  if(target===null&&Math.abs(next-actual)<.5)return;
  e.preventDefault();
  if(target===null){current=actual;lastApplied=actual;previous=0}
  target=next;if(!frame)frame=win.requestAnimationFrame(tick);
 }
 const onScroll=()=>{if(target!==null&&Math.abs(win.scrollY-lastApplied)>2)cancel()};
 const cancelEvents=['pointerdown','touchstart','keydown','resize','popstate','hashchange','pagehide','focusin'];
 for(const type of cancelEvents)win.addEventListener(type,cancel,{passive:true});
 win.addEventListener('scroll',onScroll,{passive:true});
 win.addEventListener('wheel',wheel,{passive:false});
 motion.addEventListener?.('change',cancel);coarse.addEventListener?.('change',cancel);
 return()=>{cancel();for(const type of cancelEvents)win.removeEventListener(type,cancel);win.removeEventListener('scroll',onScroll);win.removeEventListener('wheel',wheel);motion.removeEventListener?.('change',cancel);coarse.removeEventListener?.('change',cancel)};
}
if(typeof window!=='undefined'&&typeof document!=='undefined')installSmoothScroll(window);
