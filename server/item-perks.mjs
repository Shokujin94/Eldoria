/* Unique perks, conditional powers and named uniques — boss-budget aware. */
const pick=(a,rng)=>a[Math.min(a.length-1,Math.floor(rng()*a.length))];
const roll=(a,b,rng)=>a+Math.floor(Math.max(0,Math.min(.999999999,rng()))*(b-a+1));

const powers={
 execute:{name:'Fúria',min:8,max:12,tpl:'+{v}% dano direto vs alvos abaixo de 30% PV.'},
 ward:{name:'Vigília',min:5,max:8,tpl:'-{v}% dano direto recebido abaixo de 40% PV.'},
 resonance:{name:'Ressonância',min:5,max:9,tpl:'+{v}% dano de habilidades com ≥60% mana.'},
 harvest:{name:'Colheita',min:1,max:2,tpl:'Recupera {v}% do PV máximo por abate.'},
 pact:{name:'Pacto',min:2,max:4,tpl:'+{v} p.p. de poder dos lacaios (teto 44%).'},
 blood:{name:'Sede',min:8,max:12,tpl:'+{v}% dano direto vs alvos sangrando.'},
 ember:{name:'Brasa',min:8,max:12,tpl:'+{v}% dano direto vs alvos em queimadura.'},
 venom:{name:'Víbora',min:8,max:12,tpl:'+{v}% dano direto vs alvos envenenados.'},
 frost:{name:'Geada',min:8,max:12,tpl:'+{v}% dano direto vs alvos lentos ou congelados.'},
 judgment:{name:'Juízo',min:8,max:12,tpl:'+{v}% dano direto vs alvos expostos.'},
 titan:{name:'Titã',min:6,max:10,tpl:'+{v}% dano direto contra chefes e elites de dungeon.'}
};

const perks={
 carapace:{name:'Carapaça',stat:'reduction',value:.03,desc:'+3 p.p. de redução de dano.'},
 flux:{name:'Fluxo',stat:'manaRegen',value:.55,desc:'+0,55 mana por segundo.'},
 cadence:{name:'Cadência',stat:'haste',value:.03,desc:'+3 p.p. de ataque extra.'},
 grace:{name:'Graça',stat:'heal',value:.07,desc:'+7 p.p. de potência de cura.'},
 iron:{name:'Ferro',stat:'def',value:3,desc:'+3 defesa.'},
 ruin:{name:'Ruína',stat:'critMult',value:.07,desc:'+7 p.p. de multiplicador crítico.'},
 hunt:{name:'Caça',stat:'haste',value:.035,desc:'+3,5 p.p. de ataque extra.'},
 well:{name:'Poço',stat:'manaRegen',value:.45,desc:'+0,45 mana por segundo.'},
 mercy:{name:'Misericórdia',stat:'heal',value:.05,desc:'+5 p.p. de potência de cura.'},
 edge:{name:'Fio',stat:'crit',value:.025,desc:'+2,5 p.p. de chance crítica.'}
};

const perkChance=[.02,.05,.11,.22,.40];
const powerChance=(r,mode)=>r<3?0:mode==='boss'?(r===3?.38:.72):mode==='dungeon'?(r===3?.20:.48):(r===3?.12:.30);

export const powerCatalog=Object.freeze(Object.fromEntries(
 Object.entries(powers).map(([k,p])=>[k,Object.freeze({name:p.name,min:p.min,max:p.max,tpl:p.tpl})])
));
export const perkCatalog=Object.freeze(Object.fromEntries(
 Object.entries(perks).map(([k,p])=>[k,Object.freeze({...p})])
));

export const uniqueCatalog=Object.freeze([
 [{name:'Raiz Cortante',slot:'weapon',perk:'edge',power:'execute'},{name:'Amuleto Verde',slot:'accessory',perk:'carapace',power:'ward'},{name:'Anel Espinhal',slot:'ring',perk:'cadence',power:'harvest'}],
 [{name:'Lâmina Jurada',slot:'weapon',perk:'ruin',power:'execute'},{name:'Sinete Sepulcral',slot:'ring',perk:'flux',power:'resonance'},{name:'Elmo do Sino',slot:'head',perk:'iron',power:'ward'}],
 [{name:'Fio de Cinza',slot:'weapon',perk:'ruin',power:'ember'},{name:'Couraça Vulcão',slot:'armor',perk:'carapace',power:'titan'},{name:'Brasa Viva',slot:'accessory',perk:'edge',power:'execute'}],
 [{name:'Presa do Brejo',slot:'weapon',perk:'hunt',power:'venom'},{name:'Véu Afogado',slot:'offhand',perk:'flux',power:'ward'},{name:'Pérola Turva',slot:'ring',perk:'well',power:'harvest'}],
 [{name:'Agulha Glacial',slot:'weapon',perk:'edge',power:'frost'},{name:'Grevas de Nhal',slot:'legs',perk:'hunt',power:'ward'},{name:'Cristal Mudo',slot:'accessory',perk:'well',power:'resonance'}],
 [{name:'Serra de Marfim',slot:'weapon',perk:'ruin',power:'blood'},{name:'Rosário Ósseo',slot:'accessory',perk:'mercy',power:'judgment'},{name:'Manoplas Cinza',slot:'hands',perk:'edge',power:'execute'}],
 [{name:'Gládio Vazio',slot:'weapon',perk:'iron',power:'titan'},{name:'Insígnia Rota',slot:'offhand',perk:'carapace',power:'ward'},{name:'Botas da Patrulha',slot:'feet',perk:'hunt',power:'harvest'}],
 [{name:'Martelo Rubro',slot:'weapon',perk:'ruin',power:'ember'},{name:'Núcleo Ígneo',slot:'ring',perk:'flux',power:'titan'},{name:'Couraça Líquida',slot:'armor',perk:'iron',power:'ward'}],
 [{name:'Lança Eclipse',slot:'weapon',perk:'edge',power:'judgment'},{name:'Selo Negro',slot:'ring',perk:'flux',power:'resonance'},{name:'Coroa Quebrada',slot:'head',perk:'well',power:'execute'}],
 [{name:'Foice do Vazio',slot:'weapon',perk:'ruin',power:'execute'},{name:'Amuleto Abissal',slot:'accessory',perk:'carapace',power:'pact'},{name:'Anel Silêncio',slot:'ring',perk:'edge',power:'titan'}]
].map(row=>Object.freeze(row.map(u=>Object.freeze({...u})))));

export function pickUnique(z,slot,rng){
 const pool=(uniqueCatalog[z|0]||[]).filter(u=>!slot||u.slot===slot);
 return pool.length?pick(pool,rng):null;
}

export function rollPowerPerk(rarity,mode,vocation,rng){
 const r=Math.max(0,Math.min(4,rarity|0));
 const pool=Object.keys(powers).filter(k=>k!=='pact'||vocation==='necro');
 let power=null;
 if(r>=3&&rng()<powerChance(r,mode)){
  const key=pick(pool,rng),p=powers[key];
  power={key,value:roll(p.min,p.max,rng)};
 }
 let perk=null;
 if(rng()<perkChance[r]){
  const keys=Object.keys(perks).filter(k=>perks[k].stat!=='heal'||vocation==='cleric');
  if(keys.length)perk=pick(keys,rng);
 }
 return {power,perk};
}

export function rollUniqueExtras(u,rng,vocation){
 if(!u)return {power:null,perk:null};
 const powerKey=u.power==='pact'&&vocation!=='necro'?'execute':u.power;
 const p=powers[powerKey];
 return {
  power:p?{key:powerKey,value:roll(p.min,p.max,rng)}:null,
  perk:perks[u.perk]?u.perk:null
 };
}

export function uniqueDropChance(source,rarity){
 if(source==='boss'&&rarity>=3)return rarity===4?.55:.22;
 if(source==='dungeon'&&rarity>=4)return .28;
 return 0;
}
