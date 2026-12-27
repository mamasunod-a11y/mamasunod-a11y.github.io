// Shared safe, portable Wiki block syntax. A page remains Markdown with one-line JSON blocks.
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const align=x=>['left','center','right'].includes(x)?x:'center';
const size=x=>['small','medium','full'].includes(x)?x:'full';
const text=x=>typeof x==='string'?x:'';
export function wikiLink(value){
 if(typeof value!=='string'||/[\u0000-\u0020\\]/.test(value))return null;
 if(/^\/(?!\/)/.test(value))return value;
 if(/^#[\p{L}\p{N}_-]+$/u.test(value))return value;
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null}catch{return null}
}
export function wikiImage(value){
 const url=wikiLink(value);
 if(!url)return null;
 if(/^\/wiki\/assets\/uploads\/[0-9a-f]{64}\.(png|jpg|webp|gif)$/.test(url))return url;
 if(/^\/assets\/img\/[a-zA-Z0-9_./-]+\.(png|jpg|jpeg|webp|gif)$/i.test(url)&&!url.includes('..'))return url;
 return url.startsWith('https://')?url:null;
}
function directive(line){
 const m=String(line).match(/^:::carrot-(image|button|row)\s+(.+)$/);if(!m)return null;
 try{const a=JSON.parse(m[2]);if(!a||typeof a!=='object'||Array.isArray(a))return null;
  if(m[1]==='image')return {type:'image',src:text(a.src),alt:text(a.alt),caption:text(a.caption),size:size(a.size),align:align(a.align)};
  if(m[1]==='row')return {type:'row',align:align(a.align),items:Array.isArray(a.items)?a.items.slice(0,5).map(x=>({text:text(x?.text),href:text(x?.href)})):[]};
  return {type:'button',href:text(a.href),text:text(a.text),align:align(a.align)};
 }catch{return null}
}
export function parseBlocks(source=''){
 const out=[];let raw=[],fence=null;
 function flush(){if(raw.length){const value=raw.join('\n');const h=value.match(/^(#{1,6})\s+([^\n]+)$/);out.push(h?{type:'heading',level:h[1].length,text:h[2]}:value.trim()==='---'?{type:'separator'}:{type:'text',text:value});raw=[]}}
 for(const line of String(source).replace(/\r\n?/g,'\n').split('\n')){
  const mark=line.match(/^\s*(`{3,}|~{3,})/);
  if(fence){raw.push(line);if(mark&&mark[1][0]===fence){fence=null;flush()}continue}
  if(mark){flush();fence=mark[1][0];raw.push(line);continue}
  if(!line.trim()){flush();continue}
  const block=directive(line);
  if(block){flush();out.push(block);continue}
  if(/^(#{1,6})\s+/.test(line)||/^\s*---\s*$/.test(line)){flush();raw.push(line);flush();continue}
  raw.push(line);
 }
 flush();return out;
}
export function serializeBlocks(blocks){return blocks.map(b=>{
 if(b.type==='heading')return '#'.repeat(Math.max(1,Math.min(6,Number(b.level)||2)))+' '+text(b.text).replace(/[\r\n]/g,' ');
 if(b.type==='image')return ':::carrot-image '+JSON.stringify({src:text(b.src),alt:text(b.alt),caption:text(b.caption),size:size(b.size),align:align(b.align)});
 if(b.type==='button')return ':::carrot-button '+JSON.stringify({href:text(b.href),text:text(b.text),align:align(b.align)});
 if(b.type==='row')return ':::carrot-row '+JSON.stringify({align:align(b.align),items:(b.items??[]).slice(0,5).map(x=>({text:text(x.text),href:text(x.href)}))});
 if(b.type==='separator')return '---';return text(b.text);
}).join('\n\n');}
export function renderSpecialBlock(line){
 if(line.trim()==='---')return '<hr>';
 if(!/^:::carrot-(image|button|row)\b/.test(line))return null;
 const b=directive(line);if(!b)return '';
 if(b.type==='image'){
  const src=wikiImage(b.src);if(!src)return '';
  return '<figure class="wiki-image wiki-image--'+size(b.size)+' wiki-align--'+align(b.align)+'"><img src="'+escape(src)+'" alt="'+escape(b.alt)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer">'+(b.caption?'<figcaption>'+escape(b.caption)+'</figcaption>':'')+'</figure>';
 }
 if(b.type==='row'){
  const buttons=b.items.map(item=>{const href=wikiLink(item.href);return href&&item.text.trim()?'<a class="wiki-action btn btn-primary btn-small" href="'+escape(href)+'"'+(href.startsWith('https:')?' rel="noopener noreferrer"':'')+'>'+escape(item.text)+'</a>':''}).join('');
  return buttons?'<div class="wiki-button-row wiki-align--'+align(b.align)+'">'+buttons+'</div>':'';
 }
 const href=wikiLink(b.href);if(!href||!b.text.trim())return '';
 return '<div class="wiki-button-row wiki-align--'+align(b.align)+'"><a class="wiki-action btn btn-primary btn-small" href="'+escape(href)+'"'+(href.startsWith('https:')?' rel="noopener noreferrer"':'')+'>'+escape(b.text)+'</a></div>';
}
export async function translateBlocks(blocks,translate){
 const output=blocks.map(b=>({...b,...(b.type==="row"?{items:b.items.map(x=>({...x}))}:{})})),tasks=[];
 const field=(b,key)=>{if(text(b[key]).trim())tasks.push({text:b[key],set:v=>b[key]=v});};
 for(const b of output){
  if(b.type==='row'){for(const item of b.items)field(item,'text');continue}
  if(b.type==='heading'||b.type==='button'){field(b,'text');continue}
  if(b.type==='image'){field(b,'alt');field(b,'caption');continue}
  if(b.type!=='text'||/^\s*(?:```|~~~)/.test(b.text))continue;
  // Preserve code, Markdown links and formatting delimiters; translate prose between them.
  const lines=b.text.split('\n'),parts=lines.map(line=>line.split(/(`[^`]+`|!?\[[^\]\n]+\]\([^)\n]+\)|https?:\/\/[^\s]+|\*\*|__|~~|^\s*(?:[-*+]\s+|\d+\.\s+|>\s*))/g));
  const render=()=>b.text=parts.map(x=>x.join('')).join('\n');
  for(const row of parts)for(let i=0;i<row.length;i+=2){const v=row[i];if(!v?.trim()||!/[\p{L}]/u.test(v))continue;const pre=v.match(/^\s*/)[0],post=v.match(/\s*$/)[0];tasks.push({text:v.trim(),set:x=>{row[i]=pre+x+post;render()}})}
 }
 for(let i=0;i<tasks.length;i+=32){const chunk=tasks.slice(i,i+32);const result=await translate(chunk.map(x=>x.text));if(!Array.isArray(result)||result.length!==chunk.length||result.some(x=>typeof x!=='string'))throw Error('Incomplete translation');chunk.forEach((x,j)=>x.set(result[j]));}
 return output;
}