(() => {
 const valid = x => x==='ru'||x==='en';
 let lang='ru';
 try {const fromQuery=new URL(location.href).searchParams.get('lang'), stored=localStorage.getItem('carrot-language');lang=valid(fromQuery)?fromQuery:valid(stored)?stored:'ru'}catch{}
 const input=document.querySelector('[data-wiki-search]'), results=document.querySelector('#wiki-search-results');
 let index=null;
 function setLang(next){lang=next;document.documentElement.lang=lang;document.title=(lang==='en'?document.documentElement.dataset.titleEn:document.documentElement.dataset.titleRu)+' · Carrot Wiki';document.body.dataset.currentLang=lang;document.querySelectorAll('[data-change-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.changeLang===lang)));if(input)input.placeholder=lang==='ru'?'Найти статью…':'Find an article…';try{localStorage.setItem('carrot-language',lang)}catch{};if(input?.value)search();document.dispatchEvent(new Event("carrot-wiki-language"))}
 document.querySelectorAll('[data-change-lang]').forEach(b=>b.addEventListener('click',()=>setLang(b.dataset.changeLang)));
 async function search(){if(!input||!results)return;const q=input.value.trim().toLowerCase();results.replaceChildren();if(!q)return;
 try{if(!index){const resp=await fetch('/wiki/search-index.json',{credentials:'omit',cache:'no-cache'});if(!resp.ok)throw Error('search unavailable');index=await resp.json()}
 const needle=input.value.trim().toLowerCase();if(needle!==q)return;
 const title=lang==='en'?'titleEn':'titleRu',text=lang==='en'?'textEn':'textRu';const score=x=>{const label=String(x[title]).toLowerCase();return label===q?4:label.startsWith(q)?3:label.includes(q)?2:String(x[text]).toLowerCase().includes(q)?1:0};const matches=index.filter(x=>score(x)>0).sort((a,b)=>score(b)-score(a)).slice(0,10);
 if(!matches.length){results.textContent=lang==='en'?'No results':'Ничего не найдено';return}
 for(const p of matches){if(!/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(p.slug))continue;const a=document.createElement('a');a.href=p.slug==='introduction'?'/wiki/':'/wiki/'+p.slug;a.textContent=p[title];results.append(a)}
 }catch{results.textContent=lang==='en'?'Search unavailable':'Поиск недоступен'}}
 document.querySelector('[data-lang-toggle]')?.addEventListener('click',()=>setLang(lang==='ru'?'en':'ru'));if(input)input.addEventListener('input',search);setLang(lang);
})();

