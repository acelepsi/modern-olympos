import {schoolAttributionException,validSchoolId,validateSchool,saveSchoolAffiliation} from './school-data.js';
export function attributionEligibility(student,school,publish){
 if(student.accountType!=='student'||!validSchoolId(student.schoolId)||!school)return 'skipped';
 if(publish&&schoolAttributionException(student))return 'exception';
 try{validateSchool(school)}catch{return 'skipped'}
 if(publish&&(student.active!==true||school.active!==true))return 'skipped';
 if(publish&&student.publicSchool===true)return 'already';
 return 'eligible';
}
export function planAttribution(students,schools,filter,publish){
 const plan={eligible:[],already:0,skipped:0,exceptions:0};
 for(const student of students){if(filter&&student.schoolId!==filter)continue;const school=schools.find(item=>item.id===student.schoolId),state=attributionEligibility(student,school,publish);if(state==='eligible')plan.eligible.push({student,school});else if(state==='exception')plan.exceptions++;else plan[state]++}
 return plan;
}
export async function syncStudentAttribution(uid,publish,api,{schoolId,automatic=false}={}){
 const snapshot=await api.read(['students',uid]);if(!api.current())throw Error('Administrator context changed.');if(!snapshot.exists())return {state:'skipped'};const student=snapshot.data();
 if(schoolId!==undefined&&student.schoolId!==schoolId)throw Error('School assignment changed.');
 const school=validSchoolId(student.schoolId)?await api.read(['schools',student.schoolId]):null;if(!api.current())throw Error('Administrator context changed.');
 const data=school?.exists()?school.data():null,state=attributionEligibility(student,data,publish);if(state!=='eligible')return {state,schoolConsentVersion:student.schoolConsentVersion||'',schoolAttributionBlocked:schoolAttributionException(student)};if(automatic&&data.autoAttribution!==true)return {state:'skipped'};
 const result=await saveSchoolAffiliation(uid,student.schoolId,publish,api,{keepSchoolAssignment:true,requireActive:publish,withdraw:!publish,skipEnabled:publish,automatic});return {state:result.already?'already':'success',...result};
}
export async function runAttributionBulk(plan,publish,api){
 const result={success:0,already:plan.already,skipped:plan.skipped,exceptions:plan.exceptions,failed:0,remaining:plan.eligible.length};
 for(const row of plan.eligible){if(!api.current())break;try{const outcome=await syncStudentAttribution(row.student.id,publish,api,{schoolId:row.student.schoolId});if(outcome.state==='success'){result.success++;if(api.current())api.saved?.(row,publish,outcome)}else if(outcome.state==='exception')result.exceptions++;else if(outcome.state==='already'){result.already++;if(api.current())api.saved?.(row,publish,outcome)}else result.skipped++}catch{result.failed++}result.remaining--}
 return result;
}
