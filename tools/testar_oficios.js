const assert=require('node:assert/strict'),m=require('../js/50-oficios-modelo.js');
for(let l=1;l<=100;l++){
 assert.equal(m.success(l,l,0),.6);
 assert.equal(m.success(l+100,l,4),.96);
 assert(m.xp(l,l,true)>m.xp(l,l,false));
 assert.ok(m.success(l,l,0,{failStreak:5})>m.success(l,l,0));
 assert.ok(m.success(l,l,0,{smithLevel:21})>m.success(l,l,0));
 assert.equal(m.failRefund(100,0),10);
 assert.equal(m.failRefund(100,4),22);
}
const p={level:1,xp:0};m.advance(p,500);assert(p.level>1);
const i={id:1,slot:'weapon',tier:0,name:'Espada',vocation:'war',relic:null};
assert(m.eligible(i,'weapon',1,'war',[]));
assert(!m.eligible(i,'weapon',2,'war',[]));
assert(!m.eligible(i,'weapon',1,'war',[1]));
assert(!m.eligible(i,'weapon',1,'war',[],[1]));
assert(m.gatherXP(90,0)<m.gatherXP(10,0));
assert.equal(m.tradeLevel(0),1);
assert.equal(m.tradeLevel(25),2);
console.log('100 níveis, chances, XP, pity, proteção e tiers verificados.');
