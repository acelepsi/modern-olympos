import {renderPortrait} from './portraits.js';
import {validEvidence} from './case-content.js';
let discoveryId=0;
const el=(tag,text='',className='')=>{const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node};
const paragraph=(host,text)=>{if(text)host.append(el('p',text,'encyclopedia-prose'))};
const source=(host,text)=>{if(!text)return;const note=el('p','Source / credit: ','discovery-source');if(validEvidence(text,text)){const link=el('a',text);link.href=text;link.target='_blank';link.rel='noopener noreferrer';note.append(link)}else note.append(el('span',text));host.append(note)};
const button=(text,action)=>{const node=el('button',text);node.type='button';node.addEventListener('click',action);return node};
const section=(host,title,className='')=>{const node=el('section','',className);node.append(el('h4',title));host.append(node);return node};
export function hasOverview(entry){return !!(entry.quickFacts?.length||entry.discoveryFacts?.length)}
export function renderDiscoveryOverview(host,entry){
 if(entry.quickFacts?.length){const group=section(host,'At a glance'),grid=el('dl','','discovery-facts');for(const fact of entry.quickFacts){const pair=el('div');pair.append(el('dt',fact.label),el('dd',fact.value));grid.append(pair)}group.append(grid)}
 if(entry.discoveryFacts?.length)renderFacts(section(host,'Did You Know?','discovery-carousel'),entry.discoveryFacts);
}
export function renderSymbols(host,items){
 const grid=el('div','','discovery-symbols');
 for(const item of items){const details=el('details','','discovery-symbol'),summary=el('summary'),art=el('span','','discovery-art');
  if(item.imageUrl)renderPortrait(art,item.imageUrl,item.name);else art.textContent=item.name.slice(0,1);
  summary.append(art,el('span',item.name),el('span','Discover its meaning','discovery-hint'));details.append(summary);paragraph(details,item.explanation);source(details,item.source);grid.append(details);
 }host.append(grid);
}
export function renderTimeline(host,items){
 const group=section(host,'The Legend Unfolds','discovery-timeline');paragraph(group,'A narrative sequence supplied with this entry. Versions and interpretations may differ.');const list=el('ol');
 for(const item of items){const row=el('li');row.append(el('h4',item.title));if(item.imageUrl){const art=el('div','','discovery-event-art');renderPortrait(art,item.imageUrl,item.title);row.append(art)}paragraph(row,item.description);source(row,item.source);list.append(row)}group.append(list);
}
export function renderFacts(host,items){
 let index=0;const content=el('div'),controls=el('div','','discovery-actions'),progress=el('p','','discovery-progress');progress.setAttribute('role','status');
 const previous=button('Previous fact',()=>{index--;show()}),next=button('Next fact',()=>{index++;show()});controls.append(previous,progress,next);host.append(content,controls);
 function show(){content.replaceChildren();const item=items[index];progress.textContent=`Fact ${index+1} of ${items.length}`;previous.disabled=index===0;next.disabled=index===items.length-1;controls.hidden=items.length===1;
  if(item.teaser){const answer=el('div'),reveal=button('Reveal answer',()=>{answer.hidden=!answer.hidden;reveal.setAttribute('aria-expanded',String(!answer.hidden));reveal.textContent=answer.hidden?'Reveal answer':'Hide answer'});answer.id='discovery-answer-'+ ++discoveryId;answer.hidden=true;reveal.setAttribute('aria-controls',answer.id);reveal.setAttribute('aria-expanded','false');content.append(el('p',item.teaser,'discovery-question'),reveal,answer);paragraph(answer,item.fact);source(answer,item.source)}else{paragraph(content,item.fact);source(content,item.source)}
 }show();
}
export function renderPerspectives(host,entry){
 if(entry.misconceptions?.length){const group=section(host,'Myth vs. Misconception');paragraph(group,'Explore the clarification and its sources. Mythological traditions can offer different interpretations.');
  for(const item of entry.misconceptions){const details=el('details','','discovery-misconception'),summary=el('summary',item.statement);summary.append(el('span','Reveal the Truth','discovery-hint'));details.append(summary);paragraph(details,item.clarification);source(details,item.source);group.append(details)}
 }
 if(entry.dilemma)renderDilemma(section(host,'The Moral Dilemma','discovery-dilemma'),entry.dilemma);
}
export function renderDilemma(host,item){
 paragraph(host,item.scenario);const form=el('fieldset'),legend=el('legend',item.question),reflection=el('div'),name='dilemma-'+ ++discoveryId;form.append(legend);
 const status=el('p');status.setAttribute('role','status');reflection.hidden=true;paragraph(reflection,item.reflection||'Consider the evidence behind your position. You can reconsider your choice.');paragraph(reflection,'This reflection is private to this page. It is not an official courtroom vote.');reflection.append(status);
 item.positions.forEach((position,index)=>{const label=el('label'),radio=el('input');radio.type='radio';radio.name=name;radio.value=String(index);radio.addEventListener('change',()=>{reflection.hidden=false;status.textContent='Position selected. You may choose another perspective.'});label.append(radio,el('span',position));form.append(label)});host.append(form,reflection);
}
export function renderChallenge(host,items){
 let index=0;const content=el('div','','discovery-challenge');host.append(content);
 function show(){content.replaceChildren();
  if(index===items.length){content.append(el('h4','Challenge complete'),el('p',`You explored ${items.length} question${items.length===1?'':'s'}. Revisit the sources and compare the explanations.`),button('Restart challenge',()=>{index=0;show()}));content.querySelector('button').focus();return}
  const item=items[index],form=el('form'),group=el('fieldset'),name='challenge-'+ ++discoveryId,feedback=el('div','','discovery-feedback'),status=el('p'),actions=el('div','','discovery-actions');
  content.append(el('p',`Question ${index+1} of ${items.length}`,'discovery-progress'));const legend=el('legend',item.question);legend.tabIndex=-1;group.append(legend);
  const radios=item.options.map((option,i)=>{const label=el('label'),radio=el('input');radio.type='radio';radio.name=name;radio.value=String(i);radio.required=true;label.append(radio,el('span',option));group.append(label);return radio});
  const submit=el('button','Check answer');submit.type='submit';const retry=button('Retry question',()=>{for(const radio of radios)radio.checked=false;feedback.hidden=true;retry.hidden=true;next.disabled=true;radios[0].focus()}),next=button(index===items.length-1?'Finish challenge':'Next question',()=>{index++;show();content.querySelector('legend,button')?.focus()});retry.hidden=true;next.disabled=true;
  status.setAttribute('role','status');feedback.append(status);feedback.hidden=true;actions.append(submit,retry,next);form.append(group,actions,feedback);content.append(form);
  radios.forEach(radio=>radio.addEventListener('change',()=>{feedback.hidden=true;next.disabled=true;retry.hidden=true}));
  form.addEventListener('submit',event=>{event.preventDefault();const chosen=radios.findIndex(r=>r.checked);if(chosen<0)return;const correct=chosen===item.correctIndex;feedback.replaceChildren(status);status.textContent=correct?'Correct. Read the explanation below.':'Consider the explanation and try again. Appropriate answer: '+item.options[item.correctIndex];paragraph(feedback,item.explanation);source(feedback,item.source);feedback.hidden=false;retry.hidden=false;next.disabled=!correct});
 }show();
}
