import {discoveryData} from './encyclopedia-structure.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js';
import {getAuth,initializeAuth,inMemoryPersistence,connectAuthEmulator} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js';
import {getFirestore,connectFirestoreEmulator,collection,query,where,getDocsFromServer,doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js';
import {initializeFirebaseClient} from './firebase-client.js';
import {validateEntry,filterEntries,entryTraditions,relatedTrialLink} from './encyclopedia-data.js';
import {renderCodexGallery,renderCodexProfile,renderRelatedCase,randomLegend} from './encyclopedia-view.js';
const {db}=initializeFirebaseClient({initializeApp,getAuth,initializeAuth,inMemoryPersistence,connectAuthEmulator,getFirestore,connectFirestoreEmulator});
const $=id=>document.getElementById(id);
let entries=[],related=new Map(),generation=0;
function text(tag,value,className){const node=document.createElement(tag);node.textContent=value;if(className)node.className=className;return node}
let profile=null,pendingFocusId=null;const discoveryLoaded=new Set(),discoveryPending=new Set();
export function renderEncyclopedia(){
 const list=$('encyclopedia-list'),detail=$('encyclopedia-detail');detail.setAttribute('aria-busy','false');
 const selected=new URLSearchParams(location.search).get('character');$('encyclopedia-search-mount').hidden=!!selected;$('encyclopedia-browser').hidden=!!selected;$('encyclopedia-back').hidden=!selected;detail.hidden=!selected;
 $('encyclopedia-page').setAttribute('data-mode',selected?'profile':'gallery');$('codex-random').disabled=entries.length===0;
 if(selected){
  list.replaceChildren();const entry=entries.find(item=>item.id===selected);
  $('encyclopedia-back').hidden=!!entry;
  if(!entry){profile=null;detail.replaceChildren(text('p','That published character entry is unavailable. Return to the gallery to choose another.'));return}
  if(!discoveryLoaded.has(entry.id)){detail.setAttribute('aria-busy','true');const loading=text('p','Loading character discovery…');loading.setAttribute('role','status');detail.replaceChildren(loading);if(!discoveryPending.has(entry.id))loadDiscovery(entry,generation);return}
  if(profile?.entry===entry){renderRelatedCase(profile.court,related.get(entry.relatedTrialId));return}
  profile=renderCodexProfile(detail,entry,related.get(entry.relatedTrialId));return;
 }
 profile=null;detail.replaceChildren();
 const matches=filterEntries(entries,$('character-search').value,$('tradition-filter').value);
 $('encyclopedia-results').textContent=matches.length?`${matches.length} published character${matches.length===1?'':'s'} to explore.`:'No published characters match these filters.';
 const focused=document.activeElement?.getAttribute?.('data-character');
 renderCodexGallery(list,matches,related);
 if(focused)Array.from(list.querySelectorAll('[data-character]')).find(node=>node.getAttribute('data-character')===focused)?.focus();
}
async function loadDiscovery(entry,request){
 discoveryPending.add(entry.id);
 try{const snapshot=await getDocsFromServer(collection(db,'encyclopedia',entry.id,'discovery'));if(request!==generation)return;Object.assign(entry,validateEntry({...entry,...discoveryData(snapshot)}));discoveryLoaded.add(entry.id)}
 catch{if(request!==generation)return;discoveryLoaded.add(entry.id);if(new URLSearchParams(location.search).get('character')===entry.id)$('encyclopedia-status').textContent='Discovery content could not be loaded. Research remains available; refresh to retry.'}
 finally{if(request===generation){discoveryPending.delete(entry.id);if(new URLSearchParams(location.search).get('character')===entry.id){renderEncyclopedia();if(pendingFocusId===entry.id||document.activeElement===document.body){$('codex-character-name')?.focus();pendingFocusId=null}}}}
}
function navigateCharacter(id){
 const url=new URL(location.href);if(id)url.searchParams.set('character',id);else url.searchParams.delete('character');
 history.pushState(null,'',url);renderEncyclopedia();
 const focus=id?$('codex-character-name'):$('character-search');if(focus){focus.focus();pendingFocusId=null}else pendingFocusId=id;window.scrollTo(0,0);
}
export async function loadEncyclopedia(){
 const request=++generation;entries=[];related=new Map();profile=null;pendingFocusId=null;discoveryLoaded.clear();discoveryPending.clear();$('codex-random').disabled=true;$('encyclopedia-list').replaceChildren();$('encyclopedia-detail').replaceChildren();$('encyclopedia-status').textContent='Loading published characters…';$('encyclopedia-page').setAttribute('aria-busy','true');$('encyclopedia-refresh').disabled=true;
 try{
  const snapshot=await getDocsFromServer(query(collection(db,'encyclopedia'),where('status','==','published')));if(request!==generation)return;
  entries=snapshot.docs.flatMap(item=>{try{const entry=validateEntry(item.data());return entry.status==='published'?[{id:item.id,...entry}]:[]}catch{return []}});
  const previous=$('tradition-filter').value;$('tradition-filter').replaceChildren();const all=text('option','All traditions');all.value='';$('tradition-filter').append(all);for(const tradition of entryTraditions(entries)){const option=text('option',tradition);option.value=tradition;$('tradition-filter').append(option)}$('tradition-filter').value=entryTraditions(entries).includes(previous)?previous:'';
  renderEncyclopedia();$('encyclopedia-status').textContent=entries.length?'':'No character entries have been published yet. The classroom guide remains available in How It Works.';
  const ids=[...new Set(entries.map(item=>item.relatedTrialId).filter(Boolean))];
  if(ids.length){
   const active=await getDocFromServer(doc(db,'settings','currentTrial')).catch(()=>null);if(request!==generation)return;const activeId=active?(active.exists()?active.data().trialId:null):undefined;
   const pairs=await Promise.all(ids.map(async id=>{try{const trial=await getDocFromServer(doc(db,'trials',id)),data=trial.exists()?trial.data():null,link=relatedTrialLink(id,data,activeId);return [id,link?{...link,portraitUrl:data?.portraitUrl||''}:null]}catch{return [id,{label:'Related trial could not be loaded. Refresh to retry.',href:null}]}}));if(request!==generation)return;
   related=new Map(pairs);renderEncyclopedia();
  }
 }catch{if(request===generation)$('encyclopedia-status').textContent='Published entries could not be loaded. Check your connection and refresh to retry.'}
 finally{if(request===generation){$('encyclopedia-page').setAttribute('aria-busy','false');$('encyclopedia-refresh').disabled=false}}
}
$('encyclopedia-page').addEventListener('click',event=>{
 const link=event.target.closest('a[data-character],a[data-gallery]');if(!link||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 event.preventDefault();navigateCharacter(link.getAttribute('data-character')||'');
});
$('encyclopedia-back').querySelector('a').setAttribute('data-gallery','');
window.addEventListener('popstate',()=>{renderEncyclopedia();const selected=new URLSearchParams(location.search).get('character');(selected?$('codex-character-name'):$('character-search'))?.focus()});
$('codex-random').addEventListener('click',()=>{const id=randomLegend(entries,new URLSearchParams(location.search).get('character'));if(id)navigateCharacter(id)});
$('character-search').addEventListener('input',renderEncyclopedia);$('tradition-filter').addEventListener('change',renderEncyclopedia);$('encyclopedia-refresh').addEventListener('click',loadEncyclopedia);loadEncyclopedia();
