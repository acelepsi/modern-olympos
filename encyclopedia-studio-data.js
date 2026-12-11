import {ENTRY_LIMITS,validateEntry,normalizeSearch} from './encyclopedia-data.js';
import {IDENTITY_FIELDS,COLLECTIONS,DILEMMA_FIELDS} from './encyclopedia-structure.js';
import {traditionTheme} from './encyclopedia-view.js';
import {portraitUrl} from './portraits.js';
export const IMPORT_VERSION=1,IMPORT_MAX_CHARACTERS=20,IMPORT_MAX_BYTES=12*1024*1024;
export function characterKey(entry){const tradition=traditionTheme(entry.tradition);return normalizeSearch(entry.name).replace(/\s+/g,' ')+'\n'+(tradition==='default'?normalizeSearch(entry.tradition).replace(/\s+/g,' '):tradition);}
export async function characterImportId(entry){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(characterKey(entry)));return 'import-v1-'+Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');}
// Strict before the shared validator: unknown keys, nulls and wrong types are errors,
// not values to drop/coerce. Original source stays editable and is never rewritten.
export function validateImportPackage(source){
 const errors=[],entries=[];let input;
 const error=(path,message)=>errors.push(`${path}: ${message}`);
 if(typeof source!=='string'||new TextEncoder().encode(source).length>IMPORT_MAX_BYTES)return {errors:['Package: maximum file size is 12 MiB.'],entries};
 try{input=JSON.parse(source);}catch(e){return {errors:['JSON syntax: '+e.message],entries};}
 const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
 const keys=(value,allowed,path)=>{if(!object(value)){error(path,'must be an object.');return false;}for(const key of Object.keys(value))if(!allowed.includes(key))error(path+'.'+key,'unknown field.');return true;};
 const text=(value,max,path,optional=false)=>{if(typeof value!=='string'||value.length>max||(!optional&&!value.trim()))error(path,`${optional?'0':'1'}–${max} characters required.`);};
 const list=(value,max,count,path,min=0)=>{if(!Array.isArray(value)||value.length<min||value.length>count){error(path,`${min}–${count} entries required.`);return;}value.forEach((item,i)=>text(item,max,`${path}[${i}]`));};
 const url=(value,path)=>{if(typeof value==='string')try{portraitUrl(value);}catch(e){error(path,e.message);}};
 if(!keys(input,['schemaVersion','characters'],'Package'))return {errors,entries};
 if(input.schemaVersion!==IMPORT_VERSION)error('schemaVersion','must be 1.');
 if(!Array.isArray(input.characters)||input.characters.length<1||input.characters.length>IMPORT_MAX_CHARACTERS){error('characters','must contain 1–20 characters.');return {errors,entries};}
 const seen=new Map(),allowed=[...Object.keys(ENTRY_LIMITS),'status',...Object.keys(IDENTITY_FIELDS),'keywords',...Object.keys(COLLECTIONS),'dilemma'];
 input.characters.forEach((item,index)=>{
  const path=`characters[${index}]`,start=errors.length;
  if(!keys(item,allowed,path))return;
  for(const [key,max]of Object.entries(ENTRY_LIMITS))text(item[key],max,`${path}.${key}`,!['name','tradition','introduction'].includes(key));
  if('status'in item&&!['draft','published'].includes(item.status))error(path+'.status','must be draft or published (imports always save draft).');
  url(item.portraitUrl,path+'.portraitUrl');
  if(typeof item.relatedTrialId==='string'&&item.relatedTrialId&&!/^[a-z0-9-]{1,80}$/.test(item.relatedTrialId))error(path+'.relatedTrialId','use lowercase letters, numbers and hyphens.');
  for(const [key,[,max]]of Object.entries(IDENTITY_FIELDS))if(key in item)text(item[key],max,path+'.'+key,true);
  if('keywords'in item)list(item.keywords,40,10,path+'.keywords');
  for(const [key,schema]of Object.entries(COLLECTIONS))if(key in item){
   if(!Array.isArray(item[key])||item[key].length>schema.max){error(path+'.'+key,`must be a list of at most ${schema.max} entries.`);continue;}
   item[key].forEach((row,i)=>{
    const at=`${path}.${key}[${i}]`;if(!keys(row,Object.keys(schema.fields),at))return;
    for(const [field,[,max,optional]]of Object.entries(schema.fields)){
     if(field==='options')list(row.options,180,4,at+'.options',2);
     else if(field==='correctIndex'){if(!Number.isInteger(row.correctIndex)||row.correctIndex<0||!Array.isArray(row.options)||row.correctIndex>=row.options.length)error(at+'.correctIndex','must be a zero-based index of an existing answer.');}
     else if(!optional||field in row){text(row[field],max,at+'.'+field,optional);if(field==='imageUrl')url(row[field],at+'.imageUrl');}
    }
   });
  }
  if('dilemma'in item&&keys(item.dilemma,Object.keys(DILEMMA_FIELDS),path+'.dilemma'))for(const [key,[,max,optional]]of Object.entries(DILEMMA_FIELDS)){
   if(key==='positions')list(item.dilemma[key],220,4,path+'.dilemma.positions',2);
   else if(!optional||key in item.dilemma)text(item.dilemma[key],max,path+'.dilemma.'+key,optional);
  }
  if(errors.length===start)try{
   const entry=validateEntry({...item,status:'draft'}),key=characterKey(entry);
   if(seen.has(key))error(path+'.name',`duplicate name/tradition of characters[${seen.get(key)}].`);else seen.set(key,index);
   entries.push(entry);
  }catch(e){error(path,e.message);}
 });
 return {errors,entries:errors.length?[]:entries};
}
