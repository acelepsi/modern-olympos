export const COUNTRIES=Object.freeze({TR:{name:'Türkiye',flag:'flag-tr.svg'},RO:{name:'Romania',flag:'flag-ro.svg'},GR:{name:'Greece',flag:'flag-gr.svg'}});
export function validateSchool(input){
 if(typeof input.name!=='string'||!input.name.trim()||input.name.length>160)throw Error('School name must be 1–160 characters.');
 if(!Object.hasOwn(COUNTRIES,input.countryCode)||typeof input.active!=='boolean')throw Error('Choose Türkiye, Romania or Greece and an active status.');
 if('autoAttribution' in input&&typeof input.autoAttribution!=='boolean')throw Error('Automatic attribution must be enabled or disabled.');
 return {name:input.name.trim(),countryCode:input.countryCode,active:input.active,...('autoAttribution' in input?{autoAttribution:input.autoAttribution}:{})};
}
export function validSchoolId(id){return typeof id==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(id)}
// Legacy private records with an operation token are ambiguous: preserve privacy until reviewed.
export function schoolAttributionException(profile){return profile.schoolAttributionBlocked===true||(!Object.hasOwn(profile,'schoolAttributionBlocked')&&profile.publicSchool!==true&&!!profile.schoolConsentVersion)}
export function newSchoolAttributionSettings(school){const data=validateSchool(school);if(!data.active)throw Error('Choose an active partner school.');return {autoAttribution:data.autoAttribution===true}}
export async function publishArgumentSchool(trialId,submission,api){
 if(submission.status!=='published'||!['prosecution','defense'].includes(submission.section))return false;
 const profile=await api.read(['students',submission.authorUid]);if(!api.current())throw Error('Administrator context changed.');
 if(!profile.exists()||profile.data().accountType!=='student'||schoolAttributionException(profile.data())||profile.data().publicSchool!==true||!profile.data().schoolId)return false;
 const school=await api.read(['schools',profile.data().schoolId]);if(!api.current())throw Error('Administrator context changed.');
 if(!school.exists()||school.data().active!==true)return false;
 const data=validateSchool(school.data());await api.copy(trialId,submission.id,{schoolName:data.name,countryCode:data.countryCode});return true;
}
export async function saveSchoolAffiliation(uid,schoolId,publish,api,options={}){
 if(schoolId&&!validSchoolId(schoolId))throw Error('Choose a valid school.');
 if(publish&&!schoolId)throw Error('Choose a school before enabling public display.');
 const profile=await api.read(['students',uid]);if(!api.current())throw Error('Administrator context changed.');
 if(!profile.exists()||profile.data().accountType!=='student')throw Error('Choose an existing student account.');
 const exception=schoolAttributionException(profile.data()),blocked=options.withdraw===true?true:options.allowExceptionClear===true?false:exception;
 if(options.keepSchoolAssignment&&(profile.data().schoolId||'')!==schoolId)throw Error('School assignment changed; refresh before syncing.');
 if(options.allowExceptionClear&&options.reviewToken!==undefined&&options.reviewToken!==(profile.data().schoolConsentVersion||''))throw Error('Privacy preference changed; review again before clearing the exception.');
 if(publish&&blocked)throw Error('An individual privacy exception prevents attribution.');
 if(publish&&options.requireActive&&profile.data().active!==true)throw Error('Inactive students cannot be activated.');

 let school;
 if(schoolId){const snapshot=await api.read(['schools',schoolId]);if(!api.current())throw Error('Administrator context changed.');if(!snapshot.exists())throw Error('School no longer exists.');school=validateSchool(snapshot.data());if(options.automatic&&school.autoAttribution!==true)throw Error('School automatic attribution changed; reload before saving.');if(!school.active&&(publish||profile.data().schoolId!==schoolId))throw Error('Inactive schools cannot receive new assignments or public display.');}
 if(publish&&options.skipEnabled&&profile.data().publicSchool===true)return {published:true,count:0,already:true,schoolConsentVersion:profile.data().schoolConsentVersion||'',schoolAttributionBlocked:false};
 const token=api.newToken();
 // Revocation is the first acknowledged write. Later failures leave visibility off.
 await api.assign(uid,{schoolId,publicSchool:false,schoolConsentVersion:token,schoolAttributionBlocked:blocked},(publish||options.keepSchoolAssignment)?{schoolId:profile.data().schoolId||'',publicSchool:profile.data().publicSchool===true,schoolConsentVersion:profile.data().schoolConsentVersion||'',exception,allowExceptionClear:options.allowExceptionClear===true,requireActive:options.requireActive===true}:null);
 if(!api.current())throw Error('Context changed; affiliation remains private.');
 const trials=await api.trials();let count=0;
 for(const trial of trials){
  if(!api.current())throw Error('Context changed; affiliation remains private.');
  const posts=await api.submissions(trial.id,uid);
  for(const post of posts){
   if(post.status!=='published'||!['prosecution','defense'].includes(post.section))continue;
   if(!api.current())throw Error('Context changed; affiliation remains private.');
   await api.removeCopy(trial.id,post.id);
   if(!api.current())throw Error('Context changed; affiliation remains private.');
   if(publish){await api.copy(trial.id,post.id,{schoolName:school.name,countryCode:school.countryCode});count++;}
  }
 }
 if(!publish)return {published:false,count:0,schoolConsentVersion:token,schoolAttributionBlocked:blocked};
 if(!api.current())throw Error('Context changed; affiliation remains private.');
 // The real transaction checks a private operation token so an old publish cannot undo withdrawal.
 await api.enable(uid,schoolId,token,school,{automatic:options.automatic===true});
 return {published:true,count,schoolConsentVersion:token,schoolAttributionBlocked:false};
}
export async function enableSchoolPermission(uid,schoolId,token,school,api,options={}){
 return api.run(async transaction=>{
  const profileRef=api.profileRef(uid),schoolRef=api.schoolRef(schoolId),profile=await transaction.get(profileRef),latest=await transaction.get(schoolRef);
  if(!api.current()||!profile.exists()||profile.data().schoolId!==schoolId||profile.data().schoolConsentVersion!==token||profile.data().publicSchool!==false||schoolAttributionException(profile.data())||profile.data().active!==true||!latest.exists()||latest.data().active!==true||(options.automatic&&latest.data().autoAttribution!==true)||latest.data().name!==school.name||latest.data().countryCode!==school.countryCode)throw Error('Affiliation changed; public display was not enabled.');
  transaction.update(profileRef,{publicSchool:true});
 });
}

export async function reserveSchoolPermission(uid,data,expected,api){
 return api.run(async transaction=>{
  const ref=api.profileRef(uid),profile=await transaction.get(ref);
  if(!api.current()||!profile.exists()||profile.data().accountType!=='student')throw Error('Student or administrator context changed.');
  if(expected?.requireActive&&profile.data().active!==true)throw Error('Student became inactive.');
  if(data.schoolAttributionBlocked===false&&schoolAttributionException(profile.data())&&!expected?.allowExceptionClear)throw Error('Individual privacy exception cannot be cleared by synchronization.');
  if(expected&&((profile.data().schoolConsentVersion||'')!==expected.schoolConsentVersion||(expected.exception!==undefined&&schoolAttributionException(profile.data())!==expected.exception)||(profile.data().schoolId||'')!==expected.schoolId||(profile.data().publicSchool===true)!==expected.publicSchool))throw Error('Affiliation changed before publication; reload before enabling public display.');
  transaction.update(ref,data);
 });
}

export async function purgeSchoolCopies(uid,api){
 const trials=await api.trials();
 for(const trial of trials){
  if(!api.current())throw Error('Administrator context changed.');
  for(const post of await api.submissions(trial.id,uid)){
   if(post.status==='published'&&['prosecution','defense'].includes(post.section)){
    if(!api.current())throw Error('Administrator context changed.');
    await api.removeCopy(trial.id,post.id);
   }
  }
 }
}
