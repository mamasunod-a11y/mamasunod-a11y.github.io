import {renderSpecialBlock} from './blocks.mjs';
import { createHash,randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here=path.dirname(fileURLToPath(import.meta.url));
const seedDir=path.join(here,'content');
const RU='{/* carrot:ru */}', EN='{/* carrot:en */}', META='{/* carrot:page ';
const reserved=new Set(['assets','index','404','search-index','search','.','..','con','prn','aux','nul',...Array.from({length:9},(_,i)=>'com'+(i+1)),...Array.from({length:9},(_,i)=>'lpt'+(i+1))]);
function fail(status,message){return Object.assign(new Error(message),{status,statusCode:status})}
export function validateSlug(slug){
 if(typeof slug!=='string'||slug.length>144||!slug.split('/').every(x=>/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/.test(x)&&!reserved.has(x))||slug.split('/').length>4)throw fail(400,'Invalid wiki page slug');
 return slug;
}
function normalize(x){return x.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')}
function digest(x){return createHash('sha256').update(normalize(x),'utf8').digest('hex')}
function title(x){if(typeof x!=='string'||!x.trim()||x.length>160||/[\r\n\x00-\x1f]/.test(x)||x.includes('*/'))throw fail(400,'Invalid page title');return x.trim()}
function markdown(x){if(typeof x!=='string'||x.length>150000||x.includes('\0')||x.includes(RU)||x.includes(EN))throw fail(400,'Invalid or too long wiki Markdown');return normalize(x).trim()}
export function encodePage(input,{updatedAt=new Date().toISOString()}={}){
 if(!markdown(input.markdownRu)||!markdown(input.markdownEn))throw fail(400,'Both language versions require content');
 const meta={titleRu:title(input.titleRu),titleEn:title(input.titleEn),updatedAt};
 return META+JSON.stringify(meta)+' */}\n\n'+RU+'\n'+markdown(input.markdownRu)+'\n\n'+EN+'\n'+markdown(input.markdownEn)+'\n';
}
export function decodePage(slug,text){
 validateSlug(slug);text=normalize(text);
 const first=text.split('\n',1)[0];
 if(!first.startsWith(META)||!first.endsWith(' */}'))throw fail(422,'Invalid page metadata');
 let meta; try{meta=JSON.parse(first.slice(META.length,-4))}catch{throw fail(422,'Invalid page metadata')}
 const sections=text.slice(first.length).split(RU);
 if(sections.length!==2||sections[0].trim())throw fail(422,'Invalid RU section');
 const en=sections[1].split(EN);
 if(en.length!==2)throw fail(422,'Invalid EN section');
 const result={slug,titleRu:title(meta.titleRu),titleEn:title(meta.titleEn),markdownRu:markdown(en[0]),markdownEn:markdown(en[1]),updatedAt:typeof meta.updatedAt==='string'&&Number.isFinite(Date.parse(meta.updatedAt))?meta.updatedAt:null,revision:digest(text)};
 return result;
}
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export {esc as escapeHtml};
function safeHref(input){
 if(input.startsWith('#')&&/^#[a-z0-9_-]*$/i.test(input))return input;
 if(input.startsWith('/')&&!input.startsWith('//')&&!input.includes('\\')&&!/[\x00-\x20]/.test(input))return input;
 try{const url=new URL(input);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null}catch{return null}
}
function inline(text){
 // Parse from raw text; no raw HTML is ever trusted, including any content that resembles HTML.
 const rx=/`([^`\n]+)`|\[([^\[\]\n]+)\]\(([^()\s]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
 let out='',at=0;
 for(const x of text.matchAll(rx)){out+=esc(text.slice(at,x.index)); at=x.index+x[0].length;
   if(x[1]!==undefined)out+='<code>'+esc(x[1])+'</code>';
   else if(x[2]!==undefined){const href=safeHref(x[3]);out+=href?'<a href="'+esc(href)+'"'+(href.startsWith('https:')?' rel="noopener noreferrer"':'')+'>'+esc(x[2])+'</a>':esc(x[2]);}
   else if(x[4]!==undefined)out+='<strong>'+esc(x[4])+'</strong>';
   else out+='<em>'+esc(x[5])+'</em>';
 }
 return out+esc(text.slice(at));
}
export function renderMarkdown(md){
 if(typeof md!=='string')return '';
 const lines=normalize(md).split('\n'); let out=[],paragraph=[],list=null,fence=false,code=[];
 const flush=()=>{if(paragraph.length){out.push('<p>'+inline(paragraph.join(' '))+'</p>');paragraph=[]}if(list){out.push('</'+list+'>');list=null}};
 for(const line of lines){
  if(fence){if(/^\s*```\s*$/.test(line)){out.push('<pre><code>'+esc(code.join('\n'))+'</code></pre>');code=[];fence=false}else code.push(line);continue}
  if(/^\s*```[a-zA-Z0-9_-]*\s*$/.test(line)){flush();fence=true;continue}
  const special=renderSpecialBlock(line);if(special!==null){flush();out.push(special);continue}
  const heading=line.match(/^(#{1,6})\s+(.+)$/);
  if(heading){flush();const n=heading[1].length;out.push('<h'+n+'>'+inline(heading[2])+'</h'+n+'>');continue}
  if(/^\s*---\s*$/.test(line)){flush();out.push('<hr>');continue}
  const item=line.match(/^\s*(?:([-+*])|(\d+)\.)\s+(.+)$/);
  if(item){if(paragraph.length)flush();const kind=item[2]?'ol':'ul';if(list!==kind){if(list)out.push('</'+list+'>');list=kind;out.push('<'+list+'>')}out.push('<li>'+inline(item[3])+'</li>');continue}
  const quote=line.match(/^>\s?(.*)$/);if(quote){flush();out.push('<blockquote>'+inline(quote[1])+'</blockquote>');continue}
  if(!line.trim()){flush();continue}
  if(list)flush();paragraph.push(line.trim());
 }
 if(fence)out.push('<pre><code>'+esc(code.join('\n'))+'</code></pre>');
 flush();return out.join('\n');
}
async function scan(dir,rel=''){
 let entries;try{entries=await fs.readdir(dir,{withFileTypes:true})}catch(e){if(e.code==='ENOENT')return [];throw e};
 const results=[];
 for(const e of entries){
  if(e.isSymbolicLink())throw fail(400,'Symbolic links are not allowed in wiki content');
  if(e.isDirectory()){results.push(...await scan(path.join(dir,e.name),rel?rel+'/'+e.name:e.name));continue}
  if(e.isFile()&&e.name.endsWith('.mdx')){const slug=(rel?rel+'/':'')+e.name.slice(0,-4);validateSlug(slug);results.push(slug)}
 }
 return results.sort();
}
async function safeFile(base,slug){
 validateSlug(slug);
 const parts=slug.split('/');
 const dirs=[base]; let next=base;
 for(const part of parts.slice(0,-1)){next=path.join(next,part);dirs.push(next)}
 const target=path.join(next,parts.at(-1)+'.mdx');
 for(const p of [...dirs,target]){
  try{const stat=await fs.lstat(p);if(stat.isSymbolicLink())throw fail(400,'Symbolic links are not allowed in wiki content');}
  catch(e){if(e.code!=='ENOENT')throw e}
 }
 return target;
}
async function atomic(file,txt){
 await fs.mkdir(path.dirname(file),{recursive:true});
 const temp=file+'.'+randomUUID()+'.tmp';try{await fs.writeFile(temp,txt,{encoding:'utf8',flag:'wx'});await fs.rename(temp,file)}finally{await fs.rm(temp,{force:true})}
}
function normalizeGithub(config){
 if(config===null||config===false)return null;
 config=config??(process.env.WIKI_GITHUB_REPO||process.env.WIKI_GITHUB_TOKEN?{repo:process.env.WIKI_GITHUB_REPO,token:process.env.WIKI_GITHUB_TOKEN,branch:process.env.WIKI_GITHUB_BRANCH,pathPrefix:process.env.WIKI_GITHUB_PATH}:null);
 if(!config)return null;
 if(!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(config.repo??'')||typeof config.token!=='string'||!config.token)throw fail(503,'Incomplete Wiki GitHub configuration');
 const branch=config.branch||'main', prefix=config.pathPrefix||'content';
 if(!/^[a-zA-Z0-9_./-]{1,140}$/.test(branch)||branch.split('/').some(x=>!x||x==='.'||x==='..')||!prefix.split('/').every(x=>/^[a-zA-Z0-9_-]+$/.test(x)))throw fail(503,'Invalid Wiki GitHub configuration');
 return {repo:config.repo,token:config.token,branch,prefix};
}
async function commitGithub(config,slug,oldRaw,newRaw,fetchImpl,authorize){
 const api='https://api.github.com/repos/'+config.repo+'/contents/'+[...config.prefix.split('/'),...slug.split('/').slice(0,-1),slug.split('/').at(-1)+'.mdx'].map(encodeURIComponent).join('/');
 const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+config.token,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
 let response;
 try{response=await fetchImpl(api+'?ref='+encodeURIComponent(config.branch),{headers,redirect:'error',signal:AbortSignal.timeout(10000)})}catch{throw fail(502,'Wiki GitHub could not be reached')}
 let sha;
 if(response.ok){
  let info;try{info=await response.json()}catch{throw fail(502,'Invalid Wiki GitHub response')}
  if(typeof info.sha!=='string'||info.encoding!=='base64'||typeof info.content!=='string')throw fail(502,'Invalid Wiki GitHub file');
  const remote=Buffer.from(info.content,'base64').toString('utf8');
  if(!oldRaw||digest(remote)!==digest(oldRaw))throw fail(409,'Wiki GitHub version differs from local version; sync before saving');
  sha=info.sha;
 }else if(response.status===404&&oldRaw!==null)throw fail(409,'Wiki GitHub page was removed; sync before saving'); else if(response.status!==404)throw fail(502,'Wiki GitHub read failed');
 const body={message:'Update wiki page '+slug,content:Buffer.from(newRaw,'utf8').toString('base64'),branch:config.branch};
 if(sha)body.sha=sha;
 await authorize?.();
 try{response=await fetchImpl(api,{headers,method:'PUT',body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(12000)})}catch{throw fail(502,'Wiki GitHub commit failed')}
 if(response.status===409||response.status===422)throw fail(409,'Wiki GitHub could not commit this revision; sync before saving');
 if(!response.ok)throw fail(502,'Wiki GitHub commit failed');
}
export function createWikiStore({dataDir=seedDir,github,fetchImpl=globalThis.fetch}={}){
 const base=path.resolve(dataDir),gh=normalizeGithub(github);
 const history=base===seedDir?path.join(here,'.history'):path.join(path.dirname(base),'history');
 let ready,queue=Promise.resolve();
 function ensure(){
  if(!ready)ready=(async()=>{await fs.mkdir(base,{recursive:true});const stat=await fs.lstat(base);if(stat.isSymbolicLink())throw fail(400,'Invalid Wiki directory');
   if(base!==seedDir&&!(await scan(base)).length){for(const slug of await scan(seedDir)){const file=await safeFile(base,slug);await atomic(file,await fs.readFile(await safeFile(seedDir,slug),'utf8'));}}
  })();return ready;
 }
 async function raw(slug){
  const file=await safeFile(base,slug);
  try{return {file,text:await fs.readFile(file,'utf8')}}catch(e){if(e.code==='ENOENT')return {file,text:null};throw e}
 }
 async function getPage(slug){validateSlug(slug);await ensure();const v=await raw(slug);return v.text===null?null:decodePage(slug,v.text)}
 async function listPages(){await ensure();return Promise.all((await scan(base)).map(async slug=>{const p=await getPage(slug);const {markdownRu,markdownEn,...item}=p;return item}))}
 function savePage(slug,input,{actorId,authorize}={}){
  const op=queue.then(async()=>{
   validateSlug(slug);if(!input||typeof input!=='object')throw fail(400,'Invalid Wiki page');await ensure();
   const old=await raw(slug),current=old.text===null?null:decodePage(slug,old.text);
   if((current&&input.revision!==current.revision)||(!current&&input.revision!==undefined&&input.revision!==null))throw fail(409,'Wiki page changed, reload before editing');
   const encoded=encodePage(input);
   if(gh)await commitGithub(gh,slug,old.text,encoded,fetchImpl,authorize);
   else await authorize?.();
   if(current){const historyFile=path.join(history,...slug.split('/'),current.revision+'.mdx');await fs.mkdir(path.dirname(historyFile),{recursive:true});try{await fs.writeFile(historyFile,old.text,{encoding:'utf8',flag:'wx'})}catch(e){if(e.code!=='EEXIST')throw e}}
   await atomic(old.file,encoded);return decodePage(slug,encoded);
  });
  queue=op.catch(()=>{});return op;
 }
 async function renderPage(slug,lang='ru'){const p=await getPage(slug);return p?renderMarkdown(lang==='en'?p.markdownEn:p.markdownRu):null}
 const mediaDir=path.join(base,'_media');
 const mediaName=/^[0-9a-f]{64}\.(?:png|jpg|webp|gif)$/;
 function mediaType(bytes){
  if(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return ['png','image/png'];
  if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return ['jpg','image/jpeg'];
  if(['GIF87a','GIF89a'].includes(bytes.subarray(0,6).toString()))return ['gif','image/gif'];
  if(bytes.length>=12&&bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return ['webp','image/webp'];
  throw fail(415,'Only PNG, JPG, WEBP or GIF images are allowed');
 }
 async function checkMediaDir(create=false){await ensure();if(create)await fs.mkdir(mediaDir,{recursive:true});try{const info=await fs.lstat(mediaDir);if(info.isSymbolicLink()||!info.isDirectory())throw fail(400,'Invalid wiki media directory');return true}catch(e){if(e.code==='ENOENT')return false;throw e}}
 async function getMedia(name){if(typeof name!=='string'||!mediaName.test(name))throw fail(404,'Image not found');if(!await checkMediaDir())throw fail(404,'Image not found');const file=path.join(mediaDir,name);let bytes;try{const info=await fs.lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size>5*1024*1024)throw fail(404,'Image not found');bytes=await fs.readFile(file)}catch(e){if(e.code==='ENOENT')throw fail(404,'Image not found');throw e}const [ext,type]=mediaType(bytes);if(name!==createHash('sha256').update(bytes).digest('hex')+'.'+ext)throw fail(404,'Image not found');return {name,type,bytes};}
 async function listMedia(){if(!await checkMediaDir())return [];const files=await fs.readdir(mediaDir,{withFileTypes:true});return files.filter(x=>x.isFile()&&mediaName.test(x.name)).map(x=>x.name)}
 async function publishMedia(name,bytes,authorize){
  if(!gh)return authorize?.();
  const url='https://api.github.com/repos/'+gh.repo+'/contents/'+[...gh.prefix.split('/'),'_media',name].map(encodeURIComponent).join('/');
  const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+gh.token,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
  let response;try{response=await fetchImpl(url+'?ref='+encodeURIComponent(gh.branch),{headers,redirect:'error',signal:AbortSignal.timeout(10000)})}catch{throw fail(502,'Wiki GitHub media unavailable')};
  if(response.ok){const info=await response.json();const sha=createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');if(info.sha!==sha)throw fail(409,'Wiki GitHub media differs');return authorize?.();}
  if(response.status!==404)throw fail(502,'Wiki GitHub media read failed');
  await authorize?.();
  try{response=await fetchImpl(url,{headers,method:'PUT',body:JSON.stringify({message:'Add wiki image '+name,content:bytes.toString('base64'),branch:gh.branch}),redirect:'error',signal:AbortSignal.timeout(20000)})}catch{throw fail(502,'Wiki GitHub media upload failed')}
  if(!response.ok)throw fail(502,'Wiki GitHub media upload failed');
 }
 function saveMedia(file,{authorize}={}){const op=queue.then(async()=>{
  if(!Buffer.isBuffer(file?.bytes)||!file.bytes.length||file.bytes.length>5*1024*1024)throw fail(413,'Image must be between 1 byte and 5 MB');
  const [ext,type]=mediaType(file.bytes);if(file.type!==type)throw fail(415,'Unexpected image type');
  const name=createHash('sha256').update(file.bytes).digest('hex')+'.'+ext;await checkMediaDir(true);const target=path.join(mediaDir,name);
  const existing=await fs.lstat(target).catch(e=>{if(e.code==='ENOENT')return null;throw e});
  if(existing){await getMedia(name);}else{
   let total=0;for(const entry of await listMedia()){const item=await fs.lstat(path.join(mediaDir,entry));if(item.isFile()&&!item.isSymbolicLink())total+=item.size;}
   if(total+file.bytes.length>250*1024*1024)throw fail(413,'Wiki image quota reached');
  }
  await publishMedia(name,file.bytes,authorize);
  if(!existing)await fs.writeFile(target,file.bytes,{flag:'wx',mode:0o644});
  return {name,type,url:'/wiki/assets/uploads/'+name};
 });queue=op.catch(()=>{});return op}
 return {getPage,listPages,savePage,renderPage,saveMedia,getMedia,listMedia};
}



