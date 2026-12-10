import {normalizeSearch} from './encyclopedia-data.js';
import {validEvidence} from './case-content.js';
import {renderPortrait} from './portraits.js';

// Presentation keys only: teacher-defined tradition labels remain untouched.
export function traditionTheme(value){
 const label=normalizeSearch(value);
 const themes={greek:'greek',egyptian:'egyptian',norse:'norse',roman:'roman',mesopotamian:'mesopotamian',celtic:'celtic'};
 for(const [word,theme] of Object.entries(themes))if(label===word||label===word+' mythology')return theme;
 return 'default';
}
export function summaryPreview(value,max=155){
 const text=String(value||'').replace(/\s+/g,' ').trim();
 if(text.length<=max)return text;
 const end=text.lastIndexOf(' ',max);return text.slice(0,end>max/2?end:max).trimEnd()+'…';
}
export function contentSections(entry){
 return [['introduction','Overview'],['biography','Biography'],['actions','Myths & Legends'],['perspectives','Perspectives'],['sources','Sources']].filter(([key])=>typeof entry[key]==='string'&&entry[key].trim());
}
export function randomLegend(entries,current='',random=Math.random){
 const published=entries.filter(entry=>entry.status==='published'),others=published.filter(entry=>entry.id!==current),pool=others.length?others:published;
 return pool.length?pool[Math.min(pool.length-1,Math.max(0,Math.floor(random()*pool.length)))].id:null;
}
function element(tag,value='',className=''){
 const node=document.createElement(tag);node.textContent=value;if(className)node.className=className;return node;
}
function prose(host,value){
 // Blank lines delimit paragraphs; meaningful single line breaks and lists stay literal.
 for(const paragraph of value.replace(/\r\n?/g,'\n').split(/\n[\t ]*\n/))if(paragraph.trim())host.append(element('p',paragraph,'encyclopedia-prose'));
}
function bibliography(host,value){
 const list=element('ol','','codex-bibliography');
 for(const line of value.replace(/\r\n?/g,'\n').split('\n')){
  if(!line.trim())continue;
  const item=element('li');let offset=0;
  for(const match of line.matchAll(/https?:\/\/[^\s<>"']+/gi)){
   const url=match[0].replace(/[.,;!?]+$/,'');
   if(!validEvidence(url,url))continue;
   item.append(element('span',line.slice(offset,match.index)));
   const link=element('a',url);link.href=url;link.target='_blank';link.rel='noopener noreferrer';item.append(link);offset=match.index+url.length;
  }
  item.append(element('span',line.slice(offset)));list.append(item);
 }
 host.append(list);
}
function portrait(entry){
 const frame=element('div','','trial-portrait encyclopedia-portrait');renderPortrait(frame,entry.portraitUrl,`Portrait of ${entry.name}`);return frame;
}
export function renderCodexGallery(host,entries,related){
 host.replaceChildren();
 for(const entry of entries){
  const card=element('article','','encyclopedia-card');card.setAttribute('data-theme',traditionTheme(entry.tradition));
  const art=portrait(entry),body=element('div','','codex-card-copy');
  const link=element('a','Explore Legend','codex-explore');link.href='who-is-who.html?character='+encodeURIComponent(entry.id);link.setAttribute('aria-label','Explore the legend of '+entry.name);link.setAttribute('data-character',entry.id);
  body.append(element('p',entry.tradition,'encyclopedia-tradition'),element('h2',entry.name),element('p',summaryPreview(entry.introduction),'codex-preview'),link);
  // Retain existing verified related links without repeating portraits or research text.
  const info=related.get(entry.relatedTrialId);if(info?.href){const trial=element('a',info.label,'encyclopedia-related codex-card-case');trial.href=info.href;body.append(trial)}
  card.append(art,body);host.append(card);
 }
}
export function renderRelatedCase(host,info){
 host.replaceChildren();host.hidden=!info?.href;if(!info?.href)return;
 host.append(element('h3','From the Court of Modern Olympos'));
 const link=element('a','','encyclopedia-related codex-court-case'),copy=element('span',info.label);
 link.href=info.href;
 if(info.portraitUrl){const frame=element('div','','trial-portrait codex-case-portrait');renderPortrait(frame,info.portraitUrl,'Related court case');link.append(frame)}
 link.append(copy,element('span','Open case →','codex-case-action'));host.append(link);
}
export function renderCodexProfile(host,entry,info){
 host.replaceChildren();host.setAttribute('data-theme',traditionTheme(entry.tradition));
 const head=element('header','','encyclopedia-detail-header'),intro=element('div','','codex-introduction');
 const back=element('a','← Return to the gallery','codex-back');back.href='who-is-who.html';back.setAttribute('data-gallery','');
 const name=element('h2',entry.name);name.tabIndex=-1;name.id='codex-character-name';
 intro.append(back,element('p',entry.tradition,'encyclopedia-tradition'),name,element('p',entry.introduction,'codex-summary'));head.append(portrait(entry),intro);host.append(head);
 const nav=element('div','','codex-tabs');nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Character research');host.append(nav);
 const tabs=[],panels=[];
 function activate(index,focus=false){
  tabs.forEach((tab,i)=>{const active=i===index;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;panels[i].hidden=!active});
  if(focus)tabs[index].focus();
 }
 for(const [key,label] of contentSections(entry)){
  const index=tabs.length,tab=element('button',label),panel=element('section','','codex-tab-panel');
  tab.type='button';tab.id='codex-tab-'+key;tab.setAttribute('role','tab');tab.setAttribute('aria-controls','codex-panel-'+key);
  panel.id='codex-panel-'+key;panel.tabIndex=0;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);
  const heading=key==='actions'?'Key actions and events':key==='perspectives'?'Different interpretations and perspectives':key==='sources'?'Sources and further reading':label;
  panel.append(element('h3',heading));if(key==='sources')bibliography(panel,entry[key]);else prose(panel,entry[key]);
  tab.addEventListener('click',()=>activate(index));
  tab.addEventListener('keydown',event=>{
   let next;if(event.key==='ArrowRight')next=(index+1)%tabs.length;else if(event.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=tabs.length-1;else return;
   event.preventDefault();activate(next,true);
  });
  tabs.push(tab);panels.push(panel);nav.append(tab);host.append(panel);
 }
 if(tabs.length)activate(0);
 const court=element('section','','codex-connected-case');court.id='codex-connected-case';renderRelatedCase(court,info);host.append(court);
 return {entry,court};
}
