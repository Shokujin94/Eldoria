import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {schema,game,quote,equipmentName,migrateItemNames} from './game.mjs';
import * as content from './content.mjs';
test('migrateItemNames rewrites legacy gear names and skips starter/relic',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('m','m','test',0);
 g.create('m','Migr','war');
 const expectHunt=equipmentName('weapon',0,'hunt',0,'war');
 const expectRare=equipmentName('armor',2,'hunt',3,'war');
 const expectCraft=equipmentName('head',1,'craft',0,'war');
 const unique=(content.uniqueCatalog[0]||[]).find(u=>u.slot==='weapon');
 const ins=(id,name,slot,tier,level,rarity,source,power,data,starter=0)=>
  db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data,starter) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
   .run(id,'m',name,slot,tier,level,rarity,source,power,JSON.stringify(data),starter);
 ins('old','Espada do Bosque','weapon',0,1,0,'hunt',10,{vocation:'war'});
 ins('rare','Couraça · Profana','armor',2,21,3,'hunt',40,{vocation:'war'});
 ins('craft','Elmo de Artesão','head',1,11,0,'craft',20,{vocation:'war'});
 ins('start','Arma de aprendiz','weapon',0,1,0,'hunt',5,{vocation:'war'},1);
 ins('rel','Relíquia Antiga','ring',0,1,4,'boss',99,{relic:0});
 if(unique)ins('uniq','Nome Antigo Unique','weapon',0,5,4,'boss',80,{vocation:'war',unique:true});
 const changed=migrateItemNames(db);
 assert.ok(changed>=3);
 assert.equal(db.prepare('SELECT name FROM items WHERE id=?').get('old').name,expectHunt);
 assert.equal(db.prepare('SELECT name FROM items WHERE id=?').get('rare').name,expectRare);
 assert.equal(db.prepare('SELECT name FROM items WHERE id=?').get('craft').name,expectCraft);
 assert.equal(db.prepare('SELECT name FROM items WHERE id=?').get('start').name,'Arma de aprendiz');
 assert.equal(db.prepare('SELECT name FROM items WHERE id=?').get('rel').name,'Relíquia Antiga');
 if(unique)assert.equal(db.prepare('SELECT name FROM items WHERE id=?').get('uniq').name,unique.name);
 assert.equal(migrateItemNames(db),0);
 db.close();
});
test('returning voluntarily restores current maximum health from an active or paused hunt',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('town','town','test',0);
 g.create('town','Alda','war');
 for(const paused of [false,true]){
  g.action('town',{action:'start',mode:'hunt',zone:0});
  if(paused)g.action('town',{action:'pauseActivity'});
  const save=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('town').data);
  save.hp=1;save.mana=1;
  db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save),'town');
  g.action('town',{action:'stop'});
  const c=g.state('town').character;
  assert.equal(c.activity,null);
  assert.equal(c.hp,c.stats.hp);
  assert.equal(c.mana,1);
 }
 db.close();
});
test('character gender is stored, defaults to male and rejects invalid appearance',()=>{
 const db=new DatabaseSync(':memory:');schema(db);const g=game(db,{clock:()=>100000});
 for(const id of ['m','f','x'])db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run(id,id,'test',0);
 assert.equal(g.create('m','Marcus','war').character.gender,'m');
 assert.equal(g.create('f','Fiona','mage','f').character.gender,'f');
 assert.throws(()=>g.create('x','Xena','cleric','x'));
 assert.equal(g.state('f').character.gender,'f');
 db.close();
});
test('server-only state, elapsed time, ranking, custody and gold burn',()=>{
 const db=new DatabaseSync(':memory:');schema(db);let now=100000;const g=game(db,{clock:()=>now,random:()=>.05});
 for(const id of ['a','b','c'])db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run(id,id,'test',0);
 g.create('a','Alda','war');g.create('b','Breno','mage');assert.throws(()=>g.create('c','alda','war'));g.create('a','Outro','war');assert.equal(g.roster('a').filter(s=>!s.empty).length,2);g.create('c','Cora','cleric');
 assert.throws(()=>g.action('a',{action:'grant',gold:99999}));assert.throws(()=>g.action('a',{action:'start',mode:'gather',prof:'mining',zone:9}));
 g.action('a',{action:'start',mode:'gather',prof:'mining',zone:0});assert.equal(g.state('a').character.prof.mining.total,0);now+=60000;assert.equal(g.state('a').character.prof.mining.total,10);assert.equal(g.state('a').character.prof.mining.total,10);
 assert.equal(g.ranking('mined').rows[0].name,'Alda');assert.equal(g.ranking('collected').rows[0].score,10);assert.throws(()=>g.ranking('x;drop table'));
 const byCls=g.ranking('level',0,{cls:'mage',selfName:'Breno'});
 assert.equal(byCls.cls,'mage');
 assert.ok(byCls.rows.every(r=>r.cls==='mage'));
 assert.equal(byCls.self?.name,'Breno');
 assert.equal(byCls.self?.you,true);
 assert.ok(byCls.self.rank>=1);
 g.action('a',{action:'stop'});assert.throws(()=>g.trade('a',{action:'list',itemId:g.state('a').items[0].id,price:5000}));
 db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run('item','a','Espada','weapon',4,41,3,'boss',80,'{"mods":{"damage":40}}');db.prepare('UPDATE characters SET gold=10000 WHERE id=?').run('b');
 const q=quote({level:41,rarity:3,source:'boss'},5000);assert.deepEqual(q,{bps:900,burn:450,net:4550,price:5000});assert.throws(()=>g.trade('c',{action:'list',itemId:'item',price:5000}));
 db.prepare('UPDATE characters SET gold=41 WHERE id=?').run('a');
 const {id}=g.trade('a',{action:'list',itemId:'item',price:5000});assert.throws(()=>g.trade('a',{action:'list',itemId:'item',price:5000}));assert.throws(()=>g.action('a',{action:'equip',itemId:'item'}));assert.throws(()=>g.trade('a',{action:'buy',id,price:5000}));assert.throws(()=>g.trade('c',{action:'buy',id,price:5000}));assert.throws(()=>g.trade('b',{action:'buy',id,price:1}));
 g.trade('b',{action:'buy',id,price:5000});assert.equal(g.state('b').character.gold,5000);assert.equal(g.state('a').character.gold,4550);assert(g.state('b').items.some(i=>i.id==='item'));assert.equal(g.market('b').totals.burned,450);assert.throws(()=>g.trade('b',{action:'buy',id,price:5000}));
 const next=g.trade('b',{action:'list',itemId:'item',price:100}).id;assert.equal(g.market('b').mine[0].listingFee,41);assert.equal(g.market('b').mine[0].cancelAt,now+30*60*1000);assert.ok(g.market('b').mine[0].npcValue>0);assert.ok(g.market('a').offers.some(o=>o.id===next&&o.npcValue>0));assert.throws(()=>g.trade('a',{action:'cancel',id:next}));assert.throws(()=>g.trade('b',{action:'cancel',id:next}));now+=30*60*1000;g.trade('b',{action:'cancel',id:next});assert.equal(g.state('b').character.gold,4959);
 assert.throws(()=>g.action('b',{action:'equip',itemId:'item'}));db.close();
});

test('regional port, real item ranges, timed battles, attributes and failed-action settlement',async()=>{
 const c=await import('./content.mjs');assert.equal(c.enemy(0,0).hp,13);assert.equal(c.enemy(0,0).name,'Larva Pálida');assert.equal(c.sourceRange(4,'forge')[1],45);assert.equal(c.xpNeed(1),40);assert.equal(c.xpNeed(50),34010);assert.equal(c.xpNeed(101),170615);
 const item=c.generate({tier:2,rarity:4,quality:2,vocation:'war',slot:'weapon'},'hunt',2,()=>.5);assert(item.level>=25&&item.level<=27);assert.equal(item.affixes.length,4);assert(c.itemPower45({name:'Teste',slot:'weapon',baseMods:item.baseMods})>0);
 assert.equal(c.recipe('weapon',0,{}).cost,40);assert(c.recipe('weapon',1,{mob:3,mining:3,wood:3}).req['boss:1']===2);
 const db=new DatabaseSync(':memory:');schema(db);let now=100000;const g=game(db,{clock:()=>now,random:()=>.5});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);g.create('a','Alda','war');
 assert.throws(()=>g.action('a',{action:'attribute',key:'str',points:1}));g.action('a',{action:'start',mode:'gather',prof:'mining',zone:0});now+=6000;assert.throws(()=>g.action('a',{action:'grant',gold:999}));assert.equal(g.state('a').character.prof.mining.total,1);g.tickBatch();assert.equal(g.state('a').character.prof.mining.total,1);
 g.action('a',{action:'stop'});g.action('a',{action:'start',mode:'hunt',zone:0});const init=g.state('a').character;assert(init.activity.enemy.hp>0);assert.equal(init.kills,0);now+=2000;const approach=g.state('a').character;assert(approach.activity.positions.hero>init.activity.positions.hero);assert.equal(approach.activity.enemyHp,init.activity.enemyHp);now+=2000;const next=g.state('a').character;assert(next.activity.enemyHp<init.activity.enemyHp);assert.equal(g.state('a').character.activity.enemyHp,next.activity.enemyHp);
 assert.throws(()=>g.action('a',{action:'start',mode:'boss',zone:0}));g.action('a',{action:'stop'});assert.throws(()=>g.action('a',{action:'start',mode:'dungeon',zone:0}));db.close();
});

test('talent purchases and account state remain authoritative',()=>{const db=new DatabaseSync(':memory:');schema(db);const g=game(db,{clock:()=>100000});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('x','x','test',0);g.create('x','Xeno','mage');assert.throws(()=>g.action('x',{action:'talent',key:'x'}));assert.throws(()=>g.action('x',{action:'trial',index:0}));const row=db.prepare('SELECT data FROM characters WHERE id=?').get('x');const s=JSON.parse(row.data);s.level=2;db.prepare('UPDATE characters SET data=?,level=2 WHERE id=?').run(JSON.stringify(s),'x');const d=g.action('x',{action:'talent',key:'x'});assert.equal(d.character.talents.x,1);assert.equal(d.character.freeTalents,0);assert.throws(()=>g.action('x',{action:'talent',key:'x'}));db.close();});

test('server purchase of potions and skill form gates',()=>{const db=new DatabaseSync(':memory:');schema(db);const g=game(db,{clock:()=>100000});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('p','p','test',0);g.create('p','Potion','war');assert.throws(()=>g.action('p',{action:'buyPotion',key:'hp1',count:1}));db.prepare('UPDATE characters SET gold=100 WHERE id=?').run('p');let d=g.action('p',{action:'buyPotion',key:'hp1',count:2});assert.equal(d.character.gold,86);assert.equal(d.character.potions.hp1,2);assert.throws(()=>g.action('p',{action:'buyPotion',key:'hp1',count:-1}));assert.throws(()=>g.action('p',{action:'skillForm',key:'x',form:'power'}));d=g.action('p',{action:'autoPotion',key:'hp',threshold:40});assert.equal(d.character.autoPotion.hp,40);db.close();});

test('equipment transactions protect escrow, stock and existing item power',()=>{const db=new DatabaseSync(':memory:');schema(db);let now=100000;const g=game(db,{clock:()=>now,random:()=>.5});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('e','e','test',0);g.create('e','Equipador','war');const d=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('e').data);d.materials={'mob:0:1':20,'mining:0:1':20};d.runeStock={r30_weapon_might_0:2,r30_head_memory_0:1};db.prepare('UPDATE characters SET gold=5000,data=? WHERE id=?').run(JSON.stringify(d),'e');db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run('gear','e','Espada','weapon',0,1,2,'hunt',10,JSON.stringify({baseMods:{damage:10},mods:{damage:6.2},vocation:'war',sockets:1}));let a=g.action('e',{action:'upgrade',itemId:'gear'});assert.equal(a.items.find(i=>i.id==='gear').data.upgrade,1);assert.equal(a.character.gold,4900);assert.throws(()=>g.action('e',{action:'socketRune',itemId:'gear',rune:'r30_head_memory_0'}));a=g.action('e',{action:'socketRune',itemId:'gear',rune:'r30_weapon_might_0'});assert.equal(a.character.runeStock.r30_weapon_might_0,1);assert.throws(()=>g.action('e',{action:'socketRune',itemId:'gear',rune:'r30_weapon_might_0'}));const l=g.trade('e',{action:'list',itemId:'gear',price:200}).id;assert.throws(()=>g.action('e',{action:'upgrade',itemId:'gear'}));now+=30*60*1000;g.trade('e',{action:'cancel',id:l});a=g.action('e',{action:'removeRune',itemId:'gear',index:0});assert.equal(a.items.find(i=>i.id==='gear').data.runes.length,0);assert.equal(a.character.runeStock.r30_weapon_might_0,1);db.close();});

test('advanced services consume resources once and preserve custody',()=>{const db=new DatabaseSync(':memory:');schema(db);const g=game(db,{clock:()=>100000,random:()=>.5});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);g.create('a','Alfa','war');const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);s.materials={'mob:0:0':10};db.prepare('UPDATE characters SET gold=100000,data=? WHERE id=?').run(JSON.stringify(s),'a');db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run('gear','a','Espada','weapon',0,1,3,'hunt',10,JSON.stringify({baseMods:{damage:10},mods:{damage:6.2},vocation:'war',upgrade:5,sockets:1}));assert.throws(()=>g.action('a',{action:'enchant',itemId:'gear',element:'__proto__'}));let v=g.action('a',{action:'enchant',itemId:'gear',element:'fire'});assert.equal(v.character.materials['mob:0:0'],8);assert.equal(v.character.gold,99860);assert.equal(v.items.find(i=>i.id==='gear').data.enchant,'fire');assert.throws(()=>g.action('a',{action:'corrupt',itemId:'gear'}));v=g.action('a',{action:'corrupt',itemId:'gear',confirm:true});assert.equal(v.items.find(i=>i.id==='gear').data.corrupt,'ward');assert.throws(()=>g.action('a',{action:'corrupt',itemId:'gear',confirm:true}));v=g.action('a',{action:'awaken',itemId:'gear'});assert(v.items.find(i=>i.id==='gear').data.awake);v=g.action('a',{action:'addSocket',itemId:'gear'});assert.equal(v.items.find(i=>i.id==='gear').data.sockets,2);v=g.action('a',{action:'refine',itemId:'gear'});assert.equal(v.items.find(i=>i.id==='gear').data.refine,1);assert.equal(v.character.materials['mob:0:0'],0);const l=g.trade('a',{action:'list',itemId:'gear',price:100}).id;assert.throws(()=>g.action('a',{action:'enchant',itemId:'gear',element:'ice'}));assert.equal(g.market('a').offers.find(i=>i.id===l).data.corrupt,'ward');db.close();});
test('regional relic catalogue',async()=>{const eq=await import('./equipment.mjs');assert.equal(eq.relics.length,10);const d=eq.relicData(2,'cleric');assert.equal(d.baseMods.wis,10);assert.equal(d.baseMods.int,undefined);const i={tier:2,slot:'ring',rarity:4,data:d};assert.equal(eq.itemData(i).setId,null);assert.equal(eq.advancedBonuses([i]).special,.20);assert.equal(eq.advancedBonuses([i,i]).special,.20);});

test('merchant, inventory protection, training and mastery are authoritative',async()=>{const db=new DatabaseSync(':memory:');schema(db);let now=100000;const g=game(db,{clock:()=>now,random:()=>.5});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);g.create('a','Mercador','war');const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);s.materials={'mining:0:0':10};s.level=2;db.prepare('UPDATE characters SET data=?,gold=1000,level=2 WHERE id=?').run(JSON.stringify(s),'a');db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run('gear','a','Espada','weapon',0,1,0,'hunt',10,JSON.stringify({baseMods:{damage:10},mods:{damage:6.2},quality:0,sockets:0}));const merchantId=g.action('a',{action:'openMerchant'}).character.merchant.id;g.action('a',{action:'lockItem',itemId:'gear',locked:true});assert.throws(()=>g.action('a',{action:'sellItem',itemId:'gear',confirm:true,merchantId}));assert.throws(()=>g.trade('a',{action:'list',itemId:'gear',price:100}));g.action('a',{action:'lockItem',itemId:'gear',locked:false});let d=g.action('a',{action:'sellItem',itemId:'gear',confirm:true,merchantId});assert.equal(d.character.gold,1006);assert.throws(()=>g.action('a',{action:'sellItem',itemId:'gear',confirm:true,merchantId}));d=g.action('a',{action:'sellMaterial',key:'mining:0:0',count:4});assert.equal(d.character.gold,1018);assert.equal(d.character.materials['mining:0:0'],6);assert.throws(()=>g.action('a',{action:'sellMaterial',key:'mining:0:0',count:-1}));d=g.action('a',{action:'buyRune',key:'r30_weapon_might_0',count:1});assert.equal(d.character.runeStock.r30_weapon_might_0,1);assert.equal(d.character.gold,978);g.action('a',{action:'talent',key:'x'});assert.throws(()=>g.action('a',{action:'rotation',ids:['x','x']}));assert.throws(()=>g.action('a',{action:'rotation',ids:['unknown']}));g.action('a',{action:'rotation',ids:['x']});g.action('a',{action:'trackCreature',key:'0:2'});assert.equal(g.state('a').character.trackCreature,'0:2');g.action('a',{action:'start',mode:'train',zone:0});for(let i=0;i<40;i++){now+=1500;d=g.state('a');}assert(d.character.skill>1);assert.equal(d.character.skillXpNeed,Math.round((10+d.character.skill*2.6)*1.15));assert.equal(d.character.gold,978);assert.equal(d.character.xp,0);assert.equal(d.character.kills,0);assert.equal(d.items.length,1);const trained=d.character.skillXp;now+=10000;d=g.state('a');assert.equal(d.character.activity,null);assert.equal(d.character.skillXp,trained);g.action('a',{action:'start',mode:'hunt',zone:0});now+=120000;d=g.state('a');assert.equal(Object.values(d.character.bestiary).reduce((a,b)=>a+b,0),d.character.kills);assert.equal(d.character.creatureCatalog.length,60);const session=d.character.analyzer||d.character.history[0];assert(session.seconds>0);assert.equal(session.offlineSeconds,session.seconds);assert.equal(Object.values(session.enemies).reduce((total,n)=>total+n,0),session.kills);assert.equal(session.rarities.reduce((total,n)=>total+n,0),session.items);assert.equal(session.drops.length,Math.min(session.items,60));db.close();});

test('merchant batches are atomic and require confirmation only for valuable equipment',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 g.create('a','Mercador','war');
 const insert=db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,0,1,?,?,?,?)');
 for(const id of ['one','two','rare','four','five'])insert.run(id,'a',id,'head',id==='rare'?3:0,'hunt',1,'{"mods":{}}');
 const merchantId=g.action('a',{action:'openMerchant'}).character.merchant.id;
 const trade=(operation,itemIds,confirm)=>g.action('a',{action:'merchantBatch',operation,itemIds,merchantId,confirm});
 assert.throws(()=>trade('sell',['one','missing']));
 assert.throws(()=>trade('salvage',['one','rare']),/Confirme/);
 assert.equal(g.state('a').items.length,6);
 const sold=trade('sell',['one','two']);
 assert.equal(sold.merchantSales.length,2);
 assert.ok(sold.character.gold>0);
 const salvaged=trade('salvage',['rare','four','five'],true);
 assert.equal(salvaged.character.materials['mob:0:3'],1);
 assert.equal(salvaged.character.materials['mob:0:0'],2);
 assert.equal(salvaged.items.length,1);
 assert.deepEqual(salvaged.character.lastSalvage,{materials:{'mob:0:3':1,'mob:0:0':2},xp:30,count:3,name:null});
 db.close();
});

test('merchant restores the same starter item and closes its buyback session',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 const starter=g.create('a','Mercador','war').items[0];
 const merchantId=g.action('a',{action:'openMerchant'}).character.merchant.id;
 const sell={action:'sellItem',itemId:starter.id,confirm:true,merchantId};
 const buy={action:'buybackItem',itemId:starter.id,merchantId};
 assert.equal(g.state('a').items[0].merchantSaleAvailable,false);
 assert.throws(()=>g.action('a',sell),/indisponível/);
 assert.throws(()=>g.action('a',{action:'merchantBatch',operation:'sell',itemIds:[starter.id],confirm:true,merchantId}),/indisponível/);
 assert.equal(g.state('a').items[0].equipped,1);
 const unequipped=g.action('a',{action:'unequip',itemId:starter.id});
 assert.equal(unequipped.items[0].merchantSaleAvailable,true);
 const sold=g.action('a',sell);
 assert.equal(sold.items.length,0);
 assert.equal(sold.merchantSales[0].id,starter.id);
 assert.equal(sold.character.gold,starter.npcValue);
 const restored=g.action('a',buy);
 assert.equal(restored.items[0].id,starter.id);
 assert.deepEqual(restored.items[0].data,starter.data);
 assert.equal(restored.character.gold,0);
 assert.throws(()=>g.action('a',buy));
 g.action('a',sell);
 assert.deepEqual(g.action('a',{action:'closeMerchant',merchantId}).merchantSales,[]);
 assert.throws(()=>g.action('a',buy));
 db.close();
});

test('talents can be invested and reset during hunts, dungeons and boss encounters',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 g.create('a','Guerreiro','war');
 const original=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);
 db.prepare('UPDATE characters SET data=?,level=8,gold=2000 WHERE id=?').run(JSON.stringify({...original,level:8}),'a');
 for(const mode of ['hunt','dungeon','boss']){
  const before=g.action('a',{action:'start',mode,zone:0}).character;
  const invested=g.action('a',{action:'talent',key:'x'}).character;
  assert.equal(invested.talents.x,1);
  assert.equal(invested.activity.encounter,before.activity.encounter);
  assert.equal(invested.activity.enemyHp,before.activity.enemyHp);
  const refunded=g.action('a',{action:'resetTalents'}).character;
  assert.equal(refunded.talents.x,undefined);
  assert.equal(refunded.activity.encounter,before.activity.encounter);
  g.action('a',{action:'stop'});
 }
 g.action('a',{action:'start',mode:'gather',zone:0,prof:'mining'});
 assert.throws(()=>g.action('a',{action:'talent',key:'x'}),/indisponíveis nesta atividade/);
 db.close();
});


test('inventory protection works during active hunts',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 g.create('a','Protetor','war');
 db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run('loot','a','Anel','ring',0,1,0,'hunt',1,JSON.stringify({mods:{mana:1}}));
 g.action('a',{action:'start',mode:'hunt',zone:0});
 const locked=g.action('a',{action:'lockItem',itemId:'loot',locked:true});
 assert.equal(locked.items.find(i=>i.id==='loot').data.locked,true);
 const unlocked=g.action('a',{action:'lockItem',itemId:'loot',locked:false});
 assert.equal(unlocked.items.find(i=>i.id==='loot').data.locked,false);
 db.close();
});
test('items protected during combat survive auto-sale on return and reject foreign access',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 for(const n of ['a','b']){db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run(n,n,'test',0);g.create(n,n==='a'?'Protetor':'Intruso','war');}
 const add=(id,owner)=>db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,owner,'Anel','ring',0,1,0,'hunt',1,JSON.stringify({mods:{mana:1}}));
 add('keep','a');add('sell','a');add('foreign','b');
 g.action('a',{action:'lootRules',protect:5,sell:0,notify:0});
 g.action('a',{action:'start',mode:'hunt',zone:0});
 g.action('a',{action:'lockItem',itemId:'keep',locked:true});
 assert.throws(()=>g.action('a',{action:'lockItem',itemId:'foreign',locked:true}),/Item indisponível/);
 assert.throws(()=>g.action('a',{action:'lockItem',itemId:'keep',locked:'true'}),/Item indisponível/);
 assert.equal(db.prepare('SELECT data FROM items WHERE id=?').get('foreign').data.includes('locked'),false);
 const d=g.action('a',{action:'stop'});
 assert(d.items.some(i=>i.id==='keep'&&i.data.locked===true));
 assert(!d.items.some(i=>i.id==='sell'));
 assert.equal(db.prepare('SELECT spent FROM items WHERE id=?').get('keep').spent,0);
 assert.equal(db.prepare('SELECT spent FROM items WHERE id=?').get('foreign').spent,0);
 db.close();
});
test('equipment swaps are allowed in hunts, dungeons and boss encounters',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 const initial=g.create('a','Guerreiro','war');const starter=initial.items[0].id;
 const row=db.prepare('SELECT data FROM characters WHERE id=?').get('a');
 const save={...JSON.parse(row.data),level:8};
 db.prepare('UPDATE characters SET data=?,level=8 WHERE id=?').run(JSON.stringify(save),'a');
 db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run('new','a','Espada','weapon',0,1,0,'hunt',10,JSON.stringify({baseMods:{damage:10},mods:{damage:10}}));
 for(const mode of ['hunt','dungeon','boss']){
  const before=g.action('a',{action:'start',mode,zone:0}).character;
  const result=g.action('a',{action:'equip',itemId:'new'});
  assert.equal(result.character.activity.encounter,before.activity.encounter);
  assert.equal(result.character.activity.enemyHp,before.activity.enemyHp);
  assert.equal(result.items.find(i=>i.equipped).id,'new');
  assert.equal(g.action('a',{action:'equip',itemId:starter}).items.find(i=>i.equipped).id,starter);
  g.action('a',{action:'stop'});
 }
 g.action('a',{action:'start',mode:'gather',zone:0,prof:'mining'});
 assert.throws(()=>g.action('a',{action:'equip',itemId:'new'}),/indisponível nesta atividade/);
 db.close();
});

test('vault prevents trade/equip, tower difficulty and legacy gates',()=>{const db=new DatabaseSync(':memory:');schema(db);let now=100000;const g=game(db,{clock:()=>now,random:()=>.5});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);g.create('a','Explorador','war');db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run('gear','a','Espada','weapon',0,1,0,'hunt',10,JSON.stringify({baseMods:{damage:10},mods:{damage:6.2}}));let d=g.action('a',{action:'deposit',itemId:'gear'});assert.equal(d.items.length,1);assert.equal(d.vault.length,1);assert.throws(()=>g.trade('a',{action:'list',itemId:'gear',price:100}));assert.throws(()=>g.action('a',{action:'equip',itemId:'gear'}));d=g.action('a',{action:'withdraw',itemId:'gear'});assert.equal(d.vault.length,0);assert.equal(d.items.length,2);db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run('gear2','a','Elmo','helm',0,1,0,'hunt',8,JSON.stringify({baseMods:{def:2},mods:{def:1}}));d=g.action('a',{action:'depositAll'});assert.ok(d.vault.length>=2);assert.match(d.character.lastEvent,/Depositados/i);d=g.action('a',{action:'withdrawAll'});assert.equal(d.vault.length,0);assert.match(d.character.lastEvent,/Retirados/i);assert.throws(()=>g.action('a',{action:'legacy',key:'power'}));const x=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);x.level=100;x.legacyXP=100;x.rareEvent={z:0,k:0};db.prepare('UPDATE characters SET data=?,level=100 WHERE id=?').run(JSON.stringify(x),'a');d=g.action('a',{action:'legacy',key:'power'});assert.equal(d.character.legacy.power,1);assert.throws(()=>g.action('a',{action:'legacy',key:'power'}));d=g.action('a',{action:'resolveEvent'});assert.equal(d.character.gold,5);assert.throws(()=>g.action('a',{action:'resolveEvent'}));assert.throws(()=>g.action('a',{action:'start',mode:'dungeon',zone:0,difficulty:5}));d=g.action('a',{action:'start',mode:'dungeon',zone:0,difficulty:4,tower:true});assert.equal(d.character.activity.difficulty,4);assert.equal(d.character.activity.floor,1);assert(d.character.activity.enemy.hp>100);db.close();});

test('profession talents, tools and oath gates are authoritative',async()=>{const db=new DatabaseSync(':memory:');schema(db);let now=100000;const g=game(db,{clock:()=>now,random:()=>.01});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);g.create('a','Oficial','war');const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);s.prof.mining.level=15;s.materials={'mining:0:0':10};s.level=30;s.subclass=0;s.zoneDungeons[2]=1;s.zoneBosses[2]=1;db.prepare('UPDATE characters SET data=?,gold=1000,level=30 WHERE id=?').run(JSON.stringify(s),'a');let d=g.action('a',{action:'professionTalent',prof:'mining',key:'speed'});assert.equal(d.character.prof.mining.talents.speed,1);d=g.action('a',{action:'professionTool',prof:'mining'});assert.equal(d.character.prof.mining.tool,1);assert.equal(d.character.gold,900);assert.equal(d.character.materials['mining:0:0'],5);g.action('a',{action:'professionSpec',prof:'mining',key:'yield'});assert.throws(()=>g.action('a',{action:'professionTalent',prof:'wood',key:'quality'}));g.action('a',{action:'oath',index:0,choice:0});assert.throws(()=>g.action('a',{action:'oath',index:1,choice:0}));d=g.action('a',{action:'oath',index:0,choice:1});assert.equal(d.character.gold,450);assert.equal(d.character.oaths[0],1);g.action('a',{action:'energyProfile',key:'boss'});g.action('a',{action:'start',mode:'gather',prof:'mining',zone:0});now+=5000;d=g.state('a');assert.equal(d.character.prof.mining.total,4);assert.throws(()=>g.action('a',{action:'professionTool',prof:'mining'}));assert.equal(g.state('a').character.prof.mining.total,4);db.close();});

test('loot rules, presets, rare crafting and bounded history',()=>{const db=new DatabaseSync(':memory:');schema(db);let now=100000;const g=game(db,{clock:()=>now,random:()=>.01});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);g.create('a','Artesao','war');const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);s.level=5;s.craft.level=5;s.recipes={0:true};s.materials={'boss:0':1,'mining:0:2':4};db.prepare('UPDATE characters SET data=?,gold=1000,level=5 WHERE id=?').run(JSON.stringify(s),'a');assert.throws(()=>g.action('a',{action:'lootRules',protect:2,sell:3,notify:0}));g.action('a',{action:'lootRules',protect:3,sell:0,notify:0});assert.throws(()=>g.action('a',{action:'rareCraft',zone:1}),/Receita bloqueada/);let d=g.action('a',{action:'rareCraft',zone:0});const jewel=d.items.find(i=>i.slot==='accessory');assert.equal(jewel.rarity,3);assert.match(jewel.name,/Amuleto.*Profano/);assert.equal(jewel.level,5);assert.equal(jewel.data.quality,0);assert.equal(jewel.data.materialQuality,2);assert.equal(jewel.data.materialGrade,2);assert.equal(jewel.data.locked,true);assert.equal(d.character.gold,850);assert.throws(()=>g.action('a',{action:'rareCraft',zone:0}));g.action('a',{action:'equip',itemId:jewel.id});g.action('a',{action:'presetSave',index:1});g.action('a',{action:'unequip',itemId:jewel.id});g.action('a',{action:'lockItem',itemId:jewel.id,locked:false});assert.throws(()=>g.action('a',{action:'sellItem',itemId:jewel.id,confirm:true}));assert.throws(()=>g.trade('a',{action:'list',itemId:jewel.id,price:100}));d=g.action('a',{action:'presetLoad',index:1});assert(d.items.find(i=>i.id===jewel.id).equipped);db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run('junk','a','Sucata','head',0,1,0,'hunt',1,JSON.stringify({baseMods:{hp:1},mods:{hp:1},quality:0,sockets:0}));g.action('a',{action:'start',mode:'hunt',zone:0});now+=4000;d=g.action('a',{action:'stop'});assert(!d.items.some(i=>i.id==='junk'));assert(d.items.some(i=>i.id===jewel.id));assert.equal(d.character.history.length,1);assert.equal(d.character.history[0].seconds,4);assert(d.character.history[0].damage>0);assert(d.character.lastCombat.seq>0);assert.equal(d.character.lastCombat.mode,'hunt');assert(Number.isFinite(d.character.lastCombat.positions.enemy));assert(d.character.lastAutoSale.items>=1);db.close();});

test('artisan XP and crafted supplies are server-owned',()=>{const db=new DatabaseSync(':memory:');schema(db);const g=game(db,{clock:()=>100000,random:()=>.5});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);g.create('a','Artesao','war');const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);s.materials={'herb:0:0':9,'mining:0:0':3};db.prepare('UPDATE characters SET gold=100,data=? WHERE id=?').run(JSON.stringify(s),'a');assert.throws(()=>g.action('a',{action:'brew',key:'fortune',count:1}));let d=g.action('a',{action:'brew',key:'hp1',count:2});assert.equal(d.character.potions.hp1,2);assert.equal(d.character.tradeXP.alch,20);assert.equal(d.character.gold,96);d=g.action('a',{action:'basicJewel'});assert.equal(d.character.gold,66);assert.equal(d.character.tradeXP.jewel,10);assert(d.items.some(i=>i.slot==='ring'&&i.rarity===1));assert.throws(()=>g.action('a',{action:'basicJewel'}));db.close();});

test('batch talent allocation is atomic and respects rank and free points',()=>{const db=new DatabaseSync(':memory:');schema(db);const g=game(db,{clock:()=>100000});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('batch','batch','test',0);g.create('batch','Batch Mage','mage');const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('batch').data);s.level=3;db.prepare('UPDATE characters SET data=?,level=3 WHERE id=?').run(JSON.stringify(s),'batch');const key='t33_mage_0_0';assert.throws(()=>g.action('batch',{action:'talent',key,points:3}));assert.equal(g.state('batch').character.talents[key]||0,0);assert.throws(()=>g.action('batch',{action:'talent',key,points:4}));assert.equal(g.action('batch',{action:'talent',key,points:2}).character.talents[key],2);assert.equal(g.state('batch').character.freeTalents,0);assert.throws(()=>g.action('batch',{action:'talent',key,points:1}));db.close();});

test('original titles unlock and grant one server-side bonus',()=>{const db=new DatabaseSync(':memory:');schema(db);const g=game(db,{clock:()=>100000});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('t','t','test',0);g.create('t','Titulos','war');assert.throws(()=>g.action('t',{action:'title',key:'survive'}));const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('t').data);s.kills=1000;db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(s),'t');const before=g.state('t').character.stats.a;let c=g.action('t',{action:'title',key:'survive'}).character;assert.equal(c.stats.a.vit,before.vit+1);c=g.action('t',{action:'title',key:'hunter'}).character;assert.equal(c.stats.a.vit,before.vit);assert.equal(c.stats.a.dex,before.dex+1);assert.equal(g.action('t',{action:'title',key:'none'}).character.activeTitle,null);db.close();});
test('elixirs expire offline and cannot stack',()=>{const db=new DatabaseSync(':memory:');schema(db);let now=100000;const g=game(db,{clock:()=>now});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('e','e','test',0);g.create('e','Elixires','war');db.prepare('UPDATE characters SET gold=200 WHERE id=?').run('e');const initial=g.state('e').character.stats.a.str;let c=g.action('e',{action:'buyPotion',key:'might',count:2}).character;assert.equal(c.gold,110);c=g.action('e',{action:'usePotion',key:'might'}).character;assert.equal(c.stats.a.str,initial+3);assert.equal(c.elixirs.might,180);assert.throws(()=>g.action('e',{action:'usePotion',key:'might'}));now+=180000;c=g.state('e').character;assert.equal(c.stats.a.str,initial);assert.equal(c.elixirs.might,undefined);assert.equal(c.potions.might,1);assert.throws(()=>g.action('e',{action:'autoPotion',key:'hp',threshold:50,potion:'mp1'}));c=g.action('e',{action:'autoPotion',key:'hp',threshold:95,potion:'hp2'}).character;assert.equal(c.autoPotion.hpKey,'hp2');db.close();});

test('common forging retains the weighted grade of consumed materials',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.01});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 g.create('a','Artesao','war');
 const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);
 s.materials={'mob:0:1':5,'mining:0:2':4,'wood:0:0':2};
 db.prepare('UPDATE characters SET data=?,gold=1000 WHERE id=?').run(JSON.stringify(s),'a');
 const d=g.action('a',{action:'craft',zone:0,slot:'weapon',level:1,grades:{mob:1,mining:2,wood:0}});
 const item=d.items.find(i=>i.source==='craft');
 assert.equal(item.data.materialQuality,13/11);
 assert.equal(item.data.materialGrade,1);
 assert.equal(item.data.quality,0);
 assert.equal(d.character.gold,1000-Math.ceil(40*32/11));
 assert.equal(d.character.lastCrafted?.id,item.id);
 assert.equal(d.character.lastCrafted?.name,item.name);
 assert.equal(d.character.lastCrafted?.rarity,item.rarity);
 assert.ok(d.character.lastCrafted?.mods);
 db.close();
});

test('forge failure refunds gold, raises fail streak and craft quote exposes pity',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.99});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 g.create('a','Artesao','war');
 const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);
 s.materials={'mob:0:0':10,'mining:0:0':8,'wood:0:0':4};
 db.prepare('UPDATE characters SET data=?,gold=1000 WHERE id=?').run(JSON.stringify(s),'a');
 const quote=g.craftQuote('a',{zone:0,slot:'weapon',level:1,grades:{mob:0,mining:0,wood:0}});
 assert.equal(quote.cost,40);
 assert.equal(quote.failRefund,4);
 assert.ok(quote.success>=.4&&quote.success<=.96);
 assert.equal(quote.failStreak,0);
 const before=g.state('a').character.gold;
 const d=g.action('a',{action:'craft',zone:0,slot:'weapon',level:1,grades:{mob:0,mining:0,wood:0}});
 assert.equal(d.character.craft.fail,1);
 assert.equal(d.character.craft.failStreak,1);
 assert.equal(d.character.gold,before-40+4);
 assert.equal(d.character.lastCrafted,null);
 assert.match(d.character.lastEvent,/Recuperou 4/);
 const after=g.craftQuote('a',{zone:0,slot:'weapon',level:1,grades:{mob:0,mining:0,wood:0}});
 assert.equal(after.failStreak,1);
 assert.ok(after.success>quote.success);
 db.close();
});

test('defeating a boss clears its phase, clock and pending attack before the next encounter',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 g.create('a','Alda','war');
 const read=()=>JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);
 const write=s=>db.prepare('UPDATE characters SET data=?,level=? WHERE id=?').run(JSON.stringify(s),s.level,'a');
 const hero=read();hero.level=8;write(hero);
 g.action('a',{action:'start',mode:'boss',zone:0});
 const s=read(),a=s.activity;
 a.enemyHp=1;a.phase=3;a.bossClock=5;a.lastMechanic='Raízes';
 a.positions={hero:.25,enemy:.37,heroY:.65,enemyY:.65,servant:.34};
 a.attackClock.hero=.9;write(s);
 now+=1000;
 const result=g.state('a').character;
 assert.equal(result.zoneBosses[0],1);
 assert.notEqual(result.activity.encounter,a.encounter);
 assert.equal(result.activity.phase,0);
 assert.equal(result.activity.bossClock,0);
 assert.equal(result.activity.warning,undefined);
 assert.equal(result.activity.lastMechanic,undefined);
 db.close();
});

test('support casts produce a scene event even when nobody takes damage',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('hero','hero','test',0);
 g.create('hero','Alda','war');
 const read=()=>JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('hero').data);
 const write=s=>db.prepare('UPDATE characters SET data=?,level=? WHERE id=?').run(JSON.stringify(s),s.level,'hero');
 const save=read();save.level=12;save.talents.s13c=1;save.mana=100;write(save);
 g.action('hero',{action:'start',mode:'hunt',zone:0});
 const s=read();
 Object.assign(s.activity,{attackClock:{hero:.9,enemy:0},positions:{hero:.25,enemy:.37,servant:.34},effects:{stun:{left:4}}});
 write(s);
 now+=1000;
 const result=g.state('hero').character;
 assert.equal(result.lastCombat.dealt,0);
 assert.equal(result.lastCombat.received,0);
 assert.deepEqual(result.lastCombat.support,{skill:'Brado de guerra',element:'physical'});
 assert.deepEqual(result.recentCombat.at(-1),result.lastCombat);
 assert(result.buffs.s13c.left>0);
 db.close();
});

test('experience advances beyond level 100 and also credits the legacy',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 g.create('a','Alda','war');
 const read=()=>JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);
 const write=s=>db.prepare('UPDATE characters SET data=?,level=? WHERE id=?').run(JSON.stringify(s),s.level,'a');
 const hero=read();hero.level=100;hero.xp=161115;write(hero);
 g.action('a',{action:'start',mode:'hunt',zone:0});
 const s=read(),a=s.activity;
 a.enemyHp=1;
 a.positions={hero:.25,enemy:.37,servant:.34};
 a.attackClock.hero=.9;
 write(s);
 now+=1000;
 const result=g.state('a').character;
 assert.equal(result.level,101);
 assert.equal(result.xp,a.enemy.xp-1);
 assert.equal(result.xpNeed,170615);
 assert(result.legacyXP>0);
 db.close();
});

test('base vocation attributes and secondary stat gains match the legacy coefficients',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 const bases={war:[8,3,2,7,0],ranger:[3,9,2,6,0],mage:[2,3,10,5,0],cleric:[3,2,0,7,8],necro:[2,3,9,5,1]};
 const keys=['str','dex','int','vit','wis'];
 const mana={war:38,ranger:38,mage:61,cleric:44,necro:62};
 const special={war:1.637805,ranger:1.637805,mage:1.951598,cleric:1.666394,necro:1.838397};
 const hp={war:95,ranger:78,mage:83,cleric:83,necro:75};
 const def={war:5.7,ranger:5.38,mage:5.06,cleric:3.7,necro:5.56};
 const regen={war:1.103081,ranger:1.103081,mage:1.497559,cleric:1.591872,necro:1.521295};
 for(const [cl,base] of Object.entries(bases)){
  db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run(cl,cl,'test',0);
  const start=g.create(cl,cl,cl).character;
  assert.deepEqual(keys.map(k=>start.stats.a[k]),base);assert.equal(start.stats.mana,mana[cl]);assert.equal(start.stats.hp,hp[cl]);assert(Math.abs(start.stats.def-def[cl])<1e-9);
  assert(Math.abs(start.stats.special-special[cl])<1e-6);
  assert(Math.abs(start.stats.manaRegen-regen[cl])<1e-6);
 }
 const row=db.prepare('SELECT data FROM characters WHERE id=?').get('necro');
 const save=JSON.parse(row.data);save.level=20;
 db.prepare('UPDATE characters SET level=20,data=? WHERE id=?').run(JSON.stringify(save),'necro');
 const stats=g.state('necro').character.stats;
 for(const [key,stat,delta] of [['str','critMult',.015],['dex','haste',.01],['vit','tenacity',.015],['wis','heal',.01]]){
  const next=g.action('necro',{action:'attribute',key,points:5}).character.stats;
  assert(Math.abs(next[stat]-stats[stat]-delta)<1e-9);
 }
 db.close();
});

test('legacy subclass passives affect the intended stats and restrict hunter damage to arenas',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 const cases={war:[['damage'],['hp','reduction'],['crit','critMult']],
  ranger:[['crit','critMult'],['dodge','damage'],[]],
  mage:[['special','damage'],['hp','reduction'],[]],
  cleric:[['damage','special'],['hp','reduction'],['heal']],
  necro:[['hp','reduction','special'],['special','damage'],['heal','critMult','damage']]};
 for(const [cl,passives] of Object.entries(cases)){
  db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run(cl,cl,'test',0);
  const base=g.create(cl,cl,cl).character.stats;
  const save=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get(cl).data);
  for(const [subclass,fields] of passives.entries()){
   save.subclass=subclass;
   db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save),cl);
   const next=g.state(cl).character.stats;
   for(const field of fields)assert(next[field]>base[field],cl+':'+subclass+' '+field);
   if(cl==='ranger'&&subclass===2)assert.equal(next.damage,base.damage);
  }
  if(cl==='ranger'){
   save.level=16;
   db.prepare('UPDATE characters SET level=16,data=? WHERE id=?').run(JSON.stringify(save),cl);
   const town=g.state(cl).character.stats.damage;
   const hunt=g.action(cl,{action:'start',mode:'hunt',zone:0}).character.stats.damage;
   assert.equal(hunt,town);
   g.action(cl,{action:'stop'});
   const dungeon=g.action(cl,{action:'start',mode:'dungeon',zone:0}).character.stats.damage;
   assert(dungeon>town);
  }
 }
 db.close();
});

test('legacy set bonuses unlock at two, three, four and five equipped pieces',async()=>{
 const equipment=await import('./equipment.mjs');
 const slots=['head','armor','legs','hands','feet'];
 const pieces=slots.map(slot=>({slot,tier:2,rarity:2,data:{}}));
 const excluded={slot:'armor',tier:2,rarity:4,data:{relic:0}};
 assert.deepEqual(equipment.setBonuses([pieces[0],excluded]).active,[]);
 assert.deepEqual(equipment.setBonuses(pieces.slice(0,2)).active[0].effects,[{pieces:2,hp:.05}]);
 assert.deepEqual(equipment.setBonuses(pieces.slice(0,3)).active[0].effects.at(-1),{pieces:3,damage:.12});
 assert.equal(equipment.setBonuses(pieces.slice(0,4)).reduction,.04);
 assert(Math.abs(equipment.setBonuses(pieces).special-.08)<1e-9);
 const set0=slots.slice(0,3).map(slot=>({slot,tier:0,rarity:3,data:{}}));
 assert(Math.abs(equipment.setBonuses(set0).hp-(1.05*1.10-1))<1e-9);
 const set1=slots.slice(0,3).map(slot=>({slot,tier:1,rarity:3,data:{}}));
 assert.equal(equipment.setBonuses(set1).def,10);
});

test('each legacy rare event is identified and settles its original reward once',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('hero','hero','test',0);
 g.create('hero','Alda','war');
 const names=['Mercador errante','Baú maldito','Arauto errante','Fenda secreta','Altar esquecido','Criatura rara'];
 for(const [k,name] of names.entries()){
  const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('hero').data);
  s.hp=20;s.materials={};s.rareEvent={k,z:2};
  db.prepare('UPDATE characters SET data=?,gold=0 WHERE id=?').run(JSON.stringify(s),'hero');
  assert.equal(g.state('hero').character.rareEventName,name);
  const result=g.action('hero',{action:'resolveEvent'}).character;
  assert.equal(result.rareEventName,null);
  assert.equal(result.gold,k===0?15:k===1||k===4?36:0);
  assert.equal(result.hp,k===1||k===4?result.stats.hp:20);
  assert.equal(result.materials['mob:2:1']??0,[2,3,5].includes(k)?2:0);
  assert.throws(()=>g.action('hero',{action:'resolveEvent'}));
 }
 db.close();
});

test('dungeons advance after three elites per floor and tower bosses advance the tower record',async()=>{
 const content=await import('./content.mjs');
 const regional=content.enemy(0,4,'boss'),final=content.enemy(0,4,'dungeon',4);
 assert.equal(regional.hp,176);assert.equal(final.hp,190);
 assert.equal(regional.atk,9);assert.equal(final.atk,9);
 assert.equal(final.xp,59);
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 g.create('a','Alda','war');
 const read=()=>JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);
 const write=s=>db.prepare('UPDATE characters SET data=?,level=? WHERE id=?').run(JSON.stringify(s),s.level,'a');
 const save=read();save.level=5;write(save);
 for(const tower of [false,true]){
  g.action('a',{action:'start',mode:'dungeon',zone:0,tower});
  let result;
  for(let kill=1;kill<=10;kill++){
   const s=read(),a=s.activity;
   a.enemyHp=1;a.recovery=0;a.attackClock.hero=.9;
   a.positions={hero:.25,enemy:.37,heroY:.65,enemyY:.65,servant:.34};
   write(s);now+=1000;result=g.state('a').character;
   assert.equal(result.activity.wave,kill===10?1:Math.floor(kill/3)+1);
   assert.equal(result.activity.floorKills,kill===10?0:kill%3);
  }
  assert.equal(result.activity.floor,tower?2:1);
  assert.equal(result.towerRecord,tower?1:0);
  assert.equal(result.zoneDungeons[0],tower?2:1);
  g.action('a',{action:'stop'});
 }
 db.close();
});

test('encounter layers combine before overlevel and regional reward rounding',async()=>{
 const {enemy,expeditionLootOdds,dungeonOdds,dungeonDifficultyGate,towerMilestone}=await import('./content.mjs');
 const encounter=enemy(1,2,'dungeon',2,40,{difficulty:3,floor:3,affixes:2});
 assert.deepEqual(encounter,{name:'Faminto das Catacumbas · Elite',hp:700,atk:74,xp:95,gold:15});
 const final=enemy(0,4,'dungeon',4);
 assert.equal(final.xp,59);
 assert.equal(final.gold,19);
 const abyssal=enemy(4,2,'dungeon',2,45,{difficulty:3,affixes:3});
 const profane=enemy(4,2,'dungeon',2,45,{difficulty:4,affixes:3});
 assert(profane.hp>abyssal.hp&&profane.hp/abyssal.hp<1.06);
 assert(profane.atk>abyssal.atk&&profane.atk/abyssal.atk<1.05);
 assert(profane.xp>abyssal.xp&&profane.gold>=abyssal.gold);
 const normalLoot=expeditionLootOdds(dungeonOdds,0,1,false);
 const profaneLoot=expeditionLootOdds(dungeonOdds,4,1,false);
 assert(profaneLoot[0]<normalLoot[0]);
 assert(profaneLoot[2]+profaneLoot[3]+profaneLoot[4]>normalLoot[2]+normalLoot[3]+normalLoot[4]);
 assert.equal(dungeonDifficultyGate(0,0),5);
 assert.equal(dungeonDifficultyGate(0,4),13);
 assert.equal(towerMilestone(4),null);
 assert.deepEqual(towerMilestone(5),{gold:394,mats:1,rarity:0});
 assert.deepEqual(towerMilestone(10),{gold:875,mats:2,rarity:0});
});

test('dungeon difficulty gates rewards and tower milestones pay out',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 g.create('a','Alda','war');
 const read=()=>JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);
 const write=(s,level=s.level)=>db.prepare('UPDATE characters SET data=?,level=?,gold=? WHERE id=?').run(JSON.stringify(s),level,db.prepare('SELECT gold FROM characters WHERE id=?').get('a').gold,'a');
 let s=read();s.level=5;write(s,5);
 assert.throws(()=>g.action('a',{action:'start',mode:'dungeon',zone:0,difficulty:2}),/Nível insuficiente/);
 const normal=g.action('a',{action:'start',mode:'dungeon',zone:0,difficulty:0}).character;
 const normalHp=normal.activity.enemy.hp;
 g.action('a',{action:'stop'});
 s=read();s.level=9;write(s,9);
 const hard=g.action('a',{action:'start',mode:'dungeon',zone:0,difficulty:2}).character;
 assert(hard.activity.enemy.hp>normalHp);
 assert.equal(hard.activity.difficulty,2);
 g.action('a',{action:'stop'});
 s=read();s.level=13;write(s,13);
 g.action('a',{action:'start',mode:'dungeon',zone:0,difficulty:1,tower:true});
 const goldBefore=db.prepare('SELECT gold FROM characters WHERE id=?').get('a').gold;
 for(let floor=1;floor<=5;floor++){
  for(let kill=0;kill<10;kill++){
   const cur=read(),a=cur.activity;
   a.enemyHp=1;a.recovery=0;a.attackClock.hero=.9;
   a.positions={hero:.25,enemy:.37,heroY:.65,enemyY:.65,servant:.34};
   write(cur,cur.level);now+=1000;g.state('a');
  }
 }
 const after=g.state('a').character;
 assert.equal(after.towerRecord,5);
 assert.equal(after.activity.floor,6);
 assert(after.materials['mob:0:0']>=1);
 assert(db.prepare('SELECT gold FROM characters WHERE id=?').get('a').gold>=goldBefore+394);
 assert.match(after.lastEvent,/marco/);
 db.close();
});

test('existing encounters migrate early life proportions once without altering rewards',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a','a','test',0);
 g.create('a','Alda','war');
 g.action('a',{action:'start',mode:'hunt',zone:0});
 const save=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);
 delete save.earlyBalanceApplied;delete save.earlyVocationLifeApplied;save.hp=54;save.activity.index=0;
 save.activity.enemy={name:'Teste',hp:100,atk:20,xp:12,gold:4};save.activity.enemyHp=40;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save),'a');
 const after=g.state('a').character;
 assert.equal(after.hp,46);
 assert.equal(after.activity.enemy.hp,78);
 assert.equal(after.activity.enemyHp,31);
 assert.equal(after.activity.enemy.atk,16);
 assert.equal(after.activity.enemy.xp,12);
 assert.equal(after.activity.enemy.gold,4);
 assert.deepEqual(g.state('a').character.activity,after.activity);
 const scaled=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('a').data);
 delete scaled.earlyVocationLifeApplied;
 scaled.hp=30;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(scaled),'a');
 const upgraded=g.state('a').character;
 assert.equal(upgraded.hp,33);
 assert.deepEqual(upgraded.activity,after.activity);
 assert.equal(g.state('a').character.hp,33);
 db.close();
});
test('hunt analyzer records potions looted and consumed',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 const g=game(db,{clock:()=>now,random:()=>.01});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('pot','pot','test',0);
 g.create('pot','Pocoes','war');
 g.action('pot',{action:'start',mode:'hunt',zone:0});
 const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('pot').data);
 s.activity.enemyHp=0;
 const before=s.potions.hp1||0;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(s),'pot');
 now+=1000;
 const won=g.state('pot').character;
 assert.equal(won.potions.hp1,before+1);
 assert.equal(won.analyzer.potionsFound,1);
 assert.equal(won.skinXP,1);
 assert.equal(won.materials['mob:0:0'],2);
 assert.equal(won.analyzer.materialDrops['mob:0:0'],2);
 assert.equal(won.analyzer.itemValue,won.analyzer.drops.reduce((sum,d)=>sum+d.value,0)+4);
 assert.equal(won.analyzer.sellableValue,won.analyzer.itemValue);
 now+=1000;
 const recovered=g.state('pot').character;
 assert.equal(recovered.activity.recovery,0);
 assert.equal(recovered.lastDefeat.encounter,s.activity.encounter);
 assert.equal(recovered.lastDefeat.index,s.activity.index);
 assert.equal(recovered.lastDefeat.finalHit,null);
 const injured=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('pot').data);
 injured.hp=1;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(injured),'pot');
 const healed=g.action('pot',{action:'usePotion',key:'hp1'}).character;
 assert.equal(healed.potions.hp1,before);
 assert.equal(healed.analyzer.consumablesUsed,1);
 assert.equal(healed.analyzer.consumableCost,7);
 const reset=g.action('pot',{action:'resetAnalyzer'}).character;
 assert.deepEqual(reset.activity,healed.activity);
 assert.equal(reset.analyzer.seconds,0);
 assert.equal(reset.analyzer.consumableCost,0);
 assert.equal(reset.history[0].reason,'Nova medição');
 assert.equal(reset.history[0].consumableCost,7);
 g.action('pot',{action:'stop'});
 assert.throws(()=>g.action('pot',{action:'trainSkinning'}));
 const veteran=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('pot').data);
 veteran.skinXP=50;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(veteran),'pot');
 assert.equal(g.action('pot',{action:'trainSkinning'}).character.skinRank,1);
 assert.throws(()=>g.action('pot',{action:'trainSkinning'}));
 db.close();
});

test('combat cadence and rewards agree across foreground polls and offline batches',()=>{
 for(const [cls,mode] of [['war','hunt'],['mage','hunt'],['necro','dungeon'],['ranger','boss']]){
  function simulate(offline){
   const db=new DatabaseSync(':memory:');schema(db);
   let now=100000,seed=47;
   const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
   const g=game(db,{clock:()=>now,random});
   db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('cadence','cadence','test',0);
   g.create('cadence','Cadencia',cls);
   const entry=db.prepare('SELECT data FROM characters WHERE id=?').get('cadence');
   const s=JSON.parse(entry.data);
   s.level=9;
   s.potions.hp1=4;
   s.autoPotion.hp=55;
   db.prepare('UPDATE characters SET level=?,data=? WHERE id=?').run(s.level,JSON.stringify(s),'cadence');
   let result=g.action('cadence',{action:'start',mode,zone:0});
   if(offline){
    now+=300000;
    do{result=g.state('cadence');}while(result.character.catchupSeconds);
   }else{
    for(let i=0;i<200&&result.character.activity;i++){now+=1500;result=g.state('cadence');}
   }
   const c=result.character;
   if(offline){
    assert.equal(c.lastOffline.seconds,(c.analyzer||c.history[0]).offlineSeconds);
    assert.equal(c.lastOffline.kills,c.kills);
    assert.equal(c.lastOffline.gold,c.gold);
    assert.deepEqual(g.state('cadence').character.lastOffline,c.lastOffline);
   }
   const summary=c.analyzer||c.history[0];
   const {offlineSeconds,...session}=summary;
   db.close();
   return {offlineSeconds,session,activity:c.activity,kills:c.kills,deaths:c.deaths,xp:c.xp,gold:c.gold,potions:c.potions,bestiary:c.bestiary};
  }
  const {offlineSeconds,...offline}=simulate(true);
  const {offlineSeconds:foregroundOffline,...foreground}=simulate(false);
  assert.equal(foregroundOffline,undefined,cls+' '+mode);
  assert.equal(offlineSeconds,offline.session.seconds,cls+' '+mode);
  assert.deepEqual(offline,foreground,cls+' '+mode);
  assert.ok(Object.values(offline.session.damageSources).some(damage=>damage>0),cls+' '+mode);
 }
});

test('gathering elapses potion cooldown by the length of a collection cycle',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('gather','gather','test',0);
 g.create('gather','Coletor','war');
 const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('gather').data);
 s.potionCD.hp=12;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(s),'gather');
 g.action('gather',{action:'start',mode:'gather',prof:'mining',zone:0});
 now+=6000;
 const first=g.state('gather').character;
 assert.equal(first.potionCD.hp,6);
 assert.equal(first.lastGather.node,0);
 assert.equal(first.lastGather.amount,1);
 now+=6000;
 const second=g.state('gather').character;
 assert.equal(second.potionCD.hp,0);
 assert.equal(second.lastGather.node,1);
 db.close();
});

test('alchemy uses grade-specific recipes for life and mana and preserves legacy XP bonuses',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('alch','alch','test',0);
 g.create('alch','Alquimista','war');
 const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('alch').data);
 s.materials['herb:0:0']=12;
 db.prepare('UPDATE characters SET data=?,gold=60 WHERE id=?').run(JSON.stringify(s),'alch');
 for(const key of ['hp2','hp3','mp1','mp2']){
  const before=g.state('alch').character.potions[key]||0;
  assert.equal(g.action('alch',{action:'brew',key,count:1}).character.potions[key],before+1);
 }
 assert.throws(()=>g.action('alch',{action:'brew',key:'mp3',count:1}));
 const result=g.state('alch').character;
 assert.equal(result.gold,20);
 assert.equal(result.materials['herb:0:0'],3);
 assert.equal(result.tradeXP.alch,65);
 const veteran=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('alch').data);
 Object.assign(veteran,{level:100,legacyXP:160000,legacy:{craft:19,fortune:19}});
 db.prepare('UPDATE characters SET data=?,level=100 WHERE id=?').run(JSON.stringify(veteran),'alch');
 assert.equal(g.action('alch',{action:'legacy',key:'craft'}).character.legacy.craft,20);
 assert.equal(g.action('alch',{action:'legacy',key:'fortune'}).character.legacy.fortune,20);
 assert.equal(g.action('alch',{action:'brew',key:'hp1',count:1}).character.tradeXP.alch,76);
 db.close();
});

test('gathering restores legacy quality odds and tool yield synergy',async()=>{
 const {professionOdds,gatherRoll}=await import('./content.mjs');
 assert.deepEqual(professionOdds({level:1}),[72,22,5.5,.46,.04]);
 const skilled={level:40,spec:'quality',talents:{quality:5}};
 const odds=professionOdds(skilled);
 assert.equal(odds[0],60.2);
 assert.ok(Math.abs(odds.reduce((sum,n)=>sum+n,0)-100)<1e-10);
 const rolls=[.3,.1,.1,.1,.1];
 assert.deepEqual(gatherRoll({level:40,spec:'yield',talents:{yield:1},tool:3},()=>rolls.shift()),{rarity:0,amount:3,common:2});
 assert.equal(rolls.length,0);
});

test('equipped corruptions and awakenings multiply per item',async()=>{
 const {advancedBonuses}=await import('./equipment.mjs');
 const gear={tier:0,rarity:3,slot:'ring',data:{corrupt:'power',awake:true}};
 const bonuses=advancedBonuses([gear,{...gear,slot:'weapon'}]);
 assert.ok(Math.abs(bonuses.damage-(1.035**2-1))<1e-10);
 assert.ok(Math.abs(bonuses.special-(1.04**2-1))<1e-10);
});

test('warrior dungeon rooms and bosses use separate legacy damage multipliers',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('arena','arena','test',0);
 g.create('arena','Arena','war');
 const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('arena').data);
 s.level=13;
 db.prepare('UPDATE characters SET data=?,level=13 WHERE id=?').run(JSON.stringify(s),'arena');
 const city=g.state('arena').character.stats.damage;
 const rooms=g.action('arena',{action:'start',mode:'dungeon',zone:0}).character.stats.damage;
 g.action('arena',{action:'stop'});
 const boss=g.action('arena',{action:'start',mode:'boss',zone:0}).character.stats.damage;
 assert.ok(Math.abs(rooms/city-1.45*1.20)<1e-10);
 assert.ok(Math.abs(boss/city-1.10)<1e-10);
 db.close();
});

test('pausing preserves the active encounter and excludes paused time from catchup',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('pause','pause','test',0);
 g.create('pause','Pausa','war');
 g.action('pause',{action:'start',mode:'hunt',zone:0});
 now+=1000;
 const paused=g.action('pause',{action:'pauseActivity'}).character;
 assert.equal(paused.activity.paused,true);
 now+=3600000;
 const idle=g.state('pause').character;
 assert.deepEqual(idle.activity,paused.activity);
 assert.equal(idle.analyzer.seconds,paused.analyzer.seconds);
 assert.equal(idle.catchupSeconds,0);
 const resumed=g.action('pause',{action:'resumeActivity'}).character;
 assert.equal(resumed.activity.encounter,paused.activity.encounter);
 now+=1000;
 const next=g.state('pause').character;
 assert.equal(next.analyzer.seconds,paused.analyzer.seconds+1);
 assert.equal(next.lastOffline,undefined);
 db.close();
});
test('rotation can be edited during hunts like talents, but not during gathering',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('rot','rot','test',0);
 g.create('rot','Rotacao','war');
 const original=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('rot').data);
 db.prepare('UPDATE characters SET data=?,level=5 WHERE id=?').run(JSON.stringify({...original,level:5}),'rot');
 const skill=g.state('rot').character.talentTree.flatMap(p=>p.nodes).find(n=>n.active)?.id;
 assert.ok(skill);
 g.action('rot',{action:'talent',key:skill,points:1});
 g.action('rot',{action:'start',mode:'hunt',zone:0});
 const duringHunt=g.action('rot',{action:'rotation',ids:[skill],conditions:{[skill]:'always'}}).character;
 assert.deepEqual(duringHunt.rotation,[skill]);
 g.action('rot',{action:'stop'});
 g.action('rot',{action:'start',mode:'gather',zone:0,prof:'mining'});
 assert.throws(()=>g.action('rot',{action:'rotation',ids:[skill],conditions:{[skill]:'always'}}),/cidade|coleta|treino/i);
 g.action('rot',{action:'pauseActivity'});
 assert.throws(()=>g.action('rot',{action:'rotation',ids:[skill],conditions:{[skill]:'always'}}),/cidade|coleta|treino/i);
 db.close();
});

test('extended titles grant a one-time server-side reward and export catalog and subclass view fields',()=>{const db=new DatabaseSync(':memory:');schema(db);const g=game(db,{clock:()=>100000});db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('x','x','test',0);const v0=g.create('x','Recompensa','necro').character;assert.equal(v0.subclassCards.length,3);assert(v0.subclassCards.every(c=>c.lore&&c.synergy&&c.bonusLines.length&&c.active.name&&c.path.oaths.length===6&&Array.isArray(c.tradeOffs)&&c.tradeOffs.length>=1&&Array.isArray(c.oathRanks)&&c.oathRanks.length===3));assert(v0.titles.length>=60);
 assert(v0.titles.every(t=>t.cat&&t.catLabel&&t.rewardText!==undefined));
 assert(['level','profession','gather','dungeon','boss','craft','power'].every(cat=>v0.titles.some(t=>t.cat===cat)));assert(v0.professionState.mining.talents.speed.max===3);assert.throws(()=>g.action('x',{action:'title',key:'veteran'}));const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('x').data);s.level=30;s.deaths=25;s.prof.herb.level=15;db.prepare('UPDATE characters SET data=?,gold=0 WHERE id=?').run(JSON.stringify(s),'x');let c=g.action('x',{action:'title',key:'veteran'}).character;assert.equal(c.gold,400);assert.equal(c.potions.hp2,3);assert.equal(c.titles.find(t=>t.id==='veteran').claimed,true);g.action('x',{action:'title',key:'none'});c=g.action('x',{action:'title',key:'veteran'}).character;assert.equal(c.gold,400);c=g.action('x',{action:'title',key:'dew'}).character;assert.equal(c.materials['herb:0:0'],20);assert.equal(c.potions.hp1,5);c=g.action('x',{action:'title',key:'phoenix'}).character;assert.equal(c.potions.mp1,10);db.close();});


test('bestiary dominion and milestones grant one-time rewards and export state',()=>{
 assert.equal(content.masteryBonus(0),0);
 assert.equal(content.masteryBonus(1000),.005);
 assert.equal(content.masteryBonus(7000),.035);
 assert.equal(content.regionDominionReward(0).gold,140);
 assert.equal(content.regionDominionReward(3).gold,560);
 assert.equal(content.atlasDominionReward().gold,2500);
 const db=new DatabaseSync(':memory:');schema(db);const g=game(db,{clock:()=>100000});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('b','b','test',0);
 const v=g.create('b','Bestiario','war').character;
 assert.ok(v.bestiaryState);
 assert.equal(v.bestiaryState.total,60);
 assert.equal(v.bestiaryState.domains,0);
 assert.deepEqual(v.bestiaryState.milestones,[1,50,250,1000,3000,7000]);
 // Seed near milestone and complete region via forced victory settle
 let now=300000;
 const g2=game(db,{clock:()=>now,random:()=>0});
 let s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('b').data);
 s.level=8;s.hp=5000;s.mana=500;s.bestiary={'0:0':49,'0:1':1,'0:2':1,'0:3':1,'0:4':1,'boss:0':1};
 s.bestiaryClaims={};s.bestiaryDomains=Array(10).fill(false);s.bestiaryAtlas=false;
 s.activity={mode:'hunt',z:0,wave:1,index:0,creatureKey:'0:0',enemy:{name:'Alvo',hp:1,atk:0,xp:2,gold:2},enemyHp:1,attackClock:{hero:0,enemy:9999},effects:{},heroEffects:{},control:0,positions:{hero:.25,enemy:.75,servant:.34},encounter:9,masteryBonus:0,affixes:[]};
 db.prepare('UPDATE characters SET data=?,gold=0,level=8 WHERE id=?').run(JSON.stringify(s),'b');
 now+=1000;
 let c=g2.state('b').character;
 assert.ok((c.bestiary['0:0']||0)>=50,'milestone kill');
 assert.ok(c.gold>=20,'milestone gold');
 assert.equal(c.bestiaryClaims['m:0:0:50'],true);
 assert.equal(c.bestiaryState.regions[0].domain,true,'region dominion');
 assert.equal(c.bestiaryState.domains,1);
 assert.ok(c.gold>=160,'dominion gold included');
 assert.ok((c.potions.hp1||0)>=2,'dominion potions');
 // Dominion bonus applies on next encounter in zone
 s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('b').data);
 assert.equal(s.bestiaryDomains[0],true);
 assert.equal(content.regionDominionBonus(s,0),.012);
 assert.equal(content.atlasDominionBonus(s),0);
 db.close();
});

test('account can hold up to four characters with isolated inventory',()=>{
 const db=new DatabaseSync(':memory:');schema(db);const g=game(db,{clock:()=>100000});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('acc','acc','test',0);
 const a=g.create('acc','Uno','war');assert.equal(a.character.id,'acc');assert.equal(a.roster.filter(s=>!s.empty).length,1);
 const b=g.create('acc','Dois','mage','f');assert.notEqual(b.character.id,'acc');assert.equal(b.roster.filter(s=>!s.empty).length,2);
 g.create('acc','Tres','ranger');g.create('acc','Quatro','cleric');
 assert.throws(()=>g.create('acc','Cinco','necro'));
 const roster=g.roster('acc');assert.equal(roster.filter(s=>!s.empty).length,4);assert.equal(roster.find(s=>s.id===b.character.id).gender,'f');
 db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)').run('only','acc','Espada','weapon',0,1,0,'hunt',10,'{}');
 assert.equal(g.state('acc').items.some(i=>i.id==='only'),true);
 assert.equal(g.state(b.character.id).items.some(i=>i.id==='only'),false);
 assert.throws(()=>g.remove('other',b.character.id));
 g.remove('acc',b.character.id);assert.equal(g.roster('acc').filter(s=>!s.empty).length,3);assert.equal(g.owned('acc',b.character.id),null);
 db.close();
});

test('QoL P1 dailies claim and death log',()=>{
 const db=new DatabaseSync(':memory:');schema(db);let now=1_700_000_000_000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('qol','qol','test',0);
 g.create('qol','Diario','war');
 const st=g.state('qol').character;
 assert.ok(st.dailies?.quests?.length===5);
 assert.equal(st.dailies.claimed,false);
 assert.ok(st.dailies.quests.every(q=>q.how&&q.reward>0));
 assert.ok(st.dailies.totalGold>200);
 assert.equal(st.dailies.seasonBonus,40);
 assert.ok(st.season?.sources?.length>=3);
 assert.ok(st.season.milestones.length>=6);
 assert.ok(st.season.milestones.every(m=>m.how&&m.gold>0&&m.rewardText));
 assert.throws(()=>g.action('qol',{action:'claimDaily'}));
 const save=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('qol').data);
 assert.ok(save.dailies?.quests);
 save.dailies.quests.forEach(q=>{q.prog=q.need;});
 save.deathLog=[{at:now,mode:'hunt',zone:0,enemy:'Teste',cause:'Sem poções de vida',level:1}];
 save.lastDeath={seq:1,at:now,mode:'hunt',zone:1,enemy:'Teste',cause:'Sem poções de vida',level:1,tips:[{id:'buy-potion',label:'Comprar poções',act:'cons'}]};
 const goldBefore=db.prepare('SELECT gold FROM characters WHERE id=?').get('qol').gold;
 const packGold=st.dailies.totalGold;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save),'qol');
 const claimed=g.action('qol',{action:'claimDaily'}).character;
 assert.equal(claimed.dailies.claimed,true);
 assert.equal(claimed.gold,goldBefore+packGold);
 assert.ok((claimed.materials?.['mob:0:0']||0)>=3);
 assert.equal(claimed.deathLog[0].enemy,'Teste');
 assert.equal(claimed.lastDeath?.seq,1);
 assert.throws(()=>g.action('qol',{action:'claimDaily'}));
 db.prepare('INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES(?,?,?,?,?,?,?,?,?,?)')
  .run('share1','qol','Espada de Teste','weapon',0,1,2,'hunt',20,'{}');
 const shared=g.action('qol',{action:'shareItem',itemId:'share1'}).character;
 assert.match(shared.lastEvent,/compartilhado/i);
 const afterDaily=g.state('qol').character;
 assert.equal(afterDaily.season?.name,'Vigília I');
 assert.ok(afterDaily.season.xp>=40);
 const save2=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('qol').data);
 save2.season={id:'vigilia-1',xp:50,claims:{},badges:{}};
 const potsBefore=save2.potions?.hp2||0;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save2),'qol');
 const gold2=db.prepare('SELECT gold FROM characters WHERE id=?').get('qol').gold;
 const mile=g.action('qol',{action:'claimSeason',key:'s1'}).character;
 assert.equal(mile.season.milestones.find(m=>m.id==='s1').claimed,true);
 assert.equal(mile.gold,gold2+120);
 assert.ok((mile.potions?.hp2||0)>=potsBefore+4);
 const save3=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('qol').data);
 save3.season={id:'vigilia-1',xp:280,claims:{s1:true},badges:{}};
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save3),'qol');
 const mile3=g.action('qol',{action:'claimSeason',key:'s3'}).character;
 assert.equal(mile3.season.badges?.s3,'Vigilante Temperado');
 assert.equal(mile3.seasonTitle,'Vigilante Temperado');
 assert.equal(mile3.activeTitle?.name,'Vigilante Temperado');
 assert.equal(mile3.activeTitle?.fx,'ember');
 assert.ok(mile3.auras?.ember_ring);
 assert.match(mile3.lastEvent,/Vigilante Temperado|Título|Aura/i);
 // s1 claimed · s2 still open (and ready at 280 XP) — next aponta o primeiro não resgatado.
 assert.equal(mile3.season.next?.id,'s2');
 assert.equal(mile3.season.next?.ready,true);
 assert.ok(mile3.season.next?.rewardText);
 const save4=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('qol').data);
 save4.season={id:'vigilia-1',xp:420,claims:{s1:true,s2:true,s3:true},badges:{s3:'Vigilante Temperado'}};
 save4.auras={ember_ring:true};save4.pets={};
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save4),'qol');
 const beforePet=g.state('qol').character.stats.damage;
 const milePet=g.action('qol',{action:'claimSeason',key:'s4'}).character;
 assert.ok(milePet.pets?.umbral_moth);
 assert.equal(milePet.pet,'umbral_moth');
 assert.ok(milePet.petState?.active?.buffText);
 assert.ok(milePet.stats.damage>beforePet);
 g.action('qol',{action:'equipPet',key:'none'});
 assert.equal(g.state('qol').character.pet,null);
 db.close();
});

test('offline policy: 12h cap, full rate then efficiency, short batches keep parity',()=>{
 assert.equal(content.OFFLINE_MAX_MS,12*3_600_000);
 assert.equal(content.OFFLINE_FULL_MS,2*3_600_000);
 assert.equal(content.OFFLINE_EFFICIENCY,.45);
 assert.equal(content.offlineRewardMult(0),1);
 assert.equal(content.offlineRewardMult(content.OFFLINE_FULL_MS-1),1);
 assert.equal(content.offlineRewardMult(content.OFFLINE_FULL_MS),1);
 assert.equal(content.offlineRewardMult(content.OFFLINE_FULL_MS+1),content.OFFLINE_EFFICIENCY);
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('off','off','test',0);
 g.create('off','Offline','war');
 g.action('off',{action:'start',mode:'gather',prof:'mining',zone:0});
 now+=13*3_600_000;
 let v=g.state('off',true);
 assert.equal(v.character.lastOffline?.capped,true);
 assert.equal(v.character.lastOffline?.maxHours,12);
 assert.equal(v.character.offlinePolicy.maxHours,12);
 assert.ok(v.character.catchupSeconds>0);
 // Cap keeps at most 12h of wall progress pending (interval 6s → ≤7200 ticks).
 assert.ok(v.character.catchupSeconds<=12*3600);
 for(let i=0;i<80&&v.character.catchupSeconds;i++){g.tickBatch(10);v=g.state('off',true);}
 assert.equal(v.character.catchupSeconds,0);
 assert.ok(v.character.prof.mining.total>0);
 db.close();
});

test('loot pity boosts drop chance and forces a drop after dry streak',()=>{
 assert.equal(content.pityDropBonus(0),0);
 assert.ok(content.pityDropBonus(10)>content.pityDropBonus(5));
 assert.equal(content.pityDropBonus(100),.24);
 const boosted=content.pityRarityOdds([82,14,3.2,.7,.1],20);
 assert.ok(boosted[2]+boosted[3]+boosted[4]>(3.2+.7+.1));
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 // Low roll so hero hits land; forceDrop still gates the pity path.
 const g=game(db,{clock:()=>now,random:()=>.2});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('pity','pity','test',0);
 g.create('pity','Pity','war');
 const read=()=>JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('pity').data);
 const write=s=>db.prepare('UPDATE characters SET data=?,level=? WHERE id=?').run(JSON.stringify(s),s.level,'pity');
 g.action('pity',{action:'start',mode:'hunt',zone:0});
 const primed=read();
 primed.loot.dry=content.pityDropForce;
 primed.loot.rareDry=5;
 primed.activity.enemyHp=1;
 primed.activity.recovery=0;
 primed.activity.positions={hero:.25,enemy:.37,servant:.34};
 primed.activity.attackClock={hero:.9,enemy:999};
 write(primed);
 now+=1000;
 const after=g.state('pity').character;
 assert.ok(after.kills>=1);
 assert.equal(after.loot.dry,0);
 assert.match(after.lastEvent,/Equipamento encontrado/);
 assert.match(after.lastEvent,/Pity/);
 assert.ok((after.recentLoot||[]).some(i=>i.slot)||after.lastLoot?.slot);
 db.close();
});

test('pacing assert: minutes-to-level and hits-to-kill stay in band',async()=>{
 await import('../tools/pacing-assert.mjs');
});

test('material pity forces a combat mat and level milestones pay gold',()=>{
 assert.equal(content.pityMatBonus(0),0);
 assert.ok(content.pityMatBonus(20)>content.pityMatBonus(5));
 assert.deepEqual(content.levelMilestone(20),{gold:160,potions:{hp1:1,mp1:0}});
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000,rolls=[.99,.99,.99,.99,.2];
 const g=game(db,{clock:()=>now,random:()=>{const r=rolls.shift();return r==null?.2:r;}});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('mat','mat','test',0);
 g.create('mat','Matpity','war');
 const read=()=>JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('mat').data);
 const write=(s,gold)=>db.prepare('UPDATE characters SET data=?,level=?,gold=? WHERE id=?').run(JSON.stringify(s),s.level,gold??db.prepare('SELECT gold FROM characters WHERE id=?').get('mat').gold,'mat');
 g.action('mat',{action:'start',mode:'hunt',zone:0});
 const primed=read();
 primed.loot.powerDry=content.pityMatForce;
 primed.loot.dry=0;
 primed.activity.enemyHp=1;
 primed.activity.recovery=0;
 primed.activity.positions={hero:.25,enemy:.37,servant:.34};
 primed.activity.attackClock={hero:.9,enemy:999};
 primed.level=9;primed.xp=content.xpNeed(9)-2;
 write(primed);
 now+=1000;
 const after=g.state('mat').character;
 assert.ok(after.kills>=1);
 assert.equal(after.loot.powerDry,0);
 assert.match(after.lastEvent,/Pity.*material|material/i);
 assert.ok(after.level>=10);
 assert.ok(after.levelMilestones?.[10]);
 assert.match(after.lastEvent,/Marco Nv\.10/);
 db.close();
});

test('subclass respec grants one free swap after trial and charges gold after',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>Date.now(),random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('sub','sub','test',0);
 g.create('sub','Subpath','war');
 const read=()=>JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('sub').data);
 const write=(s,gold)=>db.prepare('UPDATE characters SET data=?,level=?,gold=? WHERE id=?').run(JSON.stringify(s),s.level,gold??0,'sub');
 let s=read();s.subclass=0;s.subclassRespecFree=1;s.level=20;s.oaths={0:1};write(s,0);
 const free=g.action('sub',{action:'subclassRespec',index:1}).character;
 assert.equal(free.subclass,1);
 assert.equal(free.subclassRespecFree,0);
 assert.deepEqual(free.oaths,{});
 assert.match(free.lastEvent,/gratuita/i);
 assert.throws(()=>g.action('sub',{action:'subclassRespec',index:0}),/ouro|◈|saldo|insuficiente/i);
 s=read();write(s,500+50*20);
 const paid=g.action('sub',{action:'subclassRespec',index:2}).character;
 assert.equal(paid.subclass,2);
 assert.equal(paid.gold,0);
 db.close();
});

test('regional contracts rotate daily and claim with season XP',()=>{
 const db=new DatabaseSync(':memory:');schema(db);let now=1_700_000_000_000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('ctr','ctr','test',0);
 g.create('ctr','Contratado','war');
 const st=g.state('ctr').character;
 assert.ok(st.contracts?.quests?.length===4);
 assert.equal(st.contracts.claimed,false);
 assert.ok(st.contracts.quests.every(q=>q.how&&q.reward>0&&Number.isInteger(q.zone)));
 assert.equal(new Set(st.contracts.quests.map(q=>q.kind)).size,4);
 assert.throws(()=>g.action('ctr',{action:'claimContracts'}));
 const goldBefore=db.prepare('SELECT gold FROM characters WHERE id=?').get('ctr').gold;
 const seasonBefore=st.season.xp;
 const save=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('ctr').data);
 save.contracts.quests.forEach(q=>{q.prog=q.need;});
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save),'ctr');
 const claimed=g.action('ctr',{action:'claimContracts'}).character;
 assert.equal(claimed.contracts.claimed,true);
 assert.equal(claimed.gold,goldBefore+st.contracts.totalGold);
 assert.ok(claimed.season.xp>=seasonBefore+st.contracts.seasonBonus);
 assert.throws(()=>g.action('ctr',{action:'claimContracts'}));
 const leg=claimed.legacyState;
 assert.ok(leg);
 assert.equal(leg.axisCap,20);
 assert.equal(leg.axes.length,4);
 assert.equal(leg.unlocked,false);
 db.close();
});

test('recipe discovery unlocks from materials and guild/party social',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>1_700_000_000_000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('soc','soc','test',0);
 g.create('soc','SocialA','war');
 g.create('soc','SocialB','ranger');
 const a=g.roster('soc').find(s=>s.name==='SocialA');
 const b=g.roster('soc').find(s=>s.name==='SocialB');
 const save=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get(a.id).data);
 save.materials={};
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save),a.id);
 // gather-like mat via deposit path: action brew needs herbs — seed then brew discovers
 const s2=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get(a.id).data);
 s2.materials={'herb:0:0':5,'mining:0:0':0};
 db.prepare('UPDATE characters SET data=?,gold=50 WHERE id=?').run(JSON.stringify(s2),a.id);
 const afterBrew=g.action(a.id,{action:'brew',key:'hp1',count:1}).character;
 assert.ok(afterBrew.recipeDiscovery.known>=1);
 const guild=g.action(a.id,{action:'guildCreate',name:'Vigilantes',tag:'VIG'}).character;
 assert.equal(guild.guild.tag,'VIG');
 assert.ok(guild.guild.code);
 assert.equal(guild.guild.cap,40);
 assert.ok(Array.isArray(guild.guild.roster)&&guild.guild.roster.length===1);
 assert.equal(guild.guild.roster[0].leader,true);
 const joined=g.action(b.id,{action:'guildJoin',code:guild.guild.code}).character;
 assert.equal(joined.guild.tag,'VIG');
 assert.equal(joined.guild.members,2);
 assert.ok(joined.guild.roster.some(m=>m.name==='SocialB'&&m.you));
 assert.equal(joined.guild.avgLevel>=1,true);
 assert.ok(joined.guild.powerSum>=0);
 const motd=g.action(a.id,{action:'guildSetMotd',text:'Vigília à meia-noite'}).character;
 assert.equal(motd.guild.motd,'Vigília à meia-noite');
 const oldCode=motd.guild.code;
 const regen=g.action(a.id,{action:'guildRegenCode'}).character;
 assert.ok(regen.guild.code&&regen.guild.code!==oldCode);
 g.action(a.id,{action:'partyInvite',name:'SocialB'});
 const pending=g.state(b.id).character;
 assert.ok(pending.partyInvite?.expires>0,'convite pendente exportado');
 assert.equal(pending.partyInvite.leaderName,'SocialA');
 const party=g.action(b.id,{action:'partyAccept'}).character;
 assert.ok(party.party?.members?.length>=2);
 assert.equal(party.party.cap,3);
 assert.equal(party.partyInvite,null);
 assert.ok(party.party.members.every(m=>m.cls&&m.level>=1));
 // start de atividade não dissolve party (presence leave ≠ partyLeave)
 g.action(a.id,{action:'start',mode:'hunt',zone:0});
 assert.ok(g.state(a.id).character.party?.members?.length>=2);
 assert.ok(g.state(b.id).character.party?.members?.length>=2);
 g.partyDisconnect(a.id);
 assert.equal(g.state(a.id).character.party,null);
 assert.ok(g.state(b.id).character.party);
 const tower=g.ranking('tower',0,{bracket:'1-20'});
 assert.equal(tower.bracket,'1-20');
 assert.ok(Array.isArray(tower.brackets)&&tower.brackets.length===3);
 db.close();
});

test('legacy view exposes caps and invest respects axis ceiling',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>1_700_000_000_000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('leg','leg','test',0);
 g.create('leg','Veterano','war');
 const save=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('leg').data);
 Object.assign(save,{level:100,legacyXP:160000,legacy:{power:19,survive:0,fortune:0,craft:0}});
 db.prepare('UPDATE characters SET data=?,level=100 WHERE id=?').run(JSON.stringify(save),'leg');
 const view=g.state('leg').character;
 assert.equal(view.legacyState.unlocked,true);
 assert.ok(view.legacyState.available>=1);
 assert.equal(view.legacyState.axes.find(a=>a.key==='power').rank,19);
 const next=g.action('leg',{action:'legacy',key:'power'}).character;
 assert.equal(next.legacy.power,20);
 assert.throws(()=>g.action('leg',{action:'legacy',key:'power'}));
 db.close();
});


test('tower weekly claim and ranking category',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 let now=Date.UTC(2026,10,30,12,0,0);
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('tw','tw','test',0);
 g.create('tw','Torreiro','war');
 const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('tw').data);
 s.level=20;s.towerRecord=7;s.towerWeek={id:'2026-W49',best:7,claimed:false,bracket:'1-20'};
 db.prepare('UPDATE characters SET data=?,level=20 WHERE id=?').run(JSON.stringify(s),'tw');
 // keep week id matching clock
 const view=g.state('tw').character;
 assert.equal(view.towerWeek.bracket,'1-20');
 const lowGold=view.towerWeek.rewardGold;
 s.towerWeek={id:view.towerWeek.id,best:7,claimed:false,bracket:'1-20'};
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(s),'tw');
 const before=db.prepare('SELECT gold FROM characters WHERE id=?').get('tw').gold;
 const claimed=g.action('tw',{action:'claimTowerWeek'}).character;
 assert.equal(claimed.towerWeek.claimed,true);
 assert.equal(claimed.gold-before,lowGold);
 assert.throws(()=>g.action('tw',{action:'claimTowerWeek'}));
 const rank=g.ranking('tower',0,{selfName:'Torreiro'});
 assert.equal(rank.category,'tower');
 assert.ok(rank.rows.some(r=>r.name==='Torreiro'&&r.score>=7));
 // bracket 51+ pays more for same floor
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('tw2','tw2','test',0);
 g.create('tw2','Torreiro51','war');
 const s2=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('tw2').data);
 s2.level=55;s2.towerRecord=7;s2.towerWeek={id:view.towerWeek.id,best:7,claimed:false,bracket:'51+'};
 db.prepare('UPDATE characters SET data=?,level=55 WHERE id=?').run(JSON.stringify(s2),'tw2');
 const hi=g.state('tw2').character.towerWeek;
 assert.ok(hi.rewardGold>lowGold);
 const weekRank=g.ranking('towerWeek',0,{bracket:'1-20',selfName:'Torreiro'});
 assert.equal(weekRank.category,'towerWeek');
 assert.equal(weekRank.bracket,'1-20');
 assert.ok(weekRank.rows.some(r=>r.name==='Torreiro'&&r.score>=7));
 assert.ok(!weekRank.rows.some(r=>r.name==='Torreiro51'));
 db.close();
});

test('party leader dungeon start rallies idle mates',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>1_700_000_000_000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('pty','pty','test',0);
 g.create('pty','LiderDG','war');
 g.create('pty','MateDG','ranger');
 const a=g.roster('pty').find(s=>s.name==='LiderDG');
 const b=g.roster('pty').find(s=>s.name==='MateDG');
 for(const id of [a.id,b.id]){
  const save=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get(id).data);
  save.level=10;
  db.prepare('UPDATE characters SET data=?,level=10 WHERE id=?').run(JSON.stringify(save),id);
 }
 g.action(a.id,{action:'partyInvite',name:'MateDG'});
 g.action(b.id,{action:'partyAccept'});
 const started=g.action(a.id,{action:'start',mode:'dungeon',zone:0,difficulty:0,tower:false}).character;
 assert.equal(started.activity?.mode,'dungeon');
 assert.match(started.lastEvent,/party \+1/);
 const mate=g.state(b.id).character;
 assert.equal(mate.activity?.mode,'dungeon');
 assert.equal(mate.activity?.z,0);
 assert.equal(mate.activity?.tower,false);
 // tower does not rally
 g.action(a.id,{action:'stop'});
 g.action(b.id,{action:'stop'});
 g.action(a.id,{action:'start',mode:'dungeon',zone:0,difficulty:0,tower:true});
 assert.equal(g.state(b.id).character.activity,null);
 db.close();
});

test('subclass penalties apply authoritative sustain/damage trade-offs',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('pen','pen','test',0);
 const bare=g.create('pen','Penal','war').character.stats;
 const save=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('pen').data);
 save.subclass=0;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save),'pen');
 const fury=g.state('pen').character.stats;
 assert.ok(fury.damage>bare.damage,'fúria ainda aumenta dano');
 // With hp penalty .90 on top of no hp bonus, fury path should not out-sustain bare HP.
 assert.ok(fury.hp<=bare.hp,'trade-off de PV aplicado');
 save.subclass=1;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(save),'pen');
 const guard=g.state('pen').character.stats;
 assert.ok(guard.hp>fury.hp,'caminho tanque tem mais PV');
 assert.ok(guard.damage<fury.damage,'caminho tanque tem menos dano');
 const cards=g.state('pen').character.subclassCards;
 assert.ok(cards[0].penaltyLines?.length>=1);
 db.close();
});

test('death tax takes a light gold fee from level 20',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 let now=100000;
 const g=game(db,{clock:()=>now,random:()=>.5});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('die','die','test',0);
 g.create('die','Mortal','war');
 const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('die').data);
 s.level=25;s.hp=1;s.potions={};s.guard=0;s.buffs={};
 s.activity={mode:'hunt',z:0,wave:1,index:0,creatureKey:'0:0',enemy:{name:'Algoz',hp:5000,atk:9999,xp:1,gold:1},enemyHp:5000,attackClock:{hero:9999,enemy:0},effects:{},heroEffects:{},control:0,positions:{hero:.25,enemy:.75},encounter:1,masteryBonus:0,affixes:[],dodge:0};
 db.prepare('UPDATE characters SET data=?,level=25,gold=1000 WHERE id=?').run(JSON.stringify(s),'die');
 now+=5000;
 const after=g.state('die').character;
 assert.equal(after.activity,null);
 assert.ok((after.lastDeath?.goldLost||0)>0,'taxa de ouro registrada');
 assert.ok(after.gold<1000);
 assert.ok(after.gold>=700);
 db.close();
});

test('craft and workshop accept gear stored in the vault',()=>{
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000,random:()=>0});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('v','v','test',0);
 g.create('v','Vaultor','war');
 const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('v').data);
 s.level=20;s.craft={level:20,xp:0,success:0,fail:0,failStreak:0};
 s.materials={'mining:0:0':40,'mining:1:0':40,'wood:1:0':40,'herb:1:0':40,'mob:1:0':40,'mob:0:0':40};
 db.prepare('UPDATE characters SET data=?,level=20,gold=5000 WHERE id=?').run(JSON.stringify(s),'v');
 const id='vault-base-1';
 db.prepare("INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data,equipped,spent,escrow,starter) VALUES(?,?,?,?,?,?,?,'craft',0,?,0,0,0,0)")
  .run(id,'v','Base','weapon',0,1,1,JSON.stringify({vault:true,baseMods:{damage:2},upgrade:0,quality:1}));
 const quote=g.craftQuote('v',{zone:1,slot:'weapon',baseId:id,grades:{}});
 assert.equal(quote.checks.find(c=>c.label==='Peça base').ok,true);
 const view=g.state('v');
 assert.ok(view.vault.some(i=>i.id===id&&i.craftBaseAvailable));
 const need=view.vault.find(i=>i.id===id).upgradeQuote;
 const cur=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('v').data);
 for(const [k,n] of Object.entries(need.req||{}))cur.materials[k]=(cur.materials[k]||0)+n+5;
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(cur),'v');
 g.action('v',{action:'upgrade',itemId:id});
 const data=JSON.parse(db.prepare('SELECT data FROM items WHERE id=?').get(id).data);
 assert.equal(data.upgrade,1);
 assert.equal(data.vault,true);
 db.close();
});

test('season soft reset archives badges without wiping the character',async()=>{
 const {softResetCharacterData}=await import('./season-reset.mjs');
 const next=softResetCharacterData({
  season:{id:'vigilia-1',xp:400,claims:{s1:true,s3:true},badges:{s3:'Vigilante Temperado'}},
  seasonTitle:'Vigilante Temperado',
  level:40,legacyXP:100,gold:999
 });
 assert.equal(next.season.xp,0);
 assert.deepEqual(next.season.claims,{});
 assert.equal(next.seasonTitle,null);
 assert.equal(next.seasonHistory[0].title,'Vigilante Temperado');
 assert.equal(next.level,40);
 assert.equal(next.legacyXP,100);
});
