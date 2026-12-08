import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const base=process.env.BILI_GIFT_TEST_URL||'http://127.0.0.1:19329';
async function post(action,data={}){
  const r=await fetch(base+'/api/'+action,{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(data)});
  return r;
}
async function snapshot(){
  const r=await fetch(base+'/api/events');const reader=r.body.getReader();let text='';const decoder=new TextDecoder();
  while(!text.includes('\n\n')){const chunk=await reader.read();if(chunk.done)throw Error('SSE ended');text+=decoder.decode(chunk.value,{stream:true});}
  await reader.cancel();return JSON.parse(text.split('\n')[0].slice(6)).data;
}
const boot=await snapshot();
assert.ok(Array.isArray(boot.guardList),'init carries the session list');
assert.equal(boot.config.guardListEnabled,true,'the list is enabled by default');
assert.equal(boot.config.guardListDirection,'up');
assert.equal(boot.config.guardListNewest,'bottom');
await post('clear',{});
assert.equal((await snapshot()).guardList.length,0);
for(const [level,count]of [[3,1],[2,3],[1,12]])assert.equal((await post('guard-test',{level,count})).status,200);
let state=await snapshot();
assert.equal(state.guardList.length,3,'each simulated purchase creates one row');
assert.deepEqual(state.guardList.map(item=>[item.level,item.count,item.unit]),[[3,1,'月'],[2,3,'月'],[1,12,'月']]);
assert.ok(state.guardList.every(item=>item.demo===true));
assert.equal(state.guard.current.level,3,'the celebration queue still plays');

await post('config',{guardEnabled:false,guardListEnabled:false});
assert.equal((await post('guard-test',{level:3,count:1})).status,400,'both modules off rejects a test event');
const kept=state.guardList.length;
await post('config',{guardListEnabled:true});
assert.equal((await post('guard-test',{level:2,count:6})).status,200,'the list works with the effect off');
state=await snapshot();
assert.equal(state.guardList.length,kept+1);
assert.equal(state.guard.current,null,'the effect queue stays empty when disabled');
await post('config',{guardListEnabled:false});
assert.equal((await snapshot()).guardList.length,kept+1,'disabling the list does not delete rows');
await post('config',{guardListEnabled:true});

const png=await readFile('src/overlay/assets/guard-ships-v1.png');
assert.equal((await fetch(base+'/api/guard-upload?level=2&kind=list',{method:'POST',headers:{Origin:'https://example.com'},body:png})).status,403);
assert.equal((await fetch(base+'/api/guard-upload?level=2&kind=list',{method:'POST',headers:{Origin:base},body:'invalid media'})).status,400);
const mp4=Buffer.alloc(16);mp4.write('ftyp',4,'ascii');
assert.equal((await fetch(base+'/api/guard-upload?level=2&kind=list',{method:'POST',headers:{Origin:base},body:mp4})).status,400,'list backgrounds reject video');
assert.equal((await fetch(base+'/api/guard-upload?level=2&kind=other',{method:'POST',headers:{Origin:base},body:png})).status,400,'unknown upload kinds are rejected');
assert.equal((await fetch(base+'/api/guard-upload?level=2&kind=effect',{method:'POST',headers:{Origin:base},body:png})).status,200,'the effect upload still accepts images');
assert.equal((await fetch(base+'/api/guard-upload?level=2&kind=list',{method:'POST',headers:{Origin:base},body:png})).status,200);
state=await snapshot();
const listUrl=state.config.guardListAsset2;assert.ok(listUrl.startsWith('/media/'));
assert.deepEqual(Buffer.from(await (await fetch(base+listUrl)).arrayBuffer()),png);
assert.ok(state.config.guardAsset2.startsWith('/media/'),'effect and list assets stay separate');

const layout={guardListX:2,guardListY:11,guardListWidth:28,guardListHeight:70,guardListItemWidth:80,guardListGap:9,guardListOpacity:55,guardListAutoScroll:false,guardListDirection:'down',guardListScrollSpeed:35,guardListNewest:'top'};
assert.equal((await post('config',layout)).status,200);
state=await snapshot();
for(const [key,value]of Object.entries(layout))assert.equal(state.config[key],value,key);
assert.equal((await post('config',{guardListAsset2:null})).status,200);
assert.equal((await snapshot()).config.guardListAsset2,null,'restoring the default background clears only that tier');

await post('guard-list-clear',{});
assert.equal((await snapshot()).guardList.length,0);
assert.equal((await post('guard-test',{level:1,count:12})).status,200);
assert.equal((await snapshot()).guardList.length,1);
await post('clear',{});
assert.equal((await snapshot()).guardList.length,0,'Clear removes the list as well');
assert.equal((await post('config',{guardEnabled:true,guardListEnabled:true})).status,200);
console.log('Guard list HTTP/SSE: defaults, simulations, independent toggles, no delete on disable, uploads, separate assets, layout persistence, clear PASS');
