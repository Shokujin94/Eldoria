// Guilda cosmética + party leve (in-memory). Sem economia compartilhada.
import {randomUUID} from 'node:crypto';

export const TOWER_BRACKETS=Object.freeze([
 {id:'1-20',label:'Nv. 1–20',min:1,max:20},
 {id:'21-50',label:'Nv. 21–50',min:21,max:50},
 {id:'51+',label:'Nv. 51+',min:51,max:999}
]);

export function towerBracketId(level){
 const n=Math.max(1,level|0);
 if(n<=20)return '1-20';
 if(n<=50)return '21-50';
 return '51+';
}

export function towerBracketMeta(id){
 return TOWER_BRACKETS.find(b=>b.id===id)||TOWER_BRACKETS[0];
}

export function ensureGuildSchema(db){
 db.exec(`CREATE TABLE IF NOT EXISTS guilds(
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  tag TEXT UNIQUE NOT NULL,
  code TEXT UNIQUE NOT NULL,
  leader TEXT NOT NULL,
  created INTEGER NOT NULL,
  motd TEXT NOT NULL DEFAULT ''
 );
 CREATE TABLE IF NOT EXISTS guild_members(
  character_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  joined INTEGER NOT NULL
 );`);
 try{db.exec(`ALTER TABLE guilds ADD COLUMN motd TEXT NOT NULL DEFAULT ''`);}catch{/* already present */}
}

const TAG_RE=/^[A-Z0-9]{2,4}$/;
const NAME_RE=/^[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 '._-]{1,23}$/;
const CODE_RE=/^[A-Z0-9]{6}$/;
const MOTD_MAX=120;

function makeCode(){
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 let out='';
 for(let i=0;i<6;i++)out+=alphabet[Math.floor(Math.random()*alphabet.length)];
 return out;
}

function sanitizeMotd(raw){
 const text=String(raw??'').replace(/\s+/g,' ').trim();
 if(text.length>MOTD_MAX)return null;
 return text;
}

function guildStats(roster){
 const levels=roster.map(m=>m.level|0);
 const powers=roster.map(m=>m.power|0);
 const vocations={};
 for(const m of roster)vocations[m.cls]=(vocations[m.cls]|0)+1;
 const n=roster.length||1;
 return {
  avgLevel:Math.round(levels.reduce((a,b)=>a+b,0)/n),
  powerSum:powers.reduce((a,b)=>a+b,0),
  vocations
 };
}

export function guildView(db,characterId,{onlineIds=null}={}){
 const row=db.prepare('SELECT g.id,g.name,g.tag,g.code,g.leader,g.created,g.motd FROM guild_members m JOIN guilds g ON g.id=m.guild_id WHERE m.character_id=?').get(characterId);
 if(!row)return null;
 const rosterRows=db.prepare(`SELECT c.id,c.name,c.cls,c.level,c.power,m.joined
  FROM guild_members m JOIN characters c ON c.id=m.character_id
  WHERE m.guild_id=?
  ORDER BY CASE WHEN c.id=? THEN 0 ELSE 1 END, m.joined ASC`).all(row.id,row.leader);
 const online=onlineIds instanceof Set?onlineIds:null;
 const roster=rosterRows.map(m=>({
  id:m.id,name:m.name,cls:m.cls,level:m.level,power:m.power,
  leader:m.id===row.leader,you:m.id===characterId,joined:m.joined,
  online:online?online.has(m.id):false
 }));
 const you=roster.find(m=>m.you);
 const leader=roster.find(m=>m.leader);
 const stats=guildStats(roster);
 const ageDays=Math.max(0,Math.floor((Date.now()-(row.created|0))/86_400_000));
 return {
  id:row.id,name:row.name,tag:row.tag,members:roster.length,cap:40,created:row.created,
  ageDays,motd:row.motd||'',
  leader:row.leader===characterId,
  leaderId:row.leader,
  leaderName:leader?.name||null,
  youJoined:you?.joined||null,
  code:row.leader===characterId?row.code:undefined,
  avgLevel:stats.avgLevel,
  powerSum:stats.powerSum,
  vocations:stats.vocations,
  roster
 };
}

export function guildCreate(db,characterId,name,tag,now,fail){
 if(db.prepare('SELECT 1 FROM guild_members WHERE character_id=?').get(characterId))fail('Já está em uma guilda.');
 const cleanName=String(name||'').trim();
 const cleanTag=String(tag||'').trim().toUpperCase();
 if(!NAME_RE.test(cleanName))fail('Nome de guilda inválido (2–24).');
 if(!TAG_RE.test(cleanTag))fail('Tag inválida (2–4 letras/números).');
 if(db.prepare('SELECT 1 FROM guilds WHERE name=? COLLATE NOCASE').get(cleanName))fail('Nome já usado.');
 if(db.prepare('SELECT 1 FROM guilds WHERE tag=?').get(cleanTag))fail('Tag já usada.');
 let code=makeCode();
 for(let i=0;i<8&&db.prepare('SELECT 1 FROM guilds WHERE code=?').get(code);i++)code=makeCode();
 const id=randomUUID();
 db.prepare('INSERT INTO guilds(id,name,tag,code,leader,created,motd) VALUES(?,?,?,?,?,?,?)').run(id,cleanName,cleanTag,code,characterId,now,'');
 db.prepare('INSERT INTO guild_members(character_id,guild_id,joined) VALUES(?,?,?)').run(characterId,id,now);
 return guildView(db,characterId);
}

export function guildJoin(db,characterId,code,now,fail){
 if(db.prepare('SELECT 1 FROM guild_members WHERE character_id=?').get(characterId))fail('Já está em uma guilda.');
 const clean=String(code||'').trim().toUpperCase();
 if(!CODE_RE.test(clean))fail('Código inválido.');
 const g=db.prepare('SELECT id FROM guilds WHERE code=?').get(clean);
 if(!g)fail('Guilda não encontrada.');
 const n=db.prepare('SELECT count(*) n FROM guild_members WHERE guild_id=?').get(g.id).n;
 if(n>=40)fail('Guilda cheia (40).');
 db.prepare('INSERT INTO guild_members(character_id,guild_id,joined) VALUES(?,?,?)').run(characterId,g.id,now);
 return guildView(db,characterId);
}

export function guildLeave(db,characterId,fail){
 const m=db.prepare('SELECT guild_id FROM guild_members WHERE character_id=?').get(characterId);
 if(!m)fail('Fora de guilda.');
 const g=db.prepare('SELECT leader FROM guilds WHERE id=?').get(m.guild_id);
 db.prepare('DELETE FROM guild_members WHERE character_id=?').run(characterId);
 const left=db.prepare('SELECT count(*) n FROM guild_members WHERE guild_id=?').get(m.guild_id).n;
 if(!left){
  db.prepare('DELETE FROM guilds WHERE id=?').run(m.guild_id);
 }else if(g?.leader===characterId){
  const next=db.prepare('SELECT character_id FROM guild_members WHERE guild_id=? ORDER BY joined ASC LIMIT 1').get(m.guild_id);
  if(next)db.prepare('UPDATE guilds SET leader=? WHERE id=?').run(next.character_id,m.guild_id);
 }
 return null;
}

export function guildKick(db,leaderId,targetId,fail){
 if(!targetId||targetId===leaderId)fail('Alvo inválido.');
 const lead=db.prepare('SELECT guild_id FROM guild_members WHERE character_id=?').get(leaderId);
 if(!lead)fail('Fora de guilda.');
 const g=db.prepare('SELECT leader FROM guilds WHERE id=?').get(lead.guild_id);
 if(g?.leader!==leaderId)fail('Só o líder expulsa.');
 const target=db.prepare('SELECT guild_id FROM guild_members WHERE character_id=?').get(targetId);
 if(!target||target.guild_id!==lead.guild_id)fail('Membro não encontrado.');
 db.prepare('DELETE FROM guild_members WHERE character_id=?').run(targetId);
 return guildView(db,leaderId);
}

export function guildRegenCode(db,leaderId,fail){
 const lead=db.prepare('SELECT guild_id FROM guild_members WHERE character_id=?').get(leaderId);
 if(!lead)fail('Fora de guilda.');
 const g=db.prepare('SELECT leader FROM guilds WHERE id=?').get(lead.guild_id);
 if(g?.leader!==leaderId)fail('Só o líder regenera o código.');
 let code=makeCode();
 for(let i=0;i<8&&db.prepare('SELECT 1 FROM guilds WHERE code=?').get(code);i++)code=makeCode();
 db.prepare('UPDATE guilds SET code=? WHERE id=?').run(code,lead.guild_id);
 return guildView(db,leaderId);
}

export function guildSetMotd(db,leaderId,motd,fail){
 const lead=db.prepare('SELECT guild_id FROM guild_members WHERE character_id=?').get(leaderId);
 if(!lead)fail('Fora de guilda.');
 const g=db.prepare('SELECT leader FROM guilds WHERE id=?').get(lead.guild_id);
 if(g?.leader!==leaderId)fail('Só o líder edita o MotD.');
 const clean=sanitizeMotd(motd);
 if(clean===null)fail('MotD inválido (até '+MOTD_MAX+' caracteres).');
 db.prepare('UPDATE guilds SET motd=? WHERE id=?').run(clean,lead.guild_id);
 return guildView(db,leaderId);
}

/** Party leve: mapa em memória por processo. */
const parties=new Map(); // partyId -> {id,leader,members:Set,invites:Map name->expires}
const byMember=new Map(); // characterId -> partyId

export function partyOf(characterId){
 const pid=byMember.get(characterId);
 if(!pid)return null;
 const p=parties.get(pid);
 if(!p||!p.members.has(characterId)){byMember.delete(characterId);return null;}
 return p;
}

export function partyView(characterId,nameOf,rowOf=null){
 const p=partyOf(characterId);
 if(!p)return null;
 const now=Date.now();
 return {
  id:p.id,
  leader:p.leader,
  youLeader:p.leader===characterId,
  cap:3,
  members:[...p.members].map(id=>{
   const row=typeof rowOf==='function'?rowOf(id):null;
   return {
    id,
    name:row?.name||(typeof nameOf==='function'?nameOf(id):null)||id,
    cls:row?.cls||null,
    level:row?.level??null,
    power:row?.power??null,
    leader:id===p.leader,
    you:id===characterId
   };
  }),
  invites:[...p.invites.entries()].filter(([,exp])=>exp>now).map(([name,exp])=>({
   name,expires:exp,seconds:Math.max(0,Math.ceil((exp-now)/1000))
  }))
 };
}

export function partyInvite(leaderId,targetName,now,fail,findByName){
 let p=partyOf(leaderId);
 if(p&&p.leader!==leaderId)fail('Só o líder convida.');
 if(!p){
  const id=randomUUID();
  p={id,leader:leaderId,members:new Set([leaderId]),invites:new Map()};
  parties.set(id,p);
  byMember.set(leaderId,id);
 }
 if(p.members.size>=3)fail('Party cheia (3).');
 const target=findByName(targetName);
 if(!target)fail('Personagem não encontrado.');
 if(target.id===leaderId)fail('Não pode convidar a si.');
 if(partyOf(target.id))fail('Alvo já está em party.');
 p.invites.set(target.name,now+120000);
 return partyView(leaderId,id=>id===target.id?target.name:null);
}

export function partyAccept(characterId,characterName,now,fail){
 if(partyOf(characterId))fail('Já está em party.');
 let found=null;
 for(const p of parties.values()){
  const exp=p.invites.get(characterName);
  if(exp&&exp>=now){found=p;break;}
 }
 if(!found)fail('Nenhum convite pendente.');
 if(found.members.size>=3)fail('Party cheia.');
 found.invites.delete(characterName);
 found.members.add(characterId);
 byMember.set(characterId,found.id);
 return partyView(characterId,()=>null);
}

export function partyDecline(characterName){
 if(typeof characterName!=='string'||!characterName)return false;
 let hit=false;
 for(const p of parties.values()){
  if(p.invites.delete(characterName))hit=true;
 }
 return hit;
}

export function partyKick(leaderId,targetId,fail){
 const p=partyOf(leaderId);
 if(!p)fail('Fora de party.');
 if(p.leader!==leaderId)fail('Só o líder remove.');
 if(!targetId||targetId===leaderId)fail('Alvo inválido.');
 if(!p.members.has(targetId))fail('Membro não encontrado.');
 p.members.delete(targetId);
 byMember.delete(targetId);
 return partyView(leaderId,()=>null);
}

export function partyLeave(characterId){
 const p=partyOf(characterId);
 if(!p)return null;
 p.members.delete(characterId);
 byMember.delete(characterId);
 if(p.members.size===0){
  parties.delete(p.id);
  return null;
 }
 if(p.leader===characterId){
  p.leader=[...p.members][0];
 }
 return p.id;
}

/** Convite pendente para quem ainda não está em party. */
export function partyInvitePending(characterName,now=Date.now(),nameOf=null){
 if(typeof characterName!=='string'||!characterName)return null;
 for(const p of parties.values()){
  const exp=p.invites.get(characterName);
  if(exp&&exp>=now){
   const leaderName=typeof nameOf==='function'?nameOf(p.leader):null;
   return {
    expires:exp,leaderId:p.leader,
    leaderName:leaderName||null,
    size:p.members.size,cap:3,
    seconds:Math.max(0,Math.ceil((exp-now)/1000))
   };
  }
 }
 return null;
}

export function partyMembersActive(leaderOrMemberId,sameActivityCheck){
 const p=partyOf(leaderOrMemberId);
 if(!p||p.members.size<2)return [];
 return [...p.members].filter(id=>sameActivityCheck(id));
}

/** Descoberta de receita a partir de um material. */
export function discoverFromMaterial(s,key){
 if(typeof key!=='string'||!key)return [];
 s.recipeDiscoveries??={};
 s.recipeNew??={};
 const notes=[];
 const mark=(id,label)=>{
  if(s.recipeDiscoveries[id])return;
  s.recipeDiscoveries[id]=true;
  s.recipeNew[id]=true;
  notes.push(label);
 };
 const brew=/^herb:/.test(key);
 if(brew){
  for(const id of ['hp1','mp1','hp2','mp2'])mark('brew:'+id,'Receita · poção');
 }
 const m=/^(mob|mining|wood):([0-9]):/.exec(key);
 if(m){
  const z=Number(m[2]);
  for(const slot of ['weapon','armor','accessory'])mark('craft:'+slot+':'+z,'Receita · região '+z);
 }
 const b=/^boss:([0-9])$/.exec(key);
 if(b){
  const z=Number(b[1]);
  mark('rare:'+z,'Joia épica · região '+z);
  if(!s.recipes[z]){s.recipes[z]=true;notes.push('Receita rara liberada');}
 }
 return notes;
}

export function recipeDiscoveryView(s){
 const discoveries=s.recipeDiscoveries||{};
 const fresh=s.recipeNew||{};
 return {
  known:Object.keys(discoveries).length,
  newCount:Object.keys(fresh).filter(k=>fresh[k]).length,
  items:Object.keys(discoveries).map(id=>({id,fresh:!!fresh[id]}))
 };
}
