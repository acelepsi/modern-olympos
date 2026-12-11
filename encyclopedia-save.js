import {DISCOVERY_FIELDS,splitDiscovery} from './encyclopedia-structure.js';
// One storage contract for the manual editor and import studio. Imports never update.
export async function saveCharacter(api,id,data,{before={},createOnly=false,current=()=>true}={}){
 if(createOnly)data={...data,status:'draft'};
 const {parent,discovery}=splitDiscovery(data),ref=api.doc(api.db,'encyclopedia',id);
 if(createOnly){
  if(!api.runTransaction)throw Error('Atomic import is unavailable. Reload the administrator page.');
  return api.runTransaction(api.db,async transaction=>{
   const refs=DISCOVERY_FIELDS.map(key=>api.doc(api.db,'encyclopedia',id,'discovery',key));
   const snapshots=await Promise.all([ref,...refs].map(item=>transaction.get(item)));
   if(data.relatedTrialId){const trial=await transaction.get(api.doc(api.db,'trials',data.relatedTrialId));if(!trial.exists())throw Error('Related trial no longer exists.');}
   if(!current())throw Error('Import context changed. No further writes were scheduled.');
   if(snapshots.some(item=>item.exists())){
    const equal=(a,b)=>{if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&equal(a[key],b[key]));};
    const matching=snapshots[0].exists()&&equal(snapshots[0].data(),parent)&&DISCOVERY_FIELDS.every((key,i)=>key in discovery?snapshots[i+1].exists()&&equal(snapshots[i+1].data(),{value:discovery[key]}):!snapshots[i+1].exists());
    if(matching)return 'reconciled';
    throw Error('Import ID already exists with different content. Nothing was overwritten.');
   }
   transaction.set(ref,parent);
   DISCOVERY_FIELDS.forEach((key,i)=>{if(key in discovery)transaction.set(refs[i],{value:discovery[key]});});
   return 'created';
  });
 }
 if(!current())throw Error('Editor context changed.');
 if(DISCOVERY_FIELDS.some(key=>key in data||key in before)){
  if(!api.writeBatch)throw Error('Atomic discovery saving is unavailable. Reload the administrator page.');
  const batch=api.writeBatch(api.db);batch.set(ref,parent);
  for(const key of DISCOVERY_FIELDS){const child=api.doc(api.db,'encyclopedia',id,'discovery',key);if(key in discovery)batch.set(child,{value:discovery[key]});else batch.delete(child);}
  await batch.commit();
 }else await api.setDoc(ref,parent);
 return 'saved';
}
