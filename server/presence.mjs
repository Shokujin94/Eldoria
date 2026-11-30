// Presença cosméticas da cidade (Vespera). In-memory; não persiste entre reinícios.
const vocations=new Set(['war','ranger','mage','cleric','necro']);
export const STALE_MS=8000;
export const SPEECH_MS=5200;
export const EMOTE_MS=2800;
export const CITY_EMOTES=Object.freeze({wave:{glyph:'◎',text:'Acena'},bow:{glyph:'⤵',text:'Reverência'},cheer:{glyph:'✦',text:'Brado!'},think:{glyph:'…',text:'Hmm'}});
export const MAX_PLAYERS=80;
const peers=new Map();

const finite=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

function liveSpeech(entry,now=Date.now()){
 if(!entry?.speech||now-entry.speech.at>SPEECH_MS)return null;
 return {text:entry.speech.text,id:entry.speech.id,at:entry.speech.at};
}

function liveEmote(entry,now=Date.now()){
 if(!entry?.emote||now-entry.emote.at>EMOTE_MS)return null;
 return {key:entry.emote.key,at:entry.emote.at};
}

function publicView(entry,now=Date.now()){
 const out={
  id:entry.id,
  name:entry.name,
  cls:entry.cls,
  gender:entry.gender,
  level:entry.level,
  x:entry.x,
  y:entry.y,
  facingLeft:entry.facingLeft,
  at:entry.at
 };
 if(entry.titleName){
  out.title={name:entry.titleName,rarity:entry.titleRarity};
  if(entry.titleFx)out.title.fx=entry.titleFx;
  if(entry.titleColor)out.title.color=entry.titleColor;
  if(entry.titleSeason)out.title.season=true;
 }
 if(entry.pet)out.pet=entry.pet;
 if(entry.aura)out.aura=entry.aura;
 if(entry.guildTag)out.guildTag=entry.guildTag;
 if(entry.guildName)out.guildName=entry.guildName;
 const speech=liveSpeech(entry,now);
 if(speech)out.speech=speech;
 const emote=liveEmote(entry,now);
 if(emote)out.emote=emote;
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
 const now=Date.now();
 const prev=peers.get(accountId);
 const entry={
  id:accountId,
  name,
  cls:meta.cls,
  gender:meta?.gender==='f'?'f':'m',
  level,
  x:Math.round(x*1000)/1000,
  y:Math.round(y*1000)/1000,
  facingLeft:pos?.facingLeft===true,
  titleName:null,
  titleRarity:0,
  titleFx:null,
  titleColor:null,
  titleSeason:false,
  pet:null,
  aura:null,
  guildTag:null,
  guildName:null,
  at:now
 };
 if(meta.title&&typeof meta.title==='object'){
  const titleName=typeof meta.title.name==='string'?meta.title.name.trim().slice(0,48):'';
  const rarity=Number(meta.title.rarity);
  if(titleName&&Number.isInteger(rarity)&&rarity>=0&&rarity<=4){
   entry.titleName=titleName;
   entry.titleRarity=rarity;
   if(typeof meta.title.fx==='string')entry.titleFx=meta.title.fx.slice(0,16);
   if(typeof meta.title.color==='string'&&/^#[0-9a-fA-F]{6}$/.test(meta.title.color))entry.titleColor=meta.title.color;
   entry.titleSeason=!!meta.title.season;
  }
 }
 if(typeof meta.pet==='string'&&/^[a-z0-9_]{2,24}$/.test(meta.pet))entry.pet=meta.pet;
 if(typeof meta.aura==='string'&&/^[a-z0-9_]{2,24}$/.test(meta.aura))entry.aura=meta.aura;
 if(typeof meta.guildTag==='string'&&/^[A-Z0-9]{2,4}$/.test(meta.guildTag)){
  entry.guildTag=meta.guildTag;
  if(typeof meta.guildName==='string')entry.guildName=meta.guildName.trim().slice(0,24)||null;
 }
 const keep=liveSpeech(prev,now);
 if(keep)entry.speech={text:keep.text,id:keep.id,at:keep.at};
 const keepEmote=liveEmote(prev,now);
 if(keepEmote)entry.emote={key:keepEmote.key,at:keepEmote.at};
 peers.set(accountId,entry);
 if(peers.size>MAX_PLAYERS){
  const oldest=[...peers.values()].sort((a,b)=>a.at-b.at);
  for(const stale of oldest){
   if(peers.size<=MAX_PLAYERS)break;
   if(stale.id!==accountId)peers.delete(stale.id);
  }
 }
 return publicView(entry,now);
}

// Anexa fala recente ao peer da cidade (cosmético; texto já sanitizado pelo chat).
export function emote(accountId,key){
 if(typeof accountId!=='string'||!accountId)return false;
 const entry=peers.get(accountId);
 if(!entry)return false;
 if(typeof key!=='string'||!Object.hasOwn(CITY_EMOTES,key))return false;
 entry.emote={key,at:Date.now()};
 return true;
}

export function say(accountId,text,msgId){
 if(typeof accountId!=='string'||!accountId)return false;
 const entry=peers.get(accountId);
 if(!entry)return false;
 if(typeof text!=='string'||!text)return false;
 const id=Number.isInteger(msgId)?msgId:Date.now();
 entry.speech={text:Array.from(text).slice(0,160).join(''),id,at:Date.now()};
 return true;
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
  out.push(publicView(p,now));
 }
 out.sort((a,b)=>a.name.localeCompare(b.name,'pt')||a.id.localeCompare(b.id));
 return out;
}

export function reset(){peers.clear();}
