// Actual public markup/CSS, real reading controls and synthetic public content only.
// No Firebase SDK, production requests or external fonts: all three pages use identical fallbacks.
// Fixture CSP permits the existing encyclopedia inline form handler; connections stay blocked.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{spawn,spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..'),baseline=!!process.env.TYPOGRAPHY_BASELINE_DIR,errors=[];
const read=name=>fs.readFileSync(path.join(baseline&&['style.css','court.html'].includes(name)?process.env.TYPOGRAPHY_BASELINE_DIR:root,name),'utf8');
const chrome=[process.env.CHROME_BIN,'/usr/bin/chromium','chromium','google-chrome'].filter(Boolean).find(bin=>spawnSync(bin,['--version'],{encoding:'utf8'}).status===0);assert.ok(chrome,'Install Chrome or set CHROME_BIN.');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'olympos-typography-'));
const fixture=`import {setupCourtReading} from './court-reading.js';import {createSchoolAttribution} from './school-attribution.js';import {setupCourtTabs,renderTrialProgress} from './court-ui.js';
const byId=id=>document.getElementById(id);
if(location.pathname==='/court.html'){
 byId('defendant-name').textContent='Medusa';renderTrialProgress({status:'trial',argumentsOpen:true,votingOpen:true});
 const schools=createSchoolAttribution({db:{},doc:(_, ...parts)=>parts,onSnapshot:(ref,options,next)=>{queueMicrotask(()=>next({exists:()=>true,data:()=>({schoolName:'Synthetic Partner School',countryCode:'TR'}),metadata:{fromCache:false,hasPendingWrites:false}}));return()=>{}}});window.reader=setupCourtReading({tabs:setupCourtTabs(),renderSchool:(...args)=>schools.render(...args)});reader.reset('synthetic-case');
 reader.brief(('Before this court stands Medusa, whose story raises questions of responsibility, power and prejudice. Consider the sources carefully and weigh the evidence offered by both sides. ').repeat(8)+'\\n\\nEvery argument deserves a fair hearing.');
 reader.update(['prosecution','defense'].flatMap(section=>[0,1].map(i=>({id:section+i,status:'published',section,authorName:section==='prosecution'?'Ariadne':'Daedalus',text:('This synthetic argument asks the court to consider intention and responsibility. The evidence should be read in its mythological context. ').repeat(i?2:18)+'\\n\\nA separate paragraph preserves the narrative structure.',evidenceUrl:'https://example.org/source',createdAt:{toMillis:()=>1700000000000+i}}))));
}else if(location.pathname==='/archive.html'){
 byId('archive-page').setAttribute('aria-busy','false');byId('archive-browser').hidden=true;byId('archive-detail').hidden=false;byId('archive-title').textContent='Medusa';byId('archive-info').textContent='A completed synthetic case about responsibility and justice.';
 for(const side of ['prosecution','defense']){const article=document.createElement('article');article.className='argument-card';const name=document.createElement('h4');name.className='archive-alias';name.textContent=side==='prosecution'?'Ariadne':'Daedalus';const p=document.createElement('p');p.className='archive-argument-text';p.textContent='The court considered the sources, intention and responsibility. This synthetic case file preserves the arguments presented by both sides.';article.append(name,p);byId('archive-'+side).append(article)}
 byId('archive-outcome').textContent='Final verdict published';byId('archive-reasoning').textContent='No approved anonymous reasoning has been published.';
}else{
 byId('encyclopedia-page').setAttribute('aria-busy','false');const article=document.createElement('article');article.className='encyclopedia-card';const h=document.createElement('h2');h.textContent='Medusa';const p=document.createElement('p');p.className='encyclopedia-prose';p.textContent='Explore the different sources and interpretations of Medusa’s story, from ancient mythology to the modern classroom.';article.append(h,p);for(let i=0;i<12;i++)byId('encyclopedia-list').append(article.cloneNode(true));
}window.fixtureReady=true;`;
const allowed=new Set(['court.html','archive.html','who-is-who.html','fixture.js',...fs.readdirSync(root).filter(name=>/\.(css|js|svg)$/.test(name))]);
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.slice(1);if(!allowed.has(name)){res.writeHead(404);return res.end()}let body=name==='fixture.js'?fixture:read(name);if(name.endsWith('.css'))body=body.replace(/@import\s+url\([^)]*\);/g,'');if(name.endsWith('.html'))body=body.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('<head>','<head><link rel="icon" href="data:,">').replace('</body>','<script type="module" src="fixture.js"></script></body>');res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':'text/html');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self'; img-src 'self' data:; connect-src 'none'");res.end(body)});
const browser=spawn(chrome,['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run','--remote-debugging-pipe',`--user-data-dir=${path.join(tmp,'profile')}`],{stdio:['ignore','ignore','pipe','pipe','pipe']});
let serial=0,buffer='',session,checks=0,stderr='';const pending=new Map();browser.stderr.on('data',data=>{stderr=(stderr+data).slice(-3000)});
browser.stdio[4].on('data',data=>{buffer+=data;let end;while((end=buffer.indexOf('\0'))>=0){const message=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);if(message.method==='Runtime.exceptionThrown')errors.push(JSON.stringify(message.params.exceptionDetails));if(message.method==='Runtime.consoleAPICalled'&&message.params.type==='error')errors.push(JSON.stringify(message.params.args));if(message.method==='Log.entryAdded'&&message.params.entry.level==='error')errors.push(JSON.stringify(message.params.entry));if(pending.has(message.id)){const item=pending.get(message.id);pending.delete(message.id);clearTimeout(item.timer);message.error?item.reject(Error(JSON.stringify(message.error))):item.resolve(message.result)}}});
function send(method,params={},target=session){return new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(()=>{pending.delete(id);reject(Error('Chrome timeout: '+method+' '+stderr))},20000);pending.set(id,{resolve,reject,timer});browser.stdio[3].write(JSON.stringify({id,method,params,...target?{sessionId:target}:{}})+'\0')})}
async function evaluate(expression){const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value}
function check(ok,label){assert.ok(ok,label);checks++}
async function navigate(url){await send('Page.navigate',{url});for(let i=0;i<80;i++){try{if(await evaluate(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'`))return}catch{}await new Promise(resolve=>setTimeout(resolve,25))}throw Error('Fixture load timeout')}




const metrics=[];
async function frames(){await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')}
(async()=>{try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const target=await send('Target.createTarget',{url:'about:blank'},null);session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true},null)).sessionId;await send('Page.enable');await send('Runtime.enable');await send('Log.enable');
 for(const width of [375,768,1024,1440,1920]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});await send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
  const shared=[];
  for(const page of ['court','archive','who-is-who']){
   await navigate(`http://127.0.0.1:${server.address().port}/${page}.html`);for(let i=0;i<100&&!await evaluate('!!window.fixtureReady');i++)await new Promise(resolve=>setTimeout(resolve,20));check(await evaluate('!!window.fixtureReady'),'synthetic page initialized '+page);await frames();
   const m=await evaluate(`(()=>{const css=s=>{const c=getComputedStyle(document.querySelector(s)),r=document.querySelector(s).getBoundingClientRect();return {fontSize:c.fontSize,fontFamily:c.fontFamily,lineHeight:c.lineHeight,width:r.width,height:r.height,x:r.x,y:r.y,bottom:r.bottom,padding:c.padding}},data={root:css('html'),header:css('.site-header'),nav:css('.primary-nav a'),logo:css('.site-emblem'),wordmark:css('.wordmark'),login:css('.login-btn'),overflow:document.documentElement.scrollWidth>innerWidth,zoom:visualViewport.scale,dpr:devicePixelRatio};if(document.querySelector('.dossier'))Object.assign(data,{dossier:css('.dossier'),narrative:css('.dossier-case'),progress:css('.trial-progress'),toolbar:css('.court-record-toolbar'),toolbarHeading:css('.court-record-toolbar h2'),body:css('.argument-card .text'),author:css('.argument-card .author'),school:css('.argument-card .school-attribution'),card:css('.argument-card'),firstCardTop:document.querySelector('.argument-card').getBoundingClientRect().top});return data})()`);
   metrics.push({page,width,...m});shared.push(m);check(!m.overflow,'no overflow '+page+' '+width);check(m.zoom===1&&m.dpr===1&&m.root.fontSize==='16px','100% zoom and common root scale '+page+' '+width);
   if(!baseline&&page==='court'){
    check(m.body.fontSize==='16px'&&Math.abs(parseFloat(m.body.lineHeight)/16-1.65)<.01&&m.author.fontSize==='16px'&&m.school.fontSize==='14.4px','compact readable argument scale '+width);
    check(Math.abs(parseFloat(m.toolbarHeading.fontSize)-22.4)<.1,'1.4rem Court Record heading '+width);
    check(await evaluate("[...document.querySelectorAll('.record-controls input,.record-controls select,.record-actions button')].filter(el=>el.getClientRects().length).every(el=>el.getBoundingClientRect().height>=44)"),'44px reading controls '+width);
    if(width>=1024)check(m.firstCardTop<900,'first argument visible in initial desktop viewport '+width);
    await evaluate("document.querySelector('.argument-card .argument-toggle:not([hidden])').click()");check(await evaluate("document.querySelector('.argument-card .argument-toggle[aria-expanded=true]')!==null"),'argument expansion retained '+width);
    await evaluate("document.querySelector('.argument-card .argument-toggle[aria-expanded=true]').click();document.querySelector('.column-header').scrollIntoView();scrollBy(0,20)");check(await evaluate("[...document.querySelectorAll('.column-header')].filter(el=>el.getClientRects().length).some(el=>Math.abs(el.getBoundingClientRect().top)<1)"),'column headings remain sticky '+width);await evaluate('scrollTo(0,0)');
   }
   if(process.env.TYPOGRAPHY_SCREENSHOT_DIR&&(width===375||width===1440)){fs.mkdirSync(process.env.TYPOGRAPHY_SCREENSHOT_DIR,{recursive:true});const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(process.env.TYPOGRAPHY_SCREENSHOT_DIR,`${page}-${width}.png`),Buffer.from(shot.data,'base64'))}
  }
  if(!baseline)for(const key of ['header','nav','logo','wordmark','login'])check(shared.every(m=>JSON.stringify(m[key])===JSON.stringify(shared[0][key])),'identical shared '+key+' across public pages '+width);
 }
 if(process.env.TYPOGRAPHY_SCREENSHOT_DIR)fs.writeFileSync(path.join(process.env.TYPOGRAPHY_SCREENSHOT_DIR,'metrics.json'),JSON.stringify(metrics,null,2));
 check(errors.length===0,'no unexpected browser errors: '+errors.join('\n'));console.log(`PASS ${baseline?'baseline':'final'} public typography: ${checks} real Chrome checks`);
}finally{server.closeAllConnections();server.close();browser.kill('SIGTERM');for(const item of pending.values())clearTimeout(item.timer);setTimeout(()=>fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3,retryDelay:100}),300).unref()}})().catch(error=>{console.error(error);process.exitCode=1});
