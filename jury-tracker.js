import {COUNTRIES} from './school-data.js';
const normalized=value=>String(value||'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const compare=(a,b)=>a.localeCompare(b,undefined,{sensitivity:'base',numeric:true});
const line=value=>value.replace(/[\r\n\t]+/g,' ').trim();
function savedTime(ballot){try{const value=ballot?.castAt?.toMillis?.();return Number.isFinite(value)&&Number.isFinite(new Date(value).getTime())?value:null}catch{return null}}
// Project only approved display fields. Ballot choices, reasoning and student IDs
// never enter the rendered/table/export model. Eligibility/validity come from juryParticipation.
export function participationRows(participation,schools){
 const schoolMap=new Map(schools.map(school=>[school.id,school])),voted=new Set(participation.valid.map(row=>row.id)),times=new Map(participation.valid.map(row=>[row.id,savedTime(row.ballot)]));
 for(const row of participation.votes?.docs||[])times.set(row.id,savedTime(row.data()));
 return participation.eligible.map(id=>{const profile=participation.profiles.get(id),school=schoolMap.get(profile.schoolId),name=typeof school?.name==='string'?school.name.trim():'';
  return {alias:typeof profile.displayName==='string'&&profile.displayName.trim()?profile.displayName.trim():'Alias not provided',schoolKey:name?school.id:'',schoolName:name,countryCode:name&&Object.hasOwn(COUNTRIES,school.countryCode)?school.countryCode:'',status:voted.has(id)?'voted':'pending',savedAt:times.get(id)??null};
 }).sort((a,b)=>compare(a.alias,b.alias)||compare(a.schoolName,b.schoolName));
}
export function filterParticipation(rows,school='',search='',status='all'){
 const needle=normalized(search);return rows.filter(row=>(!school||(school==='__none__'?!row.schoolKey:row.schoolKey===school))&&normalized(row.alias).includes(needle)&&(status==='all'||row.status===status));
}
export function pendingJurorsText(rows){
 const groups=new Map();for(const row of rows.filter(row=>row.status==='pending')){if(!groups.has(row.schoolKey))groups.set(row.schoolKey,{name:line(row.schoolName),aliases:[]});groups.get(row.schoolKey).aliases.push(line(row.alias))}
 return [...groups.values()].sort((a,b)=>a.name&&b.name?compare(a.name,b.name):a.name?-1:b.name?1:0).map(group=>[...(group.name?[group.name]:[]),...group.aliases.sort(compare).map(alias=>'- '+alias)].join('\n')).join('\n\n');
}
export function createJuryTracker({refresh,clipboard=()=>navigator.clipboard}){
 const $=id=>document.getElementById(id),root=$('jury-tracker');let rows=[],ready=false,current=()=>false,generation=0,filterGeneration=0,copying=false,lastTrial=null,savedFilters={school:'',search:'',status:'all'};
 const controls=['jury-school','jury-search','jury-status-filter'];
 const node=(tag,text='')=>{const item=document.createElement(tag);item.textContent=text;return item};
 function buttons(){for(const id of controls)$(id).disabled=!ready;$('jury-copy-pending').disabled=!ready||copying||!filterParticipation(rows,$('jury-school').value,$('jury-search').value,'pending').length}
 function resetSummary(){for(const id of ['jury-total','jury-voted','jury-pending','jury-percent'])$(id).textContent='';$('jury-progress').value=0;$('jury-progress').max=1;$('jury-progress').setAttribute('aria-label','Jury participation not loaded')}
 function clearCopy(){filterGeneration++;$('jury-copy-status').textContent='';$('jury-copy-text').value='';$('jury-copy-fallback').hidden=true}
 function table(){
  clearCopy();const visible=filterParticipation(rows,$('jury-school').value,$('jury-search').value,$('jury-status-filter').value),body=$('jury-participation-rows');body.replaceChildren();
  for(const item of visible){const row=node('tr'),alias=node('th',item.alias);alias.scope='row';const school=node('td',item.schoolName||'No school available');
   if(item.countryCode){const flag=node('img');flag.src=COUNTRIES[item.countryCode].flag;flag.alt='Country: '+COUNTRIES[item.countryCode].name;flag.width=21;flag.height=14;school.prepend(flag)}
   const state=node('td'),badge=node('span',item.status==='voted'?'Voted':'Pending');badge.className='jury-participation-badge';badge.setAttribute('data-participation',item.status);state.append(badge);
   const date=node('td');if(item.savedAt!==null){const time=node('time',new Date(item.savedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}));time.dateTime=new Date(item.savedAt).toISOString();date.append(time)}else date.textContent='Not available';row.append(alias,school,state,date);body.append(row);
  }
  $('jury-table-status').textContent=!rows.length?'No eligible assigned jurors for this trial.':visible.length?`Showing ${visible.length} of ${rows.length} eligible jurors.`:'No jurors match these filters.';buttons();
 }
 for(const id of controls)$(id).addEventListener(id==='jury-search'?'input':'change',table);
 $('jury-refresh-participation').addEventListener('click',()=>{if(current())return refresh()});
 $('jury-copy-pending').addEventListener('click',async()=>{
  if(!ready||!current()||copying)return;const text=pendingJurorsText(filterParticipation(rows,$('jury-school').value,$('jury-search').value,'pending'));if(!text)return;
  const version=generation,filter=filterGeneration,valid=()=>version===generation&&filter===filterGeneration&&ready&&current();copying=true;buttons();
  try{const api=clipboard();if(!api?.writeText)throw Error('Clipboard unavailable');await api.writeText(text);if(valid())$('jury-copy-status').textContent='Pending jurors copied. Only aliases and school names were included.'}
  catch{if(valid()){$('jury-copy-text').value=text;$('jury-copy-fallback').hidden=false;$('jury-copy-status').textContent='Automatic copying was unavailable. Select and copy the list below.';$('jury-copy-text').focus();$('jury-copy-text').select()}}
  finally{if(version===generation){copying=false;buttons()}}
 });
 function clear(label='',authorized=false,isCurrent=()=>false,trialKey=null){const keep=authorized&&trialKey&&lastTrial===trialKey;savedFilters=keep?(ready?{school:$('jury-school').value,search:$('jury-search').value,status:$('jury-status-filter').value}:savedFilters):{school:'',search:'',status:'all'};lastTrial=authorized?trialKey:null;generation++;rows=[];ready=false;current=isCurrent;copying=false;root.hidden=!authorized;root.setAttribute('aria-busy',String(authorized));$('jury-tracker-context').textContent=label;$('jury-participation-summary').hidden=true;resetSummary();$('jury-participation-rows').replaceChildren();$('jury-table-status').textContent=authorized?'Loading jury participation…':'';$('jury-school').replaceChildren();for(const [value,label]of [['','All schools'],['__none__','Jurors without a school']]){const option=node('option',label);option.value=value;$('jury-school').append(option)}$('jury-school').value='';$('jury-search').value=savedFilters.search;$('jury-status-filter').value=savedFilters.status;$('jury-refresh-participation').disabled=true;clearCopy();buttons()}
 clear();return {
  clear,
  fail(){if(!current())return;rows=[];ready=false;root.setAttribute('aria-busy','false');$('jury-table-status').textContent='Participation could not be loaded. Refresh to retry; no previous rows are shown.';$('jury-participation-summary').hidden=true;resetSummary();$('jury-participation-rows').replaceChildren();$('jury-refresh-participation').disabled=false;clearCopy();buttons()},
  update(participation,schools){if(!current())return;rows=participationRows(participation,schools);ready=true;root.setAttribute('aria-busy','false');const total=rows.length,voted=rows.filter(row=>row.status==='voted').length;for(const [id,value]of [['jury-total',total],['jury-voted',voted],['jury-pending',total-voted],['jury-percent',total?Math.round(voted/total*100)+'%':'0%']])$(id).textContent=String(value);$('jury-progress').max=total||1;$('jury-progress').value=voted;$('jury-progress').setAttribute('aria-label',`${voted} of ${total} eligible jurors have voted`);$('jury-participation-summary').hidden=false;
   const schoolsByKey=new Map(rows.filter(row=>row.schoolKey).map(row=>[row.schoolKey,row.schoolName]));for(const [key,name]of [...schoolsByKey].sort((a,b)=>compare(a[1],b[1]))){const option=node('option',name);option.value=key;$('jury-school').append(option)}$('jury-school').value=[...$('jury-school').options].some(option=>option.value===savedFilters.school)?savedFilters.school:'';$('jury-refresh-participation').disabled=false;table();
  }
 };
}
