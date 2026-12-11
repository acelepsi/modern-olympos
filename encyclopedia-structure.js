import {portraitUrl} from './portraits.js';
// Shared editor/client contract. Optional fields never change the legacy research requirements.
export const IDENTITY_FIELDS={epithet:['Character title or epithet',120],classification:['Classification',80]};
export const COLLECTIONS={
 quickFacts:{label:'Quick Facts',max:6,fields:{label:['Label',60],value:['Value',180]}},
 symbols:{label:'Symbols & Artifacts',max:4,fields:{name:['Name',80],explanation:['Meaning',700],imageUrl:['Image URL (optional HTTPS)',2000,true],source:['Image credit / source (optional)',300,true]}},
 timeline:{label:'Narrative Timeline',max:6,fields:{title:['Event title',100],description:['Description',1200],imageUrl:['Image URL (optional HTTPS)',2000,true],source:['Source reference (optional)',300,true]}},
 discoveryFacts:{label:'Discovery Facts',max:4,fields:{teaser:['Question or teaser (optional)',180,true],fact:['Fact or explanation',700],source:['Source reference (optional)',300,true]}},
 misconceptions:{label:'Myths & Misconceptions',max:4,fields:{statement:['Common belief or statement',220],clarification:['Clarification / alternative interpretation',1000],source:['Source reference (optional)',300,true]}},
 questions:{label:'Knowledge Challenge',max:4,fields:{question:['Question',220],options:['Answer options (one per line, 2–4)',180],correctIndex:['Correct answer number (1–4)',4],explanation:['Explanation',700],source:['Source reference (optional)',300,true]}}
};
export const DILEMMA_FIELDS={scenario:['Scenario',1200],question:['Ethical question',250],positions:['Possible positions (one per line, 2–4)',220],reflection:['Reflection prompt (optional)',500,true]};
function string(value,max,label,optional=false){if(typeof value!=='string'||value.length>max||(!optional&&!value.trim()))throw Error(`${label}: ${optional?'0':'1'}–${max} characters required.`);return value.trim()}
function strings(value,max,count,label,min=0){if(!Array.isArray(value)||value.length<min||value.length>count)throw Error(`${label}: ${min}–${count} entries required.`);return value.map(item=>string(item,max,label))}
export function validateStructure(input){
 const out={};for(const [key,[label,max]]of Object.entries(IDENTITY_FIELDS))if(key in input)out[key]=string(input[key],max,label,true);
 if('keywords'in input)out.keywords=strings(input.keywords,40,10,'Keywords');
 for(const [key,schema]of Object.entries(COLLECTIONS)){
  if(!(key in input))continue;const list=input[key];if(!Array.isArray(list)||list.length>schema.max)throw Error(`${schema.label}: at most ${schema.max} entries.`);
  out[key]=list.map((item,index)=>{
   if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).some(k=>!Object.hasOwn(schema.fields,k)))throw Error(`${schema.label} ${index+1}: invalid fields.`);
   const row={};for(const [field,[label,max,optional]]of Object.entries(schema.fields)){
    if(field==='options')row.options=strings(item.options,180,4,'Answer options',2);
    else if(field==='correctIndex'){if(!Number.isInteger(item.correctIndex)||item.correctIndex<0||item.correctIndex>3)throw Error('Choose a correct answer number.');row.correctIndex=item.correctIndex}
    else {row[field]=string(item[field]??(optional?'':undefined),max,`${schema.label} ${index+1} — ${label}`,optional);if(field==='imageUrl')row[field]=portraitUrl(row[field])}
   }
   if(key==='questions'&&row.correctIndex>=row.options.length)throw Error('Correct answer must refer to an existing option.');return row;
  });
 }
 if('dilemma'in input){
  const item=input.dilemma;if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).some(key=>!Object.hasOwn(DILEMMA_FIELDS,key)))throw Error('Moral dilemma: invalid fields.');
  out.dilemma={};for(const [key,[label,max,optional]]of Object.entries(DILEMMA_FIELDS))out.dilemma[key]=key==='positions'?strings(item[key],220,4,'Possible positions',2):string(item[key]??(optional?'':undefined),max,label,optional);
 }
 return out;
}

// Large validated groups are independent atomic-batch documents to stay within
// Firestore's per-operation expression budget. Identity/quick facts stay on the parent.
export const DISCOVERY_FIELDS=Object.freeze(['symbols','timeline','discoveryFacts','misconceptions','questions','dilemma']);
export function splitDiscovery(entry){const parent={...entry},discovery={};for(const key of DISCOVERY_FIELDS){if(key in parent){discovery[key]=parent[key];delete parent[key]}}return {parent,discovery}}
export function discoveryData(snapshot){const data={};for(const item of snapshot.docs){if(!DISCOVERY_FIELDS.includes(item.id))continue;const row=item.data();if(!row||Object.keys(row).length!==1||!Object.hasOwn(row,'value'))throw Error('Invalid discovery document.');data[item.id]=row.value}return data}
