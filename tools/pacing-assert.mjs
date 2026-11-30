#!/usr/bin/env node
/**
 * Pacing assert — minutes-to-level and hits-to-kill for bare-gear hunt.
 * Run: node tools/pacing-assert.mjs
 * Exits 1 when any band leaves the targets (rpg skill workflow).
 */
import assert from 'node:assert/strict';
import balance from '../js/49-modelo.js';
import {enemy,xpNeed,encounterScale} from '../server/content.mjs';

const mains={war:'str',ranger:'dex',mage:'int',cleric:'wis',necro:'int'};
const ATTACK_INTERVAL=1.35;

function bareStats(level,cls='war'){
 const main=mains[cls];
 const a={str:3,dex:3,int:3,vit:6,wis:3};
 a[main]+=5+(level-1)*1.5;
 a.vit+=(level-1)*.75;
 const parts=balance.damageParts(level,a,main,0);
 const dmg=Object.values(parts).reduce((s,n)=>s+n,0)*balance.mastery(level-1);
 const hp=balance.hpBase(level,a.vit,0);
 const def=balance.defenseBase(level,a.vit,0);
 return {dmg,hp,def,a,main};
}

function zoneForLevel(level){
 return Math.max(0,Math.min(9,Math.floor((level-1)/10)));
}

function bandIndex(level,zone){
 return Math.max(0,Math.min(4,Math.floor(((level-(1+10*zone))/9)*4)));
}

function row(level,cls='war'){
 const zone=zoneForLevel(level);
 const index=bandIndex(level,zone);
 const st=bareStats(level,cls);
 const foe=enemy(zone,index,'hunt',1,level);
 const armor=balance.armor(st.def,zone);
 const dmgTaken=Math.max(1,Math.round(foe.atk*(1-armor*.55)));
 const hitsToKill=Math.max(1,Math.ceil(foe.hp/Math.max(1,st.dmg)));
 const hitsToDie=Math.max(1,Math.ceil(st.hp/dmgTaken));
 const secondsPerKill=hitsToKill*ATTACK_INTERVAL;
 const xpPerMin=(foe.xp/secondsPerKill)*60;
 const need=xpNeed(level);
 const minutes=need/Math.max(.01,xpPerMin);
 return {level,zone,index,enemy:foe.name,hp:Math.round(st.hp),dmg:Math.round(st.dmg),enemyHp:foe.hp,enemyAtk:foe.atk,hitsToKill,hitsToDie,xp:foe.xp,need,xpPerMin:Math.round(xpPerMin*10)/10,minutes:Math.round(minutes*10)/10,scale:encounterScale(zone,index,false)};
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

const table=TARGETS.map(t=>({...t,...row(t.level)}));
const verbose=process.argv.includes('--verbose')||process.argv.includes('-v');
if(verbose){
 console.log('level\tmin\thttk\tsurvive\txp/min\tneed\tzone');
 for(const r of table)console.log([r.level,r.minutes,r.hitsToKill,r.hitsToDie,r.xpPerMin,r.need,r.zone].join('\t'));
}

const failures=[];
for(const r of table){
 if(r.minutes<r.minMin||r.minutes>r.maxMin)failures.push(`L${r.level}: minutes ${r.minutes} fora de ${r.minMin}-${r.maxMin}`);
 if(r.hitsToKill<r.httkMin||r.hitsToKill>r.httkMax)failures.push(`L${r.level}: httk ${r.hitsToKill} fora de ${r.httkMin}-${r.httkMax}`);
 if(r.hitsToDie<r.surviveMin)failures.push(`L${r.level}: survive ${r.hitsToDie} < ${r.surviveMin}`);
}

assert.equal(failures.length,0,failures.join('\n')||'ok');
console.log(`pacing-assert OK · ${table.length} bandas (L${TARGETS[0].level}–L${TARGETS.at(-1).level})`);
export {row,TARGETS,table};
