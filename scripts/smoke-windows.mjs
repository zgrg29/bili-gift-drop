import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import path from 'node:path';
import {mkdtemp,readFile} from 'node:fs/promises';
import {effect} from '../src/shared/rules.mjs';
import {t} from '../src/shared/i18n/index.mjs';
const languages=['zh-CN','ja','en'];
const data=await mkdtemp(path.resolve('build/exe-test-'));
const base='http://127.0.0.1:19329';
const env={...process.env,PORT:'19329',BILI_GIFT_DATA_DIR:data,BILI_GIFT_TEST_URL:base};
const binary=await readFile('dist/BiliGiftDrop-windows-x64.exe');
assert.equal(binary.readUInt16LE(binary.readUInt32LE(0x3c)+24+68),3,'EXE uses a visible Windows console');
let child;
async function start(){
  child=spawn(path.resolve('dist/BiliGiftDrop-windows-x64.exe'),['--no-open'],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let output='';child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>output+=b);
  for(let i=0;i<100;i++){
    if(child.exitCode!==null)throw Error(output);
    if(languages.every(language=>output.includes(t(language,'consoleStop')))){
      for(const language of languages){
        assert.ok(output.includes(t(language,'consoleReady')));
        assert.ok(output.includes(t(language,'consolePanel',{url:base})));
        assert.ok(output.includes(t(language,'consoleOverlay',{url:base+'/overlay'})));
      }return;
    }
    await new Promise(r=>setTimeout(r,100));
  }throw Error('Startup timeout: '+output);
}
async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill();await exited;}}
async function initial(query=''){const r=await fetch(base+'/api/events'+query);const reader=r.body.getReader();let text='';const decoder=new TextDecoder();while(!text.includes('\n\n')){const chunk=await reader.read();if(chunk.done)throw Error('SSE ended');text+=decoder.decode(chunk.value,{stream:true});}await reader.cancel();return JSON.parse(text.split('\n')[0].slice(6)).data;}
try{
  await start();
  const boot=await initial('?history=1');
  assert.equal(boot.config.guardEnabled,true);
  assert.equal(boot.config.guardListEnabled,true,'fresh installation enables the Great Voyage list');
  assert.equal(boot.config.guardListAutoScroll,true);
  assert.equal(boot.config.guardListDirection,'up');
  assert.equal(boot.config.guardListNewest,'bottom');
  assert.equal(boot.config.guardListX,1);
  assert.equal(boot.config.guardListWidth,24);
  assert.equal(boot.guardList.length,0,'fresh installation starts with an empty list');
  assert.equal(boot.config.scEnabled,true,'fresh installation enables SC by default');
  assert.equal(boot.config.scPersistent,false,'fresh installation keeps permanent Super Chat mode off');
  assert.equal(boot.config.scDisableScroll,false,'fresh installation keeps Super Chat scrolling enabled');
  assert.equal(boot.config.scNewestPosition,'bottom','fresh installation keeps the newest card at the bottom');
  assert.equal(boot.config.historyCurrency,'battery','battery is the default history amount');
  assert.equal(boot.login?.loggedIn,false,'fresh install is anonymous');
  assert.equal(boot.history.viewerCount,0,'fresh history starts empty');
  assert.equal((await initial()).history,undefined,'overlay clients do not receive the history snapshot');
  const duplicate=spawn(path.resolve('dist/BiliGiftDrop-windows-x64.exe'),['--no-open'],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let duplicateOutput='';duplicate.stdout.setEncoding('utf8');duplicate.stdout.on('data',b=>duplicateOutput+=b);duplicate.stderr.setEncoding('utf8');duplicate.stderr.on('data',b=>duplicateOutput+=b);
  assert.equal((await once(duplicate,'exit'))[0],0,duplicateOutput);
  assert.ok(duplicateOutput.includes(base),'duplicate launch reports existing panel');
  for(const language of languages)assert.ok(duplicateOutput.includes(t(language,'alreadyRunning',{url:base})));
  assert.equal((await fetch(base+'/')).status,200,'original service remains available');
  const smoke=spawn(process.execPath,['scripts/smoke.mjs'],{env,stdio:'inherit'});
  assert.equal((await once(smoke,'exit'))[0],0);
  const scSmoke=spawn(process.execPath,['scripts/smoke-sc.mjs'],{env,stdio:'inherit'});
  assert.equal((await once(scSmoke,'exit'))[0],0);
  const guardSmoke=spawn(process.execPath,['scripts/smoke-guard.mjs'],{env,stdio:'inherit'});assert.equal((await once(guardSmoke,'exit'))[0],0);
  const guardListSmoke=spawn(process.execPath,['scripts/smoke-guard-list.mjs'],{env,stdio:'inherit'});assert.equal((await once(guardListSmoke,'exit'))[0],0);
  const guardMedia=(await initial()).config.guardAsset3;
  for(const language of ['zh-CN','ja','en']){
    assert.equal((await fetch(base+'/api/config',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({language,minGiftScale:75,maxGiftScale:200,maxGiftScaleAmount:25,lifetime:45,maxCoverage:10,spawnRate:8,regionY:70,regionHeight:30,scEnabled:true,scPersistent:true,scDisableScroll:true,scNewestPosition:'top',scX:12.5,scY:9,scWidth:35,scCollapse:15,scHeight:60,scScrollSpeed:35,guardListX:2,guardListY:11,guardListWidth:28,guardListHeight:70,guardListItemWidth:80,guardListGap:9,guardListOpacity:55,guardListAutoScroll:false,guardListDirection:'down',guardListScrollSpeed:35,guardListNewest:'top'})})).status,200);
    assert.equal((await initial()).config.language,language);
    assert.equal((await fetch(base+`/src/shared/i18n/${language}.mjs`)).status,200);
  }
  const sizeConfig=(await initial()).config;
  assert.equal(effect({coinType:'gold',unitCoin:1000,totalCoin:1000,count:1},sizeConfig).size,64,'size follows unit price');
  assert.equal(effect({coinType:'gold',unitCoin:1000,totalCoin:100000,count:100},sizeConfig).size,64,'quantity does not change size');
  await stop();await start();
  const state=await initial();assert.equal(state.config.guardAsset3,guardMedia);assert.equal(state.config.guardWidth,100);assert.equal(state.config.guardX,85);assert.equal(state.config.guardY,89.5);assert.equal(state.config.guardOpacity,50);assert.equal(state.config.scOpacity,60);assert.equal(state.config.giftOpacity,70);assert.equal(state.config.scDisableScroll,true);assert.equal(state.config.scNewestPosition,'top');assert.equal((await fetch(base+guardMedia)).status,200);assert.equal(state.guard.current,null);assert.equal(state.config.language,'en');assert.equal(state.config.lifetime,45);assert.equal(state.config.historyCurrency,'jpy','history currency survives restart');
  assert.equal(state.config.guardListX,2);assert.equal(state.config.guardListY,11);assert.equal(state.config.guardListWidth,28);assert.equal(state.config.guardListHeight,70);assert.equal(state.config.guardListItemWidth,80);assert.equal(state.config.guardListGap,9);assert.equal(state.config.guardListOpacity,55);assert.equal(state.config.guardListAutoScroll,false);assert.equal(state.config.guardListDirection,'down');assert.equal(state.config.guardListScrollSpeed,35);assert.equal(state.config.guardListNewest,'top');assert.equal(state.guardList.length,0,'the list is session-only and starts empty after restart');
  for(const [key,value] of Object.entries({minGiftScale:75,maxGiftScale:200,maxGiftScaleAmount:25,maxCoverage:10,spawnRate:8,regionY:70,regionHeight:30,scEnabled:true,scPersistent:true,scDisableScroll:true,scNewestPosition:'top',scX:12.5,scY:9,scWidth:35,scCollapse:15,scHeight:60,scScrollSpeed:35,guardListX:2,guardListY:11,guardListWidth:28,guardListHeight:70,guardListItemWidth:80,guardListGap:9,guardListOpacity:55,guardListAutoScroll:false,guardListDirection:'down',guardListScrollSpeed:35,guardListNewest:'top'}))assert.equal(state.config[key],value);
  for(const file of ['/src/shared/sc-scroll.mjs','/src/shared/superchat.mjs','/src/overlay/superchat.mjs','/src/shared/rules.mjs','/src/shared/history.mjs','/src/shared/guard-list.mjs','/src/shared/guard-list.css','/src/overlay/guard-list.mjs','/src/shared/gift-names.mjs','/src/shared/i18n/zh-CN.mjs','/src/shared/i18n/ja.mjs','/src/shared/i18n/en.mjs','/src/shared/crowd.mjs','/src/overlay/overlay.mjs','/src/control/control.mjs','/src/control/vendor/qrcode.js']){
    const response=await fetch(base+file);assert.equal(response.status,200);
    if(file.endsWith('.js'))assert.match(response.headers.get('content-type')??'',/javascript/,'qrcode.js is served as JavaScript');
    assert.equal(await response.text(),await readFile('.'+file,'utf8'),'embedded source matches current working tree');
  }
  const manifest=JSON.parse(await readFile('build/manifest.json','utf8'));
  for(const file of manifest.files)assert.deepEqual(await readFile(path.join(data,'app',manifest.hash,file)),await readFile(file),'extracted embedded bytes: '+file);
  for(const file of manifest.files.filter(file=>/^src\/(control|overlay|shared)\//.test(file))){const response=await fetch(base+'/'+file);assert.equal(response.status,200,file);assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(file),'embedded bytes: '+file);}
  assert.equal(JSON.parse(await readFile(path.join(data,'data/config.json'),'utf8')).language,'en');
  assert.equal((await fetch(base+'/api/config',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({scEnabled:false})})).status,200);
  await stop();await start();assert.equal((await initial()).config.scEnabled,false,'saved off survives restart despite default on');
  await stop();
  await assert.rejects(fetch(base,{signal:AbortSignal.timeout(1500)}),'port is released after process exits');
  console.log('EXE startup, duplicate launch, embedded assets, three locales, simulation, clear and restart persistence: PASS');
}finally{await stop();}
