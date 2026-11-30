// Chat em memória, autoritativo no servidor. Três canais com ring buffers (não persistem entre reinícios).
export const MAX_PER_CHANNEL=80,MAX_TEXT=160,channels=Object.freeze(['world','market','loot']);
const sources=new Set(['hunt','craft','dungeon','boss']);
const vocations=new Set(['war','ranger','mage','cleric','necro']);
const enchants=new Set(['physical','fire','ice','shock','arcane','holy','dark','poison','bleed']);
const corrupts=new Set(['power','ward','scar']);
const modKeys=new Set(['str','dex','int','vit','wis','damage','def','hp','mana','crit','haste','tenacity','skill','regen','r30regen','r30reduction','r30recovery','r30dodge','r30critmult','r30special','r30heal','r30move']);
const buffers=new Map(channels.map(c=>[c,[]]));
let nextId=1;
// Remove caracteres de controle e de direção de texto (bidi), colapsa espaços e limita por pontos de código.
export function sanitize(text,max=MAX_TEXT){
 if(typeof text!=='string')return '';
 return Array.from(text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g,' ').replace(/ {2,}/g,' ').trim()).slice(0,max).join('').trim();
}
const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
const finite=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
function authorMeta(author){
 if(!author||typeof author!=='object')return {};
 const out={};
 if(vocations.has(author.cls))out.cls=author.cls;
 if(int(author.level,1,100))out.level=author.level;
 if(int(author.power,0,Number.MAX_SAFE_INTEGER))out.power=author.power;
 if(typeof author.guildTag==='string'&&/^[A-Z0-9]{2,4}$/.test(author.guildTag))out.guildTag=author.guildTag;
 return out;
}
function sanitizeMods(mods){
 if(!mods||typeof mods!=='object'||Array.isArray(mods))return null;
 const out={};
 for(const [k,v] of Object.entries(mods)){
  if(!modKeys.has(k)||typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1e9)continue;
  out[k]=Math.round(v*1000)/1000;
 }
 return Object.keys(out).length?out:null;
}
// Apenas campos públicos e conhecidos; nunca copia o item inteiro.
function preview(p){
 if(!p||typeof p!=='object')return null;
 const name=sanitize(p.name,80),slot=sanitize(p.slot,24);
 if(!name||!slot||!int(p.rarity,0,4)||!int(p.level,1,100))return null;
 const out={name,rarity:p.rarity,slot,level:p.level};
 if(p.price!==undefined&&p.price!==null){if(!int(p.price,0,Number.MAX_SAFE_INTEGER))return null;out.price=p.price;}
 if(p.source!==undefined&&p.source!==null){if(!sources.has(p.source))return null;out.source=p.source;}
 if(p.power!==undefined&&p.power!==null){if(!int(p.power,0,Number.MAX_SAFE_INTEGER))return null;out.power=p.power;}
 const mods=sanitizeMods(p.mods);if(mods)out.mods=mods;
 if(p.vocation!==undefined&&p.vocation!==null){if(!vocations.has(p.vocation))return null;out.vocation=p.vocation;}
 if(p.upgrade!==undefined&&p.upgrade!==null){if(!int(p.upgrade,0,20))return null;out.upgrade=p.upgrade;}
 if(p.refine!==undefined&&p.refine!==null){if(!int(p.refine,0,3))return null;out.refine=p.refine;}
 if(p.enchant!==undefined&&p.enchant!==null){if(!enchants.has(p.enchant))return null;out.enchant=p.enchant;}
 if(p.awake===true)out.awake=true;
 if(p.corrupt!==undefined&&p.corrupt!==null){if(!corrupts.has(p.corrupt))return null;out.corrupt=p.corrupt;}
 if(p.sockets!==undefined&&p.sockets!==null){if(!int(p.sockets,0,12))return null;out.sockets=p.sockets;}
 if(p.materialQuality!==undefined&&p.materialQuality!==null){if(!finite(p.materialQuality,0,4))return null;out.materialQuality=Math.round(p.materialQuality*100)/100;}
 if(p.relic!==undefined&&p.relic!==null){if(!int(p.relic,0,99))return null;out.relic=p.relic;}
 if(Array.isArray(p.runes)){
  const runes=p.runes.filter(id=>typeof id==='string'&&id.length>0&&id.length<=64).slice(0,12);
  if(runes.length)out.runes=runes;
 }
 return out;
}
function clonePreview(p){
 if(!p)return undefined;
 return {...p,...(p.mods?{mods:{...p.mods}}:{}),...(p.runes?{runes:[...p.runes]}:{})};
}
function push(channel,name,fields,author){
 const who=sanitize(name,24);
 if(!buffers.has(channel)||!who)return null;
 const buf=buffers.get(channel),msg={id:nextId++,channel,at:Date.now(),name:who,...authorMeta(author),...fields};
 buf.push(msg);if(buf.length>MAX_PER_CHANNEL)buf.shift();
 return {...msg,...(msg.itemPreview?{itemPreview:clonePreview(msg.itemPreview)}:{})};
}
export function pushWorld(name,text,author){const t=sanitize(text);return t?push('world',name,{text:t},author):null;}
export function pushMarket(name,itemPreview,author){const p=preview(itemPreview);return p?push('market',name,{itemPreview:p},author):null;}
export function pushLoot(name,itemPreview,author){const p=preview(itemPreview);return p?push('loot',name,{itemPreview:p},author):null;}
// Mensagens com id > sinceId, em ordem crescente, de todos os canais. `last` é o maior id emitido até agora.
export function list(sinceId=0){
 // since inválido ou maior que o último id (servidor reiniciou): reenvia o buffer atual.
 const since=Number.isInteger(sinceId)&&sinceId>0&&sinceId<nextId?sinceId:0,messages=[];
 for(const buf of buffers.values())for(const m of buf)if(m.id>since)messages.push({...m,...(m.itemPreview?{itemPreview:clonePreview(m.itemPreview)}:{})});
 messages.sort((a,b)=>a.id-b.id);
 return {messages,last:nextId-1};
}
export function reset(){for(const b of buffers.values())b.length=0;nextId=1;}
