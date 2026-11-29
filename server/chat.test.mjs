import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import * as chat from './chat.mjs';
import {schema,game} from './game.mjs';

test('world chat sanitizes text and rejects empty messages', () => {
  chat.reset();
  const m = chat.pushWorld('Alda', '  oi\u0000\n\tmundo\u202e  ' + 'x'.repeat(300));
  assert.equal(m.channel, 'world');
  assert.equal(m.name, 'Alda');
  assert.ok(!/[\u0000-\u001f\u202e]/.test(m.text));
  assert.ok(m.text.startsWith('oi mundo') && m.text.length === 160);
  assert.equal(chat.pushWorld('Alda', ' \n\u0000 '), null);
  assert.equal(chat.pushWorld('Alda', 42), null);
});

test('ring buffers cap at 80 per channel and list(sinceId) is incremental', () => {
  chat.reset();
  for (let i = 0; i < 100; i++) chat.pushWorld('A', 'm' + i);
  const first = chat.list(0);
  assert.equal(first.messages.length, 80);
  assert.equal(first.messages[0].text, 'm20');
  const mid = first.messages[40].id;
  assert.deepEqual(chat.list(mid).messages.map(m => m.id), first.messages.slice(41).map(m => m.id));
  assert.equal(chat.list(first.last).messages.length, 0);
  assert.equal(chat.list(first.last + 1000).messages.length, 80); // servidor reiniciado: reenvia o buffer
});

test('item previews keep only public fields; market listing and rare drops announce after commit', () => {
  chat.reset();
  const evil = {name: 'Espada', rarity: 3, slot: 'weapon', level: 41, price: 5000, source: 'boss', data: {secret: 1}, owner: 'a'};
  assert.deepEqual(chat.pushMarket('Alda', evil).itemPreview, {name: 'Espada', rarity: 3, slot: 'weapon', level: 41, price: 5000, source: 'boss'});
  assert.equal(chat.pushLoot('Alda', {...evil, rarity: 9}), null);
  chat.reset();

  const db = new DatabaseSync(':memory:'); schema(db);
  const g = game(db, {clock: () => 100000, random: () => .5});
  db.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('a', 'a', 'test', 0); g.create('a', 'Alda', 'war');
  db.prepare("INSERT INTO items(id,owner,name,slot,tier,level,rarity,source,power,data) VALUES('item','a','Espada','weapon',4,41,3,'boss',80,'{\"mods\":{\"damage\":40}}')").run();
  db.prepare('UPDATE characters SET gold=100 WHERE account=?').run('a');
  g.trade('a', {action: 'list', itemId: 'item', price: 5000});
  const [m] = chat.list(0).messages;
  assert.equal(m.channel, 'market');
  assert.equal(m.name, 'Alda');
  assert.deepEqual(m.itemPreview, {name: 'Espada', rarity: 3, slot: 'weapon', level: 41, price: 5000, source: 'boss'});
  assert.throws(() => g.trade('a', {action: 'list', itemId: 'item', price: 5000})); // falha não anuncia
  assert.equal(chat.list(0).messages.length, 1);
});
