// Migra characters/items/listings de 1 personagem/conta (account PK)
// para até 4 slots (id PK + account + slot). Idempotente.
export const MAX_CHARACTERS=4;

const CHAR_DDL=`CREATE TABLE characters(
 id TEXT PRIMARY KEY,
 account TEXT NOT NULL REFERENCES accounts(id),
 slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 3),
 name TEXT NOT NULL,
 namekey TEXT UNIQUE NOT NULL,
 cls TEXT NOT NULL,
 gold INTEGER NOT NULL DEFAULT 0 CHECK(gold BETWEEN 0 AND 1000000000),
 data TEXT NOT NULL,
 level INTEGER NOT NULL DEFAULT 1,
 xp INTEGER NOT NULL DEFAULT 0,
 power INTEGER NOT NULL DEFAULT 10,
 mining INTEGER NOT NULL DEFAULT 1,
 wood INTEGER NOT NULL DEFAULT 1,
 herb INTEGER NOT NULL DEFAULT 1,
 craft INTEGER NOT NULL DEFAULT 1,
 collected INTEGER NOT NULL DEFAULT 0,
 mined INTEGER NOT NULL DEFAULT 0,
 logged INTEGER NOT NULL DEFAULT 0,
 herbs INTEGER NOT NULL DEFAULT 0,
 updated INTEGER NOT NULL,
 UNIQUE(account, slot)
)`;

const ITEMS_DDL=`CREATE TABLE items(
 id TEXT PRIMARY KEY,
 owner TEXT NOT NULL REFERENCES characters(id),
 name TEXT NOT NULL,
 slot TEXT NOT NULL,
 tier INTEGER NOT NULL CHECK(tier BETWEEN 0 AND 9),
 level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 100),
 rarity INTEGER NOT NULL CHECK(rarity BETWEEN 0 AND 4),
 source TEXT NOT NULL CHECK(source IN ('hunt','craft','dungeon','boss')),
 power INTEGER NOT NULL,
 data TEXT NOT NULL,
 starter INTEGER NOT NULL DEFAULT 0,
 equipped INTEGER NOT NULL DEFAULT 0,
 escrow INTEGER NOT NULL DEFAULT 0,
 spent INTEGER NOT NULL DEFAULT 0,
 CHECK(equipped+escrow+spent<=1)
)`;

const LISTINGS_DDL=`CREATE TABLE listings(
 id TEXT PRIMARY KEY,
 item TEXT NOT NULL REFERENCES items(id),
 seller TEXT NOT NULL REFERENCES characters(id),
 price INTEGER NOT NULL,
 bps INTEGER NOT NULL,
 burn INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('open','sold','cancelled')),
 buyer TEXT REFERENCES characters(id),
 created INTEGER NOT NULL,
 closed INTEGER,
 listing_fee INTEGER NOT NULL DEFAULT 0 CHECK(listing_fee BETWEEN 0 AND 100)
)`;

function tableSql(db,name){
 return db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(name)?.sql||'';
}

function hasListingFee(db){
 return db.prepare('PRAGMA table_info(listings)').all().some(c=>c.name==='listing_fee');
}

export function ensureMultiCharacterSchema(db){
 const sql=tableSql(db,'characters');
 const modern=/\bid\b\s+TEXT\s+PRIMARY\s+KEY/i.test(sql)&&/\baccount\b\s+TEXT\s+NOT\s+NULL/i.test(sql);
 if(!sql){
  db.exec(CHAR_DDL+';'+ITEMS_DDL+';'+LISTINGS_DDL+';');
 }else if(!modern){
  db.exec('PRAGMA foreign_keys=OFF');
  db.exec('BEGIN IMMEDIATE');
  try{
   db.exec('DROP TABLE IF EXISTS characters_new; DROP TABLE IF EXISTS items_new; DROP TABLE IF EXISTS listings_new;');
   db.exec(CHAR_DDL.replace('CREATE TABLE characters','CREATE TABLE characters_new'));
   db.exec(`INSERT INTO characters_new(id,account,slot,name,namekey,cls,gold,data,level,xp,power,mining,wood,herb,craft,collected,mined,logged,herbs,updated)
    SELECT account,account,0,name,namekey,cls,gold,data,level,xp,power,mining,wood,herb,craft,collected,mined,logged,herbs,updated FROM characters`);
   db.exec(ITEMS_DDL.replace('CREATE TABLE items','CREATE TABLE items_new').replace('REFERENCES characters(id)','REFERENCES characters_new(id)'));
   db.exec('INSERT INTO items_new SELECT * FROM items');
   const fee=hasListingFee(db);
   db.exec(LISTINGS_DDL.replace('CREATE TABLE listings','CREATE TABLE listings_new')
    .replace(/REFERENCES characters\(id\)/g,'REFERENCES characters_new(id)'));
   if(fee){
    db.exec('INSERT INTO listings_new(id,item,seller,price,bps,burn,status,buyer,created,closed,listing_fee) SELECT id,item,seller,price,bps,burn,status,buyer,created,closed,listing_fee FROM listings');
   }else{
    db.exec('INSERT INTO listings_new(id,item,seller,price,bps,burn,status,buyer,created,closed,listing_fee) SELECT id,item,seller,price,bps,burn,status,buyer,created,closed,0 FROM listings');
   }
   db.exec('DROP TABLE listings; DROP TABLE items; DROP TABLE characters;');
   db.exec('ALTER TABLE characters_new RENAME TO characters;');
   db.exec('ALTER TABLE items_new RENAME TO items;');
   db.exec('ALTER TABLE listings_new RENAME TO listings;');
   db.exec('COMMIT');
  }catch(e){
   db.exec('ROLLBACK');
   db.exec('PRAGMA foreign_keys=ON');
   throw e;
  }
  db.exec('PRAGMA foreign_keys=ON');
 }

 db.exec(`
 CREATE UNIQUE INDEX IF NOT EXISTS one_equipped_slot ON items(owner,slot) WHERE equipped=1;
 CREATE UNIQUE INDEX IF NOT EXISTS one_open ON listings(item) WHERE status='open';
 CREATE INDEX IF NOT EXISTS items_owner_live ON items(owner) WHERE spent=0;
 CREATE INDEX IF NOT EXISTS listings_status_created ON listings(status,created DESC);
 CREATE INDEX IF NOT EXISTS active_characters ON characters(id) WHERE json_extract(data,'$.activity') IS NOT NULL;
 CREATE INDEX IF NOT EXISTS characters_account_slot ON characters(account,slot);
 `);

 const sess=db.prepare('PRAGMA table_info(sessions)').all();
 if(sess.length&&!sess.some(c=>c.name==='character')){
  db.exec('ALTER TABLE sessions ADD COLUMN character TEXT REFERENCES characters(id)');
 }
}
