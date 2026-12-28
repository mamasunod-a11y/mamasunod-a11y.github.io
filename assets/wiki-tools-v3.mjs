export function ruleSections(entries,lang='ru'){
 const result=[],seen=new Set();let heading=null;
 for(const entry of entries){
  if(entry.heading){heading=entry;continue}
  const match=String(entry.rule||'').match(/^(\d+)\.\d+$/);
  if(!heading?.id||!match||seen.has(match[1]))continue;
  const number=match[1],raw=heading.text.trim().replace(/^\d+[.)]?\s+/,'');
  const label=number==='0'?(lang==='en'?'General provisions':'Общие положения'):raw.charAt(0).toLocaleUpperCase(lang==='en'?'en':'ru')+raw.slice(1);
  seen.add(number);result.push({id:heading.id,number,label});
 }
 return result;
}
// Keep explanatory subheadings in the Rules article, but out of its compact table of contents.
export function showTocHeading(tagName,isRules=false){
 return !isRules||tagName==='H1'||tagName==='H2';
}
// Shared article navigation for the local portal and GitHub Pages wiki.
export function mountWikiTools(root=document){
 const shell=root.querySelector('[data-wiki-layout]');if(!shell)return()=>{};
 const article=shell.querySelector('[data-wiki-article]'),toc=shell.querySelector('[data-wiki-toc]'),rulesLinks=article?.querySelector('[data-wiki-rule-links]');
 if(!article||!toc)return()=>{};
 let raf=0,list=[],anchors=[];
 function visible(el){const language=el.closest('[data-language]');return !language||language.dataset.language===(document.documentElement.lang==='en'?'en':'ru')}
 function rebuild(){
  article.querySelectorAll('[data-wiki-heading-id]').forEach(h=>{h.removeAttribute('id');delete h.dataset.wikiHeadingId});
  let headings=[...article.querySelectorAll('.wiki-doc-body h1,.wiki-doc-body h2,.wiki-doc-body h3,.wiki-doc-body h4,.wiki-doc-body h5,.wiki-doc-body h6')].filter(visible);
  if(!headings.length){const h=article.querySelector('h1');if(h)headings=[h]}
  const used=new Set();toc.replaceChildren();
  anchors=headings.map(h=>{
   const headingText=(h.innerText||h.textContent).trim();const stem=headingText.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,85)||'section';
   let id=h.id;if(!id){id='wiki-'+stem;let n=2;while(used.has(id)||document.getElementById(id))id='wiki-'+stem+'-'+n++;h.id=id;h.dataset.wikiHeadingId='true'}used.add(id);
   return {h,headingText};
  });
  const eligible=anchors.filter(item=>showTocHeading(item.h.tagName,Boolean(rulesLinks)));
  list=(eligible.length?eligible:anchors).map(item=>{
   const {h,headingText}=item,a=document.createElement('a');a.href='#'+encodeURIComponent(h.id);a.textContent=headingText;a.className=h.tagName==='H3'||h.tagName==='H4'?'wiki-toc-sub':'';
   toc.append(a);return {...item,a};
  });
  if(rulesLinks){
   rulesLinks.replaceChildren();
   const lang=document.documentElement.lang==='en'?'en':'ru';
   rulesLinks.setAttribute('aria-label',lang==='en'?'Rule sections':'Разделы правил');
   const entries=[...article.querySelectorAll('.wiki-doc-body h1,.wiki-doc-body h2,.wiki-doc-body h3,.wiki-doc-body h4,.wiki-doc-body h5,.wiki-doc-body h6,.wiki-doc-body p')].filter(el=>visible(el)&&!el.closest('.footnotes')).map(el=>{
    if(/^H[1-6]$/.test(el.tagName))return {heading:true,id:el.id,text:(el.innerText||el.textContent).trim()};
    const code=el.firstElementChild;return {rule:code?.tagName==='CODE'&&el.textContent.trim().startsWith(code.textContent.trim())?code.textContent.trim():''};
   });
   let sections=ruleSections(entries,lang);
   if(!sections.length){const eligible=anchors.filter(item=>item.h.closest('.wiki-doc-body')&&!item.h.closest('.footnotes'));const level=Math.min(...eligible.map(item=>Number(item.h.tagName.slice(1))));sections=eligible.filter(item=>Number(item.h.tagName.slice(1))===level).map((item,i)=>{const parsed=item.headingText.match(/^\s*(\d+)[.)]?\s+(.+)$/);return {id:item.h.id,number:parsed?parsed[1]:String(i+1),label:parsed?parsed[2]:item.headingText}})}
   for(const entry of sections){const a=document.createElement('a');a.href='#'+encodeURIComponent(entry.id);const number=document.createElement('span');number.className='wiki-rule-number';number.textContent=entry.number;const label=document.createElement('span');label.textContent=entry.label;a.append(number,label);rulesLinks.append(a)}
  }
  update();
 }
 function update(){raf=0;let active=list[0];for(const item of list){if(item.h.getBoundingClientRect().top<=130)active=item;else break}
  for(const item of list){if(item===active)item.a.setAttribute('aria-current','location');else item.a.removeAttribute('aria-current')}
 }
 function schedule(){if(!raf)raf=requestAnimationFrame(update)}
 function toggle(e){const btn=e.target.closest('[data-wiki-toggle]');if(!btn)return;btn.setAttribute('aria-expanded',String(btn.getAttribute('aria-expanded')!=='true'));e.stopPropagation()}
 function jump(){if(!location.hash)return;let id;try{id=decodeURIComponent(location.hash.slice(1))}catch{return}const target=anchors.find(x=>x.h.id===id)?.h;if(target)requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'instant'}))}
 rebuild();jump();shell.addEventListener('click',toggle);window.addEventListener('scroll',schedule,{passive:true});document.addEventListener('carrot-wiki-language',rebuild);
 return()=>{shell.removeEventListener('click',toggle);window.removeEventListener('scroll',schedule);document.removeEventListener('carrot-wiki-language',rebuild);if(raf)cancelAnimationFrame(raf)};
}


