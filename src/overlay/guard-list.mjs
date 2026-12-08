import {scrollRange} from '/src/shared/sc-scroll.mjs';
import {guardListBox,guardListCardRatio} from '/src/shared/guard-list.mjs';
import {guardSpriteStyle,guardTerm} from '/src/shared/guard.mjs';
import {t} from '/src/shared/i18n/index.mjs';
export function guardList(events,getConfig){
  const root=document.createElement('div');root.className='guard-list';document.body.append(root);
  let items=[],nodes=new Map(),signature='',motion={offset:0,direction:1,hold:2},previous,lastApplied=0,previousDirection=null,previousNewest=null,previousAuto=null;
  const demoAvatar='/src/overlay/assets/demo-avatar.svg';
  const nameOf=(item,l)=>item.demo?t(l,'guardDemoUser'):(item.user||t(l,'historyUnknownUser'));
  function paint(node,item,c,l){
    const refs=node._refs,name=nameOf(item,l);
    node.dataset.level=String(item.level);
    refs.name.textContent=name;
    refs.term.textContent=guardTerm(item,l);
    refs.fallback.textContent=Array.from(name)[0]??'✦';
    const url=item.avatar?.startsWith('/cache/')?item.avatar:item.demo?demoAvatar:null;
    refs.avatar.hidden=!url;refs.fallback.hidden=!!url;
    if(url){if(refs.avatar.getAttribute('src')!==url)refs.avatar.src=url;}else refs.avatar.removeAttribute('src');
    refs.avatar.onerror=()=>{refs.avatar.hidden=true;refs.fallback.hidden=false;};
    const custom=c['guardListAsset'+item.level]??null;
    node.dataset.custom=custom?'true':'false';
    node.style.backgroundImage=custom?`url("${custom}")`:'';
    Object.assign(refs.ship.style,guardSpriteStyle(item.level));
  }
  function card(item,c,l){
    const node=document.createElement('div');node.className='guard-item';
    const bg=document.createElement('div');bg.className='guard-item-bg';
    const ship=document.createElement('div');ship.className='guard-item-ship';
    const body=document.createElement('div');body.className='guard-item-body';
    const avatar=document.createElement('img');avatar.className='guard-item-avatar';avatar.alt=t(l,'guardAvatar');
    const fallback=document.createElement('span');fallback.className='guard-item-avatar guard-item-fallback';fallback.setAttribute('aria-hidden','true');
    const text=document.createElement('div');text.className='guard-item-text';
    const name=document.createElement('strong');name.className='guard-item-name';
    const term=document.createElement('span');term.className='guard-item-term';
    text.append(name,term);body.append(avatar,fallback,text);node.append(bg,ship,body);
    node._refs={avatar,fallback,name,term,ship,bg};
    paint(node,item,c,l);
    return node;
  }
  // Card size and font derive from the measured region so OBS scaling and the
  // control preview share one proportional rule.
  function layout(c){
    const b=guardListBox(c);
    Object.assign(root.style,{left:b.x+'%',top:b.y+'%',width:b.width+'%',height:b.height+'%'});
    root.style.opacity=(c.guardListOpacity??100)/100;
    const scale=Math.max(.3,Math.min(1,(c.guardListItemWidth??100)/100));
    root.style.setProperty('--guard-list-item-scale',String(scale));
    const itemWidth=(root.clientWidth||0)*scale,itemHeight=itemWidth/guardListCardRatio;
    root.style.setProperty('--guard-list-unit',(itemHeight>0?itemHeight*.14:14).toFixed(2)+'px');
    root.style.gap=(itemHeight>0?itemHeight*((c.guardListGap??8)/100):0).toFixed(2)+'px';
  }
  function anchor(c){
    const cards=root.children;if(!cards.length){root.scrollTop=0;return;}
    const max=Math.max(0,root.scrollHeight-root.clientHeight);let top=0;
    if(c.guardListNewest==='bottom'){
      const card=cards[cards.length-1],height=card.offsetHeight||0,viewport=root.clientHeight||0;
      // A card taller than the region shows its heading rather than its clipped bottom.
      top=viewport>0&&height>viewport?Math.max(0,Math.min(max,card.offsetTop||0)):max;
    }
    root.scrollTop=top;
  }
  function ordered(c){return c.guardListNewest==='top'?[...items].reverse():items;}
  function settle(){root.scrollTop=Math.max(0,Math.min(root.scrollTop,Math.max(0,root.scrollHeight-root.clientHeight)));motion={...motion,offset:root.scrollTop};lastApplied=root.scrollTop;}
  function rebuild(c,l){
    layout(c);nodes=new Map();
    root.replaceChildren(...ordered(c).map(item=>{const node=card(item,c,l);nodes.set(item.key,node);return node;}));
    // Same as SC: switching the newest edge (or re-enabling scrolling) starts
    // from that edge; ordinary updates keep the current offset.
    const edgeChanged=previousNewest!==c.guardListNewest||previousAuto===false;
    if(c.guardListAutoScroll){
      if(edgeChanged){root.scrollTop=c.guardListNewest==='top'?0:Math.max(0,root.scrollHeight-root.clientHeight);motion={...motion,hold:0};}
      else settle();
      motion={...motion,offset:root.scrollTop};lastApplied=root.scrollTop;
    }else{anchor(c);motion={...motion,offset:root.scrollTop};lastApplied=root.scrollTop;}
    previousNewest=c.guardListNewest;previousAuto=c.guardListAutoScroll;
  }
  function render(){
    const c=getConfig(),l=c.language;
    root.hidden=!c.guardListEnabled;
    const sig=JSON.stringify([c.guardListEnabled,l,c.guardListX,c.guardListY,c.guardListWidth,c.guardListHeight,c.guardListOpacity,c.guardListItemWidth,c.guardListGap,c.guardListAsset1,c.guardListAsset2,c.guardListAsset3,c.guardListNewest]);
    if(sig!==signature){signature=sig;if(c.guardListEnabled)rebuild(c,l);}
    if(previousDirection!==c.guardListDirection){previousDirection=c.guardListDirection;motion={...motion,direction:c.guardListDirection==='down'?-1:1,hold:0};}
    if(!c.guardListEnabled)return;
    layout(c);
    if(!c.guardListAutoScroll)anchor(c);
  }
  function addItem(item){
    const c=getConfig(),l=c.language,index=items.findIndex(x=>x.key===item.key);
    if(index>=0){items[index]={...items[index],...item};const node=nodes.get(item.key);if(node&&c.guardListEnabled)paint(node,items[index],c,l);return;}
    items.push(item);
    if(!c.guardListEnabled)return;
    layout(c);
    const node=card(item,c,l);nodes.set(item.key,node);
    if(c.guardListNewest==='top')root.prepend(node);else root.append(node);
    if(c.guardListAutoScroll)settle();else anchor(c);
    lastApplied=root.scrollTop;motion={...motion,offset:root.scrollTop};
  }
  function patchItem(data){
    const item=items.find(x=>x.key===data.key);if(!item)return;
    let changed=false;
    for(const key of ['user','avatar','unit'])if(data[key]!==undefined&&item[key]!==data[key]){item[key]=data[key];changed=true;}
    if(!changed)return;
    const node=nodes.get(data.key),c=getConfig();if(node&&c.guardListEnabled)paint(node,item,c,c.language);
  }
  function animate(now){
    const c=getConfig(),dt=previous===undefined?0:Math.min(.1,(now-previous)/1000);previous=now;
    if(c.guardListEnabled&&c.guardListAutoScroll){
      if(root.scrollTop!==lastApplied)motion={...motion,offset:root.scrollTop};
      motion=scrollRange(motion,dt,Math.max(0,root.scrollHeight-root.clientHeight),(c.guardListScrollSpeed??20)*document.documentElement.clientWidth/1920,c.guardListDirection==='down'?-1:1);
      root.scrollTop=motion.offset;lastApplied=root.scrollTop;
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>{const c=getConfig();if(!c.guardListEnabled)return;layout(c);if(c.guardListAutoScroll)settle();else anchor(c);motion={...motion,offset:root.scrollTop};}).observe(root);
  if(document.fonts?.ready)document.fonts.ready.then(()=>{const c=getConfig();if(!c.guardListEnabled)return;if(c.guardListAutoScroll)settle();else anchor(c);}).catch(()=>{});
  events.addEventListener('message',e=>{
    const {type,data}=JSON.parse(e.data);
    if(type==='init'){items=Array.isArray(data.guardList)?data.guardList:[];signature='';render();}
    else if(type==='guard-list-add')addItem(data);
    else if(type==='guard-list-update')patchItem(data);
    else if(type==='guard-list'){items=Array.isArray(data)?data:[];signature='';render();}
    else if(type==='config'||type==='clear'){if(type==='clear'){items=[];signature='';}render();}
  });
}
