import {randomUUID,randomInt} from 'node:crypto';
import balance from '../js/49-modelo.js';
import craft from '../js/50-oficios-modelo.js';
import * as content from './content.mjs';
import * as combat from './combat.mjs';
import * as equipment from './equipment.mjs';
import * as chat from './chat.mjs';
import {subclassBonuses,subclassCards,subclassBonusLines,mergeSubclassMods,subclassPenalties} from './subclasses.mjs';
import {ensureMultiCharacterSchema,MAX_CHARACTERS} from './multi-char-migrate.mjs';
import * as social from './social.mjs';
import * as presence from './presence.mjs';
import * as meta from './meta-season.mjs';
export {subclassCards,subclassBonusLines,subclassBonuses,subclassPenalties,mergeSubclassMods,MAX_CHARACTERS};
export {TOWER_BRACKETS,towerBracketId} from './social.mjs';
export {petCatalog,auraCatalog,seasonTitleDefs,DAILY_SLOT_COUNT,CONTRACT_SLOT_COUNT,seasonTitleActive} from './meta-season.mjs';
export const titleCatLabels=Object.freeze({level:'Nível',profession:'Profissão',gather:'Coleta',dungeon:'Dungeon',boss:'Boss',craft:'Craft',power:'Combate'});
const titleCatByMetric=Object.freeze({
 level:'level',skill:'level',deaths:'level',
 miningLevel:'profession',woodLevel:'profession',herbLevel:'profession',profMin:'profession',
 gather:'gather',miningGather:'gather',woodGather:'gather',herbGather:'gather',
 dungeons:'dungeon',towerRecord:'dungeon',
 bosses:'boss',zonesBossed:'boss',
 craftSuccess:'craft',craftLevel:'craft',
 kills:'power',bestiaryKinds:'power'
});
export const titles=Object.freeze([
 /* Combate */
 ["survive","O Sobrevivente","Derrote 100 inimigos","kills",100,0,"vit",1,{gold:100}],
 ["hunter","Caçador da Penumbra","Derrote 1000 inimigos","kills",1000,1,"dex",1,{gold:500}],
 ["reaper","Ceifador de Eras","Derrote 5000 inimigos","kills",5000,3,"str",2,{gold:2500,potions:{hp2:5}}],
 ["warmonger","Senhor da Matança","Derrote 15000 inimigos","kills",15000,4,"str",3,{gold:6000,potions:{might:2}}],
 ["lorekeeper","Guardião do Bestiário","Registre 25 criaturas diferentes no bestiário","bestiaryKinds",25,2,"wis",1,{gold:600,potions:{mp2:5}}],
 ["bestiarist","Arquivista Vivo","Registre 50 criaturas no bestiário","bestiaryKinds",50,3,"wis",2,{gold:2200,potions:{mp3:2}}],
 ["phoenix","Fênix de Vespera","Seja derrotado 25 vezes e retorne à cidade","deaths",25,0,"vit",1,{gold:80,potions:{hp1:10,mp1:10}}],
 /* Nível */
 ["novice","Iniciante da Vigília","Alcance o nível 10","level",10,0,"vit",1,{gold:150}],
 ["scout","Explorador de Nethar","Alcance o nível 20","level",20,0,"dex",1,{gold:250}],
 ["veteran","Veterano da Vigília","Alcance o nível 30","level",30,1,"vit",1,{gold:400,potions:{hp2:3}}],
 ["seasoned","Veterano Temperado","Alcance o nível 40","level",40,1,"str",1,{gold:800}],
 ["adept","Adepto de Nethar","Alcance o nível 50","level",50,2,"str",2,{gold:1500,potions:{hp2:5}}],
 ["paragon","Paragão de Nethar","Alcance o nível 60","level",60,3,"wis",2,{gold:3000,potions:{hp3:3,mp3:3}}],
 ["ascendant","Ascendente","Alcance o nível 75","level",75,3,"int",2,{gold:4000,potions:{hp3:2,mp3:2}}],
 ["nearpeak","Quase no Cume","Alcance o nível 90","level",90,4,"vit",2,{gold:7000,potions:{might:2}}],
 ["capstone","Última Vigília","Alcance o nível 100","level",100,4,"wis",3,{gold:10000,potions:{might:3}}],
 ["scholar","Discípulo das Artes","Alcance maestria de habilidade 25","skill",25,1,"int",1,{gold:300,potions:{mp2:5}}],
 ["skilled","Mão Firme","Alcance maestria de habilidade 50","skill",50,2,"dex",2,{gold:900}],
 ["virtuoso","Virtuose de Combate","Alcance maestria de habilidade 80","skill",80,3,"dex",2,{gold:2200}],
 ["legendskill","Lenda das Artes","Alcance maestria de habilidade 100","skill",100,4,"int",3,{gold:5000}],
 /* Profissão */
 ["pickaxe","Picareta de Bronze","Alcance Mineração nível 5","miningLevel",5,0,"str",1,{gold:80,materials:{"mining:0:0":10}}],
 ["axehand","Machado Verde","Alcance Lenhador nível 5","woodLevel",5,0,"dex",1,{gold:80,materials:{"wood:0:0":10}}],
 ["herbal","Sacola de Ervas","Alcance Herbalismo nível 5","herbLevel",5,0,"wis",1,{gold:80,materials:{"herb:0:0":10}}],
 ["vein","Veio de Prata","Alcance Mineração nível 15","miningLevel",15,1,"str",1,{gold:250,materials:{"mining:0:0":20}}],
 ["grove","Mão de Cerne","Alcance Lenhador nível 15","woodLevel",15,1,"dex",1,{gold:250,materials:{"wood:0:0":20}}],
 ["dew","Colhedor de Orvalho","Alcance Herbalismo nível 15","herbLevel",15,1,"wis",1,{gold:250,potions:{hp1:5},materials:{"herb:0:0":20}}],
 ["deepvein","Veio Profundo","Alcance Mineração nível 30","miningLevel",30,2,"str",2,{gold:800,materials:{"mining:1:0":8}}],
 ["oldgrowth","Bosque Antigo","Alcance Lenhador nível 30","woodLevel",30,2,"dex",2,{gold:800,materials:{"wood:1:0":8}}],
 ["apothecary","Boticário de Campo","Alcance Herbalismo nível 30","herbLevel",30,2,"wis",2,{gold:800,materials:{"herb:1:0":8}}],
 ["orelord","Senhor das Veias","Alcance Mineração nível 45","miningLevel",45,3,"str",2,{gold:2000,materials:{"mining:2:0":6}}],
 ["timberlord","Senhor do Cerne","Alcance Lenhador nível 45","woodLevel",45,3,"dex",2,{gold:2000,materials:{"wood:2:0":6}}],
 ["herblord","Senhor das Ervas","Alcance Herbalismo nível 45","herbLevel",45,3,"wis",2,{gold:2000,materials:{"herb:2:0":6}}],
 ["minepeak","Pico Mineral","Alcance Mineração nível 60","miningLevel",60,4,"str",3,{gold:4000}],
 ["woodpeak","Copa Eterna","Alcance Lenhador nível 60","woodLevel",60,4,"dex",3,{gold:4000}],
 ["herbpeak","Flor do Eclipse","Alcance Herbalismo nível 60","herbLevel",60,4,"wis",3,{gold:4000}],
 ["trifecta","Tríade dos Ofícios","Alcance nível 20 nas três profissões","profMin",20,2,"vit",2,{gold:1500}],
 ["guildmaster","Mestre de Guilda","Alcance nível 40 nas três profissões","profMin",40,4,"vit",3,{gold:5000}],
 /* Coleta */
 ["gleaner","Catador de Vespera","Colete 100 recursos","gather",100,0,"vit",1,{gold:100}],
 ["forager","Forrageador","Colete 500 recursos","gather",500,1,"dex",1,{gold:350}],
 ["artisan","Mestre dos Ofícios","Colete 1500 recursos","gather",1500,2,"vit",2,{gold:1000}],
 ["harvester","Ceifeiro Incansável","Colete 5000 recursos","gather",5000,3,"vit",2,{gold:2500}],
 ["caravan","Caravana Cheia","Colete 10000 recursos","gather",10000,3,"str",2,{gold:4500}],
 ["empire","Império da Colheita","Colete 25000 recursos","gather",25000,4,"vit",3,{gold:9000}],
 ["orehaul","Carregador de Minério","Colete 2000 minérios","miningGather",2000,2,"str",2,{gold:1200,materials:{"mining:1:0":5}}],
 ["timberhaul","Carregador de Madeira","Colete 2000 madeiras","woodGather",2000,2,"dex",2,{gold:1200,materials:{"wood:1:0":5}}],
 ["herbhaul","Carregador de Ervas","Colete 2000 ervas","herbGather",2000,2,"wis",2,{gold:1200,materials:{"herb:1:0":5}}],
 /* Dungeon */
 ["delver","Primeira Câmara","Conclua 5 dungeons","dungeons",5,0,"str",1,{gold:200}],
 ["cryptwalk","Andarilho das Criptas","Conclua 15 dungeons","dungeons",15,1,"dex",1,{gold:450}],
 ["crypt","Algoz dos Profanados","Conclua 30 dungeons","dungeons",30,2,"str",2,{gold:800}],
 ["delve50","Quebrador de Selos","Conclua 50 dungeons","dungeons",50,2,"vit",2,{gold:1400}],
 ["raider","Assaltante de Criptas","Conclua 75 dungeons","dungeons",75,2,"dex",2,{gold:2000}],
 ["delve150","Senhor das Câmaras","Conclua 150 dungeons","dungeons",150,3,"str",2,{gold:3500}],
 ["faith","Aquele que Desafiou os Deuses","Conclua 300 dungeons","dungeons",300,4,"wis",3,{gold:5000}],
 ["tower5","Primeiro Andar","Conclua o andar 5 da Torre","towerRecord",5,1,"dex",1,{gold:400}],
 ["tower","Escalador da Torre","Conclua o andar 10 da Torre","towerRecord",10,3,"dex",2,{gold:1500,potions:{might:2}}],
 ["tower15","Torre do Eclipse","Conclua o andar 15 da Torre","towerRecord",15,3,"int",2,{gold:2800}],
 ["spire","Torre Ascendente","Conclua o andar 25 da Torre","towerRecord",25,4,"dex",3,{gold:5000,potions:{might:3}}],
 /* Boss */
 ["firstblood","Primeiro Sangue","Derrote 1 chefe regional","bosses",1,0,"int",1,{gold:120}],
 ["slayer","Caçador de Chefes","Derrote 10 chefes regionais","bosses",10,1,"int",1,{gold:500}],
 ["boss25","Caçador Persistente","Derrote 25 chefes regionais","bosses",25,2,"str",2,{gold:1000}],
 ["overlord","Senhor das Relíquias","Derrote 40 chefes regionais","bosses",40,2,"int",2,{gold:1600}],
 ["abyss","Arauto do Abismo","Derrote 100 chefes regionais","bosses",100,3,"int",2,{gold:2000}],
 ["boss200","Ceifador de Tronos","Derrote 200 chefes regionais","bosses",200,4,"str",3,{gold:5500,potions:{might:2}}],
 ["zones3","Três Domínios","Derrote o chefe de 3 regiões diferentes","zonesBossed",3,1,"wis",1,{gold:600}],
 ["explorer","Desbravador de Regiões","Derrote o chefe regional de 5 regiões diferentes","zonesBossed",5,2,"int",2,{gold:1200}],
 ["cartographer","Cartógrafo das Trevas","Derrote o chefe de 8 regiões diferentes","zonesBossed",8,3,"wis",2,{gold:2800}],
 ["worldslayer","Caçador do Atlas","Derrote o chefe das 10 regiões","zonesBossed",10,4,"wis",3,{gold:7000,potions:{might:3}}],
 /* Craft */
 ["apprentice","Aprendiz da Forja","Conclua 5 fabricações com sucesso","craftSuccess",5,0,"str",1,{gold:120}],
 ["smith","Mão da Forja","Conclua 25 fabricações com sucesso","craftSuccess",25,1,"str",1,{gold:500,materials:{"mining:0:0":10}}],
 ["smith50","Forjador Constante","Conclua 50 fabricações com sucesso","craftSuccess",50,2,"dex",1,{gold:1000}],
 ["craftsman","Artesão de Vespera","Conclua 100 fabricações com sucesso","craftSuccess",100,2,"str",2,{gold:1800}],
 ["smith250","Bigorna Incansável","Conclua 250 fabricações com sucesso","craftSuccess",250,3,"str",2,{gold:3200}],
 ["smith500","Lenda da Forja","Conclua 500 fabricações com sucesso","craftSuccess",500,4,"vit",3,{gold:7000}],
 ["forge10","Fogo Inicial","Alcance fabricação nível 10","craftLevel",10,0,"str",1,{gold:200}],
 ["forge20","Brasa Firme","Alcance fabricação nível 20","craftLevel",20,1,"dex",1,{gold:500}],
 ["anvil","Mestre da Bigorna","Alcance fabricação nível 30","craftLevel",30,3,"vit",2,{gold:2000,materials:{"mining:1:0":5,"wood:1:0":5,"herb:1:0":5}}],
 ["forge40","Fornalha Rubra","Alcance fabricação nível 40","craftLevel",40,3,"str",2,{gold:2800}],
 ["grandforge","Grão-Forjador","Alcance fabricação nível 50","craftLevel",50,3,"vit",2,{gold:3500}],
 ["forge60","Mestre do Metal Vivo","Alcance fabricação nível 60","craftLevel",60,4,"str",3,{gold:6000}]
].map(([id,name,desc,metric,goal,rarity,attribute,bonus,reward])=>{
 const cat=titleCatByMetric[metric]||'power';
 return Object.freeze({id,name,desc,metric,goal,rarity,attribute,bonus,cat,catLabel:titleCatLabels[cat],...(reward?{reward:Object.freeze(reward)}:{})});
}));
const titleMetrics={
 gather:s=>Object.values(s.prof||{}).reduce((a,p)=>a+(p.total||0),0),
 miningGather:s=>s.prof?.mining?.total||0,woodGather:s=>s.prof?.wood?.total||0,herbGather:s=>s.prof?.herb?.total||0,
 miningLevel:s=>s.prof?.mining?.level||0,woodLevel:s=>s.prof?.wood?.level||0,herbLevel:s=>s.prof?.herb?.level||0,
 profMin:s=>Math.min(...['mining','wood','herb'].map(k=>s.prof?.[k]?.level||0)),
 craftSuccess:s=>s.craft?.success||0,craftLevel:s=>s.craft?.level||0,
 zonesBossed:s=>(s.zoneBosses||[]).filter(n=>n>0).length,
 bestiaryKinds:s=>Object.keys(s.bestiary||{}).length
};
export const titleProgress=(s,t)=>Object.hasOwn(titleMetrics,t.metric)?titleMetrics[t.metric](s):s[t.metric]||0;
const attrLabels={str:'Força',dex:'Destreza',int:'Intelecto',vit:'Vitalidade',wis:'Sabedoria'};
export function titleRewardText(t){if(!t.reward)return '';const parts=[];if(t.reward.gold)parts.push(t.reward.gold+' ouro');for(const [k,n] of Object.entries(t.reward.potions||{}))parts.push(n+'× '+(combat.consumables[k]?.name||k));for(const [k,n] of Object.entries(t.reward.materials||{})){const [kind,z]=k.split(':');parts.push(n+'× '+(content.materialResources[kind]?.[Number(z)]||k));}return parts.join(' · ');}
export const titleBonusText=t=>'+'+t.bonus+' '+attrLabels[t.attribute];
export const titleCatalogView=s=>titles.map(t=>{const progress=titleProgress(s,t),earned=progress>=t.goal;return {...t,progress,earned,bonusText:titleBonusText(t),rewardText:titleRewardText(t),claimed:!!s.titleClaims?.[t.id],equipped:s.title===t.id};});
export const earnedTitle=s=>titles.find(t=>t.id===s.title&&titleProgress(s,t)>=t.goal)||null;
export const MAX=1_000_000_000;
export const vocations={war:'Guerreiro',ranger:'Arqueiro',mage:'Mago',cleric:'Clérigo',necro:'Necromante'};
export const regions=['Clareira Morta','Ruínas de Valdren','Montes de Cinza','Brejo do Lamento','Geleiras de Nhal','Ossário de Marfim','Fortaleza da Vigília','Fenda Rubra','Domínio do Eclipse','Abismo de Nethar'];
export const profs={mining:'Mineração',wood:'Lenhador',herb:'Herbalismo'};
export const slots={weapon:'Arma',head:'Cabeça',armor:'Peitoral',offhand:'Mão secundária',hands:'Luvas',legs:'Calças',feet:'Botas',ring:'Anel',accessory:'Amuleto'};
export const gates=[1,8,18,28,38,48,58,68,78,88];
/** Item level band for a region: zone 0 → 1–5, zone 1 → 11–15, … */
export function craftLevelBand(zone){
 const lo=1+10*zone;
 return Object.freeze({lo,hi:lo+4});
}
/** Highest eligible craft level in the region band (character + mastery caps). */
export function resolveCraftLevel(s,zone){
 const {lo,hi}=craftLevelBand(zone);
 const able=Math.min(s.level|0,s.craft?.level|0);
 if(able<lo)return null;
 return Math.min(able,hi);
}
const weaponNames={war:'Espada',ranger:'Arco',mage:'Cajado',cleric:'Maça',necro:'Foice'};
const gearNames={head:'Elmo',armor:'Couraça',offhand:'Escudo',hands:'Manoplas',legs:'Grevas',feet:'Botas',ring:'Anel',accessory:'Amuleto'};
const regionShort=['Clareira','Valdren','Cinza','Lamento','Nhal','Ossário','Vigília','Fenda','Eclipse','Abismo'];
const regionOf=['da Clareira','de Valdren','de Cinza','do Lamento','de Nhal','do Ossário','da Vigília','da Fenda','do Eclipse','do Abismo'];
// Marca de raridade (masculino); peças femininas flexionam: Espada Marcada, Arco Marcado.
const rarityMark=['','Marcado','Jurado','Profano','Anátema'];
const feminineGear=new Set(['Espada','Maça','Foice','Lâmina','Couraça','Manoplas','Grevas','Botas']);
function equipmentName(slot,tier,source,rarity,vocation){
 const base=slot==='weapon'?(weaponNames[vocation]||'Lâmina'):gearNames[slot];
 const mark=feminineGear.has(base)?rarityMark[rarity].replace(/o$/,'a'):rarityMark[rarity];
 if(mark)return base+' '+mark;
 if(source==='craft')return base+' de Forja';
 if(source==='dungeon')return base+' da Cripta';
 if(source==='boss')return base+' do Tirano';
 return base+' '+(regionOf[tier]||regionOf[0]);
}
const sourceTax={hunt:0,craft:50,dungeon:100,boss:200},rarityMult=[1,1.25,1.65,2.15,2.85];
const mains={war:'str',ranger:'dex',mage:'int',cleric:'wis',necro:'int'};
export const professionState=s=>Object.fromEntries(Object.entries(s.prof||{}).map(([kind,p])=>{const used=Object.values(p.talents||{}).reduce((a,b)=>a+b,0),points=Math.max(0,p.level-1);return [kind,{level:p.level,points,used,free:Math.max(0,points-used),talents:Object.fromEntries(Object.entries(content.professionTalents).map(([key,t])=>[key,{rank:p.talents?.[key]||0,max:t.max,unlockLevel:t.level,unlocked:p.level>=t.level}])),tool:{rank:p.tool||0,max:3,nextCost:(p.tool||0)<3?{gold:100,materials:{'mining:0:0':5}}:null},spec:p.spec??null,specChangeCost:p.spec?120+p.level*8:0,specUnlockLevel:15}];}));
const vocationModifiers={
 war:{hp:1.06*1.14,damage:1.06*1.12,def:2,reduction:.04+.035},
 ranger:{hp:.94,damage:.985,crit:.01,critMult:.04},
 mage:{hp:1.08*.90,damage:1.03,special:1.04,reduction:.025},
 cleric:{hp:1.10,damage:.97,heal:1.18,reduction:.03},
 // Necromante: dano pessoal contido; poder vem de lacaios, maldições e especial.
 necro:{hp:.98,damage:.94,special:1.06,mana:1.05,reduction:.015}
};
const bases={war:{str:8,dex:3,int:2,vit:7,wis:0},ranger:{str:3,dex:9,int:2,vit:6,wis:0},mage:{str:2,dex:3,int:10,vit:5,wis:0},cleric:{str:3,dex:2,int:0,vit:7,wis:8},necro:{str:2,dex:3,int:9,vit:5,wis:1}};
const rng=()=>randomInt(1_000_000)/1_000_000,integer=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
export class Fault extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(m,s=400)=>{throw new Fault(s,m);};
export function taxBps(i){if(!integer(i.level,1,100)||!integer(i.rarity,0,4)||!Object.hasOwn(sourceTax,i.source))fail('Item inválido.');return Math.min(1200,300+4*(i.level-1)+80*i.rarity+sourceTax[i.source]);}
export function quote(i,price){if(!integer(price,2,MAX))fail('Preço inválido.');const bps=taxBps(i),burn=Math.ceil(price*bps/10000);if(burn>=price)fail('Preço insuficiente.');return {bps,burn,net:price-burn,price};}
export function schema(db){db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,password TEXT NOT NULL,created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,account TEXT NOT NULL REFERENCES accounts(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY,listing TEXT UNIQUE NOT NULL,buyer TEXT NOT NULL,seller TEXT NOT NULL,price INTEGER NOT NULL,burn INTEGER NOT NULL,net INTEGER NOT NULL,created INTEGER NOT NULL,CHECK(price=burn+net));
`);
 ensureMultiCharacterSchema(db);
 social.ensureGuildSchema(db);
 if(!db.prepare('PRAGMA table_info(listings)').all().some(column=>column.name==='listing_fee')){
  db.exec('ALTER TABLE listings ADD COLUMN listing_fee INTEGER NOT NULL DEFAULT 0 CHECK(listing_fee BETWEEN 0 AND 100)');
 }
 // Migração de nomenclatura: regrava nomes de peças já persistidas (inventário, cofre, escrow/mercado).
 // Uniques seguem o catálogo atual por zona+slot; demais usam equipmentName. Não toca aprendizes.
 migrateItemNames(db);
}
function migrateItemNames(db){
 if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='items'").get())return 0;
 const rows=db.prepare("SELECT id,name,slot,tier,source,rarity,starter,json_extract(data,'$.vocation') vocation,json_extract(data,'$.unique') isUnique,json_extract(data,'$.relic') relic FROM items").all();
 if(!rows.length)return 0;
 const rename=db.prepare('UPDATE items SET name=? WHERE id=? AND name=?');
 let changed=0;
 db.exec('BEGIN IMMEDIATE');
 try{
  for(const i of rows){
   if(i.starter)continue;
   if(i.relic!=null)continue; // nomes de relíquia vêm do catálogo de relíquias
   let next=null;
   if(i.isUnique){
    const hit=(content.uniqueCatalog[i.tier|0]||[]).find(u=>u.slot===i.slot);
    if(hit)next=hit.name;
   }else next=equipmentName(i.slot,i.tier,i.source,i.rarity,i.vocation);
   if(next&&next!==i.name){rename.run(next,i.id,i.name);changed++;}
  }
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
 return changed;
}
/** Exposto para testes de migração de nomenclatura. */
export {equipmentName,migrateItemNames};
// Mensagens de chat só são publicadas depois do COMMIT; ROLLBACK as descarta.
let chatQueue=[];
const announce=(db,fn)=>{if(db.isTransaction)chatQueue.push(fn);else fn();};
const chatAuthor=r=>r?{cls:r.cls,level:r.level,power:r.power}:null;
const chatItemPreview=(i,extra={})=>{
 const d=i.data||{};
 return {name:i.name,rarity:i.rarity,slot:i.slot,level:i.level,source:i.source,power:i.power,mods:d.mods,vocation:d.vocation,upgrade:d.upgrade,refine:d.refine,enchant:d.enchant,awake:d.awake,corrupt:d.corrupt,sockets:d.sockets,materialQuality:d.materialQuality,relic:d.relic,runes:d.runes,perk:d.perk,itemPower:d.power,unique:!!d.unique,...extra};
};
const tx=(db,fn)=>{db.exec('BEGIN IMMEDIATE');chatQueue=[];try{const r=fn();db.exec('COMMIT');const q=chatQueue;chatQueue=[];for(const f of q)try{f();}catch{}return r;}catch(e){chatQueue=[];db.exec('ROLLBACK');throw e;}};
export const rankingColumns=Object.freeze({level:'level',power:'power',tower:"coalesce(json_extract(data,'$.towerRecord'),0)",towerWeek:"coalesce(json_extract(data,'$.towerWeek.best'),0)",professions:'(mining+wood+herb+craft)',mining:'mining',wood:'wood',herb:'herb',craft:'craft',collected:'collected',mined:'mined',logged:'logged',herbs:'herbs'});
function merchantRestriction(item,refs){
 if(!item||item.equipped||item.escrow)return 'unavailable';
 if(refs.has(item.id))return 'preset';
 return item.data.locked?'protected':null;
}
const merchantEligible=(item,refs)=>merchantRestriction(item,refs)===null;

const utcDayKey=meta.utcDayKey;
function utcWeekKey(t){
 const d=new Date(t);
 const day=d.getUTCDay()||7;
 const thu=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+4-day));
 const y=thu.getUTCFullYear();
 const jan4=new Date(Date.UTC(y,0,4));
 const w1=jan4.getUTCDay()||7;
 const week1Thu=new Date(Date.UTC(y,0,4+4-w1));
 const week=1+Math.round((thu-week1Thu)/604800000);
 return y+'-W'+String(week).padStart(2,'0');
}
function ensureTowerWeek(s,now){
 const id=utcWeekKey(now);
 const bracket=social.towerBracketId(s.level||1);
 s.towerWeek??={id,best:0,claimed:false,bracket};
 if(s.towerWeek.id!==id)s.towerWeek={id,best:0,claimed:false,bracket};
 else if(!s.towerWeek.bracket)s.towerWeek.bracket=bracket;
 return s.towerWeek;
}
function towerWeekReward(best,bracketId){
 const n=Math.max(0,best|0);
 const mult={'1-20':1,'21-50':1.15,'51+':1.35}[bracketId]||1;
 const matBonus={'1-20':0,'21-50':0,'51+':1}[bracketId]||0;
 return {gold:Math.round((80+n*45)*mult),mats:1+Math.floor(n/5)+matBonus,need:3};
}
function towerWeekView(s,now){
 const tw=ensureTowerWeek(s,now);
 const bracket=social.towerBracketMeta(tw.bracket||social.towerBracketId(s.level||1));
 const reward=towerWeekReward(tw.best|0,bracket.id);
 return {
  id:tw.id,best:tw.best|0,claimed:!!tw.claimed,need:3,
  ready:(tw.best|0)>=3&&!tw.claimed,
  rewardGold:reward.gold,
  rewardMats:reward.mats,
  record:s.towerRecord||0,
  bracket:bracket.id,bracketLabel:bracket.label,
  brackets:social.TOWER_BRACKETS.map(b=>({id:b.id,label:b.label}))
 };
}
const dailyCatalog=meta.dailyCatalog;
function ensureDailies(s,now){
 const day=utcDayKey(now);
 if(s.dailies?.day===day&&Array.isArray(s.dailies.quests)&&s.dailies.quests.length===meta.DAILY_SLOT_COUNT)return s.dailies;
 s.dailies={day,claimed:false,quests:meta.pickDailyQuests(day).map(q=>({id:q.id,label:q.label,need:q.need,prog:0,reward:q.reward}))};
 return s.dailies;
}
function dailiesView(s,now){
 const d=ensureDailies(s,now),gold=d.quests.reduce((n,q)=>n+(q.reward||0),0);
 const done=d.quests.filter(q=>(q.prog||0)>=q.need).length;
 return {
  day:d.day,claimed:!!d.claimed,totalGold:gold,seasonBonus:meta.DAILY_SEASON_BONUS,
  count:d.quests.length,done,ready:!d.claimed&&done===d.quests.length,
  packageMats:3,packageMatLabel:'fragmentos comuns',
  quests:d.quests.map(q=>{
   const cat=dailyCatalog[q.id]||{};
   return {id:q.id,label:cat.label||q.label,need:q.need,prog:q.prog||0,reward:q.reward||0,
    how:cat.how||'',tip:cat.tip||'',ico:cat.ico||'☀'};
  })
 };
}
function bumpDaily(s,now,id,n=1){
 const d=ensureDailies(s,now);
 if(d.claimed)return;
 const q=d.quests.find(x=>x.id===id);
 if(q)q.prog=Math.min(q.need,(q.prog||0)+Math.max(0,n|0));
}
function contractTemplates(day){return meta.contractTemplates(day,regions);}
function ensureContracts(s,now){
 const day=utcDayKey(now);
 if(s.contracts?.day===day&&Array.isArray(s.contracts.quests)&&s.contracts.quests.length===meta.CONTRACT_SLOT_COUNT)return s.contracts;
 s.contracts={day,claimed:false,quests:contractTemplates(day).map(q=>({id:q.id,kind:q.kind,zone:q.zone,prof:q.prof||null,need:q.need,prog:0,reward:q.reward,season:q.season}))};
 return s.contracts;
}
function contractsView(s,now){
 const d=ensureContracts(s,now),tpl=Object.fromEntries(contractTemplates(d.day).map(q=>[q.id,q]));
 const gold=d.quests.reduce((n,q)=>n+(q.reward||0),0);
 const season=d.quests.reduce((n,q)=>n+(q.season||0),0);
 const done=d.quests.filter(q=>(q.prog||0)>=q.need).length;
 return {
  day:d.day,claimed:!!d.claimed,totalGold:gold,seasonBonus:season,
  count:d.quests.length,done,ready:!d.claimed&&done===d.quests.length,
  quests:d.quests.map(q=>{
   const cat=tpl[q.id]||{};
   return {id:q.id,kind:q.kind||cat.kind,zone:q.zone??cat.zone,prof:q.prof??cat.prof??null,
    label:cat.label||q.id,need:q.need,prog:q.prog||0,reward:q.reward||0,season:q.season||0,
    how:cat.how||'',tip:cat.tip||''};
  })
 };
}
function bumpContract(s,now,kind,zone,prof=null,n=1){
 const d=ensureContracts(s,now);
 if(d.claimed)return;
 for(const q of d.quests){
  if(q.kind!==kind||(q.zone|0)!==(zone|0))continue;
  if(kind==='gather'&&q.prof&&prof&&q.prof!==prof)continue;
  q.prog=Math.min(q.need,(q.prog||0)+Math.max(0,n|0));
 }
}
const LEGACY_AXES=Object.freeze([
 {key:'power',label:'Poder',per:'+0,6% dano',unit:'dano',rate:0.6,capPct:12},
 {key:'survive',label:'Sobrevivência',per:'+0,6% PV · +0,4 p.p. resist',unit:'PV',rate:0.6,capPct:12},
 {key:'fortune',label:'Fortuna',per:'+0,5% ouro por vitória',unit:'ouro',rate:0.5,capPct:10},
 {key:'craft',label:'Ofícios',per:'+0,5% XP de especialização',unit:'XP ofício',rate:0.5,capPct:10}
]);
const LEGACY_AXIS_CAP=20;
function legacyView(s){
 const xp=s.legacyXP|0;
 const budget=Math.floor(Math.sqrt(xp/100));
 const spent=Object.values(s.legacy||{}).reduce((a,b)=>a+(b|0),0);
 const available=Math.max(0,budget-spent);
 const axes=LEGACY_AXES.map(ax=>{
  const rank=s.legacy?.[ax.key]|0;
  return {...ax,rank,max:LEGACY_AXIS_CAP,full:rank>=LEGACY_AXIS_CAP,totalPct:Math.round(rank*ax.rate*10)/10};
 });
 return {xp,budget,spent,available,axisCap:LEGACY_AXIS_CAP,unlocked:(s.level|0)>=100,axes};
}
function deathAdvice(s,a){
 const tips=[],z=a?.z??0,mode=a?.mode||'hunt';
 const pots=['hp1','hp2','hp3'].reduce((n,k)=>n+(s.potions?.[k]||0),0);
 if(pots<3)tips.push({id:'buy-potion',label:'Comprar poções de vida',act:'cons'});
 if(!(s.autoPotion?.hp>0))tips.push({id:'auto-potion',label:'Ativar poção automática',act:'cons'});
 if(z>0&&mode==='hunt')tips.push({id:'safer-zone',label:'Caçar em '+regions[z-1]+' (mais segura)',act:'start',mode:'hunt',zone:z-1});
 else if(mode==='boss'||mode==='dungeon')tips.push({id:'safer-hunt',label:'Voltar à caçada em '+regions[z],act:'start',mode:'hunt',zone:z});
 tips.push({id:'resume',label:'Retomar '+({hunt:'caça',dungeon:'dungeon',boss:'chefe'}[mode]||'atividade')+' · '+regions[z],act:'start',mode,zone:z});
 tips.push({id:'dailies',label:'Abrir diárias',act:'meta'});
 return tips.slice(0,4);
}
function deathTaxGold(level,gold){
 if((level|0)<20)return 0;
 return Math.min(300,Math.floor(Math.max(0,gold)*0.025));
}
function recordDeath(s,a,st,now,goldLost=0){
 const enemy=a?.enemy?.name||'Inimigo';
 const parts=[];
 if(a?.warning)parts.push('Especial · '+a.warning);
 if(a?.affixes?.length)parts.push('Afixos · '+a.affixes.length);
 const pots=['hp1','hp2','hp3'].reduce((n,k)=>n+(s.potions?.[k]||0),0);
 if(pots<1)parts.push('Sem poções de vida');
 if(goldLost>0)parts.push('Perdeu '+goldLost+' ◈');
 const cause=parts.join(' · ')||'Dano acumulado no encontro';
 const entry={at:now,mode:a?.mode||'hunt',zone:a?.z??0,enemy,cause,level:s.level,goldLost:goldLost|0};
 s.deathLog=[entry,...(s.deathLog||[])].slice(0,12);
 s.lastDeath={seq:(s.lastDeath?.seq||0)+1,...entry,tips:deathAdvice(s,a)};
}


const SEASON_ID=meta.SEASON_ID,SEASON_NAME=meta.SEASON_NAME;
const seasonMilestones=meta.seasonMilestones;
const seasonSources=meta.seasonSources;
const seasonRewardText=meta.seasonRewardText;
function ensureSeason(s){
 if(!s.season||s.season.id!==SEASON_ID)s.season={id:SEASON_ID,xp:0,claims:{},badges:{}};
 s.season.claims??={};s.season.badges??={};s.season.xp=Math.max(0,s.season.xp|0);
 s.pets??={};s.auras??={};
 if(s.pet&&!meta.petCatalog[s.pet])s.pet=null;
 if(s.aura&&!meta.auraCatalog[s.aura])s.aura=null;
 return s.season;
}
function bumpSeason(s,n=1){
 const se=ensureSeason(s);
 se.xp=Math.min(9999,(se.xp||0)+Math.max(0,n|0));
}
function seasonView(s){
 const se=ensureSeason(s);
 const milestones=seasonMilestones.map(m=>({
  id:m.id,need:m.need,gold:m.gold,label:m.label,how:m.how,tip:m.tip,badge:m.badge||null,
  aura:m.aura||null,pet:m.pet||null,
  auraName:m.aura&&meta.auraCatalog[m.aura]?meta.auraCatalog[m.aura].name:null,
  petName:m.pet&&meta.petCatalog[m.pet]?meta.petCatalog[m.pet].name:null,
  potions:m.potions||{},materials:m.materials||{},rewardText:seasonRewardText(m),
  claimed:!!se.claims[m.id],ready:se.xp>=m.need&&!se.claims[m.id],
  tier:m.badge||m.pet||m.aura?'premium':'standard'
 }));
 const next=milestones.find(m=>!m.claimed)||null;
 const remain=next?Math.max(0,next.need-(se.xp||0)):0;
 const maxNeed=milestones[milestones.length-1]?.need||1;
 const pct=Math.min(100,Math.floor((se.xp||0)*100/maxNeed));
 return {
  id:se.id,name:SEASON_NAME,xp:se.xp,sources:seasonSources,badges:se.badges||{},
  pct,maxNeed,track:milestones.map(m=>({id:m.id,need:m.need,claimed:m.claimed,ready:m.ready,label:m.label})),
  blurb:'XP de temporada · sem FOMO diário. Marcos dão ouro, auras, títulos com efeito e pets com buff; o progresso só reinicia em nova temporada.',
  next:next?{id:next.id,label:next.label,need:next.need,remain,ready:next.ready,claimed:next.claimed,rewardText:next.rewardText,badge:next.badge,aura:next.aura,pet:next.pet}:null,
  milestones
 };
}

export function game(db,{clock=Date.now,random=rng}={}){
 const row=id=>db.prepare('SELECT * FROM characters WHERE id=?').get(id);
 const owned=(accountId,characterId)=>{const r=row(characterId);return r&&r.account===accountId?r:null;};
 const get=id=>{const r=row(id);if(!r)fail('Crie seu personagem.',409);return {r,s:combat.normalize(JSON.parse(r.data))};};
 const items=id=>db.prepare("SELECT * FROM items WHERE owner=? AND spent=0 AND coalesce(json_extract(data,'$.vault'),0)=0 ORDER BY equipped DESC,level DESC,id").all(id).map(i=>({...i,data:JSON.parse(i.data)}));
 const equippedItems=id=>db.prepare('SELECT * FROM items WHERE owner=? AND equipped=1 AND spent=0').all(id).map(i=>({...i,data:JSON.parse(i.data)}));
 const lootItem=db.prepare('SELECT * FROM items WHERE id=? AND owner=? AND spent=0');
 const count=id=>db.prepare("SELECT count(*) n FROM items WHERE owner=? AND spent=0 AND coalesce(json_extract(data,'$.vault'),0)=0").get(id).n;
 const vault=id=>db.prepare("SELECT * FROM items WHERE owner=? AND spent=0 AND json_extract(data,'$.vault')=1 ORDER BY level DESC,id").all(id).map(i=>({...i,data:JSON.parse(i.data)}));
 const stockGear=id=>[...items(id),...vault(id)];
 const credit=(id,n)=>db.prepare('UPDATE characters SET gold=min(?,gold+?) WHERE id=?').run(MAX,n,id);
 const debit=(id,n)=>{if(db.prepare('UPDATE characters SET gold=gold-? WHERE id=? AND gold>=?').run(n,id,n).changes!==1)fail('Ouro insuficiente.',409);};
 function issue(id,slot,z,index,rarity,source,starter=false,equipped=false,chosenLevel=null,materialQuality=null){
  const r=row(id),quality=Math.floor(random()*4),uid=randomUUID();
  const uChance=starter?0:content.uniqueDropChance(source,rarity);
  const unique=uChance&&random()<uChance?content.pickUnique(z,slot,random):null;
  const name=starter?'Arma de aprendiz':unique?.name||equipmentName(slot,z,source,rarity,r.cls);
  const meta=starter?{level:1,baseMods:{damage:3},affixes:[],power:null,perk:null}:content.generate({tier:z,rarity,quality,vocation:r.cls,slot},source,index,random,chosenLevel);
  if(unique){const extras=content.rollUniqueExtras(unique,random,r.cls);if(extras.power)meta.power=extras.power;if(extras.perk)meta.perk=extras.perk;}
  const mods=Object.fromEntries(Object.entries(meta.baseMods).map(([k,v])=>[k,balance.itemMod(k,v,starter)]));const sockets=starter?0:equipment.newSockets(rarity,random);
  const power=content.itemPower45({name,slot,baseMods:meta.baseMods});
  db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data,starter,equipped) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(uid,id,name,slot,z,meta.level,rarity,source,power,JSON.stringify({mods,quality,...(materialQuality===null?{}:{materialQuality,materialGrade:Math.floor(materialQuality)}),vocation:r.cls,baseMods:meta.baseMods,affixes:meta.affixes,power:meta.power,perk:meta.perk||null,unique:!!unique,ranges:meta.ranges,sockets,upgrade:0,refine:0,runes:[]}),+starter,+equipped);return uid;
 }
 function issueRelic(id,z,source){const r=row(id),d=equipment.relicData(z,r.cls),rel=equipment.relics[z],uid=randomUUID(),level=7+10*z,power=content.itemPower45({name:rel.name,slot:rel.slot,baseMods:d.baseMods}),data=equipment.rebuild({name:rel.name,slot:rel.slot,tier:z,rarity:4,data:d});db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run(uid,id,rel.name,rel.slot,z,level,4,source,power,JSON.stringify(data));return uid;}
 function cp(id,level){return 10*level+equippedItems(id).reduce((n,i)=>n+Math.round(equipment.effectivePower(i)*rarityMult[i.rarity]),0);}
 function persist(id,s){const p=s.prof;db.prepare('UPDATE characters SET data=?,level=?,xp=?,power=?,mining=?,wood=?,herb=?,craft=?,collected=?,mined=?,logged=?,herbs=?,updated=? WHERE id=?').run(JSON.stringify(s),s.level,s.xp,cp(id,s.level),p.mining.level,p.wood.level,p.herb.level,s.craft.level,p.mining.total+p.wood.total+p.herb.total,p.mining.total,p.wood.total,p.herb.total,clock(),id);}
 function roster(accountId){
  const rows=db.prepare('SELECT id,slot,name,cls,level,power,data FROM characters WHERE account=? ORDER BY slot').all(accountId);
  return Array.from({length:MAX_CHARACTERS},(_,slot)=>{
   const r=rows.find(x=>x.slot===slot);
   if(!r)return {slot,empty:true};
   let gender='m';
   try{gender=JSON.parse(r.data).gender==='f'?'f':'m';}catch{}
   return {slot,empty:false,id:r.id,name:r.name,cls:r.cls,level:r.level,power:r.power,gender};
  });
 }
 function create(accountId,name,cls,gender){return tx(db,()=>{
  const existing=db.prepare('SELECT id,slot FROM characters WHERE account=?').all(accountId);
  if(existing.length>=MAX_CHARACTERS)fail('Limite de '+MAX_CHARACTERS+' personagens por conta.',409);
  name=typeof name==='string'?name.trim().normalize('NFC'):'';
  if(!/^[\p{L}\p{N} _-]{3,24}$/u.test(name)||!Object.hasOwn(vocations,cls))fail('Nome ou vocação inválidos.');
  gender=gender==null||gender===''?'m':gender;if(gender!=='m'&&gender!=='f')fail('Aparência inválida.');
  const key=name.toLocaleLowerCase('pt-BR');
  if(db.prepare('SELECT id FROM characters WHERE namekey=?').get(key))fail('Nome indisponível.',409);
  const used=new Set(existing.map(r=>r.slot));
  let slot=0;while(used.has(slot)&&slot<MAX_CHARACTERS)slot++;
  const id=existing.length===0?accountId:randomUUID();
  const s={level:1,xp:0,hp:100,earlyBalanceApplied:true,earlyVocationLifeApplied:true,kills:0,deaths:0,dungeons:0,bosses:0,skill:1,skillXp:0,attrs:{str:0,dex:0,int:0,vit:0,wis:0},gender,activity:null,last:clock(),materials:{},prof:Object.fromEntries(Object.keys(profs).map(k=>[k,{level:1,xp:0,total:0}])),craft:{level:1,xp:0,success:0,fail:0},lastEvent:'Bem-vindo a Vespera.'};
  db.prepare('INSERT INTO characters(id,account,slot,name,namekey,cls,data,updated) VALUES(?,?,?,?,?,?,?,?)').run(id,accountId,slot,name,key,cls,JSON.stringify(s),clock());
  issue(id,'weapon',0,0,0,'hunt',true,true);combat.normalize(s);s.hp=stats(id,row(id),s).hp;s.mana=stats(id,row(id),s).mana;persist(id,s);
  return {...view(id),roster:roster(accountId)};
 });}
 function remove(accountId,characterId){return tx(db,()=>{
  const r=owned(accountId,characterId);if(!r)fail('Personagem inválido.',404);
  const s=combat.normalize(JSON.parse(r.data));
  if(s.activity)fail('Encerre a atividade antes de excluir o personagem.',409);
  const open=db.prepare("SELECT count(*) n FROM listings WHERE seller=? AND status='open'").get(characterId).n;
  if(open)fail('Cancele os anúncios abertos antes de excluir.',409);
  db.prepare('UPDATE sessions SET character=NULL WHERE character=?').run(characterId);
  db.prepare('DELETE FROM items WHERE owner=?').run(characterId);
  db.prepare('DELETE FROM characters WHERE id=? AND account=?').run(characterId,accountId);
  return {ok:true,roster:roster(accountId)};
 });}
 function activityDamage(cls,level,activity,boss){
  if(boss){
   return ({war:1.10,ranger:level>=13?1.20*1.08:1.20,mage:1.12,cleric:level>=45&&level<80?1.13:1.05,necro:1.14})[cls];
  }
  const dungeon=activity?.mode==='dungeon',hunt=activity?.mode==='hunt';
  let factor=1;
  if(dungeon)factor=({war:level>=13?1.45*1.20:1.45,ranger:1.15,mage:1.02,cleric:.98,necro:1.04})[cls];
  if(hunt&&level>=45)factor=({war:1.06,ranger:1.10,mage:1.00,cleric:1.06,necro:1.02})[cls];
  return factor*(cls==='mage'&&level>=13&&(hunt||dungeon)?.97:1);
 }
 function stats(id,r,s,equipmentOverride=null,scale=content.earlyCombatScale(s.level),earlyVocationLife=true){const sub=mergeSubclassMods(r.cls,s.subclass),voc=vocationModifiers[r.cls],a={...bases[r.cls]},v=combat.values(r.cls,s),gear={damage:0,hp:0,def:0,skill:0,crit:0,haste:0,tenacity:0,mana:0,regen:0,r30reduction:0,r30regen:0,r30recovery:0,r30dodge:0,r30critmult:0,r30special:0,r30heal:0,r30move:0},powers={},equipped=equipmentOverride??equippedItems(id),sets=equipment.setBonuses(equipped),advanced=equipment.advancedBonuses(equipped,s.legacy?.survive);for(const k of Object.keys(a))a[k]+=(s.attrs?.[k]||0)+(v[k]||0);const title=earnedTitle(s);if(title)a[title.attribute]+=title.bonus;else meta.applySeasonTitleAttrs(a,s);for(const [key,left] of Object.entries(s.elixirs||{})){const e=Object.hasOwn(combat.elixirs,key)?combat.elixirs[key]:null;if(left>0&&e?.kind==='attr')a[e.attribute]+=3;}
 const perkBest={};
 for(const i of equipped){for(const [k,n] of Object.entries(i.data.mods)){if(k in a)a[k]+=n;if(k in gear)gear[k]+=n;}const p=i.data.power;if(p&&content.powerCatalog[p.key]&&Number.isFinite(p.value))powers[p.key]=Math.max(powers[p.key]||0,p.value/100);const perk=content.perkCatalog[i.data.perk];if(perk)perkBest[perk.stat]=Math.max(perkBest[perk.stat]||0,perk.value);}
 const early=Math.max(0,1-(s.level-1)/9),earlyNecro=Math.max(0,1-(s.level-1)/11);
 const earlyHp=r.cls==='necro'?.20*earlyNecro:r.cls==='cleric'?.05*early:r.cls==='mage'||r.cls==='ranger'?.22*early:0;
 const hpBase=balance.hpBase(s.level,a.vit,gear.hp);
 const vocationLife=earlyVocationLife&&(r.cls==='war'||r.cls==='mage')
  ?1+.10*Math.max(0,1-(s.level-1)/15):1;
 const hp=hpBase*(voc.hp??1)*(1+earlyHp)*(1+(v.hp||0))*(1+sets.hp)*(sub.hp??1)*
  (1+advanced.hp)*(1+Math.min(.12,.006*(s.legacy?.survive||0)));
 const earlyDefense=r.cls==='necro'?2.5*earlyNecro:r.cls==='mage'||r.cls==='ranger'?2*early:0;
 const def=balance.defenseBase(s.level,a.vit,gear.def)+(voc.def||0)+earlyDefense+(v.def||0)+sets.def;
 const coef={war:.88,ranger:.94,mage:.88,cleric:.99,necro:.88}[r.cls],buff={};
 for(const b of Object.values(s.buffs||{}))if(b.left>0)buff[b.stat]=(buff[b.stat]||0)+b.value;
 const damageBase=Object.values(balance.damageParts(s.level,a,mains[r.cls],gear.damage)).reduce((x,y)=>x+y,0);
 const damageWithBonuses=damageBase*coef*(voc.damage??1)*balance.mastery(Math.max(0,(s.skill||1)-1+gear.skill))*
  (1+(buff.dmg||0))*(1+sets.damage)*(sub.damage??1)*(['boss','dungeon','trial'].includes(s.activity?.mode)?sub.arenaDamage??1:1)*
  (1+advanced.damage)*(1+Math.min(.12,.006*(s.legacy?.power||0)));
 const temperedDamage=damageWithBonuses<=48?damageWithBonuses:48+(damageWithBonuses-48)*.88;
 const mode=s.activity?.mode,boss=mode==='boss'||mode==='trial'||mode==='dungeon'&&s.activity.wave===4;
 const damage=Math.max(1,balance.soft(temperedDamage,damageBase*1.45,.45)*scale*activityDamage(r.cls,s.level,s.activity,boss));
 const levelPower=Math.min(20,s.level)+Math.log2(1+Math.max(0,s.level-20))*2;
 const baseMana=Math.round(30+levelPower*3+a.int*4+a.wis*2+gear.mana);
 const mana=Math.max(1,Math.round(30+(Math.round(baseMana*(1+(v.mana||0))*(voc.mana??1))-30)*.72));
 const rawRegen=1+a.int*.08+a.wis*.12+gear.regen+gear.r30regen/10+(buff.regen||0)+(advanced.relics.includes(8)?.25:0);
 const curvedRegen=1+9*(1-Math.exp(-Math.max(0,rawRegen-1)/9));
 const specialScale=r.cls==='mage'?2.15:r.cls==='cleric'?2.55:3.15;
 const rawSpecial=(1.65+a.int*.02+a.wis*.01)*(r.cls==='mage'?1.12:1)*(voc.special??1)*
  (sub.special??1)*(1+Math.min(.18,gear.r30special/100))*(1+advanced.special)*(1+sets.special);
 const curvedSpecial=1.4+specialScale*(1-Math.exp(-Math.max(0,rawSpecial-1.4)/specialScale));
 const talentSpecial=(1.35+(curvedSpecial-1.35)*.88)*(1+(v.spell||0));
 const special=Math.min(2.55,1.25+balance.soft(talentSpecial-1.25,.70,.38));
 const defOut=def+(perkBest.def||0);
 const critOut=Math.min(.42,.04+a.dex*.0065+gear.crit/100+(voc.crit||0)+(sub.crit||0)+(v.crit||0)+(buff.crit||0)+(perkBest.crit||0));
 const critMultOut=Math.min(2.5,1.6+a.str*.003+gear.r30critmult/100+(voc.critMult||0)+(sub.critMult||0)+(v.critDamage||0)+(perkBest.critMult||0));
 const hasteOut=Math.min(.25,a.dex*.002+gear.haste/100+(v.haste||0)+(perkBest.haste||0));
 const manaRegenOut=Math.min(6,1+Math.max(0,Math.min(10,curvedRegen+(v.regen||0))-1)*.65+(perkBest.manaRegen||0));
 const healOut=Math.min(.55,(r.cls==='cleric'?.08+.002*s.skill:0)*(voc.heal??1)*(sub.healMultiplier??1)+(sub.heal||0)+a.wis*.002+(v.heal||0)+gear.r30heal/100+(perkBest.heal||0));
 const reductionOut=Math.min(.52,Math.min(.42,(voc.reduction||0)+(sub.reduction||0)+(buff.reduction||0)+gear.r30reduction/100+advanced.reduction+sets.reduction+(perkBest.reduction||0))+(boss&&r.cls==='ranger'?(s.level>=13?.15:.075):0));
 const stOut={a,powers,sets,advanced,runeProcs:equipment.runeProcs(equipped),move:Math.min(.18,gear.r30move/100),damage,hp:Math.max(1,Math.round(Math.round(Math.round(balance.soft(hp,hpBase*1.30,.45))*vocationLife)*scale)),def:defOut,crit:critOut,critMult:critMultOut,tenacity:Math.min(.40,a.vit*.003+gear.tenacity/100),haste:hasteOut,dodge:Math.min(r.cls==='ranger'?.24:.18,a.dex*.0035+gear.r30dodge/100+(sub.dodge||0)+(r.cls==='ranger'?.04:0)+(v.dodge||0)),special,mana,manaRegen:manaRegenOut,heal:healOut,recovery:Math.min(.06,gear.r30recovery/100),reduction:reductionOut};
 return meta.applyPetBuffs(stOut,s);
 }
 const freeAttrs=s=>Math.max(0,2*Math.min(50,s.level-1)+Math.max(0,s.level-51)-Object.values(s.attrs||{}).reduce((a,b)=>a+b,0));
 function mat(s,k,n){
  const before=s.materials[k]||0;
  s.materials[k]=Math.min(MAX,before+n);
  if(s.materials[k]>before)social.discoverFromMaterial(s,k);
 }

 function applyBestiaryProgress(id,s,key,z){
  s.bestiaryClaims??={};s.bestiaryDomains??=Array(10).fill(false);
  const before=(s.bestiary[key]||1)-1,after=s.bestiary[key]||0,notes=[];
  for(const [mark,gold] of Object.entries(content.bestiaryMilestoneGold)){
   const m=Number(mark);if(before<m&&after>=m){const claim='m:'+key+':'+m;if(!s.bestiaryClaims[claim]){s.bestiaryClaims[claim]=true;credit(id,gold);notes.push('+'+gold+' ◈ ('+m+' abates)');}}
  }
  const zoneCreatures=content.creatureCatalog.filter(m=>m.z===z);
  if(zoneCreatures.every(m=>(s.bestiary[m.key]||0)>0)&&!s.bestiaryDomains[z]){
   s.bestiaryDomains[z]=true;
   const reward=content.regionDominionReward(z);
   credit(id,reward.gold);
   for(const [k,n] of Object.entries(reward.potions||{}))s.potions[k]=Math.min(999,(s.potions[k]||0)+n);
   notes.push('Domínio da região · +'+reward.gold+' ◈');
  }
  if(s.bestiaryDomains.every(Boolean)&&!s.bestiaryAtlas){
   s.bestiaryAtlas=true;
   const reward=content.atlasDominionReward();
   credit(id,reward.gold);
   for(const [k,n] of Object.entries(reward.potions||{}))s.potions[k]=Math.min(999,(s.potions[k]||0)+n);
   notes.push('Atlas completo · +'+reward.gold+' ◈');
  }
  return notes;
 }
 function earnXP(s,n){s.xp+=n;const before=s.level;while(s.xp>=content.xpNeed(s.level)){s.xp-=content.xpNeed(s.level);s.level++;}return s.level>before;}
 function subclassRespecCost(s){if((s.subclassRespecFree|0)>0)return 0;return 500+50*(s.level|0);}
 function applyLevelMilestones(id,s,beforeLevel){
  const notes=[];
  s.levelMilestones??={};
  for(let L=(beforeLevel|0)+1;L<=(s.level|0);L++){
   const mile=content.levelMilestone(L);
   if(!mile||s.levelMilestones[L])continue;
   s.levelMilestones[L]=true;
   credit(id,mile.gold);
   for(const [k,n] of Object.entries(mile.potions||{}))s.potions[k]=Math.min(999,(s.potions[k]||0)+n);
   if(s.analyzer)s.analyzer.gold=(s.analyzer.gold||0)+mile.gold;
   notes.push('Marco Nv.'+L+' · +'+mile.gold+' ◈');
  }
  return notes;
 }
function applyRotationModePreset(s,mode){
 if(!['hunt','dungeon','boss'].includes(mode))return;
 s.rotationModes??={hunt:null,dungeon:null,boss:null};
 const preset=s.rotationModes[mode];
 if(!preset||typeof preset!=='object')return;
 if('ids' in preset)s.rotation=preset.ids;
 s.rotationConditions=preset.conditions&&typeof preset.conditions==='object'?{...preset.conditions}:{};
 s.cursor=0;
}
 function newEncounter(s){const a=s.activity;if(!a||a.mode==='gather')return;const introductoryHunt=a.mode==='hunt'&&a.z===0&&s.level===1&&s.kills<3;const i=a.mode==='boss'||a.mode==='trial'||a.mode==='dungeon'&&a.wave===4?4:Math.floor(random()*(introductoryHunt?2:5));a.index=i;if(a.mode==='hunt'){s.huntStreak=(s.huntStreak||0)+1;const forceElite=s.huntStreak%14===0?(s.huntStreak%28===0?2:1):0;const heavy=!forceElite&&random()<.045;a.forceElite=forceElite||0;a.huntHeavy=!!heavy;}else{delete a.forceElite;delete a.huntHeavy;}combat.encounterTraits(a,random);a.enemy=content.enemy(a.z,i,a.mode,a.wave,s.level,{difficulty:a.difficulty,floor:a.tower?a.floor:1,tower:!!a.tower,affixes:combat.affixStrength(a.affixes)});if(a.mode==='hunt'&&(a.forceElite||a.huntHeavy)){const tag=a.forceElite?' · Elite de caçada':' · Pesado';a.enemy={...a.enemy,name:a.enemy.name+tag,hp:Math.round(a.enemy.hp*(a.forceElite?1.22:1.38)),atk:Math.round(a.enemy.atk*(a.forceElite?1.08:1.16)),xp:Math.round(a.enemy.xp*(a.forceElite?1.2:1.3)),gold:Math.round(a.enemy.gold*(a.forceElite?1.15:1.25))};}delete a.pack;delete a.packHp;delete a.packIndex;delete a.bossAdds;delete a.warningLeft;delete a.telegraph;delete a.enrage;delete a.phaseChanged;delete a.pendingBeat;if(a.mode==='hunt'&&!introductoryHunt&&(a.forceElite||a.huntHeavy||random()<.11)){let j=Math.floor(random()*5);if(j===i)j=(j+1)%5;const mate=content.enemy(a.z,j,'hunt',a.wave,s.level,{difficulty:0,floor:1,tower:false,affixes:0});a.pack={...mate,name:mate.name+' · Matilha',hp:Math.max(6,Math.round(mate.hp*.68)),atk:Math.max(1,Math.round(mate.atk*.72)),xp:Math.max(1,Math.round(mate.xp*.5)),gold:Math.max(0,Math.round(mate.gold*.5))};a.packHp=a.pack.hp;a.packIndex=j;if(!a.forceElite&&!a.huntHeavy)a.enemy={...a.enemy,name:a.enemy.name+' · Matilha'};}a.enemyHp=a.enemy.hp;a.turn=0;a.phase=0;a.bossClock=0;delete a.warning;delete a.mechanicEvent;delete a.lastElement;delete a.pendingEnemyShot;delete a.pendingHeroShot;delete a.lastMechanic;delete a.escapeRoute;delete a.huntEscape;delete a.escapeWait;delete a.retreatBlocked;a.attackClock={hero:0,enemy:0};a.effects={};a.control=0;a.positions={hero:.25,enemy:.75,servant:.34};a.encounter=(s.encounterSeq=(s.encounterSeq||0)+1);a.creatureKey=a.mode==='boss'||a.mode==='dungeon'&&a.wave===4?'boss:'+a.z:a.z+':'+i;a.masteryBonus=a.mode==='trial'?0:content.masteryBonus(s.bestiary[a.creatureKey])+content.regionDominionBonus(s,a.z)+content.atlasDominionBonus(s);if(a.mode==='trial'){a.enemy={name:'Provação · '+combat.subclassNames(s.clsForTrial)[a.trial],hp:Math.round(a.enemy.hp*1.35),atk:Math.round(a.enemy.atk*1.1),xp:0,gold:0};a.enemyHp=a.enemy.hp;}}
 const presetRefs=s=>new Set(Object.values(s.presets).flatMap(p=>Object.values(p.equipment||{})));
 const craftBaseAvailable=(i,cls,refs)=>!i.equipped&&!i.escrow&&!i.starter&&!i.data.locked&&
  i.data.relic==null&&!refs.has(i.id)&&(!i.data.vocation||i.data.vocation===cls);
 function queueLoot(s,details){
  s.lastLoot={...details,seq:(s.lastLoot?.seq||0)+1};
  s.recentLoot=[...(s.recentLoot||[]).slice(-31),s.lastLoot];
 }
 function recordDrop(id,s,uid,rarity,relic=false,chance=null){const row=lootItem.get(uid,id);if(!row)return;const i={...row,data:JSON.parse(row.data)};s.collection[i.slot+':'+i.tier+':'+rarity]=true;if(relic)s.collection['relic:'+i.tier]=true;if(relic||rarity>=s.loot.protect){i.data.locked=true;db.prepare('UPDATE items SET data=? WHERE id=? AND owner=?').run(JSON.stringify(i.data),uid,id);}if(i.source==='craft'&&rarity>=2)bumpSeason(s,rarity>=3?8:3);if(i.source!=='craft'&&rarity>=3){const who=db.prepare('SELECT name,cls,level,power FROM characters WHERE id=?').get(id);announce(db,()=>chat.pushLoot(who?.name,chatItemPreview({...i,rarity},{source:i.source}),chatAuthor(who)));}if(i.source!=='craft')queueLoot(s,{name:i.name,slot:i.slot,tier:i.tier,level:i.level,vocation:i.data.vocation,relic:i.data.relic,rarity,value:equipment.npcValue(i),chance});if(s.analyzer){s.analyzer.items++;const a=s.analyzer,value=equipment.npcValue(i);
  if(a.itemValue!==undefined)a.itemValue+=value;
  if(a.sellableValue!==undefined)a.sellableValue+=value;
  if(a.drops){
   const drop={name:i.name,slot:i.slot,rarity,level:i.level,value};
   a.rarities[rarity]++;
   a.drops.unshift(drop);
   if(a.drops.length>60)a.drops.pop();
   if(!a.bestDrop||rarity>=a.bestDrop.rarity)a.bestDrop=drop;
  }}}
 function autoSell(id,s){if(s.loot.sell<0)return;const refs=presetRefs(s);let n=0,total=0;for(const i of items(id)){if(i.starter||i.equipped||i.escrow||i.data.locked||i.data.relic!=null||refs.has(i.id)||i.rarity>s.loot.sell)continue;const price=equipment.npcValue(i);if(row(id).gold+total+price>MAX)continue;db.prepare('UPDATE items SET spent=1 WHERE id=? AND owner=? AND spent=0').run(i.id,id);n++;total+=price;}if(n){credit(id,total);s.lastAutoSale={items:n,gold:total,seq:(s.lastAutoSale?.seq||0)+1};}}
 function craftOpts(s){return {smithLevel:craft.tradeLevel(s.tradeXP?.smith||0),failStreak:s.craft.failStreak||0};}
 function markLastCrafted(s,owner,uid,ok){
  if(!ok||!uid){s.lastCrafted=null;return;}
  const row=lootItem.get(uid,owner);
  if(!row){s.lastCrafted=null;return;}
  const item={...row,data:JSON.parse(row.data)};
  s.lastCrafted=chatItemPreview(item,{id:item.id});
 }
 function recordCraftResult(s,level,ok,successMessage,extra=''){
  const previous=s.craft.level;
  const gain=craft.xp(previous,level,ok);
  if(ok){s.craft.success++;s.craft.failStreak=0;}
  else{s.craft.fail++;s.craft.failStreak=(s.craft.failStreak||0)+1;}
  craft.advance(s.craft,gain);
  const result=ok?successMessage:'Falha: materiais consumidos; peça base preservada.'+extra;
  s.lastEvent=result+(previous<100?' · +'+gain+' XP de fabricação':'')+(s.craft.level>previous?' · Fabricação Nv. '+s.craft.level:'')+(ok?'':' · Foco +'+(s.craft.failStreak)+'/5');
 }
 function awardTradeXP(s,trade,base=10,count=1){
  const multiplier=1+Math.min(.10,(s.legacy.craft||0)*.005);
  s.tradeXP[trade]=Math.min(MAX,(s.tradeXP[trade]||0)+count*Math.round(base*multiplier));
 }
 function recordCombatMaterial(s,key){
  const before=s.materials[key]||0;
  mat(s,key,1);
  const a=s.analyzer;
  if(s.materials[key]===before)return;
  queueLoot(s,{kind:'material',key,rarity:key.startsWith('boss:')?3:Number(key.split(':')[2]),value:content.materialSale(key)});
  if(!a?.materialDrops)return;
  a.materialDrops[key]=(a.materialDrops[key]||0)+1;
  const value=content.materialSale(key);
  a.itemValue+=value;
  if(a.sellableValue!==undefined)a.sellableValue+=value;
 }
 function beginAnalysis(s){const a=s.activity;s.analyzer=['hunt','boss','dungeon','trial'].includes(a?.mode)?{mode:a.mode,z:a.z,seconds:0,kills:0,xp:0,gold:0,items:0,itemValue:0,sellableValue:0,consumableCost:0,consumablesUsed:0,potionsFound:0,deaths:0,enemies:{},rarities:[0,0,0,0,0],drops:[],materialDrops:{},runeDrops:{},damageSources:{},damage:0,received:0,damageTaken:0,procs:0,hits:0,crits:0,casts:0,basics:0,combos:0,statusApps:0,partyAssist:0,energyReady:0}:null;}
 /** Líder inicia DG/Boss: membros ociosos elegíveis entram na mesma modalidade (instâncias separadas). Torre não sincroniza. */
 function rallyPartyIdle(leaderId,activity){
  if(!activity||activity.tower||!['dungeon','boss'].includes(activity.mode))return 0;
  const party=social.partyOf(leaderId);
  if(!party||party.leader!==leaderId||party.members.size<2)return 0;
  let n=0;
  for(const mid of party.members){
   if(mid===leaderId)continue;
   const mr=db.prepare('SELECT * FROM characters WHERE id=?').get(mid);
   if(!mr)continue;
   const ms=combat.normalize(JSON.parse(mr.data));
   if(ms.activity)continue;
   const need=1+activity.z*10+(activity.mode==='dungeon'?4:7);
   if(ms.level<need)continue;
   if(activity.mode==='dungeon'&&ms.level<content.dungeonDifficultyGate(activity.z,activity.difficulty||0))continue;
   ms.activity={mode:activity.mode,z:activity.z,wave:1,floorKills:0,...(activity.mode==='dungeon'?{difficulty:activity.difficulty||0,tower:false,floor:1}:{})};
   newEncounter(ms);
   beginAnalysis(ms);
   ms.last=Math.max(ms.last||0,clock());
   ms.lastEvent='Party · sincronizado · Expedição · '+regions[activity.z];
   persist(mid,ms);
   n++;
  }
  return n;
 }
 function finishAnalysis(s,reason){if(s.analyzer?.seconds){s.history.unshift({...s.analyzer,reason});s.history=s.history.slice(0,20);}s.analyzer=null;}
 function combatTick(id,r,s,opts={}){const rewardMult=opts.rewardMult??1;const a=s.activity;if(!a.enemy||!Number.isFinite(a.enemyHp))newEncounter(s);const e=a.enemy,st=stats(id,r,s),boss=a.mode==='boss'||a.mode==='trial'||a.mode==='dungeon'&&a.wave===4;
 if(!s.analyzer)beginAnalysis(s);const h0=s.hp,enemy0=a.enemyHp,proc0=s.energyProcs,hit0=a.hitSeq;const projectiles=!!(a.pendingHeroShot||a.pendingEnemyShot);
 const start=projectiles?{...a.positions}:null;
 a.lastDodge=false;
 if(projectiles&&s.hp>0&&a.enemyHp>0)combat.move(r.cls,s,st,a,boss);
 const {heroImpact,enemyImpact}=combat.advanceCombatProjectiles(r.cls,s,st,a,random,boss,start);
 if(s.hp>0&&a.enemyHp>0){combat.tick(s,st,a);combat.autoPotion(s,st);}
 if(a.recovery&&s.hp>0){a.recovery--;if(s.analyzer)s.analyzer.seconds++;return;}
 a.turn++;
 if(boss&&s.hp>0&&a.enemyHp>0)combat.bossMechanic(s,st,a,random,r.cls);
 if(boss&&s.hp>0&&a.enemyHp>0)combat.tickBossAdds(s,st,a,random);
 if(!projectiles&&s.hp>0&&a.enemyHp>0)combat.move(r.cls,s,st,a,boss);
 const heroAction=!a.pendingHeroShot&&s.hp>0&&a.enemyHp>0&&combat.attackReady(a,'hero',r.cls,boss)
  ?combat.turn(r.cls,s,st,a,random,boss,true):null;
 const heroShot=typeof heroAction==='object'?heroAction:null;const enemyAction=!a.pendingEnemyShot&&s.hp>0&&a.enemyHp>0&&combat.attackReady(a,'enemy',r.cls,boss)?combat.enemyStrike(r.cls,s,st,a,random,boss,true):null;const dodged=!!enemyAction?.dodged;const enemyShot=!dodged&&enemyAction?.kind?enemyAction:null,enemyMelee=!dodged&&enemyAction&&!enemyShot?enemyAction:null;if(r.cls==='necro'&&a.enemyHp>0&&s.hp>0)combat.minionStrike(s,st,a,boss);
 let partyAssist=0,partyAura=0;
 if(['dungeon','boss'].includes(a.mode)&&!a.tower&&a.enemyHp>0&&s.hp>0){
  const mates=social.partyMembersActive(id,mid=>{
   if(mid===id)return true;
   const rowM=db.prepare('SELECT data FROM characters WHERE id=?').get(mid);
   if(!rowM)return false;
   const sm=combat.normalize(JSON.parse(rowM.data));
   return sm.activity&&sm.activity.mode===a.mode&&sm.activity.z===a.z;
  });
  partyAura=Math.max(0,mates.length-1);
  if(partyAura){
   const beforeAssist=a.enemyHp;
   partyAssist=Math.max(1,Math.round(st.damage*.028*partyAura));
   a.enemyHp=Math.max(0,a.enemyHp-partyAssist);
   partyAssist=beforeAssist-a.enemyHp;
   s.hp=Math.min(st.hp,s.hp+Math.ceil(st.hp*.006*partyAura));
  }
 }
 let packSplash=0;if(a.pack&&a.packHp>0&&enemy0>a.enemyHp){packSplash=Math.min(a.packHp,Math.max(1,Math.round((enemy0-a.enemyHp)*.28)));a.packHp-=packSplash;}if(a.pack&&a.packHp>0&&s.hp>0&&a.enemyHp>0&&a.turn%3===0){const chip=Math.max(1,Math.round(a.pack.atk*(.7+random()*.35)));s.hp=Math.max(0,s.hp-chip);}/* PACK_SPLASH */
 const dealt=Math.max(0,enemy0-a.enemyHp),received=Math.max(0,h0-s.hp);
 const acted=a.hitSeq!==hit0,heroHit=acted&&a.lastHit>0,support=acted?a.lastSupportCast:null;
 if(dealt||received||support||enemyShot||heroShot||enemyImpact||enemyMelee||dodged||partyAssist||packSplash){
  s.lastCombat={seq:(s.lastCombat?.seq||0)+1,encounter:a.encounter,mode:a.mode,zone:a.z,
   dealt,received,heroHit,heroLanded:!!heroImpact,heroImpact,heroShot,support,enemyShot,enemyImpact,enemyMelee,dodged,
   critical:heroHit&&a.lastCritical,energyProc:acted&&!!a.lastEnergyProc,haste:acted&&!!a.lastHaste,
   statuses:acted&&a.lastStatusesApplied?.length?[...new Set(a.lastStatusesApplied)]:null,
   combo:acted?a.lastComboHit||null:null,
   element:heroHit?a.lastAttackElement:null,skill:heroHit?a.lastAttackSkill:null,
   minion:a.lastMinionHit||0,partyAssist,partyAura,packSplash,energy:s.energy|0,positions:{...a.positions}};
  a.lastMinionHit=0;
  s.recentCombat=[...(s.recentCombat||[]).slice(-5),s.lastCombat];
 }
 if(s.analyzer){
  s.analyzer.seconds++;s.analyzer.damage+=dealt;s.analyzer.received+=received;s.analyzer.procs+=s.energyProcs-proc0;
  if(acted){
   s.analyzer.hits=(s.analyzer.hits||0)+1;
   if(a.lastCritical)s.analyzer.crits=(s.analyzer.crits||0)+1;
   if(a.lastAttackSkill)s.analyzer.casts=(s.analyzer.casts||0)+1;else s.analyzer.basics=(s.analyzer.basics||0)+1;
   if(a.lastComboHit)s.analyzer.combos=(s.analyzer.combos||0)+1;
   if(a.lastStatusesApplied?.length)s.analyzer.statusApps=(s.analyzer.statusApps||0)+a.lastStatusesApplied.length;
  }
  if((s.energy|0)>=100)s.analyzer.energyReady=(s.analyzer.energyReady||0)+1;
  if(partyAssist){
   s.analyzer.partyAssist=(s.analyzer.partyAssist||0)+partyAssist;
   if(s.analyzer.damageSources)s.analyzer.damageSources.Party=(s.analyzer.damageSources.Party||0)+partyAssist;
  }
 }
 if(s.hp<=0){if(s.analyzer?.deaths!==undefined)s.analyzer.deaths++;s.deaths=(s.deaths||0)+1;const tax=deathTaxGold(s.level,row(id).gold);if(tax>0)debit(id,tax);recordDeath(s,a,st,clock(),tax);s.hp=st.hp;s.mana=st.mana;s.activity=null;combat.clear(s);finishAnalysis(s,'Derrota');autoSell(id,s);s.lastEvent=tax?'Derrota · retorno a Vespera · −'+tax+' ◈.':'Derrota · retorno a Vespera.';return;}
 if(a.enemyHp>0)return;
 /* PACK_PROMOTE */
 if(a.pack&&(a.packHp|0)>0){
  const fallen=e,mate=a.pack,fallXp=fallen.xp|0,fallGold=fallen.gold|0;
  const fallenIndex=a.index,fallenEncounter=a.encounter;
  const finalHit=s.lastCombat?.encounter===fallenEncounter&&dealt>0?s.lastCombat:null;
  s.lastDefeat={encounter:fallenEncounter,mode:a.mode,zone:a.z,index:fallenIndex,boss:false,packPromote:true,
   positions:{...a.positions,...(heroImpact&&{enemy:heroImpact.x,enemyY:heroImpact.y})},finalHit};
  s.kills++;bumpDaily(s,clock(),'kills');if(a.mode==='hunt'){bumpDaily(s,clock(),'hunt');bumpContract(s,clock(),'hunt',a.z);if(a.forceElite||a.huntHeavy)bumpDaily(s,clock(),'elite');}bumpSeason(s,1);if(s.analyzer){s.analyzer.kills++;s.analyzer.xp+=fallXp;s.analyzer.gold+=fallGold;if(s.analyzer.enemies)s.analyzer.enemies[fallen.name]=(s.analyzer.enemies[fallen.name]||0)+1;}
  const fallenKey=a.z+':'+a.index;s.bestiary[fallenKey]=Math.min(MAX,(s.bestiary[fallenKey]||0)+1);applyBestiaryProgress(id,s,fallenKey,a.z);
  earnXP(s,fallXp);credit(id,fallGold);
  a.enemy=mate;a.enemyHp=a.packHp;a.index=a.packIndex??a.index;a.creatureKey=a.z+':'+a.index;
  delete a.pack;delete a.packHp;delete a.packIndex;
  a.effects={};a.control=0;a.phase=0;a.bossClock=0;delete a.warning;delete a.warningLeft;delete a.telegraph;delete a.mechanicEvent;
  a.positions={hero:a.positions?.hero??.25,enemy:.75,servant:a.positions?.servant??.34};
  a.encounter=(s.encounterSeq=(s.encounterSeq||0)+1);
  a.attackClock={hero:Math.min(a.attackClock?.hero||0,.35),enemy:0};
  s.lastEvent=fallen.name+' caiu · matilha restante · '+mate.name+' · +'+fallXp+' XP · +'+fallGold+' ◈';
  return;
 }
 if(a.mode==='trial'){s.subclass=a.trial;s.subclassRespecFree=Math.max(1,s.subclassRespecFree|0);s.activity=null;delete s.clsForTrial;combat.clear(s);finishAnalysis(s,'Ascensão');autoSell(id,s);s.hp=stats(id,r,s).hp;s.lastEvent='Ascensão conquistada · '+combat.subclassNames(r.cls)[s.subclass]+' · 1 troca de caminho gratuita.';return;}
  e.gold+=Math.floor(e.gold*Math.min(.10,(s.legacy.fortune||0)*.005));
  const xpGain=Math.max(1,Math.round(e.xp*rewardMult)),goldGain=Math.max(0,Math.round(e.gold*rewardMult));
  s.kills++;bumpDaily(s,clock(),'kills');if(a.mode==='hunt'){bumpDaily(s,clock(),'hunt');bumpContract(s,clock(),'hunt',a.z);if(a.forceElite||a.huntHeavy)bumpDaily(s,clock(),'elite');}if(a.mode==='boss'){bumpDaily(s,clock(),'boss');bumpContract(s,clock(),'boss',a.z);}else if(boss)bumpContract(s,clock(),'boss',a.z);bumpSeason(s,boss?5:a.mode==='hunt'?1:2);if(s.analyzer){s.analyzer.kills++;s.analyzer.xp+=xpGain;s.analyzer.gold+=goldGain;if(s.analyzer.enemies)s.analyzer.enemies[e.name]=(s.analyzer.enemies[e.name]||0)+1;}const key=boss?'boss:'+a.z:a.z+':'+a.index;s.bestiary[key]=Math.min(MAX,(s.bestiary[key]||0)+1);const bestiaryNotes=applyBestiaryProgress(id,s,key,a.z);if(s.level>=100)s.legacyXP=Math.min(MAX,s.legacyXP+Math.max(1,Math.floor(xpGain/10)));
  let partyXp=xpGain,partyGold=goldGain;
  if(a.mode==='dungeon'||a.mode==='boss'){
   const mates=social.partyMembersActive(id,mid=>{
    if(mid===id)return true;
    const rowM=db.prepare('SELECT data FROM characters WHERE id=?').get(mid);
    if(!rowM)return false;
    const sm=combat.normalize(JSON.parse(rowM.data));
    return sm.activity&&sm.activity.mode===a.mode&&sm.activity.z===a.z;
   });
   if(mates.length>1){
    const share=1/mates.length;
    partyXp=Math.max(1,Math.round(xpGain*share));
    partyGold=Math.max(0,Math.round(goldGain*share));
    for(const mid of mates){
     if(mid===id)continue;
     const rowM=db.prepare('SELECT id,data,gold FROM characters WHERE id=?').get(mid);
     if(!rowM)continue;
     const sm=combat.normalize(JSON.parse(rowM.data));
     earnXP(sm,partyXp);
     if(sm.level>=100)sm.legacyXP=Math.min(MAX,(sm.legacyXP||0)+Math.max(1,Math.floor(partyXp/10)));
     credit(mid,partyGold);
     persist(mid,sm);
    }
   }
  }
  const beforeLevel=s.level;const levelUp=earnXP(s,partyXp);credit(id,partyGold);s.skill??=1;s.skillXp??=0;s.skillXp+=boss?5:2;while(s.skill<100&&s.skillXp>=content.skillXpNeed(s.skill)){s.skillXp-=content.skillXpNeed(s.skill);s.skill++;}if(s.skill===100)s.skillXp=0;
  const mileNotes=applyLevelMilestones(id,s,beforeLevel);
  if(a.mode==='hunt'&&!s.rareEvent&&random()<.003)s.rareEvent={z:a.z,k:Math.floor(random()*content.rareEvents.length)};
  s.loot.powerDry??=0;
  let matPityNote='';
  if(boss){recordCombatMaterial(s,'boss:'+a.z);s.loot.powerDry=0;if(!s.recipes[a.z]&&random()<.08)s.recipes[a.z]=true;}
  else{
   const pityMat=content.pityMatBonus(s.loot.powerDry);
   const forceMat=s.loot.powerDry>=content.pityMatForce;
   if(forceMat||random()<Math.min(.98,.8+pityMat)){
    recordCombatMaterial(s,'mob:'+a.z+':'+content.rollOdds(content.materialOdds[a.index],random));
    if(forceMat||pityMat>=.08)matPityNote=forceMat?' · Pity garantiu material.':' · Pity de material ativo.';
    s.loot.powerDry=0;
   }else s.loot.powerDry++;
  }
  if(a.mode==='dungeon'&&a.wave===4&&random()<.11){const key=equipment.runeDrop(a.z,random);s.runeStock[key]=(s.runeStock[key]||0)+1;if(s.analyzer?.runeDrops){s.analyzer.runeDrops[key]=(s.analyzer.runeDrops[key]||0)+1;s.analyzer.itemValue+=equipment.runes[key].price;}s.lastRune={key,seq:(s.lastRune?.seq||0)+1};queueLoot(s,{kind:'rune',key,rarity:equipment.runes[key].rarity});}
  const source=a.mode==='dungeon'?'dungeon':boss?a.mode:'hunt';
  const expedition=a.mode==='dungeon'?content.expeditionMods(a.difficulty||0,a.tower?a.floor||1:1,!!a.tower):null;
  const dropChance=boss?1:Math.min(1,content.dropRates[a.index]*combat.affixDropMultiplier(a.affixes)*(expedition?.dropMult||1)*(a.mode==='hunt'&&s.elixirs.fortune>0?1.15:1));
  s.loot.dry??=0;s.loot.rareDry??=0;
  const pityDrop=boss?0:content.pityDropBonus(s.loot.dry);
  const forceDrop=!boss&&s.loot.dry>=content.pityDropForce;
  const effectiveChance=boss?1:Math.min(1,dropChance+pityDrop);
  let found=false,pityNote='';
  if((boss||forceDrop||random()<effectiveChance)&&count(id)<120){
   const baseOdds=source==='boss'?content.bossOdds:source==='dungeon'&&boss?content.dungeonOdds:content.monsterOdds[a.index];
   const oddsRaw=a.mode==='dungeon'?content.expeditionLootOdds(baseOdds,a.difficulty||0,a.tower?a.floor||1:1,!!a.tower):baseOdds;
   const odds=content.pityRarityOdds(oddsRaw,s.loot.rareDry);
   const rarity=content.rollOdds(odds,random),availableSlots=Object.keys(slots),slot=availableSlots[Math.floor(random()*availableSlots.length)];
   let chosenLevel=null;
   if(a.mode==='dungeon'&&expedition?.levelBoost){
    const [lo,hi]=content.sourceRange(a.z,'dungeon',a.index);
    chosenLevel=Math.min(hi,lo+expedition.levelBoost);
   }
   const uid=issue(id,slot,a.z,a.index,rarity,source,false,false,chosenLevel);
   recordDrop(id,s,uid,rarity,false,effectiveChance*odds[rarity]/100/availableSlots.length);
   found=true;
   if(forceDrop||pityDrop>=.06)pityNote=forceDrop?' · Pity garantiu o saque.':' · Pity de saque ativo.';
   s.loot.dry=0;
   if(rarity>=2)s.loot.rareDry=0;else s.loot.rareDry=(s.loot.rareDry||0)+1;
  }else{
   s.loot.dry=(s.loot.dry||0)+1;
   s.loot.rareDry=(s.loot.rareDry||0)+1;
  }
  const relicChance=boss?.0025*(1+(expedition?.d||0)*.35+(a.tower?Math.min(.8,(a.floor||1)*.02):0)):0;
  if(boss&&count(id)<120&&random()<relicChance){const uid=issueRelic(id,a.z,source);recordDrop(id,s,uid,4,true,relicChance);s.lastRelic={id:uid,name:equipment.relics[a.z].name,seq:(s.lastRelic?.seq||0)+1};}
  let skinFound=false;
  if(a.mode==='hunt'){
   s.skinXP=Math.min(MAX,s.skinXP+1);
   skinFound=random()<(.08+Math.min(.12,s.skinRank*.02));
   if(skinFound)recordCombatMaterial(s,'mob:'+a.z+':0');
  }
  const potionStock=s.potions.hp1||0;
  const potionFound=potionStock<999&&random()<.07;
  if(potionFound){
   s.potions.hp1=potionStock+1;
   queueLoot(s,{kind:'potion',key:'hp1',rarity:0,chance:.07});
   if(s.analyzer?.potionsFound!==undefined)s.analyzer.potionsFound++;
  }
  const h=stats(id,r,s).hp;s.hp=levelUp?h:Math.min(h,s.hp+Math.ceil(h*(a.mode==='hunt'&&a.z===0&&s.level===1?.12:a.z===0?.04:.025)));s.lastEvent=e.name+' derrotado · +'+e.xp+' XP · +'+e.gold+' ouro'+(found?' · Equipamento encontrado.':'.')+pityNote+matPityNote+(potionFound?' · Poção de vida menor encontrada.':'')+(skinFound?' · Material extra de esfolamento.':'')+(bestiaryNotes?.length?' · '+bestiaryNotes.join(' · '):'')+(mileNotes?.length?' · '+mileNotes.join(' · '):'');
  combat.onVictory(r.cls,s,stats(id,r,s));if(a.mode==='boss'){s.bosses=(s.bosses||0)+1;s.zoneBosses[a.z]++;}else if(a.mode==='dungeon'){if(a.wave===4){s.dungeons=(s.dungeons||0)+1;s.zoneDungeons[a.z]++;bumpDaily(s,clock(),'dungeon');if(a.tower){bumpDaily(s,clock(),'tower');const cleared=a.floor||1;s.towerRecord=Math.max(s.towerRecord,cleared);const tw=ensureTowerWeek(s,clock());tw.best=Math.max(tw.best||0,cleared);const mile=content.towerMilestone(cleared);let mileNote='';if(mile){credit(id,mile.gold);const matKey='mob:'+a.z+':'+mile.rarity;s.materials[matKey]=(s.materials[matKey]||0)+mile.mats;if(s.analyzer){s.analyzer.gold=(s.analyzer.gold||0)+mile.gold;}mileNote=' · marco +'+mile.gold+' ouro +'+mile.mats+' mat.';}a.floor=cleared+1;s.lastEvent='Torre · andar '+cleared+' concluído'+mileNote+' · '+s.lastEvent;}else{bumpContract(s,clock(),'dungeon',a.z);s.lastEvent='Dungeon concluída · '+s.lastEvent;}a.wave=1;a.floorKills=0;}else if(++a.floorKills===3){a.wave++;a.floorKills=0;}}
  const finalHit=s.lastCombat?.encounter===a.encounter&&dealt>0?s.lastCombat:null;
  s.lastDefeat={encounter:a.encounter,mode:a.mode,zone:a.z,index:a.index,boss,
   positions:{...a.positions,...(heroImpact&&{enemy:heroImpact.x,enemyY:heroImpact.y})},finalHit};
  newEncounter(s);a.recovery=1;
 }
 function migrateEarlyBalance(id,r,s){
  if(s.earlyBalanceApplied&&s.earlyVocationLifeApplied)return;
  const oldScale=s.earlyBalanceApplied?content.earlyCombatScale(s.level):1;
  const oldHp=stats(id,r,s,null,oldScale,!!s.earlyVocationLifeApplied).hp,newHp=stats(id,r,s).hp;
  s.hp=Math.max(s.hp>0?1:0,Math.min(newHp,Math.round(s.hp/oldHp*newHp)));
  const a=s.activity;
  if(!s.earlyBalanceApplied&&a?.enemy&&Number.isFinite(a.enemyHp)&&a.mode!=='trial'){
   const scale=content.encounterScale(a.z,a.index??0,a.mode==='boss'||a.mode==='dungeon'&&a.wave===4);
   const oldEnemyHp=a.enemy.hp;
   a.enemy.hp=Math.max(1,Math.round(oldEnemyHp*scale));
   a.enemy.atk=Math.max(1,Math.round(a.enemy.atk*scale));
   a.enemyHp=Math.max(a.enemyHp>0?1:0,Math.min(a.enemy.hp,Math.round(a.enemyHp/oldEnemyHp*a.enemy.hp)));
  }
  s.earlyBalanceApplied=true;
  s.earlyVocationLifeApplied=true;
  persist(id,s);
 }
 function settle(id){const {r,s}=get(id),now=clock();s.attrs??={str:0,dex:0,int:0,vit:0,wis:0};migrateEarlyBalance(id,r,s);const initial=stats(id,r,s);s.hp=Math.min(s.hp,initial.hp);s.mana=Math.min(s.mana,initial.mana);
  if(!s.activity){const st=initial,dt=Math.floor(Math.max(0,now-s.last)/1000);s.hp=Math.min(st.hp,s.hp+dt*2);s.mana=Math.min(st.mana,s.mana+dt*st.manaRegen);for(const k of Object.keys(s.cooldowns))s.cooldowns[k]=Math.max(0,s.cooldowns[k]-dt);combat.elapsePotionCooldowns(s,dt);if(dt>0){combat.elapseElixirs(s,dt);const after=stats(id,r,s);s.hp=Math.min(s.hp,after.hp);s.mana=Math.min(s.mana,after.mana);s.last+=dt*1000;persist(id,s);}return s;}
  if(s.activity.paused)return s;
  const {mode,z,prof}=s.activity,interval=mode==='gather'?content.professionInterval(s.prof[prof]):1000;
  const elapsed=Math.max(0,now-s.last);
  // Foreground clients poll every 1.5 seconds. Allow missed polls and network jitter.
  if(elapsed>=10_000&&!s.activity.offlineUntil){
   if(mode==='train'||mode==='trial'){
    s.activity=null;
    if(mode==='trial'){
     delete s.clsForTrial;
     combat.clear(s);
     finishAnalysis(s,'Ausência');
    }
    s.hp=stats(id,r,s).hp;
    s.last=now;
    s.lastEvent=mode==='trial'?'Provação encerrada durante a ausência.':'Treinamento encerrado durante a ausência.';
    persist(id,s);
    return s;
   }
   const policy=content.offlinePolicy();
   s.activity.offlineUntil=now;
   s.lastOffline={seq:(s.lastOffline?.seq||0)+1,mode,zone:z,prof:prof||null,seconds:0,gold:0,kills:0,items:0,levels:0,mastery:0,resources:0,defeated:false,capped:elapsed>content.OFFLINE_MAX_MS,awaySeconds:Math.floor(elapsed/1000),maxHours:policy.maxHours,fullHours:policy.fullHours,efficiency:policy.efficiency};
  }
  if(elapsed>content.OFFLINE_MAX_MS)s.last=now-content.OFFLINE_MAX_MS-(elapsed%interval);
  const n=Math.min(120,Math.floor(Math.max(0,now-s.last)/interval));if(n<1)return s;
  const offlineSummary=s.activity.offlineUntil?s.lastOffline:null;
  const results=()=>({
   gold:row(id).gold,kills:s.kills,levels:s.level,mastery:s.skill,
   items:(s.analyzer||(!s.activity&&s.history[0]))?.items||0,resources:prof?s.prof[prof].total:0
  });
  const beforeOffline=offlineSummary?results():null;
  let simulated=0;
  const finishOfflineBatch=()=>{
   if(!simulated)return;
   const after=results();
   for(const k of Object.keys(beforeOffline))offlineSummary[k]+=Math.max(0,after[k]-beforeOffline[k]);
   offlineSummary.seconds+=simulated;
   offlineSummary.defeated=!s.activity&&!['gather','train','trial'].includes(mode);
   simulated=0;
  };
  // Retain unprocessed time; do not award or discard it twice.
  for(let j=0;j<n&&s.activity;j++){
   s.last+=interval;
   const offline=s.last<=s.activity.offlineUntil;
   if(offlineSummary){
    if(offline)simulated+=interval/1000;
    else finishOfflineBatch();
   }
   const awayMs=offlineSummary?(offlineSummary.seconds+simulated)*1000:0;
   const rewardMult=offline?content.offlineRewardMult(awayMs):1;
   if(mode==='gather'){const p=s.prof[prof],roll=content.gatherRoll(p,random),rar=roll.rarity;const amt=Math.max(rewardMult>=1?roll.amount:0,Math.round(roll.amount*rewardMult)),common=rewardMult>=1?roll.common:Math.round((roll.common||0)*rewardMult);if(amt)mat(s,prof+':'+z+':'+rar,amt);if(common)mat(s,prof+':'+z+':0',common);const node=p.total%18,amount=amt+common;p.total+=amount;s.lastGather={kind:prof,zone:z,rarity:rar,total:p.total,node,amount};const gxp=Math.max(rewardMult>=1?1:0,Math.round(craft.gatherXP(p.level,z)*rewardMult));p.xp+=gxp;const bonus=Math.min(.10,(s.legacy.craft||0)*.005);if(p.level<100&&bonus>0&&random()<bonus*rewardMult)p.xp++;while(p.level<100&&p.xp>=content.professionXpNeed(p)){p.xp-=content.professionXpNeed(p);p.level++;}if(p.level===100)p.xp=0;bumpDaily(s,clock(),'gather',amount);bumpContract(s,clock(),'gather',z,prof,amount);s.lastEvent='+'+amount+' recurso(s) · '+profs[prof];}
   else if(mode==='train'){if(s.skill<100){s.skillXp++;if(s.skillXp>=content.skillXpNeed(s.skill)){s.skillXp-=content.skillXpNeed(s.skill);s.skill++;}}if(s.skill>=100){s.skillXp=0;s.activity=null;s.hp=stats(id,r,s).hp;s.lastEvent='Maestria de combate dominada.';}else s.lastEvent='Treinamento · maestria '+s.skill;}else combatTick(id,r,s,{rewardMult});
   if(mode==='gather'||mode==='train')combat.elapsePotionCooldowns(s,interval/1000);
   combat.elapseElixirs(s,interval/1000);
   const analyzer=s.analyzer||(!s.activity&&s.history[0]);
   if(offline&&analyzer)analyzer.offlineSeconds=(analyzer.offlineSeconds||0)+interval/1000;
  }
  finishOfflineBatch();
  if(s.activity?.offlineUntil&&s.last+interval>s.activity.offlineUntil)delete s.activity.offlineUntil;
  if(!s.activity)s.last=Math.max(s.last,now);const after=stats(id,r,s);s.hp=Math.min(s.hp,after.hp);s.mana=Math.min(s.mana,after.mana);persist(id,s);return s;
 }
 function gatherCycle(s){
  const interval=content.professionInterval(s.prof[s.activity.prof]);
  const elapsed=s.activity.paused?0:Math.max(0,clock()-s.last);
  return {interval:interval/1000,remaining:Math.max(0,interval-elapsed)/1000};
 }
 function pending(s){return !!s.activity&&!s.activity.paused&&clock()-s.last>= (s.activity.mode==='gather'?content.professionInterval(s.prof[s.activity.prof]):1000);}
 function view(id,compact=false){const r=row(id);if(!r)return {character:null};const s=combat.normalize(JSON.parse(r.data));ensureSeason(s);const day=utcDayKey(clock());const dayFlip=s.dailies?.day!==day||s.contracts?.day!==day;ensureDailies(s,clock());ensureContracts(s,clock());if(dayFlip)persist(id,s);const refs=compact?null:presetRefs(s);return {character:{id:r.id,slot:r.slot,name:r.name,cls:r.cls,gold:r.gold,power:r.power,...s,enemyAppearance:combat.enemyAppearance(s.activity),gatherXpNeed:Object.fromEntries(Object.entries(s.prof).map(([kind,p])=>[kind,content.professionXpNeed(p)])),gatherCycle:s.activity?.mode==='gather'?gatherCycle(s):null,catchupSeconds:pending(s)?Math.floor(Math.max(0,clock()-s.last)/1000):0,offlinePolicy:content.offlinePolicy(),freeAttrs:freeAttrs(s),freeTalents:combat.freeTalents(s),activeTitle:earnedTitle(s)||meta.seasonTitleActive(s),petState:meta.petView(s),auraState:meta.auraView(s),vocationIdentity:combat.vocationIdentity[r.cls]||null,dailies:dailiesView(s,clock()),contracts:contractsView(s,clock()),legacyState:legacyView(s),season:seasonView(s),towerWeek:towerWeekView(s,clock()),guild:social.guildView(db,id,{onlineIds:new Set((presence.list()||[]).map(p=>p.id))}),party:social.partyView(id,cid=>db.prepare('SELECT name FROM characters WHERE id=?').get(cid)?.name,cid=>db.prepare('SELECT name,cls,level,power FROM characters WHERE id=?').get(cid)),partyInvite:social.partyInvitePending(r.name,clock(),cid=>db.prepare('SELECT name FROM characters WHERE id=?').get(cid)?.name),recipeDiscovery:social.recipeDiscoveryView(s),rareEventName:content.rareEvents[s.rareEvent?.k]??null,...(compact?{}:{titles:titleCatalogView(s),potionsCatalog:combat.consumables,potionRecipes:combat.potionRecipes,runeCatalog:equipment.runes,relicCatalog:equipment.relics,powerCatalog:content.powerCatalog,perkCatalog:content.perkCatalog,creatureCatalog:content.creatureCatalog,bestiaryState:content.bestiaryView(s),affixCatalog:combat.affixCatalog,servantRoles:combat.servantRoles,oathCatalog:combat.oathCatalog(r.cls,s),gatherGates:gates,gatherXP:Object.fromEntries(Object.entries(s.prof).map(([kind,p])=>[kind,gates.map((_,zone)=>craft.gatherXP(p.level,zone))])),professionResources:content.professionResources,materialResources:content.materialResources,professionTalents:content.professionTalents,professionOdds:Object.fromEntries(Object.entries(s.prof).map(([k,p])=>[k,content.professionOdds(p)])),materialQuotes:Object.fromEntries(Object.keys(s.materials).map(k=>[k,content.materialSale(k)])),talentTree:combat.catalog(r.cls,s),subclasses:combat.subclassNames(r.cls),subclassCards:subclassCards(r.cls,s.subclass),professionState:professionState(s),statsWithoutGear:stats(id,r,s,[])}),trialReady:combat.eligibleTrial(s),subclassRespecCost:subclassRespecCost(s),rotationCondCatalog:combat.rotationCondCatalog,nextCast:(()=>{const act=s.activity;if(!act?.enemy)return null;const isBoss=act.mode==='boss'||act.mode==='trial'||act.mode==='dungeon'&&act.wave===4;return combat.peekNextCast(r.cls,s,stats(id,r,s),act,!!isBoss);})(),craftXpNeed:craft.need(s.craft.level),xpNeed:content.xpNeed(s.level),skillXpNeed:content.skillXpNeed(s.skill),stats:stats(id,r,s)},...(compact?{}:{merchantSales:(s.merchant?.sales||[]).flatMap(sale=>{
  const item=db.prepare('SELECT * FROM items WHERE id=? AND owner=? AND spent=1 AND escrow=0').get(sale.id,id);
  return item?[{...item,data:equipment.itemData({...item,data:JSON.parse(item.data)}),npcValue:sale.price}]:[];
 }),vault:vault(id).map(({owner,...i})=>({...i,craftBaseAvailable:craftBaseAvailable(i,r.cls,refs),data:equipment.itemData(i),upgradeQuote:equipment.upgradeQuote(i),refineQuote:equipment.refineQuote(i),advancedQuotes:Object.fromEntries(['enchant','corrupt','awaken','addSocket','reroll'].map(k=>[k,equipment.advancedQuote(i,k)]))})),items:items(id).map(({owner,...i})=>({...i,craftBaseAvailable:craftBaseAvailable(i,r.cls,refs),merchantSaleAvailable:merchantEligible(i,refs),merchantRestriction:merchantRestriction(i,refs),data:equipment.itemData(i),npcValue:equipment.npcValue(i),upgradeQuote:equipment.upgradeQuote(i),refineQuote:equipment.refineQuote(i),advancedQuotes:Object.fromEntries(['enchant','corrupt','awaken','addSocket','reroll'].map(k=>[k,equipment.advancedQuote(i,k)]))}))})};}
 function state(id,compact=false){return tx(db,()=>{if(row(id))settle(id);return view(id,compact);});}
 function salvageItems(s,selected){
  const materials={},before=s.tradeXP.smith||0;
  for(const i of selected){
   const key='mob:'+i.tier+':'+i.rarity,stock=s.materials[key]||0;
   mat(s,key,1+(i.data.upgrade||0));
   materials[key]=(materials[key]||0)+s.materials[key]-stock;
   awardTradeXP(s,'smith');
  }
  s.lastSalvage={materials,xp:(s.tradeXP.smith||0)-before,count:selected.length,name:selected.length===1?selected[0].name:null};
 }
 const canChangeTalents=s=>!s.activity||['hunt','dungeon','boss'].includes(s.activity.mode);
 function action(id,p){tx(db,()=>settle(id));return tx(db,()=>{const {r,s}=get(id),a=p.action;if(pending(s))fail('Processando progresso offline. Tente novamente após a sincronização.',409);if(a==='stop'){const active=!!s.activity;s.activity=null;combat.clear(s);finishAnalysis(s,'Retorno à cidade');if(active){autoSell(id,s);s.hp=stats(id,r,s).hp;}s.last=Math.max(s.last,clock());}
  else if(a==='guildCreate'){if(s.activity)fail('Volte à cidade.');social.guildCreate(db,id,p.name,p.tag,clock(),fail);s.lastEvent='Guilda fundada · tag no nameplate.';}
  else if(a==='guildJoin'){if(s.activity)fail('Volte à cidade.');social.guildJoin(db,id,p.code,clock(),fail);s.lastEvent='Entrou na guilda.';}
  else if(a==='guildLeave'){if(s.activity)fail('Volte à cidade.');social.guildLeave(db,id,fail);s.lastEvent='Saiu da guilda.';}
  else if(a==='guildKick'){if(s.activity)fail('Volte à cidade.');const tid=p.key||p.itemId;const who=db.prepare('SELECT name FROM characters WHERE id=?').get(tid);social.guildKick(db,id,tid,fail);s.lastEvent='Expulso · '+(who?.name||'membro')+'.';}
  else if(a==='guildRegenCode'){if(s.activity)fail('Volte à cidade.');social.guildRegenCode(db,id,fail);s.lastEvent='Novo código de convite gerado.';}
  else if(a==='guildSetMotd'){if(s.activity)fail('Volte à cidade.');social.guildSetMotd(db,id,p.text??p.motd??'',fail);s.lastEvent='MotD da guilda atualizado.';}
  else if(a==='partyInvite'){if(s.activity)fail('Volte à cidade.');social.partyInvite(id,String(p.name||'').trim(),clock(),fail,n=>db.prepare('SELECT id,name FROM characters WHERE name=? COLLATE NOCASE').get(n));s.lastEvent='Convite de party enviado.';}
  else if(a==='partyAccept'){if(s.activity)fail('Volte à cidade.');social.partyAccept(id,r.name,clock(),fail);s.lastEvent='Entrou na party.';}
  else if(a==='partyDecline'){if(s.activity)fail('Volte à cidade.');if(!social.partyDecline(r.name))fail('Nenhum convite pendente.');s.lastEvent='Convite de party recusado.';}
  else if(a==='partyKick'){if(s.activity)fail('Volte à cidade.');social.partyKick(id,p.key||p.itemId,fail);s.lastEvent='Membro removido da party.';}
  else if(a==='partyLeave'){social.partyLeave(id);s.lastEvent='Saiu da party.';}
  else if(a==='dismissRecipeNew'){s.recipeNew={};s.lastEvent='Novas receitas vistas.';}
  else if(a==='pauseActivity'||a==='resumeActivity'){
   const paused=a==='pauseActivity';
   if(!s.activity||!!s.activity.paused===paused)fail('Atividade indisponível para essa ação.');
   if(paused)s.activity.paused=true;
   else delete s.activity.paused;
   s.last=Math.max(s.last,clock());
   s.lastEvent=paused?'Atividade pausada.':'Atividade retomada.';
  }
  else if(a==='resetAnalyzer'){
   if(!['hunt','boss','dungeon','trial'].includes(s.activity?.mode))fail('Inicie uma atividade de combate.');
   finishAnalysis(s,'Nova medição');
   beginAnalysis(s);
  }
  else if(a==='start'){const z=p.zone;if(!integer(z,0,9))fail('Região inválida.');if(s.activity)fail('Encerre a atividade atual antes de iniciar outra.');if(p.mode==='train'&&z===0&&s.skill<100){s.activity={mode:'train',z:0};s.lastEvent='Treinamento iniciado.';}else if(['hunt','dungeon','boss'].includes(p.mode)&&s.level>=1+z*10+({hunt:0,dungeon:4,boss:7}[p.mode])){const difficulty=p.difficulty??0,tower=p.tower??false;if(!integer(difficulty,0,4)||typeof tower!=='boolean'||p.mode!=='dungeon'&&(difficulty!==0||tower))fail('Dificuldade inválida.');if(p.mode==='dungeon'&&s.level<content.dungeonDifficultyGate(z,difficulty))fail('Nível insuficiente para esta dificuldade.');s.activity={mode:p.mode,z,wave:1,floorKills:0,...(p.mode==='dungeon'?{difficulty,tower,floor:1}:{})};applyRotationModePreset(s,p.mode);newEncounter(s);let rallyNote='';if(['dungeon','boss'].includes(p.mode)&&!tower){const rallied=rallyPartyIdle(id,s.activity);if(rallied)rallyNote=' · party +'+rallied;}s.lastEvent=(tower?'Torre Infinita':'Expedição')+' · '+content.difficultyNames[difficulty]+' · '+regions[z]+'.'+rallyNote;}else if(p.mode==='gather'&&Object.hasOwn(profs,p.prof)&&s.prof[p.prof].level>=gates[z])s.activity={mode:'gather',z,prof:p.prof};else fail('Requisito de região não atendido.');beginAnalysis(s);s.last=Math.max(s.last,clock());}
  else if(a==='servantRole'){if(s.activity||r.cls!=='necro'||!integer(p.index,0,s.subclass===0?1:0)||!Object.hasOwn(combat.servantRoles,p.key))fail('Invocação indisponível.');s.servantChoices[p.index]=p.key;}
  else if(a==='defensive'){if(typeof p.enabled!=='boolean')fail('Configuração inválida.');s.defensive=p.enabled;}
  else if(a==='brew'){
   const recipe=Object.hasOwn(combat.potionRecipes,p.key)?combat.potionRecipes[p.key]:null;
   if(s.activity||!recipe||!integer(p.count,1,99)||(s.potions[p.key]||0)+p.count>999||(s.materials['herb:0:0']||0)<recipe.herbs*p.count)fail('Requisitos de alquimia não atendidos.');
   social.discoverFromMaterial(s,'herb:0:0');
   debit(id,recipe.gold*p.count);
   s.materials['herb:0:0']-=recipe.herbs*p.count;
   s.potions[p.key]=(s.potions[p.key]||0)+p.count;
   awardTradeXP(s,'alch',recipe.xp,p.count);
   s.lastEvent='Poções preparadas.';
  }
  else if(a==='basicJewel'){if(s.activity||count(id)>=120||(s.materials['herb:0:0']||0)<3||(s.materials['mining:0:0']||0)<3)fail('Requisitos de joalheria não atendidos.');debit(id,30);s.materials['herb:0:0']-=3;s.materials['mining:0:0']-=3;const uid=issue(id,'ring',0,0,1,'craft',false,false,1);recordDrop(id,s,uid,1);awardTradeXP(s,'jewel');markLastCrafted(s,id,uid,true);s.lastEvent='Joia fabricada.';}
  else if(a==='claimTowerWeek'){if(s.activity)fail('Volte à cidade.');const tw=ensureTowerWeek(s,clock());if(tw.claimed)fail('Marco semanal já resgatado.');if((tw.best|0)<3)fail('Alcance o andar 3 da Torre nesta semana.');const bracket=social.towerBracketMeta(tw.bracket||social.towerBracketId(s.level||1));const reward=towerWeekReward(tw.best,bracket.id);tw.claimed=true;tw.bracket=bracket.id;credit(id,reward.gold);mat(s,'mob:0:0',reward.mats);bumpSeason(s,15);s.lastEvent='Torre · marco semanal · '+bracket.label+' · andar '+tw.best+' · +'+reward.gold+' ◈ +'+reward.mats+' mat.';}
  else if(a==='claimSeason'){if(s.activity)fail('Volte à cidade.');const se=ensureSeason(s);const m=seasonMilestones.find(x=>x.id===p.key);if(!m)fail('Marco inválido.');if(se.claims[m.id])fail('Marco já resgatado.');if(se.xp<m.need)fail('XP de temporada insuficiente.');se.claims[m.id]=true;credit(id,m.gold);for(const [k,n] of Object.entries(m.potions||{}))s.potions[k]=Math.min(999,(s.potions[k]||0)+n);for(const [k,n] of Object.entries(m.materials||{}))mat(s,k,n);meta.grantSeasonUnlocks(s,m);const st=stats(id,r,s);s.hp=Math.min(Math.max(s.hp,1),st.hp);s.mana=Math.min(s.mana,st.mana);s.lastEvent='Temporada · '+m.label+' · '+seasonRewardText(m);}
  else if(a==='claimDaily'){if(s.activity)fail('Volte à cidade.');const d=ensureDailies(s,clock());if(d.claimed)fail('Diárias já resgatadas.');if(d.quests.some(q=>(q.prog||0)<q.need))fail('Complete todos os objetivos diários.');const gold=d.quests.reduce((n,q)=>n+(q.reward||0),0);credit(id,gold);mat(s,'mob:0:0',3);d.claimed=true;bumpSeason(s,meta.DAILY_SEASON_BONUS);s.lastEvent='Diárias resgatadas · +'+gold+' ◈ · +3 fragmentos · +'+meta.DAILY_SEASON_BONUS+' XP temp.';}
  else if(a==='claimContracts'){if(s.activity)fail('Volte à cidade.');const d=ensureContracts(s,clock());if(d.claimed)fail('Contratos já resgatados.');if(d.quests.some(q=>(q.prog||0)<q.need))fail('Complete todos os contratos regionais.');const gold=d.quests.reduce((n,q)=>n+(q.reward||0),0);const season=d.quests.reduce((n,q)=>n+(q.season||0),0);credit(id,gold);mat(s,'mob:0:1',2);d.claimed=true;bumpSeason(s,season);s.lastEvent='Contratos resgatados · +'+gold+' ◈ · +'+season+' XP temporada';}
  else if(a==='equipPet'){if(s.activity)fail('Volte à cidade.');ensureSeason(s);if(p.key==='none'||p.key==null||p.key===''){s.pet=null;s.lastEvent='Pet recolhido.';}else{if(!meta.petCatalog[p.key]||!s.pets?.[p.key])fail('Pet não desbloqueado.');s.pet=p.key;const st=stats(id,r,s);s.hp=Math.min(st.hp,s.hp||st.hp);s.mana=Math.min(st.mana,s.mana||st.mana);s.lastEvent='Pet · '+meta.petCatalog[p.key].name+' · '+meta.petCatalog[p.key].buffText;}}
  else if(a==='equipAura'){if(s.activity)fail('Volte à cidade.');ensureSeason(s);if(p.key==='none'||p.key==null||p.key===''){s.aura=null;s.lastEvent='Aura removida.';}else{if(!meta.auraCatalog[p.key]||!s.auras?.[p.key])fail('Aura não desbloqueada.');s.aura=p.key;s.lastEvent='Aura · '+meta.auraCatalog[p.key].name;}}
  else if(a==='shareItem'){const i=items(id).find(x=>x.id===p.itemId&&!x.starter);if(!i)fail('Item indisponível.');const who=row(id);announce(db,()=>chat.pushLoot(who.name,chatItemPreview(i,{source:i.source||'hunt'}),chatAuthor(who)));s.lastEvent='Item compartilhado no chat de loot.';}
  else if(a==='lootRules'){if(s.activity||!integer(p.protect,0,5)||!integer(p.sell,-1,4)||!integer(p.notify,0,5)||p.sell>=p.protect)fail('Regras de loot inválidas. A venda deve ficar abaixo da proteção.');s.loot={protect:p.protect,sell:p.sell,notify:p.notify};}
  else if(['presetSave','presetLoad','presetDelete'].includes(a)){if(s.activity||!integer(p.index,1,3))fail('Perfil indisponível.');if(a==='presetSave'){s.presets[p.index]={level:s.level,subclass:s.subclass,attrs:{...s.attrs},talents:{...s.talents},equipment:Object.fromEntries(equippedItems(id).map(i=>[i.slot,i.id])),rotation:s.rotation,conditions:s.rotationConditions,autoPotion:{...s.autoPotion}};}else if(a==='presetDelete'){delete s.presets[p.index];}else{const q=s.presets[p.index];if(!q||q.subclass!==s.subclass)fail('Perfil incompatível com a subclasse.');const all=items(id),eq=Object.entries(q.equipment).map(([slot,uid])=>all.find(i=>i.id===uid&&i.slot===slot&&!i.escrow&&i.level<=s.level&&(!i.data.vocation||i.data.vocation===r.cls)));if(eq.some(i=>!i))fail('Retire os equipamentos do depósito antes de restaurar.');if(Object.values(q.attrs).some(n=>!Number.isInteger(n)||n<0)||Object.values(q.attrs).reduce((a,b)=>a+b,0)>freeAttrs({...s,attrs:{}})||Object.values(q.talents).reduce((a,b)=>a+b,0)>s.level-1)fail('Pontos incompatíveis.');const nodes=combat.tree(r.cls,s).flatMap(x=>x.nodes);if(Object.entries(q.talents).some(([id,n])=>{const t=nodes.find(x=>x.id===id);return !t||!integer(n,1,t.max)||s.level<t.level||t.req.some(k=>(q.talents[k]||0)<Math.min(2,nodes.find(x=>x.id===k)?.max||2));}))fail('Talentos incompatíveis.');const ac=Object.keys(s.attrs).some(k=>s.attrs[k]!==q.attrs[k]),tc=JSON.stringify(s.talents)!==JSON.stringify(q.talents);if(ac||tc)debit(id,(ac?100+25*(s.level-1):0)+(tc?100+50*s.level+25*Object.values(s.talents).reduce((a,b)=>a+b,0):0));s.attrs={...q.attrs};s.talents={...q.talents};s.rotation=q.rotation;s.rotationConditions=q.conditions;s.autoPotion={...q.autoPotion};s.cursor=0;combat.clear(s);db.prepare('UPDATE items SET equipped=0 WHERE owner=? AND equipped=1').run(id);for(const i of eq)db.prepare('UPDATE items SET equipped=1 WHERE id=? AND owner=? AND escrow=0 AND spent=0').run(i.id,id);const st=stats(id,r,s);s.hp=Math.min(s.hp,st.hp);s.mana=Math.min(s.mana,st.mana);s.lastEvent='Perfil restaurado.';}}
  else if(a==='rareCraft'){if(s.activity||!integer(p.zone,0,9)||!s.recipes[p.zone])fail('Receita bloqueada.');const z=p.zone,l=resolveCraftLevel(s,z),quality=2;if(l==null)fail('Nível ou maestria insuficientes para esta região.');const refs=presetRefs(s),base=z?stockGear(id).find(i=>i.id===p.baseId&&i.slot==='accessory'&&i.tier===z-1&&craftBaseAvailable(i,r.cls,refs)):null;if(z&&!base)fail('Selecione um amuleto livre do tier anterior (mochila ou depósito).');if(count(id)>=120&&!base)fail('Inventário cheio.');const req={['boss:'+z]:1,['mining:'+z+':2']:4},cost=150*(z+1);if(Object.entries(req).some(([k,n])=>(s.materials[k]||0)<n))fail('Materiais insuficientes.');debit(id,cost);for(const [k,n] of Object.entries(req))s.materials[k]-=n;bumpDaily(s,clock(),'craft');const ok=random()<craft.success(s.craft.level,l,quality,craftOpts(s));let refund=0,craftedUid=null;if(ok){if(base)db.prepare('UPDATE items SET spent=1 WHERE id=? AND owner=?').run(base.id,id);craftedUid=issue(id,'accessory',z,0,3,'craft',false,false,l,quality);recordDrop(id,s,craftedUid,3);awardTradeXP(s,'jewel',35);}else{refund=craft.failRefund(cost,quality);if(refund)credit(id,refund);}markLastCrafted(s,id,craftedUid,ok);recordCraftResult(s,l,ok,'Joia épica fabricada · Nv. '+l+'.',refund?' · Recuperou '+refund+' ◈':'');}
  else if(a==='oath'){if(s.activity||!integer(p.index,0,2)||!integer(p.choice,0,1)||!combat.oathGate(s,p.index))fail('Juramento bloqueado.');const old=s.oaths[p.index];if(old===p.choice)fail('Juramento já selecionado.');if(old!==undefined)debit(id,150+[30,60,90][p.index]*10);s.oaths[p.index]=p.choice;}
  else if(a==='energyProfile'){if(!['auto','boss','hurt'].includes(p.key))fail('Perfil inválido.');s.energyProfile=p.key;}
  else if(['professionTalent','professionTool','professionSpec'].includes(a)){if(s.activity||!Object.hasOwn(profs,p.prof))fail('Serviço indisponível.');const t=s.prof[p.prof];if(a==='professionTalent'){const n=Object.hasOwn(content.professionTalents,p.key)?content.professionTalents[p.key]:null,used=Object.values(t.talents).reduce((a,b)=>a+b,0);if(!n||t.level<n.level||used>=t.level-1||(t.talents[p.key]||0)>=n.max)fail('Talento bloqueado.');t.talents[p.key]=(t.talents[p.key]||0)+1;}else if(a==='professionTool'){if(t.tool>=3||(s.materials['mining:0:0']||0)<5)fail('Ferramenta bloqueada ou materiais insuficientes.');debit(id,100);s.materials['mining:0:0']-=5;t.tool++;}else{if(t.level<15||!['yield','quality'].includes(p.key)||t.spec===p.key)fail('Especialização bloqueada.');if(t.spec)debit(id,120+t.level*8);t.spec=p.key;}}
  else if(a==='trainSkinning'){
   if(s.activity||s.skinRank>=6||s.skinXP<(s.skinRank+1)*50)fail('Especialização de esfolamento bloqueada.');
   s.skinRank++;
   s.lastEvent='Esfolamento · grau '+s.skinRank+'/6.';
  }
  else if(a==='legacy'){if(s.activity||s.level<100||!['power','survive','fortune','craft'].includes(p.key))fail('Legado bloqueado.');const spent=Object.values(s.legacy).reduce((a,b)=>a+b,0);if(spent>=Math.floor(Math.sqrt(s.legacyXP/100))||(s.legacy[p.key]||0)>=LEGACY_AXIS_CAP)fail('Sem pontos de legado.');s.legacy[p.key]=(s.legacy[p.key]||0)+1;}
  else if(a==='resolveEvent'){const ev=s.rareEvent;if(!ev)fail('Nenhum evento pendente.');if(ev.k===1||ev.k===4){credit(id,12*(ev.z+1));s.hp=stats(id,r,s).hp;}else if(ev.k===0)credit(id,5*(ev.z+1));else mat(s,'mob:'+ev.z+':1',2);s.rareEvent=null;s.lastEvent=(content.rareEvents[ev.k]??'Evento raro')+' · evento resolvido.';}
  else if(a==='trackCreature'){if(p.key!==null&&!content.creatureCatalog.some(k=>k.key===p.key))fail('Criatura inválida.');s.trackCreature=p.key;}
  else if(a==='rotation'){if(s.activity&&!['hunt','dungeon','boss'].includes(s.activity.mode))fail('Volte à cidade ou pause coleta/treino.');const allowed=new Set(Object.keys(combat.rotationCondCatalog));const ids=p.ids,learned=new Set(combat.learnedSkills(r.cls,s).map(k=>k.id));if(ids!==null&&(!Array.isArray(ids)||ids.length>6||new Set(ids).size!==ids.length||ids.some(k=>typeof k!=='string'||!learned.has(k))))fail('Rotação inválida.');const conditions=p.conditions??{};if(!conditions||typeof conditions!=='object'||Array.isArray(conditions)||Object.entries(conditions).some(([k,v])=>!(ids||[]).includes(k)||!allowed.has(v)))fail('Condições inválidas.');if(p.loadMode&&['hunt','dungeon','boss'].includes(p.loadMode)){const preset=s.rotationModes?.[p.loadMode];if(!preset)fail('Preset de modo não salvo.');s.rotation=preset.ids??null;s.rotationConditions=preset.conditions&&typeof preset.conditions==='object'?{...preset.conditions}:{};s.cursor=0;s.lastEvent='Rotação · preset '+(p.loadMode==='hunt'?'caça':p.loadMode)+' carregado.';}else{s.rotation=ids;s.rotationConditions=conditions;s.cursor=0;if(p.saveMode&&['hunt','dungeon','boss'].includes(p.saveMode)){s.rotationModes??={hunt:null,dungeon:null,boss:null};s.rotationModes[p.saveMode]={ids,conditions:{...conditions}};s.lastEvent='Rotação · preset '+(p.saveMode==='hunt'?'caça':p.saveMode)+' salvo no servidor.';}}}
  else if(a==='resetAttrs'){if(s.activity)fail('Volte à cidade.');if(!Object.values(s.attrs).some(n=>n>0))fail('Sem pontos investidos.');debit(id,100+25*(s.level-1));for(const k of Object.keys(s.attrs))s.attrs[k]=0;}
  else if(a==='deposit'||a==='withdraw'){if(s.activity)fail('Volte à cidade.');const store=a==='deposit'?items(id):vault(id),i=store.find(x=>x.id===p.itemId&&!x.escrow&&!x.equipped&&!x.starter);if(!i)fail('Item indisponível.');if(a==='deposit'&&vault(id).length>=500)fail('Depósito cheio.');if(a==='withdraw'&&count(id)>=120)fail('Inventário cheio.');i.data.vault=a==='deposit';db.prepare('UPDATE items SET data=? WHERE id=? AND owner=? AND escrow=0 AND spent=0 AND equipped=0').run(JSON.stringify(i.data),i.id,id);s.lastEvent=a==='deposit'?'Item depositado.':'Item retirado.';}
  else if(a==='depositAll'||a==='withdrawAll'){if(s.activity)fail('Volte à cidade.');const depositing=a==='depositAll';const store=depositing?items(id).filter(x=>!x.escrow&&!x.equipped&&!x.starter):vault(id);let moved=0;for(const i of store){if(depositing&&vault(id).length>=500)break;if(!depositing&&count(id)>=120)break;i.data.vault=depositing;db.prepare('UPDATE items SET data=? WHERE id=? AND owner=? AND escrow=0 AND spent=0 AND equipped=0').run(JSON.stringify(i.data),i.id,id);moved++;}if(!moved)fail(depositing?'Nada para depositar.':'Nada para retirar.');s.lastEvent=(depositing?'Depositados ':'Retirados ')+moved+' item'+(moved===1?'':'s')+'.';}
  else if(a==='lockItem'){const i=items(id).find(x=>x.id===p.itemId&&!x.escrow&&!x.starter);if(!i||typeof p.locked!=='boolean')fail('Item indisponível.');i.data.locked=p.locked;db.prepare('UPDATE items SET data=? WHERE id=? AND owner=? AND escrow=0 AND spent=0').run(JSON.stringify(i.data),i.id,id);}
  else if(a==='openMerchant'){if(s.activity)fail('Volte à cidade.');s.merchant={id:randomUUID(),sales:[]};}
  else if(a==='closeMerchant'){if(s.merchant?.id===p.merchantId)delete s.merchant;}
  else if(a==='merchantBatch'){
   if(s.activity||!s.merchant||s.merchant.id!==p.merchantId)fail('Reabra a janela da mercadora.');
   const sell=p.operation==='sell';
   if(!sell&&p.operation!=='salvage')fail('Operação inválida.');
   const ids=p.itemIds;
   if(!Array.isArray(ids)||!integer(ids.length,1,120)||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length)fail('Seleção inválida.');
   const stock=items(id),refs=presetRefs(s),byId=new Map(stock.map(item=>[item.id,item]));
   const selected=ids.map(key=>byId.get(key));
   if(selected.some(i=>!merchantEligible(i,refs)||!sell&&i.starter))fail('Seleção inclui equipamento indisponível ou protegido.');
   const equipped=new Map(stock.filter(i=>i.equipped).map(i=>[i.slot,i.power]));
   if(p.confirm!==true&&selected.some(i=>i.rarity>=3||equipped.has(i.slot)&&i.power>equipped.get(i.slot)))fail('Confirme a operação com equipamentos valiosos.');
   if(sell){
    const sales=selected.map(i=>({id:i.id,price:equipment.npcValue(i)})),total=sales.reduce((sum,i)=>sum+i.price,0);
    if(row(id).gold+total>MAX)fail('Carteira cheia.');
    credit(id,total);
    s.merchant.sales=[...s.merchant.sales,...sales].slice(-120);
    s.lastEvent=selected.length+' equipamentos vendidos por '+total+' ouro.';
   }else{
    salvageItems(s,selected);
    s.lastEvent=selected.length+' equipamentos desmantelados.';
   }
   const consume=db.prepare('UPDATE items SET spent=1,equipped=0 WHERE id=? AND owner=? AND escrow=0 AND spent=0');
   for(const i of selected)consume.run(i.id,id);
   const after=stats(id,r,s);
   s.hp=Math.min(s.hp,after.hp);s.mana=Math.min(s.mana,after.mana);
  }
  else if(a==='sellItem'||a==='salvage'||a==='buybackItem'){
   if(s.activity)fail('Volte à cidade.');
   const merchant=s.merchant?.id===p.merchantId?s.merchant:null;
   if(a!=='salvage'&&!merchant)fail('Reabra a janela da mercadora.');
   if(a==='buybackItem'){
    const sale=merchant.sales.find(entry=>entry.id===p.itemId);
    if(!sale||count(id)>=120)fail('Item indisponível ou inventário cheio.');
    debit(id,sale.price);
    const restored=db.prepare('UPDATE items SET spent=0 WHERE id=? AND owner=? AND spent=1 AND escrow=0').run(sale.id,id);
    if(!restored.changes)fail('Item indisponível.');
    merchant.sales=merchant.sales.filter(entry=>entry!==sale);
    s.lastEvent='Equipamento recomprado.';
   }else{
    const refs=presetRefs(s);
    const i=items(id).find(x=>x.id===p.itemId&&merchantEligible(x,refs)&&(a==='sellItem'||!x.starter));
    if(!i||p.confirm!==true)fail('Item indisponível, protegido ou sem confirmação.');
    if(a==='sellItem'){
     const price=equipment.npcValue(i);
     if(row(id).gold+price>MAX)fail('Carteira cheia.');
     credit(id,price);
     merchant.sales=[...merchant.sales.slice(-119),{id:i.id,price}];
     s.lastEvent='Item vendido por '+price+' ouro.';
    }else{
     salvageItems(s,[i]);s.lastEvent='Equipamento desmantelado.';
    }
    db.prepare('UPDATE items SET spent=1,equipped=0 WHERE id=? AND owner=? AND escrow=0').run(i.id,id);
    const after=stats(id,r,s);
    s.hp=Math.min(s.hp,after.hp);s.mana=Math.min(s.mana,after.mana);
   }
  }
  else if(a==='sellMaterial'){if(s.activity)fail('Volte à cidade.');const price=content.materialSale(p.key),n=p.count;if(!price||!integer(n,1,9999)||n>(s.materials[p.key]||0))fail('Material ou quantidade inválida.');if(row(id).gold+price*n>MAX)fail('Carteira cheia.');s.materials[p.key]-=n;credit(id,price*n);s.lastEvent='Materiais vendidos por '+price*n+' ouro.';}
  else if(a==='buyRune'){if(s.activity)fail('Volte à cidade.');const rune=Object.hasOwn(equipment.runes,p.key)?equipment.runes[p.key]:null;if(!rune||!integer(p.count,1,99)||(s.runeStock[p.key]||0)+p.count>999)fail('Runa ou quantidade inválida.');debit(id,rune.price*p.count);s.runeStock[p.key]=(s.runeStock[p.key]||0)+p.count;s.lastEvent='Runas compradas.';}
  else if(['enchant','corrupt','awaken','addSocket','reroll'].includes(a)){if(s.activity)fail('Volte à cidade.');const i=stockGear(id).find(i=>i.id===p.itemId&&!i.escrow&&!i.starter);if(!i)fail('Equipamento indisponível.');const d=equipment.itemData(i),q=equipment.advancedQuote(i,a);if(!q.allowed)fail('Serviço bloqueado.');if(a==='enchant'&&!equipment.elements.includes(p.element))fail('Elemento inválido.');if(a==='corrupt'&&p.confirm!==true)fail('Confirme a corrupção irreversível.');if(Object.entries(q.req).some(([k,v])=>(s.materials[k]||0)<v))fail('Materiais insuficientes.');debit(id,q.cost);for(const [k,v] of Object.entries(q.req))s.materials[k]-=v;if(a==='enchant'){d.enchant=p.element;awardTradeXP(s,'enchant');if(['ring','accessory'].includes(i.slot))awardTradeXP(s,'jewel');}else if(a==='corrupt')d.corrupt=['power','ward','scar'][Math.floor(random()*3)];else if(a==='awaken')d.awake=true;else if(a==='reroll'){d.rerollBase??={...d.baseMods};const key=Object.keys(d.rerollBase).at(-1);d.baseMods[key]=Math.max(1,Math.round(d.rerollBase[key]*(.85+random()*.30)));}else d.sockets++;if(a!=='enchant')awardTradeXP(s,'smith');db.prepare('UPDATE items SET data=? WHERE id=? AND owner=? AND escrow=0 AND spent=0').run(JSON.stringify(equipment.rebuild({...i,data:d})),i.id,id);s.lastEvent=a==='corrupt'?'Corrupção: '+({power:'Poder',ward:'Proteção',scar:'Cicatriz sem bônus'}[d.corrupt]):'Equipamento atualizado.';}
  else if(['upgrade','refine','socketRune','removeRune'].includes(a)){if(s.activity)fail('Volte à cidade.');const i=stockGear(id).find(i=>i.id===p.itemId&&!i.escrow&&!i.starter);if(!i)fail('Equipamento indisponível.');const d=equipment.itemData(i);if(a==='upgrade'||a==='refine'){const q=a==='upgrade'?equipment.upgradeQuote(i):equipment.refineQuote(i);if(!q.allowed)fail('Melhoria bloqueada.');if(Object.entries(q.req).some(([k,v])=>(s.materials[k]||0)<v))fail('Materiais insuficientes.');debit(id,q.cost);for(const [k,v] of Object.entries(q.req))s.materials[k]-=v;d[a]++;awardTradeXP(s,'smith');}else if(a==='socketRune'){const rune=Object.hasOwn(equipment.runes,p.rune)?equipment.runes[p.rune]:null;if(!rune||rune.slot!==i.slot||d.runes.length>=d.sockets||!(s.runeStock[p.rune]>0))fail('Runa ou encaixe indisponível.');debit(id,25);s.runeStock[p.rune]--;d.runes.push(p.rune);}else{if(!integer(p.index,0,d.runes.length-1))fail('Encaixe inválido.');d.runes.splice(p.index,1);}const result=equipment.rebuild({...i,data:d});db.prepare('UPDATE items SET data=? WHERE id=? AND owner=? AND escrow=0 AND spent=0').run(JSON.stringify(result),i.id,id);s.lastEvent='Equipamento atualizado.';}
  else if(a==='buyPotion'){if(s.activity||!Object.hasOwn(combat.consumables,p.key)||!integer(p.count??1,1,99))fail('Compra inválida.');const n=p.count??1,stock=s.potions[p.key]||0;if(stock+n>999)fail('Limite de poções.');debit(id,combat.consumables[p.key].price*n);s.potions[p.key]=stock+n;}
  else if(a==='usePotion'){if(!combat.usePotion(s,stats(id,r,s),p.key))fail('Poção indisponível ou em recarga.');}
  else if(a==='autoPotion'){if(!['hp','mp'].includes(p.key)||!integer(p.threshold,0,95))fail('Configuração inválida.');if(p.potion!==undefined){if(!Object.hasOwn(combat.potions,p.potion)||combat.potions[p.potion].kind!==p.key)fail('Poção incompatível.');s.autoPotion[p.key+'Key']=p.potion;}if(typeof p.fallback==='boolean')s.autoPotion[p.key+'Fallback']=p.fallback;s.autoPotion[p.key]=p.threshold;}
  else if(a==='title'){if(s.activity)fail('Volte à cidade.');if(p.key==='none')s.title=null;else{const t=titles.find(t=>t.id===p.key);if(!t||titleProgress(s,t)<t.goal)fail('Título ainda não conquistado.');s.title=t.id;if(t.reward&&!s.titleClaims[t.id]){s.titleClaims[t.id]=true;if(t.reward.gold)credit(id,t.reward.gold);for(const [k,n] of Object.entries(t.reward.potions||{}))s.potions[k]=Math.min(999,(s.potions[k]||0)+n);for(const [k,n] of Object.entries(t.reward.materials||{}))mat(s,k,n);}}const st=stats(id,r,s);s.hp=Math.min(s.hp,st.hp);s.mana=Math.min(s.mana,st.mana);s.lastEvent=s.title?'Título equipado: '+earnedTitle(s).name:'Título removido.';}
  else if(a==='skillForm'){if(!canChangeTalents(s)||!Object.hasOwn(s.talents,p.key)||!s.talents[p.key]||!combat.skill(r.cls,s,p.key)||!(s.casts[p.key]>=30)||!['power','flow'].includes(p.form))fail('Especialização bloqueada.');if(s.forms[p.key]!==p.form){if(s.forms[p.key])debit(id,60+s.level*3);s.forms[p.key]=p.form;}}
  else if(a==='talent'){if(!canChangeTalents(s))fail('Talentos indisponíveis nesta atividade.');const qty=p.points===undefined?1:p.points;if(!integer(qty,1,3))fail('Quantidade de pontos inválida.');for(let i=0;i<qty;i++){if(!combat.canLearn(r.cls,s,p.key))fail('Talento bloqueado ou sem pontos.');s.talents[p.key]=(s.talents[p.key]||0)+1;}}
  else if(a==='resetTalents'){if(!canChangeTalents(s))fail('Talentos indisponíveis nesta atividade.');const n=Object.values(s.talents).reduce((a,b)=>a+b,0);if(!n)fail('Sem pontos investidos.');debit(id,100+50*s.level+25*n);s.talents={};s.rotation=null;s.rotationConditions={};s.cursor=0;combat.clear(s);}
  else if(a==='trial'){if(s.activity||!combat.eligibleTrial(s)||!integer(p.index,0,2))fail('Provação bloqueada.');s.clsForTrial=r.cls;s.activity={mode:'trial',z:1,wave:1,trial:p.index};newEncounter(s);s.last=Math.max(s.last,clock());}
  else if(a==='subclassRespec'){
   if(s.activity)fail('Volte à cidade.');
   if(s.subclass==null||!integer(p.index,0,2))fail('Caminho indisponível.');
   if(p.index===s.subclass)fail('Já está neste caminho.');
   const free=(s.subclassRespecFree|0)>0,cost=subclassRespecCost(s);
   if(!free)debit(id,cost);
   else s.subclassRespecFree=Math.max(0,(s.subclassRespecFree|0)-1);
   s.subclass=p.index;
   // Oaths are path-bound; clear on respec so the player recommits.
   s.oaths={};
   const st=stats(id,r,s);s.hp=Math.min(s.hp,st.hp);s.mana=Math.min(s.mana,st.mana);
   s.lastEvent=free?'Caminho alterado · troca gratuita restante: '+(s.subclassRespecFree|0)+'.':'Caminho alterado · −'+cost+' ◈.';
  }
  else if(a==='attribute'){if(s.activity)fail('Volte à cidade.');const k=p.key,n=p.points??1;if(!Object.hasOwn(s.attrs,k)||!integer(n,1,freeAttrs(s)))fail('Pontos de atributo insuficientes.');s.attrs[k]+=n;}
  else if(a==='equip'){if(s.activity&&!['hunt','dungeon','boss'].includes(s.activity.mode))fail('Equipamento indisponível nesta atividade.');const i=items(id).find(i=>i.id===p.itemId&&!i.escrow);if(!i||i.level>s.level||i.data.vocation&&i.data.vocation!==r.cls)fail('Item indisponível, vocação ou nível incompatível.');db.prepare('UPDATE items SET equipped=0 WHERE owner=? AND slot=? AND equipped=1').run(id,i.slot);db.prepare('UPDATE items SET equipped=1 WHERE id=?').run(i.id);const after=stats(id,r,s);s.hp=Math.min(s.hp,after.hp);s.mana=Math.min(s.mana,after.mana);}
  else if(a==='unequip'){if(s.activity)fail('Pare a atividade.');db.prepare('UPDATE items SET equipped=0 WHERE id=? AND owner=? AND equipped=1').run(p.itemId,id);}
  else if(a==='craft'){if(s.activity)fail('Volte à cidade.');const z=p.zone,slot=p.slot;if(!integer(z,0,9)||!Object.hasOwn(slots,slot))fail('Requisitos de fabricação não atendidos.');
   const l=resolveCraftLevel(s,z);if(l==null)fail('Nível ou maestria insuficientes para esta região.');
   let q;try{q=content.recipe(slot,z,p.grades||{});}catch{fail('Qualidade inválida.');}
   const refs=presetRefs(s),base=z?stockGear(id).find(i=>i.id===p.baseId&&i.tier===z-1&&i.slot===slot&&craftBaseAvailable(i,r.cls,refs)):null;
   if(z&&!base)fail('Selecione peça anterior livre (mochila ou depósito).');if(count(id)>=120&&!base)fail('Inventário cheio.');if(Object.entries(q.req).some(([k,v])=>(s.materials[k]||0)<v))fail('Materiais insuficientes.');
   debit(id,q.cost);for(const [k,v] of Object.entries(q.req))s.materials[k]-=v;
   bumpDaily(s,clock(),'craft');const ok=random()<craft.success(s.craft.level,l,q.quality,craftOpts(s));let refund=0,craftedUid=null;
   if(ok){if(base)db.prepare('UPDATE items SET spent=1 WHERE id=?').run(base.id);const rar=content.rollOdds(q.odds,random);craftedUid=issue(id,slot,z,0,rar,'craft',false,false,l,q.quality);recordDrop(id,s,craftedUid,rar);awardTradeXP(s,'smith',12+Math.round(q.quality*4));}
   else{refund=craft.failRefund(q.cost,q.quality);if(refund)credit(id,refund);}
   markLastCrafted(s,id,craftedUid,ok);
   recordCraftResult(s,l,ok,'Fabricação concluída · '+q.qualityLabel+' · Nv. '+l+'.',refund?' · Recuperou '+refund+' ◈':'');
  }
  else fail('Ação não reconhecida.');
  if(['talent','resetTalents','skillForm'].includes(a)){
   const after=stats(id,r,s);
   s.hp=Math.min(s.hp,after.hp);s.mana=Math.min(s.mana,after.mana);
  }
  persist(id,s);return view(id);
 });}
 const cancellationDelay=30*60*1000;
 const listingSQL='SELECT l.id,l.item AS itemId,l.seller,l.price,l.bps,l.burn,l.price-l.burn AS net,l.status,l.created,l.listing_fee AS listingFee,i.name,i.slot,i.tier,i.level,i.rarity,i.source,i.power,i.data AS itemData,c.name AS sellerName FROM listings l JOIN items i ON i.id=l.item JOIN characters c ON c.account=l.seller';
 const listing=id=>db.prepare(listingSQL+' WHERE l.id=?').get(id);
 function marketListingRow(row,extra={}){const data=JSON.parse(row.itemData);const item={...row,data,itemData:undefined};return {...item,npcValue:equipment.npcValue(item),...extra};}
 function market(id){return tx(db,()=>{const refs=presetRefs(settle(id));return {serverNow:clock(),gold:row(id).gold,items:items(id).filter(i=>!i.starter&&merchantEligible(i,refs)).map(({owner,...i})=>({...i,listingFee:i.level,npcValue:i.npcValue??equipment.npcValue(i),fairHint:Math.max(2,Math.round((i.npcValue??equipment.npcValue(i))*2))})),offers:db.prepare(listingSQL+" WHERE l.status='open' ORDER BY l.created DESC LIMIT 200").all().map(({seller,...i})=>marketListingRow(i,{own:seller===id})),mine:db.prepare(listingSQL+' WHERE l.seller=? ORDER BY l.created DESC LIMIT 100').all(id).map(({seller,...i})=>marketListingRow(i,{cancelAt:i.created+cancellationDelay})),totals:db.prepare('SELECT count(*) sales,coalesce(sum(burn),0) burned FROM ledger').get()};});}
 function trade(id,p){tx(db,()=>settle(id));return tx(db,()=>{if(pending(get(id).s))fail('Processando progresso offline. Tente novamente após a sincronização.',409);if(p.action==='list'){const i=items(id).find(i=>i.id===p.itemId&&!i.starter&&!i.equipped&&!i.escrow&&!i.data.locked&&!presetRefs(get(id).s).has(i.id));if(!i)fail('Item indisponível.',409);if(db.prepare("SELECT count(*) n FROM listings WHERE seller=? AND status='open'").get(id).n>=30)fail('Limite de 30 anúncios.');const q=quote(i,p.price),uid=randomUUID(),fee=i.level;debit(id,fee);db.prepare('UPDATE items SET escrow=1 WHERE id=?').run(i.id);db.prepare("INSERT INTO listings(id,item,seller,price,bps,burn,status,created,listing_fee) VALUES(?,?,?,?,?,?,'open',?,?)").run(uid,i.id,id,q.price,q.bps,q.burn,clock(),fee);const who=row(id);announce(db,()=>chat.pushMarket(who.name,chatItemPreview(i,{price:q.price}),chatAuthor(who)));return {ok:true,id:uid,listingFee:fee};}
  const l=listing(p.id);if(!l||l.status!=='open')fail('Anúncio indisponível.',409);const i=db.prepare('SELECT * FROM items WHERE id=?').get(l.itemId);if(!i||i.owner!==l.seller||!i.escrow||i.spent)fail('Custódia inválida.',409);
  if(p.action==='cancel'){if(l.seller!==id)fail('Anúncio de outro jogador.',403);if(clock()<l.created+cancellationDelay)fail('Aguarde 30 minutos desde a publicação para cancelar.',409);db.prepare("UPDATE listings SET status='cancelled',closed=? WHERE id=?").run(clock(),l.id);db.prepare('UPDATE items SET escrow=0 WHERE id=?').run(i.id);return {ok:true};}
  if(p.action!=='buy'||l.seller===id||l.price!==p.price)fail('Compra inválida.',409);if(count(id)>=120)fail('Inventário cheio.');if(row(l.seller).gold+l.net>MAX)fail('Carteira do vendedor cheia.');debit(id,l.price);credit(l.seller,l.net);db.prepare('UPDATE items SET owner=?,escrow=0 WHERE id=?').run(id,i.id);db.prepare("UPDATE listings SET status='sold',buyer=?,closed=? WHERE id=?").run(id,clock(),l.id);db.prepare('INSERT INTO ledger VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),l.id,id,l.seller,l.price,l.burn,l.net,clock());return {ok:true,burn:l.burn,net:l.net};
 });}
 function ranking(category='level',page=0,{cls=null,selfName=null,bracket=null}={}){
  if(!Object.hasOwn(rankingColumns,category)||!integer(page,0,1000))fail('Ranking inválido.');
  const vocations=Object.freeze(['war','ranger','mage','cleric','necro']);
  const filterCls=cls&&vocations.includes(cls)?cls:null;
  const col=rankingColumns[category];
  const tie=category==='level'?'xp DESC, namekey ASC':'namekey ASC';
  const bracketCats=category==='tower'||category==='towerWeek';
  const br=bracketCats&&social.TOWER_BRACKETS.some(b=>b.id===bracket)?social.towerBracketMeta(bracket):null;
  const clauses=[];
  const baseArgs=[];
  if(filterCls){clauses.push('cls=?');baseArgs.push(filterCls);}
  if(br){
   if(category==='towerWeek'){clauses.push("coalesce(json_extract(data,'$.towerWeek.bracket'),'')=?");baseArgs.push(br.id);}
   else{clauses.push('level BETWEEN ? AND ?');baseArgs.push(br.min,br.max===999?1000:br.max);}
  }
  const where=clauses.length?' WHERE '+clauses.join(' AND '):'';
  const rows=db.prepare('SELECT name,cls,level,'+col+' AS score FROM characters'+where+' ORDER BY '+col+' DESC, '+tie+' LIMIT 50 OFFSET ?').all(...baseArgs,page*50).map((r,i)=>({rank:page*50+i+1,...r,you:!!selfName&&r.name===selfName}));
  let self=null;
  if(selfName&&typeof selfName==='string'){
   const meArgs=[selfName,...baseArgs];
   const me=db.prepare('SELECT name,cls,level,'+col+' AS score'+(category==='level'?',xp':'')+',namekey FROM characters WHERE name=?'+(clauses.length?' AND '+clauses.join(' AND '):'')).get(...meArgs);
   if(me){
    const aboveArgs=[...baseArgs,me.score,me.score];
    const above=category==='level'
     ?db.prepare('SELECT count(*) n FROM characters'+(where?where+' AND':' WHERE')+' ('+col+'>? OR ('+col+'=? AND (xp>? OR (xp=? AND namekey<?))))').get(...aboveArgs,me.xp,me.xp,me.namekey).n
     :db.prepare('SELECT count(*) n FROM characters'+(where?where+' AND':' WHERE')+' ('+col+'>? OR ('+col+'=? AND namekey<?))').get(...aboveArgs,me.namekey).n;
    self={rank:above+1,name:me.name,cls:me.cls,level:me.level,score:me.score,you:true,onPage:rows.some(r=>r.name===me.name)};
   }
  }
  return {category,page,cls:filterCls,bracket:br?.id||null,brackets:bracketCats?social.TOWER_BRACKETS.map(b=>({id:b.id,label:b.label})):null,rows,self};
 }
 let cursor='';function tickBatch(limit=10,budgetMs=Infinity){const rows=db.prepare("SELECT id FROM characters WHERE id>? AND json_extract(data,'$.activity') IS NOT NULL AND json_extract(data,'$.activity.paused') IS NULL ORDER BY id LIMIT ?").all(cursor,limit),start=performance.now();let processed=0;for(const r of rows){if(processed&&performance.now()-start>=budgetMs)break;tx(db,()=>settle(r.id));cursor=r.id;processed++;}if(processed===rows.length&&rows.length<limit)cursor='';return processed;}
 function craftQuote(id,p){
  if(!row(id))fail('Personagem não encontrado.',404);
  const {r,s}=get(id),{zone,slot}=p;
  if(!integer(zone,0,9)||!Object.hasOwn(slots,slot))fail('Receita inválida.');
  const {lo:levelMin,hi:levelMax}=craftLevelBand(zone);
  const resolved=resolveCraftLevel(s,zone);
  const level=resolved??levelMin;
  const rare=p.kind==='rare';
  if(rare&&(slot!=='accessory'||!s.recipes[zone]))fail('Receita bloqueada.');
  let quote;
  try{
   quote=rare?{req:{['boss:'+zone]:1,['mining:'+zone+':2']:4},cost:150*(zone+1),quality:2,qualityLabel:content.qualityNames[2],parts:[['boss',1],['mining',4]],odds:[0,0,0,100,0],primary:'mining',secondary:null}:content.recipe(slot,zone,p.grades);
  }catch{fail('Qualidade inválida.');}
  const inventory=items(id),gear=stockGear(id),refs=presetRefs(s);
  const base=zone>0&&gear.some(i=>i.id===p.baseId&&i.slot===slot&&i.tier===zone-1&&craftBaseAvailable(i,r.cls,refs));
  const opts=craftOpts(s);
  const chance=craft.success(s.craft.level,level,quote.quality,opts);
  const refund=craft.failRefund(quote.cost,quote.quality);
  const checks=[
   {label:'Vespera',ok:!s.activity},
   {label:'Faixa da região',ok:resolved!=null,value:'Nv. '+levelMin+'–'+levelMax},
   {label:'Nível do personagem',ok:s.level>=levelMin,value:s.level+' / '+levelMin},
   {label:'Maestria de fabricação',ok:s.craft.level>=levelMin,value:s.craft.level+' / '+levelMin},
   {label:'Materiais',ok:Object.entries(quote.req).every(([k,n])=>(s.materials[k]||0)>=n)},
   {label:'Ouro',ok:r.gold>=quote.cost,value:r.gold+' / '+quote.cost},
   {label:'Espaço no inventário',ok:inventory.length<120||base,value:inventory.length+' / 120'},
   {label:'Peça base',ok:zone===0||base,value:zone===0?'Dispensada':'Mochila ou depósito'}
  ];
  const stock={};
  for(const key of Object.keys(quote.req)){
   const [kind,z,grade]=key.split(':');
   const keys=!rare&&grade!==undefined?Array.from({length:5},(_,i)=>kind+':'+z+':'+i):[key];
   for(const material of keys)stock[material]=s.materials[material]||0;
  }
  const costLines=[{label:'Ouro',have:r.gold,need:quote.cost,ok:r.gold>=quote.cost},...Object.entries(quote.req).map(([key,n])=>{const [kind,z]=key.split(':');const base=kind==='boss'?'Troféu de chefe · '+regions[Number(z)]:(content.materialResources[kind]?.[Number(z)]||key);const have=s.materials[key]||0;return {label:base,have,need:n,ok:have>=n,key};})];
  const hint=[];
  if(opts.failStreak)hint.push('Foco de forja +'+Math.min(5,opts.failStreak)*3+' p.p. após '+opts.failStreak+' falha(s)');
  if(opts.smithLevel>1)hint.push('Ferraria Nv. '+opts.smithLevel+' reforça a chance');
  if(resolved!=null&&s.craft.level>level+4)hint.push('Receita abaixo da maestria · XP reduzido');
  else if(resolved==null)hint.push('Suba personagem/maestria até Nv. '+levelMin+' nesta região');
  return {
   ...quote,stock,checks,costLines,success:chance,level,levelMin,levelMax,
   xpGain:craft.xp(s.craft.level,level,true),xpFail:craft.xp(s.craft.level,level,false),
   failRefund:refund,failStreak:opts.failStreak||0,smithLevel:opts.smithLevel,
   craftLevel:s.craft.level,hints:hint
  };
 }
 return {create,remove,roster,state,action,market,trade,ranking,tickBatch,craftQuote,owned,guildOf:id=>social.guildView(db,id),partyDisconnect:id=>social.partyLeave(id)};
}
