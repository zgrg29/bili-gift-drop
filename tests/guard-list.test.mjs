import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {GuardList,guardListBox,guardListCardRatio} from '../src/shared/guard-list.mjs';
import {normalizeGuard,guardCrops,guardSpriteSize,guardSpriteStyle,guardTerm} from '../src/shared/guard.mjs';
import {config,defaults} from '../src/shared/rules.mjs';
import {scrollRange} from '../src/shared/sc-scroll.mjs';
import {resources,t} from '../src/shared/i18n/index.mjs';

const now=1800000000000,stamp=now/1000;
const item=(key,over={})=>({key,id:key,uid:String(key),user:`观众${key}`,avatar:null,level:3,count:1,unit:'月',stamp,demo:false,...over});

test('guard list settings default, survive old configs and clamp with the SC region rules',()=>{
  assert.equal(defaults.guardListEnabled,true);
  assert.equal(defaults.guardListX,1);
  assert.equal(defaults.guardListY,10);
  assert.equal(defaults.guardListWidth,24);
  assert.equal(defaults.guardListHeight,80);
  assert.equal(defaults.guardListOpacity,100);
  assert.equal(defaults.guardListItemWidth,100);
  assert.equal(defaults.guardListGap,8);
  assert.equal(defaults.guardListAutoScroll,true);
  assert.equal(defaults.guardListDirection,'up');
  assert.equal(defaults.guardListScrollSpeed,20);
  assert.equal(defaults.guardListNewest,'bottom');
  assert.equal(defaults.guardListAsset1,null);
  const old=config({language:'ja',guardEnabled:true,scEnabled:true});
  assert.equal(old.guardListEnabled,true,'old configs receive the enabled-by-default list');
  assert.equal(old.guardListAsset1,null);
  assert.equal(old.guardListDirection,'up');
  assert.equal(old.guardListNewest,'bottom');
  const saved=config({guardListEnabled:false,guardListX:3.5,guardListY:12.5,guardListWidth:31,guardListHeight:66,guardListOpacity:42,guardListItemWidth:72,guardListGap:11,guardListAutoScroll:false,guardListDirection:'down',guardListScrollSpeed:45,guardListNewest:'top',guardListAsset2:'/media/abc-123.png'});
  assert.deepEqual(config(JSON.parse(JSON.stringify(saved))),saved,'JSON restart keeps every list key');
  assert.deepEqual(config({language:'en'},saved),{...saved,language:'en'},'language changes keep list settings');
  assert.equal(config({guardListEnabled:'yes'},saved).guardListEnabled,false,'only booleans are accepted');
  assert.equal(config({guardListAutoScroll:'no'},saved).guardListAutoScroll,false);
  assert.equal(config({guardListDirection:'left'},saved).guardListDirection,'down','invalid direction keeps the previous value');
  assert.equal(config({guardListNewest:'left'},saved).guardListNewest,'top');
  const clamped=config({guardListX:99,guardListY:99,guardListWidth:99,guardListHeight:99,guardListItemWidth:1,guardListGap:99,guardListScrollSpeed:999});
  assert.equal(clamped.guardListX,80);
  assert.equal(clamped.guardListY,90);
  assert.equal(clamped.guardListWidth,20);
  assert.equal(clamped.guardListHeight,10);
  assert.equal(clamped.guardListItemWidth,30);
  assert.equal(clamped.guardListGap,50);
  assert.equal(clamped.guardListScrollSpeed,120);
  assert.equal(config({guardListAsset1:'/media/a.mp4'}).guardListAsset1,null,'list backgrounds are images only');
  assert.equal(config({guardListAsset1:'/media/a-1.gif'}).guardListAsset1,'/media/a-1.gif');
  assert.equal(config({guardListAsset1:null},saved).guardListAsset1,null,'restoring the default background is accepted');
  assert.deepEqual(guardListBox(defaults),{x:1,y:10,width:24,height:80});
  assert.deepEqual(guardListBox({guardListX:95,guardListWidth:100,guardListY:95,guardListHeight:100}),{x:80,y:90,width:20,height:10});
  assert.equal(guardListCardRatio,3);
});

test('guard event semantics: months only with an explicit 月 unit; one record per purchase',()=>{
  const buy={cmd:'GUARD_BUY',data:{uid:4,username:'原名',guard_level:3,num:6,start_time:stamp}};
  const a=normalizeGuard(buy,now);
  assert.equal(a.unit,null,'GUARD_BUY has no unit');
  assert.equal(a.count,6);
  assert.equal(guardTerm(a,'zh-CN'),'舰长 · 期限未知','a bare quantity is never treated as months');
  const toast={cmd:'USER_TOAST_MSG_V2',data:{sender_uinfo:{uid:4,base:{name:'原名',face:'https://i0.hdslb.com/a.png'}},guard_info:{guard_level:3,start_time:stamp},pay_info:{num:6,unit:'月'},option:{source:0}}};
  const b=normalizeGuard(toast,now);
  assert.equal(b.key,a.key,'cross-format key merges the same purchase');
  assert.equal(b.unit,'月');
  assert.equal(guardTerm(b,'zh-CN'),'6个月舰长');
  toast.data.pay_info.unit='*3天';
  assert.equal(guardTerm(normalizeGuard(toast,now),'en'),'Captain · *3天','special units keep the platform text');
  assert.equal(guardTerm({level:2,count:1,unit:'月'},'en'),'1 month · Admiral');

  const list=new GuardList();
  assert.equal(list.add(a).status,'added');
  assert.equal(list.items.length,1);
  assert.equal(list.items[0].unit,null);
  const rich=list.add({...b,avatar:null});
  assert.equal(rich.status,'updated');
  assert.equal(rich.changes.unit,'月');
  assert.equal(list.items.length,1,'the rich toast does not add a record');
  assert.equal(list.update(a.key,{avatar:'/cache/a.png',user:'完整昵称'}).avatar,'/cache/a.png');
  assert.equal(list.update('missing',{avatar:'/cache/x'}),null);
  assert.equal(list.add({...b,avatar:null,id:'different-transaction'}).status,'duplicate','a repeated push stays duplicate');
  assert.equal(list.items.length,1);

  const renewal=normalizeGuard({...buy,data:{...buy.data,start_time:stamp+60}},now+60000);
  assert.notEqual(renewal.key,a.key,'a later independent purchase has a different key');
  assert.equal(list.add(renewal).status,'added');
  const upgrade=normalizeGuard({cmd:'GUARD_BUY',data:{uid:4,username:'原名',guard_level:2,num:1,start_time:stamp+120}},now+120000);
  assert.equal(list.add(upgrade).status,'added');
  assert.equal(list.items.length,3,'renewal and tier upgrade are separate rows');
  const demo=list.add({...item('demo',{demo:true,level:1,count:12,uid:''})});
  assert.equal(demo.status,'added');
  assert.equal(list.items.at(-1).demo,true);
  list.clear();
  assert.equal(list.items.length,0);
  assert.equal(list.add(a).status,'added','clear resets identity for a new session');
  for(let i=0;i<200;i++)list.add(item('n'+i,{stamp:stamp+i}));
  assert.equal(list.items.length,201,'the list has no item cap');
});

test('sprite crop metadata matches the shipped asset and stays free of NaN',async()=>{
  const png=await readFile(new URL('../src/overlay/assets/guard-ships-v1.png',import.meta.url));
  assert.equal(png.readUInt32BE(16),guardSpriteSize.width);
  assert.equal(png.readUInt32BE(20),guardSpriteSize.height);
  for(const level of [1,2,3]){
    const style=guardSpriteStyle(level);
    assert.equal(style.aspectRatio,`${guardCrops[level][2]}/${guardCrops[level][3]}`);
    assert.doesNotMatch(style.backgroundSize+style.backgroundPosition,/NaN|Infinity/);
  }
  assert.equal(guardSpriteStyle(1).backgroundPosition.split(' ')[1],'0.0000%','a full-height crop avoids a zero denominator');
});

test('list renderer: ordering, anchoring, scroll, updates, assets, persistence and no deletion',async()=>{
  const source=(await readFile(new URL('../src/overlay/guard-list.mjs',import.meta.url),'utf8')).replace(/^import .*;$/gm,'').replace('export function','function');
  const elements=[];let listener,frame;
  class Element{
    children=[];style={};dataset={};attrs={};hidden=false;className='';_top=0;offsetHeight=0;offsetTop=0;
    constructor(tag){this.tagName=tag.toUpperCase();this.style={setProperty:(k,v)=>{this.style[k]=v;}};elements.push(this);}
    append(...nodes){for(const n of nodes){if(n.parent)n.parent.children=n.parent.children.filter(x=>x!==n);n.parent=this;this.children.push(n);}this._update();}
    prepend(...nodes){for(const n of nodes.slice().reverse()){if(n.parent)n.parent.children=n.parent.children.filter(x=>x!==n);n.parent=this;this.children.unshift(n);}this._update();}
    replaceChildren(...nodes){for(const n of nodes)n.parent=this;this.children=nodes;this._update();}
    setAttribute(k,v){this.attrs[k]=v;}getAttribute(k){return this.attrs[k]??null;}removeAttribute(k){delete this.attrs[k];}
    setProperty(k,v){this[k]=v;}
    get src(){return this.attrs.src??'';}set src(v){this.attrs.src=v;}
    get scrollHeight(){return this._scrollHeight??this.children.length*100;}
    get clientHeight(){return this._clientHeight??200;}
    get clientWidth(){return this._clientWidth??400;}
    get scrollTop(){return this._top;}
    set scrollTop(v){const max=Math.max(0,this.scrollHeight-this.clientHeight);this._top=Math.max(0,Math.min(max,Math.floor(v)));}
    _update(){this._scrollHeight=Math.max(this.children.length*100,this._clientHeight??200);this.children.forEach((c,i)=>{c.offsetTop=i*100;c.offsetHeight=100;});}
  }
  const body=new Element('body'),documentElement={clientWidth:1920,clientHeight:1080};
  const sandbox={scrollRange,guardListBox,guardListCardRatio,guardSpriteStyle,guardTerm,t,Intl,JSON,Map,Math,Date,
    document:{body,documentElement,createElement:tag=>new Element(tag),fonts:null},
    requestAnimationFrame:fn=>{frame=fn;},
    ResizeObserver:class{observe(){}},
    events:{addEventListener:(type,fn)=>{listener=fn;}},
    getConfig:()=>c};
  let c={...defaults,language:'zh-CN',guardListEnabled:true,guardListAutoScroll:false,guardListNewest:'bottom',guardListX:1,guardListY:10,guardListWidth:24,guardListHeight:80};
  vm.runInNewContext(source+';this.guardList=guardList;',sandbox);
  sandbox.guardList(sandbox.events,()=>c);
  const send=(type,data)=>listener({data:JSON.stringify({type,data})});
  const items=[item('a',{count:1}),item('b',{level:2,count:3}),item('c',{level:1,count:12,user:'总督观众'})];
  send('init',{guardList:items});
  const root=body.children[0];
  assert.equal(root.className,'guard-list');
  assert.equal(root.children.length,3);
  assert.equal(root.children[0].dataset.level,'3');
  assert.equal(root.children[1].dataset.level,'2');
  assert.equal(root.children[2].dataset.level,'1');
  assert.ok(root.children[0]._refs.term.textContent.includes('1'));
  assert.ok(root.children[1]._refs.term.textContent.includes('3'));
  assert.equal(root.children[2]._refs.name.textContent,'总督观众');
  assert.equal(root.children[0]._refs.fallback.hidden,false,'no avatar means the first character is shown');
  assert.equal(root.children[0]._refs.fallback.textContent,'观');

  assert.equal(root.scrollTop,100,'bottom mode anchors the newest card at the bottom edge');
  send('guard-list-add',item('d',{level:3,count:2}));
  assert.equal(root.children.length,4);
  assert.equal(root.scrollTop,200,'a new bottom record moves the anchor');
  assert.equal(root.children.at(-1).dataset.level,'3');
  assert.equal(root.children.at(-1)._refs.term.textContent,'2个月舰长');

  c={...c,guardListNewest:'top'};
  send('config',c);
  assert.deepEqual(root.children.map(card=>card._refs.name.textContent),['观众d','总督观众','观众b','观众a']);
  assert.equal(root.scrollTop,0,'top mode anchors the newest card at the top edge');
  send('guard-list-add',item('e',{level:2,count:6}));
  assert.equal(root.children[0]._refs.term.textContent,'6个月提督');

  send('guard-list-update',{key:'a',user:'完整昵称',avatar:'/cache/a.png'});
  const updated=root.children.find(card=>card._refs.name.textContent==='完整昵称');
  assert.ok(updated);
  assert.equal(updated._refs.avatar.hidden,false);
  assert.equal(updated._refs.avatar.src,'/cache/a.png');
  assert.equal(updated._refs.fallback.hidden,true);

  c={...c,guardListAsset2:'/media/bg-1.png'};
  send('config',c);
  const level2=root.children.find(card=>card.dataset.level==='2');
  assert.equal(level2.dataset.custom,'true');
  assert.match(level2.style.backgroundImage,/bg-1\.png/);
  const level3=root.children.find(card=>card.dataset.level==='3');
  assert.equal(level3.dataset.custom,'false');

  assert.equal(root.style['--guard-list-item-scale'],'1');
  assert.equal(root.style['--guard-list-unit'],'18.67px');
  assert.equal(root.style.gap,'10.67px');
  c={...c,guardListItemWidth:50,guardListGap:10};
  send('config',c);
  assert.equal(root.style['--guard-list-item-scale'],'0.5');
  assert.equal(root.style['--guard-list-unit'],'9.33px');
  assert.equal(root.style.gap,'6.67px');

  c={...c,guardListEnabled:false};
  send('config',c);
  assert.equal(root.hidden,true);
  assert.equal(root.children.length,5,'disabling only hides the list');
  c={...c,guardListEnabled:true};
  send('config',c);
  assert.equal(root.hidden,false);
  assert.equal(root.children.length,5);

  c={...c,guardListNewest:'bottom',guardListAutoScroll:true,guardListScrollSpeed:20,guardListDirection:'up'};
  send('config',c);
  const start=root.scrollTop;
  for(let i=0;i<240;i++)frame(1000+i*1000/60);
  assert.notEqual(root.scrollTop,start,'auto-scroll moves the viewport');
  assert.equal(root.children.length,5,'scrolling never deletes records');
  c={...c,guardListDirection:'down'};
  send('config',c);
  for(let i=0;i<240;i++)frame(6000+i*1000/60);

  c={...c,language:'en',guardListAutoScroll:false,guardListNewest:'bottom'};
  send('config',c);
  assert.ok(root.children.some(card=>card._refs.term.textContent==='2 months · Captain'));

  send('clear');
  assert.equal(root.children.length,0);
  for(let i=0;i<200;i++)send('guard-list-add',item('x'+i,{stamp:stamp+i}));
  assert.equal(root.children.length,200,'the renderer keeps every record');
  send('guard-list',[]);
  assert.equal(root.children.length,0);
  send('init',{guardList:items});
  assert.equal(root.children.length,3,'thread reconnect restores the snapshot');
});

test('three languages expose the list controls and the item terms',()=>{
  const keys=['guardEffectTitle','guardListTitle','guardListEnabled','guardListHint','guardListOpacity','guardListX','guardListY','guardListWidth','guardListHeight','guardListItemWidth','guardListGap','guardListAutoScroll','guardListDirection','guardListDirectionUp','guardListDirectionDown','guardListScrollSpeed','guardListNewest','guardListTop','guardListBottom','guardListOptionsHint','guardListBackgroundHint','guardListBackgroundChoose','guardListBackgroundReset','guardListLayout','guardListResize','guardListReset','guardListClear','guardListCleared'];
  for(const key of keys)for(const language of ['zh-CN','ja','en'])assert.equal(typeof resources[language][key],'string',`${language}:${key}`);
  assert.match(t('zh-CN','guardListBackgroundHint'),/3:1/);
  assert.match(t('en','guardListBackgroundHint'),/1200 × 400/);
  assert.match(t('ja','guardListBackgroundHint'),/3:1/);
  assert.equal(t('zh-CN','guardListBottom'),'从底部加入（最新在下）');
  assert.equal(t('en','guardListTop'),'Add at top (newest first)');
  assert.equal(t('ja','guardListAutoScroll'),'自動スクロール');
});
