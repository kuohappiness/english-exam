import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import puppeteer from 'puppeteer-core'; import assert from 'node:assert/strict';
import { merge3 } from '../site/merge.js';
// --- merge unit
assert.deepEqual(merge3({a:1,b:2},{a:1},{a:1,b:2}),{a:1});
assert.deepEqual(merge3({a:1,b:2},{a:1},{a:5,b:2}),{a:5});
assert.deepEqual(merge3({},{r:{p1:{score:1,at:1}}},{r:{p1:{score:4,at:2},p2:{score:2,at:1}}}),{r:{p1:{score:4,at:2},p2:{score:2,at:1}}});
assert.deepEqual(merge3({l:['x','y']},{l:['x']},{l:['x','y','z']}),{l:['x','z']});
assert.deepEqual(merge3({t:[]},{t:[{id:1,at:5}]},{t:[{id:2,at:3}]}).t.map(x=>x.id),[2,1]);
{const w=(saved,play,x)=>({saved,cases:{w2:{play,...x}}}),m=(a,b)=>merge3(w(1,{p:0}),a,b).cases.w2;
assert.deepEqual(m(w(5,{p:1,q:1}),w(9,{p:2,r:1},{code:1})),{play:{p:2,r:1},code:1});
assert.deepEqual(m(w(9,{p:1,q:1},{solved:3}),w(5,{p:2,r:1},{code:1})),{play:{p:1,q:1},solved:3,code:1});
assert.deepEqual(m(w(9,[1,2]),w(5,[2,3])).play,[1,2]);assert.deepEqual(m(w(9,{p:0}),w(5,{p:7})).play,{p:7})}
const T={'.html':'text/html','.js':'text/javascript'};
const srv=http.createServer((q,s)=>{const u=q.url.split('?')[0];
  if(u==='/mark'){let b='';q.on('data',c=>b+=c).on('end',()=>{global.markReq=JSON.parse(b);global.markAuth=q.headers.authorization;const r={readable:true,transcript:'Hi Bailey,\n\nI goed to school.',points:[1,2,3,4].map(()=>({done:true,zh:'好'})),scores:{content:4,comm:4,org:3,lang:3},why:{content:'a',comm:'b',org:'c',lang:'d'},praise:['good'],fixes:[{orig:'I goed',fix:'I went',why:'過去式',type:'時態'}],next:'加油'};s.write(JSON.stringify({t:'{"transcript"'})+'\n');setTimeout(()=>s.end(JSON.stringify({result:r})+'\n'),200)});return}
  let f=u.startsWith('/sdk/')?'.'+u:'../site'+(u==='/'?'/index.html':u);if(!fs.existsSync(f)){s.statusCode=404;return s.end()}
  s.setHeader('content-type',T[path.extname(f)]||'text/plain');s.end(fs.readFileSync(f))}).listen(5599);
const br=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--no-proxy-server','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],headless:true});
const errs=[];
async function dev(email,name){const c=await br.createBrowserContext(),p=await c.newPage();await p.setViewport({width:1080,height:810,hasTouch:true});
  p.on('pageerror',e=>errs.push(email+': '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|ERR_|permission/i.test(m.text()))errs.push(email+' console: '+m.text())});
  await p.evaluateOnNewDocument(()=>{window.FIREBASE_SDK='/sdk/';window.ENG_TEST=o=>{o.A.connectAuthEmulator(o.auth,'http://127.0.0.1:9099',{disableWarnings:true});o.F.connectFirestoreEmulator(o.db,'127.0.0.1',8080);window.X=o};Object.defineProperty(window,'MARK_URL',{get:()=>'/mark',set(){}})});
  await p.goto('http://127.0.0.1:5599/');await p.waitForSelector('#in');
  if(email)await login(p,email,name);return p}
const login=(p,email,name)=>p.evaluate((email,name)=>X.A.signInWithCredential(X.auth,X.A.GoogleAuthProvider.credential(JSON.stringify({sub:email,email,name,email_verified:true}))).then(()=>{}),email,name);
const has=(p,t)=>p.waitForFunction(t=>document.body.innerText.includes(t),{timeout:15000},t);
const fr=async(p,sel)=>{await p.waitForSelector('#stage iframe');const h=await p.$('#stage iframe'),f=await h.contentFrame();await f.waitForSelector(sel,{timeout:15000});return f};
const synced=p=>p.waitForFunction(()=>document.querySelector('#sync')?.textContent==='已存到雲端',{timeout:15000});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ok=t=>console.log('ok',t);
try{
  const no=await dev('nobody@example.com','No');await has(no,'還不能使用');ok('not on list blocked');
  const t=await dev('teacher@example.com','Teacher');await has(t,'老師設定');
  await t.$eval('#emails',e=>e.value='');await t.type('#emails','Amy@example.com\nbob@example.com\nzoe@example.com\nben@example.com');await t.click('#saveem');await has(t,'共 4 位');
  await (await t.$('#pack')).uploadFile('../packs/pet.engpack','../packs/fce.engpack','../packs/daily.engpack','../packs/journey.engpack');await has(t,'題目已更新');ok('packs uploaded');
  // 以前音檔放在題目檔裡（f），改成分開上傳後舊的要留著，只換有改的
  const mk=(n,o)=>(fs.writeFileSync('../packs/tmp-'+n+'.engpack',JSON.stringify({app:'journey',...o})),'../packs/tmp-'+n+'.engpack'),A=x=>({id:x,d:Buffer.from(x).toString('base64')});
  const jm=()=>t.evaluate(async()=>{const m=(await X.F.getDoc(X.F.doc(X.db,'engContent','journey'))).data(),q=await X.F.getDocs(X.F.collection(X.db,'engContent'));return{m,ids:q.docs.map(d=>d.id).filter(i=>i.startsWith('journey_')).sort()}});
  const up=async(txt,...f)=>{await(await t.waitForSelector('#pack')).uploadFile(...f);await has(t,txt);await wait(400)},jp=JSON.parse(fs.readFileSync('../packs/journey.engpack'));
  await up('進度 的題目已更新',mk('1',{v:'old1',parts:jp.parts,files:{'1-1-a':A('aa'),'1-1-b':A('bb')}}));
  await up('1-2 的音檔已更新',mk('2',{v:'new1',parts:jp.parts,files:{},sets:true}),mk('3-audio-1-2',{set:'1-2',v:'s2',files:{'1-2-a':A('cc')}}));
  let J=await jm();assert.deepEqual(J.m,{v:'new1',n:1,f:{},a:{'1-1':{'1-1-a':'aa','1-1-b':'bb'},'1-2':{'1-2-a':'cc'}}});assert.deepEqual(J.ids,['journey_f_aa','journey_f_bb','journey_f_cc','journey_new1_0']);
  await up('1-1 的音檔已更新',mk('4',{set:'1-1',v:'s1',files:{'1-1-a':A('aa'),'1-1-b':A('dd')}}));J=await jm();assert.deepEqual(J.ids,['journey_f_aa','journey_f_cc','journey_f_dd','journey_new1_0']);
  await up('進度 的題目已更新','../packs/journey.engpack');J=await jm();assert.deepEqual(Object.keys(J.m.a),['1-1','1-2']);assert.equal(J.ids.length,4);ok('audio sets');
  // device 1
  const s0=await dev('amy@example.com','Amy');await has(s0,'PET 閱讀小冒險');assert(!(await s0.evaluate(()=>document.body.innerText)).includes('老師設定'));
  await s0.screenshot({path:'menu.png'});
  await s0.click('[data-open=pet]');let f=await fr(s0,'#nm');await f.type('#nm','Amy');await f.click('button[type=submit]');await f.waitForSelector('[data-act=open]');
  const p1=async(f,j)=>{await f.click('[data-act=open][data-p=p1]');for(let i=0;i<5;i++){await f.click(`[data-act=p1pick][data-j="${j}"]`);await f.click('[data-act=p1sub]');await f.click('[data-act=p1next]')}await f.click('[data-act=home]')};
  await p1(f,0);await wait(2500);await synced(s0);ok('pet part 1 saved');await s0.screenshot({path:'pet.png'});
  // device 2, same account
  const s1=await dev('amy@example.com','Amy');await has(s1,'PET');await s1.click('[data-open=pet]');let g=await fr(s1,'[data-act=open]');
  assert.equal(await g.evaluate(()=>user.name+Object.keys(user.results)),'Amyp1');ok('second device sees record');
  // both change
  await g.evaluate(()=>{user.results.p2={score:5,total:5,ans:{},at:Date.now()};saveStore()});await wait(2500);await synced(s1);
  await f.evaluate(()=>{delete user.results.p1;user.results.p3={score:2,total:5,ans:{},at:Date.now()};saveStore()});await wait(3000);await synced(s0);
  assert.equal(await f.evaluate(()=>Object.keys(user.results).sort().join()),'p2,p3');ok('merge into running page, deletion kept');
  // busy page must not lose remote items
  await f.evaluate(()=>go('p4'));await g.evaluate(()=>{user.results.p5={score:1,total:6,ans:{},at:Date.now()};saveStore()});await wait(3500);
  await f.evaluate(()=>{user.results.p6={score:1,total:6,ans:{},at:Date.now()};saveStore()});await wait(3000);
  await f.evaluate(()=>{user.sec='w';saveStore()});await wait(3000);await f.evaluate(()=>{go('home');saveStore()});await wait(3000);
  assert.equal(await f.evaluate(()=>Object.keys(user.results).sort().join()),'p2,p3,p5,p6');ok('no loss while busy');
  // writing + photo + AI
  await f.evaluate(async()=>{const c=document.createElement('canvas');c.width=1800;c.height=1350;const x=c.getContext('2d');for(let i=0;i<60000;i++){x.fillStyle='hsl('+Math.random()*360+',80%,50%)';x.fillRect(Math.random()*1800,Math.random()*1350,9,9)}
    const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.95));window.sz=b.size;await photoPut('pTEST',b);WR('3-1|e').draft.push('pTEST');saveStore();wGo('e',3)});
  await f.click('[data-act=wsend]');await f.waitForFunction(()=>document.body.innerText.includes('I went'),{timeout:15000});
  assert(global.markAuth.startsWith('Bearer ey'));assert.equal(global.markReq.images.length,1);assert(global.markReq.images[0].startsWith('/9j/'));ok('AI marking shown, photo '+await f.evaluate(()=>sz));
  await wait(2500);await synced(s0);await s0.screenshot({path:'writing.png'});
  await s1.click('#back');await has(s1,'匯入舊網站');await s1.click('[data-open=pet]');g=await fr(s1,'[data-act=skill]');
  await g.evaluate(()=>wGo('e',4));await g.waitForFunction(()=>{const i=document.querySelector('img[data-ph]');return i&&i.naturalWidth>0},{timeout:15000});ok('photo on second device');
  // teacher view
  await t.reload();await has(t,'amy@example.com');await t.evaluate(()=>{const r=[...document.querySelectorAll('.row')].find(x=>x.innerText.includes('amy@'));r.querySelector('[data-app=pet]').click()});
  const tv=await fr(t,'[data-act=skill]');assert((await tv.evaluate(()=>document.body.innerText)).includes('嗨，Amy'));await tv.evaluate(()=>{user.results={};saveStore()});await wait(2500);
  assert(await g.evaluate(()=>Object.keys(user.results).length)>=4);await t.click('#back');await has(t,'老師設定');await t.screenshot({path:'teacher.png',fullPage:true});ok('teacher read-only view');
  // fce
  await s1.click('#back');await s1.click('[data-group=fce]');await s1.screenshot({path:'group.png'});await s1.waitForSelector('[data-open=fce]',{visible:true});await s1.click('[data-open=fce]');g=await fr(s1,'[data-do=open]');await g.evaluate(()=>{DO.open('p1');A('p1')[0]=1;save()});await wait(2500);await synced(s1);await s1.screenshot({path:'fce.png'});
  await s0.click('#back');await s0.click('[data-group=fce]');await s0.waitForSelector('[data-open=fce]',{visible:true});await s0.click('[data-open=fce]');f=await fr(s0,'[data-do]');assert.equal(await f.evaluate(()=>S.a['1-1'].p1[0]),1);ok('fce sync');await f.evaluate(()=>{S.log.push({t:'1-1',p:'p1',s:6,m:8,x:false,at:Date.now()});save()});await wait(2500);await synced(s0);
  // daily: audio from the pack, finish day 1 on one device, see it on the other
  await s0.click('#back');await s0.click('[data-open=daily]');f=await fr(s0,'#go');await s0.screenshot({path:'daily.png'});await f.click('#go');await f.waitForSelector('#pp');
  await f.waitForFunction(async()=>{const b=await parent.ENG_HOST.file('w1-a');return b.size>5e5},{timeout:15000});await f.click('#pp');await f.waitForFunction(()=>document.querySelectorAll('.s.on').length===1);await f.click('#pp');ok('daily audio');
  assert(await f.evaluate(async()=>{const s=await navigator.mediaDevices.getUserMedia({audio:true}),r=new MediaRecorder(s),b=await new Promise(k=>{r.ondataavailable=e=>k(e.data);r.start();setTimeout(()=>r.stop(),600)});s.getTracks().forEach(t=>t.stop());return b.size})>0);ok('microphone in practice frame');
  for(let i=0;i<6&&await f.$('#nx');i++){await f.click('#nx');await wait(150)}await f.waitForSelector('#wall');await f.click('#wall');await wait(2500);await synced(s0);
  await s1.click('#back');await s1.click('[data-open=daily]');g=await fr(s1,'#go');assert.equal(await g.evaluate(()=>Object.keys(JSON.parse(parent.ENG_HOST.store.getItem()).days.w1d1.done).length>=3),true);ok('daily sync');
  // remote change reaches an open daily page; progress page reads both records, saves its own
  await s0.click('#back');await s0.click('[data-open=journey]');f=await fr(s0,'[data-k]');const log=()=>f.evaluate(()=>document.querySelector('.log')?.innerText||'');
  await f.waitForFunction(()=>/FCE/.test(document.querySelector('.log')?.innerText)&&/每日/.test(document.querySelector('.log')?.innerText),{timeout:15000});
  await s0.screenshot({path:'journey.png'});await f.click('[data-k=gram]');await wait(2500);await synced(s0);assert.match(await log(),/文法/);
  await s1.click('#back');await s1.click('[data-open=journey]');g=await fr(s1,'[data-k]');await g.waitForFunction(()=>/文法/.test(document.querySelector('.log')?.innerText)&&/每日/.test(document.querySelector('.log')?.innerText),{timeout:15000});ok('progress page reads fce+daily, syncs own log');
  await f.click('[data-o]');await s0.waitForFunction(()=>document.querySelector('#stage iframe')?.title==='每日 20 分鐘英文',{timeout:15000});f=await fr(s0,'#go,#nx');ok('progress opens practice');
  await s0.click('#back');await s0.click('#up');
  // weekly report: student sees own, every PET attempt is kept, teacher sees the student's
  assert(await s0.evaluate(async()=>{const d=JSON.parse((await X.F.getDoc(X.F.doc(X.db,'engRecords',X.auth.currentUser.uid,'apps','pet'))).data().data);return d.log.some(e=>e.k==='p1')&&!d.results.p1&&d.log.some(e=>e.k==='p5')}));
  await s0.click('#rep');await has(s0,'Amy 的學習週報');await has(s0,'Part 1 短文理解');await has(s0,'FCE 1-1');await has(s0,'寫作　14 / 20');await s0.screenshot({path:'report.png',fullPage:true});
  assert(await s0.$eval('#next',e=>e.disabled));await s0.click('#prev');await has(s0,'這一週沒有練習紀錄');await s0.click('#next');await has(s0,'FCE 1-1');await s0.setViewport({width:390,height:800,hasTouch:true});await s0.screenshot({path:'report-phone.png',fullPage:true});
  assert(await s0.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await s0.setViewport({width:1080,height:810,hasTouch:true});await s0.click('#up');
  await t.evaluate(()=>{const r=[...document.querySelectorAll('.row')].find(x=>x.innerText.includes('amy@'));r.querySelector('[data-rep]').click()});await has(t,'Amy 的學習週報');await has(t,'Part 1 短文理解');await t.click('#up');await has(t,'老師設定');ok('weekly report');
  // import
  const old={name:'舊名字',ava:'🦊',results:{p1:{score:4,total:5,ans:[0,1,2,0,1],at:1700000000000},p2:{score:1,total:5,ans:{},at:1}},nb:{q:{'3-1|p1|0':{n:1,m:false,at:1}},w:{}}};
  const code='PET1:'+zlib.gzipSync(JSON.stringify(old)).toString('base64');
  await s0.waitForSelector('#code');await s0.evaluate(c=>{document.querySelector('details').open=true;document.querySelector('#code').value=c.slice(0,60)+'\n'+c.slice(60)},code);await s0.click('#imp');await has(s0,'匯入完成');
  await s0.click('[data-open=pet]');f=await fr(s0,'[data-act=skill]');assert.deepEqual(await f.evaluate(()=>[user.name,user.results.p1.score,user.results.p2.score,!!user.nb.q['3-1|p1|0'],!!user.wr['3-1|e']]),['Amy',4,5,true,true]);ok('import merges');
  // offline
  await s0.setOfflineMode(true);await f.evaluate(()=>{user.results.p4={score:3,total:5,ans:{},at:Date.now()};saveStore()});await wait(15500);
  assert.match(await s0.$eval('#sync',e=>e.textContent),/先存在這台/);await s0.setOfflineMode(false);await s0.evaluate(()=>dispatchEvent(new Event('online')));await synced(s0);ok('offline then resync');
  // other account on the same iPad
  await s0.click('#back');await s0.waitForSelector('#out',{visible:true});await s0.click('#out');await s0.waitForSelector('#in');await login(s0,'bob@example.com','Bob');await has(s0,'Bob');await s0.click('[data-open=pet]');await fr(s0,'#nm');ok('accounts separate');
}catch(e){console.log('FAIL',e.stack.split('\n').slice(0,6).join('\n'));for(const [i,c] of br.browserContexts().entries())for(const p of await c.pages())await p.screenshot({path:`fail${i}.png`}).catch(()=>{});process.exitCode=1}
console.log('page errors',errs);await br.close();srv.close();
