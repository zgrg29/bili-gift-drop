// Session-scoped list of Great Voyage purchases/renewals shown on the overlay.
// Records are identified by normalizeGuard's cross-format key and are never
// removed by time, scrolling, collapsing or a visible-region limit.
export const guardListCardRatio=3;
export const guardListColors={3:'#42baff',2:'#bd7aff',1:'#ffcc52'};

const clamp=(value,min,max,fallback)=>Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback;

export function guardListBox(c={}){
  const x=clamp(c.guardListX,0,80,1);
  const y=clamp(c.guardListY,0,90,10);
  const width=clamp(c.guardListWidth,20,Math.min(80,100-x),24);
  const height=clamp(c.guardListHeight,10,100-y,80);
  return {x,y,width,height};
}

export class GuardList {
  items=[];
  byKey=new Map();
  order=0;

  add(item,now=Date.now()){
    if(!item||!item.key||![1,2,3].includes(item.level))return {status:'invalid'};
    const count=Number(item.count);
    if(!Number.isSafeInteger(count)||count<1)return {status:'invalid'};
    const existing=this.byKey.get(item.key);
    if(existing){
      // A rich toast may arrive after GUARD_BUY. Fill missing facts only; a later
      // independent purchase always has a different timestamp and therefore key.
      const changes={};
      if(item.unit&&existing.unit!==item.unit){existing.unit=item.unit;changes.unit=item.unit;}
      if(item.avatar&&existing.avatar!==item.avatar){existing.avatar=item.avatar;changes.avatar=item.avatar;}
      // Never replace a complete nickname with a masked/duplicate one; only fill
      // the empty/masked first-seen value (the profile lookup handles the rest).
      if(item.user&&existing.user!==item.user&&(!String(existing.user).trim()||/\*{3,}\s*$/.test(String(existing.user)))){existing.user=item.user;changes.user=item.user;}
      return Object.keys(changes).length?{status:'updated',changes,item:existing}:{status:'duplicate',item:existing};
    }
    const entry={
      key:String(item.key),
      id:String(item.id??item.key),
      uid:String(item.uid??''),
      user:String(item.user??''),
      avatar:item.avatar??null,
      level:item.level,
      count,
      unit:typeof item.unit==='string'&&item.unit?item.unit:null,
      stamp:Number(item.stamp)||0,
      demo:!!item.demo,
      addedAt:now,
      order:this.order++
    };
    this.items.push(entry);
    this.byKey.set(entry.key,entry);
    return {status:'added',item:entry};
  }

  update(key,patch={}){
    const existing=this.byKey.get(String(key??''));
    if(!existing)return null;
    const changes={};
    if(typeof patch.user==='string'&&patch.user&&existing.user!==patch.user){existing.user=patch.user;changes.user=patch.user;}
    if(typeof patch.avatar==='string'&&patch.avatar&&existing.avatar!==patch.avatar){existing.avatar=patch.avatar;changes.avatar=patch.avatar;}
    if(typeof patch.unit==='string'&&patch.unit&&existing.unit!==patch.unit){existing.unit=patch.unit;changes.unit=patch.unit;}
    return Object.keys(changes).length?changes:null;
  }

  clear(){
    this.items=[];
    this.byKey.clear();
    this.order=0;
  }

  list(){return this.items.map(item=>({...item}));}
}
