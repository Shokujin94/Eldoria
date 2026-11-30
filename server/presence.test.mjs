import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import * as presence from './presence.mjs';
import {schema,game} from './game.mjs';

test('presence upsert lists peers and expires stale entries',()=>{
 presence.reset();
 const self=presence.upsert('a',{name:'Alda',cls:'war',level:12,gender:'f',title:{name:'O Sobrevivente',rarity:0}},{x:.4,y:.5,facingLeft:true});
 assert.equal(self.name,'Alda');
 assert.equal(self.gender,'f');
 assert.equal(self.facingLeft,true);
 assert.deepEqual(self.title,{name:'O Sobrevivente',rarity:0});
 presence.upsert('b',{name:'Beta',cls:'mage',level:8},{x:.55,y:.62});
 assert.deepEqual(presence.list('a').map(p=>p.name),['Beta']);
 assert.equal(presence.upsert('a',{name:'Alda',cls:'war',level:12},{x:2,y:.5}),null);
 assert.equal(presence.leave('b'),true);
 assert.equal(presence.list('a').length,0);
 presence.reset();
 presence.upsert('c',{name:'Cora',cls:'ranger',level:3},{x:.2,y:.3});
 assert.equal(presence.list(null,Date.now()+presence.STALE_MS+1).length,0);
});

test('presence rejects invalid vocation and clamps coordinates',()=>{
 presence.reset();
 assert.equal(presence.upsert('x',{name:'X',cls:'dragon',level:1},{x:.5,y:.5}),null);
 assert.equal(presence.upsert('',{name:'X',cls:'war',level:1},{x:.5,y:.5}),null);
 const p=presence.upsert('y',{name:'Yuri',cls:'cleric',level:99},{x:.1234,y:.9876,facingLeft:false});
 assert.equal(p.x,.123);
 assert.equal(p.y,.988);
 assert.equal(p.facingLeft,false);
});

test('presence say broadcasts speech to city peers and survives upsert',()=>{
 presence.reset();
 presence.upsert('a',{name:'Alda',cls:'war',level:12},{x:.4,y:.5});
 presence.upsert('b',{name:'Beta',cls:'mage',level:8},{x:.55,y:.62});
 assert.equal(presence.say('a','Olá Vespera',42),true);
 assert.equal(presence.say('ghost','Nope',1),false);
 const seen=presence.list('b').find(p=>p.name==='Alda');
 assert.deepEqual(seen.speech,{text:'Olá Vespera',id:42,at:seen.speech.at});
 presence.upsert('a',{name:'Alda',cls:'war',level:12},{x:.41,y:.51});
 const kept=presence.list('b').find(p=>p.name==='Alda');
 assert.equal(kept.speech.id,42);
 assert.equal(kept.speech.text,'Olá Vespera');
 const expired=presence.list('b',Date.now()+presence.SPEECH_MS+1).find(p=>p.name==='Alda');
 assert.ok(expired);
 assert.equal(expired.speech,undefined);
});

test('HTTP presence is city-only and excludes self',{timeout:20000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'eldoria-presence-'));
 let child;
 async function start(){
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),env:{...process.env,DB_PATH:join(dir,'test.sqlite'),PORT:'0',HOST:'127.0.0.1',ALLOWED_ORIGINS:'http://localhost:8000'},stdio:['ignore','pipe','pipe']});
  const port=await new Promise((resolve,reject)=>{
   let log='';
   const timer=setTimeout(()=>reject(Error('Startup timeout')),7000);
   child.stdout.on('data',c=>{log+=c;const m=log.match(/Eldoria online API (\d+)/);if(m){clearTimeout(timer);resolve(+m[1]);}});
   child.once('error',e=>{clearTimeout(timer);reject(e);});
   child.once('exit',c=>{clearTimeout(timer);reject(Error('Server exit '+c));});
  });
  return 'http://127.0.0.1:'+port;
 }
 async function stop(){if(child&&child.exitCode===null){const done=once(child,'exit');child.kill('SIGTERM');await done;}child=null;}
 const send=async(base,path,method='GET',payload,token)=>{
  const r=await fetch(base+path,{method,headers:{...(payload?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
  return {status:r.status,body:await r.json()};
 };
 try{
  const base=await start();
  const a=await send(base,'/auth/register','POST',{username:'alda',password:'Senha de teste 123!'});
  const b=await send(base,'/auth/register','POST',{username:'beta',password:'Senha de teste 123!'});
  assert.equal(a.status,200);assert.equal(b.status,200);
  const aChar=await send(base,'/character','POST',{name:'Alda',cls:'war'},a.body.token);
  const bChar=await send(base,'/character','POST',{name:'Beta',cls:'mage'},b.body.token);
  assert.equal(aChar.status,201);assert.equal(bChar.status,201);
  assert.equal((await send(base,'/character/select','POST',{id:aChar.body.character.id},a.body.token)).status,200);
  assert.equal((await send(base,'/character/select','POST',{id:bChar.body.character.id},b.body.token)).status,200);
  const pub=await send(base,'/presence','POST',{x:.42,y:.55,facingLeft:true},a.body.token);
  assert.equal(pub.status,200);
  assert.equal(pub.body.players.length,0);
  const see=await send(base,'/presence','POST',{x:.5,y:.6},b.body.token);
  assert.equal(see.status,200);
  assert.equal(see.body.players.length,1);
  assert.equal(see.body.players[0].name,'Alda');
  assert.equal(see.body.players[0].cls,'war');
  assert.equal(see.body.players[0].facingLeft,true);
  assert.ok(!JSON.stringify(see.body).includes('password'));
  assert.equal((await send(base,'/presence','POST',{x:9,y:.5},a.body.token)).status,400);
  assert.equal((await send(base,'/action','POST',{action:'start',mode:'train',zone:0},a.body.token)).status,200);
  const after=await send(base,'/presence','GET',null,b.body.token);
  assert.equal(after.status,200);
  assert.equal(after.body.players.length,0);
  assert.equal((await send(base,'/presence','POST',{leave:true},b.body.token)).status,200);
 }finally{
  await stop();
  await rm(dir,{recursive:true,force:true});
 }
});

test('presence title comes from earned server title while in city',()=>{
 presence.reset();
 const db=new DatabaseSync(':memory:');schema(db);
 const g=game(db,{clock:()=>100000});
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('t','t','test',0);
 g.create('t','Titular','war');
 const s=JSON.parse(db.prepare('SELECT data FROM characters WHERE id=?').get('t').data);
 s.kills=1000;s.title='survive';
 db.prepare('UPDATE characters SET data=? WHERE id=?').run(JSON.stringify(s),'t');
 const view=g.state('t').character;
 assert.equal(view.activeTitle.name,'O Sobrevivente');
 const entry=presence.upsert('t',{name:view.name,cls:view.cls,level:view.level,title:{name:view.activeTitle.name,rarity:view.activeTitle.rarity}},{x:.3,y:.4});
 assert.deepEqual(entry.title,{name:'O Sobrevivente',rarity:0});
});

test('presence emote is cosmetic and expires from public view',()=>{
 presence.reset();
 const self=presence.upsert('e',{name:'Echo',cls:'mage',level:3,title:{name:'Brado',rarity:1}},{x:.2,y:.3});
 assert.ok(self);
 assert.equal(presence.emote('e','wave'),true);
 assert.equal(presence.emote('e','nope'),false);
 const seen=presence.list('other');
 assert.equal(seen.length,1);
 assert.equal(seen[0].emote.key,'wave');
 assert.ok(Number.isFinite(seen[0].emote.at));
 const entryAge=presence.list(null,Date.now()+presence.EMOTE_MS+50);
 assert.equal(entryAge[0]?.emote,undefined);
 presence.reset();
});
