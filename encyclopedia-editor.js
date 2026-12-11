import {IDENTITY_FIELDS,COLLECTIONS,DILEMMA_FIELDS} from './encyclopedia-structure.js';
import {renderCodexProfile} from './encyclopedia-view.js';
const make=(tag,text='')=>{const node=document.createElement(tag);node.textContent=text;return node};
export function setupStructuredEditor(){
 const root=document.getElementById('entry-structured');if(!root)return {fill(){},read(){return {}},clearPreview(){}};
 const groups=new Map(),identity={};
 function input(label,max,multiline=true){const host=make('label',label),field=make(multiline?'textarea':'input');if(multiline)field.rows=3;else field.type='text';field.maxLength=max;host.append(field);return {host,field}}
 for(const [key,[label,max]]of Object.entries(IDENTITY_FIELDS)){const field=input(label+' (optional)',max,false);identity[key]=field.field;document.getElementById('entry-basic-identity').append(field.host)}
 const keywords=input('Keywords (one per line, maximum 10)',409,true);identity.keywords=keywords.field;document.getElementById('entry-basic-identity').append(keywords.host);
 for(const [key,schema]of Object.entries(COLLECTIONS)){
  const group=make('details'),summary=make('summary',schema.label+' (optional)'),rows=make('div'),add=make('button','Add '+schema.label+' entry');group.className='entry-collection';add.type='button';group.append(summary,rows,add);root.append(group);
  const state={group,rows,items:[],schema};groups.set(key,state);
  function render(){rows.replaceChildren();state.items.forEach((data,index)=>{const card=make('fieldset'),legend=make('legend',schema.label+' '+(index+1));card.className='entry-repeat-row';card.append(legend);const fields={};
   for(const [name,[label,max]]of Object.entries(schema.fields)){const item=input(label,name==='options'?723:max,!['correctIndex','imageUrl','name','title','label','value','source'].includes(name));fields[name]=item.field;
    item.field.value=name==='correctIndex'?String((data[name]??0)+1):Array.isArray(data[name])?data[name].join('\n'):data[name]||'';
    if(name==='correctIndex'){item.field.type='number';item.field.min='1';item.field.max='4'}
    item.field.addEventListener('input',()=>{data[name]=name==='correctIndex'?Number(item.field.value)-1:name==='options'?item.field.value.split('\n').map(s=>s.trim()).filter(Boolean):item.field.value});card.append(item.host);
   }
   const actions=make('div');actions.className='entry-row-actions';for(const [label,delta]of [['Move up',-1],['Move down',1]]){const move=make('button',label);move.type='button';move.disabled=index+delta<0||index+delta>=state.items.length;move.setAttribute('aria-label',`${label}: ${schema.label} ${index+1}`);move.addEventListener('click',()=>{[state.items[index],state.items[index+delta]]=[state.items[index+delta],state.items[index]];render();state.rows.children[index+delta].querySelector('input,textarea').focus()});actions.append(move)}
   const remove=make('button','Remove');remove.type='button';remove.setAttribute('aria-label',`Remove ${schema.label} ${index+1}`);remove.addEventListener('click',()=>{state.items.splice(index,1);render();(state.rows.children[Math.min(index,state.items.length-1)]?.querySelector('input,textarea')||add).focus()});actions.append(remove);card.append(actions);rows.append(card);
  });add.disabled=state.items.length>=schema.max}
  state.render=render;add.addEventListener('click',()=>{if(state.items.length>=schema.max)return;state.items.push(key==='questions'?{options:['',''],correctIndex:0}:{});render();rows.lastElementChild.querySelector('input,textarea').focus()});
 }
 const dilemma=make('details');dilemma.className='entry-collection';dilemma.append(make('summary','Moral Dilemma (optional)'));const enabled=make('input');enabled.type='checkbox';const label=make('label','Include a moral dilemma');label.append(enabled);dilemma.append(label);const dilemmaFields={};for(const [key,[text,max]]of Object.entries(DILEMMA_FIELDS)){const item=input(text,key==='positions'?883:max);dilemmaFields[key]=item.field;dilemma.append(item.host)}root.append(dilemma);
 const preview=document.getElementById('entry-preview');
 return {
  fill(entry={}){for(const [key,field]of Object.entries(identity))field.value=Array.isArray(entry[key])?entry[key].join('\n'):entry[key]||'';for(const [key,state]of groups){state.items=JSON.parse(JSON.stringify(entry[key]||[]));state.render();state.group.open=false}enabled.checked=!!entry.dilemma;for(const [key,field]of Object.entries(dilemmaFields))field.value=Array.isArray(entry.dilemma?.[key])?entry.dilemma[key].join('\n'):entry.dilemma?.[key]||'';dilemma.open=false;preview.replaceChildren();preview.hidden=true},
  read(){const data={};for(const [key,field]of Object.entries(identity))if(field.value.trim())data[key]=key==='keywords'?field.value.split('\n').map(s=>s.trim()).filter(Boolean):field.value;for(const [key,state]of groups)if(state.items.length)data[key]=state.items;if(enabled.checked)data.dilemma=Object.fromEntries(Object.entries(dilemmaFields).map(([key,field])=>[key,key==='positions'?field.value.split('\n').map(s=>s.trim()).filter(Boolean):field.value]));return data},
  clearPreview(){preview.replaceChildren();preview.hidden=true},
  preview(data){preview.hidden=false;const label=make('p','Private preview — not published. Changes are saved only with Save entry.');const host=make('article');host.className='encyclopedia-detail';preview.replaceChildren(label,host);renderCodexProfile(host,data,null,{idPrefix:'entry-preview'});preview.scrollIntoView({block:'start'})}
 };
}
