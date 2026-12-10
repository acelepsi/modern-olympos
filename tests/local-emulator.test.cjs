// Real SDK integration, strictly local demo emulators. Not part of network-free unit tests.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const appSdk = require('firebase/app');
const authSdk = require('firebase/auth');
const storeSdk = require('firebase/firestore');
const { seedLocal } = require('../scripts/seed-local.cjs');
const { PROJECT } = require('../scripts/local-settings.cjs');
const clients = new Map(), apps = [];
let accounts;
before(async () => {
  accounts = await seedLocal();
  const source = fs.readFileSync(path.join(__dirname, '..', 'firebase-client.js'), 'utf8').replace('export function', 'function');
  for (const account of accounts) {
    const context = { location: { hostname: '127.0.0.1', protocol: 'http:' }, __OLYMPOS_LOCAL_TEST__: true,
      sdk: { ...appSdk, ...authSdk, ...storeSdk, initializeApp: config => appSdk.initializeApp(config, account.role) } };
    vm.createContext(context); vm.runInContext(source, context);
    const client = vm.runInContext('initializeFirebaseClient(sdk)', context); apps.push(client.app);
    assert.equal(client.app.options.projectId, PROJECT);
    await authSdk.signInWithEmailAndPassword(client.auth, account.email, account.password);
    clients.set(account.role, client);
  }
});
after(async () => { await Promise.all(apps.map(app => appSdk.deleteApp(app))); });
const ref = (role, key) => storeSdk.doc(clients.get(role).db, key);
const account = role => accounts.find(a => a.role === role);
test('real synthetic administrator can list accounts and manage a trial under substituted local rules', async () => {
  const rows = await storeSdk.getDocs(storeSdk.collection(clients.get('admin').db, 'students')); assert.equal(rows.size, 5);
  await storeSdk.setDoc(ref('admin', 'trials/created-in-browser-test'), { title: 'Synthetic additional case', status: 'trial' });
  await storeSdk.updateDoc(ref('admin', 'trials/created-in-browser-test'), { title: 'Updated synthetic case' });
});
test('real student login can read own draft but observer cannot', async () => {
  const key = 'trials/local-preparation/submissions/private-prosecutor';
  assert.equal((await storeSdk.getDoc(ref('prosecutor', key))).data().status, 'draft');
  await assert.rejects(storeSdk.getDoc(ref('observer', key)), error => error.code === 'permission-denied');
});
test('real defender login sees the seeded pending submission and observer reads published content', async () => {
  assert.equal((await storeSdk.getDoc(ref('defender', 'trials/local-preparation/submissions/private-defender'))).data().status, 'pending');
  const published = await storeSdk.getDocs(storeSdk.query(storeSdk.collection(clients.get('observer').db, 'trials/local-preparation/submissions'), storeSdk.where('status', '==', 'published')));
  assert.equal(published.size, 2);
});
test('real juror can replace one own ballot while observer cannot vote', async () => {
  const ballot = { choice: 'guilty', reason: 'Synthetic browser integration reasoning.', castAt: storeSdk.serverTimestamp() };
  const key = `trials/local-voting/votes/${account('juror').uid}`;
  await storeSdk.setDoc(ref('juror', key), ballot);
  await storeSdk.setDoc(ref('juror', key), {...ballot,choice:'not-guilty'});assert.equal((await storeSdk.getDocFromServer(ref('juror',key))).data().choice,'not-guilty');
  await assert.rejects(storeSdk.setDoc(ref('observer', `trials/local-voting/votes/${account('observer').uid}`), ballot), error => error.code === 'permission-denied');
});
test('seeded empty trial rejects zero-vote publication and closed trial rejects reopening', async () => {
  await assert.rejects(storeSdk.updateDoc(ref('admin', 'trials/local-empty'), { verdictSummary: { guilty: 0, notGuilty: 0 } }), error => error.code === 'permission-denied');
  await assert.rejects(storeSdk.updateDoc(ref('admin', 'trials/local-closed'), { status: 'verdict' }), error => error.code === 'permission-denied');
});
test('administrator can provision student access and pause participation without altering the teacher account',async()=>{
 const teacher=clients.get('admin'),uid=teacher.auth.currentUser.uid;
 const app=appSdk.initializeApp({projectId:PROJECT,apiKey:'demo-only-not-a-real-api-key'},'student-provision-integration');
 const auth=authSdk.initializeAuth(app,{persistence:authSdk.inMemoryPersistence});authSdk.connectAuthEmulator(auth,'http://127.0.0.1:9099');
 try{
  const created=await authSdk.createUserWithEmailAndPassword(auth,'extra-student@students.demo-modern-olympos.invalid','SyntheticPassword123!');
  await storeSdk.setDoc(storeSdk.doc(teacher.db,'students',created.user.uid),{displayName:'New Alias',active:true,accountType:'student'});
  assert.equal(teacher.auth.currentUser.uid,uid);
  await storeSdk.updateDoc(storeSdk.doc(teacher.db,'students',created.user.uid),{active:false});
  assert.equal((await storeSdk.getDoc(storeSdk.doc(teacher.db,'students',created.user.uid))).data().active,false);
 }finally{await appSdk.deleteApp(app)}
});
test('real administrator can publish and withdraw an anonymous copy without exposing private ballot identities',async()=>{
 const {reviewReasoning}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','jury-reasoning.js')).href);
 const admin=clients.get('admin'),jurorId=account('juror').uid;let publicId=storeSdk.doc(storeSdk.collection(admin.db,'trials/local-published/publicReasoning')).id;
 const trialRef=ref('admin','trials/local-published'),ballotRef=ref('admin',`trials/local-published/votes/${jurorId}`);
 const originalVote=(await storeSdk.getDoc(ballotRef)).data(),originalTally=(await storeSdk.getDoc(trialRef)).data().verdictSummary;
 const api={current:()=>true,identifiers:accounts.map(a=>a.uid),newId:()=>publicId,trial:trialRef,ballot:ballotRef,review:ref('admin',`trials/local-published/reasoningReviews/${jurorId}`),publicCopy:id=>ref('admin',`trials/local-published/publicReasoning/${id}`),run:callback=>storeSdk.runTransaction(admin.db,callback)};
 try{await Promise.all([reviewReasoning(true,'An approved anonymous explanation for the public archive.',api),reviewReasoning(true,'An approved anonymous explanation for the public archive.',{...api,newId:()=>storeSdk.doc(storeSdk.collection(admin.db,'trials/local-published/publicReasoning')).id})]);}catch(error){error.message='Concurrent approval: '+error.message;throw error}
 publicId=(await storeSdk.getDoc(api.review)).data().publicId;assert.equal((await storeSdk.getDocs(storeSdk.collection(admin.db,'trials/local-published/publicReasoning'))).size,1);
 const anonymousApp=appSdk.initializeApp({projectId:PROJECT,apiKey:'demo-only-not-a-real-api-key'},'anonymous-reasoning-reader');apps.push(anonymousApp);
 const anonymousDb=storeSdk.getFirestore(anonymousApp);storeSdk.connectFirestoreEmulator(anonymousDb,'127.0.0.1',8080);
 const result=await storeSdk.getDoc(storeSdk.doc(anonymousDb,`trials/local-published/publicReasoning/${publicId}`));assert.deepEqual(Object.keys(result.data()).sort(),['choice','reason']);
 await assert.rejects(storeSdk.getDoc(storeSdk.doc(anonymousDb,`trials/local-published/votes/${jurorId}`)),error=>error.code==='permission-denied');
 await assert.rejects(storeSdk.getDoc(storeSdk.doc(anonymousDb,`trials/local-published/reasoningReviews/${jurorId}`)),error=>error.code==='permission-denied');
 try{await reviewReasoning(false,'',api);}catch(error){error.message='Withdrawal: '+error.message;throw error}assert.equal((await storeSdk.getDoc(storeSdk.doc(anonymousDb,`trials/local-published/publicReasoning/${publicId}`))).exists(),false);
 assert.deepEqual((await storeSdk.getDoc(ballotRef)).data(),originalVote);assert.deepEqual((await storeSdk.getDoc(trialRef)).data().verdictSummary,originalTally);
});

test('real trial charge and chronological published feed preserve historical evidence under local rules',async()=>{
 const {chronologicalSubmissions,validEvidence}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','case-content.js')).href);
 const key='trials/local-preparation';await storeSdk.updateDoc(ref('admin',key),{charge:'Synthetic case description'});
 assert.equal((await storeSdk.getDoc(ref('observer',key))).data().charge,'Synthetic case description');
 await assert.rejects(storeSdk.updateDoc(ref('observer',key),{charge:'Unauthorized'}),error=>error.code==='permission-denied');
 const privateKey=key+'/submissions/private-prosecutor';const original=(await storeSdk.getDoc(ref('prosecutor',privateKey))).data();
 await assert.rejects(storeSdk.updateDoc(ref('prosecutor',privateKey),{evidenceUrl:'http://example.org/new'}),error=>error.code==='permission-denied');
 const evidenceUrl='https://example.org/source';assert.equal(validEvidence(evidenceUrl),true);
 await storeSdk.updateDoc(ref('prosecutor',privateKey),{text:'Updated synthetic argument',evidenceUrl,status:'pending',feedback:''});
 await storeSdk.updateDoc(ref('admin',privateKey),{status:'published',feedback:''});
 const snapshot=await storeSdk.getDocs(storeSdk.query(storeSdk.collection(clients.get('observer').db,key+'/submissions'),storeSdk.where('status','==','published')));
 const ordered=chronologicalSubmissions(snapshot.docs);for(let i=1;i<ordered.length;i++)assert.ok(ordered[i-1].createdAt.toMillis()<=ordered[i].createdAt.toMillis());
 const saved=(await storeSdk.getDoc(ref('prosecutor',privateKey))).data();assert.equal(saved.createdAt.toMillis(),original.createdAt.toMillis());assert.equal(saved.evidenceUrl,evidenceUrl);
});

test('real shared administrator client manages encyclopedia while public and students remain read-only',async()=>{
 const {validateEntry}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','encyclopedia-data.js')).href);
 const entry=validateEntry({name:'Synthetic Character',tradition:'A synthetic tradition',introduction:'A teacher-written introduction.',biography:'Synthetic biography.',actions:'Synthetic actions.',perspectives:'Synthetic alternative perspectives.',sources:'Teacher-written synthetic citation.',portraitUrl:'',relatedTrialId:'local-closed',status:'draft'});
 const key='encyclopedia/integration-character';await storeSdk.setDoc(ref('admin',key),entry);await assert.rejects(storeSdk.getDoc(ref('observer',key)),error=>error.code==='permission-denied');
 await storeSdk.updateDoc(ref('admin',key),{status:'published'});assert.equal((await storeSdk.getDoc(ref('observer',key))).data().name,'Synthetic Character');
 const published=await storeSdk.getDocs(storeSdk.query(storeSdk.collection(clients.get('observer').db,'encyclopedia'),storeSdk.where('status','==','published')));assert.equal(published.size,1);
 await assert.rejects(storeSdk.updateDoc(ref('observer',key),{name:'Tampered'}),error=>error.code==='permission-denied');await assert.rejects(storeSdk.deleteDoc(ref('observer',key)),error=>error.code==='permission-denied');
 await storeSdk.updateDoc(ref('admin',key),{status:'draft'});await assert.rejects(storeSdk.getDoc(ref('observer',key)),error=>error.code==='permission-denied');await storeSdk.deleteDoc(ref('admin',key));
});

test('real school publication is opt-in; token transaction cannot re-enable a withdrawn permission',async()=>{
 const {saveSchoolAffiliation,enableSchoolPermission,reserveSchoolPermission}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','school-data.js')).href);
 const admin=clients.get('admin'),student=account('prosecutor').uid,school='integration-school';await storeSdk.setDoc(ref('admin','schools/'+school),{name:'Synthetic School',countryCode:'GR',active:true});
 const api={current:()=>true,read:parts=>storeSdk.getDocFromServer(ref('admin',parts.join('/'))),newToken:()=> 'ABCDEFGHIJKLMNOPQRST',assign:(uid,data,expected)=>reserveSchoolPermission(uid,data,expected,{current:()=>true,profileRef:uid=>ref('admin','students/'+uid),run:callback=>storeSdk.runTransaction(admin.db,callback)}),trials:async()=>[{id:'local-preparation'}],submissions:async(trial,uid)=>{const result=await storeSdk.getDocs(storeSdk.query(storeSdk.collection(admin.db,'trials/'+trial+'/submissions'),storeSdk.where('authorUid','==',uid)));return result.docs.map(item=>({id:item.id,...item.data()}))},removeCopy:(trial,id)=>storeSdk.deleteDoc(ref('admin',`trials/${trial}/attributions/${id}`)),copy:(trial,id,data)=>storeSdk.setDoc(ref('admin',`trials/${trial}/attributions/${id}`),data),enable:(uid,schoolId,token,schoolData)=>enableSchoolPermission(uid,schoolId,token,schoolData,{current:()=>true,profileRef:uid=>ref('admin','students/'+uid),schoolRef:id=>ref('admin','schools/'+id),run:callback=>storeSdk.runTransaction(admin.db,callback)})};
 await saveSchoolAffiliation(student,school,false,api);assert.equal((await storeSdk.getDoc(ref('admin','students/'+student))).data().publicSchool,false);
 const result=await saveSchoolAffiliation(student,school,true,api);assert.ok(result.count>=1);const copyPath='trials/local-preparation/attributions/published-prosecutor';const copy=await storeSdk.getDoc(ref('observer',copyPath));assert.deepEqual(Object.keys(copy.data()).sort(),['countryCode','schoolName']);
 let deny;const revoked=new Promise(resolve=>{deny=resolve});const unsubscribe=storeSdk.onSnapshot(ref('observer',copyPath),{includeMetadataChanges:true},snapshot=>{if(!snapshot.exists())deny({cleared:true})},error=>deny(error));
 await storeSdk.updateDoc(ref('admin','students/'+student),{publicSchool:false,schoolConsentVersion:'ZYXWVUTSRQPONMLKJIHG'});
 const freshApp=appSdk.initializeApp({projectId:PROJECT,apiKey:'demo-only-not-a-real-api-key'},'fresh-school-public-reader');apps.push(freshApp);const freshDb=storeSdk.getFirestore(freshApp);storeSdk.connectFirestoreEmulator(freshDb,'127.0.0.1',8080);
 await assert.rejects(storeSdk.getDocFromServer(storeSdk.doc(freshDb,copyPath)),error=>error.code==='permission-denied');
 await saveSchoolAffiliation(student,school,false,{...api,newToken:()=> 'ZYXWVUTSRQPONMLKJIHG'});await assert.rejects(storeSdk.getDocFromServer(ref('admin',copyPath)),error=>error.code==='permission-denied');
 const error=await Promise.race([revoked,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Revocation listener timed out')),7000);timer.unref()})]);assert.ok(error.code==='permission-denied'||error.cleared===true);unsubscribe();const after=await storeSdk.getDocFromServer(ref('observer',copyPath)).catch(error=>{assert.equal(error.code,'permission-denied');return null});if(after)assert.equal(after.exists(),false);
 const originalEnable=api.enable;api.enable=async(...args)=>{await storeSdk.updateDoc(ref('admin','students/'+student),{publicSchool:false,schoolConsentVersion:'ZYXWVUTSRQPONMLKJIHG'});return originalEnable(...args)};await assert.rejects(saveSchoolAffiliation(student,school,true,api),/Affiliation changed/);assert.equal((await storeSdk.getDoc(ref('admin','students/'+student))).data().publicSchool,false);
 await assert.rejects(storeSdk.getDoc(ref('observer','students/'+student)),error=>error.code==='permission-denied');
});

test('actual directory helpers publish explicitly, atomically synchronize, withdraw and preserve private data',async()=>{
 const c=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','school-directory.js')).href);
 const admin=clients.get('admin'),db=admin.db,id='synthetic-homepage-school',school={name:'Synthetic Homepage School',countryCode:'TR',active:true};
 const api={current:()=>true,schoolRef:id=>storeSdk.doc(db,'schools',id),publicRef:id=>storeSdk.doc(db,'publicSchools',id),run:callback=>storeSdk.runTransaction(db,callback)};
 const app=appSdk.initializeApp({projectId:PROJECT,apiKey:'demo-only-not-a-real-api-key'},'homepage-public-reader');apps.push(app);const publicDb=storeSdk.getFirestore(app);storeSdk.connectFirestoreEmulator(publicDb,'127.0.0.1',8080);
 const publicRef=storeSdk.doc(publicDb,'publicSchools',id);
 await c.saveDirectorySchool(id,school,api);assert.equal((await storeSdk.getDoc(publicRef)).exists(),false);
 await c.publishDirectorySchool(id,school,true,api);assert.deepEqual((await storeSdk.getDoc(publicRef)).data(),{name:school.name,countryCode:'TR'});
 await assert.rejects(storeSdk.getDocs(storeSdk.collection(publicDb,'schools')),error=>error.code==='permission-denied');await assert.rejects(storeSdk.getDocs(storeSdk.collection(publicDb,'students')),error=>error.code==='permission-denied');
 await c.saveDirectorySchool(id,{...school,name:'Renamed Synthetic School',countryCode:'RO'},api);assert.deepEqual((await storeSdk.getDoc(publicRef)).data(),{name:'Renamed Synthetic School',countryCode:'RO'});
 await c.saveDirectorySchool(id,{...school,active:false},api);assert.equal((await storeSdk.getDoc(publicRef)).exists(),false);await c.saveDirectorySchool(id,school,api);assert.equal((await storeSdk.getDoc(publicRef)).exists(),false);
 await c.publishDirectorySchool(id,school,true,api);await c.publishDirectorySchool(id,school,false,api);assert.equal((await storeSdk.getDoc(publicRef)).exists(),false);assert.equal((await storeSdk.getDoc(api.schoolRef(id))).data().active,true);
 const actual=await storeSdk.getDocs(storeSdk.collection(publicDb,'trials')),trusted=await storeSdk.getDocs(storeSdk.collection(db,'trials'));assert.equal(actual.size,trusted.size);
});

test('actual school batch uses isolated real emulator Auth, preserves teacher session and excludes existing logins',async()=>{
 const {createStudentBatch}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','student-batch.js')).href),{provisionStudent}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','student-accounts.js')).href);
 const admin=clients.get('admin'),teacherUid=admin.auth.currentUser.uid,school={id:'batch-private-school',name:'Synthetic Batch School',countryCode:'GR',active:true};await storeSdk.setDoc(storeSdk.doc(admin.db,'schools',school.id),{name:school.name,countryCode:school.countryCode,active:true});
 let sequence=0;const created=[];
 const api={current:()=>admin.auth.currentUser.uid===teacherUid,school:async id=>(await storeSdk.getDocFromServer(storeSdk.doc(admin.db,'schools',id))).data(),created:student=>created.push(student),provision:(input,current)=>provisionStudent(input,{
  current,open:()=>{const app=appSdk.initializeApp({projectId:PROJECT,apiKey:'demo-only-not-a-real-api-key'},'batch-isolated-'+(++sequence));const auth=authSdk.initializeAuth(app,{persistence:authSdk.inMemoryPersistence});authSdk.connectAuthEmulator(auth,'http://127.0.0.1:9099');return {app,auth,accountDomain:account('observer').email.split('@')[1]}},create:authSdk.createUserWithEmailAndPassword,remove:authSdk.deleteUser,close:session=>appSdk.deleteApp(session.app),save:(uid,profile)=>storeSdk.setDoc(storeSdk.doc(admin.db,'students',uid),profile),read:uid=>storeSdk.getDocFromServer(storeSdk.doc(admin.db,'students',uid))
 })};
 const batch=createStudentBatch(school,api);batch.add(2);batch.edit(0,'name','Synthetic Batch One');batch.edit(1,'name','Synthetic Batch Two');batch.generate();await batch.create();assert.equal(created.length,2);assert.equal(batch.credentials().length,2);assert.equal(admin.auth.currentUser.uid,teacherUid);
 for(const student of created){const profile=(await storeSdk.getDocFromServer(storeSdk.doc(admin.db,'students',student.id))).data();assert.equal(profile.schoolId,school.id);assert.equal(profile.publicSchool,false);assert.equal(Object.hasOwn(profile,'password'),false)}
 const duplicate=createStudentBatch(school,api);duplicate.add(1);duplicate.edit(0,'name','Different Alias');duplicate.edit(0,'code',batch.rows[0].code);duplicate.generate();await duplicate.create();assert.equal(duplicate.rows[0].state,'exists');assert.equal(duplicate.credentials().length,0);assert.equal(created.length,2);assert.equal(admin.auth.currentUser.uid,teacherUid);
 batch.clear();duplicate.clear();assert.equal(batch.credentials().length,0);
});

test('actual roster helpers keep opt-in separate and atomically update/withdraw only public participation metadata',async()=>{
 const {setRosterApproval,saveRoleWithRoster,revokeStudentRosters}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','roster-data.js')).href);const admin=clients.get('admin'),db=admin.db,uid='synthetic-roster-student',trial='local-preparation';
 await storeSdk.setDoc(storeSdk.doc(db,'students',uid),{displayName:'Synthetic Roster Alias',accountType:'student',active:true});
 const api={current:()=>true,ref:(...parts)=>storeSdk.doc(db,...parts),newId:()=>storeSdk.doc(storeSdk.collection(db,'trials')).id,run:fn=>storeSdk.runTransaction(db,fn),trials:async()=>[{id:trial}]};
 await saveRoleWithRoster(trial,uid,'juror',api);assert.equal((await storeSdk.getDocs(storeSdk.collection(db,'trials',trial,'publicRoster'))).size,0);await setRosterApproval(trial,uid,true,api);let docs=(await storeSdk.getDocs(storeSdk.collection(db,'trials',trial,'publicRoster'))).docs;assert.equal(docs.length,1);assert.notEqual(docs[0].id,uid);assert.deepEqual(Object.keys(docs[0].data()).sort(),['alias','countryCode','role','schoolName']);assert.equal(docs[0].data().role,'juror');
 await saveRoleWithRoster(trial,uid,'defender',api);assert.equal((await storeSdk.getDoc(docs[0].ref)).data().role,'defender');await saveRoleWithRoster(trial,uid,'unassigned',api);assert.equal((await storeSdk.getDoc(docs[0].ref)).exists(),false);await saveRoleWithRoster(trial,uid,'juror',api);assert.equal((await storeSdk.getDoc(docs[0].ref)).exists(),false);await setRosterApproval(trial,uid,true,api);await revokeStudentRosters(uid,api);assert.equal((await storeSdk.getDoc(docs[0].ref)).exists(),false);assert.equal((await storeSdk.getDoc(storeSdk.doc(db,'students',uid))).data().active,true);
});

test('actual bulk roster transactions preserve successes, retry unresolved students and resolve server-approved rows without rewriting',async()=>{
 const {setRosterApproval,saveRoleWithRoster}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','roster-data.js')).href),{planRosterBulk,runRosterBulk}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','roster-bulk.js')).href);const db=clients.get('admin').db,trial='local-preparation',rows=[];
 const api={current:()=>true,ref:(...parts)=>storeSdk.doc(db,...parts),newId:()=>storeSdk.doc(storeSdk.collection(db,'trials')).id,run:fn=>storeSdk.runTransaction(db,fn)};
 for(const [id,name,role] of [['synthetic-bulk-alpha','Bulk Alpha','prosecutor'],['synthetic-bulk-beta','Bulk Beta','juror']]){const student={accountType:'student',active:true,displayName:name};await storeSdk.setDoc(storeSdk.doc(db,'students',id),student);await saveRoleWithRoster(trial,id,role,api);rows.push({id,student,role,savedRole:role,approved:false,unknown:false,pending:false})}
 let fail=true,writes=0;const operations={current:()=>true,write:async(row,approve)=>{writes++;if(row.id==='synthetic-bulk-beta'&&fail)throw Error('Synthetic unavailable');return setRosterApproval(trial,row.id,approve,{...api,skipResolved:true,review:row.review})},saved:(row,approve)=>{rows.find(item=>item.id===row.id).approved=approve},failed(){}};
 const first=await runRosterBulk(planRosterBulk(rows,true),true,operations);assert.equal(first.changed,1);assert.equal(first.failed,1);fail=false;const retry=await runRosterBulk(planRosterBulk(rows,true),true,operations);assert.equal(retry.changed,1);assert.equal(retry.already,1);assert.equal(retry.failed,0);assert.equal(writes,3);
 const id=(await storeSdk.getDoc(storeSdk.doc(db,'trials',trial,'rosterPermissions',rows[0].id))).data().publicId,copy=await storeSdk.getDoc(storeSdk.doc(db,'trials',trial,'publicRoster',id));const stale=await runRosterBulk(planRosterBulk([{...rows[0],approved:false}],true),true,operations);assert.equal(stale.changed,0);assert.equal(stale.already,1);assert.deepEqual((await storeSdk.getDoc(copy.ref)).data(),copy.data());
 const withdrawal=await runRosterBulk(planRosterBulk(rows,false),false,{...operations,write:(row,approve)=>setRosterApproval(trial,row.id,approve,{...api,skipResolved:true})});assert.equal(withdrawal.changed,2);for(const row of rows){assert.equal((await storeSdk.getDoc(storeSdk.doc(db,'trials',trial,'assignments',row.id))).data().role,row.savedRole);assert.equal((await storeSdk.getDoc(storeSdk.doc(db,'trials',trial,'rosterPermissions',row.id))).data().approved,false)}
});

test('real school defaults provision individual and batch accounts without publishing credentials or roster consent',async()=>{
 const {createStudentBatch}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','student-batch.js')).href),{provisionStudent}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','student-accounts.js')).href),{newSchoolAttributionSettings}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','school-data.js')).href);
 const admin=clients.get('admin'),teacherUid=admin.auth.currentUser.uid,school={id:'automatic-school',name:'Synthetic Automatic School',countryCode:'RO',active:true,autoAttribution:true};const {id,...metadata}=school;await storeSdk.setDoc(ref('admin','schools/'+id),metadata);let sequence=0;
 const settings=async id=>newSchoolAttributionSettings((await storeSdk.getDocFromServer(ref('admin','schools/'+id))).data());
 const provision=(input,current)=>provisionStudent(input,{current,schoolSettings:settings,open:()=>{const app=appSdk.initializeApp({projectId:PROJECT,apiKey:'demo-only-not-a-real-api-key'},'auto-isolated-'+(++sequence)),auth=authSdk.initializeAuth(app,{persistence:authSdk.inMemoryPersistence});authSdk.connectAuthEmulator(auth,'http://127.0.0.1:9099');return {app,auth,accountDomain:account('observer').email.split('@')[1]}},create:authSdk.createUserWithEmailAndPassword,remove:authSdk.deleteUser,close:session=>appSdk.deleteApp(session.app),save:(uid,profile)=>storeSdk.setDoc(ref('admin','students/'+uid),profile),read:uid=>storeSdk.getDocFromServer(ref('admin','students/'+uid))});
 const current=()=>admin.auth.currentUser.uid===teacherUid,individual=await provision({code:'auto-individual',name:'Synthetic Automatic Individual',password:'SyntheticPassword123!',schoolId:id},current),created=[];
 const batch=createStudentBatch(school,{current,school:async id=>(await storeSdk.getDocFromServer(ref('admin','schools/'+id))).data(),provision,created:row=>created.push(row)});batch.add(2);batch.edit(0,'name','Synthetic Automatic One');batch.edit(1,'name','Synthetic Automatic Two');batch.generate();await batch.create();assert.equal(created.length,2);
 for(const row of [individual,...created]){const data=(await storeSdk.getDocFromServer(ref('admin','students/'+row.id))).data();assert.equal(data.publicSchool,true);assert.equal(data.schoolAttributionBlocked,false);assert.deepEqual(Object.keys(data).sort(),['accountType','active','displayName','publicSchool','schoolAttributionBlocked','schoolId']);await assert.rejects(storeSdk.getDocFromServer(ref('observer','students/'+row.id)),error=>error.code==='permission-denied')}
 assert.equal(admin.auth.currentUser.uid,teacherUid);await assert.rejects(storeSdk.getDocs(storeSdk.collection(clients.get('observer').db,'schools')),error=>error.code==='permission-denied');batch.clear();
});

test('real bulk attribution synchronizes historical arguments, honors withdrawal and protects future approvals and jury data',async()=>{
 const {saveSchoolAffiliation,enableSchoolPermission,reserveSchoolPermission,publishArgumentSchool}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','school-data.js')).href),{planAttribution,runAttributionBulk}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','attribution-policy.js')).href);
 const admin=clients.get('admin'),uid=account('prosecutor').uid,id='automatic-school',school={id,...(await storeSdk.getDocFromServer(ref('admin','schools/'+id))).data()};
 const txApi={current:()=>true,profileRef:uid=>ref('admin','students/'+uid),schoolRef:id=>ref('admin','schools/'+id),run:callback=>storeSdk.runTransaction(admin.db,callback)};
 const api={current:()=>true,read:parts=>storeSdk.getDocFromServer(ref('admin',parts.join('/'))),newToken:()=>storeSdk.doc(storeSdk.collection(admin.db,'schools')).id,assign:(uid,data,expected)=>reserveSchoolPermission(uid,data,expected,txApi),enable:(uid,id,token,data,options)=>enableSchoolPermission(uid,id,token,data,txApi,options),trials:async()=>[{id:'local-preparation'}],submissions:async(trial,uid)=>(await storeSdk.getDocs(storeSdk.query(storeSdk.collection(admin.db,'trials/'+trial+'/submissions'),storeSdk.where('authorUid','==',uid)))).docs.map(doc=>({id:doc.id,...doc.data()})),copy:(trial,id,data)=>storeSdk.setDoc(ref('admin',`trials/${trial}/attributions/${id}`),data),removeCopy:(trial,id)=>storeSdk.deleteDoc(ref('admin',`trials/${trial}/attributions/${id}`))};
 await saveSchoolAffiliation(uid,id,false,api);const key='trials/local-preparation/submissions/published-prosecutor',copy='trials/local-preparation/attributions/published-prosecutor',before=(await storeSdk.getDocFromServer(ref('admin',key))).data(),profile=()=>storeSdk.getDocFromServer(ref('admin','students/'+uid));
 let row={id:uid,...(await profile()).data()};const copyOperation=api.copy;api.copy=async()=>{throw Error('Synthetic interrupted publication')};let result=await runAttributionBulk(planAttribution([row],[school],'',true),true,api);assert.equal(result.failed,1);assert.equal((await profile()).data().publicSchool,false);api.copy=copyOperation;result=await runAttributionBulk(planAttribution([row],[school],'',true),true,api);assert.equal(result.success,1);assert.deepEqual((await storeSdk.getDocFromServer(ref('observer',copy))).data(),{schoolName:school.name,countryCode:school.countryCode});assert.deepEqual((await storeSdk.getDocFromServer(ref('admin',key))).data(),before);
 row={id:uid,...(await profile()).data()};result=await runAttributionBulk(planAttribution([row],[school],'',false),false,api);assert.equal(result.success,1);row={id:uid,...(await profile()).data()};assert.equal(row.schoolAttributionBlocked,true);assert.equal(planAttribution([row],[school],'',true).exceptions,1);await assert.rejects(storeSdk.getDocFromServer(ref('observer',copy)),error=>error.code==='permission-denied');assert.equal(await publishArgumentSchool('local-preparation',{id:'published-prosecutor',...before},api),false);
 await saveSchoolAffiliation(uid,id,true,api,{allowExceptionClear:true,reviewToken:row.schoolConsentVersion,requireActive:true});assert.equal(await publishArgumentSchool('local-preparation',{id:'published-prosecutor',...before},api),true);assert.equal(await publishArgumentSchool('local-preparation',{id:'jury',status:'published',section:'jury',authorUid:uid},api),false);await assert.rejects(storeSdk.getDocs(storeSdk.collection(clients.get('observer').db,'trials/local-preparation/votes')),error=>error.code==='permission-denied');
});

test('real SDK concurrent periods preserve arguments and one latest private ballot through final closure',async()=>{
 const {trialPeriods,juryParticipation}=await import(require('node:url').pathToFileURL(path.join(__dirname,'..','trial-periods.js')).href),trial='independent-period-integration',key='trials/'+trial,uid=account('juror').uid,prosecutor=account('prosecutor').uid,defender=account('defender').uid;
 await storeSdk.setDoc(ref('admin',key),{title:'Synthetic independent periods',status:'trial',argumentsOpen:true,votingOpen:true});for(const [id,role]of [[uid,'juror'],[prosecutor,'prosecutor'],[defender,'defender']])await storeSdk.setDoc(ref('admin',key+'/assignments/'+id),{role});
 const makeSubmission=async(role,section,id)=>{const authorUid=account(role).uid,profile=(await storeSdk.getDocFromServer(ref(role,'students/'+authorUid))).data();await storeSdk.setDoc(ref(role,key+'/submissions/'+id),{trialId:trial,authorUid,authorName:profile.displayName,section,text:'A supported synthetic argument during concurrent voting.',evidenceUrl:'',status:'pending',feedback:'',createdAt:storeSdk.serverTimestamp()})};
 await makeSubmission('prosecutor','prosecution','first');await storeSdk.updateDoc(ref('admin',key+'/submissions/first'),{status:'published',feedback:''});assert.equal((await storeSdk.getDocs(storeSdk.query(storeSdk.collection(clients.get('juror').db,key+'/submissions'),storeSdk.where('status','==','published')))).size,1);
 const vote=key+'/votes/'+uid;await storeSdk.setDoc(ref('juror',vote),{choice:'guilty',reason:'The first argument initially supported this decision.',castAt:storeSdk.serverTimestamp()});await makeSubmission('defender','defense','second');await storeSdk.updateDoc(ref('admin',key+'/submissions/second'),{status:'published',feedback:''});await storeSdk.setDoc(ref('juror',vote),{choice:'not-guilty',reason:'The newly approved defense changed my final reasoning.',castAt:storeSdk.serverTimestamp()});
 const votes=await storeSdk.getDocsFromServer(storeSdk.collection(clients.get('admin').db,key+'/votes'));assert.equal(votes.size,1);assert.equal(votes.docs[0].data().choice,'not-guilty');await assert.rejects(storeSdk.getDocFromServer(ref('observer',vote)),error=>error.code==='permission-denied');
 await storeSdk.updateDoc(ref('admin',key),{argumentsOpen:false});await storeSdk.setDoc(ref('juror',vote),{...votes.docs[0].data(),castAt:storeSdk.serverTimestamp()});await assert.rejects(makeSubmission('prosecutor','prosecution','late-argument'),error=>error.code==='permission-denied');await storeSdk.updateDoc(ref('admin',key),{votingOpen:false,votingClosed:true});await assert.rejects(storeSdk.setDoc(ref('juror',vote),{choice:'guilty',reason:'This attempted late update must never be accepted.',castAt:storeSdk.serverTimestamp()}),error=>error.code==='permission-denied');
 const profile=(await storeSdk.getDocFromServer(ref('admin','students/'+uid))).data(),participation=juryParticipation([{id:uid,role:'juror'}],new Map([[uid,profile]]),votes.docs.map(row=>({id:row.id,ballot:row.data()})));assert.equal(participation.valid.length,1);assert.equal(participation.notGuilty,1);await storeSdk.updateDoc(ref('admin',key),{status:'closed'});await storeSdk.updateDoc(ref('admin',key),{verdictSummary:{guilty:participation.guilty,notGuilty:participation.notGuilty}});assert.equal(trialPeriods((await storeSdk.getDocFromServer(ref('observer',key))).data()).completed,true);await assert.rejects(storeSdk.updateDoc(ref('admin',key),{verdictSummary:{guilty:1,notGuilty:0}}),error=>error.code==='permission-denied');
});
