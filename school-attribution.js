import {COUNTRIES} from './school-data.js';
// Only public argument cards call this renderer. It never reads profiles, ballots or reasoning.
export function createSchoolAttribution(api){
 const stops=new Set();let generation=0;
 return {
  clear(){generation++;for(const item of stops){item.stop();item.clear()}stops.clear()},
  render(container,trialId,submissionId,onChange){
   if(!trialId||!submissionId)return;
   let live=true;const current=generation,host=document.createElement('span');host.className='school-attribution';host.hidden=true;container.append(host);
   const clear=(notify=true)=>{host.replaceChildren();host.hidden=true;if(notify)onChange?.(null)};
   const stop=api.onSnapshot(api.doc(api.db,'trials',trialId,'attributions',submissionId),{includeMetadataChanges:true},snapshot=>{
    if(!live||current!==generation)return;clear(false);if(snapshot.metadata?.fromCache!==false||snapshot.metadata?.hasPendingWrites!==false||!snapshot.exists()){onChange?.(null);return}
    const data=snapshot.data();if(!data||Object.keys(data).length!==2||typeof data.schoolName!=='string'||!data.schoolName.trim()||data.schoolName.length>160||!Object.hasOwn(COUNTRIES,data.countryCode)){onChange?.(null);return}
    const country=COUNTRIES[data.countryCode],flag=document.createElement('img'),name=document.createElement('span');flag.className='country-flag';flag.src=country.flag;flag.alt='Country: '+country.name;flag.width=21;flag.height=14;name.textContent=data.schoolName;host.append(flag,name);host.hidden=false;onChange?.({schoolName:data.schoolName,countryCode:data.countryCode});
   },()=>{if(live&&current===generation)clear()});const item={stop,clear};stops.add(item);return ()=>{live=false;stop();clear();stops.delete(item)};
  }
 };
}
