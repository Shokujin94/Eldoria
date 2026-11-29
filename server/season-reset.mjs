// Wipe accounts/progress for a new season. Requires --confirm-season-reset.
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
if(!process.argv.includes('--confirm-season-reset')){
 console.error('Uso: node server/season-reset.mjs --confirm-season-reset');
 process.exit(1);
}
const path=resolve(process.env.DB_PATH||'eldoria.sqlite');
const db=new DatabaseSync(path);
db.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE;');
try{
 for(const table of ['ledger','listings','items','sessions','recovery_codes','characters','accounts']){
  try{db.exec('DELETE FROM '+table);}catch(e){if(!String(e.message||e).includes('no such table'))throw e;}
 }
 db.exec('COMMIT; PRAGMA foreign_keys=ON;');
 const left=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('accounts','characters')").all();
 for(const {name} of left){
  const n=db.prepare('SELECT count(*) n FROM '+name).get().n;
  if(n)throw Error('Tabela '+name+' ainda tem '+n+' linhas');
 }
 console.log('Temporada reiniciada: contas e progresso apagados em '+path);
}catch(e){
 try{db.exec('ROLLBACK');}catch{}
 throw e;
}finally{db.close();}
