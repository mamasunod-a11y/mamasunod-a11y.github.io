const PUBLIC='https://mc-carrot.party';
const isWikiPath=p=>/^\/wiki(?:\/(?:[a-z0-9][a-z0-9.-]*\/?)*?)?$/.test(p)&&!p.split('/').some(x=>x==='.'||x==='..');
const error=(status,msg)=>new Response(msg,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
export async function proxyWiki(request,env,fetchImpl=fetch){
 const url=new URL(request.url);
 if(url.origin!==PUBLIC||!isWikiPath(url.pathname))return error(404,'Not Found');
 if(!['GET','HEAD'].includes(request.method))return error(405,'Method Not Allowed');
 let base;try{base=new URL(env.WIKI_PAGES_ORIGIN);if(base.protocol!=='https:'||!/^[a-z0-9-]+\.github\.io$/i.test(base.hostname)||base.username||base.password||base.port||base.search||base.hash||!/^\/(?:[a-zA-Z0-9_.-]+\/?)?$/.test(base.pathname)||base.pathname.includes('..'))throw Error()}catch{return error(503,'Wiki origin not configured')};
 const prefix=base.pathname.replace(/\/$/,'');
 const upstream=base.origin+prefix+url.pathname;
 let response;try{response=await fetchImpl(upstream,{method:request.method,headers:{Accept:request.headers.get('Accept')||'*/*'},redirect:'manual'})}catch{return error(502,'Wiki origin unavailable')}
 const headers=new Headers(response.headers);
 for(const key of ['set-cookie','authorization','www-authenticate','access-control-allow-credentials','access-control-allow-origin','report-to','nel'])headers.delete(key);
 const redirect=headers.get('location');
 if(redirect){
  let dest;try{dest=new URL(redirect,upstream)}catch{return error(502,'Invalid Wiki redirect')}
  const p=dest.pathname.slice(prefix.length);
  if(dest.origin!==base.origin||!dest.pathname.startsWith(prefix+'/wiki')||!isWikiPath(p))return error(502,'Unexpected Wiki redirect');
  headers.set('location',PUBLIC+p+url.search);
 }
 headers.set('X-Content-Type-Options','nosniff');
 headers.set('Referrer-Policy','strict-origin-when-cross-origin');
 headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'");
 return new Response(request.method==='HEAD'?null:response.body,{status:response.status,headers});
}
export default {fetch:(request,env)=>proxyWiki(request,env)};

