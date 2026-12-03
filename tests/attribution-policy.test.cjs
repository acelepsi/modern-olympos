const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),source=file=>fs.readFileSync(path.join(root,file),'utf8').replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\n/gm,'').replace(/^export /gm,'');
const c={};vm.createContext(c);for(const file of ['school-data.js','attribution-policy.js','student-accounts.js'])vm.runInContext(source(file),c);
const school={id:'school-a',name:'Synthetic School',countryCode:'TR',active:true},student=(id,fields={})=>({id,displayName:id,accountType:'student',active:true,schoolId:school.id,publicSchool:false,...fields});
const snapshot=data=>({exists:()=>!!data,data:()=>data});
function fixture(rows=[student('a')],extraSchools=[]){
 const records=new Map(rows.map(row=>['students/'+row.id,{...row}]));for(const row of [school,...extraSchools])records.set('schools/'+row.id,{...row});
 const copies=new Map(),writes=[];let sequence=0,live=true;
 const api={current:()=>live,stop:()=>{live=false},records,copies,writes,newToken:()=>String(++sequence).padStart(20,'T'),read:async parts=>snapshot(records.get(parts.join('/'))),
 profileRef:id=>'students/'+id,schoolRef:id=>'schools/'+id,
 run:async callback=>{const updates=[];await callback({get:async key=>snapshot(records.get(key)),update:(key,data)=>updates.push([key,data])});for(const [key,data]of updates){writes.push([key,data]);records.set(key,{...records.get(key),...data})}},
 trials:async()=>[{id:'case-a'}],submissions:async()=>[{id:'old',status:'published',section:'prosecution',body:'Unchanged',createdAt:123},{id:'defense',status:'published',section:'defense'},{id:'draft',status:'draft',section:'prosecution'},{id:'jury',status:'published',section:'jury'}],
 copy:async(t,id,data)=>{copies.set(t+'/'+id,data)},removeCopy:async(t,id)=>{copies.delete(t+'/'+id)}};
 api.assign=(uid,data,expected)=>c.reserveSchoolPermission(uid,data,expected,api);api.enable=(uid,id,token,data,options)=>c.enableSchoolPermission(uid,id,token,data,api,options);return api;
}
test('All Schools and filtered plans include only active eligible students, never withdrawals',()=>{
 const rows=[student('a'),student('b',{schoolId:'school-b'}),student('enabled',{publicSchool:true}),student('blocked',{schoolAttributionBlocked:true}),student('legacy',{schoolConsentVersion:'old-private-operation'}),student('inactive',{active:false}),student('none',{schoolId:''}),student('missing',{schoolId:'missing'}),student('inactive-school',{schoolId:'school-c'})];
 const schools=[school,{...school,id:'school-b',countryCode:'RO'},{...school,id:'school-c',active:false}],all=c.planAttribution(rows,schools,'',true),filtered=c.planAttribution(rows,schools,'school-b',true);
 assert.deepEqual(Array.from(all.eligible,row=>row.student.id),['a','b']);assert.equal(all.already,1);assert.equal(all.exceptions,2);assert.equal(all.skipped,4);assert.deepEqual(Array.from(filtered.eligible,row=>row.student.id),['b']);
});
test('bulk activation synchronizes only published arguments and keeps public documents minimal',async()=>{
 const a=fixture(),before=await a.submissions();const result=await c.runAttributionBulk(c.planAttribution([student('a')],[school],'',true),true,a);
 assert.equal(result.success,1);assert.equal(a.records.get('students/a').publicSchool,true);assert.equal(a.copies.size,2);assert.deepEqual(Object.keys(a.copies.get('case-a/old')).sort(),['countryCode','schoolName']);assert.deepEqual(await a.submissions(),before);assert.ok(a.writes.every(([key])=>key.startsWith('students/')));assert.equal(a.copies.has('case-a/jury'),false);
});
test('bulk withdrawal is durable, remains private on school reassignment, and cannot be bulk-enabled',async()=>{
 const row=student('a',{publicSchool:true}),a=fixture([row]);a.copies.set('case-a/old',{schoolName:school.name,countryCode:'TR'});
 const result=await c.runAttributionBulk(c.planAttribution([row],[school],'',false),false,a);assert.equal(result.success,1);const profile=a.records.get('students/a');assert.equal(profile.publicSchool,false);assert.equal(profile.schoolAttributionBlocked,true);assert.equal(a.copies.size,0);
 assert.equal((await c.syncStudentAttribution('a',true,a)).state,'exception');await c.saveSchoolAffiliation('a','school-a',false,a);assert.equal(a.records.get('students/a').schoolAttributionBlocked,true);
 await assert.rejects(c.saveSchoolAffiliation('a','school-a',true,a),/exception/);
});
test('partial activation stays private and retries finish without repeating completed students',async()=>{
 const rows=[student('a'),student('b')],a=fixture(rows),copy=a.copy;let fail=true;a.copy=async(...args)=>{if(fail&&a.records.get('students/b').schoolConsentVersion)throw Error('Synthetic failure');return copy(...args)};
 const first=await c.runAttributionBulk(c.planAttribution(rows,[school],'',true),true,a);assert.equal(first.success,1);assert.equal(first.failed,1);assert.equal(a.records.get('students/a').publicSchool,true);assert.equal(a.records.get('students/b').publicSchool,false);assert.equal(a.records.get('students/b').schoolAttributionBlocked,false);
 fail=false;const second=await c.runAttributionBulk(c.planAttribution(rows,[school],'',true),true,a);assert.equal(second.success,1);assert.equal(second.already,1);assert.equal(a.records.get('students/b').publicSchool,true);
});
test('withdrawal retry removes remaining copies even after permission was already revoked',async()=>{
 const row=student('a',{publicSchool:true}),a=fixture([row]),remove=a.removeCopy;let fail=true;a.removeCopy=async(...args)=>{if(fail)throw Error('Offline');return remove(...args)};a.copies.set('case-a/old',{schoolName:'Old',countryCode:'TR'});
 assert.equal((await c.runAttributionBulk(c.planAttribution([row],[school],'',false),false,a)).failed,1);assert.equal(a.records.get('students/a').schoolAttributionBlocked,true);fail=false;
 assert.equal((await c.runAttributionBulk(c.planAttribution([a.records.get('students/a')],[school],'',false),false,a)).success,1);assert.equal(a.copies.size,0);
});
test('concurrent withdrawal and school changes reject a delayed enabling transaction',async()=>{
 const a=fixture(),enable=a.enable;a.enable=async(...args)=>{a.records.set('students/a',{...a.records.get('students/a'),schoolAttributionBlocked:true,schoolConsentVersion:'WITHDRAWAL00000000000'});return enable(...args)};
 await assert.rejects(c.syncStudentAttribution('a',true,a),/changed/);assert.equal(a.records.get('students/a').publicSchool,false);
 const b=fixture();await assert.rejects(c.syncStudentAttribution('a',true,b,{schoolId:'school-b'}),/assignment changed/);assert.equal(b.writes.length,0);
});
test('only explicit reviewed individual action can clear exceptions; stale review cannot clear a newer withdrawal',async()=>{
 const row=student('a',{schoolAttributionBlocked:true,schoolConsentVersion:'ABCDEFGHIJKLMNOPQRST'}),a=fixture([row]);
 await assert.rejects(c.saveSchoolAffiliation('a','school-a',true,a,{allowExceptionClear:true,reviewToken:'stale'}),/review again/);
 await c.saveSchoolAffiliation('a','school-a',true,a,{allowExceptionClear:true,reviewToken:row.schoolConsentVersion,requireActive:true});assert.equal(a.records.get('students/a').publicSchool,true);assert.equal(a.records.get('students/a').schoolAttributionBlocked,false);
 const b=fixture([row]);await assert.rejects(c.reserveSchoolPermission('a',{schoolAttributionBlocked:false},null,b),/exception/);assert.equal(b.writes.length,0);
});
test('bulk stops when the administrator context changes without claiming remaining students succeeded',async()=>{
 const rows=[student('a'),student('b')],a=fixture(rows);a.copy=async()=>a.stop();const result=await c.runAttributionBulk(c.planAttribution(rows,[school],'',true),true,a);assert.equal(result.failed,1);assert.equal(result.success,0);assert.equal(result.remaining,1);assert.equal(a.records.get('students/b').schoolConsentVersion,undefined);
});
for(const enabled of [false,true])test('individual and repeated batch provisioning apply explicit school default '+enabled,async()=>{
 let saved;const a={current:()=>true,schoolSettings:async()=>c.newSchoolAttributionSettings({...school,autoAttribution:enabled}),open:()=>({auth:{},accountDomain:'synthetic.invalid'}),create:async()=>({user:{uid:'synthetic-new'}}),save:async(uid,profile)=>{saved={...profile}},read:async()=>snapshot(saved),remove:async()=>assert.fail('must not remove confirmed account'),close:async()=>{}};
 for(let i=0;i<3;i++){await c.provisionStudent({code:'student-'+i,name:'Synthetic Alias',password:'SyntheticPass123!',schoolId:'school-a'},a);assert.equal(saved.publicSchool,enabled);assert.equal(saved.schoolAttributionBlocked,false);assert.equal(saved.schoolId,'school-a');assert.equal('password'in saved,false)}
 a.save=async(uid,profile)=>{saved={...profile};throw Error('lost acknowledgement')};assert.equal((await c.provisionStudent({code:'student-retry',name:'Synthetic Alias',password:'SyntheticPass123!',schoolId:'school-a'},a)).publicSchool,enabled);
});
test('unconfigured schools remain off and invalid/inactive school lookup fails before Auth creation',async()=>{
 assert.equal(c.newSchoolAttributionSettings(school).autoAttribution,false);assert.throws(()=>c.validateSchool({...school,autoAttribution:'true'}));let opened=false;
 const a={current:()=>true,schoolSettings:async()=>c.newSchoolAttributionSettings({...school,active:false}),open:()=>{opened=true}};
 await assert.rejects(c.provisionStudent({code:'synthetic',name:'Alias',password:'Synthetic123!',schoolId:'school-a'},a),/active/);assert.equal(opened,false);
});
test('future approvals respect exceptions and never copy jury attribution',async()=>{
 const a=fixture([student('a',{publicSchool:true,schoolAttributionBlocked:true})]);const post={id:'future',status:'published',section:'defense',authorUid:'a'};
 assert.equal(await c.publishArgumentSchool('case-a',post,a),false);a.records.set('students/a',student('a',{publicSchool:true,schoolAttributionBlocked:false}));assert.equal(await c.publishArgumentSchool('case-a',post,a),true);assert.equal(await c.publishArgumentSchool('case-a',{...post,id:'ballot',section:'jury'},a),false);assert.equal(a.copies.has('case-a/ballot'),false);
});

test('automatic assignment rechecks the current school default before enabling',async()=>{
 const a=fixture();assert.equal((await c.syncStudentAttribution('a',true,a,{automatic:true})).state,'skipped');assert.equal(a.writes.length,0);
 a.records.set('schools/school-a',{...school,autoAttribution:true});const enable=a.enable;a.enable=async(...args)=>{a.records.set('schools/school-a',{...school,autoAttribution:false});return enable(...args)};await assert.rejects(c.syncStudentAttribution('a',true,a,{automatic:true}),/changed/);assert.equal(a.records.get('students/a').publicSchool,false);
});
