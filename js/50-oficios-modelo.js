/* Crafting progression model — shared by offline UI and authoritative server. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
/** XP to next craft level. Mid/late slightly steeper than early (rpg pacing). */
const need=l=>Math.round(22+4.6*l+.14*l*l);
const tradeLevel=xp=>1+Math.floor(Math.sqrt(Math.max(0,xp||0)/25));
/**
 * Craft XP: harder recipes (above your mastery) pay more; underlevel wastes less on fail.
 * Failures still grant meaningful XP so the pity loop stays productive.
 */
const xp=(level,recipe,ok)=>{
 const difficulty=Math.max(0,recipe-level),under=Math.max(0,level-recipe);
 const base=30+recipe*2.15+difficulty*3.5;
 const scale=ok?1:.40+Math.min(.20,difficulty*.035);
 const waste=Math.max(.14,1-under*.048);
 return Math.max(1,Math.round(base*scale*waste));
};
/**
 * Success chance.
 * Equal mastery + quality 0 ≈ 60%. Quality adds up to ~20 p.p.
 * Level delta ±2.2 p.p./nível. Ferraria (trade) até +7 p.p. Pity de falhas até +15 p.p.
 * Floor 40% / ceiling 96%.
 * opts: {smithLevel, failStreak}
 */
const success=(level,recipe,quality=0,opts={})=>{
 const smith=opts.smithLevel??1,streak=opts.failStreak??0;
 const raw=.60+.022*(level-recipe)+.05*clamp(quality,0,4)
  +.0035*Math.min(20,Math.max(0,smith-1))+.03*Math.min(5,Math.max(0,streak|0));
 return clamp(raw,.40,.96);
};
/** Gold returned on failure — softens high-quality investments without removing risk. */
const failRefund=(cost,quality)=>Math.floor(Math.max(0,cost)*(0.10+.03*clamp(quality,0,4)));
function advance(p,n){p.xp+=n;while(p.level<100&&p.xp>=need(p.level)){p.xp-=need(p.level);p.level++;}if(p.level>=100)p.xp=0;return p;}
const eligible=(it,slot,tier,cls,equipped,presets=[])=>!!(it&&it.slot===slot&&it.tier===tier-1&&it.relic==null&&!it.locked&&!it.name?.includes('de aprendiz')&&(!it.vocation||it.vocation===cls)&&!equipped.includes(it.id)&&!presets.includes(it.id));
const gatherXP=(l,z)=>Math.max(1,Math.round((5+z*3)*Math.max(.15,1-Math.max(0,l-(z*10+10))*.035)));
const api={need,xp,success,failRefund,tradeLevel,advance,eligible,gatherXP};
root.eldoria50Model=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
