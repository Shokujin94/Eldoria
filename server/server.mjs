import {createServer} from 'node:http';
import {isIP} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomUUID,scrypt as derive,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {schema,game,Fault,earnedTitle,seasonTitleActive} from './game.mjs';
import * as chat from './chat.mjs';
import * as presence from './presence.mjs';
import * as combat from './combat.mjs';
const scrypt=promisify(derive),db=new DatabaseSync(process.env.DB_PATH||'eldoria.sqlite');schema(db);db.exec('CREATE TABLE IF NOT EXISTS recovery_codes(account TEXT PRIMARY KEY REFERENCES accounts(id),digest TEXT NOT NULL,created INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account,expires);');const g=game(db);
const origins=new Set((process.env.ALLOWED_ORIGINS||'http://localhost:8000,http://127.0.0.1:8000,http://localhost:8787,http://127.0.0.1:8787').split(',').map(s=>s.trim()).filter(Boolean));
const staticFiles=new Map([['/',['../index.html','text/html; charset=utf-8']],['/index.html',['../index.html','text/html; charset=utf-8']],['/css/online51.css',['../css/online51.css','text/css; charset=utf-8']],['/css/pixel71.css',['../css/pixel71.css','text/css; charset=utf-8']],['/js/71-chat.js',['../js/71-chat.js','text/javascript; charset=utf-8']],['/js/51-online.js',['../js/51-online.js','text/javascript; charset=utf-8']],['/version.json',['../version.json','application/json; charset=utf-8']],['/js/52-scene.js',['../js/52-scene.js','text/javascript; charset=utf-8']],['/js/52-scene-art.js',['../js/52-scene-art.js','text/javascript; charset=utf-8']]]);
for(const font of ['dm-serif-text','inter']){
 const path='/assets/fonts/'+font+'.woff2';
 staticFiles.set(path,['..'+path,'font/woff2']);
}
staticFiles.set('/wiki.html',['../wiki.html','text/html; charset=utf-8']);
staticFiles.set('/css/wiki.css',['../css/wiki.css','text/css; charset=utf-8']);
const staticEnabled=process.env.SERVE_PREVIEW==='1';
const hash=s=>createHash('sha256').update(s).digest('hex'),age=7*86400000,buckets=new Map();
function fail(status,message){throw new Fault(status,message);}
function rate(key,max,ms){const now=Date.now(),v=buckets.get(key);if(!v||v.until<now){if(buckets.size>=10000)fail(429,'Servidor ocupado.');buckets.set(key,{n:1,until:now+ms});}else if(++v.n>max)fail(429,'Muitas tentativas.');}
setInterval(()=>{const now=Date.now();for(const [k,v] of buckets)if(v.until<now)buckets.delete(k);db.prepare('DELETE FROM sessions WHERE expires<?').run(now);},60000).unref();
async function body(req){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail(415,'Use JSON.');let n=0,parts=[];for await(const c of req){n+=c.length;if(n>16384)fail(413,'Dados excessivos.');parts.push(c);}try{const p=JSON.parse(Buffer.concat(parts).toString());if(!p||typeof p!=='object'||Array.isArray(p))throw Error();return p;}catch{fail(400,'JSON inválido.');}}
let kdfActive=0;
const validPassword=p=>typeof p==='string'&&p.length>=12&&p.length<=128;
async function password(p,salt=randomBytes(16).toString('hex')){if(kdfActive>=4)fail(429,'Servidor ocupado. Tente novamente.');kdfActive++;try{const b=await scrypt(p,salt,64);return salt+':'+b.toString('hex');}finally{kdfActive--;}}
async function matches(p,a){const check=await password(p,a?.password.split(':')[0]||'00000000000000000000000000000000');return !!a&&timingSafeEqual(Buffer.from(check),Buffer.from(a.password));}
function atomic(fn){db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}}
function newRecovery(id){const code=randomBytes(24).toString('hex');db.prepare('INSERT INTO recovery_codes(account,digest,created) VALUES(?,?,?) ON CONFLICT(account) DO UPDATE SET digest=excluded.digest,created=excluded.created').run(id,hash(code),Date.now());return code;}
function issueSession(id){const token=randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions(hash,account,expires,character) VALUES(?,?,?,NULL)').run(hash(token),id,Date.now()+age);db.prepare('DELETE FROM sessions WHERE account=? AND hash NOT IN (SELECT hash FROM sessions WHERE account=? ORDER BY expires DESC,rowid DESC LIMIT 5)').run(id,id);return token;}
const trustedProxy=process.env.TRUST_PROXY==='1',proxyHeader=process.env.PROXY_IP_HEADER||'x-real-ip',proxyPeer=process.env.TRUST_PROXY_PEER||'';if(!['x-real-ip','cf-connecting-ip'].includes(proxyHeader)||proxyPeer&&!isIP(proxyPeer)||proxyHeader==='cf-connecting-ip'&&trustedProxy&&!proxyPeer)throw Error('Configuração do proxy inválida');
const registrationMode=process.env.REGISTRATION_MODE||'open';if(!['open','closed','invite'].includes(registrationMode))throw Error('REGISTRATION_MODE inválido');const inviteDigest=process.env.BETA_INVITE_SHA256||'';if(registrationMode==='invite'&&!/^[a-f0-9]{64}$/.test(inviteDigest))throw Error('Configure BETA_INVITE_SHA256');
function clientIP(req){const peer=(req.socket.remoteAddress||'unknown').replace(/^::ffff:/,'');if(!trustedProxy||proxyPeer&&peer!==proxyPeer)return peer;const ip=req.headers[proxyHeader];return typeof ip==='string'&&isIP(ip)?ip:peer;}

function auth(req){const raw=(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];if(!raw)fail(401,'Entre na conta.');const key=hash(raw),s=db.prepare('SELECT account,character FROM sessions WHERE hash=? AND expires>?').get(key,Date.now());if(!s)fail(401,'Sessão expirada.');return {id:s.account,character:s.character||null,key};}
function requireCharacter(a){if(!a.character||!g.owned(a.id,a.character)){if(a.character)db.prepare('UPDATE sessions SET character=NULL WHERE hash=?').run(a.key);fail(409,'Selecione um personagem.');}return a.character;}
function setSessionCharacter(a,characterId){if(a.character&&a.character!==characterId)presence.leave(a.character);db.prepare('UPDATE sessions SET character=? WHERE hash=?').run(characterId,a.key);a.character=characterId;}
function clearSessionCharacter(a){if(a.character)presence.leave(a.character);db.prepare('UPDATE sessions SET character=NULL WHERE hash=?').run(a.key);a.character=null;}
const background=setInterval(()=>{try{g.tickBatch(10,40);}catch(e){console.error('Tick:',e.code||e.name);}},5000);background.unref();
const server=createServer(async(req,res)=>{const origin=req.headers.origin;res.setHeader('Vary','Origin');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');const reply=(code,v)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(v));};
 try{if(origin&&!origins.has(origin))fail(403,'Origem não autorizada.');if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Methods','GET, POST, DELETE, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');}if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 const url=new URL(req.url,'http://localhost'),path=url.pathname,method=req.method,ip=clientIP(req);if(path==='/health'&&method==='GET'){db.prepare('SELECT 1').get();return reply(200,{ok:true,mode:'online-preview'});}
 if(staticEnabled&&method==='GET'&&path==='/config/conteudo.js'){const version=JSON.parse(readFileSync(new URL('../version.json',import.meta.url),'utf8')).version;res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end('window.ELDORIA_CONFIG={versao:'+JSON.stringify(version)+',registrationMode:'+JSON.stringify(registrationMode)+',onlineApi:window.location.origin};');return;}
 if(staticEnabled&&method==='GET'&&staticFiles.has(path)){const [file,type]=staticFiles.get(path);res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");res.writeHead(200,{'Content-Type':type});res.end(readFileSync(fileURLToPath(new URL(file,import.meta.url))));return;}
 if(staticEnabled&&method==='GET'&&/^\/assets\/(?:images\/(?:[a-f0-9]{20}\.png|pets\/[a-z0-9-]+\.svg)|maps\/(?:city|zone[0-9]|crypt[0-9])(?:-mini)?\.webp|(?:eldoria|nethar)-emblem\.svg)$/.test(path)){let bytes;try{bytes=readFileSync(new URL('..'+path,import.meta.url));}catch{return reply(404,{error:'Recurso inexistente.'});}res.setHeader('Cache-Control','public, max-age=86400');res.writeHead(200,{'Content-Type':path.endsWith('.png')?'image/png':path.endsWith('.webp')?'image/webp':'image/svg+xml'});res.end(bytes);return;}
 rate('ip:'+ip,600,60000);
 if(method==='POST'&&['/auth/register','/auth/login','/auth/recover'].includes(path)){
  rate('auth:'+ip,12,60000);const p=await body(req),u=typeof p.username==='string'?p.username.trim().toLowerCase():'',pw=p.password;if(!/^[a-z0-9_]{3,24}$/.test(u)||typeof pw!=='string'||pw.length<12||pw.length>128)fail(400,'Usuário: 3–24 letras, números ou _. Senha: 12–128 caracteres.');rate('user:'+u,10,300000);
  let a=db.prepare('SELECT * FROM accounts WHERE username=?').get(u);if(path.endsWith('recover')){const code=typeof p.code==='string'?p.code.trim().toLowerCase():'';if(!/^[a-f0-9]{48}$/.test(code))fail(400,'Código ou usuário inválido.');const digest=hash(code),rec=a&&db.prepare('SELECT digest FROM recovery_codes WHERE account=?').get(a.id);if(!rec||!timingSafeEqual(Buffer.from(digest),Buffer.from(rec.digest)))fail(400,'Código ou usuário inválido.');const pass=await password(pw);const replacement=atomic(()=>{if(db.prepare('DELETE FROM recovery_codes WHERE account=? AND digest=?').run(a.id,digest).changes!==1)fail(400,'Código ou usuário inválido.');db.prepare('UPDATE accounts SET password=? WHERE id=?').run(pass,a.id);db.prepare('DELETE FROM sessions WHERE account=?').run(a.id);return newRecovery(a.id);});return reply(200,{ok:true,recoveryCode:replacement});}if(path.endsWith('register')){if(registrationMode==='closed')fail(403,'Cadastros temporariamente fechados.');if(registrationMode==='invite'&&(typeof p.invite!=='string'||p.invite.length>128||!timingSafeEqual(Buffer.from(hash(p.invite)),Buffer.from(inviteDigest))))fail(403,'Convite de beta inválido.');if(a)fail(409,'Usuário indisponível.');const pass=await password(pw),id=randomUUID();try{db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run(id,u,pass,Date.now());}catch(e){if(db.prepare('SELECT id FROM accounts WHERE username=?').get(u))fail(409,'Usuário indisponível.');throw e;}a={id,username:u};}else{if(!await matches(pw,a)||db.prepare('SELECT password FROM accounts WHERE id=?').get(a.id)?.password!==a.password)fail(401,'Usuário ou senha inválidos.');}
  const result=atomic(()=>({token:issueSession(a.id),username:a.username,...(path.endsWith('register')?{recoveryCode:newRecovery(a.id)}:{})}));return reply(200,result);
 }
 const a=auth(req);rate('account:'+a.id,240,60000);
 if(path==='/auth/logout'&&method==='POST'){if(a.character)presence.leave(a.character);db.prepare('DELETE FROM sessions WHERE hash=?').run(a.key);return reply(200,{ok:true});}
 if(path==='/auth/recovery-code'&&method==='POST'){rate('security:'+a.id,5,300000);const p=await body(req),r=db.prepare('SELECT password FROM accounts WHERE id=?').get(a.id);if(!validPassword(p.password)||!await matches(p.password,r))fail(403,'Senha atual inválida.');const code=atomic(()=>{if(db.prepare('SELECT password FROM accounts WHERE id=?').get(a.id)?.password!==r.password||!db.prepare('SELECT hash FROM sessions WHERE hash=? AND expires>?').get(a.key,Date.now()))fail(401,'Sessão expirada.');return newRecovery(a.id);});return reply(200,{recoveryCode:code});}
 if(path==='/auth/change-password'&&method==='POST'){rate('security:'+a.id,5,300000);const p=await body(req),r=db.prepare('SELECT password FROM accounts WHERE id=?').get(a.id);if(!validPassword(p.password)||!validPassword(p.newPassword)||!await matches(p.password,r))fail(403,'Senha atual inválida ou nova senha fora dos requisitos.');const pass=await password(p.newPassword);atomic(()=>{if(!db.prepare('SELECT hash FROM sessions WHERE hash=? AND expires>?').get(a.key,Date.now())||db.prepare('UPDATE accounts SET password=? WHERE id=? AND password=?').run(pass,a.id,r.password).changes!==1)fail(401,'Sessão expirada.');db.prepare('DELETE FROM sessions WHERE account=?').run(a.id);db.prepare('DELETE FROM recovery_codes WHERE account=?').run(a.id);});return reply(200,{ok:true});}
 if(path==='/roster'&&method==='GET')return reply(200,{roster:g.roster(a.id),selected:a.character});
 if(path==='/character/select'&&method==='POST'){
  const p=await body(req),cid=typeof p.id==='string'?p.id:'';
  if(!g.owned(a.id,cid))fail(404,'Personagem inválido.');
  setSessionCharacter(a,cid);
  return reply(200,g.state(cid));
 }
 if(path==='/character/deselect'&&method==='POST'){clearSessionCharacter(a);return reply(200,{ok:true,roster:g.roster(a.id)});}
 if(path==='/character'&&method==='DELETE'){
  const p=await body(req),cid=typeof p.id==='string'?p.id:'';
  if(a.character===cid)clearSessionCharacter(a);
  return reply(200,g.remove(a.id,cid));
 }
 if(path==='/craft-quote'&&method==='GET'){
  const cid=requireCharacter(a),p=url.searchParams;
  const grades=Object.fromEntries(['mob','mining','wood','herb'].map(k=>[k,Number(p.get(k)??0)]));
  return reply(200,g.craftQuote(cid,{zone:Number(p.get('zone')??NaN),slot:p.get('slot'),kind:p.get('kind'),baseId:p.get('baseId'),grades}));
 }
 if(path==='/state'&&method==='GET'){
  if(!a.character||!g.owned(a.id,a.character)){
   if(a.character)db.prepare('UPDATE sessions SET character=NULL WHERE hash=?').run(a.key);
   return reply(200,{character:null,roster:g.roster(a.id)});
  }
  return reply(200,g.state(a.character,url.searchParams.get('compact')==='1'));
 }
 if(path==='/character'&&method==='POST'){const p=await body(req);return reply(201,g.create(a.id,p.name,p.cls,p.gender));}
 if(path==='/action'&&method==='POST'){const cid=requireCharacter(a);rate('actions:'+a.id,60,60000);const result=g.action(cid,await body(req));if(result?.character?.activity)presence.leave(cid);return reply(200,result);}
 if(path==='/presence'&&method==='GET'){const cid=requireCharacter(a);rate('presence:'+a.id,30,10000);return reply(200,{players:presence.list(cid)});}
 if(path==='/presence'&&method==='POST'){
  const cid=requireCharacter(a);
  rate('presence:'+a.id,12,2000);
  const p=await body(req),row=db.prepare('SELECT name,cls,level,data FROM characters WHERE id=? AND account=?').get(cid,a.id);
  if(!row?.name)fail(409,'Selecione um personagem.');
  // leave da cidade visual ≠ sair da party (party persiste em DG/Boss/caça para split/rally).
  if(p.leave===true){presence.leave(cid);return reply(200,{players:presence.list(cid)});}
  let activity=null,title=null,gender='m';
  let petId=null,auraId=null;
  try{const s=combat.normalize(JSON.parse(row.data));activity=s.activity;title=earnedTitle(s)||seasonTitleActive(s);gender=s.gender;petId=s.pet||null;auraId=s.aura||null;}catch{fail(500,'Estado inválido.');}
  if(activity){presence.leave(cid);return reply(200,{players:[]});}
  const guild=g.guildOf(cid);
  const self=presence.upsert(cid,{name:row.name,cls:row.cls,level:row.level,gender,title:title?{name:title.name,rarity:title.rarity??2,fx:title.fx||null,color:title.color||null,season:!!title.season}:null,pet:petId,aura:auraId,guildTag:guild?.tag||null,guildName:guild?.name||null},{x:p.x,y:p.y,facingLeft:p.facingLeft===true});
  if(!self)fail(400,'Posição inválida.');
  if(typeof p.emote==='string'){
   if(!presence.emote(cid,p.emote))fail(400,'Emote inválido.');
  }
  return reply(200,{players:presence.list(cid)});
 }
 if(path==='/chat'&&method==='GET'){const since=url.searchParams.get('since')??'0';if(!/^\d{1,15}$/.test(since))fail(400,'Parâmetro since inválido.');return reply(200,chat.list(Number(since)));}
 if(path==='/chat'&&method==='POST'){const cid=requireCharacter(a);const p=await body(req),who=db.prepare('SELECT name,cls,level,power FROM characters WHERE id=? AND account=?').get(cid,a.id);if(!who?.name)fail(409,'Selecione um personagem.');if(typeof p.text!=='string'||p.text.length>2000)fail(400,'Mensagem inválida.');if(!chat.sanitize(p.text))fail(400,'Mensagem vazia.');rate('chat:'+a.id,1,2000);const guild=g.guildOf(cid);const m=chat.pushWorld(who.name,p.text,{cls:who.cls,level:who.level,power:who.power,guildTag:guild?.tag||null});if(!m)fail(400,'Mensagem vazia.');presence.say(cid,m.text,m.id);return reply(201,{message:m});}
 if(path==='/market'&&method==='GET')return reply(200,g.market(requireCharacter(a)));
 if(path==='/market'&&method==='POST'){rate('trade:'+a.id,30,60000);return reply(200,g.trade(requireCharacter(a),await body(req)));}
 if(path==='/ranking'&&method==='GET'){
  const selfName=a.character&&g.owned(a.id,a.character)
   ?db.prepare('SELECT name FROM characters WHERE id=?').get(a.character)?.name
   :null;
  return reply(200,g.ranking(url.searchParams.get('category')||'level',Number(url.searchParams.get('page')||0),{cls:url.searchParams.get('cls')||null,selfName,bracket:url.searchParams.get('bracket')||null}));
 }
 fail(404,'Rota inexistente.');
 }catch(e){if(!(e instanceof Fault))console.error('Erro interno:',e.code||e.name);if(!res.headersSent)reply(e instanceof Fault?e.status:500,{error:e instanceof Fault?e.message:'Erro interno.'});else res.end();}
});
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{clearInterval(background);server.close(()=>{db.close();process.exit(0);});setTimeout(()=>process.exit(1),10000).unref();});
server.requestTimeout=15000;server.headersTimeout=10000;server.listen(Number(process.env.PORT||8787),process.env.HOST||'127.0.0.1',()=>console.log('Eldoria online API '+server.address().port));
