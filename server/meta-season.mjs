/** Catálogo e helpers de diárias, contratos, temporada, pets e cosméticos. */
import * as combat from './combat.mjs';
import * as content from './content.mjs';

export const SEASON_ID='vigilia-1';
export const SEASON_NAME='Vigília I';
export const DAILY_SLOT_COUNT=5;
export const CONTRACT_SLOT_COUNT=4;
export const DAILY_SEASON_BONUS=40;

export function utcDayKey(t){return new Date(t).toISOString().slice(0,10);}
export function hashDay(day){
 let h=2166136261;
 for(let i=0;i<day.length;i++){h^=day.charCodeAt(i);h=Math.imul(h,16777619);}
 return h>>>0;
}
export function seededPick(arr,seed,n){
 let h=seed>>>0;
 const a=arr.slice();
 for(let i=a.length-1;i>0;i--){
  h=(Math.imul(h,1664525)+1013904223)>>>0;
  const j=h%(i+1);
  const t=a[i];a[i]=a[j];a[j]=t;
 }
 return a.slice(0,Math.min(n,a.length));
}

export const petCatalog=Object.freeze({
 umbral_moth:Object.freeze({
  id:'umbral_moth',name:'Mariposa Umbral',glyph:'🦋',rarity:3,role:'Ofensiva',
  art:'moth',sprite:'assets/images/pets/umbral-moth.svg',
  blurb:'Companheira da Penumbra — paira junto ao herói e fortalece o golpe.',
  color:'#9b7dff',trail:'#c4b0ff',
  buff:Object.freeze({damagePct:.03,manaRegen:.12}),
  buffLines:Object.freeze([
   Object.freeze({stat:'damage',label:'Dano',value:'+3%',hint:'Multiplica o dano final'}),
   Object.freeze({stat:'manaRegen',label:'Regen. mana',value:'+0,12',hint:'Recuperação passiva de PM'})
  ]),
  buffText:'+3% dano · +0,12 regen. mana',
  unlock:Object.freeze({mile:'s4',need:420,label:'Marco · Mariposa Umbral'})
 }),
 ash_hound:Object.freeze({
  id:'ash_hound',name:'Cão de Cinzas',glyph:'🐺',rarity:3,role:'Guardião',
  art:'hound',sprite:'assets/images/pets/ash-hound.svg',
  blurb:'Guardião da Vigília — endurece a pele e a tenacidade.',
  color:'#e08a4c',trail:'#f0b07a',
  buff:Object.freeze({hpPct:.04,tenacity:.02}),
  buffLines:Object.freeze([
   Object.freeze({stat:'hp',label:'Vida máxima',value:'+4%',hint:'Aumenta PV derivados'}),
   Object.freeze({stat:'tenacity',label:'Tenacidade',value:'+2 p.p.',hint:'Resiste a controles'})
  ]),
  buffText:'+4% PV · +2 p.p. tenacidade',
  unlock:Object.freeze({mile:'s5',need:580,label:'Marco · Sentinela da Vigília'})
 }),
 vigil_wisp:Object.freeze({
  id:'vigil_wisp',name:'Fogo-fátuo da Vigília',glyph:'✦',rarity:4,role:'Ascensão',
  art:'wisp',sprite:'assets/images/pets/vigil-wisp.svg',
  blurb:'Chama final da temporada — acelera crítico e regeneração.',
  color:'#efc36e',trail:'#ffe6a8',
  buff:Object.freeze({damagePct:.04,crit:.015,manaRegen:.18}),
  buffLines:Object.freeze([
   Object.freeze({stat:'damage',label:'Dano',value:'+4%',hint:'Multiplica o dano final'}),
   Object.freeze({stat:'crit',label:'Crítico',value:'+1,5%',hint:'Chance crítica adicional'}),
   Object.freeze({stat:'manaRegen',label:'Regen. mana',value:'+0,18',hint:'Recuperação passiva de PM'})
  ]),
  buffText:'+4% dano · +1,5% crítico · +0,18 regen. mana',
  unlock:Object.freeze({mile:'s6',need:800,label:'Marco · Arauto da Última Vigília'})
 })
});

export const auraCatalog=Object.freeze({
 penumbra:Object.freeze({id:'penumbra',name:'Aura da Penumbra',rarity:2,color:'#c9a45c',fx:'penumbra',blurb:'Halo âmbar suave ao redor do herói.'}),
 ember_ring:Object.freeze({id:'ember_ring',name:'Anel de Brasas',rarity:3,color:'#e07a3a',fx:'ember',blurb:'Partículas de brasa orbitam o personagem.'}),
 eclipse_veil:Object.freeze({id:'eclipse_veil',name:'Véu do Eclipse',rarity:4,color:'#7aaff0',fx:'eclipse',blurb:'Véu azulado com pulso lunar no nameplate.'}),
 vigil_crown:Object.freeze({id:'vigil_crown',name:'Coroa da Vigília',rarity:4,color:'#efc36e',fx:'crown',blurb:'Coroa luminosa — efeito lendário da temporada.'})
});

export const seasonTitleDefs=Object.freeze({
 'Vigilante Temperado':Object.freeze({rarity:3,fx:'ember',color:'#e2a85c',attribute:'vit',bonus:1,blurb:'Título temperado · brasa no nameplate'}),
 'Sentinela da Vigília':Object.freeze({rarity:4,fx:'eclipse',color:'#7aaff0',attribute:'wis',bonus:2,blurb:'Sentinela · véu lunar e +2 Sabedoria'}),
 'Arauto da Última Vigília':Object.freeze({rarity:4,fx:'crown',color:'#efc36e',attribute:'str',bonus:2,blurb:'Marco final · coroa dourada e +2 Força'})
});

export const dailyCatalog=Object.freeze({
 hunt:{id:'hunt',label:'Vitórias em caçada',need:15,reward:55,ico:'⚔',
  how:'Vença encontros no modo Caçada (abates contam 1 a 1). Dungeon e boss não avançam esta meta.',
  tip:'Região liberada · retome a última caçada com L'},
 gather:{id:'gather',label:'Recursos coletados',need:22,reward:50,ico:'⛏',
  how:'Colete minério, madeira ou ervas. Cada unidade colhida (incluindo bônus comuns) soma no progresso.',
  tip:'Ofícios · inicie coleta em uma região liberada'},
 craft:{id:'craft',label:'Tentativas de forja',need:4,reward:70,ico:'🔨',
  how:'Inicie fabricar ou joia épica na Forja. Sucesso e falha contam; a fila processa um a um.',
  tip:'Forja · enfileire peças da faixa do seu nível'},
 dungeon:{id:'dungeon',label:'Dungeons concluídas',need:2,reward:85,ico:'🗝',
  how:'Conclua 2 dungeons (onda final). Torres também contam como conclusão de andar.',
  tip:'Atlas · dungeon · região liberada'},
 boss:{id:'boss',label:'Chefes regionais',need:1,reward:95,ico:'☠',
  how:'Derrote 1 chefe regional hoje (modo Boss).',
  tip:'Atlas · chefe · região liberada'},
 elite:{id:'elite',label:'Elites ou pesados',need:3,reward:75,ico:'✦',
  how:'Abata 3 inimigos Elite de caçada ou Pesados (marcados no encontro).',
  tip:'Caçada · streak e encontros pesados'},
 kills:{id:'kills',label:'Vitórias em combate',need:28,reward:60,ico:'🩸',
  how:'Qualquer vitória em caça, dungeon ou chefe conta. Matilha conta cada queda.',
  tip:'Continue a jornada — qualquer modo serve'},
 tower:{id:'tower',label:'Andares da Torre',need:2,reward:100,ico:'🏔',
  how:'Conclua 2 andares da Torre Infinita hoje.',
  tip:'Dungeon · Torre · dificuldade liberada'}
});

export function pickDailyQuests(day){
 return seededPick(Object.values(dailyCatalog),hashDay(day+'·daily'),DAILY_SLOT_COUNT);
}

export function contractTemplates(day,regions){
 const h=hashDay(day);
 let zHunt=h%10,zGather=(h>>>4)%10,zBoss=(h>>>8)%10,zDungeon=(h>>>12)%10;
 if(zGather===zHunt)zGather=(zGather+3)%10;
 if(zBoss===zHunt||zBoss===zGather)zBoss=(zBoss+5)%10;
 if(zDungeon===zHunt||zDungeon===zGather||zDungeon===zBoss)zDungeon=(zDungeon+7)%10;
 const profsPool=['herb','mining','wood'];
 const prof=profsPool[h%3];
 const profLabel={herb:'ervas',mining:'minérios',wood:'madeiras'}[prof];
 return [
  {id:'hunt',kind:'hunt',zone:zHunt,need:12,reward:70,season:14,
   label:'Vitórias em '+regions[zHunt],
   how:'Vença 12 encontros de caçada em '+regions[zHunt]+'. Dungeon e chefe não contam.',
   tip:'Atlas · caçada · '+regions[zHunt]+' (Nv. '+(1+10*zHunt)+')'},
  {id:'gather',kind:'gather',zone:zGather,prof,need:18,reward:60,season:12,
   label:'Coleta de '+profLabel+' · '+regions[zGather],
   how:'Colete 18 '+profLabel+' em '+regions[zGather]+'. Qualquer raridade soma.',
   tip:'Ofícios · '+({herb:'Herbalismo',mining:'Mineração',wood:'Lenhador'}[prof])+' · '+regions[zGather]},
  {id:'boss',kind:'boss',zone:zBoss,need:1,reward:90,season:18,
   label:'Chefe de '+regions[zBoss],
   how:'Derrote o chefe regional de '+regions[zBoss]+' uma vez hoje.',
   tip:'Atlas · chefe · '+regions[zBoss]+' (Nv. '+(1+10*zBoss+7)+')'},
  {id:'dungeon',kind:'dungeon',zone:zDungeon,need:1,reward:85,season:16,
   label:'Dungeon · '+regions[zDungeon],
   how:'Conclua a dungeon de '+regions[zDungeon]+' (onda final). Torre não substitui este contrato.',
   tip:'Atlas · dungeon · '+regions[zDungeon]+' (Nv. '+(1+10*zDungeon+4)+')'}
 ];
}

export const seasonMilestones=Object.freeze([
 {id:'s1',need:50,gold:120,potions:Object.freeze({hp2:4}),
  label:'Primeiros passos',
  how:'Acumule 50 XP de temporada com caçadas, chefes, craft raro+ e pacotes diários.',
  tip:'+1 XP por abate em caça · +40 ao resgatar diárias'},
 {id:'s2',need:140,gold:280,potions:Object.freeze({hp2:6,mp2:4}),materials:Object.freeze({'mob:0:1':10}),
  aura:'penumbra',
  label:'Aura da Penumbra',
  how:'140 XP desbloqueia a aura cosmética da Penumbra — halo âmbar permanente.',
  tip:'Contratos regionais aceleram o ritmo'},
 {id:'s3',need:280,gold:520,potions:Object.freeze({hp3:2,mp3:2,might:1}),materials:Object.freeze({'mining:1:1':6,'wood:1:1':6}),
  badge:'Vigilante Temperado',aura:'ember_ring',
  label:'Vigilante Temperado',
  how:'Título com efeito de brasa no nameplate e +1 Vitalidade enquanto exibido.',
  tip:'Sem FOMO: o XP não expira no dia'},
 {id:'s4',need:420,gold:780,potions:Object.freeze({hp3:3,mp3:3,fortune:1}),materials:Object.freeze({'boss:2':1}),
  pet:'umbral_moth',
  label:'Mariposa Umbral',
  how:'Pet companheiro com buff de combate (+3% dano · regen. mana). Equipável no painel.',
  tip:'Combine diárias (+40) com chefes (+5)'},
 {id:'s5',need:580,gold:1100,potions:Object.freeze({hp3:4,mp3:4,might:2}),materials:Object.freeze({'mob:2:2':4,'herb:2:1':6}),
  badge:'Sentinela da Vigília',aura:'eclipse_veil',pet:'ash_hound',
  label:'Sentinela da Vigília',
  how:'Título lunar (+2 Sabedoria), Véu do Eclipse e Cão de Cinzas (buff de PV).',
  tip:'Torre semanal também concede XP de temporada'},
 {id:'s6',need:800,gold:1600,potions:Object.freeze({hp3:5,mp3:5,might:2,fortune:2}),materials:Object.freeze({'boss:4':1,'mining:3:2':4}),
  badge:'Arauto da Última Vigília',aura:'vigil_crown',pet:'vigil_wisp',
  label:'Arauto da Última Vigília',
  how:'Marco final — título lendário, Coroa da Vigília e Fogo-fátuo (buff máximo).',
  tip:'O progresso só reinicia em wipe oficial da temporada'}
]);

export const seasonSources=Object.freeze([
 {label:'Vitória em caçada',xp:'+1'},
 {label:'Vitória em dungeon',xp:'+2'},
 {label:'Chefe abatido',xp:'+5'},
 {label:'Craft raro / épico+',xp:'+3 / +8'},
 {label:'Resgatar diárias',xp:'+'+DAILY_SEASON_BONUS},
 {label:'Resgatar contratos regionais',xp:'+pacote (≈60)'},
 {label:'Marco semanal da Torre',xp:'+15'}
]);

export function seasonRewardText(m){
 const parts=[];
 if(m.gold)parts.push(m.gold+' ◈');
 for(const [k,n] of Object.entries(m.potions||{}))parts.push(n+'× '+(combat.consumables[k]?.name||k));
 for(const [k,n] of Object.entries(m.materials||{})){
  const [kind,z]=k.split(':');
  parts.push(n+'× '+(content.materialResources[kind]?.[Number(z)]||k));
 }
 if(m.badge)parts.push('Título · '+m.badge);
 if(m.aura&&auraCatalog[m.aura])parts.push('Aura · '+auraCatalog[m.aura].name);
 if(m.pet&&petCatalog[m.pet])parts.push('Pet · '+petCatalog[m.pet].name);
 return parts.join(' · ');
}

export function seasonTitleActive(s){
 if(!s?.seasonTitle)return null;
 const def=seasonTitleDefs[s.seasonTitle]||{};
 return {
  name:s.seasonTitle,season:true,
  rarity:def.rarity??2,fx:def.fx||'ember',color:def.color||'#e2bd75',
  attribute:def.attribute||null,bonus:def.bonus||0,
  blurb:def.blurb||''
 };
}

export function petView(s){
 const ownedIds=new Set(Object.keys(s.pets||{}).filter(id=>petCatalog[id]));
 const active=s.pet&&petCatalog[s.pet]?petCatalog[s.pet]:null;
 const pack=p=>({
  ...p,
  buffLines:p.buffLines||[],
  unlocked:ownedIds.has(p.id),
  equipped:s.pet===p.id,
  unlockLabel:p.unlock?.label||'Temporada Vigília I',
  unlockNeed:p.unlock?.need||0
 });
 return {
  active:active?pack(active):null,
  owned:[...ownedIds].map(id=>pack(petCatalog[id])),
  catalog:Object.values(petCatalog).map(pack),
  ownedCount:ownedIds.size,
  total:Object.keys(petCatalog).length
 };
}

export function auraView(s){
 const owned=Object.keys(s.auras||{}).filter(id=>auraCatalog[id]);
 const active=s.aura&&auraCatalog[s.aura]?auraCatalog[s.aura]:null;
 return {
  active:active?{...active,equipped:true}:null,
  owned:owned.map(id=>{
   const a=auraCatalog[id];
   return {...a,equipped:s.aura===id};
  }),
  catalog:Object.values(auraCatalog)
 };
}

export function applyPetBuffs(st,s){
 const pet=s?.pet&&petCatalog[s.pet];
 if(!pet?.buff||!st)return st;
 const b=pet.buff;
 if(b.damagePct)st.damage=Math.max(1,Math.round(st.damage*(1+b.damagePct)));
 if(b.hpPct){
  const nh=Math.max(1,Math.round(st.hp*(1+b.hpPct)));
  st.hp=nh;
 }
 if(b.crit)st.crit=Math.min(.45,(st.crit||0)+b.crit);
 if(b.tenacity)st.tenacity=Math.min(.45,(st.tenacity||0)+b.tenacity);
 if(b.manaRegen)st.manaRegen=Math.min(7,(st.manaRegen||0)+b.manaRegen);
 return st;
}

export function applySeasonTitleAttrs(a,s){
 if(s?.title)return; // título de conquista tem prioridade no caller
 const st=seasonTitleActive(s);
 if(st?.attribute&&st.bonus)a[st.attribute]=(a[st.attribute]||0)+st.bonus;
}

export function grantSeasonUnlocks(s,m){
 const notes=[];
 if(m.badge){
  s.season.badges??={};s.season.badges[m.id]=m.badge;s.seasonTitle=m.badge;
  notes.push('Título · '+m.badge);
 }
 if(m.aura&&auraCatalog[m.aura]){
  s.auras??={};s.auras[m.aura]=true;
  if(!s.aura)s.aura=m.aura;
  notes.push('Aura · '+auraCatalog[m.aura].name);
 }
 if(m.pet&&petCatalog[m.pet]){
  s.pets??={};s.pets[m.pet]=true;
  if(!s.pet)s.pet=m.pet;
  notes.push('Pet · '+petCatalog[m.pet].name);
 }
 return notes;
}
