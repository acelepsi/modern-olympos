import {normalizeSearch} from './encyclopedia-data.js';
import {validEvidence} from './case-content.js';
import {renderPortrait} from './portraits.js';
import {renderDiscoveryOverview,renderSymbols,renderTimeline,renderPerspectives,renderChallenge,hasOverview} from './encyclopedia-interactive.js';

// Presentation keys only: teacher-defined tradition labels remain untouched.
export function traditionTheme(value){
 const label=normalizeSearch(String(value).toLowerCase());
 const aliases={greek:['greek','greece'],egyptian:['egyptian','egypt'],roman:['roman','rome'],norse:['norse','nordic'],mesopotamian:['mesopotamian','mesopotamia'],celtic:['celtic','celt']};
 for(const [theme,words]of Object.entries(aliases))if(words.some(word=>label===word||label===word+' mythology'||label===word+' tradition'))return theme;
 return 'default';
}
export function summaryPreview(value,max=155){
 const text=String(value||'').replace(/\s+/g,' ').trim();
 if(text.length<=max)return text;
 const end=text.lastIndexOf(' ',max);return text.slice(0,end>max/2?end:max).trimEnd()+'…';
}
export function contentSections(entry){
 return [['overview','Overview',hasOverview(entry)],['biography','Biography',entry.biography],['actions','Myths & Legends',entry.actions||entry.timeline?.length],['symbols','Symbols',entry.symbols?.length],['perspectives','Perspectives',entry.perspectives||entry.misconceptions?.length||entry.dilemma],['questions','Challenge',entry.questions?.length],['sources','Sources',entry.sources]].filter(([, ,content])=>typeof content==='string'?!!content.trim():!!content).map(([key,label])=>[key,label]);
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
  body.append(element('p',entry.tradition,'encyclopedia-tradition'),element('h2',entry.name));
  if(entry.epithet)body.append(element('p',entry.epithet,'codex-epithet'));if(entry.classification)body.append(element('p',entry.classification,'codex-classification'));
  body.append(element('p',summaryPreview(entry.introduction),'codex-preview'),link);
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
export function renderCodexProfile(host,entry,info,{idPrefix='codex'}={}){
 host.replaceChildren();host.setAttribute('data-theme',traditionTheme(entry.tradition));
 const head=element('header','','encyclopedia-detail-header'),intro=element('div','','codex-introduction');
 const back=element('a','← Return to the gallery','codex-back');back.href='who-is-who.html';back.setAttribute('data-gallery','');
 const name=element('h2',entry.name);name.tabIndex=-1;name.id=idPrefix+'-character-name';
 intro.append(back,element('p',entry.tradition,'encyclopedia-tradition'),name);
 if(entry.epithet)intro.append(element('p',entry.epithet,'codex-epithet'));if(entry.classification)intro.append(element('p',entry.classification,'codex-classification'));
 if(entry.keywords?.length){const tags=element('ul','','codex-keywords');for(const word of entry.keywords)tags.append(element('li',word));intro.append(tags)}
 intro.append(element('p',entry.introduction,'codex-summary'));head.append(portrait(entry),intro);host.append(head);
 const nav=element('div','','codex-tabs');nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Character research');host.append(nav);
 const tabs=[],panels=[];
 function activate(index,focus=false){
  tabs.forEach((tab,i)=>{const active=i===index;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;panels[i].hidden=!active});
  if(focus)tabs[index].focus();
 }
 for(const [key,label] of contentSections(entry)){
  const index=tabs.length,tab=element('button',label),panel=element('section','','codex-tab-panel');
  tab.type='button';tab.id=idPrefix+'-tab-'+key;tab.setAttribute('role','tab');tab.setAttribute('aria-controls',idPrefix+'-panel-'+key);
  panel.id=idPrefix+'-panel-'+key;panel.tabIndex=0;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);
  const heading=key==='actions'?'Key actions and events':key==='perspectives'?'Different interpretations and perspectives':key==='sources'?'Sources and further reading':label;
  panel.append(element('h3',heading));
  if(key==='overview')renderDiscoveryOverview(panel,entry);
  else if(key==='symbols')renderSymbols(panel,entry.symbols);
  else if(key==='questions')renderChallenge(panel,entry.questions);
  else {if(entry[key]){if(key==='sources')bibliography(panel,entry[key]);else prose(panel,entry[key])}
   if(key==='actions'&&entry.timeline?.length)renderTimeline(panel,entry.timeline);
   if(key==='perspectives')renderPerspectives(panel,entry);
  }
  tab.addEventListener('click',()=>activate(index));
  tab.addEventListener('keydown',event=>{
   let next;if(event.key==='ArrowRight')next=(index+1)%tabs.length;else if(event.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=tabs.length-1;else return;
   event.preventDefault();activate(next,true);
  });
  tabs.push(tab);panels.push(panel);nav.append(tab);host.append(panel);
 }
 nav.hidden=tabs.length===0;if(tabs.length)activate(0);
 const court=element('section','','codex-connected-case');court.id=idPrefix+'-connected-case';renderRelatedCase(court,info);host.append(court);
 return {entry,court};
}
