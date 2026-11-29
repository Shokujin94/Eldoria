import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const s = fs.readFileSync(path.join(root, 'js/52-scene-art.js'), 'utf8');
const gear = [...s.matchAll(/"([^"]+)":\{"name":"([^"]+)","src":"([^"]+)"\}/g)].map(m => ({
  key: m[1], name: m[2], src: m[3]
}));
const monsters = JSON.parse(s.match(/"monsters":(\[\[.*?\]\])/s)[1]);
const bosses = JSON.parse(s.match(/"boss":(\{[^}]+\})/)[1]);
const relics = JSON.parse(s.match(/\.relic=(\{[^}]+\})/)[1]);
const materials = JSON.parse(s.match(/"materials":(\{[^}]+\})/)[1]);
const out = { gear, monsters, bosses, relics, materials };
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '_art-manifest.json'), JSON.stringify(out, null, 2));
console.log({
  gear: gear.length,
  monsters: monsters.flat().length,
  bosses: Object.keys(bosses).length,
  relics: Object.keys(relics).length,
  materials: Object.keys(materials).length
});
