// Presentation only. Inputs are existing published arguments and approved public labels.
export const normalizeLines=value=>typeof value==='string'?value.replace(/\r\n?/g,'\n'):'';
export const normalizedArgument=value=>normalizeLines(value).replace(/\s+/g,' ').trim();
export function argumentParagraphs(value){return normalizeLines(value).split(/\n[\t ]*\n(?:[\t ]*\n)*/).filter(text=>text.trim())}
export function renderArgumentText(host,value){host.replaceChildren();for(const text of argumentParagraphs(value)){const p=document.createElement('p');p.textContent=text;host.append(p)}}
export function submissionTime(post){try{const time=post.createdAt?.toMillis?.();return typeof time==='number'&&Number.isFinite(time)&&Number.isFinite(new Date(time).getTime())?time:null}catch{return null}}
export function orderedArguments(posts,direction='oldest'){
 return [...posts].sort((a,b)=>{const left=submissionTime(a),right=submissionTime(b);if(left===null&&right!==null)return 1;if(right===null&&left!==null)return -1;if(left!==right)return direction==='newest'?right-left:left-right;return String(a.id)<String(b.id)?-1:String(a.id)>String(b.id)?1:0});
}
export function evidenceCitation(value){
 if(typeof value!=='string'||!/^https?:\/\//i.test(value)||/\s/.test(value))return null;
 try{const url=new URL(value);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!url.hostname)return null;return {href:url.href,hostname:url.hostname}}catch{return null}
}
export const schoolKey=school=>school?JSON.stringify([school.countryCode,school.schoolName]):'';
export function matchesArgument(post,school,query='',filter=''){
 const search=normalizedArgument(query).toLocaleLowerCase(),content=normalizedArgument((post.authorName||'Student')+' '+(post.text||'')).toLocaleLowerCase();
 return (!search||content.includes(search))&&(!filter||(filter==='__none__'?!school:schoolKey(school)===filter));
}
export function duplicateArguments(posts){
 const groups=new Map(),result=new Map();
 for(const post of posts){if(!['pending','published'].includes(post.status)||!['prosecution','defense'].includes(post.section)||typeof post.authorUid!=='string'||!post.authorUid)continue;const text=normalizedArgument(post.text);if(!text)continue;const key=JSON.stringify([post.authorUid,post.section,text]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(post.id)}
 for(const ids of groups.values())if(ids.length>1)for(const id of ids)result.set(id,ids.length-1);return result;
}
let disclosureNumber=0;
// Collapse by constructing a real text preview, not by clipping accessible full text.
export function createReadingDisclosure(full,preview,button,{brief=false,onChange=()=>{}}={}){
 let text='',expanded=false,cache=null;const id=full.id||'reading-body-'+(++disclosureNumber);full.id=id;button.type='button';button.setAttribute('aria-controls',id);preview.classList.add('reading-preview');
 function apply(long){const restore=!long&&document.activeElement===button;full.hidden=long&&!expanded;preview.hidden=!long||expanded;button.hidden=!long;button.textContent=expanded?'Show less':brief?'Read the full case brief':'Read full argument';button.setAttribute('aria-expanded',String(!long||expanded));if(restore){full.setAttribute('tabindex','-1');full.focus({preventScroll:true})}}
 function measure(force=false){
  if(!text){apply(false);return}const width=full.parentElement?.getBoundingClientRect().width;if(!width)return;
  if(!force&&cache?.width===width&&cache.text===text){apply(cache.long);return}
  full.hidden=false;preview.hidden=true;const limit=parseFloat(getComputedStyle(full).lineHeight)*8,long=full.getBoundingClientRect().height>limit+1;
  if(long){preview.hidden=false;let low=0,high=text.length;while(low<high){const mid=Math.ceil((low+high)/2);renderArgumentText(preview,text.slice(0,mid)+'…');if(preview.getBoundingClientRect().height<=limit)low=mid;else high=mid-1}let cut=low;const boundary=text.lastIndexOf(' ',cut);if(boundary>cut*.7)cut=boundary;renderArgumentText(preview,text.slice(0,Math.max(1,cut)).trimEnd()+'…')}
  cache={width,text,long};apply(long);
 }
 button.addEventListener('click',()=>{expanded=!expanded;onChange(expanded);measure()});
 return {setText(value){const next=normalizeLines(value);if(next!==text){text=next;cache=null;renderArgumentText(full,text);preview.replaceChildren();preview.hidden=true;full.hidden=false;button.hidden=true}},setExpanded(value){expanded=value;if(cache)apply(cache.long);else if(value){full.hidden=false;preview.hidden=true;button.setAttribute('aria-expanded','true')}measure()},measure,reset(){expanded=false;cache=null}};
}
export function setupCourtReading({tabs,renderSchool}={}){
 const $=id=>document.getElementById(id),feeds={prosecution:$('prosecution-feed'),defense:$('defense-feed')},records=new Map();let trial=null,ready=false,error=false,allExpanded=false,scheduled=false,forceScheduled=false,wasMobile=null,view={mode:'both',selected:'prosecution',mobile:false};
 const brief=createReadingDisclosure($('defendant-charge'),$('case-brief-preview'),$('case-brief-toggle'),{brief:true});
 function schedule(force=false){forceScheduled=forceScheduled||force;if(scheduled)return;scheduled=true;(globalThis.requestAnimationFrame||queueMicrotask)(()=>{scheduled=false;const remeasure=forceScheduled;forceScheduled=false;brief.measure(remeasure);for(const record of records.values())record.disclosure.measure(remeasure)})}
 function schoolOptions(){const select=$('record-school'),before=select.value,schools=new Map();for(const record of records.values())if(record.school)schools.set(schoolKey(record.school),record.school);select.replaceChildren();for(const [value,label]of [['','All public schools'],['__none__','Without displayed school'],...[...schools].sort((a,b)=>a[1].schoolName.localeCompare(b[1].schoolName)).map(([key,school])=>[key,school.schoolName+' · '+school.countryCode])]){const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option)}select.value=!before||before==='__none__'||schools.has(before)?before:''}
 function visibleSide(side){return view.mode==='both'?(!view.mobile||view.selected===side):view.mode===side}
 function refresh(){
  const focused=document.activeElement;schoolOptions();let total=0,visible=0;const counts={prosecution:[0,0],defense:[0,0]};
  for(const post of orderedArguments([...records.values()].map(record=>record.post),$('record-sort').value)){
   const record=records.get(post.id);total++;counts[post.section][1]++;const matches=matchesArgument(post,record.school,$('record-search').value,$('record-school').value);record.article.hidden=!matches;if(matches){counts[post.section][0]++;if(visibleSide(post.section))visible++}

  }
  // Move existing nodes only when order changes; retain disclosures and listeners.
  for(const side of Object.keys(feeds)){const ordered=orderedArguments([...records.values()].filter(record=>record.post.section===side).map(record=>record.post),$('record-sort').value);ordered.forEach((post,index)=>{const article=records.get(post.id).article;if(feeds[side].children[index]!==article)feeds[side].insertBefore(article,feeds[side].children[index]||null)});const [shown,count]=counts[side];$(side+'-published-count').textContent=`${shown} / ${count} published`;
   const empty=$(side+'-reading-empty');empty.hidden=shown>0;empty.textContent=!ready?(error?'Unable to load published arguments. Reload to retry.':'Loading published arguments…'):!count?'No approved submissions yet.':'No arguments match these filters on this side. Try the other side or clear filters.';
  }
  $('record-count').textContent=!ready?(error?'Court record unavailable.':'Loading court record…'):`Showing ${visible} of ${total} published arguments in the current view. Prosecution: ${counts.prosecution[0]} / ${counts.prosecution[1]}; Defense: ${counts.defense[0]} / ${counts.defense[1]}.`;
  for(const id of ['record-expand','record-collapse'])$(id).disabled=!ready||!total;
  $('record-clear').disabled=!$('record-search').value&&!$('record-school').value&&$('record-sort').value==='oldest'&&view.mode==='both';
  if(focused&&focused!==document.activeElement&&focused.isConnected&&!focused.closest('[hidden]'))focused.focus({preventScroll:true});else if(focused?.closest('.argument-card[hidden]')||focused&&!focused.isConnected&&focused!==document.body)$('record-search').focus({preventScroll:true});schedule();
 }
 function makeRecord(post){
  const article=document.createElement('article');article.className='argument-card';const meta=document.createElement('header');meta.className='meta';const author=document.createElement('h3');author.className='author';const date=document.createElement('time');date.className='argument-date';meta.append(author,date);
  const full=document.createElement('div');full.className='text argument-body';const preview=document.createElement('div');preview.className='text';const button=document.createElement('button');button.className='argument-toggle';button.hidden=true;const evidence=document.createElement('a');evidence.className='evidence-chip';evidence.target='_blank';evidence.rel='noopener noreferrer';evidence.hidden=true;article.append(meta,full,preview,button,evidence);
  const record={post,article,author,date,evidence,school:null,stop:null,disclosure:createReadingDisclosure(full,preview,button)};records.set(post.id,record);feeds[post.section].append(article);record.disclosure.setExpanded(allExpanded);
  record.stop=renderSchool?.(meta,trial,post.id,school=>{if(records.get(post.id)!==record)return;if(schoolKey(record.school)===schoolKey(school))return;record.school=school;refresh()});return record;
 }
 function update(posts){
  const previousFocus=document.activeElement;ready=true;error=false;const valid=posts.filter(post=>post.status==='published'&&['prosecution','defense'].includes(post.section)&&typeof post.id==='string'),ids=new Set(valid.map(post=>post.id));
  for(const [id,record]of records)if(!ids.has(id)){records.delete(id);record.stop?.();record.article.remove()}
  for(const post of valid){const record=records.get(post.id)||makeRecord(post);record.post=post;record.author.textContent=post.authorName||'Student';record.disclosure.setText(post.text);const time=submissionTime(post);record.date.hidden=time===null;if(time!==null){record.date.dateTime=new Date(time).toISOString();record.date.textContent=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(time);record.date.setAttribute('aria-label','Submission date (UTC): '+record.date.textContent)}const citation=evidenceCitation(post.evidenceUrl);record.evidence.hidden=!citation;if(citation){record.evidence.href=citation.href;record.evidence.textContent=citation.hostname;record.evidence.setAttribute('aria-label','Evidence at '+citation.hostname+' (opens in a new tab; source not verified)')}}refresh();
  if(previousFocus?.closest('.argument-card')&&(!previousFocus.isConnected||previousFocus.closest('[hidden]'))) $('record-search').focus({preventScroll:true});
 }
 function reset(id){trial=id;ready=false;error=false;const old=[...records.values()];records.clear();for(const record of old){record.stop?.();record.article.remove()}allExpanded=false;$('record-search').value='';$('record-school').value='';$('record-sort').value='oldest';$('record-view').value='both';tabs?.setMode?.('both');tabs?.select?.('prosecution');brief.reset();brief.setText('');$('case-brief').hidden=true;refresh()}
 for(const id of ['record-search','record-school','record-sort'])$(id).addEventListener(id==='record-search'?'input':'change',refresh);
 $('record-view').addEventListener('change',()=>{tabs?.setMode?.($('record-view').value);refresh()});
 for(const [id,expanded]of [['record-expand',true],['record-collapse',false]])$(id).addEventListener('click',()=>{allExpanded=expanded;for(const record of records.values())record.disclosure.setExpanded(expanded);schedule()});
 $('record-clear').addEventListener('click',()=>{$('record-search').value='';$('record-school').value='';$('record-sort').value='oldest';$('record-view').value='both';tabs?.setMode?.('both');refresh();$('record-search').focus({preventScroll:true})});
 const syncAdvanced=()=>{$('record-bulk-actions').hidden=view.mobile&&!$('record-options').open};$('record-options').addEventListener('toggle',syncAdvanced);
 tabs?.subscribe?.(state=>{if(wasMobile!==state.mobile){$('record-options').open=!state.mobile;wasMobile=state.mobile}view=state;syncAdvanced();$('record-view').value=view.mode;document.querySelector('.trial-floor').dataset.view=view.mode;refresh()});
 if(typeof ResizeObserver==='function'){const widths=new WeakMap(),observer=new ResizeObserver(entries=>{let changed=false;for(const entry of entries)if(widths.get(entry.target)!==entry.contentRect.width){widths.set(entry.target,entry.contentRect.width);changed=true}if(changed)schedule()});for(const node of [...Object.values(feeds),$('case-brief')])observer.observe(node)}
 document.fonts?.ready.then(()=>schedule(true));
 reset(null);return {reset,update,fail(){update([]);ready=false;error=true;refresh()},brief(text){$('case-brief').hidden=!text;brief.setText(text);schedule()}};
}
