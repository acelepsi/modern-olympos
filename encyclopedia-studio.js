import {validateImportPackage,characterKey,characterImportId,IMPORT_MAX_BYTES} from './encyclopedia-studio-data.js';
import {saveCharacter} from './encyclopedia-save.js';
import {renderCodexProfile,contentSections} from './encyclopedia-view.js';
export function setupContentStudio(api,{onImported,onOpen}={}){
 const $=id=>document.getElementById(id),root=$('content-studio');
 if(!root)return {authorize(){}}; // Legacy minimal fixtures and pages without the workspace.
 let authorized=false,generation=0,busy=false,rows=[];
 const uid=()=>api.auth.currentUser?.uid;
 const context=()=>({generation,uid:uid()}),current=c=>authorized&&c.generation===generation&&c.uid===uid();
 const message=text=>{$('studio-feedback').textContent=text;};
 const clearPreview=()=>{$('studio-preview').replaceChildren();$('studio-preview').hidden=true;};
 function controls(){for(const node of root.querySelectorAll('button,input,textarea'))node.disabled=!authorized||busy;for(const input of root.querySelectorAll('input[data-studio-row]'))input.disabled=!authorized||busy||rows[Number(input.dataset.studioRow)].duplicate||rows[Number(input.dataset.studioRow)].state==='imported';$('studio-import').disabled=!authorized||busy||!rows.some(row=>row.selected&&!row.duplicate&&row.state!=='imported');}
 function reset(){generation++;rows=[];$('studio-review').replaceChildren();clearPreview();message('');controls();}
 function mode(studio){$('manual-character-editor').hidden=studio;root.hidden=!studio;$('studio-mode').setAttribute('aria-pressed',String(studio));$('manual-mode').setAttribute('aria-pressed',String(!studio));}
 $('studio-mode').addEventListener('click',()=>{if(authorized)mode(true);});
 $('manual-mode').addEventListener('click',()=>mode(false));
 $('studio-source').addEventListener('input',()=>{if(!busy)reset();});
 $('studio-file').addEventListener('change',async()=>{
  if(!authorized||busy)return;reset();const c=context(),file=$('studio-file').files?.[0];if(!file)return;
  if(file.size>IMPORT_MAX_BYTES){message('File exceeds 12 MiB.');return;}
  try{const text=await file.text();if(!current(c))return;$('studio-source').value=text;message('File loaded locally. Validate the complete package before importing.');}catch(e){if(current(c))message('File could not be read: '+e.message);}
 });
 const element=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 function render(){
  const host=$('studio-review');host.replaceChildren();if(!rows.length){controls();return;}
  const table=element('table');table.className='studio-table';table.setAttribute('aria-label','Validated character review');
  const head=element('thead'),heading=element('tr');for(const label of ['Select','Character','Tradition / Classification','Available sections','Questions','Validation / Duplicate','Import result','Review'])heading.append(element('th',label));head.append(heading);table.append(head);
  const body=element('tbody');
  rows.forEach((row,index)=>{
   const tr=element('tr'),select=element('td'),checkbox=element('input');checkbox.type='checkbox';checkbox.checked=row.selected;checkbox.dataset.studioRow=String(index);checkbox.setAttribute('aria-label','Import '+row.entry.name);checkbox.addEventListener('change',()=>{row.selected=checkbox.checked;controls();});select.append(checkbox);tr.append(select,element('td',row.entry.name),element('td',row.entry.tradition+' / '+(row.entry.classification||'—')),element('td',contentSections(row.entry).map(([,label])=>label).join(', ')),element('td',String(row.entry.questions?.length||0)),element('td',row.duplicate?'Existing match — skipped':'Valid — new private draft'),element('td',row.state+(row.error?': '+row.error:'')));
   const actions=element('td'),preview=element('button','Private preview');preview.type='button';preview.addEventListener('click',()=>{
    if(!authorized||busy)return;
    // Never fetch imported images automatically, including in the review preview.
    const data=JSON.parse(JSON.stringify(row.entry));data.portraitUrl='';for(const key of ['symbols','timeline'])for(const item of data[key]||[])item.imageUrl='';
    const host=$('studio-preview'),article=element('article');article.className='encyclopedia-detail';host.hidden=false;host.replaceChildren(element('p','Private preview only. Images omitted; original URLs retained. Structural checks do not verify historical accuracy.'),article);renderCodexProfile(article,data,null,{idPrefix:'studio-preview'});host.scrollIntoView({block:'nearest'});
   });actions.append(preview);
   if(row.state==='imported'||row.duplicate){const open=element('button','Open in manual editor');open.type='button';open.addEventListener('click',()=>{if(authorized&&!busy){onOpen?.(row.existingId||row.id);mode(false);}});actions.append(open);}
   tr.append(actions);body.append(tr);
  });table.append(body);host.append(table);controls();
 }
 async function preflight(entries,c){
  const snapshot=await api.getDocsFromServer(api.collection(api.db,'encyclopedia'));
  if(!current(c))throw Error('Administrator session changed.');
  if(snapshot.metadata?.fromCache||snapshot.metadata?.hasPendingWrites)throw Error('Server confirmation is required.');
  const existing=snapshot.docs.map(item=>({id:item.id,...item.data()}));
  for(const id of new Set(entries.map(entry=>entry.relatedTrialId).filter(Boolean))){const trial=await api.getDocFromServer(api.doc(api.db,'trials',id));if(!current(c))throw Error('Administrator session changed.');if(!trial.exists()||trial.metadata?.fromCache||trial.metadata?.hasPendingWrites)throw Error(entries.filter(entry=>entry.relatedTrialId===id).map(entry=>entry.name+'.relatedTrialId').join(', ')+': related trial '+id+' does not exist or could not be verified on the server.');}
  return existing;
 }
 $('studio-validate').addEventListener('click',async()=>{
  if(!authorized||busy)return;reset();const result=validateImportPackage($('studio-source').value);if(result.errors.length){message(result.errors.join('\n'));return;}
  const c=context();busy=true;controls();message('Checking existing characters and related trials…');
  try{
   const existing=await preflight(result.entries,c),prepared=[];
   for(const entry of result.entries){const id=await characterImportId(entry);if(!current(c))return;const match=existing.find(item=>characterKey(item)===characterKey(entry));prepared.push({entry,id,existingId:match?.id,duplicate:!!match,selected:!match,state:match?'skipped':'ready',error:''});}
   if(!current(c))return;rows=prepared;render();message('Complete package validated. Existing matches are skipped. Selected characters will be saved only as private drafts. Check facts and sources before publication.');
  }catch(e){if(current(c)){rows=[];render();message('Validation incomplete — nothing imported: '+e.message);}}
  finally{if(current(c)){busy=false;controls();}}
 });
 for(const [id,value]of [['studio-select-all',true],['studio-deselect-all',false]])$(id).addEventListener('click',()=>{if(!authorized||busy)return;for(const row of rows)if(!row.duplicate&&row.state!=='imported')row.selected=value;render();});
 $('studio-import').addEventListener('click',async()=>{
  if(!authorized||busy||!rows.some(row=>row.selected&&!row.duplicate&&row.state!=='imported'))return;
  const c=context();busy=true;clearPreview();controls();message('Rechecking the complete package before any writes…');
  try{
   const existing=await preflight(rows.map(row=>row.entry),c);if(!current(c))return;
   for(const row of rows){
    if(!current(c))return;
    if(row.state==='imported'||row.duplicate||!row.selected)continue;
    const match=existing.find(item=>characterKey(item)===characterKey(row.entry));
    // Only a failed, possibly committed attempt may reconcile its own stable ID.
    if(match&&!(row.state==='failed'&&match.id===row.id)){row.duplicate=true;row.existingId=match.id;row.selected=false;row.state='skipped';row.error='Existing match; not overwritten.';continue;}
    row.state='saving';row.error='';render();message('Saving private draft: '+row.entry.name+'…');
    try{
     const outcome=await saveCharacter(api,row.id,row.entry,{createOnly:true,current:()=>current(c)});
     if(!current(c))return;row.state='imported';row.selected=false;row.error=outcome==='reconciled'?'Previous save verified; no duplicate created.':'';onImported?.(row.id,row.entry);
    }catch(e){if(!current(c))return;row.state='failed';row.error='Save not confirmed: '+(e.code||e.message)+'. Retry safely or reload entries to verify.';}
    render();
   }
   if(current(c)){
    render();const imported=rows.filter(row=>row.state==='imported').length,failed=rows.filter(row=>row.state==='failed').length;
    message(`Imported / verified: ${imported}. Skipped / not selected: ${rows.length-imported-failed}. Failed / unconfirmed: ${failed}. Each character is atomic; the batch is not. Failed selected rows can be retried. Nothing was published.`);
   }
  }catch(e){if(current(c))message('Import did not start — nothing written by this attempt: '+(e.code||e.message));}
  finally{if(current(c)){busy=false;controls();}}
 });
 return {authorize(value){authorized=value;busy=false;reset();$('studio-source').value='';$('studio-file').value='';mode(false);$('studio-mode').disabled=!value;$('manual-mode').disabled=!value;}};
}
