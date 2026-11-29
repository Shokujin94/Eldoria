// Reescreve os `name` das 360 entradas de js/52-scene-art.js (window.eldoria52Art.gear)
// seguindo o mesmo esquema de server/game.mjs (equipmentName): <peça> <região>.
// Uso: node tools/rename-gear-art.mjs   (idempotente; só altera nomes, nunca chaves ou arquivos de arte)
import fs from 'node:fs';
const FILE='js/52-scene-art.js';
const weapon={war:'Espada',ranger:'Arco',mage:'Cajado',cleric:'Maça',necro:'Foice'};
const gear={head:'Elmo',armor:'Couraça',offhand:'Escudo',hands:'Manoplas',legs:'Grevas',feet:'Botas',ring:'Anel',accessory:'Amuleto'};
const regionOf=['da Clareira','de Valdren','de Cinza','do Lamento','de Nhal','do Ossário','da Vigília','da Fenda','do Eclipse','do Abismo'];
let t=fs.readFileSync(FILE,'utf8');
const re=/(window\.eldoria52Art\.gear=)(\{.*\})(;)/;
const m=t.match(re);
if(!m)throw new Error('gear map não encontrado');
const g=JSON.parse(m[2]);let changed=0;
for(const [key,entry] of Object.entries(g)){
 const [cls,tier,slot]=key.split(':');
 const base=slot==='weapon'?(weapon[cls]||'Lâmina'):gear[slot];
 const name=base+' '+(regionOf[+tier]||regionOf[0]);
 if(entry.name!==name){entry.name=name;changed++;}
}
t=t.replace(re,()=>m[1]+JSON.stringify(g)+m[3]);
fs.writeFileSync(FILE,t);
console.log('entradas:',Object.keys(g).length,'renomeadas:',changed);
