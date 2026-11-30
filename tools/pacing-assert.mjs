#!/usr/bin/env node
/**
 * Pacing assert — minutes-to-level and hits-to-kill.
 * Covers bare hunt bands plus mid-gear L40/L60 and one on-level boss.
 * Run: node tools/pacing-assert.mjs
 * Exits 1 when any band leaves the targets (rpg skill workflow).
 */
import assert from 'node:assert/strict';
import balance from '../js/49-modelo.js';
import {enemy,xpNeed,encounterScale,overlevelReward,levelMilestone,pityMatForce,pityMatBonus} from '../server/content.mjs';

const mains={war:'str',ranger:'dex',mage:'int',cleric:'wis',necro:'int'};
const ATTACK_INTERVAL=1.35;

function bareStats(level,cls='war',gear={damage:0,hp:0,def:0}){
 const main=mains[cls];
 const a={str:3,dex:3,int:3,vit:6,wis:3};
 a[main]+=5+(level-1)*1.5;
 a.vit+=(level-1)*.75;
 const parts=balance.damageParts(level,a,main,gear.damage||0);
 const dmg=Object.values(parts).reduce((s,n)=>s+n,0)*balance.mastery(level-1);
 const hp=balance.hpBase(level,a.vit,gear.hp||0);
 const def=balance.defenseBase(level,a.vit,gear.def||0);
 return {dmg,hp,def,a,main};
}

/** Mid-tier full kit approximation for zone (rare-ish, not relic). */
function midGear(level){
 const z=Math.max(0,Math.min(9,Math.floor((level-1)/10)));
 return {
  damage:balance.itemMod('damage',12+z*7),
  hp:balance.itemMod('hp',48+z*28),
  def:balance.itemMod('def',10+z*5)
 };
}

function zoneForLevel(level){
 return Math.max(0,Math.min(9,Math.floor((level-1)/10)));
}

function bandIndex(level,zone){
 return Math.max(0,Math.min(4,Math.floor(((level-(1+10*zone))/9)*4)));
}

function row(level,cls='war',{gear=null,mode='hunt'}={}){
 const zone=zoneForLevel(level);
 const index=mode==='boss'?4:bandIndex(level,zone);
 const st=bareStats(level,cls,gear||{damage:0,hp:0,def:0});
 const foe=enemy(zone,index,mode,1,level);
 const armor=balance.armor(st.def,zone);
 const dmgTaken=Math.max(1,Math.round(foe.atk*(1-armor*.55)));
 const hitsToKill=Math.max(1,Math.ceil(foe.hp/Math.max(1,st.dmg)));
 const hitsToDie=Math.max(1,Math.ceil(st.hp/dmgTaken));
 const secondsPerKill=hitsToKill*ATTACK_INTERVAL;
 const xpPerMin=(foe.xp/secondsPerKill)*60;
 const need=xpNeed(level);
 const minutes=need/Math.max(.01,xpPerMin);
 return {
  level,zone,index,mode,gear:!!gear,enemy:foe.name,
  hp:Math.round(st.hp),dmg:Math.round(st.dmg),
  enemyHp:foe.hp,enemyAtk:foe.atk,
  hitsToKill,hitsToDie,xp:foe.xp,need,
  xpPerMin:Math.round(xpPerMin*10)/10,
  minutes:Math.round(minutes*10)/10,
  scale:encounterScale(zone,index,mode==='boss')
 };
}

/**
 * Targets (idle MMORPG): early ladder is intentionally punchy (seconds–few minutes);
 * mid/late stretch. HTTK stays readable (not sponge, not one-shot forever).
 */
const TARGETS=[
 {level:1,minMin:.05,maxMin:5,httkMin:1,httkMax:6,surviveMin:3},
 {level:5,minMin:.1,maxMin:8,httkMin:1,httkMax:7,surviveMin:3},
 {level:10,minMin:1,maxMin:18,httkMin:2,httkMax:9,surviveMin:3},
 {level:20,minMin:3,maxMin:40,httkMin:2,httkMax:12,surviveMin:3},
 {level:30,minMin:5,maxMin:55,httkMin:2,httkMax:14,surviveMin:3},
 {level:50,minMin:8,maxMin:90,httkMin:2,httkMax:18,surviveMin:3},
 {level:80,minMin:12,maxMin:140,httkMin:3,httkMax:22,surviveMin:3}
];

/** Geared mid bands — power creep must still leave readable HTTK. */
const GEAR_TARGETS=[
 {level:40,minMin:2,maxMin:45,httkMin:1,httkMax:14,surviveMin:4},
 {level:60,minMin:4,maxMin:70,httkMin:1,httkMax:16,surviveMin:4}
];

/** Boss on-level (same region band) — longer fight, not a sponge. */
const BOSS_TARGETS=[
 {level:40,httkMin:8,httkMax:55,surviveMin:3}
];

const bareTable=TARGETS.map(t=>({...t,...row(t.level)}));
const gearTable=GEAR_TARGETS.map(t=>({...t,...row(t.level,{gear:midGear(t.level)})}));
const bossTable=BOSS_TARGETS.map(t=>({...t,...row(t.level,{gear:midGear(t.level),mode:'boss'})}));
const table=[...bareTable,...gearTable,...bossTable];

const verbose=process.argv.includes('--verbose')||process.argv.includes('-v');
if(verbose){
 console.log('kind\tlevel\tmin\thttk\tsurvive\txp/min\tneed\tzone\tmode');
 for(const r of bareTable)console.log(['bare',r.level,r.minutes,r.hitsToKill,r.hitsToDie,r.xpPerMin,r.need,r.zone,r.mode].join('\t'));
 for(const r of gearTable)console.log(['gear',r.level,r.minutes,r.hitsToKill,r.hitsToDie,r.xpPerMin,r.need,r.zone,r.mode].join('\t'));
 for(const r of bossTable)console.log(['boss',r.level,'—',r.hitsToKill,r.hitsToDie,r.xpPerMin,r.need,r.zone,r.mode].join('\t'));
}

const failures=[];
for(const r of bareTable){
 if(r.minutes<r.minMin||r.minutes>r.maxMin)failures.push(`L${r.level} bare: minutes ${r.minutes} fora de ${r.minMin}-${r.maxMin}`);
 if(r.hitsToKill<r.httkMin||r.hitsToKill>r.httkMax)failures.push(`L${r.level} bare: httk ${r.hitsToKill} fora de ${r.httkMin}-${r.httkMax}`);
 if(r.hitsToDie<r.surviveMin)failures.push(`L${r.level} bare: survive ${r.hitsToDie} < ${r.surviveMin}`);
}
for(const r of gearTable){
 if(r.minutes<r.minMin||r.minutes>r.maxMin)failures.push(`L${r.level} gear: minutes ${r.minutes} fora de ${r.minMin}-${r.maxMin}`);
 if(r.hitsToKill<r.httkMin||r.hitsToKill>r.httkMax)failures.push(`L${r.level} gear: httk ${r.hitsToKill} fora de ${r.httkMin}-${r.httkMax}`);
 if(r.hitsToDie<r.surviveMin)failures.push(`L${r.level} gear: survive ${r.hitsToDie} < ${r.surviveMin}`);
}
for(const r of bossTable){
 if(r.hitsToKill<r.httkMin||r.hitsToKill>r.httkMax)failures.push(`L${r.level} boss: httk ${r.hitsToKill} fora de ${r.httkMin}-${r.httkMax}`);
 if(r.hitsToDie<r.surviveMin)failures.push(`L${r.level} boss: survive ${r.hitsToDie} < ${r.surviveMin}`);
}

// Overlevel soft band: same-zone +2 keeps ≥95% XP; extreme overlevel still pays something.
const overChecks=[
 {level:12,z:0,minXp:.95},
 {level:22,z:1,minXp:.95},
 {level:40,z:1,minXp:.18,maxXp:.75}
];
for(const c of overChecks){
 const m=overlevelReward(c.level,c.z);
 if(m.xp<c.minXp)failures.push(`over L${c.level}/z${c.z}: xp ${m.xp.toFixed(3)} < ${c.minXp}`);
 if(c.maxXp!=null&&m.xp>c.maxXp)failures.push(`over L${c.level}/z${c.z}: xp ${m.xp.toFixed(3)} > ${c.maxXp}`);
}
assert.deepEqual(levelMilestone(10),{gold:80,potions:{hp1:1,mp1:0}});
assert.equal(levelMilestone(11),null);
assert.ok(pityMatBonus(pityMatForce)>=.08);
assert.equal(pityMatForce,22);

assert.equal(failures.length,0,failures.join('\n')||'ok');
console.log(`pacing-assert OK · ${bareTable.length} bare + ${gearTable.length} gear + ${bossTable.length} boss (L${TARGETS[0].level}–L${TARGETS.at(-1).level}) · overlevel+milestones`);
export {row,TARGETS,GEAR_TARGETS,BOSS_TARGETS,table,midGear};
