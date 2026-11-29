// Chat em memória, autoritativo no servidor. Três canais com ring buffers (não persistem entre reinícios).
export const MAX_PER_CHANNEL=80,MAX_TEXT=160,channels=Object.freeze(['world','market','loot']);
const sources=new Set(['hunt','craft','dungeon','boss']);
const buffers=new Map(channels.map(c=>[c,[]]));
let nextId=1;
// Remove caracteres de controle e de direção de texto (bidi), colapsa espaços e limita por pontos de código.
export function sanitize(text,max=MAX_TEXT){
 if(typeof text!=='string')return '';
 return Array.from(text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g,' ').replace(/ {2,}/g,' ').trim()).slice(0,max).join('').trim();
}
const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
// Apenas campos públicos e conhecidos; nunca copia o item inteiro.
function preview(p){
 if(!p||typeof p!=='object')return null;
 const name=sanitize(p.name,80),slot=sanitize(p.slot,24);
 if(!name||!slot||!int(p.rarity,0,4)||!int(p.level,1,100))return null;
 const out={name,rarity:p.rarity,slot,level:p.level};
 if(p.price!==undefined&&p.price!==null){if(!int(p.price,0,Number.MAX_SAFE_INTEGER))return null;out.price=p.price;}
 if(p.source!==undefined&&p.source!==null){if(!sources.has(p.source))return null;out.source=p.source;}
 return out;
}
function push(channel,name,fields){
 const who=sanitize(name,24);
 if(!buffers.has(channel)||!who)return null;
 const buf=buffers.get(channel),msg={id:nextId++,channel,at:Date.now(),name:who,...fields};
 buf.push(msg);if(buf.length>MAX_PER_CHANNEL)buf.shift();
 return {...msg};
}
export function pushWorld(name,text){const t=sanitize(text);return t?push('world',name,{text:t}):null;}
export function pushMarket(name,itemPreview){const p=preview(itemPreview);return p?push('market',name,{itemPreview:p}):null;}
export function pushLoot(name,itemPreview){const p=preview(itemPreview);return p?push('loot',name,{itemPreview:p}):null;}
// Mensagens com id > sinceId, em ordem crescente, de todos os canais. `last` é o maior id emitido até agora.
export function list(sinceId=0){
 // since inválido ou maior que o último id (servidor reiniciou): reenvia o buffer atual.
 const since=Number.isInteger(sinceId)&&sinceId>0&&sinceId<nextId?sinceId:0,messages=[];
 for(const buf of buffers.values())for(const m of buf)if(m.id>since)messages.push({...m,...(m.itemPreview?{itemPreview:{...m.itemPreview}}:{})});
 messages.sort((a,b)=>a.id-b.id);
 return {messages,last:nextId-1};
}
export function reset(){for(const b of buffers.values())b.length=0;nextId=1;}
