import test from 'node:test';
import assert from 'node:assert/strict';
import * as wiki from '../assets/wiki-tools-v3.mjs';
const ruleSections=(...args)=>wiki.ruleSections(...args);

test('rules navigation follows real rule numbers and nested sections',()=>{
 const entries=[
  {heading:true,id:'intro',text:'Правила созданы для игроков'},
  {rule:'0.0'},{rule:'0.1'},
  {heading:true,id:'warnings',text:'предупреждения'},
  {heading:true,id:'chat',text:'общение'},{rule:'1.0'},
  {heading:true,id:'game',text:'игровой процесс'},
  {heading:true,id:'build',text:'постройки'},{rule:'5.0'},
  {heading:true,id:'grief',text:'гриферство - убийства'},{rule:'6.0'},
  {heading:true,id:'guild',text:'кланы или гильдии'},{rule:'7.0'}
 ];
 assert.deepEqual(ruleSections(entries,'ru'),[
 {id:'intro',number:'0',label:'Общие положения'},
 {id:'chat',number:'1',label:'Общение'},
 {id:'build',number:'5',label:'Постройки'},
 {id:'grief',number:'6',label:'Гриферство - убийства'},
 {id:'guild',number:'7',label:'Кланы или гильдии'}
 ]);
 assert.equal(ruleSections(entries,'en')[0].label,'General provisions');
});

test('rules TOC excludes explanatory headings but normal articles keep all heading levels',()=>{
 const tags=['H1','H2','H3','H4','H5','H6'];
 assert.deepEqual(tags.filter(tag=>wiki.showTocHeading(tag,true)),['H1','H2']);
 assert.deepEqual(tags.filter(tag=>wiki.showTocHeading(tag,false)),tags);
});
