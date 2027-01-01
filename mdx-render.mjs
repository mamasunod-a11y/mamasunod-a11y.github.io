import {evaluate} from '@mdx-js/mdx';
import remarkGfm from 'remark-gfm';
import * as runtime from 'react/jsx-runtime';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {wikiLink,wikiImage} from './blocks.mjs';
const allowed={Callout:new Set(['title']),Button:new Set(['href','text']),Image:new Set(['src','alt','caption','size','align'])};
function restrictMdx(){
 return tree=>{
  function visit(node){
   if(['link','image','definition'].includes(node.type)&&!node.url?.trim())throw Error('Empty Wiki destination');
   if(['mdxjsEsm','mdxFlowExpression','mdxTextExpression','html'].includes(node.type))throw Error('Executable content is not permitted in Wiki MDX');
   if(['mdxJsxFlowElement','mdxJsxTextElement'].includes(node.type)){
    const required={Button:'href',Image:'src'}[node.name];
    if(required&&!node.attributes.some(a=>a.name===required&&typeof a.value==='string'&&a.value.trim()))throw Error('Empty Wiki destination');
    if(!Object.hasOwn(allowed,node.name))throw Error('Unsupported Wiki MDX component: '+node.name);
    for(const attr of node.attributes||[])if(attr.type!=='mdxJsxAttribute'||!allowed[node.name].has(attr.name)||typeof attr.value!=='string')throw Error('Only literal component attributes are permitted');
   }
   for(const child of node.children||[])visit(child);
  }
  visit(tree);
 };
}
function markdownHref(href){
 const safe=wikiLink(href);if(safe)return safe;
 if(typeof href!=='string'||/[\u0000-\u0020\\]/.test(href)||href.startsWith('//'))return null;
 if(/^https?:\/\//i.test(href)){try{const u=new URL(href);return u.username||u.password?null:u.href}catch{return null}}
 if(/^mailto:[^@\s:]+@[^@\s:]+$/i.test(href))return href;
 if(!/^[a-z][a-z0-9+.-]*:/i.test(href)&&!href.includes(':'))return href;
 return null;
}
const a=({href,children,id,className,title,...props})=>{const safe=markdownHref(href);return safe?h('a',{href:safe,id,className,title,'aria-describedby':props['aria-describedby'],'aria-label':props['aria-label'],'data-footnote-ref':props['data-footnote-ref'],'data-footnote-backref':props['data-footnote-backref'],...(/^https?:/.test(safe)?{rel:'noopener noreferrer'}:{})},children):h('span',null,children)};
const table=({children})=>h('div',{className:'wiki-table-scroll',tabIndex:0},h('table',null,children));
const cell=tag=>({children,align,style})=>{const value=align||style?.textAlign;return h(tag,['left','center','right'].includes(value)?{'data-align':value}:null,children)};
function namespaceFootnotes(lang){
 return ()=>tree=>{function visit(n){if(n.properties){if(n.properties.id==='footnote-label')n.properties.id='wiki-'+lang+'-footnote-label';if(n.properties.ariaDescribedBy){const values=Array.isArray(n.properties.ariaDescribedBy)?n.properties.ariaDescribedBy:[n.properties.ariaDescribedBy];n.properties.ariaDescribedBy=values.map(x=>x==='footnote-label'?'wiki-'+lang+'-footnote-label':x)}}for(const child of n.children||[])visit(child)}visit(tree)};
}
const img=({src,alt=''})=>{const safe=wikiImage(src);return safe?h('img',{src:safe,alt,loading:'lazy',decoding:'async',referrerPolicy:'no-referrer'}):null};
const components={
 a,img,table,th:cell('th'),td:cell('td'),
 Callout:({title,children})=>h('aside',{className:'wiki-callout',role:'note'},title?h('strong',null,title):null,children),
 Button:({href,text,children})=>{const safe=wikiLink(href);return safe?h('div',{className:'wiki-button-row wiki-align--left'},h('a',{className:'wiki-action btn btn-primary btn-small',href:safe,rel:safe.startsWith('https:')?'noopener noreferrer':undefined},text||children)):null},
 Image:({src,alt,caption,size,align})=>{if(!wikiImage(src))return null;return h('figure',{className:'wiki-image wiki-image--'+(['small','medium','full'].includes(size)?size:'full')+' wiki-align--'+(['left','center','right'].includes(align)?align:'center')},h(img,{src,alt}),caption?h('figcaption',null,caption):null)}
};
export async function renderMdx(source,{lang='ru'}={}){
 lang=lang==='en'?'en':'ru';
 const mod=await evaluate(source,{...runtime,remarkPlugins:[remarkGfm,restrictMdx],remarkRehypeOptions:{clobberPrefix:'wiki-'+lang+'-',footnoteLabel:lang==='ru'?'Сноски':'Footnotes',footnoteBackLabel:lang==='ru'?'Вернуться к тексту':'Back to text',footnoteLabelProperties:{className:['wiki-footnotes-title']}},rehypePlugins:[namespaceFootnotes(lang)]});
 return renderToStaticMarkup(h(mod.default,{components}));
}
