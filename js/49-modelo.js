/* 0.48.0 — progression model: early levels readable, each attribute/level step hits harder. */
(function(root){
'use strict';
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const positive=n=>Math.max(0,Number.isFinite(n)?n:0);
const level=n=>Math.min(100,Math.max(1,positive(n)))+Math.log2(1+Math.max(0,positive(n)-100))*.4;
const soft=(n,k,s=.4)=>{n=positive(n);return Math.min(n,k)+Math.max(0,n-k)*s;};
const round=n=>Math.round(n*100)/100;
// Gear upgrades remain visible; soft caps still prevent late runaway.
const itemFactors=Object.freeze({damage:.72,hp:.74,def:.78,str:.78,dex:.78,int:.78,vit:.78,wis:.78,skill:.62,crit:.78,haste:.78,tenacity:.82,mana:.82,regen:.72,r30reduction:.72,r30regen:.72,r30recovery:.72,r30dodge:.78,r30critmult:.72,r30special:.72,r30heal:.78,r30move:1});
function itemMod(k,n,starter=false){return round(positive(n)*(starter?1:(itemFactors[k]??1)));}
function damageParts(l,a,main,gear){
 const x=level(l);
 // Level and primary attribute carry more of the power fantasy per point invested.
 return {
  level:7.4+1.12*x,
  primary:.72*soft(a[main],11+1.35*x),
  secondary:Object.entries({str:.22,dex:.15,int:.16,wis:.13}).reduce((sum,[k,w])=>sum+(k===main?0:w*soft(a[k],8+.78*x)),0),
  gear:positive(gear)
 };
}
function hpBase(l,vit,gear){const x=level(l);return 52+3.85*x+5.2*soft(vit,10+.95*x)+positive(gear);}
function defenseBase(l,vit,gear){const x=level(l);return 1+.46*x+.32*soft(vit,10+x)+positive(gear);}
function mastery(n){return 1+.005*soft(n,100,.28);}
function armor(def,z){return Math.min(.54,positive(def)/(positive(def)+48+8.5*Math.max(0,z)));}
const regionHP=Object.freeze([1.06,1.08,1.08,1.06,1.04,1.02,1.01,1,1,1]);
const regionATK=Object.freeze([1.02,1.05,1.05,1.04,1.03,1.02,1.01,1,1,1]);
const limits=Object.freeze({crit:.45,critMult:2.6,haste:.28,reduction:.44,tenacity:.42,heal:.58,special:2.65,regen:6.5,servant:.48});
function finalStats(s,l,cls,main,gear){
 const p=damageParts(l,s.a,main,gear.damage),d=p.level+p.primary+p.secondary+p.gear,h=hpBase(l,s.a.vit,gear.hp);
 s.dmg=Math.max(1,soft(s.dmg,d*1.50,.48));
 s.h=Math.max(1,Math.round(soft(s.h,h*1.32,.48)));
 s.def=Math.max(0,s.def);
 s.crit=clamp(s.crit,0,limits.crit);s.critMult=clamp(s.critMult,1.25,limits.critMult);
 s.dodge=clamp(s.dodge,0,cls==='ranger'?.26:.19);s.haste=clamp(s.haste,0,limits.haste);
 s.reduction=clamp(s.reduction,0,limits.reduction);s.tenacity=clamp(s.tenacity,0,limits.tenacity);
 s.special=clamp(1.25+soft(s.special-1.25,.78,.40),1.25,limits.special);
 s.heal=clamp(s.heal||0,0,limits.heal);
 s.mana=Math.max(1,Math.round(30+(s.mana-30)*.78));s.manaRegen=clamp(1+Math.max(0,s.manaRegen-1)*.70,0,limits.regen);
 if(cls==='necro')s.necroPower=clamp(s.necroPower*.92,0,limits.servant);
 return s;
}
function skill(d){
 d={...d};
 d.mana=Math.max(1,Math.ceil(d.mana*1.08));
 d.cd=Math.max(3,Math.ceil(d.cd));
 if(d.power)d.power=Math.min(2.05,d.power*.94);
 if(d.heal)d.heal=Math.min(.20,d.heal*.88);
 if(d.buff13){const b=d.buff13;d.buff13={...b,value:b.value*(['dmg','reduction'].includes(b.stat)?.82:.90)};}
 return d;
}
function hitBudget(side,n,initial){if(!(initial>0)||!(n>0))return n;return side==='hero'?Math.min(n,Math.ceil(initial*1.55)):Math.max(n,Math.floor(initial*.68));}
const api=Object.freeze({soft,level,itemMod,itemFactors,damageParts,hpBase,defenseBase,mastery,armor,regionHP,regionATK,limits,finalStats,skill,hitBudget});
root.eldoria49Model=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
