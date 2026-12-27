import {evaluate} from '@mdx-js/mdx';
import * as runtime from 'react/jsx-runtime';
import {createElement as h} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {wikiLink,wikiImage} from './blocks.mjs';
const allowed={Callout:new Set(['title']),Button:new Set(['href','text']),Image:new Set(['src','alt','caption','size','align'])};
function restrictMdx(){
 return tree=>{
  function visit(node){
   if(['mdxjsEsm','mdxFlowExpression','mdxTextExpression','html'].includes(node.type))throw Error('Executable content is not permitted in Wiki MDX');
   if(['mdxJsxFlowElement','mdxJsxTextElement'].includes(node.type)){
    if(!Object.hasOwn(allowed,node.name))throw Error('Unsupported Wiki MDX component: '+node.name);
    for(const attr of node.attributes||[])if(attr.type!=='mdxJsxAttribute'||!allowed[node.name].has(attr.name)||typeof attr.value!=='string')throw Error('Only literal component attributes are permitted');
   }
   for(const child of node.children||[])visit(child);
  }
  visit(tree);
 };
}
const a=({href,children})=>{const safe=wikiLink(href);return safe?h('a',{href:safe,...(safe.startsWith('https:')?{rel:'noopener noreferrer'}:{})},children):h('span',null,children)};
const img=({src,alt=''})=>{const safe=wikiImage(src);return safe?h('img',{src:safe,alt,loading:'lazy',decoding:'async',referrerPolicy:'no-referrer'}):null};
const components={
 a,img,
 Callout:({title,children})=>h('aside',{className:'wiki-callout',role:'note'},title?h('strong',null,title):null,children),
 Button:({href,text,children})=>{const safe=wikiLink(href);return safe?h('div',{className:'wiki-button-row wiki-align--left'},h('a',{className:'wiki-action btn btn-primary btn-small',href:safe,rel:safe.startsWith('https:')?'noopener noreferrer':undefined},text||children)):null},
 Image:({src,alt,caption,size,align})=>{if(!wikiImage(src))return null;return h('figure',{className:'wiki-image wiki-image--'+(['small','medium','full'].includes(size)?size:'full')+' wiki-align--'+(['left','center','right'].includes(align)?align:'center')},h(img,{src,alt}),caption?h('figcaption',null,caption):null)}
};
export async function renderMdx(source){
 const mod=await evaluate(source,{...runtime,remarkPlugins:[restrictMdx]});
 return renderToStaticMarkup(h(mod.default,{components}));
}
