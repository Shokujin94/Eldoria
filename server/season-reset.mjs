// Soft season reset: archives badges, clears season XP/claims/title. Never deletes accounts by default.
// Destructive wipe kept behind --wipe-accounts (legacy; prefer soft).
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export function softResetCharacterData(data){
 const s=typeof data==='string'?JSON.parse(data):structuredClone(data);
 const prev=s.season&&typeof s.season==='object'?s.season:null;
 if(prev&&(prev.xp||Object.keys(prev.claims||{}).length||Object.keys(prev.badges||{}).length||s.seasonTitle)){
  s.seasonHistory=[...(Array.isArray(s.seasonHistory)?s.seasonHistory:[]),{
   id:prev.id||'unknown',
   xp:prev.xp|0,
   badges:{...(prev.badges||{})},
   title:s.seasonTitle||null,
   endedAt:Date.now()
  }].slice(-8);
 }
 s.season={id:prev?.id||'vigilia-1',xp:0,claims:{},badges:{}};
 s.seasonTitle=null;
 return s;
}

const isMain=process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]);
if(isMain){
 const soft=process.argv.includes('--confirm-season-reset');
 const wipe=process.argv.includes('--wipe-accounts');
 if(!soft){
  console.error('Uso: node server/season-reset.mjs --confirm-season-reset');
  console.error('  Soft: preserva contas/chars/legado; zera XP/claims da temporada e arquiva badges.');
  console.error('  Destrutivo (evitar): acrescente --wipe-accounts');
  process.exit(1);
 }
 const path=resolve(process.env.DB_PATH||'eldoria.sqlite');
 const db=new DatabaseSync(path);
 db.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE;');
 try{
  if(wipe){
   for(const table of ['ledger','listings','items','sessions','recovery_codes','characters','accounts']){
    try{db.exec('DELETE FROM '+table);}catch(e){if(!String(e.message||e).includes('no such table'))throw e;}
   }
   db.exec('COMMIT; PRAGMA foreign_keys=ON;');
   console.log('WIPE: contas e progresso apagados em '+path);
  }else{
   const rows=db.prepare('SELECT id,data FROM characters').all();
   const upd=db.prepare('UPDATE characters SET data=? WHERE id=?');
   let n=0;
   for(const row of rows){
    upd.run(JSON.stringify(softResetCharacterData(row.data)),row.id);
    n++;
   }
   db.exec('COMMIT; PRAGMA foreign_keys=ON;');
   console.log('Soft reset: '+n+' personagem(ns) · temporada arquivada · contas preservadas · '+path);
  }
 }catch(e){
  try{db.exec('ROLLBACK');}catch{}
  throw e;
 }finally{db.close();}
}
