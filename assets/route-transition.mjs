// Shared route-exit gate. Load the next page during the outgoing animation.
export const EXIT_MS=90,DEPART_MS=100;
export function createRouteExit(win=globalThis.window){
 let current=null;
 function clear(){
  if(!current)return;
  const previous=current;current=null;
  if(previous.timer!==null)win.clearTimeout(previous.timer);
  previous.resolve();previous.resolveDepart?.();
  previous.node.classList.remove('carrot-page-loading','carrot-page-departing');
  previous.node.removeAttribute('aria-busy');
 }
 function begin(node){
  if(!node){clear();return Promise.resolve();}
  if(current?.node===node)return current.ready;
  clear();
  node.classList.remove('carrot-article-enter','carrot-page-enter');
  node.setAttribute('aria-busy','true');
  const media=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  let resolve;
  const ready=new Promise(r=>{resolve=r;});
  const state={node,ready,resolve,timer:null};
  current=state;
  if(media?.matches)resolve();
  else{
   void node.offsetWidth; // commit the current visual state before transitioning.
   node.classList.add('carrot-page-loading');
   state.timer=win.setTimeout(()=>{state.timer=null;resolve();},EXIT_MS);
  }
  return ready;
 }
 function depart(){
  if(!current||win.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return Promise.resolve();
  const state=current;
  if(state.departReady)return state.departReady;
  state.node.classList.add('carrot-page-departing');
  state.departReady=new Promise(resolve=>{
   state.resolveDepart=resolve;
   state.timer=win.setTimeout(()=>{state.timer=null;resolve();},DEPART_MS);
  });
  return state.departReady;
 }
 return {begin,depart,clear};
}
