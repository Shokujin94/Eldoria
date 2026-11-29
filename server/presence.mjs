// Presença cosméticas da cidade (Vespera). In-memory; não persiste entre reinícios.
const vocations=new Set(['war','ranger','mage','cleric','necro']);
export const STALE_MS=8000;
export const MAX_PLAYERS=80;
const peers=new Map();

const finite=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

function publicView(entry){
 const out={
  id:entry.id,
  name:entry.name,
  cls:entry.cls,
  level:entry.level,
  x:entry.x,
  y:entry.y,
  facingLeft:entry.facingLeft,
  at:entry.at
 };
 if(entry.titleName){
  out.title={name:entry.titleName,rarity:entry.titleRarity};
 }
 return out;
}

function purge(now=Date.now()){
 for(const [id,p] of peers)if(now-p.at>STALE_MS)peers.delete(id);
}

export function upsert(accountId,meta,pos){
 if(typeof accountId!=='string'||!accountId)return null;
 const name=typeof meta?.name==='string'?meta.name.trim().slice(0,24):'';
 if(!name||!vocations.has(meta?.cls))return null;
 const x=Number(pos?.x),y=Number(pos?.y);
 if(!finite(x,0,1)||!finite(y,0,1))return null;
 const level=Number.isInteger(meta.level)?clamp(meta.level,1,100):1;
 const entry={
  id:accountId,
  name,
  cls:meta.cls,
  level,
  x:Math.round(x*1000)/1000,
  y:Math.round(y*1000)/1000,
  facingLeft:pos?.facingLeft===true,
  titleName:null,
  titleRarity:0,
  at:Date.now()
 };
 if(meta.title&&typeof meta.title==='object'){
  const titleName=typeof meta.title.name==='string'?meta.title.name.trim().slice(0,48):'';
  const rarity=Number(meta.title.rarity);
  if(titleName&&Number.isInteger(rarity)&&rarity>=0&&rarity<=4){
   entry.titleName=titleName;
   entry.titleRarity=rarity;
  }
 }
 peers.set(accountId,entry);
 if(peers.size>MAX_PLAYERS){
  const oldest=[...peers.values()].sort((a,b)=>a.at-b.at);
  for(const stale of oldest){
   if(peers.size<=MAX_PLAYERS)break;
   if(stale.id!==accountId)peers.delete(stale.id);
  }
 }
 return publicView(entry);
}

export function leave(accountId){
 if(typeof accountId!=='string'||!accountId)return false;
 return peers.delete(accountId);
}

export function list(exceptId=null,now=Date.now()){
 purge(now);
 const out=[];
 for(const p of peers.values()){
  if(exceptId&&p.id===exceptId)continue;
  if(now-p.at>STALE_MS)continue;
  out.push(publicView(p));
 }
 out.sort((a,b)=>a.name.localeCompare(b.name,'pt')||a.id.localeCompare(b.id));
 return out;
}

export function reset(){peers.clear();}
