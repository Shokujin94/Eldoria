// Port of 0.45.0: js/12-combate-economia.js, js/41-itens.js, js/49-balanceamento.js, js/23-catalogo-e-bestiario.js.
import balance from '../js/49-modelo.js';
import {
 powerCatalog as rawPowerCatalog,
 perkCatalog,
 pickUnique,
 rollPowerPerk,
 rollUniqueExtras,
 uniqueCatalog,
 uniqueDropChance
} from './item-perks.mjs';
const mains={war:'str',ranger:'dex',mage:'int',cleric:'wis',necro:'int'};
const clamp41=(x,a,b)=>Math.max(a,Math.min(b,x)),pick=(a,rng)=>a[Math.min(a.length-1,Math.floor(rng()*a.length))],roll=(a,b,rng)=>a+Math.floor(clamp41(rng(),0,.999999999)*(b-a+1));
export {perkCatalog,pickUnique,rollUniqueExtras,uniqueCatalog,uniqueDropChance};
export const powerCatalog=Object.freeze(Object.fromEntries(
 Object.entries(rawPowerCatalog).map(([k,p])=>[k,Object.freeze({name:p.name,min:p.min,max:p.max,tpl:p.tpl,desc:p.tpl})])
));
const names=[['Larva Pálida','Lobo Esfolado','Tecelã de Espinhos','Javali Cravejado','Dríade Apodrecida'],['Ossada Errante','Morcego de Túmulo','Faminto das Catacumbas','Sineiro Rachado','Vassalo Perjuro'],['Golem de Cinza','Draco de Brasa','Íncubo de Carvão','Aguilhão de Obsidiana','Coração de Escória'],['Sanguessuga Gigante','Mastim Afogado','Tecelã do Lodo','Inchado do Brejo','Bruxa Submersa'],['Limo Gélido','Lobo de Presa Branca','Asa da Geada','Jotun Congelado','O Sem-Sopro'],['Aranha de Costelas','Mastim de Urnas','Sacristão Cego','Talhador de Marfim','Custódio de Ossos'],['Sentinela Rota','Mastim de Ferro','Besteiro Condenado','Cavaleiro Sem Rosto','Capelão Sangrento'],['Verme de Forja','Fera Esfolada','Flagelante Rubro','Colosso de Ferro Líquido','Salamandra Profana'],['Rastejante Umbral','Lobo da Lua Cega','Vidente do Sol Morto','Algoz do Astro Partido','Serafim Chamuscado'],['Limo do Vazio','Cérbero do Abismo','Aracne do Vazio','Gigante da Última Porta','Profeta do Silêncio']];

const bossNames=['Aldren, Coração de Raiz','Odran, Rei Perjuro','Karvash, Dragão de Cinza','Morghessa, Mãe dos Afogados','Nhal, Arauto do Inverno','Vortem, Cardeal de Marfim','Veyr, Marechal do Elmo Vazio','Azrak, Titã da Forja','Elyr, Senhor do Eclipse','Nethar, Senhor da Última Noite'];
export function xpNeed(level){
 const l=Math.max(1,level|0),excess=Math.max(0,l-100);
 // Early ladder is short and punchy; mid/late stretch without flattening rewards.
 const pace=l<=8?.48+l*.028:l<=18?.72+l*.012:l<=40?.92+l*.002:1;
 const base=Math.round(34+12*l+6.8*l*l+8.6*l**1.5+excess**2*14);
 return Math.max(40,Math.round(base*(1.22+Math.min(l,100)*.0085+Math.log2(1+excess)*.08)*pace));
}
/** Offline settle: full rate for OFFLINE_FULL_MS, then OFFLINE_EFFICIENCY until OFFLINE_MAX_MS. */
export const OFFLINE_MAX_MS=12*3_600_000;
export const OFFLINE_FULL_MS=2*3_600_000;
export const OFFLINE_EFFICIENCY=.45;
export function offlineRewardMult(awayMs){
 const t=Math.max(0,awayMs|0);
 if(t<=OFFLINE_FULL_MS)return 1;
 return OFFLINE_EFFICIENCY;
}
export function offlinePolicy(){
 return {
  maxHours:OFFLINE_MAX_MS/3_600_000,
  fullHours:OFFLINE_FULL_MS/3_600_000,
  efficiency:OFFLINE_EFFICIENCY
 };
}
export const rareEvents=Object.freeze([
 'Mercador errante','Baú maldito','Arauto errante','Fenda secreta','Altar esquecido','Criatura rara'
]);
export const skillXpNeed=level=>Math.round((10+level*2.6)*1.15);
export const earlyCombatScale=level=>.78+.22*Math.min(1,Math.max(0,(level-1)/18));
export const encounterScale=(zone,index,boss)=>earlyCombatScale(1+10*zone+2*(boss?1:index));
export const dropRates=[.065,.082,.095,.115,.14];
export const monsterOdds=[[82,14,3.2,.7,.1],[78,16,4.2,1.5,.3],[72,18,6.2,3,.8],[66,22,7.5,3.5,1],[60,24,9,5.5,1.5]];
export const materialOdds=[[60,28,9,2.5,.5],[52,30,13,4,1],[44,32,16,6,2],[36,34,18,8.5,3.5],[28,34,22,11,5]];
export const dungeonOdds=[34,36,22,6.5,1.5],bossOdds=[42,34,16,6,2];
export const difficultyNames=Object.freeze(['Normal','Sombria','Pesadelo','Abissal','Anátema']);
export function rollOdds(odds,rng){let n=rng()*100;for(let i=0;i<odds.length;i++){n-=odds[i];if(n<0)return i;}return odds.length-1;}
/** Soft pity: +1.2 p.p. drop chance per dry kill, capped at +24 p.p. */
export function pityDropBonus(dry){return Math.min(.24,Math.max(0,dry|0)*.012);}
/** Hard pity threshold — force an equipment drop after this many dry kills. */
export const pityDropForce=28;
/** Soft pity for combat materials (power loop), separate from equipment pity. */
export function pityMatBonus(dry){return Math.min(.18,Math.max(0,dry|0)*.008);}
/** Force a combat material after this many dry kills without useful mats. */
export const pityMatForce=22;
/**
 * Overlevel reward multiplier vs a zone's natural band (lo=1+10z … hi=10+10z).
 * Within band and up to +2 levels: full XP/gold. Soft decay to +8; harder cut beyond.
 */
export function overlevelReward(level,z){
 const hi=10+10*(z|0),over=Math.max(0,(level|0)-hi);
 if(over<=2)return {xp:1,gold:1};
 const soft=over-2;
 if(soft<=6)return {
  xp:Math.max(.55,1/(1+soft*.055)),
  gold:Math.max(.65,1/(1+soft*.03))
 };
 return {
  xp:Math.max(.18,1/(1+6*.055+(soft-6)*.09)),
  gold:Math.max(.40,1/(1+6*.03+(soft-6)*.05))
 };
}
/** Level milestones every 10 levels (gold + potions). */
export function levelMilestone(level){
 const L=level|0;if(L<10||L>100||L%10)return null;
 const tier=L/10;
 return {gold:80*tier,potions:{hp1:Math.ceil(tier/2),mp1:Math.max(0,Math.ceil(tier/2)-1)}};
}
/** Shift weight from common/uncommon toward rare+ after dry rare streaks. */
export function pityRarityOdds(odds,rareDry){
 const push=Math.min(16,Math.max(0,rareDry|0)*.4);
 if(push<=0)return odds.map(Number);
 const next=odds.map(Number);
 let remain=push;
 const take0=Math.min(next[0],remain*.65);next[0]-=take0;remain-=take0;
 const take1=Math.min(next[1],remain);next[1]-=take1;remain-=take1;
 const share=push-remain,weights=[0,0,.45,.35,.2];
 for(let i=2;i<5;i++)next[i]+=share*weights[i];
 const sum=next.reduce((a,b)=>a+b,0)||1;
 return next.map(v=>Math.round(v/sum*10000)/100);
}
/** Multipliers and budgets for dungeon / Torre Infinita, including level-band awareness. */
export function expeditionMods(difficulty=0,floor=1,tower=false){
 const d=clamp41(difficulty|0,0,4),t=Math.max(0,(floor|0)-1),climb=!!tower||t>0;
 const health=d===4?2.15:1+d*.35,attack=d===4?1.56:1+d*.17;
 const xp=1+d*.28+t*.055,gold=1+d*.20+t*.04;
 const reward=1+d*.10+(climb?Math.min(.45,t*.022):0);
 const affixBudget=Math.min(4,Math.max(0,d-1)+(climb?Math.min(2,Math.floor(t/5)):0));
 const dropMult=1+d*.14+(climb?Math.min(.40,t*.018):0);
 const levelBoost=Math.min(4,Math.floor(d/2)+(climb?Math.min(3,Math.floor(t/5)):0));
 const suggestedExtra=d*2;
 return {d,t,health,attack,xp,gold,reward,affixBudget,dropMult,levelBoost,suggestedExtra,floorHp:1+t*.09,floorAtk:t*.055};
}
export function expeditionLootOdds(baseOdds,difficulty=0,floor=1,tower=false){
 const odds=baseOdds.map(Number),d=clamp41(difficulty|0,0,4),t=tower?Math.max(0,(floor|0)-1):0;
 const push=Math.min(odds[0]+odds[1]*.4,d*2.2+(tower?Math.min(12,t*.4):0));
 if(push<=0)return odds;
 let remain=push;
 const take0=Math.min(odds[0],remain*.62);odds[0]-=take0;remain-=take0;
 const take1=Math.min(odds[1],remain);odds[1]-=take1;remain-=take1;
 const share=push-remain,weights=[0,.12,.48,.28,.12];
 for(let i=1;i<5;i++)odds[i]+=share*weights[i];
 const sum=odds.reduce((a,b)=>a+b,0)||1;
 return odds.map(v=>Math.round(v/sum*10000)/100);
}
export function towerMilestone(floor){
 const f=floor|0;if(f<5||f%5)return null;
 return {gold:Math.round(70*f*(1+f*.025)),mats:Math.max(1,Math.floor(f/5)),rarity:Math.min(3,Math.floor((f-1)/10))};
}
/** Minimum character level for a dungeon difficulty in a zone (server-authoritative). */
export function dungeonDifficultyGate(zone,difficulty=0){
 return 1+10*(zone|0)+4+2*clamp41(difficulty|0,0,4);
}
function baseEnemy(z,i){
 const l=1+10*z;
 // Zone 0 is intentionally soft; later regions keep pressure without becoming sponge fights.
 const hpCurve=z===0?18+3.6*(l-1):23+4.85*(l-1)+.58*(l-1)**1.15;
 const atkCurve=z===0?7.4+1.2*(l-1):9.2+1.58*(l-1)+.018*(l-1)**1.36;
 const xpCurve=z===0?14+4.2*(l-1):11+3.4*(l-1)+.17*(l-1)**1.48;
 const goldCurve=z===0?7+.65*(l-1):5+.5*(l-1);
 return {
  name:names[z][i],
  hp:Math.round(hpCurve*[1,1.18,1.40,1.66,1.95][i]*(1+z*.02)),
  atk:Math.round(atkCurve*[1,1.10,1.22,1.38,1.55][i]),
  xp:Math.round(xpCurve*[1,1.18,1.38,1.62,1.92][i]),
  gold:Math.round(goldCurve*[1,1.18,1.35,1.55,1.82][i])
 };
}
export function enemy(z,i,mode='hunt',wave=1,level=1,{difficulty=0,floor=1,affixes=0,tower=false}={}){
 const boss=mode==='boss'||mode==='dungeon'&&wave===4,a=baseEnemy(z,boss?1:i);
 if(boss){
  const last=baseEnemy(z,4);
  a.hp=Math.round(Math.round(last.hp*(z===0?6.1:5.0))*balance.regionHP[z]);
  a.atk=Math.round(Math.round(last.atk*1.05)*balance.regionATK[z]);
  if(mode==='dungeon'){a.hp=Math.round(a.hp*1.08);a.atk=Math.round(a.atk*1.02);a.xp=Math.round(a.xp*2*1.3);a.gold*=2;}
  else{a.xp*=4;a.gold*=4;}
 }else{
  a.hp=Math.round(a.hp*balance.regionHP[z]);a.atk=Math.round(a.atk*balance.regionATK[z]);
  if(mode==='dungeon'){a.hp=Math.floor(a.hp*(1.04+wave*.10));a.atk=Math.floor(a.atk*(1+wave*.055));}
 }
 if(boss)a.name=bossNames[z];else if(mode==='dungeon')a.name+=' · Elite';
 if(mode==='trial')return a;
 const mods=mode==='dungeon'?expeditionMods(difficulty,floor,tower):expeditionMods(0,1,false);
 const d=mods.d,t=mods.t;
 a.hp=Math.round(a.hp*mods.health*mods.floorHp*(1+affixes*.32));
 a.atk=Math.round(a.atk*(mods.attack+mods.floorAtk)*(1+affixes*.10));
 a.xp=Math.round(a.xp*(mods.xp+affixes*.20)*mods.reward);
 a.gold=Math.round(a.gold*(mods.gold+affixes*.12)*mods.reward);
 const over=Math.max(0,level-(10+10*z));
 const band=clamp41((level-(1+10*z))/9,0,1),bandHP=.92+band*.30,bandATK=.95+band*.16;
 a.hp=Math.round(a.hp*bandHP);a.atk=Math.round(a.atk*bandATK);
 const reward=overlevelReward(level,z);
 a.xp=Math.max(1,Math.round(a.xp*reward.xp));
 a.gold=Math.max(1,Math.round(a.gold*reward.gold));
 if(boss){a.hp=Math.round(a.hp*1.05);a.xp=Math.round(a.xp*1.13);a.gold=Math.round(a.gold*1.10);}
 const goldScale=(z===0?1.05:.72-z*.016)/(1+.006*Math.max(0,over-2));
 a.gold=Math.max(1,Math.round(a.gold*goldScale*(1+.05*d)));
 a.xp=Math.max(1,Math.round(a.xp*(z===0?1.18:1)*(1+.02*d)));
 const scale=encounterScale(z,i,boss);
 a.hp=Math.max(1,Math.round(a.hp*scale));
 a.atk=Math.max(1,Math.round(a.atk*scale));
 return a;
}

const qFactor=[.85,1,1.12,1.25],rarFactor=[1,1.19,1.43,1.73,2.10],affixCount=[0,1,2,3,4];
const slotBase={
 weapon:{damage:7.5},offhand:{def:2.0,damage:1.3},armor:{def:3.1,hp:12},head:{def:1.3,hp:5},legs:{def:1.7,hp:4.5},hands:{damage:1.2,crit:1},feet:{def:1.1,dex:1},ring:{crit:1,skill:1.5},accessory:{crit:1.7,mana:3}
};
const pools={
 weapon:['damage','crit','skill','haste','str','dex','int','wis','r30critmult','r30special'],
 offhand:['def','hp','mana','vit','crit','tenacity','r30reduction','r30regen','wis'],
 armor:['def','hp','vit','tenacity','r30reduction','str','dex','int','wis'],
 head:['hp','def','mana','vit','int','wis','tenacity','r30heal','r30regen'],
 legs:['hp','def','vit','dex','tenacity','r30recovery','r30dodge','str','wis'],
 hands:['damage','crit','haste','skill','str','dex','int','wis','r30critmult'],
 feet:['def','dex','vit','haste','tenacity','r30dodge','r30recovery','mana'],
 ring:['crit','skill','mana','regen','haste','r30critmult','r30special','r30heal','int','wis'],
 accessory:['hp','mana','crit','regen','wis','int','vit','r30special','r30heal','r30regen']
};
const affixNames={damage:'Ferocidade',def:'Bastião',hp:'Vigor',crit:'Gume',skill:'Maestria',str:'Força',dex:'Destreza',int:'Intelecto',vit:'Resiliência',wis:'Discernimento',mana:'Reserva',regen:'Fluxo',haste:'Cadência',tenacity:'Firmeza',r30reduction:'Égide',r30regen:'Meditação',r30recovery:'Renovação',r30dodge:'Evasão',r30critmult:'Devastação',r30special:'Ritual',r30heal:'Graça'};
export function sourceRange(z,mode,index=0){const lo=1+10*z,hi=lo+9;if(mode==='hunt')return [Math.min(hi,lo+index*2),Math.min(hi,lo+index*2+2)];if(mode==='dungeon')return [lo+4,hi];if(mode==='boss')return [lo+7,hi];return [lo,lo+4];}
function bounds(k,n,level,rarity,quality,affix=false){
 const scale=1+(level-1)*.092,rf=rarFactor[rarity],q=qFactor[quality];
 const small={crit:[.75,1,5],haste:[.75,1,5],tenacity:[.75,1,6],regen:[.45,.34,3],r30regen:[1,.6,6],r30reduction:[.65,.32,3],r30recovery:[.65,.24,3],r30dodge:[.65,.32,3],r30critmult:[1.2,.70,7],r30special:[1,.45,4],r30heal:[1,.40,4]};
 let center;
 if(small[k]){const [base,slope,cap]=small[k];center=Math.min(cap,(base+slope*Math.sqrt(scale-1))*rf*q*(affix?.85:1));}
 else if(k==='damage'&&!affix&&n>=7){center=(4+3.5*scale)*rf*q;}
 else {center=n*scale*rf*q*(affix?1:1);}
 const low=Math.max(1,Math.floor(center*.84)),high=Math.max(low+1,Math.ceil(center*1.16));
 const cap=small[k]?.[2];return cap?[Math.min(cap,low),Math.min(cap,high)]:[low,high];
}
export function generate(it,mode,index,rng,chosenLevel=null){
 const z=it.tier,r=clamp41(it.rarity|0,0,4),q=clamp41(it.quality??1,0,3)|0,v=it.vocation;
 const [lo,hi]=sourceRange(z,mode,index),level=Number.isInteger(chosenLevel)?clamp41(chosenLevel,lo,hi):roll(lo,hi,rng),main=mains[v];
 const inherent={...slotBase[it.slot]},raw={},ranges={},affixes=[];
 inherent[main]=(inherent[main]||0)+1;
 if(['armor','head','legs','offhand'].includes(it.slot)){const k=v==='ranger'?'dex':v==='mage'?'int':'vit';inherent[k]=(inherent[k]||0)+.65;}
 if(['mage','cleric','necro'].includes(v)&&['weapon','offhand','ring','accessory'].includes(it.slot))inherent.mana=(inherent.mana||0)+2.4;
 if(v==='ranger'&&['weapon','hands','feet'].includes(it.slot))inherent.haste=1;
 if(v==='war'&&['armor','offhand'].includes(it.slot))inherent.tenacity=1;
 if(v==='necro'&&it.slot==='ring')inherent.regen=1;
 function add(k,n,affix){const [min,max]=bounds(k,n,level,r,q,affix),value=roll(min,max,rng);raw[k]=value;ranges[k]=[min,max];if(affix)affixes.push(k);}
 for(const [k,n] of Object.entries(inherent))add(k,n,false);
 const options=pools[it.slot].filter(k=>!Object.hasOwn(raw,k));
 for(let i=0;i<affixCount[r]&&options.length;i++){
  const k=pick(options,rng);options.splice(options.indexOf(k),1);
  const weight=k==='hp'?5.5:k==='mana'?3:k==='damage'?1.5:k==='def'?1.25:k==='skill'?1.2:.8;
  add(k,weight,true);
 }
 const {power,perk}=rollPowerPerk(r,mode,v,rng);
 return {level,required:level,source:mode||'forge',ranges,affixes,power,perk,baseMods:raw};
}

const powerWeights45={damage:1,def:1.35,hp:.17,mana:.26,str:1.8,dex:1.8,int:1.8,vit:1.8,wis:1.8,skill:1.5,crit:2,haste:2,tenacity:1.5,regen:2,r30regen:1.8,r30reduction:2,r30recovery:1.5,r30dodge:2,r30critmult:1.3,r30special:1.5,r30heal:1.5};
const slotBudget45={weapon:10,offhand:7,armor:9,head:6,legs:6,hands:5,feet:5,ring:6,accessory:6};
export function itemPower45(it){
 if(!it)return 0;
 const raw=it.baseMods||it.mods||{},budget=slotBudget45[it.slot]||7;
 const sum=Object.entries(raw).reduce((n,[k,v])=>n+(Number.isFinite(v)?balance.itemMod(k,v,it.name.includes('de aprendiz'))*(powerWeights45[k]||1):0),0);
 return Math.max(1,Math.round(10*sum/budget));
}

export const materialPrice=[1,2,5,12,35];
/** Rarity weights by material quality band — higher grades push epic/legendary harder. */
export const craftOdds=[[68,26,5.2,.7,.1],[42,38,16,3.5,.5],[18,36,34,10,2],[7,20,40,26,7],[1.5,9,28,46,15.5]];
export const qualityNames=['Tosca','Sólida','Refinada','Exímia','Obra-prima'];
/** Progression ladder: monster mats → primary craft → secondary craft. */
export function recipeParts(slot){
 const kind=['weapon','offhand','head','armor','legs'].includes(slot)?'mining':['feet','hands'].includes(slot)?'wood':'herb';
 return Object.freeze([['mob',5],[kind,4],[kind==='mining'?'wood':'mining',2]]);
}
export function recipe(slot,z,grades={}){
 const parts=recipeParts(slot),req={};let score=0,price=0;
 for(const [k,n] of parts){const r=grades[k]??0;if(!Number.isInteger(r)||r<0||r>4)throw RangeError('Qualidade inválida');req[k+':'+z+':'+r]=n;score+=r*n;price+=materialPrice[r]*n;}
 const quality=score/11,lo=Math.floor(quality),hi=Math.min(4,lo+1),t=quality-lo;
 if(lo>=2)req['boss:'+z]=lo-1;
 return {
  req,quality,parts,primary:parts[1][0],secondary:parts[2][0],
  qualityLabel:qualityNames[Math.min(4,Math.floor(quality))],
  cost:Math.ceil(40*(z+1)*price/11),
  odds:craftOdds[lo].map((v,i)=>v+(craftOdds[hi][i]-v)*t)
 };
}

export const creatureCatalog=names.flatMap((row,z)=>[...row.map((name,index)=>({key:z+':'+index,name,z,index,boss:false})),{key:'boss:'+z,name:bossNames[z],z,index:4,boss:true}]);
export function materialSale(key){if(typeof key!=='string')return 0;const m=/^(mob|mining|wood|herb):([0-9]):([0-4])$/.exec(key);if(m)return (+m[2]+1)*(m[1]==='mob'&&+m[2]<3?[2,5,12,35,95]:[3,7,17,45,120])[+m[3]];const b=/^boss:([0-9])$/.exec(key);return b?90*(+b[1]+1):0;}
export const bestiaryMilestones=Object.freeze([1,50,250,1000,3000,7000]);
export const bestiaryMilestoneGold=Object.freeze({50:20,250:60,1000:150,3000:300,7000:500});
export function masteryBonus(n){return Math.min(.035,Math.floor((n||0)/1000)*.005);}
export function masteryTier(n){return bestiaryMilestones.filter(g=> (n||0)>=g).length;}
export function regionDominionBonus(s,z){return s.bestiaryDomains?.[z]?0.012:0;}
export function atlasDominionBonus(s){return s.bestiaryAtlas?0.02:0;}
export function regionDominionReward(z){return Object.freeze({gold:140*(z+1),potions:{hp1:2+Math.floor(z/2),mp1:2+Math.floor(z/2)}});}
export function atlasDominionReward(){return Object.freeze({gold:2500,potions:{hp2:5,mp2:5,might:1}});}
export function bestiaryView(s){
  const catalog=creatureCatalog;
  const known=catalog.filter(m=>(s.bestiary[m.key]||0)>0).length;
  const regions=Array.from({length:10},(_,z)=>{
    const creatures=catalog.filter(m=>m.z===z);
    const registered=creatures.filter(m=>(s.bestiary[m.key]||0)>0).length;
    const complete=registered===creatures.length;
    const domain=!!s.bestiaryDomains?.[z];
    const reward=regionDominionReward(z);
    return {z,registered,total:creatures.length,complete,domain,reward,damageBonus:domain?1.2:0};
  });
  const domains=regions.filter(r=>r.domain).length;
  const speciesBonus=catalog.reduce((sum,m)=>sum+masteryBonus(s.bestiary[m.key]),0);
  return {
    known,total:catalog.length,domains,domainCap:10,atlas:!!s.bestiaryAtlas,
    speciesBonusPct:Math.round(speciesBonus*1000)/10,
    dominionBonusPct:domains*1.2+(s.bestiaryAtlas?2:0),
    milestones:bestiaryMilestones,
    milestoneGold:bestiaryMilestoneGold,
    regions,
    atlasReward:atlasDominionReward()
  };
}

export const professionResources={
 mining:['Minério de ferro','Minério de prata','Obsidiana bruta','Ferro de brejo','Prata glacial','Ferro de ossário','Aço negro','Adamante rubro','Prata do eclipse','Obsidiana abissal'],
 wood:['Madeira morta','Lenho espectral','Madeira carbonizada','Raiz de brejo','Pinho gelado','Cipreste fúnebre','Carvalho de cerco','Lenho ígneo','Ébano do eclipse','Raiz do vazio'],
 herb:['Erva pálida','Erva sepulcral','Flor de cinzas','Lótus de brejo','Flor de geada','Mandrágora','Erva de sentinela','Rosa de brasa','Flor do eclipse','Lírio negro']
};
export const materialResources={
 ...professionResources,
 mob:['Lasca da Clareira','Ossada de Valdren','Escória de Cinza','Lodo do Brejo','Estilhaço glacial','Osso de marfim','Placa de armadura rota','Escória rubra','Pó do eclipse','Fragmento do Abismo'],
 boss:['Coração de Raiz','Selo Perjuro','Brasa de Karvash','Pérola Afogada','Cristal do Arauto','Dente do Cardeal','Elmo Vazio','Núcleo da Forja','Selo do Prelado','Essência de Nethar']
};
export const professionTalents={speed:{max:3,level:1,name:'Eficiência',desc:'−1 s por ponto'},yield:{max:3,level:4,name:'Rendimento',desc:'+15 p.p. de chance de recurso extra por ponto'},quality:{max:5,level:7,name:'Perícia',desc:'Aumenta a chance de raridades.'}};
export const professionXpNeed=p=>20+p.level*12;
export const professionInterval=p=>1000*(6-Math.min(3,p.talents?.speed||0));
export function professionOdds(p){
 const n=Math.max(0,Math.min(5,p.talents?.quality||0));
 const k=p.level>=15&&p.spec==='quality'?(p.level>=40?1.8:1):0;
 return [72-n*2-k,22+n*.9,5.5+n*.95+k*.82,.46+n*.14+k*.16,.04+n*.01+k*.02];
}
export function gatherRoll(p,random){
 const rarity=rollOdds(professionOdds(p),random),chance=.15*(p.talents?.yield||0);
 const spec=p.level>=15&&p.spec==='yield'?(p.level>=40?.16:.09):0;
 const tool=.08*(p.tool||0),extra=()=>spec>0&&random()<spec?1:0;
 const amount=1+(chance>0&&random()<chance?1:0)+extra();
 const common=tool>0&&random()<tool?1+extra():0;
 return {rarity,amount,common};
}
