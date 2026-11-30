(()=>{'use strict';
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),nf=n=>Number(n).toLocaleString('pt-BR');
const voc={war:'Guerreiro',ranger:'Arqueiro',mage:'Mago',cleric:'Clérigo',necro:'Necromante'},prof={mining:'Mineração',wood:'Lenhador',herb:'Herbalismo'},rar=['Comum','Incomum','Raro','Épico','Lendário'],regions=['Clareira Morta','Ruínas de Valdren','Montes de Cinza','Brejo do Lamento','Geleiras de Nhal','Ossário de Marfim','Fortaleza da Vigília','Fenda Rubra','Domínio do Eclipse','Abismo de Nethar'],slots={weapon:'Arma',head:'Cabeça',armor:'Peitoral',offhand:'Mão secundária',hands:'Luvas',legs:'Calças',feet:'Botas',ring:'Anel',accessory:'Amuleto'},cats={level:'Nível',power:'Poder de combate',tower:'Torre Infinita',towerWeek:'Torre · semana',professions:'Profissões (soma)',mining:'Mineração',wood:'Lenhador',herb:'Herbalismo',craft:'Fabricação',collected:'Coletas totais',mined:'Minérios coletados',logged:'Madeiras coletadas',herbs:'Ervas coletadas'};
const api=String(window.ELDORIA_CONFIG.onlineApi||'').replace(/\/$/,'');let token='',data=null,page='play',busy=false,polling=null,category='level',rankPage=0,rankCls='',rankBracket='',rankSelf=null,market=null;
let presenceBusy=false,presenceInCity=false;
let rosterSlots=[],selectedCharId=null,creating71=false;
const TOKEN_KEY='nethar-session-token',REMEMBER_KEY='nethar-login-remember',QOL_PREFS_KEY='nethar-qol-prefs';
function readStoredToken(){try{const t=localStorage.getItem(TOKEN_KEY);return /^[a-f0-9]{64}$/.test(t||'')?t:'';}catch{return '';}}
function persistToken(value){try{if(value)localStorage.setItem(TOKEN_KEY,value);else localStorage.removeItem(TOKEN_KEY);}catch{}}
function setSessionToken(value){token=value||'';persistToken(token);}
function clearSession(opts){setSessionToken('');data=null;market=null;rosterSlots=[];selectedCharId=null;creating71=false;if(opts?.gate)setGateLogin71(true);else setGateLogin71(false);}
function readQolPrefs(){try{const raw=JSON.parse(localStorage.getItem(QOL_PREFS_KEY)||'{}');return raw&&typeof raw==='object'?raw:{};}catch{return {};}}
function writeQolPrefs(patch){const next={...readQolPrefs(),...patch};try{localStorage.setItem(QOL_PREFS_KEY,JSON.stringify(next));}catch{}return next;}

function nextLevelUnlocks(c){
 const next=(c.level||1)+1;
 if(next>100)return [];
 const out=[];
 for(let z=0;z<10;z++){
  if(1+10*z===next)out.push('Caçada · '+regions[z]);
  if(1+10*z+4===next)out.push('Dungeon · '+regions[z]);
  if(1+10*z+7===next)out.push('Boss · '+regions[z]);
  const g=c.gatherGates?.[z];
  if(g===next)out.push('Coleta T'+(z+1)+' · '+regions[z]);
 }
 for(const n of (c.talentTree||[]).flatMap(p=>p.nodes).filter(n=>n.level===next&&!(n.rank>0)).slice(0,4))
  out.push('Talento · '+n.name);
 if([30,60,90].includes(next))out.push('Juramento · etapa Nv. '+next);
 return out.slice(0,8);
}
function deathLogBlock(c){
 const log=c.deathLog||[];
 const mode={hunt:'Caçada',dungeon:'Dungeon',boss:'Boss',trial:'Provação'};
 const tips=(c.lastDeath?.tips||[]).map(t=>'<button type="button" class="secondary" data-death-act="'+esc(t.id)+'" data-act-kind="'+esc(t.act||'')+'" data-mode="'+esc(t.mode||'')+'" data-zone="'+(t.zone??'')+'">'+esc(t.label)+'</button>').join('');
 if(!log.length)return '<section class="qol92-deaths"><h3>Histórico de mortes</h3><p class="muted">Nenhuma derrota registrada ainda.</p></section>';
 return '<section class="qol92-deaths"><h3>Histórico de mortes</h3>'+
  (tips?'<div class="qol92-death-actions"><small>Após a última derrota</small><div class="offline-actions">'+tips+'</div></div>':'')+
  '<ul class="qol92-death-list">'+log.map(e=>{
  const when=e.at?new Date(e.at).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'—';
  return '<li><b>'+esc(e.enemy||'Inimigo')+'</b><small>'+esc(mode[e.mode]||e.mode||'?')+' · '+esc(regions[e.zone]||'—')+' · Nv. '+(e.level||'?')+' · '+esc(when)+'</small><span>'+esc(e.cause||'Dano acumulado')+'</span></li>';
 }).join('')+'</ul></section>';
}

let metaTab93='daily';
const metaTabs93=[
 {id:'daily',label:'Diárias',ico:'☀',hint:'Objetivos UTC do dia'},
 {id:'contracts',label:'Contratos',ico:'🗺',hint:'Rotativos por região'},
 {id:'season',label:'Temporada',ico:'☽',hint:'Marcos da Vigília'}
];
function metaRing93(pct,label){
 const p=Math.max(0,Math.min(100,pct|0));
 return '<div class="meta93-ring" style="--p:'+p+'" role="img" aria-label="'+esc(label)+' '+p+'%"><span>'+p+'%</span></div>';
}
function metaDailyPane93(c){
 const d=c.dailies;if(!d?.quests?.length)return '<p class="muted">Diárias indisponíveis.</p>';
 const total=d.count||d.quests.length;
 const doneCount=d.done??d.quests.filter(q=>(q.prog||0)>=q.need).length;
 const done=doneCount>=total;
 const gold=d.totalGold??d.quests.reduce((n,q)=>n+(q.reward||0),0);
 const bonus=d.seasonBonus||40;
 const packPct=Math.floor(doneCount*100/Math.max(1,total));
 const rows=d.quests.map(q=>{
  const prog=Math.min(q.need,q.prog||0),pct=Math.min(100,Math.floor(prog*100/Math.max(1,q.need)));
  const complete=prog>=q.need;
  return '<article class="meta93-quest'+(complete?' is-done':'')+(complete?' meta93-spark':'')+'">'+
   '<header><span class="meta93-qico" aria-hidden="true">'+(q.ico||'☀')+'</span><b>'+esc(q.label)+'</b><span class="px-mono">'+nf(prog)+'/'+nf(q.need)+'</span></header>'+
   '<div class="meta93-bar"><i style="width:'+pct+'%"></i></div>'+
   '<p class="meta93-how">'+esc(q.how||'Complete o objetivo no jogo.')+'</p>'+
   (q.tip?'<p class="meta93-tip muted">'+esc(q.tip)+'</p>':'')+
   '<footer><em>'+pct+'%</em><strong class="tone-gold">+'+nf(q.reward)+' ◈</strong></footer></article>';
 }).join('');
 return '<section class="meta93-pane meta93-pane-daily">'+
  '<header class="meta93-hero meta93-hero-glow">'+
   '<span class="meta93-ico meta93-ico-pulse" aria-hidden="true">☀</span>'+
   '<div><b>Diárias</b><small>Reinicia em UTC · '+esc(d.day)+' · '+doneCount+'/'+total+'</small></div>'+
   metaRing93(packPct,'Pacote diário')+
   '<span class="px-chip">'+(d.claimed?'Resgatado':done?'Pronto':'+'+nf(gold)+' ◈')+'</span></header>'+
  '<p class="meta93-lead">Cinco metas rotativas por dia (sorteio UTC). Resgate único concede o ouro de todas, <b>3 fragmentos</b> e <b>+'+nf(bonus)+' XP de temporada</b>.</p>'+
  '<div class="meta93-quests">'+rows+'</div>'+
  '<div class="meta93-reward-box'+(done&&!d.claimed?' is-ready':'')+'">'+
   '<div><b>Recompensa do pacote</b><small>'+nf(gold)+' ◈ · 3 fragmentos · +'+nf(bonus)+' XP temp.</small></div>'+
   '<button type="button" class="primary meta93-claim" data-act="claimDaily" '+(d.claimed||!done||c.activity?'disabled':'')+'>'+
    (d.claimed?'Já resgatado hoje':done?'Resgatar · '+nf(gold)+' ◈':'Complete '+total+' metas')+'</button></div></section>';
}
function metaContractsPane93(c){
 const d=c.contracts;if(!d?.quests?.length)return '<p class="muted">Contratos indisponíveis.</p>';
 const total=d.count||d.quests.length;
 const doneCount=d.done??d.quests.filter(q=>(q.prog||0)>=q.need).length;
 const done=doneCount>=total;
 const gold=d.totalGold??d.quests.reduce((n,q)=>n+(q.reward||0),0);
 const bonus=d.seasonBonus||0;
 const packPct=Math.floor(doneCount*100/Math.max(1,total));
 const rows=d.quests.map(q=>{
  const prog=Math.min(q.need,q.prog||0),pct=Math.min(100,Math.floor(prog*100/Math.max(1,q.need)));
  const complete=prog>=q.need;
  const goMode=q.kind==='gather'?'gather':q.kind==='boss'?'boss':q.kind==='dungeon'?'dungeon':'hunt';
  const go=Number.isInteger(q.zone)&&!complete
   ?'<button type="button" class="secondary meta93-go" data-open65="play" data-journey-mode="'+goMode+'" data-journey-zone="'+q.zone+'"'+(q.prof?' data-journey-prof="'+esc(q.prof)+'"':'')+'>Ir · '+esc(regions[q.zone])+'</button>'
   :'';
  return '<article class="meta93-quest'+(complete?' is-done':'')+'">'+
   '<header><span class="meta93-kind">'+esc({hunt:'Caça',gather:'Coleta',boss:'Chefe',dungeon:'Dungeon'}[q.kind]||q.kind||'')+'</span><b>'+esc(q.label)+'</b><span class="px-mono">'+nf(prog)+'/'+nf(q.need)+'</span></header>'+
   '<div class="meta93-bar"><i style="width:'+pct+'%"></i></div>'+
   '<p class="meta93-how">'+esc(q.how||'Complete o contrato na região indicada.')+'</p>'+
   (q.tip?'<p class="meta93-tip muted">'+esc(q.tip)+'</p>':'')+
   '<footer><em>'+pct+'%</em><strong class="tone-gold">+'+nf(q.reward)+' ◈</strong>'+
   (q.season?'<small class="muted">+'+nf(q.season)+' XP temp.</small>':'')+go+'</footer></article>';
 }).join('');
 return '<section class="meta93-pane meta93-pane-contracts">'+
  '<header class="meta93-hero meta93-hero-glow">'+
   '<span class="meta93-ico" aria-hidden="true">🗺</span>'+
   '<div><b>Contratos regionais</b><small>Rotativos UTC · '+esc(d.day)+' · '+doneCount+'/'+total+'</small></div>'+
   metaRing93(packPct,'Contratos')+
   '<span class="px-chip">'+(d.claimed?'Resgatado':done?'Pronto':'+'+nf(gold)+' ◈')+'</span></header>'+
  '<p class="meta93-lead">Quatro contratos apontam regiões diferentes a cada dia — caça, coleta, chefe e dungeon. Resgate concede ouro, materiais e <b>+'+nf(bonus)+' XP de temporada</b>.</p>'+
  '<div class="meta93-quests">'+rows+'</div>'+
  '<div class="meta93-reward-box'+(done&&!d.claimed?' is-ready':'')+'">'+
   '<div><b>Recompensa do pacote</b><small>'+nf(gold)+' ◈ · 2 materiais · +'+nf(bonus)+' XP temp.</small></div>'+
   '<button type="button" class="primary meta93-claim" data-act="claimContracts" '+(d.claimed||!done||c.activity?'disabled':'')+'>'+
    (d.claimed?'Já resgatado hoje':done?'Resgatar · '+nf(gold)+' ◈':'Complete '+total+' contratos')+'</button></div></section>';
}
function metaCosmetics93(c){
 const pets=c.petState?.owned||[];
 const auras=c.auraState?.owned||[];
 const owned=c.petState?.ownedCount||pets.length,total=c.petState?.total||0;
 const petCards=pets.map(p=>'<button type="button" class="meta93-cosmetic'+(p.equipped?' is-on':'')+'" data-act="equipPet" data-id="'+(p.equipped?'none':esc(p.id))+'" '+(c.activity?'disabled':'')+'>'+
  (p.sprite
   ?'<span class="meta93-pet-thumb" style="--pet:'+esc(p.color||'#c9a45c')+'" aria-hidden="true"><img src="'+esc(p.sprite)+'" alt="" width="40" height="40" loading="lazy"></span>'
   :'<span class="meta93-pet-glyph" style="--pet:'+esc(p.color||'#c9a45c')+'" aria-hidden="true">'+esc(p.glyph||'✦')+'</span>')+
  '<b>'+esc(p.name)+'</b><small>'+esc(p.buffText||'')+'</small>'+
  '<em>'+(p.equipped?'Recolher':'Equipar')+'</em></button>').join('');
 const auraCards=auras.map(a=>'<button type="button" class="meta93-cosmetic'+(a.equipped?' is-on':'')+'" data-act="equipAura" data-id="'+(a.equipped?'none':esc(a.id))+'" '+(c.activity?'disabled':'')+'>'+
  '<span class="meta93-aura-swatch" style="--aura:'+esc(a.color||'#c9a45c')+'" aria-hidden="true"></span>'+
  '<b>'+esc(a.name)+'</b><small>'+esc(a.blurb||'')+'</small>'+
  '<em>'+(a.equipped?'Remover':'Equipar')+'</em></button>').join('');
 return '<aside class="meta93-cosmetics"><header class="meta93-cosmetics-head"><div><b>Coleção da Vigília</b>'+
  '<small class="meta93-cosmetics-sub">'+(total?nf(owned)+'/'+nf(total)+' companheiros':'Pets e auras da temporada')+'</small></div>'+
  '<button type="button" class="secondary meta93-pets-open" data-open65="pets">Abrir companheiros</button></header>'+
  (pets.length?'<div class="meta93-cosmetic-row"><small>Pets</small><div class="meta93-cosmetic-grid">'+petCards+'</div></div>':'<p class="meta93-cosmetics-empty muted">Nenhum pet liberado ainda — avance os marcos ou abra a galeria.</p>')+
  (auras.length?'<div class="meta93-cosmetic-row"><small>Auras</small><div class="meta93-cosmetic-grid">'+auraCards+'</div></div>':'')+
  '</aside>';
}
let petFocus93=null;
const petRarColors93=['#a8afb6','#73b88d','#75a9dc','#c28de5','#e2bd75'];
function petSprite93(p,opts={}){
 const big=!!opts.big;
 const src=p.sprite||'';
 const cls='pets93-sprite'+(big?' is-hero':'')+(p.art?' art-'+esc(p.art):'');
 if(src)return '<div class="'+cls+'" style="--pet:'+esc(p.color||'#c9a45c')+'" aria-hidden="true"><img src="'+esc(src)+'" alt="" width="'+(big?160:72)+'" height="'+(big?160:72)+'" loading="lazy"></div>';
 return '<div class="'+cls+' is-glyph" style="--pet:'+esc(p.color||'#c9a45c')+'" aria-hidden="true"><span>'+esc(p.glyph||'✦')+'</span></div>';
}
function petBuffCards93(p){
 const lines=p.buffLines?.length?p.buffLines:[{stat:'buff',label:'Bônus',value:p.buffText||'—',hint:''}];
 const ico={damage:'⚔',hp:'❤',crit:'✦',manaRegen:'◇',tenacity:'🛡',buff:'◆'};
 return lines.map(l=>'<article class="pets93-buff" data-stat="'+esc(l.stat||'')+'"><span class="pets93-buff-ico" aria-hidden="true">'+(ico[l.stat]||'◆')+'</span><div><b>'+esc(l.label||'Bônus')+'</b><strong>'+esc(l.value||'')+'</strong>'+(l.hint?'<small>'+esc(l.hint)+'</small>':'')+'</div></article>').join('');
}
function petsPanel93(){
 const c=data.character,st=c.petState||{};
 const catalog=st.catalog||[];
 const owned=st.ownedCount||0,total=st.total||catalog.length||0;
 const focusId=petFocus93&&catalog.some(p=>p.id===petFocus93)?petFocus93:(st.active?.id||catalog.find(p=>p.unlocked)?.id||catalog[0]?.id||null);
 petFocus93=focusId;
 const focus=catalog.find(p=>p.id===focusId)||null;
 const rar=focus?petRarColors93[focus.rarity]||petRarColors93[2]:'#c9a45c';
 const showcase=focus
  ?'<section class="pets93-stage'+(focus.unlocked?'':' is-locked')+(focus.equipped?' is-on':'')+'" style="--pet:'+esc(focus.color||rar)+';--rar:'+rar+'">'+
    '<div class="pets93-stage-glow" aria-hidden="true"></div>'+
    petSprite93(focus,{big:true})+
    '<div class="pets93-stage-copy">'+
     '<div class="pets93-badges"><span class="pets93-rar">'+esc(['Comum','Incomum','Raro','Épico','Lendário'][focus.rarity]||'Companheiro')+'</span>'+
     (focus.role?'<span class="pets93-role">'+esc(focus.role)+'</span>':'')+
     (focus.equipped?'<span class="pets93-live">Em campo</span>':focus.unlocked?'<span class="pets93-live is-ready">Disponível</span>':'<span class="pets93-live is-lock">Bloqueado</span>')+
     '</div>'+
     '<b class="pets93-name">'+esc(focus.name)+'</b>'+
     '<p class="pets93-blurb">'+esc(focus.blurb||'')+'</p>'+
     '<div class="pets93-buffs">'+petBuffCards93(focus)+'</div>'+
     '<footer class="pets93-stage-foot">'+
      (focus.unlocked
       ?'<button type="button" class="'+(focus.equipped?'secondary':'forge72-cta')+'" data-act="equipPet" data-id="'+(focus.equipped?'none':esc(focus.id))+'" '+(c.activity?'disabled':'')+'>'+(focus.equipped?'Recolher companheiro':'Equipar companheiro')+'</button>'
       :'<p class="pets93-unlock muted">Desbloqueie em <b>'+esc(focus.unlockLabel||'Temporada')+'</b>'+(focus.unlockNeed?' · '+nf(focus.unlockNeed)+' XP temp.':'')+'</p>')+
      '<button type="button" class="secondary" data-open65="meta" data-metatab93="season">Ver temporada</button>'+
     '</footer>'+
    '</div></section>'
  :'<p class="muted">Nenhum companheiro no catálogo.</p>';
 const cards=catalog.map(p=>{
  const on=p.id===focusId,tone=petRarColors93[p.rarity]||rar;
  return '<button type="button" class="pets93-card'+(on?' is-focus':'')+(p.equipped?' is-on':'')+(p.unlocked?'':' is-locked')+'" style="--pet:'+esc(p.color||tone)+';--rar:'+tone+'" data-pet-focus="'+esc(p.id)+'" aria-pressed="'+(on?'true':'false')+'">'+
   petSprite93(p)+
   '<div class="pets93-card-copy"><b>'+esc(p.name)+'</b><small>'+esc(p.role||'')+(p.equipped?' · Em campo':p.unlocked?' · Liberado':' · Bloqueado')+'</small>'+
   '<span class="pets93-card-buff">'+esc(p.buffText||'')+'</span></div></button>';
 }).join('');
 const activeChip=st.active
  ?'<span class="px-chip" style="border-color:'+esc(st.active.color||'#c9a45c')+'">'+esc(st.active.glyph||'✦')+' '+esc(st.active.name)+'</span>'
  :'<span class="px-chip">Sem pet</span>';
 const body='<div class="pets93">'+
  '<section class="forge75-block pets93-hero">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">🐾</span><div><b>Companheiros da Vigília</b><small>Sprites, atributos e bônus ativos no combate</small></div></header>'+
   '<p class="pets93-lead">Pets concedem buffs reais calculados no servidor. Equipe um de cada vez — o companheiro aparece na cidade e nas lutas.</p>'+
   '<div class="pets93-summary">'+
    '<div class="pets93-stat"><b class="px-mono">'+nf(owned)+'/'+nf(total)+'</b><small>Desbloqueados</small></div>'+
    '<div class="pets93-stat"><b class="px-mono">'+(st.active?'1':'0')+'</b><small>Em campo</small></div>'+
    '<div class="pets93-stat tone-gold"><b>'+(st.active?esc(st.active.buffText):'—')+'</b><small>Bônus ativo</small></div>'+
   '</div>'+
   showcase+
  '</section>'+
  '<section class="forge75-block pets93-gallery">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">▣</span><div><b>Galeria</b><small>Toque para inspecionar sprite e atributos</small></div></header>'+
   '<div class="pets93-grid">'+cards+'</div>'+
  '</section></div>';
 return hallShell75({
  id:'pets',
  meta:activeChip+'<span class="px-chip px-mono">'+nf(owned)+'/'+nf(total)+'</span>'+hallMetaGold75(c),
  body
 });
}
function metaSeasonPane93(c){
 const se=c.season;if(!se?.milestones)return '<p class="muted">Temporada indisponível.</p>';
 const track=(se.track||se.milestones).map((m,i)=>{
  const cls=m.claimed?'is-claimed':m.ready?'is-ready':'';
  return '<li class="'+cls+'" title="'+esc(m.label)+'"><i></i><span>'+(i+1)+'</span></li>';
 }).join('');
 const rows=se.milestones.map(m=>{
  const cur=Math.min(se.xp||0,m.need),pct=Math.min(100,Math.floor((se.xp||0)*100/Math.max(1,m.need)));
  const tags=[m.badge?'Título':'',m.petName?'Pet · '+m.petName:'',m.auraName?'Aura · '+m.auraName:''].filter(Boolean);
  return '<article class="meta93-mile'+(m.claimed?' is-claimed':m.ready?' is-ready':'')+(m.tier==='premium'?' is-premium':'')+'">'+
   '<header><b>'+esc(m.label)+'</b><span class="px-mono">'+nf(cur)+'/'+nf(m.need)+' XP</span></header>'+
   '<div class="meta93-bar meta93-bar-gold"><i style="width:'+pct+'%"></i></div>'+
   '<p class="meta93-how">'+esc(m.how||'')+'</p>'+
   (tags.length?'<p class="meta93-tags">'+tags.map(t=>'<span>'+esc(t)+'</span>').join('')+'</p>':'')+
   (m.tip?'<p class="meta93-tip muted">'+esc(m.tip)+'</p>':'')+
   '<footer><em>'+pct+'%</em><span class="meta93-prize tone-gold">'+esc(m.rewardText||('+'+nf(m.gold)+' ◈'))+'</span>'+
   '<button type="button" class="secondary" data-act="claimSeason" data-id="'+esc(m.id)+'" '+(m.ready&&!c.activity?'':'disabled')+'>'+
    (m.claimed?'Resgatado':m.ready?'Resgatar':'Bloqueado')+'</button></footer></article>';
 }).join('');
 const sources=(se.sources||[]).map(s=>'<li><span>'+esc(s.label)+'</span><b class="px-mono">'+esc(s.xp)+'</b></li>').join('');
 const badges=Object.values(se.badges||{});
 const nxt=se.next;
 const seasonBonus=c.dailies?.seasonBonus||40;
 const dailyEta=nxt&&nxt.remain>0?Math.ceil(nxt.remain/Math.max(1,seasonBonus)):0;
 const nextCard=nxt
  ?'<aside class="meta93-next'+(nxt.ready?' is-ready meta93-spark':'')+'"><b>'+(nxt.ready?'Pronto para resgate':'Próximo marco')+' · '+esc(nxt.label)+'</b>'+
   (nxt.ready
    ?'<small>XP suficiente — resgate abaixo.</small>'
    :'<small>Faltam <b class="px-mono">'+nf(nxt.remain)+'</b> XP · ~'+nf(nxt.remain)+' caçadas ou ~'+nf(dailyEta)+' pacote(s) de diárias</small>')+
   (nxt.rewardText?'<p class="meta93-next-prize">'+esc(nxt.rewardText)+'</p>':'')+
   '</aside>'
  :'<aside class="meta93-next is-done"><b>Temporada completa</b><small>Todos os marcos da Vigília I foram resgatados.</small></aside>';
 return '<section class="meta93-pane meta93-pane-season">'+
  '<header class="meta93-hero meta93-hero-glow meta93-hero-season">'+
   '<span class="meta93-ico meta93-ico-pulse" aria-hidden="true">☽</span>'+
   '<div><b>Temporada · '+esc(se.name||'Vigília I')+'</b><small>'+esc(se.blurb||'XP de temporada · sem FOMO diário')+'</small></div>'+
   metaRing93(se.pct||0,'Progresso da temporada')+
   '<span class="px-chip px-mono">'+nf(se.xp||0)+' XP</span></header>'+
  '<ol class="meta93-track" aria-label="Trilha da temporada">'+track+'</ol>'+
  nextCard+
  metaCosmetics93(c)+
  (badges.length?'<p class="meta93-badges">Títulos · '+badges.map(b=>'<span class="meta93-badge-pill">'+esc(b)+'</span>').join(' ')+'</p>':'')+
  (sources?'<aside class="meta93-sources"><b>Como ganhar XP</b><ul>'+sources+'</ul></aside>':'')+
  '<div class="meta93-miles">'+rows+'</div></section>';
}
function meta93(){
 const c=data.character;
 const tab=metaTabs93.some(t=>t.id===metaTab93)?metaTab93:'daily';
 metaTab93=tab;
 const d=c.dailies,co=c.contracts,se=c.season;
 const doneCount=d?.done??(d?.quests?d.quests.filter(q=>(q.prog||0)>=q.need).length:0);
 const dTotal=d?.count||d?.quests?.length||0;
 const coDone=co?.done??(co?.quests?co.quests.filter(q=>(q.prog||0)>=q.need).length:0);
 const coTotal=co?.count||co?.quests?.length||0;
 const ready=se?.milestones?.some(m=>m.ready);
 const metaChip=tab==='daily'
  ?'<span class="px-chip">'+(d?.claimed?'Diárias ok':doneCount+'/'+dTotal)+'</span>'
  :tab==='contracts'
  ?'<span class="px-chip">'+(co?.claimed?'Contratos ok':coDone+'/'+coTotal)+'</span>'
  :'<span class="px-chip px-mono'+(ready?' is-ready':'')+'">'+nf(se?.xp||0)+' XP</span>';
 const body=tab==='season'?metaSeasonPane93(c):tab==='contracts'?metaContractsPane93(c):metaDailyPane93(c);
 return hallShell75({
  id:'meta',
  meta:metaChip+hallMetaGold75(c),
  tabs:metaTabs93,tab,tabAttr:'data-metatab93',
  body
 });
}
function metaHudChip(c){
 const d=c.dailies,co=c.contracts,se=c.season;
 let daily='';
 if(d?.quests?.length){
  const total=d.count||d.quests.length;
  const done=d.done??d.quests.filter(q=>(q.prog||0)>=q.need).length;
  daily='<button type="button" class="c22-meta'+(d.claimed?' is-done':done>=total?' is-ready':'')+'" data-open65="meta" data-metatab93="daily" title="Diárias UTC">'+(d.claimed?'☀ Diárias ok':('☀ '+done+'/'+total))+'</button>';
 }
 let contracts='';
 if(co?.quests?.length){
  const total=co.count||co.quests.length;
  const done=co.done??co.quests.filter(q=>(q.prog||0)>=q.need).length;
  contracts='<button type="button" class="c22-meta'+(co.claimed?' is-done':done>=total?' is-ready':'')+'" data-open65="meta" data-metatab93="contracts" title="Contratos regionais">🗺 '+(co.claimed?'ok':done+'/'+total)+'</button>';
 }
 const ready=se?.milestones?.some(m=>m.ready);
 const season=se?'<button type="button" class="c22-meta'+(ready?' is-ready':'')+'" data-open65="meta" data-metatab93="season" title="Temporada · '+esc(se.name||'')+'">☽ '+nf(se.xp||0)+'</button>':'';
 const guild=c.guild
  ?'<button type="button" class="c22-meta" data-open65="guild" title="Guilda">['+esc(c.guild.tag)+']</button>'
  :'<button type="button" class="c22-meta" data-open65="guild" title="Guilda">Guilda</button>';
 const party=c.party||c.partyInvite
  ?'<button type="button" class="c22-meta'+(c.partyInvite?' is-ready':'')+'" data-open65="party" title="Party">'+(c.party?'⚑ '+c.party.members.length:'⚑ convite')+'</button>'
  :'<button type="button" class="c22-meta" data-open65="party" title="Party">⚑</button>';
 return daily+contracts+guild+party+season;
}
function forgeNextGoal(c){
 if(!c)return null;
 const recipes=c.recipes||{};
 for(let z=1;z<=9;z++){
  if(recipes[z])continue;
  const bossNeed=1+10*z+7;
  return {
   label:'Receita · '+regions[z],
   hint:c.level>=bossNeed?'Derrote o chefe da região':'Boss · Nv. '+bossNeed,
   pct:c.level>=bossNeed?null:Math.min(100,Math.floor(c.level*100/bossNeed)),
   done:false,open:'play'
  };
 }
 if((c.craft?.level||1)<100){
  const need=Math.max(1,c.craftXpNeed||1),xp=c.craft.xp||0;
  return {label:'Maestria Nv. '+(c.craft.level+1),hint:nf(xp)+' / '+nf(need)+' XP',pct:Math.min(100,Math.floor(xp*100/need)),done:false,open:'craft'};
 }
 const streak=c.craft?.failStreak||0;
 if(streak)return {label:'Foco de forja',hint:streak+'/5 · +'+Math.min(5,streak)*3+' p.p.',pct:Math.min(100,streak*20),done:false,open:'craft'};
 return {label:'Forja',hint:'Refine qualidade e raridade',pct:null,done:false,open:'craft'};
}
function sessionGoals(c){
 const goals=[];
 const d=c.dailies;
 if(d?.quests&&!d.claimed){
  const open=d.quests.find(q=>(q.prog||0)<q.need)||d.quests.find(q=>(q.prog||0)>=q.need);
  if(open){
   const pct=Math.min(100,Math.floor((open.prog||0)*100/Math.max(1,open.need)));
   goals.push({label:open.label||'Diária',pct,done:(open.prog||0)>=open.need,open:'meta',tab:'daily'});
  }
 }
 const co=c.contracts;
 if(co?.quests&&!co.claimed&&goals.length<2){
  const open=co.quests.find(q=>(q.prog||0)<q.need)||co.quests.find(q=>(q.prog||0)>=q.need);
  if(open){
   const pct=Math.min(100,Math.floor((open.prog||0)*100/Math.max(1,open.need)));
   goals.push({label:open.label||'Contrato',pct,done:(open.prog||0)>=open.need,open:'meta',tab:'contracts'});
  }
 }
 const nxt=c.season?.next;
 if(nxt&&!nxt.claimed){
  const pct=Math.min(100,Math.floor((c.season.xp||0)*100/Math.max(1,nxt.need)));
  goals.push({label:nxt.ready?'Resgatar · '+nxt.label:('Temporada · '+nxt.label),pct,done:!!nxt.ready,open:'meta',tab:'season'});
 }
 const a=c.activity;
 if(a?.mode==='dungeon')goals.push({label:'Expedição',pct:null,hint:dungeonProgress(a)});
 else if(a?.mode==='gather'){
  const p=c.prof?.[a.prof],need=c.gatherXpNeed?.[a.prof];
  if(p&&need)goals.push({label:prof[a.prof]||'Coleta',pct:Math.min(100,Math.floor((p.xp||0)*100/Math.max(1,need))),hint:'Nv. '+p.level});
 }
 else if(a?.mode==='hunt')goals.push({label:'Caçada · '+regions[a.z],pct:null,hint:'Continue'});
 else if(!a){
  const unlock=nextLevelUnlocks(c)[0];
  if(unlock)goals.push({label:'Nv. '+(c.level+1),pct:Math.min(100,Math.floor((c.xp||0)*100/Math.max(1,c.xpNeed||1))),hint:unlock});
  const forgeGoal=forgeNextGoal(c);
  if(forgeGoal)goals.push(forgeGoal);
 }
 return goals.slice(0,2);
}
function placeSessionGoals(){
 const el=$('sessionGoals93'),hero=$('hero'),stack=$('heroStack93');
 if(!el||!hero)return;
 if(stack&&el.parentElement!==stack)stack.appendChild(el);
 el.style.position=el.style.zIndex=el.style.top=el.style.left=el.style.width=el.style.maxWidth='';
}
function renderSessionGoals(c){
 const el=$('sessionGoals93');
 if(!el)return;
 const inFight=!!c?.activity?.enemy;
 document.body.classList.toggle('hud-fight93',inFight);
 const goals=sessionGoals(c);
 if(!goals.length||inFight){el.hidden=true;el.innerHTML='';placeSessionGoals();return;}
 el.hidden=false;
 el.innerHTML='<header><b>Metas da sessão</b></header>'+goals.map(g=>{
  const bar=g.pct==null?'':('<progress max="100" value="'+g.pct+'" aria-label="'+esc(g.label)+'"></progress><em>'+g.pct+'%</em>');
  const btn=g.open?' data-open65="'+g.open+'"'+(g.tab?' data-metatab93="'+g.tab+'"':''):'';
  return '<button type="button" class="session93-goal'+(g.done?' is-ready':'')+'"'+btn+'><span><b>'+esc(g.label)+'</b>'+(g.hint?'<small>'+esc(g.hint)+'</small>':'')+'</span>'+bar+'</button>';
 }).join('');
 placeSessionGoals();
}
const regionHunt66=[
 {why:'Lasca e XP rápidos para a primeira forja.',sig:'Lasca da Clareira',event:'Mercador errante'},
 {why:'Ossadas e peças de Valdren para conjuntos iniciais.',sig:'Ossada de Valdren',event:'Baú maldito'},
 {why:'Escória quente e XP médio com risco de queimadura.',sig:'Escória de Cinza',event:'Arauto errante'},
 {why:'Lodo e veneno · materiais de alquimia do brejo.',sig:'Lodo do Brejo',event:'Fenda secreta'},
 {why:'Estilhaços glaciais e loot frio de alta raridade.',sig:'Estilhaço glacial',event:'Altar esquecido'},
 {why:'Osso de marfim e domínio do bestiário ósseo.',sig:'Osso de marfim',event:'Criatura rara'},
 {why:'Placas de armadura e defesa de conjunto.',sig:'Placa de armadura rota',event:'Mercador errante'},
 {why:'Escória rubra para forja avançada e runas.',sig:'Escória rubra',event:'Baú maldito'},
 {why:'Pó do eclipse · materiais raros de elite.',sig:'Pó do eclipse',event:'Arauto errante'},
 {why:'Fragmentos do Abismo · fim da escada de caça.',sig:'Fragmento do Abismo',event:'Fenda secreta'}
];
function regionBrief(c,mode,z,level,needs,active=false){
 const hunt=1+10*z,dung=1+10*z+4,boss=1+10*z+7;
 const g=c.gatherGates?.[z]??[1,8,18,28,38,48,58,68,78,88][z];
 const open=level>=needs;
 const nextMode=[['Caçada',hunt],['Dungeon',dung],['Boss',boss]].find(([,n])=>c.level<n);
 const chips=[
  '<span class="px-chip">'+(open?'Disponível':'Bloqueado · Nv. '+needs)+'</span>',
  '<span class="px-chip">Caça Nv. '+hunt+'</span>',
  '<span class="px-chip">DG Nv. '+dung+'</span>',
  '<span class="px-chip">Boss Nv. '+boss+'</span>'
 ];
 if(mode==='gather')chips.push('<span class="px-chip">Ofício Nv. '+g+'</span>');
 const tip=nextMode?'Próximo desbloqueio de combate: '+nextMode[0]+' em Nv. '+nextMode[1]+'.'
  :(open?'Região liberada para este modo.':'Suba até Nv. '+needs+' para iniciar.');
 const huntId=regionHunt66[z]||regionHunt66[0];
 const canHunt=mode==='hunt'&&open&&!active&&!c.catchupSeconds;
 const whyBlock=mode==='hunt'||mode==='boss'||mode==='dungeon'
  ?'<aside class="atlas66-why"><b>Por que caçar aqui</b><p>'+esc(huntId.why)+'</p>'+
   '<ul><li><span>Assinatura</span><b>'+esc(huntId.sig)+'</b></li><li><span>Evento raro</span><b>'+esc(huntId.event)+'</b></li></ul>'+
   (mode==='hunt'?'<button type="button" class="primary atlas66-cta" data-start61="1" data-zone61="'+z+'" '+(canHunt?'':'disabled')+'>Caçar · '+esc(huntId.sig)+'</button>':'')+
   '</aside>'
  :'';
 return '<div class="atlas66-brief">'+chips.join('')+'<p class="muted">'+esc(tip)+'</p>'+whyBlock+'</div>';
}
function bagFullToast(msg){
 let el=$('bagFull92');
 if(!el){
  el=document.createElement('aside');
  el.id='bagFull92';
  el.className='bagFull92';
  el.setAttribute('role','status');
  document.body.appendChild(el);
 }
 el.textContent=msg||'Inventário cheio (120). Venda, desmantela ou guarde no depósito.';
 el.hidden=false;
 clearTimeout(bagFullToast._t);
 bagFullToast._t=setTimeout(()=>{el.hidden=true;},5200);
}

function rotationPresetBar(editable){
 const modes=data?.character?.rotationModes||{};
 const kinds=[['hunt','Caça'],['dungeon','Dungeon'],['boss','Boss']];
 return '<div class="qol92-rot-presets" role="group" aria-label="Presets de rotação por modo (servidor)">'+
  '<p class="rot78-hint">Presets no servidor · aplicados ao iniciar caça/DG/boss</p>'+
  kinds.map(([k,n])=>{
   const has=!!modes[k];
   return '<span class="qol92-rot-kind"><b>'+esc(n)+'</b>'+
    '<button type="button" class="secondary" data-rot-preset="save" data-rot-kind="'+k+'" '+(editable?'':'disabled')+'>Salvar</button>'+
    '<button type="button" class="secondary" data-rot-preset="load" data-rot-kind="'+k+'" '+(editable&&has?'':'disabled')+'>Carregar</button></span>';
  }).join('')+'</div>';
}

function rememberLastJourney(mode,zone,prof){
 if(!mode)return;
 writeQolPrefs({lastJourney:{mode,zone:Number(zone)||0,prof:prof||'mining',at:Date.now()}});
}
function lastJourneyPref(){
 const j=readQolPrefs().lastJourney;
 if(!j||typeof j!=='object')return null;
 if(!['hunt','dungeon','boss','gather','train'].includes(j.mode))return null;
 return {mode:j.mode,zone:Math.max(0,Math.min(9,Number(j.zone)||0)),prof:Object.hasOwn(prof,j.prof)?j.prof:'mining'};
}
function applyRoster(list,keepSelection){
 rosterSlots=Array.isArray(list)?list:[];
 if(!keepSelection||!rosterSlots.some(s=>!s.empty&&s.id===selectedCharId))selectedCharId=null;
}
function rosterPortrait(slot){
 if(slot.empty)return '';
 const frames=window.eldoria52Art?.heroFrames?.(slot.cls,slot.gender)||window.eldoria52Art?.hero?.[slot.cls];
 return frames?.[0]||'';}
function renderRoster71(){
 const box=$('roster71-cards');if(!box)return;
 const filled=rosterSlots.filter(s=>!s.empty).length;
 box.innerHTML=Array.from({length:4},(_,i)=>{
  const slot=rosterSlots.find(s=>s.slot===i)||{slot:i,empty:true};
  if(slot.empty){
   return '<button type="button" class="roster71-card roster71-empty" data-slot71="'+i+'" role="listitem" aria-pressed="false"><span class="roster71-plus" aria-hidden="true">+</span><b>Slot '+(i+1)+'</b><small>Vazio</small></button>';
  }
  const on=slot.id===selectedCharId;
  const img=rosterPortrait(slot);
  return '<button type="button" class="roster71-card'+(on?' is-selected':'')+'" data-char71="'+esc(slot.id)+'" data-slot71="'+i+'" role="listitem" aria-pressed="'+on+'">'+(img?'<img src="'+esc(img)+'" alt="">':'')+'<b>'+esc(slot.name)+'</b><small>'+esc(voc[slot.cls]||slot.cls)+' · Nv. '+nf(slot.level)+'</small><span class="roster71-power">Poder '+nf(slot.power)+'</span></button>';
 }).join('');
 const play=$('roster71-play'),del=$('roster71-delete'),create=$('roster71-create');
 if(play)play.disabled=!selectedCharId;
 if(del)del.disabled=!selectedCharId;
 if(create)create.disabled=filled>=4;
}
function readRememberedLogin(){try{const raw=JSON.parse(localStorage.getItem(REMEMBER_KEY)||'null');if(!raw||typeof raw.u!=='string')return null;const u=String(raw.u);if(u.length<3||u.length>24)return null;if(Object.prototype.hasOwnProperty.call(raw,'p'))writeRememberedLogin(u);return {u};}catch{return null;}}
function writeRememberedLogin(username){try{localStorage.setItem(REMEMBER_KEY,JSON.stringify({u:String(username)}));}catch{}}
function clearRememberedLogin(){try{localStorage.removeItem(REMEMBER_KEY);}catch{}}
function applyRememberedLogin(){const form=$('auth');if(!form)return;const saved=readRememberedLogin(),box=form.querySelector('[name=remember]');if(!saved){if(box)box.checked=false;return;}form.username.value=saved.u;form.password.value='';if(box)box.checked=true;}
document.addEventListener('click',e=>{
 const btn=e.target.closest?.('[data-pass-toggle]');if(!btn)return;
 e.preventDefault();
 const wrap=btn.closest('.gate71-pass'),input=wrap?.querySelector('input');if(!input)return;
 const show=input.type==='password';
 input.type=show?'text':'password';
 btn.setAttribute('aria-pressed',show?'true':'false');
 btn.setAttribute('aria-label',show?'Ocultar senha':'Mostrar senha');
 btn.title=show?'Ocultar senha':'Mostrar senha';
});
try{for(const k of Object.keys(localStorage))if(/^eldoria-(idle-v\d+|autosave-v\d+)(?:-.*)?$/.test(k))localStorage.removeItem(k);}catch{}
token=readStoredToken();

// Original 0.45.0 artwork, extracted from the legacy presentation only (no game logic).
const emblems63={"bag":"<path d=\"M8 29V16l7-8h10l7 8v13l-3 2H11Z\" fill=\"#2a211c\"/><path d=\"M9 3h14l-3 6 7 8v9l-3 3H8l-3-3v-9l7-8Z\" fill=\"#514131\"/><path d=\"M11 4h10l-2 5h-6Z\" fill=\"#d4b888\"/><path d=\"M8 15l4-4h8l4 4v10H8Z\" fill=\"#8c6a45\"/><path d=\"M10 16h12v7H10Z\" fill=\"#a88355\"/><path d=\"M7 18h18v3H7Z\" fill=\"#362b28\"/><path d=\"M14 17h4v5h-4Z\" fill=\"#e0c48a\"/><path d=\"M12 6h8\" stroke=\"#f0d9a8\" stroke-width=\"1\" opacity=\".55\"/>","hero":"<path d=\"M6 30l2-10 5-3h6l5 3 2 10Z\" fill=\"#2e3236\"/><path d=\"M5 29l2-10 5-3h8l5 3 2 10Z\" fill=\"#595e63\"/><path d=\"M8 8l5-6h7l5 6-2 11-7 3-7-3Z\" fill=\"#989b97\"/><path d=\"M10 7h12l-1 3H11Z\" fill=\"#c9c6b8\"/><path d=\"M9 10h14v4H9Z\" fill=\"#202127\"/><path d=\"M15 10h2v8h-2Z\" fill=\"#e0d8be\"/><path d=\"M5 22l6-3 2 5-5 5Z\" fill=\"#777c7d\"/><path d=\"M27 22l-6-3-2 5 5 5Z\" fill=\"#777c7d\"/><path d=\"M11 12h10\" stroke=\"#d7b775\" stroke-width=\"1\" opacity=\".45\"/>","equip":"<path d=\"M22 5l7-2-2 8-15 15-6-6Z\" fill=\"#3a3e42\"/><path d=\"M23 3l6-1-1 6-16 16-5-5Z\" fill=\"#9ca4a4\"/><path d=\"M25 5L9 21\" stroke=\"#f0e6d0\" stroke-width=\"1.4\"/><path d=\"M5 16l11 11-3 3L2 19Z\" fill=\"#96774d\"/><path d=\"M7 18l8 8\" stroke=\"#d4b888\" stroke-width=\"1.2\"/><path d=\"M8 24l-5 5 2 2 5-5Z\" fill=\"#604731\"/>","talent":"<path d=\"M16 4l4 7-4 5-4-7Z\" fill=\"#6e5638\"/><path d=\"M16 3l4 8-4 5-4-5Z\" fill=\"#d1b47b\"/><path d=\"M16 5l2 5-2 3-2-5Z\" fill=\"#f0d9a8\"/><path d=\"M16 15v5L6 24m10-4 10 4\" fill=\"none\" stroke=\"#8a7350\" stroke-width=\"2.4\"/><path d=\"M16 15v5L6 24m10-4 10 4\" fill=\"none\" stroke=\"#c4a876\" stroke-width=\"1.2\"/><path d=\"M6 20l5 5-5 5-5-5Zm20 0 5 5-5 5-5-5Zm-10 1 4 5-4 5-4-5Z\" fill=\"#846849\"/><path d=\"M7 22l3 3-3 3-3-3Zm18 0 3 3-3 3-3-3Zm-9 1 2 3-2 3-2-3Z\" fill=\"#d7b775\"/>","zones":"<path d=\"M3 7l9-3 9 4 8-3v22l-8 3-9-4-9 3Z\" fill=\"#4a3c2c\"/><path d=\"M3 6l9-3 9 4 8-3v23l-8 3-9-4-9 3Z\" fill=\"#9a835d\"/><path d=\"M6 9l6-2 9 4 5-2v15l-5 2-9-4-6 2Z\" fill=\"#c6ae80\"/><path d=\"M8 11l5-1 8 3 4-1v11l-4 1-8-3-5 1Z\" fill=\"#dfc99a\"/><path d=\"M12 5v21M21 8v20\" stroke=\"#63513c\"/><path d=\"M8 20l6-7 4 5 5-6\" stroke=\"#3d3428\" fill=\"none\" stroke-dasharray=\"2 2\"/><circle cx=\"14\" cy=\"13\" r=\"1.4\" fill=\"#8a1e26\"/>","dungeon":"<path d=\"M3 30V13L16 2l13 11v17Z\" fill=\"#3a3a40\"/><path d=\"M3 29V13L16 2l13 11v16Z\" fill=\"#5d5d61\"/><path d=\"M8 29V15l8-8 8 8v14Z\" fill=\"#101116\"/><path d=\"M3 14h6m14 0h6M5 20h4m14 0h4M3 26h6m14 0h6M12 5l3 4m5-4-3 4\" stroke=\"#c4baa0\"/><path d=\"M11 29V16l5-5 5 5v13Z\" fill=\"#3a2c20\"/><path d=\"M13 18h6v2h-6Zm0 4h6v2h-6Z\" fill=\"#d7b775\"/><path d=\"M15 8h2v3h-2Z\" fill=\"#e0c48a\" opacity=\".7\"/>","analyzer":"<path d=\"M4 4h24v25H4Z\" fill=\"#2c2218\"/><path d=\"M4 3h24v26H4Z\" fill=\"#4e3c2b\"/><path d=\"M7 6h18v20H7Z\" fill=\"#bdab83\"/><path d=\"M9 8h14v16H9Z\" fill=\"#d4c49a\"/><path d=\"M9 23V12m0 11h14\" stroke=\"#69543d\" fill=\"none\"/><path d=\"M10 21l4-6 4 3 5-8\" stroke=\"#3d4a32\" stroke-width=\"2.4\" fill=\"none\"/><path d=\"M10 21l4-6 4 3 5-8\" stroke=\"#6f8a58\" stroke-width=\"1.3\" fill=\"none\"/><path d=\"M5 5h22M5 27h22\" stroke=\"#e0c48a\"/><circle cx=\"23\" cy=\"10\" r=\"1.5\" fill=\"#8a1e26\"/>","forge":"<path d=\"M3 13h26l-5 5-5 1v5l5 5H8l5-5v-5l-5-2Z\" fill=\"#3a3a40\"/><path d=\"M2 12h28l-6 6-5 1v5l6 5H7l6-5v-5l-6-2Z\" fill=\"#66666a\"/><path d=\"M4 12h24l-4 3H7Z\" fill=\"#c8c8ba\"/><path d=\"M9 5l8-3 3 5-8 4Z\" fill=\"#b6b3a5\"/><path d=\"M11 6l5-2 1 3-5 2Z\" fill=\"#e8e4d4\"/><path d=\"M16 9l5 9\" stroke=\"#5a4028\" stroke-width=\"3.4\"/><path d=\"M16 9l5 9\" stroke=\"#b07a45\" stroke-width=\"1.8\"/><path d=\"M20 20l3 2\" stroke=\"#e0a060\" stroke-width=\"1.2\"/>","settings":"<path d=\"M13 2h6l1 5 4 2 4-2 3 5-4 4v3l3 4-3 5-5-2-3 2-1 3h-6l-1-4-4-2-4 2-3-5 4-4v-3L1 11l3-5 5 2 3-2Z\" fill=\"#6e5938\"/><path d=\"M14 3h4l1 4 3 2 3-2 2 4-3 3v2l2 3-2 4-4-2-2 2-1 3h-4l-1-3-3-2-3 2-2-4 3-3v-2L5 11l2-4 4 2 2-2Z\" fill=\"#a88858\"/><circle cx=\"16\" cy=\"16\" r=\"8\" fill=\"#1c181c\"/><circle cx=\"16\" cy=\"16\" r=\"5\" fill=\"#3a3228\"/><circle cx=\"16\" cy=\"16\" r=\"3.2\" fill=\"#d7b775\"/>","sub":"<path d=\"M3 9l7 5 6-11 6 11 7-5-4 16H7Z\" fill=\"#5a4326\"/><path d=\"M3 8l7 5 6-11 6 11 7-5-4 17H7Z\" fill=\"#95713e\"/><path d=\"M7 24h18v5H7Z\" fill=\"#c6a66c\"/><path d=\"M9 25h14v2H9Z\" fill=\"#e0c48a\"/><path d=\"M16 8l4 8-4 5-4-5Z\" fill=\"#6e3032\"/><path d=\"M16 9l3 6-3 4-3-6Z\" fill=\"#c45a5c\"/>","vault":"<path d=\"M3 13l5-7h16l5 7v16H3Z\" fill=\"#3a2e22\"/><path d=\"M3 12l5-7h16l5 7v17H3Z\" fill=\"#695339\"/><path d=\"M3 13h26v4H3Z\" fill=\"#c4a874\"/><path d=\"M5 25h22v4H5Z\" fill=\"#4e4032\"/><path d=\"M13 14h6v9h-6Z\" fill=\"#d4bc88\"/><circle cx=\"16\" cy=\"18\" r=\"1.6\" fill=\"#242125\"/><path d=\"M16 19v3\" stroke=\"#242125\" stroke-width=\"1.4\"/><path d=\"M8 8h16\" stroke=\"#e0c48a\" stroke-width=\"1\" opacity=\".4\"/>","bestiary":"<path d=\"M3 5h11l2 2 2-2h11v21H18l-2 2-2-2H3Z\" fill=\"#2a221c\"/><path d=\"M4 4h10l2 2 2-2h10v21H18l-2 2-2-2H4Z\" fill=\"#6e5638\"/><path d=\"M5 6h8v17H5Z\" fill=\"#c6ae80\"/><path d=\"M19 6h8v17h-8Z\" fill=\"#b89a68\"/><path d=\"M16 6v19\" stroke=\"#3a2e22\" stroke-width=\"1.5\"/><path d=\"M7 9h4M7 13h4M7 17h3M21 9h4M21 13h4\" stroke=\"#4a3c2c\" stroke-width=\"1.2\"/><path d=\"M22 18l2 3-3 1-2-2Z\" fill=\"#8a1e26\"/><circle cx=\"23\" cy=\"19\" r=\"1\" fill=\"#e0a060\"/>","achieve":"<path d=\"M10 4h12v3l-2 2v4l4 3v3H8v-3l4-3V9L10 7Z\" fill=\"#6e5638\"/><path d=\"M11 5h10v2l-2 2v3l3 2v2H10v-2l3-2V9l-2-2Z\" fill=\"#d7b775\"/><path d=\"M13 6h6v1l-1 1h-4L13 7Z\" fill=\"#f0d9a8\"/><path d=\"M8 5h3v6H6Z\" fill=\"#8a6a40\"/><path d=\"M21 5h3v6h-5Z\" fill=\"#8a6a40\"/><path d=\"M12 22h8v3l-4 3-4-3Z\" fill=\"#5a4326\"/><path d=\"M13 23h6v1l-3 2-3-2Z\" fill=\"#c4a874\"/><circle cx=\"16\" cy=\"12\" r=\"2\" fill=\"#8a1e26\"/>","hunt":"<path d=\"M5 27L24 6l3-1-1 4L10 28Z\" fill=\"#4a4038\"/><path d=\"M6 26L23 7l2-1v3L9 27Z\" fill=\"#9ca4a4\"/><path d=\"M4 18l10 10-2 2L2 20Z\" fill=\"#6e5638\"/><path d=\"M5 19l8 8\" stroke=\"#d7b775\" stroke-width=\"1.2\"/><path d=\"M22 4l6 2-4 5-5-1Z\" fill=\"#8c6a45\"/><path d=\"M8 8l4-4 3 3-4 4Z\" fill=\"#c45a5c\"/>","boss":"<path d=\"M6 8l4-5h12l4 5v6l-4 8v6H10v-6L6 14Z\" fill=\"#2a1c1c\"/><path d=\"M7 8l3-4h12l3 4v5l-3 7v6H10v-6L7 13Z\" fill=\"#5a4040\"/><path d=\"M10 9h12v3H10Z\" fill=\"#1a1214\"/><path d=\"M11 14h3v2h-3Zm7 0h3v2h-3Z\" fill=\"#d7b775\"/><path d=\"M13 20h6v2h-6Z\" fill=\"#8a1e26\"/><path d=\"M14 3l2 3 2-3\" fill=\"#d7b775\"/><path d=\"M8 6h3M21 6h3\" stroke=\"#c4a874\" stroke-width=\"1.5\"/>","city":"<path d=\"M4 28V14l5-4h4v-4l5-4 5 4v4h5l4 4v14Z\" fill=\"#2e2a28\"/><path d=\"M5 27V15l4-3h4v-4l4-3 4 3v4h4l4 3v12Z\" fill=\"#6a6258\"/><path d=\"M14 6h4v4h-4Z\" fill=\"#989b97\"/><path d=\"M8 18h3v3H8Zm13 0h3v3h-3Zm-7 0h4v9h-4Z\" fill=\"#1c1814\"/><path d=\"M9 19h1v1H9Zm13 0h1v1h-1Z\" fill=\"#d7b775\"/><path d=\"M15 8h2v2h-2Z\" fill=\"#e0c48a\"/><path d=\"M4 27h24v2H4Z\" fill=\"#3a3228\"/>","train":"<path d=\"M6 10h20v4H6Z\" fill=\"#4a4038\"/><path d=\"M7 8h18v3H7Z\" fill=\"#8c6a45\"/><path d=\"M10 11v12M22 11v12\" stroke=\"#5a4a38\" stroke-width=\"2.5\"/><path d=\"M8 22h16v5H8Z\" fill=\"#6e5638\"/><path d=\"M9 23h14v2H9Z\" fill=\"#c4a874\"/><path d=\"M4 12h4v8H4Zm20 0h4v8h-4Z\" fill=\"#989b97\"/><path d=\"M5 14h2v4H5Zm20 0h2v4h-2Z\" fill=\"#c9c6b8\"/>","prof":"<path d=\"M8 28l2-10 4-3 4 8 6-14 3 2-5 18Z\" fill=\"#3a3228\"/><path d=\"M9 26l2-9 3-2 3 7 5-12 2 1-4 16Z\" fill=\"#8c6a45\"/><path d=\"M18 4l8 3-3 7-7-2Z\" fill=\"#989b97\"/><path d=\"M20 6l5 2-1 3-4-1Z\" fill=\"#d4d0c4\"/><path d=\"M6 8c4-6 10-4 11 2-5 1-9 4-11-2Z\" fill=\"#4a6a40\"/><path d=\"M8 8c3-3 6-2 7 1-3 0-5 2-7-1Z\" fill=\"#7a9a58\"/><path d=\"M12 18v8\" stroke=\"#5a4028\" stroke-width=\"2\"/>","merchant":"<path d=\"M8 8h16l4 6v14H4V14Z\" fill=\"#3a2e22\"/><path d=\"M9 9h14l3 5v13H6V14Z\" fill=\"#8c6a45\"/><path d=\"M6 14h20v3H6Z\" fill=\"#c4a874\"/><path d=\"M12 18h8v10h-8Z\" fill=\"#5a4326\"/><path d=\"M14 20h4v6h-4Z\" fill=\"#d7b775\"/><circle cx=\"16\" cy=\"23\" r=\"1.4\" fill=\"#8a1e26\"/><path d=\"M10 6l6-3 6 3\" fill=\"none\" stroke=\"#e0c48a\" stroke-width=\"1.5\"/><path d=\"M11 11h10\" stroke=\"#f0d9a8\" stroke-width=\"1\" opacity=\".5\"/>","market":"<path d=\"M4 12l4-7h16l4 7v16H4Z\" fill=\"#2a221c\"/><path d=\"M5 12l3-6h16l3 6v15H5Z\" fill=\"#6e5638\"/><path d=\"M4 12h24v4H4Z\" fill=\"#8a1e26\"/><path d=\"M5 13h22v2H5Z\" fill=\"#c45a5c\"/><path d=\"M8 18h6v9H8Zm10 0h6v9h-6Z\" fill=\"#c4a874\"/><path d=\"M9 19h4v2H9Zm10 0h4v2h-4Z\" fill=\"#3a2e22\"/><path d=\"M12 5h8v3h-8Z\" fill=\"#d7b775\"/><path d=\"M14 6h4\" stroke=\"#f0d9a8\" stroke-width=\"1\"/>","cons":"<path d=\"M11 4h10v5l5 6v9l-4 4H10l-4-4v-9l5-6Z\" fill=\"#2a221c\"/><path d=\"M12 5h8v4l4 5v8l-3 3H11l-3-3v-8l4-5Z\" fill=\"#5a6a88\"/><path d=\"M12 14h8v10h-8Z\" fill=\"#6a9acc\"/><path d=\"M13 16h6v4h-6Z\" fill=\"#9ec4ef\" opacity=\".7\"/><path d=\"M11 3h10v3H11Z\" fill=\"#c4a874\"/><path d=\"M12 4h8v1H12Z\" fill=\"#e0c48a\"/><path d=\"M14 18v4\" stroke=\"#f0f6ff\" stroke-width=\"1.2\" opacity=\".55\"/>","rotation":"<circle cx=\"16\" cy=\"16\" r=\"12\" fill=\"#2a221c\"/><circle cx=\"16\" cy=\"16\" r=\"11\" fill=\"#4a3c2c\"/><path d=\"M16 6a10 10 0 0 1 9 6l-3 1a7 7 0 0 0-6-4V6Z\" fill=\"#d7b775\"/><path d=\"M26 16a10 10 0 0 1-6 9l-1-3a7 7 0 0 0 4-6h3Z\" fill=\"#c4a874\"/><path d=\"M16 26a10 10 0 0 1-9-6l3-1a7 7 0 0 0 6 4v3Z\" fill=\"#a88858\"/><path d=\"M6 16a10 10 0 0 1 6-9l1 3a7 7 0 0 0-4 6H6Z\" fill=\"#8c6a45\"/><circle cx=\"16\" cy=\"16\" r=\"3.5\" fill=\"#1c1814\"/><circle cx=\"16\" cy=\"16\" r=\"2\" fill=\"#e0c48a\"/><path d=\"M23 9l3 1-1 3\" fill=\"none\" stroke=\"#f0d9a8\" stroke-width=\"1.3\"/>","log":"<path d=\"M6 3h18v26H6Z\" fill=\"#2a221c\"/><path d=\"M7 4h16v24H7Z\" fill=\"#6e5638\"/><path d=\"M9 6h12v20H9Z\" fill=\"#c6ae80\"/><path d=\"M11 9h8M11 13h8M11 17h6M11 21h7\" stroke=\"#4a3c2c\" stroke-width=\"1.3\"/><path d=\"M8 4h14\" stroke=\"#e0c48a\" stroke-width=\"1\" opacity=\".45\"/><path d=\"M20 20l2 3-3 1Z\" fill=\"#8a1e26\"/>","chronicles":"<path d=\"M10 28V10l6-7 6 7v18Z\" fill=\"#2e2a28\"/><path d=\"M11 27V11l5-6 5 6v16Z\" fill=\"#5a5248\"/><path d=\"M14 14h4v13h-4Z\" fill=\"#1c1814\"/><path d=\"M15 8h2v3h-2Z\" fill=\"#d7b775\"/><path d=\"M8 18h3v2H8Zm13 0h3v2h-3Z\" fill=\"#8c6a45\"/><path d=\"M7 22h5l1 6H6Zm13 0h5l1 6h-6Z\" fill=\"#6e5638\"/><path d=\"M9 23h3M20 23h3\" stroke=\"#e0c48a\" stroke-width=\"1\"/><path d=\"M4 28h24v2H4Z\" fill=\"#3a3228\"/>","ranking":"<path d=\"M6 28V16h6v12Zm7 0V8h6v20Zm7 0V18h6v10Z\" fill=\"#2a221c\"/><path d=\"M7 27V17h4v10Zm7 0V9h4v18Zm7 0V19h4v8Z\" fill=\"#6e5638\"/><path d=\"M7 17h4v2H7Zm7-8h4v2h-4Zm7 10h4v2h-4Z\" fill=\"#d7b775\"/><path d=\"M14 4l2 3 2-3-1 4h-2Z\" fill=\"#e0c48a\"/><circle cx=\"16\" cy=\"12\" r=\"1.5\" fill=\"#8a1e26\"/><path d=\"M4 28h24v2H4Z\" fill=\"#3a3228\"/>","progress":"<path d=\"M16 4c6 4 10 8 10 14 0 4-4 8-10 10C10 26 6 22 6 18 6 12 10 8 16 4Z\" fill=\"#2a221c\"/><path d=\"M16 5c5 4 9 7 9 13 0 3-3 7-9 9-6-2-9-6-9-9 0-6 4-9 9-13Z\" fill=\"#5a4326\"/><path d=\"M16 8c3 3 6 5 6 10 0 2-2 5-6 6-4-1-6-4-6-6 0-5 3-7 6-10Z\" fill=\"#8c6a45\"/><path d=\"M16 11l2 4 4 1-4 1-2 4-2-4-4-1 4-1Z\" fill=\"#d7b775\"/><path d=\"M16 13l1 2 2 .5-2 .5-1 2-1-2-2-.5 2-.5Z\" fill=\"#f0d9a8\"/><path d=\"M10 22l6 5 6-5\" fill=\"none\" stroke=\"#c4a874\" stroke-width=\"1.4\"/>","manage":"<path d=\"M6 4h16l4 4v20H6Z\" fill=\"#2a221c\"/><path d=\"M7 5h14l3 3v18H7Z\" fill=\"#6e5638\"/><path d=\"M9 8h12v16H9Z\" fill=\"#c6ae80\"/><path d=\"M11 11h8M11 15h8M11 19h5\" stroke=\"#4a3c2c\" stroke-width=\"1.3\"/><path d=\"M20 4v5h5\" fill=\"none\" stroke=\"#e0c48a\" stroke-width=\"1.3\"/><circle cx=\"20\" cy=\"19\" r=\"2.2\" fill=\"#8a1e26\"/><path d=\"M20 17.5v3M18.5 19h3\" stroke=\"#e0c48a\" stroke-width=\"1\"/>","lock":"<path d=\"M10 14h12v14H10Z\" fill=\"#2a221c\"/><path d=\"M11 15h10v12H11Z\" fill=\"#6e5638\"/><path d=\"M12 8h8v8h-2V10h-4v6h-2Z\" fill=\"#989b97\"/><path d=\"M13 9h6v2h-6Z\" fill=\"#c9c6b8\"/><path d=\"M14 20h4v5h-4Z\" fill=\"#d7b775\"/><circle cx=\"16\" cy=\"19\" r=\"2\" fill=\"#1c1814\"/><path d=\"M16 20v3\" stroke=\"#1c1814\" stroke-width=\"1.5\"/>","logout":"<path d=\"M6 5h12v22H6Z\" fill=\"#2a221c\"/><path d=\"M7 6h10v20H7Z\" fill=\"#5a5248\"/><path d=\"M9 8h6v16H9Z\" fill=\"#1c1814\"/><path d=\"M14 15h2v3h-2Z\" fill=\"#d7b775\"/><path d=\"M18 16h8l-3-3m3 3-3 3\" fill=\"none\" stroke=\"#c45a5c\" stroke-width=\"2\" stroke-linejoin=\"miter\"/><path d=\"M20 16h5\" stroke=\"#e0a060\" stroke-width=\"1.2\"/>","workshop":"<path d=\"M4 22h24v6H4Z\" fill=\"#2a221c\"/><path d=\"M5 23h22v4H5Z\" fill=\"#6e5638\"/><path d=\"M6 24h20v1H6Z\" fill=\"#c4a874\"/><path d=\"M8 10h6v12H8Z\" fill=\"#5a5248\"/><path d=\"M9 8h4v3H9Z\" fill=\"#989b97\"/><path d=\"M18 6l6 2-2 8-6-1Z\" fill=\"#8c6a45\"/><path d=\"M20 8l3 1-1 4-3-1Z\" fill=\"#d7b775\"/><path d=\"M16 14l8 3\" stroke=\"#b07a45\" stroke-width=\"2\"/><circle cx=\"11\" cy=\"16\" r=\"1.5\" fill=\"#d7b775\"/>"},navPaths63={"bestiary":"M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3Z M12 6v15 M5 8h4 M5 11h4 M15 8h4 M15 11h4","hero":"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-3q0-5 8-5t8 5v3Z","bag":"M7 3h10l-2 5 5 6v7H4v-7l5-6Z M8 9h8","equip":"M4 20L19 5l1-3-3 1L5 15 M3 13l8 8 M3 21l4-4","attr":"M4 20V12h4v8 M10 20V8h4v12 M16 20V3h4v17","talent":"M12 2v6 M12 16v6 M2 12h6 M16 12h6 M12 8l4 4-4 4-4-4Z","sub":"M3 5l5 5 4-7 4 7 5-5-3 13H6Z M6 21h12","zones":"M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3Z M9 2v17 M15 5v17","hunt":"M3 3l17 17 M21 3L4 20 M3 17l4 4 M17 17l4 4","train":"M3 9h18 M5 5v14 M19 5v14 M2 8v8 M22 8v8","dungeon":"M4 22V9a8 8 0 0 1 16 0v13 M8 22V10a4 4 0 0 1 8 0v12 M2 22h20","boss":"M4 3l3 5h10l3-5v8l-3 5v4H7v-4l-3-5Z M8 12h2 M14 12h2 M10 17h4","analyzer":"M3 3v18h18 M6 16l5-6 4 3 6-8","log":"M5 3h14v18H5Z M8 7h8 M8 11h8 M8 15h8","records":"M7 3h10v7q0 5-5 5t-5-5Z M7 5H3v3q0 4 5 4 M17 5h4v3q0 4-5 4 M12 15v5 M7 21h10","settings":"M12 3v3 M12 18v3 M3 12h3 M18 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z"},skillPaths63={"hp":"M9 3h6v6l5 7v5H4v-5l5-7Z M8 16h8","mp":"M9 3h6v6l5 7v5H4v-5l5-7Z M12 12l3 4-3 3-3-3Z","attr":"M12 2l8 9-8 11-8-11Z M12 6v12","loot":"M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z","blade":"M5 21l14-17 2-1-1 6L8 19 M4 15l7 6","bow":"M4 3q22 9 0 18V3 M4 12h17 M17 8l4 4-4 4","fire":"M12 2q11 10 5 17-6 6-12-1-4-5 2-11 0 6 4 4Z","ice":"M12 2v20 M3 7l18 10 M3 17L21 7 M8 4l4 4 4-4","arcane":"M12 2l3 8 7 2-7 3-3 7-3-7-7-3 7-2Z","holy":"M10 2h4v8h8v4h-8v8h-4v-8H2v-4h8Z","guard":"M4 4l8-2 8 2v9q0 5-8 9-8-4-8-9Z M12 6v12","dark":"M12 2a10 10 0 1 0 10 10A7 7 0 0 1 12 2Z M16 5l2 2-2 2-2-2Z","poison":"M12 3q8 9 8 13a8 6 0 0 1-16 0q0-4 8-13Z M9 16h1 M14 16h1","shock":"M14 2L4 14h7l-1 8L21 9h-8Z","bleed":"M12 2q8 9 8 13a8 7 0 0 1-16 0q0-4 8-13Z","slow":"M6 3h12M6 21h12M7 3v5l10 8v5M17 3v5L7 16v5","expose":"M4 4l8-2 8 2v9l-8 9-8-9Z M14 5l-5 7 6 2-4 6","stun":"M12 2l2 7 7-3-3 7 4 4-8-1-2 6-3-6-7 1 4-5-3-6 7 3Z"};
function emblem63(k){return emblems63[k]?'<svg class="px-icon" viewBox="0 0 32 32" aria-hidden="true" shape-rendering="crispEdges" stroke="#201b1d" stroke-width="1" stroke-linejoin="miter">'+emblems63[k]+'</svg>':'<svg class="px-icon" viewBox="0 0 24 24" aria-hidden="true" shape-rendering="crispEdges" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><path d="'+(navPaths63[k]||navPaths63.settings)+'"/></svg>';}
function skillIcon63(k,color='#d7b775'){const key=({physical:'blade',burn:'fire',freeze:'ice',holy:'holy',dark:'dark'})[k]||k;return '<svg class="px-icon" viewBox="0 0 24 24" aria-hidden="true" shape-rendering="crispEdges"><path d="'+(skillPaths63[key]||skillPaths63.arcane||skillPaths63.attr)+'" fill="'+color+'33" stroke="'+color+'" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"/></svg>';}

const flaskShapes=[
 'M9 6h6v5l4 4v4l-3 2H8l-3-2v-4l4-4Z',
 'M9 6h6v4l5 5v5l-3 2H7l-3-2v-5l5-5Z',
 'M9 6h6v4l6 5-2 5-4 2H9l-4-2-2-5 6-5Z'
];
const elixirMarks={
 might:['#dc8a7a','M9 18l6-6m-6 3 3 3'],
 focus:['#acd88c','M8 15h8m-4-3v6'],
 mind:['#b5a0e0','M12 12l3 3-3 3-3-3Z'],
 faith:['#efd994','M12 12v6m-3-3h6'],
 guard:['#83bdd7','M8 12h8v3l-4 4-4-4Z'],
 fortune:['#edbf70','M12 11l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z']
};
function potionIcon(id,p){
 const instant=p.kind==='hp'||p.kind==='mp',tier=instant?Number(id.at(-1))-1:1;
 const [color,mark]=instant?(p.kind==='hp'?['#f47d91','M9 15h6m-3-3v6']:['#79bbff','M12 12l3 3-3 3-3-3Z']):(elixirMarks[id]||elixirMarks.fortune);
 return '<svg class="flask-icon" viewBox="0 0 24 24" aria-hidden="true" stroke-linejoin="round">'+
  '<path d="'+flaskShapes[tier]+'" fill="'+color+'36" stroke="'+color+'" stroke-width="1.25"/>'+
  '<path d="M8 3h8v4H8Z" fill="#c5a277" stroke="#5f483d"/>'+
  '<path d="'+mark+'" fill="none" stroke="'+color+'" stroke-width="1.45" stroke-linecap="round"/>'+
  '<path d="M7 16v2" stroke="#fff" stroke-opacity=".57" stroke-linecap="round"/></svg>';
}
function abilityIcon(n,color='#d7b775'){
 const element=n.skill?.element;
 const key=({physical:'blade',heal:'holy',dark:'expose',burn:'fire',freeze:'ice'})[element]||element;
 const glyph=skillPaths63[key]||skillPaths63.arcane;
 // A fixed emblem follows the ability across the talent tree, rotation and HUD.
 let signature=2166136261;
 for(const char of n.id)signature=Math.imul(signature^char.charCodeAt(0),16777619);
 const ring=Array.from({length:12},(_,index)=>{
  const angle=index*Math.PI/6-Math.PI/2;
  const x=(12+Math.cos(angle)*10).toFixed(2),y=(12+Math.sin(angle)*10).toFixed(2);
  return '<circle cx="'+x+'" cy="'+y+'" r="'+((signature>>>index&1)?1.05:.36)+'" fill="'+color+'"/>';
 }).join('');
 return '<svg class="ability-icon" viewBox="0 0 24 24" aria-hidden="true">'+
  '<circle cx="12" cy="12" r="9" fill="'+color+'20" stroke="'+color+'" stroke-opacity=".36"/>'+ring+
  '<path transform="translate(4.8 4.8) scale(.6)" d="'+glyph+'" fill="'+color+'29" stroke="'+color+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

/* Janelas fixas · ref 1920×1080: S 480×420 · M 660×560 · L 740×620 · XL 800×680 (folga p/ HUD) */
const defs65={
 character:['hero','Personagem',740,620],
 bag:['bag','Inventário',660,560],
 talent:['talent','Talentos',800,680],
 sub:['sub','Subclasses',740,620],
 achieve:['achieve','Conquistas',660,560],
 meta:['chronicles','Diárias',660,560],
 pets:['bestiary','Companheiros',740,620],
 play:['zones','Regiões',740,620],
 bestiary:['bestiary','Bestiário',660,560],
 hunt:['hunt','Caçadas',480,420],
 dungeon:['dungeon','Dungeons',740,620],
 boss:['boss','Bosses',480,420],
 city:['city','Cidade',480,420],
 train:['train','Treinamento',480,420],
 prof:['prof','Profissões',740,620],
 craft:['forge','Forja',800,680],
 merchant:['merchant','Mercador',660,560],
 vault:['vault','Depósito',660,560],
 market:['market','Mercado',740,620],
 cons:['cons','Consumíveis',660,560],
 rotation:['rotation','Rotação',660,560],
 analyzer:['analyzer','Analisador',660,560],
 log:['log','Registro',480,420],
 chronicles:['chronicles','Crônicas',660,560],
 ranking:['ranking','Ranking',660,560],
 guild:['ranking','Guilda',740,620],
 party:['sub','Party',660,560],
 settings:['settings','Configurações',660,560]
};
const windows65=new Map(),prefs65=new Map();let z65=20;
/* Atalhos sem WASD/E/P (cidade + pausa). */
const keys65={
 bag:'i',character:'c',talent:'t',play:'r',bestiary:'b',dungeon:'g',analyzer:'y',
 sub:'h',achieve:'k',meta:'j',pets:'0',rotation:'x',cons:'q',
 prof:'o',craft:'f',merchant:'n',vault:'u',market:'m',
 log:'l',chronicles:'z',ranking:'v',guild:'8',party:'9',settings:',',
 hunt:'1',boss:'2',train:'3',city:'4'
};
const keyLabel65=k=>String(k).length===1?String(k).toUpperCase():String(k);
const keyByCode65=Object.fromEntries(Object.entries(keys65).map(([id,k])=>[k,id]));
function compactSize65(def){return {w:def[2],h:def[3]};}
try{
 const saved=JSON.parse(localStorage.getItem('eldoria-online-layout-65')||'{}');
 for(const [id,def] of Object.entries(defs65)){
  const pref=saved[id];
  if(!pref||!Number.isFinite(pref.x)||!Number.isFinite(pref.y))continue;
  prefs65.set(id,{x:pref.x,y:pref.y});
 }
}catch{}
const groups65=[['Progresso','progress',['sub','achieve','meta','pets','rotation','cons']],['Oficina','workshop',['prof','craft','merchant','vault','market']],['Conta','manage',['guild','party','log','chronicles','ranking','settings','security','logout']]];
function nav65(id,direct=false){
 const d=defs65[id]||({security:['lock','Segurança'],logout:['logout','Sair']})[id];
 const key=keys65[id],label=key?keyLabel65(key):'';
 const tip=d[1]+(label?' · '+label:'');
 return '<button type="button" '+(direct?'class="direct14" ':'')+'data-tab="'+id+'" title="'+esc(tip)+'" aria-label="'+esc(tip)+'"'+(label?' aria-keyshortcuts="'+esc(label)+'"':'')+' aria-pressed="false">'+
  '<span class="navicon">'+emblem63(d[0])+'</span><span class="navtext">'+esc(d[1])+'</span>'+
  (label?'<kbd class="navkey65" aria-hidden="true">'+esc(label)+'</kbd>':'')+
  '</button>';
}
$('tabs').innerHTML=['bag','character','talent','play','bestiary','dungeon','analyzer'].map(id=>nav65(id,true)).join('')+groups65.map(([name,ico,ids],i)=>'<div class="navgroup12"><button type="button" class="navToggle13" data-group65="'+i+'" aria-label="'+name+'" aria-expanded="false"><span class="navicon">'+emblem63(ico)+'</span><span class="nav14-label">'+name+'</span><span class="nav14-caret" aria-hidden="true"></span></button><div class="navDrawer13" hidden><header class="navDrawer13-head">'+name+'</header>'+ids.map(id=>nav65(id)).join('')+'</div></div>').join('')+'<button type="button" class="direct14 navHide14" id="fold65" title="Recolher menu" aria-label="Recolher menu">‹</button>';
function menus65(){for(const g of $('tabs').querySelectorAll('.navgroup12')){g.querySelector('.navDrawer13').hidden=true;g.querySelector('.navToggle13').setAttribute('aria-expanded','false');}}
function pressed65(){for(const b of $('tabs').querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(windows65.has(b.dataset.tab)&&!windows65.get(b.dataset.tab).hidden));}
function focus65(id){const w=windows65.get(id);if(w&&!w.hidden){page=id;w.style.zIndex=String(++z65);}}
function isStage65(id){return id!=='analyzer';}
function anyStageOpen65(){for(const w of windows65.values())if(!w.hidden&&w.classList.contains('floating65-stage'))return true;return false;}
function syncStageBody65(){
 const open=anyStageOpen65();
 document.body.classList.toggle('ui-stage-open',open);
 document.body.classList.toggle('forge-stage-open',open);
}
function closeOtherStages65(except){
 for(const [id,w] of windows65)if(id!==except&&!w.hidden&&w.classList.contains('floating65-stage'))close65(id);
}
function remember65(id){const w=windows65.get(id);if(!w||w.hidden||innerWidth<=620||w.classList.contains('floating65-stage'))return;const r=w.getBoundingClientRect();prefs65.set(id,{x:r.left,y:r.top});try{localStorage.setItem('eldoria-online-layout-65',JSON.stringify(Object.fromEntries(prefs65)));}catch{}}
function fit65(id){
 const w=windows65.get(id);
 if(!w)return;
 if(!isStage65(id)){
  closeOtherStages65();
  w.classList.remove('floating65-stage');
  w.setAttribute('aria-modal','false');
  syncStageBody65();
  const defaults=compactSize65(defs65[id]),saved=prefs65.get(id),mobile=innerWidth<=620;
  const topPad=mobile?104:56,botPad=mobile?16:130;
  const width=Math.min(mobile?innerWidth-12:defaults.w,innerWidth-12);
  const height=Math.min(defaults.h,Math.max(240,innerHeight-topPad-botPad));
  const maxX=Math.max(0,innerWidth-width),maxY=Math.max(topPad,innerHeight-height-botPad);
  const x=mobile?6:Math.max(0,Math.min(saved?.x??innerWidth-width-18,maxX));
  const y=mobile?topPad:Math.max(topPad,Math.min(saved?.y??topPad,maxY));
  Object.assign(w.style,{width:width+'px',height:height+'px',left:x+'px',top:y+'px'});
  return;
 }
 closeOtherStages65(id);
 w.classList.add('floating65-stage');
 w.setAttribute('aria-modal','true');
 syncStageBody65();
 Object.assign(w.style,{width:innerWidth+'px',height:innerHeight+'px',left:'0px',top:'0px'});
}
function close65(id){const w=windows65.get(id);if(!w||w.hidden)return;hide64();remember65(id);w.hidden=true;w.classList.remove('floating65-stage');w.setAttribute('aria-modal','false');syncStageBody65();pressed65();if(id==='merchant'&&merchantId){const mid=merchantId;merchantId=null;merchantTab='sell';merchantSearch='';request('/action','POST',{action:'closeMerchant',merchantId:mid}).catch(e=>status(e.message));}if(id==='play')$('journey61').hidden=true;if(page===id)page=[...windows65.entries()].filter(([,v])=>!v.hidden).sort((a,b)=>Number(b[1].style.zIndex)-Number(a[1].style.zIndex))[0]?.[0]||'play';}
function closeAll65(){for(const id of windows65.keys())close65(id);menus65();}
async function logout71(){
 if(!await confirmGame('Deseja encerrar a sessão e voltar à página inicial?',{title:'Sair da conta',cancel:'Continuar',confirm:'Sair'}))return;
 try{
  if(data?.character?.party)await request('/action','POST',{action:'partyLeave'}).catch(()=>{});
  await leaveCityPresence();
  await request('/auth/logout','POST');
 }
 finally{clearSession();page='play';window.eldoriaChat71?.resetSession?.();applyRememberedLogin();display();window.scrollTo({top:0,behavior:'smooth'});status('Sessão encerrada.');}
}
async function toggleTab65(id){
 if(id==='security'){$('security54').click();return;}
 if(id==='logout'){await logout71();return;}
 if(!defs65[id])return;
 if(windows65.has(id)&&!windows65.get(id).hidden){close65(id);return;}
 data=await request('/state');display();await renderPanel(id);
}
function win65(id){if(windows65.has(id))return windows65.get(id);const d=defs65[id],key=keys65[id],stage=isStage65(id),w=document.createElement('section');w.id='win-'+id;w.className='floating floating65'+(stage?' floating65-stage':'');w.dataset.page=id;w.hidden=true;w.setAttribute('role','dialog');w.setAttribute('aria-label',d[1]);w.setAttribute('aria-modal',stage?'true':'false');
 const keyHint=key?'<kbd class="hall76-key" title="Atalho">'+esc(keyLabel65(key))+'</kbd>':'';
 w.innerHTML='<header class="window-head hall76-head"><div class="hall76-brand"><span class="hall76-ico" aria-hidden="true">'+emblem63(d[0])+'</span><div><p class="hall76-kicker">'+esc(hallKickers65[id]||'Nethar · Última Vigília')+'</p><h2>'+esc(d[1])+'</h2></div></div><div class="hall76-actions">'+keyHint+'<button type="button" data-refresh65 aria-label="Atualizar '+esc(d[1])+'">↻</button><button type="button" class="hall76-close" data-close65 aria-label="Fechar '+esc(d[1])+'">×</button></div></header><div class="status65" role="status"></div><div class="window-body hall76-body"><div class="panel65 hall76-panel"></div></div>';
 $('windowLayer65').append(w);windows65.set(id,w);/* journey61 montado dentro do hall em renderPanel('play') */if(id==='talent')panelObserver64.observe(w.querySelector('.panel65'));
 const head=w.querySelector('.window-head');let drag=null;
 w.addEventListener('pointerdown',()=>{if(!busy)focus65(id);});
 head.addEventListener('pointerdown',e=>{if(w.classList.contains('floating65-stage')||e.target.closest('button')||e.button!==0||innerWidth<=620)return;const r=w.getBoundingClientRect();drag={x:e.clientX-r.left,y:e.clientY-r.top};head.setPointerCapture(e.pointerId);});
 head.addEventListener('pointermove',e=>{if(drag){w.style.left=Math.max(0,Math.min(innerWidth-w.offsetWidth,e.clientX-drag.x))+'px';w.style.top=Math.max(0,Math.min(innerHeight-w.offsetHeight,e.clientY-drag.y))+'px';}});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])head.addEventListener(event,()=>{drag=null;remember65(id);});
 w.addEventListener('pointerup',()=>remember65(id));
 w.querySelector('[data-close65]').onclick=()=>close65(id);
 w.querySelector('[data-refresh65]').onclick=()=>run(async()=>{data=await request('/state');display();await renderPanel(id);status('Dados atualizados.');});
 return w;}
window.addEventListener('resize',()=>{for(const [id,w] of windows65)if(!w.hidden)fit65(id);});
function status(t){ if(typeof t==='string'&&/invent[aá]rio cheio/i.test(t))bagFullToast(t);$('status').textContent=data?.character&&t!==pollingNotice?'':t;const w=windows65.get(page);if(w&&!w.hidden)w.querySelector('.status65').textContent=t;if($('security54-dialog').open)$('security54-status').textContent=t;}
function configured(){try{const u=new URL(api);return u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname);}catch{return false;}}
const apiUnavailable='Servidor temporariamente indisponível. Aguarde a sincronização.';
let pollingNotice='';
async function request(path,method='GET',body){
 if(!configured())throw Error('Backend não configurado. A versão online não usa saves locais.');
 let r;
 try{
  r=await fetch(api+path,{method,cache:'no-store',signal:AbortSignal.timeout(12000),headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 }catch{throw Error(apiUnavailable);}
 const json=r.headers.get('content-type')?.split(';')[0].trim().toLowerCase()==='application/json';
 if(!json)throw Error(!r.ok?apiUnavailable:'Resposta inesperada do servidor. Aguarde a sincronização.');
 let d;
 try{d=await r.json();}catch{throw Error(apiUnavailable);}
 if(!r.ok){
  if(r.status===401&&token&&!path.startsWith('/auth/')){clearSession();display();}
  throw Error(d?.error||'Erro no servidor.');
}
 return d;
}
function clearPollingNotice(){
 if(!pollingNotice)return;
 for(const node of document.querySelectorAll('#status,.status65,#security54-status')){
  if(node.textContent===pollingNotice)node.textContent='';
 }
 pollingNotice='';
}
const options=(o,sel)=>Object.entries(o).map(([k,v])=>'<option value="'+esc(k)+'" '+(String(sel)===k?'selected':'')+'>'+esc(v)+'</option>').join('');
$('vocations').innerHTML=options(voc);const classDesc={war:'Linha de frente · fúria, sangramento e guarda',ranger:'Distância · precisão, veneno e recuo',mage:'Éter · fogo, gelo e convergência',cleric:'Fé · julgamento, cura e égide',necro:'Almas · lacaios, maldições e sacrifício'};const vocFemale={war:'Guerreira',ranger:'Arqueira',mage:'Maga',cleric:'Clériga',necro:'Necromante'};const heroPortrait=(cls,gender)=>esc((window.eldoria52Art.heroFrames?.(cls,gender)||window.eldoria52Art.hero[cls])[0]);let createGender71='m';const classCards=$('class61');
function renderClassCards71(){const names=createGender71==='f'?vocFemale:voc;classCards.innerHTML=Object.entries(voc).map(([k])=>'<button type="button" data-cls61="'+k+'" aria-pressed="'+(($('vocations').value||'war')===k)+'"><img src="'+heroPortrait(k,createGender71)+'" alt=""><b>'+esc(names[k])+'</b><small>'+classDesc[k]+'</small></button>').join('');}
renderClassCards71();
classCards.onclick=e=>{const b=e.target.closest('[data-cls61]');if(!b)return;$('vocations').value=b.dataset.cls61;for(const x of classCards.querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===b));};
const genderRow=$('gender71');if(genderRow)genderRow.onclick=e=>{const b=e.target.closest('[data-gender71]');if(!b)return;createGender71=b.dataset.gender71==='f'?'f':'m';const input=$('character')?.elements?.gender;if(input)input.value=createGender71;for(const x of genderRow.querySelectorAll('[data-gender71]')){x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));}renderClassCards71();};
const invitation=$('inviteField');if(window.ELDORIA_CONFIG.registrationMode==='invite'){invitation.hidden=false;invitation.querySelector('input').disabled=false;}
function offlineNextZone(c,summary){
 const z=Number.isInteger(summary?.zone)?summary.zone:(c.history?.[0]?.z??0);
 const next=Math.min(9,z+1);
 const need=1+10*next;
 return c.level>=need?next:null;
}
async function runRecoveryAct(tip){
 if(!tip||!data?.character)return;
 const act=tip.act||tip.dataset?.actKind;
 if(act==='cons'){await renderPanel('cons');return;}
 if(act==='meta'){metaTab93='daily';await renderPanel('meta');return;}
 if(act==='start'){
  const mode=tip.mode||tip.dataset?.mode||'hunt';
  const zone=Number(tip.zone??tip.dataset?.zone??0)||0;
  if(data.character.activity)return;
  rememberLastJourney(mode,zone);
  data=await request('/action','POST',{action:'start',mode,zone:mode==='train'?0:zone});
  display();status(data.character.lastEvent);return;
 }
 if(act==='play'){await renderPanel('play');return;}
 if(act==='prof'){await renderPanel('prof');return;}
 if(act==='craft'){await renderPanel('craft');return;}
}
function showDeathReturn(c){
 let el=$('deathReturn93');
 if(!el){
  el=document.createElement('aside');
  el.id='deathReturn93';
  el.className='deathReturn93';
  el.hidden=true;
  el.setAttribute('role','status');
  ($('world52')||document.body).append(el);
 }
 const d=c.lastDeath;
 if(!d?.seq||c.activity){el.hidden=true;return;}
 const key='eldoria-death-return:'+api+':'+c.name,notice=key+':'+d.seq;
 if(el.dataset.notice===notice)return;
 try{
  if(localStorage.getItem(key)===String(d.seq))return;
  localStorage.setItem(key,String(d.seq));
 }catch{}
 el.dataset.notice=notice;
 const mode={hunt:'Caçada',dungeon:'Dungeon',boss:'Boss'}[d.mode]||d.mode;
 const tips=(d.tips||[]).map(t=>'<button type="button" class="secondary" data-death-act="'+esc(t.id)+'" data-act-kind="'+esc(t.act||'')+'" data-mode="'+esc(t.mode||'')+'" data-zone="'+(t.zone??'')+'">'+esc(t.label)+'</button>').join('');
 el.innerHTML='<header><span class="offline-report-icon" aria-hidden="true">☠</span><div><h2>Derrota · Vespera</h2><p>'+esc(mode)+' · '+esc(regions[d.zone]||'—')+' · '+esc(d.enemy||'Inimigo')+'</p></div><button type="button" class="secondary" data-close-death aria-label="Fechar">×</button></header>'+
  '<p class="offline-defeat">'+esc(d.cause||'Dano acumulado no encontro')+'</p>'+
  (d.goldLost>0?'<p class="offline-tip">Custo de retorno (Nv.20+): −'+nf(d.goldLost)+' ◈</p>':'<p class="offline-tip">Ajuste poções ou região e retome quando estiver pronto.</p>')+
  (tips?'<div class="offline-actions">'+tips+'</div>':'');
 el.querySelector('[data-close-death]').onclick=()=>{el.hidden=true;};
 el.querySelectorAll('[data-death-act]').forEach(btn=>{
  btn.onclick=()=>run(async()=>{el.hidden=true;await runRecoveryAct(btn);});
 });
 el.hidden=false;
}
function renderVocSig(c){
 let el=$('vocSig93');
 if(!el){
  el=document.createElement('aside');
  el.id='vocSig93';
  el.className='vocSig93';
  el.hidden=true;
  el.setAttribute('aria-label','Assinatura da vocação');
  ($('world52')||document.body).append(el);
 }
 const idn=c?.vocationIdentity;
 if(!c||!idn?.fantasy){el.hidden=true;el.innerHTML='';return;}
 el.hidden=false;
 el.innerHTML='<b>'+esc(idn.role||voc[c.cls])+'</b><span>'+esc(idn.tips?.[0]||idn.fantasy)+'</span>';
}
function onboarding93(c){
 if(!c||c.activity||c.level>12||readQolPrefs().onboardDone)return;
 let el=$('onboard93');
 if(!el){
  el=document.createElement('aside');
  el.id='onboard93';
  el.className='onboard93';
  el.setAttribute('role','complementary');
  el.setAttribute('aria-label','Primeiros passos');
  ($('world52')||document.body).append(el);
 }
 const gathered=Object.values(c.prof||{}).some(p=>(p.total||0)>0);
 const crafted=((c.craft?.success||0)+(c.craft?.fail||0))>0;
 const dailyProg=(c.dailies?.quests||[]).some(q=>(q.prog||0)>0)||!!c.dailies?.claimed;
 const steps=[
  {id:'hunt',done:(c.kills||0)>0,label:'Vença sua 1ª caçada',act:'play'},
  {id:'gather',done:gathered,label:'Colete 1 recurso na região',act:'prof'},
  {id:'forge',done:crafted,label:'Fabricar na Forja',act:'craft'},
  {id:'daily',done:dailyProg,label:'Abrir diárias / temporada',act:'meta'}
 ];
 if(steps.every(s=>s.done)){writeQolPrefs({onboardDone:true});el.hidden=true;return;}
 const done=steps.filter(s=>s.done).length;
 el.innerHTML='<header><b>Primeiros passos · 10 min</b><small>'+done+'/4</small><button type="button" class="secondary" data-onboard-skip aria-label="Dispensar">×</button></header>'+
  '<ol>'+steps.map(s=>'<li class="'+(s.done?'is-done':'')+'"><span aria-hidden="true">'+(s.done?'✓':'○')+'</span>'+
  (s.done?'<span>'+esc(s.label)+'</span>':'<button type="button" data-onboard-go="'+esc(s.act)+'">'+esc(s.label)+'</button>')+'</li>').join('')+'</ol>';
 el.querySelector('[data-onboard-skip]').onclick=()=>{writeQolPrefs({onboardDone:true});el.hidden=true;};
 el.querySelectorAll('[data-onboard-go]').forEach(btn=>{
  btn.onclick=()=>run(()=>runRecoveryAct({act:btn.dataset.onboardGo}));
 });
 el.hidden=false;
}
function showOfflineReturn(c){
 const el=$('offlineReturn'),summary=c.lastOffline;
 if(c.activity?.offlineUntil){el.hidden=true;return;}
 if(!summary?.seconds||!['hunt','gather','dungeon','boss'].includes(summary.mode))return;
 const key='eldoria-offline-return:'+api+':'+c.name,notice=key+':'+summary.seq;
 if(el.dataset.notice===notice)return;
 try{
  if(localStorage.getItem(key)===String(summary.seq))return;
  localStorage.setItem(key,String(summary.seq));
 }catch{}
 el.dataset.notice=notice;
 const duration=Math.floor(summary.seconds/60)+' min '+summary.seconds%60+' s';
 const zone=Number.isInteger(summary.zone)?summary.zone:(c.history?.[0]?.z??0);
 const modeLabel={hunt:'Caçada',gather:'Coleta',dungeon:'Dungeon',boss:'Boss'}[summary.mode]||'Atividade';
 const policy=c.offlinePolicy||{maxHours:summary.maxHours||12,fullHours:summary.fullHours||2,efficiency:summary.efficiency??.45};
 const effPct=Math.round((policy.efficiency||.45)*100);
 const policyLine=summary.capped
  ?'Ausência maior que '+policy.maxHours+' h — progresso limitado ao teto (mesma taxa nas primeiras '+policy.fullHours+' h; depois '+effPct+'% em XP/ouro/recursos).'
  :(summary.seconds>policy.fullHours*3600
   ?'Nas primeiras '+policy.fullHours+' h a taxa é igual à caçada ativa; depois disso, '+effPct+'% até '+policy.maxHours+' h.'
   :'Taxa igual à atividade ativa · teto de '+policy.maxHours+' h de progresso.');
 const metrics=[['kills','Vitórias'],['gold','Ouro'],['items','Equipamentos'],['levels','Níveis'],['mastery','Níveis de maestria'],['resources','Recursos']];
 const next=offlineNextZone(c,summary);
 const tips=[];
 if((summary.items||0)>0)tips.push('Há equipamentos novos — venda na Mercadora ou proteja nos filtros de loot.');
 if((summary.resources||0)>0)tips.push('Materiais obtidos — abra a Forja se tiver receita pronta.');
 if(summary.defeated)tips.push('Derrota offline: revise poções automáticas e dificuldade da região.');
 else if(next!=null)tips.push('Nível suficiente para '+regions[next]+'.');
 else tips.push('Continue em '+esc(regions[zone])+' ou revise o Analisador.');
 const actions=[
  !c.activity&&summary.mode==='hunt'?['resume-hunt','Retomar caçada · '+regions[zone]]:null,
  !c.activity&&next!=null?['next-zone','Caçar em '+regions[next]]:null,
  ['open-merchant','Abrir Mercadora'],
  ['open-forge','Abrir Forja'],
  ['open-loot','Filtros de loot']
 ].filter(Boolean);
 el.innerHTML='<header><span class="offline-report-icon">'+emblem63('analyzer')+'</span><div><h2>'+esc(modeLabel)+' offline</h2><p>'+duration+(Number.isInteger(summary.zone)?' · '+esc(regions[zone]):'')+'</p></div><button type="button" class="secondary" data-close-offline aria-label="Fechar resumo">×</button></header>'+
  '<dl>'+metrics.filter(([key],i)=>i<3||summary[key]).map(([key,label])=>'<div><dt>'+label+'</dt><dd>'+nf(summary[key]||0)+'</dd></div>').join('')+'</dl>'+
  '<p class="offline-policy muted">'+esc(policyLine)+'</p>'+
  (summary.defeated?'<p class="offline-defeat">Derrota durante a ausência. Você retornou a Vespera.</p>':'')+
  '<p class="offline-tip">'+tips[0]+'</p>'+
  '<div class="offline-actions">'+actions.map(([id,label])=>'<button type="button" class="secondary" data-offline-act="'+id+'">'+esc(label)+'</button>').join('')+'</div>';
 el.querySelector('[data-close-offline]').onclick=()=>{el.hidden=true;};
 el.querySelectorAll('[data-offline-act]').forEach(btn=>{
  btn.onclick=()=>run(async()=>{
   const act=btn.dataset.offlineAct;
   if(act==='resume-hunt'){
    rememberLastJourney('hunt',zone);
    data=await request('/action','POST',{action:'start',mode:'hunt',zone});
    el.hidden=true;display();status(data.character.lastEvent);return;
   }
   if(act==='next-zone'){
    rememberLastJourney('hunt',next);
    data=await request('/action','POST',{action:'start',mode:'hunt',zone:next});
    el.hidden=true;display();status(data.character.lastEvent);return;
   }
   el.hidden=true;
   if(act==='open-merchant'){await openMerchantPanel71();return;}
   if(act==='open-forge'){await renderPanel('craft');return;}
   if(act==='open-loot'){await renderPanel('loot');return;}
  });
 });
 el.hidden=false;
}
const dropNotice=document.createElement('aside');
dropNotice.id='drop-notice';
dropNotice.hidden=true;
dropNotice.setAttribute('role','status');
$('world52').append(dropNotice);
function positionDropNotice(){
 const menu=$('tabs');
 const drawer=menu.querySelector('.navDrawer13:not([hidden])');
 const bottom=Math.max(menu.getBoundingClientRect().bottom,drawer?.getBoundingClientRect().bottom||0);
 dropNotice.style.top=Math.max(55,Math.ceil(bottom)+8)+'px';
}
const dropMenuObserver=new ResizeObserver(positionDropNotice);
dropMenuObserver.observe($('tabs'));
for(const drawer of $('tabs').querySelectorAll('.navDrawer13'))dropMenuObserver.observe(drawer);
let seenDrop=null;
const pendingDrops=[];
function drawDropCards(){
 positionDropNotice();
 while(pendingDrops.length&&dropNotice.childElementCount<4){
  const {item,c}=pendingDrops.shift(),rank=item.rarity??0,highlight=item.relic!=null||rank>=c.loot.notify;
  let title=item.name,icon,type=item.level?'Equipamento · Nv. '+item.level:'Equipamento';
  if(item.kind==='material'){
   const material=materialInfo(item.key,c);
   title=material.name;
   icon=material.src?'<img src="'+esc(material.src)+'" alt="">':'';
   type='Material · T'+(material.zone+1);
  }else if(item.kind==='rune'){
   const rune=c.runeCatalog[item.key];
   title=rune?.name||'Runa';
   icon=runeIcon(rune);
   type='Runa';
  }else if(item.kind==='potion'){
   const potion=c.potionsCatalog[item.key];
   title=potion?.name||'Poção';
   icon=potionIcon(item.key,potion||{kind:'hp'});
   type='Consumível';
  }else icon=itemIcon({...item,data:{vocation:item.vocation,relic:item.relic}});
  const details=[item.value==null?null:'Valor de venda · '+nf(item.value)+' ◈',item.chance==null?null:
   'Chance de '+(item.relic!=null?'relíquia':item.kind==='potion'?'poção':'raridade e slot')+' · '+new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:3}).format(item.chance)].filter(Boolean);
  const card=document.createElement('div');
  card.className='drop-card rarity61-'+rank+(highlight?' drop-highlight':'');
  card.innerHTML='<div class="drop-icon">'+icon+'</div><div><small>'+esc(rar[rank]+' · '+type)+'</small><strong>'+esc(title)+'</strong>'+details.map(detail=>'<small>'+esc(detail)+'</small>').join('')+'</div>';
  dropNotice.append(card);
  const life=highlight?6500:pendingDrops.length>=4?1400:2800;
  const fadeMs=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:320;
  setTimeout(()=>{
   if(!card.isConnected)return;
   card.classList.add('drop-leaving');
   setTimeout(()=>{card.remove();drawDropCards();},fadeMs);
  },life);
 }
 dropNotice.hidden=!dropNotice.childElementCount;
}
function showDropNotice(c){
 if(!c){seenDrop=null;pendingDrops.length=0;dropNotice.replaceChildren();dropNotice.hidden=true;return;}
 const latest=c.lastLoot?.seq||0;
 if(seenDrop===null||c.catchupSeconds||c.activity?.offlineUntil){seenDrop=latest;return;}
 if(latest<=seenDrop)return;
 const drops=(c.recentLoot||[]).filter(i=>i.seq>seenDrop);
 if(!drops.some(i=>i.seq===latest))drops.push(c.lastLoot);
 seenDrop=latest;
 let bestRarity=-1;
 for(const item of drops)if(item?.slot||item?.kind){
  pendingDrops.push({item,c});
  if(Number.isFinite(item.rarity))bestRarity=Math.max(bestRarity,item.rarity);
 }
 if(bestRarity>=3)window.eldoria52Scene?.cue?.('craft-rare');
 else if(bestRarity>=2)window.eldoria52Scene?.cue?.('rare');
 else if(bestRarity>=0)window.eldoria52Scene?.cue?.('ui');
 drawDropCards();
}
function gateLogin71(){try{return sessionStorage.getItem('nethar-gate')==='login';}catch{return false;}}
function setGateLogin71(on){try{if(on)sessionStorage.setItem('nethar-gate','login');else sessionStorage.removeItem('nethar-gate');}catch{}}
function enterLogin71(){setGateLogin71(true);display();$('auth')?.querySelector('[name=username]')?.focus();}
function leaveLogin71(){setGateLogin71(false);display();window.scrollTo({top:0,behavior:'smooth'});}
async function leaveCityPresence(){
 window.eldoria52Scene?.setCityPeers?.([]);
 if(!presenceInCity)return;
 presenceInCity=false;
 if(!token||!api)return;
 try{await fetch(api+'/presence',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({leave:true}),signal:AbortSignal.timeout(4000)});}catch{}
}
const CITY_EMOTE_UI=[{id:'wave',glyph:'◎',label:'Acenar'},{id:'bow',glyph:'⤵',label:'Reverência'},{id:'cheer',glyph:'✦',label:'Brado'},{id:'think',glyph:'…',label:'Pensar'}];
let cityEmoteBusy=false,cityEmoteCdUntil=0;
function ensureCityEmoteDock(){
 let dock=$('cityEmoteDock93');
 if(dock)return dock;
 const host=$('world52');
 if(!host)return null;
 dock=document.createElement('div');
 dock.id='cityEmoteDock93';
 dock.className='city-emote93';
 dock.setAttribute('role','group');
 dock.setAttribute('aria-label','Gestos na cidade');
 dock.hidden=true;
 dock.innerHTML=CITY_EMOTE_UI.map(e=>'<button type="button" class="city-emote93-btn" data-city-emote="'+e.id+'" title="'+e.label+'" aria-label="'+e.label+'"><span aria-hidden="true">'+e.glyph+'</span><small>'+e.label+'</small></button>').join('');
 host.append(dock);
 dock.addEventListener('click',ev=>{
  const btn=ev.target.closest('[data-city-emote]');
  if(!btn||btn.disabled)return;
  sendCityEmote(btn.dataset.cityEmote);
 });
 return dock;
}
function refreshCityEmoteDock(c){
 const dock=ensureCityEmoteDock();
 if(!dock)return;
 const inCity=!!c&&!c.activity;
 dock.hidden=!inCity;
 const locked=cityEmoteBusy||performance.now()<cityEmoteCdUntil;
 for(const btn of dock.querySelectorAll('[data-city-emote]'))btn.disabled=locked;
}
function pulseClaimFeel(sel){
 const el=typeof sel==='string'?document.querySelector(sel):sel;
 if(!el)return;
 const act=el.dataset?.act||'';
 const kind=act==='title'||act==='claimSeason'||act==='equipPet'||act==='equipAura'?'title':'claim';
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!reduced){
  el.classList.remove('feel-claim-pop');
  void el.offsetWidth;
  el.classList.add('feel-claim-pop');
 }
 window.eldoria52Scene?.cue?.(kind);
}
async function sendCityEmote(key){
 if(cityEmoteBusy||!token||!api||!data?.character||data.character.activity)return;
 document.body.classList.remove('city-pose-wave','city-pose-bow','city-pose-cheer','city-pose-think');
 document.body.classList.add('city-pose-'+key);
 clearTimeout(sendCityEmote._poseT);
 sendCityEmote._poseT=setTimeout(()=>document.body.classList.remove('city-pose-wave','city-pose-bow','city-pose-cheer','city-pose-think'),2200);
 if(performance.now()<cityEmoteCdUntil)return;
 const snap=window.eldoria52Scene?.citySnapshot?.();
 if(!snap)return;
 cityEmoteBusy=true;cityEmoteCdUntil=performance.now()+1600;
 refreshCityEmoteDock(data.character);
 window.eldoria52Scene?.showCityEmote?.(data.character.name,key);
 try{
  const r=await fetch(api+'/presence',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({x:snap.x,y:snap.y,facingLeft:!!snap.facingLeft,emote:key}),signal:AbortSignal.timeout(5000)});
  const j=await r.json().catch(()=>({}));
  if(r.ok)window.eldoria52Scene?.setCityPeers?.(Array.isArray(j.players)?j.players:[]);
 }catch{}finally{cityEmoteBusy=false;refreshCityEmoteDock(data.character);}
}
async function syncCityPresence(){
 if(presenceBusy||!token||!api)return;
 if(document.hidden){if(presenceInCity)await leaveCityPresence();return;}
 const snap=window.eldoria52Scene?.citySnapshot?.();
 if(!snap||data?.character?.activity){
  if(presenceInCity)await leaveCityPresence();
  return;
 }
 presenceBusy=true;presenceInCity=true;
 try{
  const r=await fetch(api+'/presence',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({x:snap.x,y:snap.y,facingLeft:!!snap.facingLeft}),signal:AbortSignal.timeout(5000)});
  const j=await r.json().catch(()=>({}));
  if(r.status===401){clearSession();display();return;}
  if(!r.ok)return;
  window.eldoria52Scene?.setCityPeers?.(Array.isArray(j.players)?j.players:[]);
 }catch{}finally{presenceBusy=false;}
}
function display(){const c=data?.character;if(Array.isArray(data?.roster))applyRoster(data.roster,true);document.body.classList.toggle('playing61',!!c);document.body.classList.toggle('play14',!!c);const showHome=!token&&!gateLogin71();document.body.classList.toggle('home71',showHome);const home=$('home71');if(home)home.hidden=!showHome;const showRoster=!!token&&!c&&!creating71;const showCreate=!!token&&!c&&creating71;$('login').hidden=!!token||showHome;$('roster').hidden=!showRoster;$('create').hidden=!showCreate;$('game').hidden=!token||!c;$('logout').hidden=!token;$('security54').hidden=!token;const swap=$('swap71');if(swap)swap.hidden=!c;if(showRoster)renderRoster71();if(!c){document.body.classList.remove('hud-fight93');leaveCityPresence();showDropNotice(null);gatherChoice={prof:'mining',zone:0};$('offlineReturn').hidden=true;const sg=$('sessionGoals93');if(sg){sg.hidden=true;sg.innerHTML='';}const dr=$('deathReturn93');if(dr)dr.hidden=true;const ob=$('onboard93');if(ob)ob.hidden=true;const vs=$('vocSig93');if(vs){vs.hidden=true;vs.innerHTML='';}const dh=$('domainHud93');if(dh){dh.hidden=true;dh.textContent='';}editHud(false);closeAll65();selectedBag64=null;marketTab65='offers';gearSlot66='weapon';gearTab66='gear';bagTab66='equip';bestiaryZone66=0;dungeonZone66=0;dungeonDiff66=0;dungeonTower66=false;analyzerTab66='summary';vaultSearch='';window.eldoria52Scene?.apply(null);return;}window.eldoria52Scene?.apply(c);if(c.activity&&presenceInCity)leaveCityPresence();showOfflineReturn(c);showDeathReturn(c);onboarding93(c);showDropNotice(c);hud52(c);renderActiveEffects(c);applyHud();$('gold63').textContent=nf(c.gold)+' ◈ ouro';$('activity63').textContent=c.activity?.paused?'Atividade pausada':c.activity?'Em atividade':'Zona segura · Vespera';const _lvl=$('c22-level-num');if(_lvl)_lvl.textContent=String(c.level);else if($('character63'))$('character63').textContent='Nível '+c.level;const titleTxt=c.activeTitle?.name||'';const heroSrc=(window.eldoria52Art.heroFrames?.(c.cls,c.gender)||window.eldoria52Art.hero[c.cls])[0];$('hero').innerHTML='<div class="hero61-head"><div class="hero61-identity"><div class="hero61-portrait"><img src="'+esc(heroSrc)+'" alt=""></div><div class="hero61-meta"><small class="hero61-voc">'+esc(voc[c.cls])+'</small><h2>'+esc(c.name)+'</h2><span class="hero61-level">Nv. '+c.level+(titleTxt?' · '+esc(titleTxt):'')+'</span></div></div><div class="hero61-power" title="Poder de combate"><small>PODER</small><b>'+nf(c.power)+'</b></div></div>';const tracker=$('tracker56'),m=c.creatureCatalog?.find(x=>x.key===c.trackCreature),n=m?c.bestiary[m.key]||0:0,goal=[1,50,250,1000,5000,20000].find(x=>x>n)||20000;tracker.hidden=!m;if(m)tracker.innerHTML='<small>MAESTRIA DE CRIATURAS</small><b>'+esc(n?m.name:'Criatura não registrada')+'</b><progress max="'+goal+'" value="'+Math.min(n,goal)+'"></progress><small>'+nf(n)+' / '+nf(goal)+'</small>';const pending=$('catchup55');pending.hidden=!c.catchupSeconds;pending.textContent=c.catchupSeconds?'Sincronizando progresso offline: '+Math.ceil(c.catchupSeconds/60)+' min de atividade pendente. Aguarde a conclusão antes de realizar ações.':'';}
const itemArt=i=>{const d=i.data||{},a=window.eldoria52Art;if(d.relic!=null)return a.relic[d.relic];const cl=d.vocation||data.character.cls;return a.gear[(cl==='necro'?'mage':cl)+':'+(i.tier||0)+':'+i.slot]?.src;};
const itemIcon=i=>{const src=itemArt(i);return src?'<img class="gear61-icon" src="'+esc(src)+'" alt="" loading="lazy">':'';};
const label=i=>(i.data?.relic!=null?'✦ ':i.data?.unique?'♛ ':i.data?.power||i.data?.perk?'◆ ':'')+esc(i.name)+(i.data?.upgrade?' +'+i.data.upgrade:'')+' · Nv. '+i.level+' · '+rar[i.rarity]+' · iLvl '+i.power;
function openCityService61(mode){if(!data?.character||data.character.activity)return;const id={train:'train',zones:'play',forge:'craft',merchant:'merchant',sub:'sub',prof:'prof',vault:'vault'}[mode];if(id)run(async()=>{data=await request('/state');display();await renderPanel(id);});}
window.eldoria61CityService=openCityService61;
const original66={"descs":["Raízes mortas cobrem túmulos esquecidos.","Mortos juramentados guardam as galerias de Valdren.","Fendas em brasa sob o ninho de Karvash.","Santuários afundados em lodo e veneno.","Tumbas congeladas sob inverno sem fim.","Cidade de osso guardada por penitentes.","Muralhas de uma ordem caída.","Forjas abandonadas e fogo vivo.","Templos onde o sol se apagou.","A última porta antes do vazio."],"names":["Catacumbas da Raiz Morta","Cripta do Juramento Partido","Santuário da Cinza Eterna","Claustro Afogado","Sepulcro Glacial","Basílica dos Ossos","Bastião do Elmo Vazio","Fornalha Rubra","Catedral do Eclipse","Trono do Abismo"],"rooms":[["Entrada tomada pelas raízes","Sepulcro dos caçadores","Altar da corrupção"],["Galeria dos mortos","Claustro profanado","Salão dos juramentos"],["Portão de obsidiana","Fornalha ancestral","Santuário em brasas"],["Portão · Brejo do Lamento","Galeria dos condenados","Altar da última vigília"],["Portão · Geleiras de Nhal","Galeria dos condenados","Altar da última vigília"],["Portão · Ossário de Marfim","Galeria dos condenados","Altar da última vigília"],["Portão · Fortaleza da Vigília","Galeria dos condenados","Altar da última vigília"],["Portão · Fenda Rubra","Galeria dos condenados","Altar da última vigília"],["Portão · Domínio do Eclipse","Galeria dos condenados","Altar da última vigília"],["Portão · Abismo de Nethar","Galeria dos condenados","Altar da última vigília"]]};

/* Odds alinhadas a server/content.mjs (monsterOdds[1], dungeonOdds, bossOdds). */
const lootOdds71={hunt:[78,16,4.2,1.5,.3],dungeon:[34,36,22,6.5,1.5],boss:[42,34,16,6,2]};
const dropRates71=[6.5,8.2,9.5,11.5,14];
const difficultyNames71=['Normal','Sombria','Pesadelo','Abissal','Anátema'];
function expeditionMods71(difficulty=0,floor=1,tower=false){
 const d=Math.max(0,Math.min(4,difficulty|0)),t=tower?Math.max(0,(floor|0)-1):0;
 return {
  d,t,
  health:Math.round((d===4?2.15:1+d*.35)*(1+t*.09)*100),
  attack:Math.round((d===4?1.56:1+d*.17+t*.055)*100),
  xp:Math.round((1+d*.28+t*.055)*(1+d*.10+(tower?Math.min(.45,t*.022):0))*100),
  gold:Math.round((1+d*.20+t*.04)*(1+d*.10+(tower?Math.min(.45,t*.022):0))*100),
  affixes:Math.min(4,Math.max(0,d-1)+(tower?Math.min(2,Math.floor(t/5)):0)),
  drop:Math.round((1+d*.14+(tower?Math.min(.40,t*.018):0))*100),
  gateExtra:d*2
 };
}
function expeditionLootOdds71(baseOdds,difficulty=0,floor=1,tower=false){
 const odds=baseOdds.map(Number),d=Math.max(0,Math.min(4,difficulty|0)),t=tower?Math.max(0,(floor|0)-1):0;
 const push=Math.min(odds[0]+odds[1]*.4,d*2.2+(tower?Math.min(12,t*.4):0));
 if(push<=0)return odds;
 let remain=push;
 const take0=Math.min(odds[0],remain*.62);odds[0]-=take0;remain-=take0;
 const take1=Math.min(odds[1],remain);odds[1]-=take1;remain-=take1;
 const share=push-remain,weights=[0,.12,.48,.28,.12];
 for(let i=1;i<5;i++)odds[i]+=share*weights[i];
 const sum=odds.reduce((a,b)=>a+b,0)||1;
 return odds.map(v=>Math.round(v/sum*10000)/100);
}
function lootPool71(mode,z,difficulty=0,tower=false,floor=1){
 const base=lootOdds71[mode]||lootOdds71.hunt;
 const odds=mode==='dungeon'?expeditionLootOdds71(base,difficulty,floor,tower):base;
 const dropBase=dropRates71[Math.min(4,Math.max(0,z|0))]||dropRates71[0];
 const drop=mode==='dungeon'?dropBase*expeditionMods71(difficulty,floor,tower).drop/100:dropBase;
 return '<div class="px-loot"><span>Equip. ~'+drop.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%</span>'+odds.map((p,i)=>'<span>'+esc(rar[i])+' '+p+'%</span>').join('')+'</div>';
}
function creatures66(c,z,boss=false){const art=window.eldoria52Art||{};return '<div class="atlas-monsters">'+(c.creatureCatalog||[]).filter(m=>m.z===z&&m.boss===boss).map(m=>{const src=boss?art.boss?.[z]:art.monsters?.[z]?.[m.index];return src?'<div class="px-monster"><img src="'+esc(src)+'" alt=""><small>'+esc(m.name)+'</small></div>':'';}).join('')+'</div>';}
function atlas66(c,mode,z,level,needs,active){const prefix=mode==='boss'||mode==='dungeon'?'crypt':'zone',gate=j=>mode==='gather'?[1,8,18,28,38,48,58,68,78,88][j]:1+10*j+({hunt:0,dungeon:4,boss:7}[mode]||0),disabled=active||c.catchupSeconds||mode==='train'&&c.skill>=100||mode!=='train'&&level<needs;return '<div id="content-zones"><nav class="forge75-tabs hall77-inline-tabs" role="tablist" aria-label="Modos de atividade">'+[['hunt','Caçadas','⚔'],['dungeon','Dungeons','🕳'],['boss','Bosses','☠'],['gather','Coleta','⛏'],['train','Treino','✦']].map(([k,n,ico])=>'<button type="button" class="forge75-tab'+(mode===k?' is-on':'')+'" data-mode61="'+k+'" aria-pressed="'+(mode===k)+'"><span class="forge75-tab-ico" aria-hidden="true">'+ico+'</span><span class="forge75-tab-label">'+n+'</span></button>').join('')+'</nav>'+(mode==='gather'?'<div class="filter61">'+Object.entries(prof).map(([k,n])=>'<button type="button" data-prof61="'+k+'" aria-pressed="'+(journeyProf61===k)+'">'+n+'</button>').join('')+'</div>':'')+(mode==='train'?'<div class="activity-card"><h3>Treinamento em Vespera</h3>'+masteryProgress(c)+'<button id="start61" class="primary" '+(disabled?'disabled':'')+'>Iniciar treino</button></div>':'<div class="atlas10"><aside><div class="atlas-heading">MUNDO DE ELDORIA</div>'+regions.map((n,i)=>'<button class="atlas-select '+(z===i?'sel':'')+'" data-zone61="'+i+'" aria-pressed="'+(z===i)+'"><img src="assets/maps/'+prefix+i+'-mini.webp" alt=""><span><b>'+esc(n)+'</b><small>Nv. '+gate(i)+'+ · '+(level<gate(i)?'Bloqueado':'Disponível')+'</small></span></button>').join('')+'</aside><div class="atlas66-body"><div class="atlas-hero" data-atlas-map="'+prefix+z+'"><div><small>REGIÃO</small><h2>'+esc(regions[z])+'</h2><p>'+esc(original66.descs[z])+'</p></div></div>'+regionBrief(c,mode,z,level,needs,active)+'<div class="atlas-actions"><button class="primary" type="button" id="start61" '+(disabled?'disabled':'')+'>Iniciar '+(mode==='gather'?'coleta':mode==='hunt'?'caçada':mode==='boss'?'boss':'dungeon')+' · Nv. '+needs+'+</button></div>'+(mode==='gather'?'<p>Ofício: '+esc(prof[journeyProf61])+' · Nível '+level+'</p>':'<h3>Habitantes da região</h3>'+creatures66(c,z)+'<h3>Chefe</h3>'+creatures66(c,z,true)+'<h3>Loot pool · '+esc({hunt:'Caçada',dungeon:'Dungeon',boss:'Boss'}[mode]||mode)+'</h3>'+lootPool71(mode==='dungeon'?'dungeon':mode==='boss'?'boss':'hunt',z))+'</div></div>')+'</div>';}
let bestiaryZone66=0,dungeonZone66=0,dungeonDiff66=0,dungeonTower66=false,gearSlot66='weapon',gearTab66='gear',bagTab66='equip',analyzerTab66='summary',profTab72='gather';
function setEffectText(effect){
 const bonuses=[];
 if(effect.hp)bonuses.push('+'+nf(effect.hp*100)+'% PV');
 if(effect.def)bonuses.push('+'+nf(effect.def)+' defesa');
 if(effect.damage)bonuses.push('+'+nf(effect.damage*100)+'% dano');
 if(effect.reduction)bonuses.push('+'+nf(effect.reduction*100)+' p.p. redução de dano');
 if(effect.special)bonuses.push('+'+nf(effect.special*100)+'% poder de habilidade');
 return effect.pieces+' peças: '+bonuses.join(' · ');
}
function equippedSets(sets){
 const cards=sets.counts.map((count,tier)=>{
  if(!count)return '';
  const bonus=sets.active?.find(set=>set.tier===tier);
  const on=!!bonus;
  return '<article class="gear87-set'+(on?' is-on':'')+'">'+
   '<header><b>'+esc(regions[tier])+'</b><span class="px-mono">'+count+'/5</span></header>'+
   (bonus
    ?'<ul>'+bonus.effects.map(effect=>'<li>'+setEffectText(effect)+'</li>').join('')+'</ul>'
    :'<p>O primeiro bônus ativa com 2 peças.</p>')+
   '</article>';
 }).filter(Boolean).join('');
 return cards||'<p class="gear87-empty">Nenhum conjunto equipado.</p>';
}
function gearSlotSummary(i){
 if(!i)return {title:'Vazio',meta:'Slot livre',chips:[]};
 const parts=String(i.name||'').split(' · ');
 const title=(parts[0]||i.name)+(i.data?.upgrade?' +'+i.data.upgrade:'');
 const chips=[rar[i.rarity], 'iLvl '+nf(i.power)];
 if(i.data?.refine)chips.push('Ref. '+['','I','II','III'][i.data.refine]);
 if(Number.isFinite(i.data?.sockets))chips.push((i.data.runes?.length||0)+'/'+i.data.sockets+' runas');
 return {title,meta:parts.slice(1).join(' · ')||('Nv. '+i.level),chips};
}
function gear66(c){
 const eq=Object.fromEntries(data.items.filter(i=>i.equipped).map(i=>[i.slot,i]));
 const sel=eq[gearSlot66],s=c.stats,base=c.statsWithoutGear||{};
 const colors=['#a8afb6','#73b88d','#75a9dc','#c28de5','#e2bd75'];
 const accent=themes64[c.cls]?.accent||'#d7b775';
 const filled=Object.keys(eq).length;
 const gearPower=Object.values(eq).reduce((n,i)=>n+(i.power||0),0);
 const gearTabs=[{id:'gear',label:'Equipado',ico:'🛡',hint:'Peças no corpo'},{id:'stats',label:'Bônus e conjuntos',ico:'✦',hint:'Efeitos e totais'}];
 const slot=k=>{
  const i=eq[k],tone=i?colors[i.rarity]:'#615748',sum=gearSlotSummary(i);
  return '<button type="button" class="gear-cell'+(gearSlot66===k?' chosen':'')+(i?' occupied':'')+'" data-gearslot66="'+k+'" '+(i?'data-gearitem66="'+esc(i.id)+'"':'')+' data-slot-color="'+tone+'" style="--slotrar:'+tone+'" aria-pressed="'+(gearSlot66===k)+'" aria-label="'+esc(slots[k]+': '+sum.title)+'">'+
   '<span class="gear-pic">'+(i?itemIcon(i):emblem63(k==='weapon'?'equip':'bag'))+'</span>'+
   '<span class="gear-cell-meta"><span class="gear-slotname">'+esc(slots[k])+'</span>'+
   '<span class="gear-itemname">'+esc(sum.title)+'</span>'+
   (sum.meta?'<span class="gear-itemsub">'+esc(sum.meta)+'</span>':'')+
   (sum.chips.length?'<span class="gear-chips">'+sum.chips.map(t=>'<em>'+esc(t)+'</em>').join('')+'</span>':'')+
   '</span></button>';
 };
 const roundStat=v=>Math.round(v*100)/100;
 const metricRow=(name,k,mul=1,suffix='')=>{
  const v=s[k]*mul,b=(base[k]??0)*mul,delta=v-b;
  return '<tr><td>'+name+'</td><td class="px-mono">'+nf(roundStat(b))+suffix+'</td>'+
   '<td class="px-mono'+(delta>0?' gear-positive':delta<0?' gear-negative':'')+'">'+(delta>0?'+':'')+nf(roundStat(delta))+suffix+'</td>'+
   '<td class="px-mono">'+nf(roundStat(v))+suffix+'</td></tr>';
 };
 const metricCard=(name,k,mul=1,suffix='')=>{
  const v=s[k]*mul,b=(base[k]??0)*mul,delta=v-b;
  const tone=delta>0?'hot':delta<0?'fail':'';
  return '<div class="forge75-guide-stat'+(tone?' '+tone:'')+'"><b class="px-mono">'+(delta>0?'+':'')+nf(roundStat(delta))+suffix+'</b><small>'+esc(name)+'</small>'+
   '<em class="gear87-metric-base">base '+nf(roundStat(b))+suffix+' · total '+nf(roundStat(v))+suffix+'</em></div>';
 };
 const inspectMods=sel?Object.entries(sel.data?.mods||{}).filter(([,v])=>Number.isFinite(v)&&v!==0).slice(0,8):[];
 const inspect=sel
  ?'<header class="gear-inspect-head"><span class="gear-inspect-slot">'+esc(slots[gearSlot66])+'</span>'+
   '<span class="px-chip rarity61-'+sel.rarity+'">'+esc(rar[sel.rarity])+'</span></header>'+
   '<h3>'+esc(sel.name)+(sel.data?.upgrade?' <small>+'+sel.data.upgrade+'</small>':'')+'</h3>'+
   '<p class="gear-inspect-line">Nv. '+sel.level+' · iLvl '+nf(sel.power)+(sel.data?.refine?' · Refino '+['','I','II','III'][sel.data.refine]:'')+
   (Number.isFinite(sel.data?.sockets)?' · Encaixes '+(sel.data.runes?.length||0)+'/'+sel.data.sockets:'')+'</p>'+
   (inspectMods.length?'<div class="gear-mod-grid">'+inspectMods.map(([k,v])=>'<span><small>'+esc(itemStatName(k))+'</small><b class="px-mono">'+esc(itemStatValue(k,v))+'</b></span>').join('')+'</div>':'')+
   itemDetails(sel)
  :'<header class="gear-inspect-head"><span class="gear-inspect-slot">'+esc(slots[gearSlot66])+'</span></header><h3>Slot vazio</h3><p class="muted">Escolha um item no inventário para este encaixe.</p>';
 const gearPane=
  '<section class="forge75-block gear87-doll">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">⚔</span>'+
    '<div><b>Conjunto equipado</b><small>'+esc(voc[c.cls])+' · Poder '+nf(c.power)+'</small></div>'+
    '<div class="gear87-meta"><span class="px-chip px-mono">'+filled+'/9 slots</span><span class="px-chip px-mono">'+nf(gearPower)+' iLvl</span></div>'+
   '</header>'+
   '<div class="gear-paper">'+
    '<div class="gear-col">'+['head','weapon','armor','legs'].map(slot).join('')+'</div>'+
    '<div class="gear-mid"><div class="gear-portrait">'+
     '<div class="gear-id"><strong>'+esc(c.name)+'</strong><small>Nv. '+c.level+(c.activeTitle?.name?' · '+esc(c.activeTitle.name):'')+'</small></div>'+
     '<div class="gear-halo" aria-hidden="true"></div>'+
     '<img class="paper61-hero" src="'+heroPortrait(c.cls,c.gender)+'" alt="">'+
    '</div>'+slot('feet')+'</div>'+
    '<div class="gear-col">'+['accessory','offhand','hands','ring'].map(slot).join('')+'</div>'+
   '</div>'+
  '</section>'+
  '<section class="forge75-block gear87-inspect">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">◎</span>'+
    '<div><b>Inspeção</b><small>'+esc(slots[gearSlot66])+(sel?' · '+esc(sel.name):' · vazio')+'</small></div></header>'+
   '<div class="gear-inspect">'+inspect+'</div>'+
   '<div class="gear-actions">'+
    '<button type="button" class="secondary" data-gearbag66="'+gearSlot66+'">'+(sel?'Trocar':'Buscar no inventário')+'</button>'+
    (sel?'<button type="button" class="secondary" data-act="unequip" data-id="'+esc(sel.id)+'" '+(c.activity?'disabled':'')+'>Desequipar</button>':'')+
   '</div>'+
  '</section>';
 const statsPane=
  '<section class="forge75-block gear87-sets">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">◆</span>'+
    '<div><b>Efeitos do conjunto</b><small>Bônus regionais das peças equipadas</small></div>'+
    '<span class="px-chip px-mono">'+filled+'/9</span></header>'+
   '<div class="gear87-set-grid">'+equippedSets(s.sets)+'</div>'+
  '</section>'+
  '<section class="forge75-block gear87-bonus">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">✦</span>'+
    '<div><b>Bônus de equipamento</b><small>Comparação base · itens · total</small></div></header>'+
   '<div class="forge75-guide-stats gear87-metric-cards">'+
    metricCard('Dano','damage')+metricCard('Defesa','def')+metricCard('Vida','hp')+metricCard('Mana','mana')+
    metricCard('Crítico','crit',100,'%')+metricCard('Esquiva','dodge',100,'%')+metricCard('Habilidade','special')+
   '</div>'+
   '<table class="sheet-table gear-summary"><thead><tr><th>Estatística</th><th>Base</th><th>Itens</th><th>Total</th></tr></thead><tbody>'+
   metricRow('Dano','damage')+metricRow('Defesa','def')+metricRow('Vida máxima','hp')+metricRow('Mana','mana')+
   metricRow('Chance crítica','crit',100,'%')+metricRow('Esquiva','dodge',100,'%')+metricRow('Poder de habilidade','special')+
   '</tbody></table>'+
  '</section>';
 return '<div id="content-equip" class="gear71 gear87" data-vocation-theme="'+esc(c.cls)+'" style="--sheet-accent:'+accent+'">'+
  '<nav class="forge75-tabs gear87-tabs" role="tablist" aria-label="Equipamento">'+hallTabs75(gearTabs,gearTab66,'data-geartab66')+'</nav>'+
  '<div class="gear87-pane">'+(gearTab66==='gear'?gearPane:statsPane)+'</div>'+
  '</div>';
}
const materialUses={
 mob:'Usado na fabricação, no refino e em outros serviços de equipamento. Serviços podem exigir a qualidade comum.',
 boss:'Usado na receita de joia épica da região, junto com minérios raros.',
 mining:'Usado em receitas de equipamento. A joia épica exige minérios raros e a melhoria de ferramenta usa minério comum do Bosque.',
 wood:'Usada em receitas de equipamento conforme o tipo de peça.',
 herb:'Usada em receitas de equipamento. Ervas comuns também abastecem receitas de alquimia.'
};
function materialInfo(key,c){
 const [kind,z,r]=key.split(':'),zone=Number(z),grade=kind==='boss'?3:Number(r);
 const source=({mob:'Criaturas da região',boss:'Chefes da região',...prof})[kind];
 const name=c.materialResources?.[kind]?.[zone]||c.professionResources?.[kind]?.[zone]||source||'Material';
 const src=window.eldoria52Art.materials[kind+':'+zone];
 return {zone,grade,name,source,uses:materialUses[kind],src};
}
function materialLabel(key,c){
 const {name,grade}=materialInfo(key,c);
 return name+(rar[grade]?' · '+rar[grade]:'');
}
function materialTarget(key){
 return ' tabindex="0" data-material-tip="'+esc(key)+'"';
}
const runeGlyphs={
 bleed:'M12 5q12 13 0 14T12 5Z',stun:'M12 4v16m-8-8h16m-13-5 10 10m-10 0L17 7',
 slow:'M8 6h8m-8 12h8M9 6v4l6 4v4m0-12v4l-6 4v4',expose:'M6 7l6-2 6 2v7l-6 5-6-5Zm7 1-3 4 4 1-3 4',
 poison:'M6 12a6 6 0 1 1 12 0l-3 2v4H9v-4Zm4-1h.5m3 0h.5',
 burn:'M12 4q9 8 4 14-8 4-10-4 0-4 4-6l1 4Z',
 freeze:'M12 4v16m-7-12 14 8m-14 0 14-8m-10-1 3 3 3-3',shock:'M13 4l-7 9h5l-1 7 8-10h-5Z',
 might:'M6 17L17 6l1 4-8 8m-4-5 5 5',memory:'M7 6h5l2 2 3-2v12l-3 2-2-2H7Zm7 2v12',
 will:'M6 12q6-8 12 0-6 8-12 0Zm6-2v4',ward:'M6 6l6-2 6 2v7l-6 6-6-6Zm6 2v7',
 vigor:'M5 12h4l2-5 2 9 2-4h4',barrier:'M6 18V8h3v4h6V8h3v10Zm4-6v6m4-6v6',
 flux:'M6 9q3-5 6 0t6 0M6 15q3-5 6 0t6 0',focus:'M5 12h14m-7-7v14m-4-7a4 4 0 1 0 8 0 4 4 0 0 0-8 0',
 rhythm:'M6 17l4-10 4 10 4-10',endurance:'M7 19l5-14 5 14M9 15h6',
 balance:'M12 5v13M6 8h12M8 8l-2 6h4Zm8 0-2 6h4Z',evasion:'M6 15l4-3-4-3m7 8 5-5-5-5',
 travel:'M6 7l5 5-5 5m7-10 5 5-5 5',verity:'M5 8l7 11 7-11-7-3Zm0 0h14',
 learning:'M6 16l6-10 6 10-6 3Zm6-4v3',ritual:'M12 4l7 9-7 7-7-7Zm0 5 3 4-3 3-3-3Z',
 grace:'M12 19l-6-6q-3-7 6-4 9-3 6 4Z'
};
function runeIcon(rune){
 const rarity=rune?.rarity??0,color=tooltipRarity[rarity];
 const pips=Array.from({length:rarity+1},(_,i)=>'<circle cx="'+(12+(i-rarity/2)*2.6)+'" cy="21" r=".7"/>').join('');
 return '<svg class="rune-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1l8 5 2 8-4 6H6l-4-6 2-8Z" fill="'+color+'26" stroke="'+color+'"/>'+
  '<path d="'+(runeGlyphs[rune?.family]||runeGlyphs.ritual)+'" fill="none" stroke="'+color+'" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/><g fill="'+color+'">'+pips+'</g></svg>';
}
function stock66(){const c=data.character;return '<div class="stock19-grid">'+(bagTab66==='mat'?Object.entries(c.materials).filter(([,n])=>n>0).map(([key,n])=>{
 const {name,src,grade}=materialInfo(key,c);
 return '<article class="stock19-slot material-slot rarity61-'+(Number.isInteger(grade)?grade:0)+'"'+materialTarget(key)+'>'+
  (src?'<img src="'+esc(src)+'" alt="">':'<span aria-hidden="true">◆</span>')+
  '<span class="stock19-name">'+esc(name)+'</span><small>'+esc(rar[grade]||'Especial')+' · ×'+nf(n)+'</small></article>';
}).join(''):Object.entries(c.runeStock).filter(([,n])=>n>0).map(([key,n])=>{
 const rune=c.runeCatalog[key];
 return '<article class="stock19-slot material-slot rarity61-'+(rune?.rarity??0)+'" tabindex="0" data-rune-tip="'+esc(key)+'">'+
  runeIcon(rune)+'<span class="stock19-name">'+esc(rune?.name||key)+'</span><small>×'+nf(n)+'</small></article>';
}).join(''))+'</div>';}
function inventory66(){return bagTab66==='equip'?inventory():'<div id="content-bag" class="bag71 bag71-stock">'+stock66()+'</div>';}
function inventoryHall66(){
 const fill=Math.min(100,(data.items?.length||0)/120*100);
 const meta='<div class="bag71-cap forge75-mastery-inline" title="Ocupação da mochila"><span class="px-chip px-mono">'+nf(data.items?.length||0)+'/120</span>'+
  '<div class="bag43-meter" aria-hidden="true"><i data-stock-width="'+fill+'%"></i></div></div>'+hallMetaGold75(data.character);
 return hallShell75({
  id:'bag',meta,
  tabs:[{id:'equip',label:'Equipamentos',ico:'⚔',hint:'Peças na mochila'},{id:'mat',label:'Materiais',ico:'◆',hint:'Recursos de ofício'},{id:'rune',label:'Runas',ico:'◇',hint:'Runas acumuladas'}],
  tab:bagTab66,tabAttr:'data-bagtab66',
  body:inventory66()+'<details class="extra64 forge75-block"><summary>Filtros de loot e perfis</summary>'+lootPanel()+'</details>'
 });
}
function analyzerDamage(a){
 return a?.damageSources?Object.values(a.damageSources).reduce((sum,damage)=>sum+damage,0):a?.damage||0;
}
function analyzerDamageSources(a){
 const sources=Object.entries(a?.damageSources||{}).sort((x,y)=>y[1]-x[1]);
 const total=sources.reduce((sum,[,damage])=>sum+damage,0)||1;
 const minion=a?.damageSources?.Lacaios||0;
 return '<section class="an44-section"><h3>Fontes de dano</h3>'+
  (minion?'<p class="an44-note">Lacaios · '+nf(minion)+' ('+nf(Math.round(minion*100/total))+'% do DPS da sessão)</p>':'')+
  (sources.map(([name,damage])=>'<div class="an44-source"><div><span>'+esc(name)+'</span><b>'+nf(damage)+
   ' · '+nf(Math.round(damage*100/total))+'%</b></div><progress aria-label="'+esc(name)+'" max="'+total+'" value="'+damage+'"></progress></div>').join('')||
   '<p class="an44-empty">Nenhum dano por fonte registrado.</p>')+'</section>';
}
function analyzerEnemies(a){
 const enemies=Object.entries(a?.enemies||{}).sort((x,y)=>y[1]-x[1]);
 return '<section class="an44-section"><h3>Inimigos derrotados</h3>'+(enemies.map(([name,count])=>'<div class="an44-row"><span>'+esc(name)+'</span><b>'+nf(count)+'</b></div>').join('')||'<p class="an44-empty">'+(a?.enemies?'Nenhum inimigo derrotado.':'Sem registros de inimigos para esta sessão.')+'</p>')+'</section>';
}
function analyzerSupplies(a,rareOnly){
 const materials=Object.entries(a.materialDrops||{}).filter(([key])=>
  !rareOnly||materialInfo(key,data.character).grade>=2
 ).map(([key,n])=>[materialLabel(key,data.character),n]);
 const catalog=data.character.runeCatalog;
 const runes=Object.entries(a.runeDrops||{}).filter(([key])=>!rareOnly||(catalog[key]?.rarity??0)>=2)
  .map(([key,n])=>[catalog[key]?.name||key,n]);
 const section=(title,rows)=>'<section class="an44-section"><h3>'+title+'</h3>'+
  (rows.map(([name,n])=>'<div class="an44-row"><span>'+esc(name)+'</span><b>'+nf(n)+'</b></div>').join('')||
   '<p class="an44-empty">Sem registros nesta lista.</p>')+'</section>';
 return section('Materiais encontrados',materials)+section('Runas encontradas',runes);
}
function analyzerLoot(a,rareOnly){
 if(!a?.drops)return '<p class="an44-empty">Sem registros de saque para esta sessão.</p>';
 const row=d=>'<div class="an44-row"><span><b>'+esc(d.name)+'</b><br>'+esc(rar[d.rarity])+' · '+esc(slots[d.slot]||d.slot)+' · Nv. '+nf(d.level)+'</span><b>'+nf(d.value)+' ◈</b></div>';
 const drops=rareOnly?a.drops.filter(d=>d.rarity>=2):a.drops;
 return '<section class="an44-section"><h3>Equipamentos por raridade</h3>'+a.rarities.map((count,i)=>'<div class="an44-row"><span>'+rar[i]+'</span><b>'+nf(count)+'</b></div>').join('')+(a.bestDrop?'<h3>Melhor saque</h3>'+row(a.bestDrop):'')+'</section><section class="an44-section"><h3>Saque recente</h3><p class="an44-note">Últimos 60 equipamentos · Valor estimado de venda ao mercador</p>'+(drops.map(row).join('')||'<p class="an44-empty">Nenhum equipamento nesta lista.</p>')+'</section>'+analyzerSupplies(a,rareOnly);
}
function analyzer66(){
 const c=data.character,a=c.analyzer||c.history[0],active=!!c.analyzer;
 const sellable=a?.sellableValue??a?.itemValue,gross=(a?.gold||0)+(sellable||0),cost=a?.consumableCost||0;
 const complete=a?.itemValue!==undefined&&a?.consumableCost!==undefined;
 const fmt=n=>nf(Math.round(n||0)),sec=Math.max(1,a?.seconds||1);
 const time=n=>[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(Math.floor(v)).padStart(2,'0')).join(':');
 const modeLabel={hunt:'Caçada',dungeon:'Dungeon',boss:'Boss',train:'Treino',gather:'Coleta',trial:'Prova'}[a?.mode]||(a?.reason||'Sessão');
 const status=active?(c.activity?.paused?'Pausada':'Ativa'):a?'Encerrada':'Sem sessão';
 const card=(n,v,tone='',hint='')=>'<article class="an44-metric '+tone+'"'+(hint?' title="'+esc(hint)+'"':'')+'><small>'+n+'</small><b>'+v+'</b></article>';
 const profit=complete?gross-cost:null;
 const tabs=[['summary','Resumo'],['combat','Combate'],['history','Histórico'],['loot','Saque'],['rare','Raros+']];
 const summary=
  '<div class="an71-highlight">'+
   card('Lucro estimado',profit==null?'—':fmt(profit),'gold44','Ouro bruto + venda do saque − consumíveis')+
   card('Lucro/h',profit==null?'—':fmt(profit*3600/sec),'gold44')+
   card('XP/h',fmt((a?.xp||0)*3600/sec),'xp44')+
  '</div>'+
  '<div class="an44-grid an71-grid">'+
   card('Experiência',fmt(a?.xp),'xp44')+
   card('Ouro bruto',fmt(a?.gold),'gold44')+
   card('Abates',fmt(a?.kills),'green44')+
   card('Abates/h',a?.seconds?fmt(a.kills*3600/sec):'—','green44')+
   card('Equipamentos',fmt(a?.items),'blue44')+
   card('Itens/h',a?.seconds?fmt(a.items*3600/sec):'—','blue44')+
   card('Venda do saque',sellable===undefined?'—':fmt(sellable),'gold44')+
   (a?.sellableValue!==undefined?card('Valor runas',fmt(a.itemValue-a.sellableValue),'blue44','Diferença entre valor total e venda NPC'):'')+
   card('Saque estimado',complete?fmt(gross):'—','gold44')+
   card('Custo poções',complete?fmt(cost):'—','gold44')+
   card('Consumíveis',a?.consumablesUsed===undefined?'—':fmt(a.consumablesUsed),'blue44')+
   card('Poções achadas',a?.potionsFound===undefined?'—':fmt(a.potionsFound),'green44')+
  '</div>'+
  '<p class="an44-note an71-foot">Duração '+time(a?.seconds||0)+(a?.offlineSeconds?' · Offline '+time(a.offlineSeconds):'')+(a?.kills?' · '+fmt((a.seconds||0)/Math.max(1,a.kills))+' s/abate':'')+'</p>';
 const hits=a?.hits||0,critRate=hits?Math.round((a.crits||0)*100/hits):null,castRate=hits?Math.round((a.casts||0)*100/hits):null;
 const prior=c.history.filter(h=>h&&h.seconds>0).slice(0,5);
 const avg=(pick)=>{
  if(!prior.length)return null;
  const vals=prior.map(pick).filter(n=>Number.isFinite(n));
  return vals.length?vals.reduce((x,y)=>x+y,0)/vals.length:null;
 };
 const dpsNow=a?.seconds?analyzerDamage(a)/sec:null;
 const dpsAvg=avg(h=>analyzerDamage(h)/Math.max(1,h.seconds));
 const ttkNow=a?.kills?a.seconds/a.kills:null;
 const ttkAvg=avg(h=>h.kills?h.seconds/h.kills:null);
 const xpHNow=a?.seconds?(a.xp||0)*3600/sec:null;
 const xpHAvg=avg(h=>h.seconds?(h.xp||0)*3600/Math.max(1,h.seconds):null);
 const delta=(now,base,unit='')=>{
  if(now==null||base==null||!base)return '';
  const pct=Math.round((now-base)*100/base);
  const sign=pct>0?'+': '';
  return ' · vs média '+sign+pct+'%'+unit;
 };
 const compare=prior.length?'<section class="an44-section an71-compare"><h3>Esta sessão vs média das '+prior.length+' últimas</h3><div class="an44-grid an71-grid">'+
  card('DPS',dpsNow==null?'—':fmt(dpsNow)+(delta(dpsNow,dpsAvg)||''),'red44')+
  card('s/abate',ttkNow==null?'—':fmt(ttkNow)+(delta(ttkNow,ttkAvg)||''),'xp44','Menor é melhor')+
  card('XP/h',xpHNow==null?'—':fmt(xpHNow)+(delta(xpHNow,xpHAvg)||''),'xp44')+
  card('Crítico %',critRate==null?'—':critRate+'%'+(delta(critRate,avg(h=>{const n=h.hits||0;return n?(h.crits||0)*100/n:null}))||''),'red44')+
  '</div><p class="an44-note">Comparativo usa até 5 sessões arquivadas do histórico.</p></section>':'';
 const combat=
  compare+
  '<div class="an44-grid an71-grid">'+
   card('DPS',a?.seconds?fmt(analyzerDamage(a)/sec):'—','red44')+
   card('Dano causado',fmt(analyzerDamage(a)),'blue44')+
   card('Dano recebido',a?.damageTaken===undefined?'—':fmt(a.damageTaken),'red44')+
   card('Recebido/s',a?.seconds&&a.damageTaken!==undefined?fmt(a.damageTaken/sec):'—','red44')+
   card('Perda líquida PV',fmt(a?.received),'red44')+
   card('Tempo/abate',a?.kills?fmt(a.seconds/a.kills)+' s':'—','xp44')+
   card('Derrotas',a?.deaths===undefined?'—':fmt(a.deaths),'red44')+
   card('Procs',fmt(a?.procs),'blue44')+
   card('Crítico',critRate==null?'—':critRate+'%','red44','Acertos críticos / hits')+
   card('Skills',castRate==null?'—':castRate+'%','blue44','Habilidades / hits')+
   card('Combos',a?.combos===undefined?'—':fmt(a.combos),'xp44')+
   card('Status aplicados',a?.statusApps===undefined?'—':fmt(a.statusApps),'green44')+
   card('Energia cheia',a?.energyReady===undefined?'—':fmt(a.energyReady)+' t','blue44','Ticks com recurso em 100')+
   card('Party assist',a?.partyAssist===undefined?'—':fmt(a.partyAssist),'gold44')+
  '</div>'+analyzerDamageSources(a)+analyzerEnemies(a);
 return '<div id="content-analyzer" class="analyzer71">'+
  '<header class="an44-header an71-head"><div><small>ANALYZER · '+esc(modeLabel)+'</small><h2>'+esc(a?regions[a.z]:'Vespera')+'</h2>'+
  '<span class="an71-status'+(active?' is-live':'')+'">'+esc(status)+'</span></div>'+
  '<div class="an44-clock"><strong>'+time(a?.seconds||0)+'</strong><small>Offline '+time(a?.offlineSeconds||0)+'</small></div></header>'+
  (active?'<div class="an71-toolbar"><button type="button" class="secondary" data-act="resetAnalyzer" '+(c.catchupSeconds?'disabled':'')+'>Nova medição</button></div>':'')+
  '<nav class="an44-nav an71-nav">'+tabs.map(([k,n])=>'<button class="secondary" data-analyzer66="'+k+'" aria-pressed="'+(analyzerTab66===k)+'">'+n+'</button>').join('')+'</nav>'+
  (analyzerTab66==='history'?analysisPanel():['loot','rare'].includes(analyzerTab66)?analyzerLoot(a,analyzerTab66==='rare'):analyzerTab66==='combat'?combat:summary)+
 '</div>';
}

function paintAnalyzer66(force=false){
 const win=windows65.get('analyzer');
 if(!win||win.hidden||!data?.character)return;
 const panel=win.querySelector('.panel65'),body=win.querySelector('.window-body'),html=analyzer66();
 if(!force&&panel.dataset.analyzerHtml===html&&panel.firstElementChild)return;
 const selection=getSelection();
 if(!force&&selection&&!selection.isCollapsed&&panel.contains(selection.anchorNode))return;
 const focus=document.activeElement,inside=focus&&panel.contains(focus)&&focus!==panel,
  field=inside&&focus.matches('input,select,textarea'),
  selector=inside&&!field?(focus.dataset.analyzer66?'[data-analyzer66="'+focus.dataset.analyzer66+'"]':focus.dataset.act?'[data-act="'+focus.dataset.act+'"]':''):'';
 if(field&&!force)return;
 const panelTop=panel.scrollTop,bodyTop=body?body.scrollTop:0;
 panel.innerHTML=html;panel.dataset.analyzerHtml=html;
 panel.scrollTop=panelTop;if(body)body.scrollTop=bodyTop;
 if(selector)panel.querySelector(selector)?.focus({preventScroll:true});
}
let previousQuickMarkup='';
function canEditRotation(c){return !c.activity||['hunt','dungeon','boss'].includes(c.activity.mode);}
function potionHudKey(c,kind){
 const configured=c.autoPotion[kind+'Key']||kind+'1';
 return c.potions[configured]>0?configured:([1,2,3].map(n=>kind+n).find(id=>c.potions[id]>0)||configured);
}
function potionHudLabel(c,key,kind){
 const catalog=c.potionsCatalog?.[key]?.name;
 if(catalog)return catalog.replace(/^Poção de /,'');
 return (kind==='hp'?'Vida':'Mana')+({1:' menor',2:'',3:' superior'}[key.slice(-1)]||'');
}
function potionGradeMark(key){return ({1:'I',2:'II',3:'III'}[String(key).slice(-1)]||'?');}
function potionHudChip(c,kind){
 const preferred=c.autoPotion[kind+'Key']||kind+'1';
 const key=potionHudKey(c,kind),count=c.potions[key]||0,preferredCount=c.potions[preferred]||0;
 const cd=c.potionCD[kind]||0,auto=c.autoPotion[kind],fullName=c.potionsCatalog?.[preferred]?.name||potionHudLabel(c,preferred,kind);
 const stock=preferredCount||count;
 const grades=[1,2,3].map(n=>{
  const id=kind+n,gStock=c.potions[id]||0,on=preferred===id;
  return '<button type="button" class="c22-grade'+(on?' is-on':'')+(gStock?'':' is-empty')+'" data-potion-set="'+esc(id)+'" data-potion-kind="'+kind+'" title="'+esc((c.potionsCatalog?.[id]?.name||id)+' · ×'+nf(gStock))+'" aria-pressed="'+on+'" aria-label="Grau '+n+' · '+nf(gStock)+' em estoque"><span>'+potionGradeMark(id)+'</span></button>';
 }).join('');
 return '<span class="c22-potion-group c22-pot-slot">'+
  '<button type="button" class="c22-potion c22-pot-icon c22-'+kind+(cd?' is-recharging':'')+(auto?' has-auto':'')+(!stock?' is-empty':'')+'" data-potion-tip="'+esc(key)+'" data-quick61="'+esc(key)+'" data-potion-kind="'+kind+'" title="'+esc(fullName+' · '+potionGradeMark(preferred)+(auto?' · Auto '+auto+'%':'')+(key!==preferred?' · reserva '+potionGradeMark(key):'')+' · graus abaixo')+'" aria-label="'+esc(fullName+' · ×'+stock+(auto?' · Auto '+auto+'%':''))+'" '+(!count||cd?'disabled':'')+'>'+
   '<span class="c22-pot-well" aria-hidden="true">'+potionIcon(preferred,{kind})+'</span>'+
   '<b class="potion-count">'+nf(stock)+'</b>'+
   (auto?'<small class="potion-auto"><i></i>'+auto+'%</small>':'')+
   potionRecharge(c,kind)+
  '</button>'+
  '<span class="c22-grades" role="group" aria-label="Grau da poção de '+(kind==='hp'?'vida':'mana')+'">'+grades+'</span>'+
 '</span>';
}
function journey61(c){const mode=journeyMode61,z=journeyZone61,level=mode==='gather'?c.prof[journeyProf61].level:c.level,needs=mode==='gather'?c.gatherGates[z]:1+10*z+({hunt:0,dungeon:4,boss:7}[mode]||0),active=!!c.activity,paused=!!c.activity?.paused;document.body.classList.toggle('activity-paused',paused);const el=$('journey61'),signature=JSON.stringify([mode,z,journeyProf61,level,active,paused,c.catchupSeconds>0]);if(el.dataset.signature!==signature){el.dataset.signature=signature;el.innerHTML=atlas66(c,mode,z,level,needs,active);}const quick=$('quick61');const combatHUD=$('combatHUD22');if(combatHUD){combatHUD.classList.toggle('is-paused',paused);combatHUD.dataset.activityMode=c.activity?.mode||'';}
 const metaChip=metaHudChip(c);
 const metaHost=$('c22-meta');
 if(metaHost&&metaHost._html!==metaChip){metaHost.innerHTML=metaChip;metaHost._html=metaChip;metaHost.hidden=!metaChip;}
 const ret=$('loc-return93');
 if(ret){ret.hidden=!active;ret.disabled=!!c.catchupSeconds||!active;ret.classList.toggle('is-active',active&&!c.catchupSeconds);}
 const quickMarkup='<span class="c22-pot-rail" role="group" aria-label="Poções">'+['hp','mp'].map(kind=>potionHudChip(c,kind)).join('')+'</span>';
 if(quick&&previousQuickMarkup!==quickMarkup){previousQuickMarkup=quickMarkup;quick.innerHTML=quickMarkup;}
}
const heroStatuses={bleed:['Sangramento','bleed'],poison:['Veneno','poison'],burn:['Queimadura','fire'],
 slow:['Lentidão','slow'],freeze:['Congelamento','ice'],stun:['Atordoamento','shock'],expose:['Exposição','dark'],shock:['Choque','shock']};
function renderActiveEffects(c){
 const effects=[];
 for(const [id,seconds] of Object.entries(c.elixirs||{})){
  const elixir=c.potionsCatalog?.[id];
  if(elixir&&seconds>0)effects.push({name:elixir.name,icon:elixir.kind==='loot'?'bag':'attr',seconds});
 }
 for(const path of c.talentTree||[])for(const talent of path.nodes){
  const buff=c.buffs?.[talent.id];
  if(buff?.left>0&&talent.skill)effects.push({name:talent.name,icon:talent.skill.element,seconds:buff.left});
 }
 if(c.guard>0)effects.push({name:'Guarda',icon:'guard',seconds:c.guard});
 for(const [id,status] of Object.entries(c.activity?.heroEffects||{})){
  const info=heroStatuses[id];
  if(info&&status.left>0)effects.push({name:info[0],icon:info[1],seconds:status.left,harmful:true});
 }
 const bar=$('buffbar11');
 bar.hidden=!effects.length;
 bar.innerHTML=effects.map(({name,icon,seconds,harmful})=>'<span class="buff11'+(harmful?' harmful':'')+'">'+
  skillIcon63(icon,harmful?'#efabb0':'#e0bf80')+'<span>'+esc(name)+'</span><b>'+Math.ceil(seconds)+' s</b></span>').join('');
}
function dungeonProgress(a){
 if(a?.mode!=='dungeon')return '';
 const diff=difficultyNames71[a.difficulty||0]||'Normal';
 const room=a.wave===4?'Câmara do chefe':'Câmara '+a.wave+'/3 · '+(a.floorKills??0)+'/3 elites';
 return (a.tower?'Torre · andar '+a.floor+' · ':'')+diff+' · '+room;
}
function renderDomainHud(c){
 const a=c.activity;
 const host=document.querySelector('.loc-card93-body')||document.getElementById('world52-top');
 if(!host)return;
 let el=document.getElementById('domainHud93');
 if(!el){
  el=document.createElement('button');
  el.type='button';
  el.id='domainHud93';
  el.className='domainHud93';
  el.dataset.open65='bestiary';
  host.append(el);
 }
 if(!a||!['hunt','dungeon','boss'].includes(a.mode)||!c.bestiaryState){el.hidden=true;el.textContent='';return;}
 const region=c.bestiaryState.regions?.[a.z];
 if(!region){el.hidden=true;return;}
 const pct=Math.min(100,Math.floor((region.registered||0)*100/Math.max(1,region.total||6)));
 const bonus=region.domain?(region.damageBonus||1.2):0;
 const key=a.creatureKey||(a.mode==='boss'?'boss:'+a.z:(a.z+':'+((a.index??0))));
 const kills=c.bestiary?.[key]||0;
 const miles=c.bestiaryState.milestones||[1,50,250,1000,3000,7000];
 const next=miles.find(m=>kills<m);
 const tip=region.domain
  ?('Domínio ativo · +'+bonus+'% dano nesta região'+(next?' · próximo marco da ficha: '+next+' abates ('+kills+' agora)':''))
  :(pct+'% do domínio · '+region.registered+'/'+region.total+' fichas'+(next?' · próximo marco: '+next+' abates ('+kills+')':' · complete as fichas para +1,2% dano'));
 el.hidden=false;
 el.title=tip;
 el.classList.toggle('is-domain',!!region.domain);
 el.innerHTML=region.domain
  ?('<b>Domínio</b><span>+'+bonus+'%</span>')
  :('<b>Domínio</b><span>'+pct+'%</span><small>'+region.registered+'/'+region.total+'</small>');
}
function hud52(c){journey61(c);const a=c.activity,progress=document.getElementById("dungeon-progress66");if(progress)progress.textContent=a?.z===dungeonZone66?dungeonProgress(a):"";$('world52-location').textContent=a?.mode==='train'?'Vespera · Treinamento':a?regions[a.z]+(a.mode==='dungeon'?' · '+dungeonProgress(a):''):'Vespera · Cidade';
{const locCard=document.querySelector('.loc-card93-body');if(locCard){let chip=document.getElementById('loc-title93');if(!chip){chip=document.createElement('small');chip.id='loc-title93';chip.className='loc-title93';locCard.append(chip);}const t=(!a&&c.activeTitle?.name)?c.activeTitle.name:'';chip.hidden=!t;chip.textContent=t;chip.title=t?'Título equipado':'';}}renderDomainHud(c);for(const [id,val,max] of [['hp52',c.hp,c.stats.hp],['mp52',c.mana,c.stats.mana],['energy52',c.energy,100]]){$(id).max=Math.max(1,max);$(id).value=Math.max(0,val||0);$(id+'-text').textContent=nf(Math.floor(val||0))+' / '+nf(max);const liquid=$(id+'-liquid');if(liquid){const pct=100*Math.max(0,Math.min(1,(val||0)/Math.max(1,max)));liquid.style.setProperty('--fill',pct+'%');liquid.style.width=pct+'%';liquid.style.height='100%';liquid.classList.toggle('is-empty',pct<=0);}if(id==='energy52'){const wrap=document.querySelector('.c22-energy');if(wrap){const ready=(val||0)>=100;wrap.classList.toggle('is-ready',ready);wrap.title=ready?'Recurso pronto · próximo acerto pode fortalecer':'Recurso de vocação';}}}
 const nextCast=c.nextCast;let nextEl=document.getElementById('c22-next-cast');const deck=document.querySelector('.c22-deck');if(deck){if(!nextEl){nextEl=document.createElement('small');nextEl.id='c22-next-cast';nextEl.className='c22-next-cast';deck.prepend(nextEl);}if(a&&nextCast){nextEl.hidden=false;nextEl.textContent='Próx. · '+nextCast.name;}else nextEl.hidden=true;}const target=$('target60');target.hidden=!a?.enemy;const appearance=c.enemyAppearance,affixes=appearance?.affixes||[];
 target.classList.toggle('target-affixed',affixes.length>0);
 target.style.setProperty('--target-rarity',affixes.length?tooltipRarity[appearance.rarity]:'');
 if(a?.enemy){$('target60-name').textContent=appearance?.name||a.enemy.name;$('target60-effects').title=affixes.map(({name,bonus})=>name+': '+bonus).join('\n');$('target60-hp').max=a.enemy.hp;$('target60-hp').value=Math.max(0,a.enemyHp);$('target60-hp-text').textContent=nf(Math.ceil(a.enemyHp))+' / '+nf(a.enemy.hp)+' PV';$('target60-effects').textContent=[...affixes.map(affix=>affix.name),...Object.keys(a.effects||{}).map(k=>({bleed:'Sangramento',poison:'Veneno',burn:'Queimadura',slow:'Lentidão',freeze:'Congelamento',stun:'Atordoamento',expose:'Exposição',shock:'Choque'}[k]||k)),a.warning?'⚠ '+a.warning+((a.telegraph??a.warningLeft)>0?' · '+((a.telegraph??a.warningLeft)):'') :null,a.pack&&a.packHp>0?'🐺 Matilha '+nf(Math.ceil(a.packHp))+'/'+nf(a.pack.hp||a.packHp)+' PV':(c.lastDefeat?.packPromote?'🐺 Matilha · restante':null),a.bossAdds?.length?'Aliados '+a.bossAdds.length:null].filter(Boolean).join(' · ');}$('xp60').max=Math.max(1,c.xpNeed);$('xp60').value=Math.max(0,c.xp);$('xp60-text').textContent=nf(c.xp)+' / '+nf(c.xpNeed)+' XP';
 const resName=({war:'ÍMPETO',ranger:'FOCO',mage:'ÉTER',cleric:'DEVOÇÃO',necro:'ALMAS'})[c.cls]||'RECURSO';
 $('energy52-label').textContent=resName;
 const resMark=$('c22-res-mark');
 if(resMark){const glyph=({war:'⚔',ranger:'◎',mage:'✦',cleric:'✚',necro:'☠'})[c.cls]||'◆';resMark.textContent=glyph;resMark.title=resName;}
 const castName=c.lastCast||'',skills=(c.rotation===null?c.talentTree.flatMap(p=>p.nodes).filter(n=>n.active&&n.rank):c.rotation.map(id=>c.talentTree.flatMap(p=>p.nodes).find(n=>n.id===id&&n.active&&n.rank)).filter(Boolean));
 $('skill52').innerHTML=skills.map(n=>{const cd=c.cooldowns[n.id]||0,casting=!!castName&&castName===n.name,low=c.mana<c.stats.mana*.35,cost=low?n.skill.lowManaCost??n.skill.mana:n.skill.mana;return '<span tabindex="0" class="skill52-slot c22-slot'+(casting?' is-casting':'')+(cd?' is-cd':'')+(c.mana<cost?' dim':'')+'" data-hud-skill="'+esc(n.id)+'" aria-label="'+esc(n.name+' · '+talentText61(n)+(casting?' · em uso':''))+'">'+abilityIcon(n)+'<small>'+(cd?cd+' s':cost+' PM')+'</small></span>';}).join('')||'<small>Aprenda habilidades nos talentos.</small>';
 renderSessionGoals(c);
}
$('sound52').onclick=()=>window.eldoria52Scene?.toggle();
function activityText(c){if(c.activity?.mode==='train')return (c.activity.paused?'Pausado · ':'')+'Treinamento · maestria '+c.skill+'/100';return c.activity?(c.activity.paused?'Pausado':'Ativo')+' · '+esc(regions[c.activity.z])+(c.activity.mode==='dungeon'?' · '+dungeonProgress(c.activity):''):'Em Vespera';}
function enemyHTML(c){
 const a=c.activity,e=c.enemyAppearance;
 if(!a?.enemy)return '';
 const affixes=e?.affixes||[];
 const border=affixes.length?' class="target-affixed rarity61-'+e.rarity+'"':'';
 return '<article'+border+'><b>'+esc(e?.name||a.enemy.name)+'</b>'+
  '<p>'+nf(a.enemyHp)+' / '+nf(a.enemy.hp)+' PV</p><progress max="'+a.enemy.hp+'" value="'+a.enemyHp+'"></progress>'+
  (affixes.length?'<small class="affix59">'+esc(rar[e.rarity])+' · '+affixes.length+(affixes.length===1?' afixo':' afixos')+'</small>'+
   '<ul class="enemy-affixes">'+affixes.map(({name,bonus})=>'<li><strong>'+esc(name)+'</strong> · '+esc(bonus)+'</li>').join('')+'</ul>':'')+
  ((a.mode==='boss'||a.mode==='dungeon'&&a.wave===4)?'<small>Fase '+((a.phase||0)+1)+'/4</small>':'')+
  (a.warning?'<p class="warning59">⚠ '+esc(a.warning)+' iminente</p>':'')+
  (a.lastCombo?'<p class="affix59">'+esc(a.lastCombo)+'</p>':'')+'</article>';
}
function play(){const c=data.character;return '<section><h2>Atividade</h2><p id="live-event">'+esc(c.lastEvent)+'</p><p id="live-activity">'+activityText(c)+'</p><div id="live-enemy">'+enemyHTML(c)+'</div><p id="live-cast">'+esc(c.lastCast||'')+'</p><form id="activity"><label>Atividade<select name="mode"><option value="hunt">Caçada</option><option value="dungeon">Dungeon</option><option value="boss">Boss</option><option value="gather">Coleta</option><option value="train">Treinamento (Vespera, região 1)</option></select></label><label>Profissão<select name="prof">'+options(prof)+'</select></label><label>Região<select name="zone">'+options(regions.map((x,i)=>x+' · Nv. '+(1+10*i)))+'</select></label><div class="row"><button>Iniciar</button><button type="button" data-act="stop">Parar</button></div></form></section>';}
function professionProgress(){
 const c=data.character,names={mining:['Veio profundo','Lapidação'],wood:['Corte seletivo','Resinas antigas'],herb:['Colheita cuidadosa','Botânica ritual']};
 const freeTotal=Object.keys(c.prof).reduce((sum,k)=>{
  const p=c.prof[k],st=c.professionState?.[k];
  return sum+(st?.free??(p.level-1-Object.values(p.talents).reduce((a,b)=>a+b,0)));
 },0);
 return '<div class="prof72-talents">'+
  '<section class="forge75-block">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">✦</span>'+
    '<div><b>Talentos de ofício</b><small>Pontos, ferramenta e especialização por profissão</small></div>'+
    '<span class="px-chip'+(freeTotal>0?' is-free':'')+' px-mono" title="Pontos livres somados">'+nf(freeTotal)+' pts livres</span></header>'+
   '<p class="muted">Invista pontos, aprimore a ferramenta e escolha uma especialização. Progresso autoritativo no servidor.</p>'+
  '</section>'+
  Object.entries(c.prof).map(([k,p])=>{
   const pts=c.professionState?.[k]?.free??(p.level-1-Object.values(p.talents).reduce((a,b)=>a+b,0));
   const btn=(a,id,name,disabled)=>'<button type="button" data-act="'+a+'" data-prof="'+k+'" data-id="'+id+'" '+(disabled||c.activity?'disabled':'')+'>'+name+'</button>';
   return '<details class="talentpath"'+(pts>0?' open':'')+'>'+
    '<summary><span class="talentpath-ico" aria-hidden="true">▸</span><span>'+esc(prof[k])+' · Nv. '+p.level+' · '+pts+' pontos</span></summary>'+
    '<p>Coleta a cada '+(6-(p.talents.speed||0))+' s · Ferramenta +'+p.tool+'/3</p>'+
    Object.entries(c.professionTalents).map(([id,n])=>
     '<article><b>'+esc(n.name)+' '+(p.talents[id]||0)+'/'+n.max+'</b><p>'+esc(n.desc)+'</p>'+
     btn('professionTalent',id,'Investir',pts<=0||p.level<n.level||(p.talents[id]||0)>=n.max)+'</article>'
    ).join('')+
    '<article><b>Ferramenta +'+p.tool+'/3</b><p>+8 p.p. de chance de recurso comum por grau. 100 ouro e 5 minérios comuns.</p>'+
     btn('professionTool','tool','Aprimorar',p.tool>=3||c.gold<100||(c.materials['mining:0:0']||0)<5)+'</article>'+
    '<article><b>Especialização · Nv.15/40</b><p>Rendimento adicional ou melhoria de raridades. Troca: '+(120+p.level*8)+' ouro.</p>'+
     ['yield','quality'].map((id,i)=>btn('professionSpec',id,names[k][i]+(p.spec===id?' ✓':''),p.level<15||p.spec===id)).join('')+
    '</article>'+
    '<p>Chances: '+c.professionOdds[k].map((n,i)=>rar[i]+' '+n.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%').join(' · ')+'</p>'+
   '</details>';
  }).join('')+
 '</div>';
}
function grimoire(){const c=data.character;if(c.cls!=='necro')return '';return '<section class="forge75-block necro95-grimoire"><header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">☠</span><div><b>Grimório de invocações</b><small>Papéis com IA própria — escolha na cidade</small></div></header><p class="muted">Sentinela guarda, arqueiro mantém distância, arauto flanqueia e aplica lentidão.</p>'+Array.from({length:c.subclass===0?2:1},(_,i)=>'<article class="necro95-slot"><b>Invocação '+(i+1)+'</b><div class="necro95-roles">'+Object.entries(c.servantRoles).map(([k,r])=>'<button data-act="servantRole" data-id="'+k+'" data-index="'+i+'" title="'+esc(r.desc||r.name)+'" '+(c.activity||c.servantChoices[i]===k?'disabled':'')+'><b>'+esc(r.name)+'</b><small>'+esc(r.desc||'')+'</small></button>').join('')+'</div></article>').join('')+'</section>';}
function oathsPanel(){
 const c=data.character;
 const ranks=c.oathCatalog.length?c.oathCatalog:[{level:30,z:2,available:false,selected:null},{level:60,z:5,available:false,selected:null},{level:90,z:8,available:false,selected:null}];
 const labels=['Disciplina','Doutrina','Domínio'];
 const trail='<ol class="sub71-ranks" aria-label="Progressão de juramentos">'+ranks.map((t,i)=>{
  const state=t.selected!=null?'done':t.available?'open':'locked';
  return '<li class="'+state+'"><span>'+(i+1)+'</span><div><b>'+labels[i]+'</b><small>Nv. '+t.level+(t.selected!=null?' · escolhido':'')+'</small></div></li>';
 }).join('')+'</ol>';
 return '<section class="sub71-oaths"><h3>Juramentos da subclasse</h3>'+trail+
  '<p>Golpes fortalecidos: '+nf(c.energyProcs)+'</p><p>Uso do recurso exclusivo</p><div class="row">'+
  [['auto','Sempre'],['boss','Chefes'],['hurt','PV abaixo de 65%']].map(([k,n])=>'<button data-act="energyProfile" data-id="'+k+'" '+(c.energyProfile===k?'disabled':'')+'>'+n+'</button>').join('')+
  '</div>'+(c.oathCatalog.length?c.oathCatalog.map((t,i)=>'<article><b>'+labels[i]+'</b><p>Nv. '+t.level+' · Dungeon e chefe de '+esc(regions[t.z])+'</p>'+t.choices.map((n,j)=>'<p><b>'+esc(n.name)+'</b> · '+esc(n.desc)+'</p><button data-act="oath" data-index="'+i+'" data-choice="'+j+'" data-id="'+i+'" '+(!t.available||c.activity||t.selected===j?'disabled':'')+'>'+(t.selected===j?'Selecionado':t.selected===null?'Escolher':'Trocar · '+t.cost+' ◈')+'</button>').join('')+'</article>').join(''):'<p>Conclua a provação da subclasse para liberar Disciplina → Doutrina → Domínio.</p>')+'</section>';
}
function gatheringStatus(c){
 const a=c.activity,cycle=c.gatherCycle;
 if(a?.mode!=='gather'||!cycle)return '';
 const phase=a.paused?'Coleta pausada':c.catchupSeconds?'Sincronizando progresso offline':'Próxima coleta em '+Math.ceil(cycle.remaining)+' s';
 return '<article class="prof72-status" data-gather-key="'+esc([a.prof,a.z,!!a.paused].join(':'))+'">'+
  '<header class="prof72-status-head"><div><small>Coleta em andamento</small><b>'+esc(prof[a.prof])+' · '+esc(regions[a.z])+'</b></div>'+
  '<span class="prof72-status-chip'+(a.paused?' is-paused':'')+'">'+(a.paused?'Pausada':'Ativa')+'</span></header>'+
  '<p class="prof72-status-msg">'+phase+'</p>'+
  '<progress aria-label="Progresso da coleta" max="'+cycle.interval+'" value="'+(cycle.interval-cycle.remaining)+'"></progress>'+
  '<div class="prof72-status-actions"><button type="button" class="secondary" data-act="'+(a.paused?'resumeActivity':'pauseActivity')+'" '+
  (c.catchupSeconds?'disabled':'')+'>'+(a.paused?'Retomar coleta':'Pausar coleta')+'</button>'+
  '<button type="button" data-act="stop" '+(c.catchupSeconds?'disabled':'')+'>Retornar a Vespera</button></div></article>';
}
let gatherChoice={prof:'mining',zone:0};
function gatherRegions(c,kind,selected){
 return regions.map((name,z)=>{
  const level=c.gatherGates[z],locked=c.prof[kind].level<level;
  return '<option value="'+z+'" '+(locked?'disabled':z===selected?'selected':'')+'>'+esc(c.professionResources[kind][z])+' · '+esc(name)+' · Ofício Nv. '+level+'</option>';
 }).join('');
}
function gatherResourcePreview(c,kind,zone){
 const name=c.professionResources[kind][zone],img=window.eldoria52Art.materials[kind+':'+zone];
 const rows=c.professionOdds[kind].map((chance,grade)=>{
  const key=kind+':'+zone+':'+grade,stock=c.materials[key]||0;
  return '<li class="prof72-odd rarity61-'+grade+'"'+materialTarget(key)+'>'+
   '<span class="prof72-odd-name">'+rar[grade]+'</span>'+
   '<span class="prof72-odd-chance px-mono">'+chance.toLocaleString('pt-BR',{maximumFractionDigits:2})+'%</span>'+
   '<span class="prof72-odd-stock px-mono">×'+nf(stock)+'</span></li>';
 });
 return '<div class="prof72-preview">'+
  '<div class="prof72-preview-head">'+(img?'<img class="mat52" src="'+esc(img)+'" alt="" width="40" height="40">':'<span class="prof72-preview-fallback" aria-hidden="true">◆</span>')+
  '<div><b>'+esc(name)+'</b><small>+'+nf(c.gatherXP[kind][zone])+' XP por coleta base</small></div></div>'+
  '<ul class="prof72-odds" aria-label="Chances por raridade">'+rows.join('')+'</ul></div>';
}
function gatherTravel(c){
 if(c.activity)return '';
 const kind=gatherChoice.prof;
 return '<form id="gatherTravel" class="prof72-travel">'+
  '<div class="prof72-card">'+
  '<header class="prof72-card-head"><span class="prof72-card-ico" aria-hidden="true">⛏</span>'+
  '<div><b>Iniciar coleta</b><small>Escolha a profissão e a área</small></div></header>'+
  '<div class="prof72-fields">'+
  '<label class="prof72-field"><span>Profissão</span><select name="prof">'+options(prof,kind)+'</select></label>'+
  '<label class="prof72-field"><span>Área de coleta</span><select name="zone" required>'+gatherRegions(c,kind,gatherChoice.zone)+'</select></label>'+
  '</div>'+
  '<div data-gather-resources>'+gatherResourcePreview(c,kind,gatherChoice.zone)+'</div>'+
  '<button type="submit" class="prof72-cta"><span class="prof72-cta-ico" aria-hidden="true">→</span>Viajar e iniciar coleta</button>'+
  '</div></form>';
}
function professionLadder(c){
 const gates=c.gatherGates||[1,8,18,28,38,48,58,68,78,88];
 return Object.entries(c.prof).map(([kind,p])=>{
  const st=c.professionState?.[kind];
  const unlocked=gates.reduce((n,need)=>n+(p.level>=need?1:0),0);
  const curZ=Math.max(0,unlocked-1);
  const nextZ=gates.findIndex(need=>p.level<need);
  const res=(c.professionResources?.[kind]||[])[curZ]||'recurso';
  const steps=[];
  steps.push({ok:p.total>0,label:'Coletar '+res,hint:esc(regions[curZ]||('Zona '+curZ))});
  if(st){
   const toolMax=st.tool.rank>=st.tool.max;
   steps.push({ok:toolMax,label:'Ferramenta +'+st.tool.rank+'/'+st.tool.max,hint:toolMax?'Grau máximo':('Próximo · '+nf(st.tool.nextCost?.gold||0)+' ◈')});
  }
  steps.push({ok:((c.craft?.success||0)+(c.craft?.fail||0))>0||Object.values(c.tradeXP||{}).some(n=>n>0),label:'Usar na oficina',hint:'Forja · alquimia · serviços'});
  if(st){
   const nextTalent=Object.entries(st.talents||{}).find(([,tal])=>tal.unlocked&&tal.rank<tal.max)
    ||Object.entries(st.talents||{}).find(([,tal])=>!tal.unlocked);
   if(nextTalent){
    const [key,tal]=nextTalent;
    const name=c.professionTalents?.[key]?.name||key;
    steps.push({ok:tal.rank>=tal.max,label:name+' '+tal.rank+'/'+tal.max,hint:tal.unlocked?'Investir pontos':('Desbloqueia Nv. '+tal.unlockLevel)});
   }
   steps.push({ok:!!st.spec,label:'Especialização',hint:p.level>=(st.specUnlockLevel||15)?'Escolher na maestria':('Nv. '+(st.specUnlockLevel||15))});
  }
  if(nextZ>=0)steps.push({ok:false,label:'Próxima região',hint:esc(regions[nextZ])+' · Nv. ofício '+gates[nextZ]});
  else steps.push({ok:true,label:'Escada completa',hint:'Todas as regiões liberadas'});
  const next=steps.find(s=>!s.ok)||steps[steps.length-1];
  return '<article class="prof72-ladder-card" data-prof="'+esc(kind)+'">'+
   '<header><b>'+esc(prof[kind])+'</b><small>Nv. '+p.level+' · próximo: '+esc(next.label)+'</small></header>'+
   '<ol class="prof72-ladder">'+steps.map(s=>'<li class="'+(s.ok?'is-done':'')+'"><span aria-hidden="true">'+(s.ok?'✓':'○')+'</span><div><b>'+esc(s.label)+'</b><small>'+s.hint+'</small></div></li>').join('')+
   '</ol></article>';
 }).join('');
}
function professionMastery(c){
 const specNames={mining:['Veio profundo','Lapidação'],wood:['Corte seletivo','Resinas antigas'],herb:['Colheita cuidadosa','Botânica ritual']};
 const accents={mining:'#8aa0b8',wood:'#8faf6e',herb:'#7cbc9a'};
 return Object.entries(c.prof).map(([kind,p])=>{
  const max=c.gatherXpNeed[kind],complete=p.level>=100,st=c.professionState?.[kind],tone=accents[kind]||'#d7b775';
  let state='';
  if(st){
   const learned=Object.entries(st.talents||{}),cost=st.tool?.nextCost,spec=st.spec?specNames[kind]?.[st.spec==='quality'?1:0]||st.spec:null;
   const freeCls=st.free>0?' is-free':'';
   state='<div class="prof71-chips">'+
    '<span class="prof71-chip'+freeCls+'" title="Pontos de talento de ofício: '+st.used+' usados de '+st.points+'. Gaste para Eficiência, Rendimento e Perícia."><b>'+st.free+'</b> pts livres</span>'+
    '<span class="prof71-chip is-tool" title="'+(cost?'Próximo grau: '+nf(cost.gold)+' ◈ e materiais comuns':'Ferramenta no grau máximo')+'">Ferramenta <b>+'+st.tool.rank+'/'+st.tool.max+'</b></span>'+
    '<span class="prof71-chip'+(spec?' is-spec':' is-locked')+'" title="'+(spec?'Troca de especialização: '+nf(st.specChangeCost)+' ◈':'Desbloqueia no Nv. '+st.specUnlockLevel)+'">'+(spec?esc(spec):p.level>=st.specUnlockLevel?'Sem especialização':'Espec. Nv. '+st.specUnlockLevel)+'</span></div>'+
    '<div class="prof71-chips">'+learned.map(([key,t])=>{
     const tip=esc((c.professionTalents?.[key]?.desc||'')+(t.unlocked?'':' · Desbloqueia no Nv. '+t.unlockLevel));
     return '<span class="prof71-chip'+(t.unlocked?(t.rank>=t.max?' is-max':' is-rank'):' is-locked')+'" title="'+tip+'">'+esc(c.professionTalents?.[key]?.name||key)+' <b>'+t.rank+'/'+t.max+'</b>'+(t.unlocked?'':' 🔒')+'</span>';
    }).join('')+'</div>';
  }
  return '<article class="px-card prof71-card" data-prof="'+esc(kind)+'" style="--prof-tone:'+tone+'"><header class="prof71-head"><small>'+esc(prof[kind])+'</small><b>Nv. '+p.level+'<small>/100</small></b></header>'+state+
   '<progress aria-label="XP de '+esc(prof[kind])+'" max="'+max+'" value="'+(complete?max:p.xp)+'"></progress>'+
   '<footer class="prof71-foot">'+(complete?'Nível máximo':nf(p.xp)+' / '+nf(max)+' XP')+' · '+nf(p.total)+' coletados</footer></article>';
 }).join('');
}
function professions(){
 const c=data.character;
 const mats=Object.entries(c.materials).filter(([,v])=>v>0).map(([k,v])=>{
  const {name,grade,src}=materialInfo(k,c);
  return '<article class="prof71-mat rarity61-'+(Number.isInteger(grade)?grade:0)+'"'+materialTarget(k)+'>'+
   (src?'<img src="'+esc(src)+'" alt="" width="22" height="22" loading="lazy">':'<span aria-hidden="true">◆</span>')+
   '<span><b>'+esc(name)+'</b><small>'+esc(rar[grade]||'Especial')+'</small></span><strong class="px-mono">×'+nf(v)+'</strong></article>';
 }).join('')||'<p class="muted">Nenhum material em estoque.</p>';
 return '<div class="prof72">'+
  '<div class="prof72-hero-meta"><span class="px-chip">'+Object.keys(c.prof).length+' ofícios</span><p class="muted">Coleta e especializações · progresso no servidor</p></div>'+
  '<section id="gatheringStatus" class="prof72-live">'+(gatheringStatus(c)||'')+'</section>'+
  gatherTravel(c)+
  '<section class="prof72-ladder-block"><header class="prof72-section-head"><h3>Escada do ofício</h3><small class="muted">Recurso → ferramenta → oficina → talento → região</small></header>'+
  '<div class="prof72-ladder-grid">'+professionLadder(c)+'</div></section>'+
  '<section class="prof72-mastery-block"><header class="prof72-section-head"><h3>Maestria</h3><small class="muted">Nível, ferramenta e talentos</small></header>'+
  '<div id="professionMastery" class="grid px-grid prof71-grid">'+professionMastery(c)+'</div></section>'+
  '<section class="prof71-mats"><header><h3>Materiais</h3><small class="muted">Toque para detalhes</small></header><div class="prof71-mat-grid">'+mats+'</div></section>'+
  rareRecipes()+tradePanel()+gearServices()+'</div>';
}
let vaultSearch='';
function vaultPanel(){
 const c=data.character;
 const tones=['#b9bec6','#88c88f','#7aaff0','#c29ae5','#efc36e'];
 const bag=data.items.filter(i=>!i.starter&&!i.equipped&&!i.escrow);
 const vault=data.vault||[];
 const bagFree=Math.max(0,120-data.items.length);
 const vaultFree=Math.max(0,500-vault.length);
 const busy=!!c.activity;
 const card=(i,action,actionLabel)=>{
  const tone=tones[i.rarity]||'#b9bec6';
  const locked=busy||i.equipped||i.escrow||i.starter;
  const slotName=slots[i.slot]||i.slot||'Peça';
  return '<article class="vault89-card rarity61-'+i.rarity+'" style="--rar61:'+tone+'" data-vault-card>'+
   '<div class="vault89-item">'+
    '<span class="vault89-glyph">'+itemIcon(i)+'</span>'+
    '<span class="vault89-copy">'+
     '<span class="vault89-badges"><span class="vault89-rar">'+esc(rar[i.rarity])+'</span>'+
     '<span class="vault89-slot">'+esc(slotName)+'</span></span>'+
     '<b>'+(i.data?.relic!=null?'✦ ':'')+esc(i.name)+(i.data?.upgrade?' <small>+'+i.data.upgrade+'</small>':'')+'</b>'+
     '<small class="px-mono">Nv. '+i.level+' · iLvl '+nf(i.power)+(i.escrow?' · Anunciado':'')+'</small>'+
     itemDetails(i)+
    '</span>'+
    '<button type="button" class="vault89-act vault89-act-'+action+'" data-act="'+action+'" data-id="'+esc(i.id)+'" '+(locked?'disabled':'')+'>'+
     '<span class="vault89-act-ico" aria-hidden="true">'+(action==='deposit'?'↓':'↑')+'</span>'+
     '<span>'+actionLabel+'</span></button>'+
   '</div></article>';
 };
 const bagList=bag.map(i=>card(i,'deposit','Depositar')).join('')||'<p class="vault89-empty">Nenhuma peça livre na mochila.</p>';
 const vaultList=vault.map(i=>card(i,'withdraw','Retirar')).join('')||'<p class="vault89-empty">Cofre vazio — deposite peças da mochila.</p>';
 const body='<div class="vault89">'+
  '<section class="forge75-block vault89-hero">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">🏛</span>'+
    '<div><b>Cofre de Orven</b><small>Guarde equipamentos fora da mochila · progresso no servidor</small></div></header>'+
   '<p class="vault89-lead">Deposite peças livres para liberar espaço. Retire quando precisar equipar, vender ou forjar. Itens iniciais, equipados ou anunciados não entram no cofre.</p>'+
   '<div class="vault89-bulk">'+
    '<button type="button" class="secondary" data-act="depositAll" '+(busy||!bag.length||!vaultFree?'disabled':'')+'>Depositar tudo</button>'+
    '<button type="button" class="secondary" data-act="withdrawAll" '+(busy||!vault.length||!bagFree?'disabled':'')+'>Retirar tudo</button>'+
   '</div>'+
   '<div class="vault89-summary">'+
    '<div class="vault89-stat"><b class="px-mono">'+nf(bag.length)+'</b><small>Livres na mochila</small></div>'+
    '<div class="vault89-stat tone-bag"><b class="px-mono">'+nf(data.items.length)+'/120</b><small>Mochila · '+nf(bagFree)+' livres</small></div>'+
    '<div class="vault89-stat tone-vault"><b class="px-mono">'+nf(vault.length)+'/500</b><small>Cofre · '+nf(vaultFree)+' livres</small></div>'+
   '</div></section>'+
  '<section class="forge75-block vault89-tools">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">⌕</span>'+
    '<div><b>Buscar</b><small>Nome, slot ou raridade</small></div>'+
    '<output class="vault89-matches px-mono" data-vault-matches aria-live="polite"></output></header>'+
   '<label class="vault89-search"><span class="sr61">Buscar</span>'+
    '<input type="search" data-vault-search placeholder="Nome, slot ou raridade" value="'+esc(vaultSearch)+'" aria-label="Buscar"></label>'+
  '</section>'+
  '<div class="vault71-cols vault89-cols">'+
   '<section class="forge75-block vault89-col">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">1</span>'+
     '<div><b>Mochila</b><small>'+nf(data.items.length)+'/120 · '+nf(bag.length)+' depositáveis</small></div></header>'+
    '<div class="vault89-list" data-vault-list="bag">'+bagList+'</div>'+
   '</section>'+
   '<section class="forge75-block vault89-col">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">2</span>'+
     '<div><b>Depositados</b><small>'+nf(vault.length)+'/500</small></div></header>'+
    '<div class="vault89-list" data-vault-list="vault">'+vaultList+'</div>'+
   '</section>'+
  '</div>'+
  '<p class="vault89-empty" data-vault-no-results hidden>Nenhum item corresponde à busca.</p>'+
 '</div>';
 return hallShell75({
  id:'vault',title:'Orven · Depósito',
  blurb:'Guarde e retire equipamentos com segurança',
  meta:'<span class="px-chip px-mono" title="Itens no cofre">'+nf(vault.length)+'/500</span>'+hallMetaGold75(c),
  body
 });
}
function filterVault(win){
 if(!win)return;
 const normalize=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
 const terms=normalize(vaultSearch).match(/[\p{L}\p{N}]+/gu)||[];
 const cards=[...win.querySelectorAll('[data-vault-card]')];
 let shown=0;
 for(const card of cards){
  const label=[...card.querySelectorAll('.vault89-copy b,.vault89-copy small,.vault89-rar,.vault89-slot')].map(node=>node.textContent).join(' ');
  const words=normalize(label).match(/[\p{L}\p{N}]+/gu)||[];
  card.hidden=!terms.every(term=>words.some(word=>word.startsWith(term)));
  if(!card.hidden)shown++;
 }
 const matches=win.querySelector('[data-vault-matches]');
 if(matches)matches.textContent=terms.length?shown+' de '+cards.length:'';
 const empty=win.querySelector('[data-vault-no-results]');
 if(empty)empty.hidden=!terms.length||shown>0;
}
function analysisPanel(){const c=data.character,card=a=>'<article><b>'+esc(regions[a.z])+' · '+esc(a.mode)+(a.reason?' · '+esc(a.reason):'')+'</b><p>'+nf(a.seconds)+' s · '+nf(a.offlineSeconds||0)+' s offline · '+nf(a.kills)+' abates · '+nf(a.items)+' equipamentos</p><p>'+nf(a.xp)+' XP · '+nf(a.gold)+' ouro bruto · '+(a.itemValue!==undefined&&a.consumableCost!==undefined?nf(a.gold+(a.sellableValue??a.itemValue)-a.consumableCost)+' lucro estimado · ':'')+nf(a.procs)+' golpes fortalecidos</p><p>DPS registrado '+nf(Math.round(analyzerDamage(a)/Math.max(1,a.seconds)))+' · Perda líquida de PV '+nf(Math.round(a.received))+'</p></article>';return '<h3>Analisador de combate</h3>'+(c.analyzer?card(c.analyzer):'<p>Nenhuma sessão ativa.</p>')+'<h3>Últimas 20 sessões</h3>'+ (c.history.map(card).join('')||'<p>Sem histórico.</p>');}
function lootPanel(){
 const c=data.character,opts=Object.fromEntries(rar.map((n,i)=>[i,n]));
 const protectLabel=c.loot.protect>=5?'Só relíquias':rar[c.loot.protect]+'+';
 const sellLabel=c.loot.sell<0?'Desligada':('até '+rar[c.loot.sell]);
 const notifyLabel=c.loot.notify>=5?'Só relíquias':rar[c.loot.notify]+'+';
 return '<section class="loot90">'+
  '<div class="px-banner"><div><h3>Filtros de loot</h3><p>Proteção ao receber · venda automática só no retorno à cidade. Relíquias e perfis são preservados.</p></div></div>'+
  '<div class="loot90-summary" aria-label="Resumo dos filtros">'+
   '<span class="loot90-chip is-protect"><b>Protege</b> '+esc(protectLabel)+'</span>'+
   '<span class="loot90-chip is-sell"><b>Vende</b> '+esc(sellLabel)+'</span>'+
   '<span class="loot90-chip is-notify"><b>Avisa</b> '+esc(notifyLabel)+'</span>'+
  '</div>'+
  '<form id="loot58" class="loot90-form">'+
   '<label><span>Proteger a partir de</span><select name="protect">'+options({...opts,5:'Nunca (exceto relíquias)'},c.loot.protect)+'</select><small>Itens nessa raridade ou acima ficam protegidos automaticamente.</small></label>'+
   '<label><span>Vender até</span><select name="sell">'+options({'-1':'Desativado',...opts},c.loot.sell)+'</select><small>No retorno à cidade, vende automaticamente até esta raridade.</small></label>'+
   '<label><span>Destacar avisos a partir de</span><select name="notify">'+options({...opts,5:'Só relíquias'},c.loot.notify)+'</select><small>Toasts de drop ficam mais tempo para estas raridades.</small></label>'+
   '<button '+(c.activity?'disabled':'')+'>Salvar filtros</button></form>'+
  (c.lastAutoSale?'<p class="loot90-sale">Última venda automática: '+nf(c.lastAutoSale.items)+' itens · '+nf(c.lastAutoSale.gold)+' ◈</p>':'')+
  '<h3>Perfis de personagem</h3><p>Três perfis de atributos, talentos, equipamentos, rotação e poções. Redistribuição tem custo normal de reset.</p>'+
  [1,2,3].map(i=>'<article><b>Perfil '+i+' · '+(c.presets[i]?'Nv. '+c.presets[i].level:'Vazio')+'</b><div class="row">'+[['presetSave','Salvar'],['presetLoad','Restaurar'],['presetDelete','Excluir']].map(([a,n])=>'<button data-act="'+a+'" data-id="'+i+'" '+(c.activity||a!=='presetSave'&&!c.presets[i]?'disabled':'')+'>'+n+'</button>').join('')+'</div></article>').join('')+
 '</section>';
}
function rareRecipes(){
 const c=data.character,learned=Object.keys(c.recipes).filter(k=>c.recipes[k]).map(Number).sort((a,b)=>a-b);
 const first=learned[0];
 return '<section class="forge72-block"><div class="px-banner"><div><h3>Joias de chefe</h3><p>Nível automático pela região · falha devolve ouro e preserva a base.</p></div><span class="px-chip">'+learned.length+'/10</span></div>'+
  (learned.length?'<form id="rare58" class="forge72-form"><div class="forge72-selects forge72-selects-2"><label class="forge72-field"><span>Região</span><select name="zone">'+options(Object.fromEntries(learned.map(z=>[z,regions[z]])))+'</select></label><label class="forge72-field forge72-base"><span>Peça base</span><select name="baseId" '+(first>0?'required':'')+'>'+craftBaseOptions(first,'accessory')+'</select></label></div><p class="forge72-band" data-forge-band>Nível automático pela região</p><div class="forge72-quote" data-craft-quote></div><div class="forge74-actions"><label class="forge72-field forge74-qty"><span>Quantidade</span><input name="qty" type="number" min="1" max="20" value="1" inputmode="numeric"></label><button type="submit" class="forge72-cta" data-forge-cta '+(c.activity?'disabled':'')+'>Fabricar joia épica</button><button type="button" class="secondary forge74-enqueue" data-forge-enqueue '+(c.activity?'disabled':'')+'>Enfileirar</button></div></form>':'<p class="muted">Derrote chefes para descobrir receitas. Nenhuma aprendida ainda.</p>')+
  '</section>';
}
function skinningPanel(c){
 const rank=c.skinRank||0,xp=c.skinXP||0,goal=(rank+1)*50;
 return '<article class="trade72-skin"><h4>Esfolamento</h4><p>'+nf(xp)+' XP de caçada · Grau '+rank+'/6</p>'+
  '<p>'+nf(8+2*rank)+'% de chance de material comum adicional por vitória.</p>'+
  (rank<6?'<button type="button" class="secondary" data-act="trainSkinning" '+(c.activity||xp<goal?'disabled':'')+'>Especializar · '+nf(goal)+' XP</button>':'')+
  '</article>';
}
function tradePanel(){
 const c=data.character;
 const trades=[['smith','Ferraria'],['alch','Alquimia'],['enchant','Encantamento'],['jewel','Joalheria']];
 const cards=trades.map(([k,n])=>{
  const xp=c.tradeXP[k]||0,level=1+Math.floor(Math.sqrt(xp/25));
  return '<article class="trade72-card"><b>'+n+'</b><p>Nv. '+level+' · '+nf(xp)+' XP</p></article>';
 }).join('');
 return '<section class="trade72">'+
  '<header class="prof72-section-head"><h3>Especializações de fabricação</h3><small class="muted">XP por ofício</small></header>'+
  '<div class="trade72-grid">'+cards+'</div>'+
  skinningPanel(c)+
  '<form id="brew59" class="trade72-brew">'+
   '<header><h4>Alquimia</h4><small class="muted">Poções em lote</small></header>'+
   '<div class="trade72-brew-fields">'+
    '<label class="forge72-field"><span>Poção</span><select name="key">'+
     Object.entries(c.potionRecipes).map(([key,recipe])=>'<option value="'+esc(key)+'" '+(key===(c.autoPotion.hpKey||'hp1')?'selected':'')+'>'+
      esc(c.potionsCatalog[key].name)+' · '+recipe.herbs+' erva(s) + '+recipe.gold+' ◈ / un.</option>').join('')+
    '</select></label>'+
    '<label class="forge72-field"><span>Quantidade</span><input name="count" type="number" min="1" max="99" value="1" required></label>'+
   '</div>'+
   '<button type="submit" class="forge72-cta" '+(c.activity?'disabled':'')+'>Preparar</button>'+
   '<p class="trade72-quote" data-brew-quote role="status"></p>'+
  '</form>'+
  '<button type="button" class="secondary trade72-jewel" data-act="basicJewel" '+(c.activity?'disabled':'')+'>Fabricar anel incomum · 3 ervas + 3 minérios + 30 ◈</button>'+
 '</section>';
}
function updateBrewQuote(form){
 const c=data.character,recipe=c.potionRecipes[form.elements.key.value],quantity=form.elements.count;
 const herbs=c.materials['herb:0:0']||0,stock=c.potions[form.elements.key.value]||0;
 const max=Math.min(99,999-stock,Math.floor(herbs/recipe.herbs),Math.floor(c.gold/recipe.gold));
 quantity.max=Math.max(1,max);
 const n=quantity.valueAsNumber,valid=quantity.validity.valid;
 form.querySelector('button').disabled=!!c.activity||max<1||!valid;
 const total=Number.isSafeInteger(n)&&n>0?'Lote · '+nf(n*recipe.herbs)+' ervas · '+nf(n*recipe.gold)+' ◈. ':'';
 const limit=c.activity?'Volte à cidade para preparar.':max?'Pode preparar até '+nf(max)+'.':'Sem estoque, espaço ou ouro para preparar.';
 form.querySelector('[data-brew-quote]').textContent=total+' Ervas em estoque: '+nf(herbs)+'. '+limit;
}
function combatDetails(){const c=data.character;return '<section><h3>Combate avançado</h3><button data-act="defensive" data-enabled="'+(!c.defensive)+'">Recuo defensivo '+(c.defensive?'ligado':'desligado')+'</button><p>Evita habilidade especial de chefe quando abaixo de 30% PV.</p><h4>Resistências efetivas</h4><p>'+Object.entries(c.stats.advanced.resist).map(([k,n])=>esc(elementNames[k]||k)+' '+Math.round(n*1000)/10+'%').join(' · ')+'</p><h4>Afixos</h4>'+Object.values(c.affixCatalog).map(([n,d])=>'<p><b>'+esc(n)+'</b> · '+esc(d)+'</p>').join('')+'<p>Combos: fogo + veneno; físico + congelamento; arcano + shock; sangramento + exposição.</p><p>Coleção registrada: '+Object.keys(c.collection).length+' categorias de equipamentos e relíquias.</p></section>';}
function legacyPane93(c){
 const st=c.legacyState||{};
 const points=st.available??Math.max(0,Math.floor(Math.sqrt((c.legacyXP||0)/100))-Object.values(c.legacy||{}).reduce((a,b)=>a+b,0));
 const budget=st.budget??Math.floor(Math.sqrt((c.legacyXP||0)/100));
 const spent=st.spent??Object.values(c.legacy||{}).reduce((a,b)=>a+b,0);
 const axes=st.axes||[
  {key:'power',label:'Poder',per:'+0,6% dano',rank:c.legacy?.power||0,max:20,totalPct:((c.legacy?.power||0)*.6)},
  {key:'survive',label:'Sobrevivência',per:'+0,6% PV · +0,4 p.p. resist',rank:c.legacy?.survive||0,max:20,totalPct:((c.legacy?.survive||0)*.6)},
  {key:'fortune',label:'Fortuna',per:'+0,5% ouro por vitória',rank:c.legacy?.fortune||0,max:20,totalPct:((c.legacy?.fortune||0)*.5)},
  {key:'craft',label:'Ofícios',per:'+0,5% XP de especialização',rank:c.legacy?.craft||0,max:20,totalPct:((c.legacy?.craft||0)*.5)}
 ];
 const unlocked=st.unlocked??c.level>=100;
 const rows=axes.map(ax=>{
  const rank=ax.rank||0,max=ax.max||20,pct=Math.min(100,Math.floor(rank*100/max));
  return '<article class="legacy93-axis'+(rank>=max?' is-full':'')+'">'+
   '<header><b>'+esc(ax.label)+'</b><span class="px-mono">'+rank+'/'+max+'</span></header>'+
   '<progress max="'+max+'" value="'+rank+'" aria-label="'+esc(ax.label)+'"></progress>'+
   '<p class="meta93-how">'+esc(ax.per)+' · agora <b>+'+esc(String(ax.totalPct??0))+'%</b> '+esc(ax.unit||'')+'</p>'+
   '<footer><em>'+pct+'% do teto</em>'+
   '<button type="button" data-act="legacy" data-id="'+esc(ax.key)+'" '+(!unlocked||!points||c.activity||rank>=max?'disabled':'')+'>Investir</button></footer></article>';
 }).join('');
 return '<section class="legacy93-pane meta93-pane">'+
  '<header class="meta93-hero"><span class="meta93-ico" aria-hidden="true">✧</span>'+
  '<div><b>Legado · pós-100</b><small>Rebirth idle · eixos com teto 20</small></div>'+
  '<span class="px-chip px-mono">'+nf(c.legacyXP||0)+' XP</span></header>'+
  '<p class="meta93-lead">'+(unlocked
   ?'Orçamento <b class="px-mono">'+nf(spent)+'/'+nf(budget)+'</b> · <b class="px-mono">'+nf(points)+'</b> ponto(s) livres. Cada eixo para em 20; poder estimado por eixo abaixo.'
   :'Desbloqueia no nível 100. Continue caçando para acumular XP de legado.')+'</p>'+
  '<div class="legacy93-axes">'+rows+'</div></section>';
}
function chronicles(){
 const c=data.character;
 const tw=c.towerWeek;
 const towerWeekHtml=tw?'<aside class="meta93-next'+(tw.ready?' is-ready':'')+'"><b>Marco semanal · '+esc(tw.id)+'</b><small>'+esc(tw.bracketLabel||tw.bracket||'')+' · melhor andar '+nf(tw.best)+' / '+nf(tw.need)+
  (tw.claimed?' · resgatado':tw.ready?' · pronto':'' )+'</small>'+
  (tw.ready&&!tw.claimed?'<button type="button" class="secondary" data-act="claimTowerWeek" '+(c.activity?'disabled':'')+'>Resgatar · '+nf(tw.rewardGold)+' ◈</button>':'')+
  '</aside>':'';
 return '<h2>Crônicas</h2><h3>Torre Infinita</h3><p>Recorde: andar '+nf(c.towerRecord)+'</p>'+towerWeekHtml+
  '<form id="expedition57"><label>Região<select name="zone">'+options(regions)+'</select></label><label>Dificuldade<select name="difficulty">'+options(['Normal','Sombria','Pesadelo','Abissal','Anátema'])+'</select></label><label>Expedição<select name="tower"><option value="false">Dungeon</option><option value="true">Torre Infinita</option></select></label><button '+(c.activity?'disabled':'')+'>Iniciar expedição</button></form>'+
  '<h3>Eventos raros</h3>'+(c.rareEvent?'<p><strong>'+esc(c.rareEventName??'Evento raro')+'</strong> · '+esc(regions[c.rareEvent.z])+'</p><button data-act="resolveEvent">Resolver evento</button>':'<p>Eventos raros aparecem durante caçadas, com 0,3% de chance por vitória.</p>')+
  legacyPane93(c);
}
let bagFilter61=(()=>{const p=readQolPrefs().bagFilter;return p==='all'||Object.hasOwn(slots,p)?p:'all';})(),characterTab61='sheet',talentPath61=0,talentSelected61=null,talentFilter61='all',journeyMode61='hunt',journeyZone61=0,journeyProf61='mining';
let selectedBag64=null;
function bagCompareBlock(item,current){
 if(!item||item.equipped||!current)return '';
 const powerDelta=item.power-current.power;
 const powerClass=powerDelta>0?'better':powerDelta<0?'worse':'';
 const own=item.data?.mods||{},against=current.data?.mods||{};
 const keys=[...new Set([...Object.keys(own),...Object.keys(against)])].filter(k=>Number.isFinite(own[k]||0)||Number.isFinite(against[k]||0));
 const rows=keys.map(k=>{
  const a=own[k]||0,b=against[k]||0,delta=a-b,cls=delta>0?'better':delta<0?'worse':'';
  return '<div class="bag90-compare-row"><span>'+esc(itemStatName(k))+'</span><b class="'+cls+'">'+(delta>0?'+':'')+itemStatValue(k,delta)+'</b><small>'+esc(itemStatValue(k,a))+' vs '+esc(itemStatValue(k,b))+'</small></div>';
 }).join('');
 return '<div class="bag90-compare" role="group" aria-label="Comparação com o item equipado">'+
  '<header><b>Vs equipado</b><span class="'+powerClass+'">'+(powerDelta>0?'▲':powerDelta<0?'▼':'=')+' poder '+nf(item.power)+' / '+nf(current.power)+'</span></header>'+
  (rows||'<p class="muted">Sem atributos numéricos para comparar.</p>')+
  '</div>';
}
function inventory(){
 const c=data.character;
 const order=['head','weapon','armor','offhand','hands','legs','feet','ring','accessory'];
 const bySlot=Object.fromEntries(data.items.filter(i=>i.equipped).map(i=>[i.slot,i]));
 const equipped=order.map(s=>bySlot[s]).filter(Boolean);
 const stored=data.items.filter(i=>!i.equipped&&(bagFilter61==='all'||i.slot===bagFilter61));
 const selected=[...data.items.filter(i=>i.equipped),...stored].find(i=>String(i.id)===selectedBag64);
 const tile=(i,compact=false)=>{
  const current=!i.equipped&&bySlot[i.slot];
  const direction=current?Math.sign(i.power-current.power):0;
  const indicator=direction?'<span class="bag-comparison '+(direction>0?'better':'worse')+'" aria-hidden="true">'+(direction>0?'▲':'▼')+'</span>':'';
  const labelTxt=i.name+(i.equipped?' · Equipado':'')+' · Nv. '+i.level+' · '+rar[i.rarity];
  return '<button type="button" class="bag71-slot stock19-slot rarity61-'+i.rarity+(selected===i?' active':'')+(compact?' is-equip':'')+(i.data.locked?' is-locked':'')+'" data-bag64="'+esc(i.id)+'" data-bag-slot="'+esc(i.slot)+'" aria-label="'+esc(labelTxt)+'" aria-pressed="'+(selected===i)+'" aria-expanded="'+(selected===i)+'" title="'+esc(labelTxt)+'">'+
   indicator+itemIcon(i)+
   (compact?'<small class="bag71-slot-tag">'+esc(slots[i.slot]||i.slot)+'</small>':'<span class="stock19-name">'+esc(i.name)+'</span>')+
   '<small class="tile42-level">Nv. '+i.level+(i.data.locked?' ◆':'')+'</small></button>';
 };
 const emptySlot=k=>'<div class="bag71-slot is-empty" aria-label="'+esc(slots[k])+' vazio"><span class="bag71-slot-ico" aria-hidden="true">◇</span><small class="bag71-slot-tag">'+esc(slots[k])+'</small></div>';
 const groups=rar.map((name,r)=>{
  const list=stored.filter(i=>i.rarity===r);
  return list.length?'<section class="bag71-group stock19-group" style="--rar:var(--rar'+r+')"><header><h4>'+esc(name)+'</h4><span class="px-mono">'+list.length+'</span></header><div class="stock19-grid bag71-grid">'+list.map(i=>tile(i,false)).join('')+'</div></section>':'';
 }).join('');
 const compare=selected&&!selected.equipped?bagCompareBlock(selected,bySlot[selected.slot]):'';
 const menu=selected?'<aside class="bag71-inspect stock19-details bag-action-popup" role="group" aria-label="Ações do equipamento">'+
  '<div class="bag71-inspect-top">'+itemIcon(selected)+'<div><small>'+esc(rar[selected.rarity])+' · '+esc(slots[selected.slot])+'</small><h3>'+esc(selected.name)+'</h3><p class="px-mono">Nv. '+selected.level+(selected.equipped?' · Equipado':'')+(selected.data.locked?' · Protegido':'')+'</p></div></div>'+
  compare+
  '<div class="row bag71-actions">'+
  '<button data-act="'+(selected.equipped?'unequip':'equip')+'" data-id="'+esc(selected.id)+'" '+(selected.escrow||(c.activity&&(selected.equipped||!['hunt','dungeon','boss'].includes(c.activity.mode)))||!selected.equipped&&(selected.level>c.level||selected.data.vocation&&selected.data.vocation!==c.cls)?'disabled':'')+'>'+
  (selected.equipped?'Desequipar':'Equipar')+'</button>'+
  '<button class="secondary" data-act="lockItem" data-id="'+esc(selected.id)+'" data-locked="'+(!selected.data.locked)+'" '+(selected.starter||selected.escrow?'disabled':'')+'>'+(selected.data.locked?'Desproteger':'Proteger')+'</button>'+
  '<button class="secondary" data-act="shareItem" data-id="'+esc(selected.id)+'" '+(selected.starter?'disabled':'')+' title="Publicar no chat de loot">Compartilhar</button></div>'+
  itemDetails(selected)+'</aside>':'';
 return '<div id="content-bag" class="bag71">'+
  '<section class="bag71-equipped" aria-label="Equipados"><header><h4>Equipados</h4><small class="px-mono">'+equipped.length+'/9</small></header>'+
  '<div class="bag71-paper">'+order.map(k=>bySlot[k]?tile(bySlot[k],true):emptySlot(k)).join('')+'</div></section>'+
  '<nav class="bag71-filters filter61" aria-label="Filtro de slot">'+[['all','Todos'],...Object.entries(slots)].map(([k,n])=>'<button type="button" data-filter61="'+k+'" aria-pressed="'+(bagFilter61===k)+'">'+esc(n)+'</button>').join('')+'</nav>'+
  '<div class="bag71-body">'+(groups||'<p class="muted bag71-empty">Nenhum equipamento neste filtro.</p>')+menu+'</div></div>';
}

function positionBagActions(panel){
 const popup=panel.querySelector('.bag-action-popup'),anchor=panel.querySelector('[data-bag64].active');
 if(!popup||!anchor)return;
 const r=anchor.getBoundingClientRect(),w=popup.offsetWidth||280,h=popup.offsetHeight||220;
 const left=Math.max(8,Math.min(innerWidth-w-8,r.right+10+w<=innerWidth?r.right+10:r.left-w-10));
 const top=Math.max(8,Math.min(r.top,innerHeight-h-8));
 popup.style.left=left+'px';
 popup.style.top=top+'px';
 popup.style.maxHeight=Math.max(160,innerHeight-top-10)+'px';
}

let merchantId=null,merchantTab='sell',merchantSearch='';
const merchantRarTone=['#b9bec6','#88c88f','#7aaff0','#c29ae5','#efc36e'];
function merchantQuantity(action,key,price,max,label,disabled){
 return '<form class="merchant-quantity merchant88-qty" data-merchant-trade="'+action+'" data-unit-price="'+price+'"><input type="hidden" name="key" value="'+esc(key)+'">'+
  '<label class="merchant88-field"><span>Quantidade</span><input type="number" name="count" min="1" max="'+Math.max(1,max)+'" value="1" required '+(max<1?'disabled':'')+'></label>'+
  '<button type="submit" class="merchant88-sell" '+(disabled||max<1?'disabled':'')+'>'+label+' · <span data-merchant-total>'+nf(price)+'</span> ◈</button>'+
  '<small class="merchant88-unit">'+nf(price)+' ◈ por unidade</small></form>';
}
function merchant(){
 const c=data.character,rebuy=merchantTab==='buyback';
 const items=rebuy?(merchantId?data.merchantSales||[]:[]):data.items.filter(i=>i.merchantSaleAvailable);
 const canBatch=merchantTab==='sell'&&items.length&&!c.activity;
 const stockValue=items.reduce((n,i)=>n+(i.npcValue||0),0);
 const rarityCounts=rar.map((_,rank)=>items.filter(i=>i.rarity===rank).length);
 const batch=canBatch
  ?'<section class="forge75-block merchant-batch merchant88-batch">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">☑</span>'+
    '<div><b>Seleção em lote</b><small>Marque raridades ou peças · venda e desmantelamento</small></div>'+
    '<div class="merchant88-batch-tools">'+
     '<button type="button" class="secondary merchant88-ghost" data-merchant-all disabled title="Selecionar tudo visível">Tudo</button>'+
     '<button type="button" class="secondary merchant88-ghost" data-merchant-clear disabled>Limpar</button>'+
    '</div></header>'+
   '<div class="merchant88-selection-head"><output data-merchant-selection aria-live="polite">Nenhuma peça selecionada</output></div>'+
   '<div class="merchant88-rar-row" role="group" aria-label="Selecionar por raridade">'+
    rar.map((name,rank)=>{
     const n=rarityCounts[rank],tone=merchantRarTone[rank]||'#b9bec6';
     return '<label class="merchant88-rar rarity61-'+rank+(n?'':' is-empty')+'" style="--rar61:'+tone+'">'+
      '<input type="checkbox" data-batch-rarity="'+rank+'" '+(n?'':'disabled')+'>'+
      '<span class="merchant88-rar-swatch" aria-hidden="true"></span>'+
      '<span class="merchant88-rar-copy"><b>'+esc(name)+'</b><small class="px-mono">'+nf(n)+'</small></span>'+
      '<span class="merchant88-rar-mark" aria-hidden="true"></span></label>';
    }).join('')+
   '</div>'+
   '<div class="merchant88-batch-actions">'+
    '<button type="button" class="merchant88-sell" data-merchant-batch="sell" disabled>'+
     '<span class="merchant88-cta-ico" aria-hidden="true">◈</span><span data-merchant-sell-label>Vender selecionados</span></button>'+
    '<button type="button" class="merchant88-salvage" data-merchant-batch="salvage" disabled>'+
     '<span class="merchant88-cta-ico" aria-hidden="true">⚒</span><span data-merchant-salvage-label>Desmantelar selecionados</span></button>'+
   '</div></section>'
  :'';
 const gearCard=i=>{
  const tone=merchantRarTone[i.rarity]||'#b9bec6';
  const canSalvage=!rebuy&&!i.starter&&!i.equipped&&!c.activity;
  const act=rebuy?'buybackItem':'sellItem';
  const actLabel=rebuy?'Recomprar':'Vender';
  const actDisabled=c.activity||(rebuy&&c.gold<i.npcValue);
  return '<article class="merchant-stock merchant88-card rarity61-'+i.rarity+'" style="--rar61:'+tone+'">'+
   (canBatch
    ?'<label class="merchant88-pick" title="Selecionar"><input type="checkbox" data-batch-item="'+esc(i.id)+'" data-rarity="'+i.rarity+'"><span class="merchant88-check" aria-hidden="true"></span><span class="sr61">Selecionar</span></label>'
    :'')+
   '<div class="merchant-item merchant88-item" tabindex="0" data-merchant-item="'+esc(i.id)+'">'+
    '<span class="merchant88-glyph">'+itemIcon(i)+'</span>'+
    '<span class="merchant88-copy"><span class="merchant88-rar-badge">'+esc(rar[i.rarity])+'</span>'+
    '<b>'+esc(i.name)+'</b><small>'+esc(slots[i.slot]||i.slot)+' · Nv. '+i.level+(i.power?' · iLvl '+nf(i.power):'')+'</small></span>'+
    '<span class="merchant88-value px-mono" title="Valor NPC">◈ '+nf(i.npcValue)+'</span>'+
   '</div>'+
   '<div class="merchant88-card-actions">'+
    '<button type="button" class="merchant88-sell" data-act="'+act+'" data-id="'+esc(i.id)+'" '+(actDisabled?'disabled':'')+'>'+actLabel+' · '+nf(i.npcValue)+' ◈</button>'+
    (canSalvage?'<button type="button" class="merchant88-salvage" data-act="salvage" data-id="'+esc(i.id)+'">Desmantelar</button>':'')+
   '</div></article>';
 };
 const list=items.map(gearCard).join('');
 const materials=()=>Object.entries(c.materials).filter(([key,count])=>count>0&&c.materialQuotes[key]>0).map(([key,count])=>{
  const m=materialInfo(key,c),price=c.materialQuotes[key],tone=merchantRarTone[m.grade]||'#b9bec6';
  return '<article class="merchant-stock merchant88-card rarity61-'+m.grade+'" style="--rar61:'+tone+'">'+
   '<div class="merchant-item merchant88-item"'+materialTarget(key)+'>'+
    '<span class="merchant88-glyph">'+(m.src?'<img class="gear61-icon" src="'+esc(m.src)+'" alt="">':'◆')+'</span>'+
    '<span class="merchant88-copy"><span class="merchant88-rar-badge">'+esc(rar[m.grade])+'</span>'+
    '<b>'+esc(m.name)+'</b><small>T'+(m.zone+1)+' · Estoque '+nf(count)+'</small></span>'+
    '<span class="merchant88-value px-mono">◈ '+nf(price)+'</span></div>'+
   merchantQuantity('sellMaterial',key,price,Math.min(9999,count),'Vender',!!c.activity)+'</article>';
 }).join('')||'<p class="merchant88-empty">Nenhum material disponível para venda.</p>';
 const runes=()=>Object.entries(slots).map(([slot,label])=>{
  const cards=Object.entries(c.runeCatalog).filter(([,rune])=>rune.slot===slot).map(([key,rune])=>{
   const tone=merchantRarTone[rune.rarity]||'#b9bec6';
   return '<article class="merchant-stock merchant88-card rarity61-'+rune.rarity+'" style="--rar61:'+tone+'">'+
    '<div class="merchant-item merchant88-item" data-rune-tip="'+esc(key)+'" tabindex="0">'+
     '<span class="merchant88-glyph">'+runeIcon(rune)+'</span>'+
     '<span class="merchant88-copy"><span class="merchant88-rar-badge">'+esc(rar[rune.rarity])+'</span>'+
     '<b>'+esc(rune.name)+'</b><small>Estoque '+nf(c.runeStock[key]||0)+'</small></span>'+
     '<span class="merchant88-value px-mono">◈ '+nf(rune.price)+'</span></div>'+
    merchantQuantity('buyRune',key,rune.price,Math.min(99,999-(c.runeStock[key]||0)),'Comprar',!!c.activity||c.gold<rune.price)+
   '</article>';
  }).join('');
  return cards?'<details class="merchant-rune-group merchant88-rune" '+(slot==='weapon'?'open':'')+'><summary><span class="merchant88-rune-ico" aria-hidden="true">◇</span><b>'+esc(label)+'</b></summary><div class="merchant-grid merchant88-grid">'+cards+'</div></details>':'';
 }).join('');
 const restricted=merchantTab==='sell'?data.items.filter(i=>['protected','preset'].includes(i.merchantRestriction)):[];
 const protectedList=restricted.length
  ?'<details class="merchant-protected merchant88-protected"><summary><span aria-hidden="true">🔒</span> Peças protegidas e reservadas · '+nf(restricted.length)+'</summary>'+
   '<div class="merchant-grid merchant88-grid">'+restricted.map(i=>{
    const tone=merchantRarTone[i.rarity]||'#b9bec6';
    return '<article class="merchant-stock merchant88-card rarity61-'+i.rarity+'" style="--rar61:'+tone+'">'+
     '<div class="merchant-item merchant88-item" tabindex="0" data-merchant-item="'+esc(i.id)+'">'+
      '<span class="merchant88-glyph">'+itemIcon(i)+'</span>'+
      '<span class="merchant88-copy"><span class="merchant88-rar-badge">'+esc(rar[i.rarity])+'</span>'+
      '<b>'+esc(i.name)+'</b><small>'+(i.merchantRestriction==='preset'?'Guardada em perfil de equipamento':'Protegida contra venda')+'</small></span></div>'+
     (i.merchantRestriction==='protected'?'<div class="merchant88-card-actions"><button type="button" class="secondary" data-act="lockItem" data-locked="false" data-id="'+esc(i.id)+'">Desproteger</button></div>':'')+
    '</article>';
   }).join('')+'</div></details>'
  :'';
 const hints={
  sell:'Venda peças livres ou recupere materiais com o desmantelamento.',
  buyback:'A recompra fica disponível enquanto esta visita estiver aberta.',
  materials:'Escolha a quantidade e confira o total antes de vender.',
  runes:'Abra o grupo do encaixe para comparar preços e efeitos.'
 };
 const titles={sell:['Equipamentos livres','Venda e desmantelamento'],buyback:['Recompra da visita','Itens vendidos nesta sessão'],materials:['Materiais na bolsa','Cotação da mercadora'],runes:['Runas de encaixe','Compre por slot']};
 const heroIco={sell:'⚔',buyback:'↩',materials:'◆',runes:'◇'}[merchantTab]||'◈';
 const emptyMsg=rebuy?'Nenhum item vendido nesta visita.':'Nenhum equipamento disponível.';
 const stockBody=merchantTab==='runes'?runes()
  :'<div class="merchant-grid merchant88-grid">'+(merchantTab==='materials'?materials():(list||'<p class="merchant88-empty">'+emptyMsg+'</p>'))+'</div>';
 const body='<div class="merchant88">'+
  '<section class="forge75-block merchant88-hero">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">'+heroIco+'</span>'+
    '<div><b>'+esc(titles[merchantTab][0])+'</b><small>'+esc(titles[merchantTab][1])+'</small></div></header>'+
   '<p class="merchant-hint merchant88-lead">'+hints[merchantTab]+'</p>'+
   (merchantTab==='sell'||merchantTab==='buyback'
    ?'<div class="merchant88-summary">'+
      '<div class="merchant88-stat"><b class="px-mono">'+nf(items.length)+'</b><small>Peças</small></div>'+
      '<div class="merchant88-stat tone-gold"><b class="px-mono">◈ '+nf(stockValue)+'</b><small>Valor NPC</small></div>'+
      '<div class="merchant88-stat" data-merchant-sel-stat><b class="px-mono" data-merchant-sel-count>0</b><small>Selecionadas</small></div>'+
     '</div>'
    :'')+
  '</section>'+
  '<section class="forge75-block merchant88-tools">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">⌕</span>'+
    '<div><b>Buscar</b><small>Nome, tipo ou raridade</small></div>'+
    '<output class="merchant88-matches px-mono" data-merchant-matches aria-live="polite"></output></header>'+
   '<label class="merchant88-search"><span class="sr61">Buscar</span>'+
    '<input type="search" data-merchant-search placeholder="Nome, tipo ou raridade" value="'+esc(merchantSearch)+'" aria-label="Buscar"></label>'+
  '</section>'+
  batch+
  '<section class="forge75-block merchant88-stock">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">▣</span>'+
    '<div><b>Estoque</b><small>'+(merchantTab==='runes'?'Por encaixe':merchantTab==='materials'?'Materiais cotados':'Lista filtrável')+'</small></div></header>'+
   stockBody+
   '<p class="merchant88-empty" data-merchant-no-results hidden>Nenhum item corresponde à busca.</p>'+
  '</section>'+
  protectedList+
 '</div>';
 return hallShell75({
  id:'merchant',title:'Mira · Mercadora',blurb:hints[merchantTab],meta:hallMetaGold75(c),
  tabs:[{id:'sell',label:'Equipamentos',ico:'⚔'},{id:'buyback',label:'Recomprar',ico:'↩'},{id:'materials',label:'Materiais',ico:'◆'},{id:'runes',label:'Runas',ico:'◇'}],
  tab:merchantTab,tabAttr:'data-merchant-tab',body
 });
}
function filterMerchant(win){
 const normalize=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
 const terms=normalize(merchantSearch).match(/[\p{L}\p{N}]+/gu)||[];
 const cards=[...win.querySelectorAll('.merchant-stock')];
 let shown=0;
 for(const card of cards){
  const label=[...card.querySelectorAll('.merchant-item b,.merchant-item small')].map(node=>node.textContent).join(' ');
  const words=normalize(label).match(/[\p{L}\p{N}]+/gu)||[];
  card.hidden=!terms.every(term=>words.some(word=>word.startsWith(term)));
  if(!card.hidden)shown++;
 }
 for(const group of win.querySelectorAll('.merchant-rune-group,.merchant-protected')){
  if(terms.length&&group.dataset.openBeforeSearch===undefined)group.dataset.openBeforeSearch=String(group.open);
  if(terms.length)group.open=!!group.querySelector('.merchant-stock:not([hidden])');
  else if(group.dataset.openBeforeSearch!==undefined){
   group.open=group.dataset.openBeforeSearch==='true';
   delete group.dataset.openBeforeSearch;
  }
  group.hidden=terms.length>0&&!group.open;
 }
 win.querySelector('[data-merchant-matches]').textContent=terms.length?shown+' de '+cards.length:'';
 win.querySelector('[data-merchant-no-results]').hidden=!terms.length||shown>0;
 syncMerchantBatch(win);
}
function bestiary(){
 const c=data.character,st=c.bestiaryState||{};
 const z=Math.max(0,Math.min(9,bestiaryZone66|0));
 const region=st.regions?.[z]||{registered:0,total:6,complete:false,domain:false,reward:{gold:140*(z+1),potions:{hp1:2,mp1:2}},damageBonus:0};
 const creatures=c.creatureCatalog.filter(m=>m.z===z);
 const known=st.known??creatures.filter(m=>(c.bestiary[m.key]||0)>0).length;
 const total=st.total||60;
 const milestones=st.milestones||[1,50,250,1000,3000,7000];
 const milestoneGold=st.milestoneGold||{50:20,250:60,1000:150,3000:300,7000:500};
 const domains=st.domains??0;
 const card=m=>{
  const n=c.bestiary[m.key]||0,seen=n>0;
  const goal=milestones.find(x=>x>n)||milestones[milestones.length-1];
  const pct=Math.min(3.5,Math.floor(n/1000)*.5);
  const src=m.boss?window.eldoria52Art?.boss?.[z]:window.eldoria52Art?.monsters?.[z]?.[m.index];
  if(!src)return '';
  const nextGold=Object.entries(milestoneGold).find(([mark])=>n<Number(mark));
  const tracked=c.trackCreature===m.key;
  return '<article class="bestiary71-card'+(seen?'':' locked')+(m.boss?' boss':'')+(tracked?' tracked':'')+'">'+
   '<div class="bestiary71-art"><img src="'+esc(src)+'" alt=""'+(seen?'':' class="is-fog"')+'></div>'+
   '<div class="bestiary71-meta"><div class="bestiary71-name"><b>'+esc(seen?m.name:'???')+'</b>'+(m.boss?'<span class="px-chip">Chefe</span>':'')+(tracked?'<span class="px-chip">Fixado</span>':'')+'</div>'+
   '<p class="px-mono">'+nf(n)+' abates · +'+pct.toLocaleString('pt-BR')+'% dano'+(pct>=3.5?' · máx.':'')+'</p>'+
   '<progress max="'+goal+'" value="'+Math.min(n,goal)+'" aria-label="Progresso de maestria"></progress>'+
   '<small>Próximo marco '+nf(goal)+(nextGold?' · '+nf(Number(nextGold[1]))+' ◈':'')+'</small></div>'+
   '<button type="button" class="secondary" data-act="trackCreature" data-id="'+esc(m.key)+'">'+(tracked?'Fixado':'Fixar')+'</button></article>';
 };
 const potionBits=Object.entries(region.reward?.potions||{}).map(([k,n])=>n+'× '+(c.potionsCatalog?.[k]?.name||k)).join(' · ');
 const aside=regions.map((name,i)=>{
  const r=st.regions?.[i];
  const reg=r?.registered??c.creatureCatalog.filter(m=>m.z===i&&(c.bestiary[m.key]||0)>0).length;
  const tot=r?.total??6;
  return '<button type="button" class="bestiary71-zone'+(i===z?' sel':'')+(r?.domain?' domain':'')+'" data-bestiary-zone="'+i+'" aria-pressed="'+(i===z)+'" title="Ver criaturas de '+esc(name)+'">'+
   '<img src="assets/maps/zone'+i+'-mini.webp" alt=""><span><b>'+esc(name)+'</b><small>'+reg+'/'+tot+(r?.domain?' · Domínio':'')+'</small></span></button>';
 }).join('');
 return '<div class="bestiary71" id="content-bestiary">'+
  '<div class="bestiary71-head forge75-block"><header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">📖</span><div><b>Progresso do atlas</b><small>'+known+'/'+total+' registradas · Domínios '+domains+'/10</small></div></header>'+
  '<p class="forge75-guide-note">Espécie: +0,5%/1.000 abates (máx. +3,5%). Domínio: +1,2% dano na região. Atlas: +2% global.</p>'+
  '<div class="bestiary71-stats"><span class="px-chip px-mono" title="Soma dos bônus de espécie ativos">Espécies ~'+(st.speciesBonusPct??0).toLocaleString('pt-BR')+'%</span>'+
  '<span class="px-chip px-mono" title="Domínios + atlas">Selos +'+(st.dominionBonusPct??0).toLocaleString('pt-BR')+'%</span>'+
  (st.atlas?'<span class="px-chip bestiary71-complete">Atlas</span>':'')+'</div></div>'+
  '<div class="bestiary71-layout"><aside class="bestiary71-aside">'+aside+'</aside><div class="bestiary71-main">'+
  '<header class="bestiary71-region"><div><small>REGIÃO '+(z+1)+'</small><h4>'+esc(regions[z])+'</h4>'+
  '<p class="px-mono">'+region.registered+'/'+region.total+' · '+(region.domain?'Domínio ativo (+1,2% dano)':'Complete as 6 fichas para o domínio')+'</p></div>'+
  '<div class="bestiary71-reward px-card"><small>Recompensa de domínio</small><b>'+nf(region.reward.gold)+' ◈</b><small>'+esc(potionBits||'Poções')+'</small>'+
  (region.domain?'<span class="bestiary71-complete">Conquistado</span>':'<span class="px-chip">Pendente</span>')+'</div></header>'+
  '<div class="bestiary71-grid">'+creatures.map(card).join('')+'</div>'+
  (!st.atlas?'<p class="bestiary71-atlas muted">Atlas (10 domínios): +'+nf(st.atlasReward?.gold||2500)+' ◈ · poções e +2% dano global.</p>':'')+
  '</div></div></div>';
}
function rotation(){
 const c=data.character;
 const theme=themes64[c.cls]||{accent:'#d7b775'};
 const accent=theme.accent;
 const learned=c.talentTree.flatMap(p=>p.nodes).filter(n=>n.active&&n.rank);
 const lookup=new Map(learned.map(n=>[n.id,n]));
 const editable=canEditRotation(c);
 const custom=c.rotation!==null;
 const condOpts=c.rotationCondCatalog||{always:'Sempre',hp:'PV abaixo de 50%',mp:'Mana abaixo de 35%',execute:'Alvo abaixo de 30%',boss:'Chefes e inimigos com afixo',control:'Sem controle ativo',dot:'Alvo com DoT',expose:'Alvo exposto',energy:'Energia ≥ 80%',setup:'Alvo com status',safe:'PV acima de 70%'};
 const condMeta={always:['◎','neutral'],hp:['❤','hp'],mp:['✦','mp'],execute:['☠','exec'],boss:['♛','boss'],control:['⛓','ctrl'],dot:['☣','dot'],expose:['◈','expose'],energy:['⚡','energy'],setup:['⛓','setup'],safe:['✚','safe']};
 const next=c.nextCast;
 const slotHtml=i=>{
  const id=c.rotation?.[i]||'';
  const node=lookup.get(id);
  const cond=id?(c.rotationConditions?.[id]||'always'):'always';
  const meta=condMeta[cond]||condMeta.always;
  return '<article class="rot78-slot'+(id?' is-filled':' is-empty')+'" data-rot78-slot="'+i+'">'+
   '<header class="rot78-slot-head"><span class="rot78-step" aria-hidden="true">'+(i+1)+'</span><div><b>Prioridade '+(i+1)+'</b><small class="rot78-slot-state">'+(id?'Ativa':'Vazia')+'</small></div></header>'+
   '<div class="rot78-slot-body">'+
    '<div class="rot78-glyph" data-rot78-glyph aria-hidden="true">'+(node?abilityIcon(node,accent):'<span class="rot78-glyph-empty">◇</span>')+'</div>'+
    '<div class="rot78-fields">'+
     '<label class="rot78-field"><span>Habilidade</span><select name="slot'+i+'" data-rot78-skill '+(editable?'':'disabled')+'>'+
      '<option value="">Vazio</option>'+learned.map(n=>'<option value="'+esc(n.id)+'" '+(id===n.id?'selected':'')+'>'+esc(n.name)+'</option>').join('')+
     '</select></label>'+
     '<label class="rot78-field"><span>Condição</span><select name="cond'+i+'" data-rot78-cond '+(editable?'':'disabled')+'>'+
      Object.entries(condOpts).map(([k,n])=>'<option value="'+k+'" '+(cond===k?'selected':'')+'>'+esc(n)+'</option>').join('')+
     '</select></label>'+
    '</div></div>'+
   '<footer class="rot78-slot-foot"><span class="rot78-cond-chip tone-'+meta[1]+'" data-rot78-chip>'+meta[0]+' '+esc(condOpts[cond]||'Sempre')+'</span></footer>'+
  '</article>';
 };
 const chainIds=custom?(c.rotation||[]):learned.map(n=>n.id);
 const preview=chainIds.filter(Boolean).slice(0,6).map((id,i)=>{
  const n=lookup.get(id);if(!n)return '';
  return '<div class="rot78-preview-item" title="'+esc(n.name)+'"><span class="rot78-preview-num">'+(i+1)+'</span>'+abilityIcon(n,accent)+'<small>'+esc(n.name)+'</small></div>';
 }).join('')||'<p class="rot78-preview-empty">Aprenda habilidades ativas nos talentos para montar a rotação.</p>';
 const body='<div class="rot78" style="--rot-accent:'+accent+'">'+
  '<section class="forge75-block rot78-hero">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">⟳</span><div><b>Rotação de combate</b><small>Prioridade, condições e modo</small></div></header>'+
   '<p class="rot78-lead">Automática usa as ativas aprendidas. Personalizada define até seis habilidades em ordem, ignorando recarga ou mana insuficiente. Editável em caça, dungeon e boss — inclusive pausado.</p>'+
   '<div class="rot78-modes" role="group" aria-label="Modo da rotação">'+
    '<button type="button" class="rot78-mode'+(custom?'':' is-on')+'" data-rot78-mode="auto" '+(editable?'':'disabled')+'>'+
     '<span class="rot78-mode-ico" aria-hidden="true">'+skillIcon63('arcane',accent)+'</span>'+
     '<span><b>Automática</b><small>Ordem natural das habilidades aprendidas</small></span></button>'+
    '<button type="button" class="rot78-mode'+(custom?' is-on':'')+'" data-rot78-mode="custom" '+(editable?'':'disabled')+'>'+
     '<span class="rot78-mode-ico" aria-hidden="true">'+skillIcon63('blade',accent)+'</span>'+
     '<span><b>Personalizada</b><small>Até 6 prioridades com condições</small></span></button>'+
   '</div>'+
   '<div class="rot78-preview" aria-label="Prévia da rotação">'+preview+'</div>'+
   (next?'<p class="rot78-next"><b>Próximo cast</b> · '+esc(next.name)+(next.cond&&next.cond!=='always'?' · '+esc(condOpts[next.cond]||next.cond):'')+' · '+nf(next.mana)+' PM</p>':'')+
  '</section>'+
  '<form id="rotation56" class="rot78-form'+(custom?' is-custom':' is-auto')+(editable?'':' is-locked')+'">'+
   '<input type="hidden" name="mode" value="'+(custom?'custom':'auto')+'" data-rot78-mode-input>'+
   '<div class="rot78-slots">'+Array.from({length:6},(_,i)=>slotHtml(i)).join('')+'</div>'+
   '<div class="rot78-actions">'+
    '<button type="submit" class="rot78-save" '+(editable?'':'disabled')+'><span class="rot78-save-ico" aria-hidden="true">✓</span><span>Salvar rotação</span></button>'+
    (editable?'<p class="rot78-hint">As condições só valem no modo personalizado.</p>':'<p class="rot78-lock">Encerre coleta/treino ou retorne a Vespera para editar.</p>')+
    rotationPresetBar(editable)+
   '</div></form></div>';
 return hallShell75({
  id:'rotation',
  meta:'<span class="px-chip" title="Habilidades ativas aprendidas">'+learned.length+' ativas</span>'+
   '<span class="px-chip">'+(custom?'Personalizada':'Automática')+'</span>'+hallMetaGold75(c),
  body
 });
}
function bindRotation78(panel){
 const form=panel.querySelector('#rotation56');
 if(!form||!data?.character)return;
 const c=data.character;
 const accent=(themes64[c.cls]||{}).accent||'#d7b775';
 const learned=new Map(c.talentTree.flatMap(p=>p.nodes).filter(n=>n.active&&n.rank).map(n=>[n.id,n]));
 const condOpts=c.rotationCondCatalog||{always:'Sempre',hp:'PV abaixo de 50%',mp:'Mana abaixo de 35%',execute:'Alvo abaixo de 30%',boss:'Chefes e inimigos com afixo',control:'Sem controle ativo',dot:'Alvo com DoT',expose:'Alvo exposto',energy:'Energia ≥ 80%',setup:'Alvo com status',safe:'PV acima de 70%'};
 const condMeta={always:['◎','neutral'],hp:['❤','hp'],mp:['✦','mp'],execute:['☠','exec'],boss:['♛','boss'],control:['⛓','ctrl'],dot:['☣','dot'],expose:['◈','expose'],energy:['⚡','energy'],setup:['⛓','setup'],safe:['✚','safe']};
 const setMode=mode=>{
  const input=form.querySelector('[data-rot78-mode-input]');
  if(input)input.value=mode;
  form.classList.toggle('is-auto',mode==='auto');
  form.classList.toggle('is-custom',mode==='custom');
  for(const btn of panel.querySelectorAll('[data-rot78-mode]')){
   const on=btn.dataset.rot78Mode===mode;
   btn.classList.toggle('is-on',on);
   btn.setAttribute('aria-pressed',String(on));
  }
  form.classList.add('rot78-pulse');
  setTimeout(()=>form.classList.remove('rot78-pulse'),280);
 };
 for(const btn of panel.querySelectorAll('[data-rot78-mode]')){
  btn.addEventListener('click',()=>{if(btn.disabled)return;setMode(btn.dataset.rot78Mode);});
 }
 form.addEventListener('change',e=>{
  const slot=e.target.closest('[data-rot78-slot]');
  if(!slot)return;
  const skill=slot.querySelector('[data-rot78-skill]');
  const cond=slot.querySelector('[data-rot78-cond]');
  if(!skill||!cond)return;
  const id=skill.value;
  const node=learned.get(id);
  const glyph=slot.querySelector('[data-rot78-glyph]');
  if(glyph)glyph.innerHTML=node?abilityIcon(node,accent):'<span class="rot78-glyph-empty">◇</span>';
  slot.classList.toggle('is-filled',!!id);
  slot.classList.toggle('is-empty',!id);
  const state=slot.querySelector('.rot78-slot-state');
  if(state)state.textContent=id?'Ativa':'Vazia';
  const ck=cond.value||'always';
  const meta=condMeta[ck]||condMeta.always;
  const chip=slot.querySelector('[data-rot78-chip]');
  if(chip){chip.className='rot78-cond-chip tone-'+meta[1];chip.textContent=meta[0]+' '+(condOpts[ck]||'Sempre');}
  slot.classList.add('rot78-slot-flash');
  setTimeout(()=>slot.classList.remove('rot78-slot-flash'),320);
 });
 form.addEventListener('submit',()=>{
  const save=form.querySelector('.rot78-save');
  if(save){save.classList.add('is-saving');setTimeout(()=>save.classList.remove('is-saving'),600);}
 });

 form.addEventListener('click',e=>{
  const btn=e.target.closest('[data-rot-preset]');
  if(!btn||btn.disabled)return;
  e.preventDefault();
  const kind=btn.dataset.rotKind,op=btn.dataset.rotPreset;
  const label={hunt:'caça',dungeon:'dungeon',boss:'boss'}[kind]||kind;
  if(op==='save'){
   const mode=form.querySelector('[data-rot78-mode-input]')?.value||'auto';
   const ids=mode==='auto'?null:Array.from({length:6},(_,i)=>form.elements['slot'+i]?.value||'').filter(Boolean);
   const conditions=mode==='auto'?{}:Object.fromEntries(Array.from({length:6},(_,i)=>{
    const id=form.elements['slot'+i]?.value;return id?[id,form.elements['cond'+i]?.value||'always']:null;
   }).filter(Boolean));
   run(async()=>{
    data=await request('/action','POST',{action:'rotation',ids,conditions,saveMode:kind});
    status('Preset de '+label+' salvo no servidor.');
    display();await refresh65();
   });
   return;
  }
  run(async()=>{
   data=await request('/action','POST',{action:'rotation',ids:data.character.rotation,conditions:data.character.rotationConditions||{},loadMode:kind});
   status('Preset de '+label+' carregado do servidor.');
   display();await refresh65();
  });
 });

}
function characterBodyHall(){const c=data.character;const old=characterBody61(),tpl=document.createElement('template');tpl.innerHTML=old;const parts=[...tpl.content.children];if(characterTab61==='gear')return gear66(c);return sheet65(c)+(parts[0]?.outerHTML||'');}
function character(){
 return hallShell75({
  id:'character',meta:hallMetaGold75(data.character),
  tabs:[{id:'sheet',label:'Ficha',ico:'✦',hint:'Atributos e combate'},{id:'gear',label:'Equipamentos',ico:'🛡',hint:'Slots e serviços'}],
  tab:characterTab61,tabAttr:'data-character61',body:characterBodyHall()
 });
}
const attributeGlyphs={
 str:{body:'M5 9l3-5h8l3 5v5l-3 7H8l-3-7Z',mark:'M9 10h6v2H9Zm1 3h4l-1 5h-2Z'},
 dex:{body:'M4 4q20 8 0 16V4Z',mark:'M5 12h15m-3-3 3 3-3 3'},
 int:{body:'M5 4h6l1 2h6v14H5Zm7 2v14',mark:'M8 10h2m0 4H8m6-4h2m0 4h-2'},
 vit:{body:'M12 21l-7-7a4.5 4.5 0 0 1 7-5.5 4.5 4.5 0 0 1 7 5.5Z',mark:'M12 10v6m-3-3h6'},
 wis:{body:'M12 3l7 4v6c0 5-3 8-7 10-4-2-7-5-7-10V7Z',mark:'M12 8v5m0 2.5h.01'}
};
function attributeIcon(key,color,size=16){
 const glyph=attributeGlyphs[key];
 if(!glyph)return '';
 return '<svg class="attribute-glyph" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" aria-hidden="true" shape-rendering="crispEdges" focusable="false">'+
  '<path d="'+glyph.body+'" fill="'+color+'28" stroke="'+color+'" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round"/>'+
  '<path d="'+glyph.mark+'" fill="none" stroke="'+color+'" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}
const attributeDescriptions={
 str:'Dano físico e multiplicador crítico. Principal do Guerreiro.',
 dex:'Crítico, ataque extra e esquiva. Principal do Arqueiro.',
 int:'Mana, regeneração e potência de habilidades. Principal de Mago e Necromante.',
 vit:'Vida, defesa e tenacidade contra controle.',
 wis:'Mana, cura e potência espiritual. Principal do Clérigo.'
};
const attributeTags={
 str:['Dano','Dano crítico','Peso de vocação'],
 dex:['Dano','Crítico','Ataque extra','Esquiva'],
 int:['Dano','Mana','Potência','Regen. mana'],
 vit:['PV','Defesa','Tenacidade','Sobrevivência'],
 wis:['Dano','Mana','Cura','Potência','Suporte']
};
const attributePalette={
 str:'#e08a72',
 dex:'#8fbf7a',
 int:'#a99be8',
 vit:'#d97a8c',
 wis:'#e2c57a'
};
const attributeEffectLines={
 str:[
  'Dano: peso maior quando é o atributo principal.',
  '+0,30 p.p. de multiplicador crítico por ponto (respeita o teto).',
  'Sinergia: sangramento, execução e armas físicas.'
 ],
 dex:[
  'Dano: peso maior quando é o atributo principal.',
  '+0,65 p.p. crítico · +0,20 p.p. ataque extra · +0,35 p.p. esquiva por ponto.',
  'Sinergia: ritmo (haste) e veneno com crítico.'
 ],
 int:[
  'Dano de habilidade: peso maior quando é o atributo principal.',
  '+4 mana máxima e +0,08 regeneração por ponto; eleva a potência de habilidades.',
  'Sinergia: rotações longas pedem Intelecto + Sabedoria.'
 ],
 vit:[
  'PV e defesa crescem pela curva do servidor (não linear).',
  '+0,30 p.p. de tenacidade por ponto contra atordoamento e lentidão.',
  'Sinergia: sustenta chefes e dungeons longas.'
 ],
 wis:[
  'Dano espiritual: peso maior quando é o atributo principal.',
  '+2 mana · +0,12 regeneração · +0,20 p.p. de cura e potência espiritual por ponto.',
  'Sinergia: cura, guarda e litania; evita secar PM.'
 ]
};
const vocationPrimaryAttribute={war:'str',ranger:'dex',mage:'int',cleric:'wis',necro:'int'};
function attributeTooltip(key,c){
 const tone=attributePalette[key]||themes64[c.cls].accent,primary=vocationPrimaryAttribute[c.cls]===key;
 const value=Math.round(c.stats.a?.[key]||0);
 return tooltipHeader('<span class="tal47-symbol">'+attributeIcon(key,tone)+'</span>',primary?'Atributo principal':'Atributo',attrNames67[key]||key)+
  tooltipRows([['Valor atual',nf(value)],['Vocação',voc[c.cls]],['Papel',primary?'Principal · maior peso no dano':'Secundário']])+
  tooltipEffects('Efeitos',[
   [null,attributeDescriptions[key]],
   ...attributeEffectLines[key].map(line=>[null,line])
  ])+
  tooltipEffects('Influencia',attributeTags[key].map(tag=>[tag,'Afeta o cálculo de '+tag.toLowerCase()+'.']));
}
function characterBody61(){const c=data.character,free=c.freeAttrs||0;
 return '<section class="sheet-allocate"><header class="sheet-allocate-head"><div><h3>Distribuir · '+nf(free)+' pontos</h3><p>Principal da vocação pesa mais no dano. Detalhes no tooltip.</p></div></header>'+
 Object.entries(c.stats.a||{}).map(([k,n])=>{
  const primary=vocationPrimaryAttribute[c.cls]===k,tone=attributePalette[k]||themes64[c.cls].accent;
  return '<article class="attribute-sheet-row'+(primary?' primary':'')+'" data-attribute="'+k+'" data-attr="'+esc(k)+'" data-attr-tip="'+esc(k)+'" tabindex="0" style="--attr-tone:'+tone+'">'+
   '<span class="attribute-sheet-ico">'+attributeIcon(k,tone,16)+'</span>'+
   '<div class="attribute-sheet-meta"><b>'+esc(attrNames67[k]||k)+'</b><strong class="px-mono">'+nf(Math.round(n))+'</strong>'+
   (primary?'<em>Principal</em>':'')+
   '<span class="sheet-attr-tags">'+attributeTags[k].slice(0,3).map(t=>'<span>'+esc(t)+'</span>').join('')+'</span></div>'+
   '<div class="row attribute-sheet-actions"><button data-act="attribute" data-id="'+k+'" data-points61="1" '+(!free||c.activity?'disabled':'')+'>+1</button><button data-act="attribute" data-id="'+k+'" data-points61="5" '+(free<5||c.activity?'disabled':'')+'>+5</button><button data-act="attribute" data-id="'+k+'" data-points61="'+free+'" '+(!free||c.activity?'disabled':'')+'>Todos</button></div></article>';
 }).join('')+
 '<button data-act="resetAttrs" '+(c.activity?'disabled':'')+'>Redistribuir · '+nf(100+25*(c.level-1))+' ◈</button></section>'+
 '<section><h3>Equipamentos equipados</h3><p class="muted">Conjuntos ativos: '+c.stats.sets.counts.map((n,i)=>n>=2?'T'+(i+1)+' ('+n+'/5)':'').filter(Boolean).join(' · ')+'</p>' +data.items.filter(i=>i.equipped).map(i=>'<article class="item"><span>'+label(i)+(i.escrow?' · Anunciado':i.equipped?' · Equipado':'')+itemDetails(i)+'</span><button data-act="'+(i.equipped?'unequip':'equip')+'" data-id="'+esc(i.id)+'" '+(i.escrow||i.level>c.level||i.equipped&&c.activity?'disabled':'')+'>'+(i.equipped?'Desequipar':'Equipar')+'</button></article>').join('')+'</section><section><h3>Consumíveis</h3><form id="potions"><div class="grid"><label>Poção<select name="key">'+Object.entries(c.potionsCatalog).map(([k,p])=>'<option value="'+k+'">'+esc(p.name)+' · '+p.price+' ◈</option>').join('')+'</select></label><label>Quantidade<input name="count" type="number" min="1" max="99" value="1" required></label></div><button>Comprar na cidade</button></form>'+Object.entries(c.potionsCatalog).map(([k,p])=>'<div class="row"><span>'+esc(p.name)+' ×'+(c.potions[k]||0)+'</span><button data-act="usePotion" data-id="'+k+'" '+(!(c.potions[k]>0)||c.potionCD[p.kind]>0?'disabled':'')+'>Usar</button></div>').join('')+'<form id="auto52"><label>Tipo<select name="key"><option value="hp">Vida</option><option value="mp">Mana</option></select></label><label>Usar automaticamente abaixo de % (0 desativa)<input name="threshold" type="number" min="0" max="90" value="0" required></label><button>Configurar</button></form></section>';}
const effectNames61={bleed:'Sangramento',poison:'Veneno',burn:'Queimadura',slow:'Lentidão',freeze:'Congelamento',stun:'Atordoamento',expose:'Exposição',shock:'Choque',curse:'Maldição',guard:'Guarda',heal:'Cura',buff:'Buff pessoal'};
function talentText61(n){const k=n.skill,s=n.synergy;
 const synergy=s?s.name+' · '+s.condition+' · '+s.effect+' · '+s.requirement+(s.rank?' · Grau '+s.rank:' · Prévia do grau 1'):null;
 if(!k){
  const pass=n.passive,body=pass?(n.rank?pass.label+' · total '+nf(pass.total):n.desc||pass.label+' · '+nf(pass.value)+' por graduação'):(n.desc||n.name);
  return [body,synergy].filter(Boolean).join(' · ');
 }
 return [k.mana+' PM',k.lowManaCost!==undefined?k.lowManaCost+' PM abaixo de 35% de mana':null,k.cd+' s de recarga',k.power?nf(k.power)+'× potência':null,k.heal?nf(k.heal*100)+'% de cura base':null,k.guard?'Guarda':null,k.buff13?'Bônus '+k.buff13.stat+' · '+k.buff13.duration+' s':null,n.rider?n.rider.label:null,n.activeHint?'+'+(nf(n.activeHint.bonus*100))+'% se '+n.activeHint.when:null,...(k.effects||[]).map(e=>effectNames61[e]||e),synergy].filter(Boolean).join(' · ');
}
function talentMetrics61(n){
 const k=n.skill;if(!k){const p=n.passive;if(!p)return '';const shown=n.rank?p.total:p.value;return '<div class="tal96-metrics"><div><small>Tipo</small><b>'+esc(p.label)+'</b></div><div><small>'+(n.rank?'Total':'Por grau')+'</small><b>'+esc(nf(shown))+(typeof shown==='number'&&Math.abs(shown)<1?'': '')+'</b></div></div>';}
 const rows=[['Mana',nf(k.mana)+' PM'],['Recarga',nf(k.cd)+' s']];
 if(k.power&&!k.buff13)rows.push(['Potência',nf(k.power)+'×']);
 if(k.heal)rows.push(['Cura',nf(k.heal*100)+'%']);
 if(k.guard)rows.push(['Guarda','3 s']);
 if(k.buff13)rows.push(['Buff',k.buff13.stat+' · '+nf(k.buff13.duration)+' s']);
 if(k.lowManaCost!==undefined)rows.push(['Mana baixa',nf(k.lowManaCost)+' PM']);
 return '<div class="tal96-metrics">'+rows.map(([a,b])=>'<div><small>'+esc(a)+'</small><b>'+esc(b)+'</b></div>').join('')+'</div>';
}
function talentTags61(n){
 const tags=[...(n.tags||[])];
 if(n.active&&n.skill?.element)tags.unshift(n.skill.element);
 if(!tags.length&&n.passive)tags.push(n.passive.type);
 if(!tags.length)return '';
 return '<div class="tal96-tags">'+tags.map(t=>'<span>'+esc(effectNames61[t]||n.passive?.label||t)+'</span>').join('')+'</div>';
}
const themes64={
 war:{accent:'#dc9b82',colors:['#dc9b82','#a8bed2','#dfbd7c'],icons:['blade','guard','bleed'],paths:['Escola do carrasco','Disciplina da muralha','Ritmo da batalha'],focus:['Execução e sangramento','Guarda e resistência','Cadência e recursos'],synergy:['Ferida de execução','Contra-guarda','Ritmo de ferro']},
 ranger:{accent:'#a4cf91',colors:['#e0c58a','#a4cf91','#94cbb7'],icons:['bow','slow','poison'],paths:['Olho do falcão','Passos da vigília','Toxinas e armadilhas'],focus:['Precisão e crítico','Mobilidade e evasão','Veneno e controle'],synergy:['Disparo de precisão','Recuo tático','Toxina recuperadora']},
 mage:{accent:'#b9a9ef',colors:['#f0aa80','#9ed8f3','#b9a9ef'],icons:['fire','ice','arcane'],paths:['Fornalha dos mártires','Círculo do inverno','Constelação do éter'],focus:['Fogo e explosão','Gelo e controle','Mana e convergência'],synergy:['Combustão','Prisma glacial','Convergência elemental']},
 cleric:{accent:'#efd296',colors:['#efd296','#a7d7ba','#b3c5ee'],icons:['holy','hp','guard'],paths:['Tribunal da luz','Liturgia da misericórdia','Voto de proteção'],focus:['Julgamento e dano','Cura e recuperação','Guarda e proteção'],synergy:['Veredito sagrado','Misericórdia','Voto inabalável']},
 necro:{accent:'#a3d5bc',colors:['#a3d5bc','#dc99ae','#b9a0e7'],icons:['dark','bleed','poison'],paths:['Ossuário de comando','Pacto vital','Livro da decadência'],focus:['Invocações e comando','Drenagem e sustento','Maldições e veneno'],synergy:['Comando funerário','Pacto de sangue','Decomposição']}
};
let talentTab95='tree';
const canChangeTalents=c=>!c.activity||['hunt','dungeon','boss'].includes(c.activity.mode);
const masteryForms={
 power:{name:'Potência',preview:'+7% no efeito, +10% de mana',details:'Aumenta dano, cura ou bônus em 7%. Com 120 conjurações, o bônus passa a 12%. O custo de mana aumenta em 10%.'},
 flow:{name:'Fluidez',preview:'Menos mana e, no domínio, menos recarga',details:'Reduz o custo de mana em 12%. Com 120 conjurações, a redução passa a 21% e a recarga cai 1 segundo, respeitando o mínimo de 3 segundos.'}
};
function talentMastery(n,c){
 if(!n.active)return '';
 const casts=c.casts[n.id]||0,selected=c.forms[n.id],switchCost=60+c.level*3;
 const limit=casts<30?30:120,locked=!n.rank||casts<30;
 const forms=Object.entries(masteryForms).map(([id,form])=>{
  const inactive=locked||!canChangeTalents(c)||c.catchupSeconds||selected===id||selected&&c.gold<switchCost;
  return '<article class="talent-mastery-form'+(selected===id?' active':'')+'"><h5>'+form.name+'</h5><p>'+esc(form.preview)+'</p>'+
   '<button type="button" data-act="skillForm" data-id="'+esc(n.id)+'" data-form="'+id+'" '+(inactive?'disabled':'')+'>'+
   (selected===id?'Selecionada':selected?'Trocar · '+nf(switchCost)+' ◈':'Escolher')+'</button></article>';
 }).join('');
 return '<section class="talent-mastery"><header><h4>Maestria da habilidade</h4><button type="button" class="secondary" data-mastery-tip="'+esc(n.id)+'" aria-label="Como funciona a maestria">?</button></header>'+
  '<progress aria-label="Progresso de maestria da habilidade" max="'+limit+'" value="'+Math.min(casts,limit)+'"></progress>'+
  '<p>'+nf(casts)+' conjurações · '+(casts>=120?'Domínio alcançado':casts>=30?'Forma desbloqueada · domínio em 120':'Desbloqueia com 30')+'</p><div class="talent-mastery-forms">'+forms+'</div></section>';
}
function talents(){
 const c=data.character,all=c.talentTree.flatMap(p=>p.nodes),lookup=new Map(all.map(n=>[n.id,n]));
 if(talentPath61>=c.talentTree.length)talentPath61=0;
 const path=c.talentTree[talentPath61],theme=themes64[c.cls],pathColor=theme.colors[talentPath61]||theme.accent;
 const spent=Object.values(c.talents).reduce((a,b)=>a+b,0),cost=100+50*c.level+25*spent;
 const identity=c.vocationIdentity||{};
 const visible=path.nodes.filter(n=>talentFilter61==='all'||talentFilter61==='active'&&n.active||talentFilter61==='passive'&&!n.active||talentFilter61==='learned'&&n.rank>0||talentFilter61==='ready'&&n.available);
 if(!visible.some(n=>n.id===talentSelected61))talentSelected61=visible.find(n=>n.available)?.id||visible[0]?.id||null;
 const selected=lookup.get(talentSelected61),depths=new Map();
 const depth=(id,seen=new Set())=>{if(depths.has(id))return depths.get(id);if(seen.has(id))return 0;const n=lookup.get(id);if(!n)return 0;const next=new Set(seen).add(id),d=n.req.length?1+Math.max(...n.req.map(k=>depth(k,next))):0;depths.set(id,d);return d;};
 const groups=new Map();for(const n of visible){const d=depth(n.id);if(!groups.has(d))groups.set(d,[]);groups.get(d).push(n);}
 const glyph=n=>n.active?abilityIcon(n):skillIcon63(theme.icons[talentPath61]||'attr',pathColor);
 const tile=n=>'<button type="button" class="codex62-node tal47-node tal96-node '+(n.rank===n.max?'max':n.rank?'learned':n.available?'ready':'locked')+(n.id===talentSelected61?' selected':'')+(n.active?' is-active':' is-passive')+'" data-node-color="'+pathColor+'" data-node62="'+esc(n.id)+'" aria-pressed="'+(n.id===talentSelected61)+'" title="'+esc(talentText61(n))+'"><span class="tal47-symbol">'+glyph(n)+'</span><span class="tal47-nodecopy"><small>'+(n.active?'ATIVA':'PASSIVA')+' · Nv. '+n.level+'</small><b>'+esc(n.name)+'</b><span class="tal47-ranks">'+Array.from({length:n.max},(_,i)=>'<i class="'+(i<n.rank?'on':'')+'"></i>').join('')+'</span></span><strong>'+n.rank+'/'+n.max+'</strong></button>';
 const req=n=>'<div class="tal47-req '+(c.level>=n.level?'ok':'')+'"><span>Nível do personagem</span><b>'+c.level+'/'+n.level+'</b></div>'+n.req.map(id=>{const parent=lookup.get(id),need=Math.min(2,parent?.max||2);return '<div class="tal47-req '+((parent?.rank||0)>=need?'ok':'')+'"><button class="tal47-link" type="button" data-jump62="'+esc(id)+'">'+esc(parent?.name||id)+'</button><b>'+(parent?.rank||0)+'/'+need+'</b></div>';}).join('');
 const n=selected,max=n?Math.min(c.freeTalents,n.max-n.rank):0,allowed=n&&n.available&&canChangeTalents(c)&&!c.catchupSeconds;
 const detailBody=n
  ?'<div class="tal47-detailhead tal96-head"><span class="tal47-symbol">'+glyph(n)+'</span><div><small>'+(n.active?'HABILIDADE ATIVA':'TALENTO PASSIVO')+' · '+esc(theme.paths[talentPath61]||path.name)+'</small><h3>'+esc(n.name)+'</h3></div><strong>'+n.rank+'/'+n.max+'</strong></div>'+
   '<p class="tal47-state '+(n.rank===n.max?'max':n.available?'ready':'locked')+'">'+(n.rank===n.max?'Dominado':n.available?'Disponível':n.rank?'Aprendido':'Bloqueado')+'</p>'+
   talentTags61(n)+talentMetrics61(n)+
   '<h4>'+(n.rank?'Efeito atual':'Efeito ao aprender')+'</h4>'+
   '<div class="tal96-desc">'+(n.active
    ?'<p>'+esc(n.desc||n.skill?.name||'')+'</p>'+(n.rider?'<p class="tal96-rider"><b>Extra:</b> '+esc(n.rider.label)+(typeof n.rider.value==='number'?(Math.abs(n.rider.value)<1?' · '+nf(n.rider.value*100)+'%':' · '+nf(n.rider.value)):' · '+esc(String(n.rider.value)))+'</p>':'')+(n.activeHint?'<p class="tal96-rider"><b>Bônus condicional:</b> +'+nf(n.activeHint.bonus*100)+'% se '+esc(n.activeHint.when)+'</p>':'')+(n.synergy?'<p class="tal96-syn"><b>'+esc(n.synergy.name)+'</b> · '+esc(n.synergy.condition)+' → '+esc(n.synergy.effect)+'</p>':'')
    :'<p>'+esc(n.desc||'')+'</p>'+(n.passive&&n.rank?'<p class="tal96-rider"><b>Total investido:</b> '+esc(n.passive.label)+' · '+nf(n.passive.total)+'</p>':'')+(n.synergy?'<p class="tal96-syn"><b>'+esc(n.synergy.name)+'</b> · '+esc(n.synergy.condition)+' → '+esc(n.synergy.effect)+'</p>':'')
   )+'</div>'+
   '<h4>Requisitos</h4>'+req(n)+
   '<div class="tal47-buy"><button class="primary" data-act="talent" data-id="'+esc(n.id)+'" data-points61="1" '+(!allowed?'disabled':'')+'>'+(n.rank===n.max?'Dominado':!n.available?'Requisitos pendentes':!c.freeTalents?'Sem pontos':'+1 ponto')+'</button><button class="secondary" data-act="talent" data-id="'+esc(n.id)+'" data-points61="'+max+'" '+(!allowed||max<2?'disabled':'')+'>Investir +'+max+'</button></div>'+
   talentMastery(n,c)
  :'<p class="muted">Nenhum talento neste filtro.</p>';
 const learnedActive=all.filter(x=>x.active&&x.rank).length,learnedPassive=all.filter(x=>!x.active&&x.rank).length;
 const pathPts=path.nodes.reduce((s,node)=>s+node.rank,0);
 const tips=(identity.tips||[]).map(t=>'<li>'+esc(t)+'</li>').join('');
 const tabs='<nav class="tal96-tabs" aria-label="Visões de talentos">'+
  [['tree','Árvore'],['synergy','Sinergias'],['actives','Ativas']].map(([k,label])=>
   '<button type="button" data-tal96-tab="'+k+'" aria-pressed="'+(talentTab95===k)+'">'+label+'</button>'
  ).join('')+'</nav>';
 const hero=
  '<section class="forge75-block tal95-hero tal96-hero">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">'+vocationCrest(c.cls,theme.accent)+'</span>'+
    '<div><b>'+esc(voc[c.cls])+'</b><small>'+esc(identity.fantasy||theme.focus[talentPath61]||'Especialização')+'</small></div>'+
    '<div class="tal95-meta">'+
     '<span class="px-chip px-mono" title="Pontos livres">'+nf(c.freeTalents)+' livres</span>'+
     '<span class="px-chip px-mono" title="Pontos investidos">'+nf(spent)+' investidos</span>'+
     '<span class="px-chip px-mono">'+learnedActive+' ativas · '+learnedPassive+' passivas</span>'+
    '</div></header>'+
   '<p class="tal95-lead">'+(identity.role?'<b>'+esc(identity.role)+'</b> · ':'')+esc(identity.attrs||'')+(identity.fantasy?' · '+esc(identity.fantasy):'')+'</p>'+
   tabs+
   '<div class="tal95-hero-actions">'+
    '<button class="secondary tal47-reset" data-act="resetTalents" '+(!canChangeTalents(c)||c.catchupSeconds||!spent||c.gold<cost?'disabled':'')+'>Redistribuir · '+nf(cost)+' ◈</button>'+
    '<button type="button" class="secondary" data-open65="sub">Subclasses</button>'+
   '</div>'+
  '</section>';
 const pathNav='<nav class="tal47-paths tal95-paths" aria-label="Caminhos de talento">'+c.talentTree.map((p,i)=>{
  const color=theme.colors[i]||theme.accent,pts=p.nodes.reduce((s,node)=>s+node.rank,0);
  return '<button type="button" data-path61="'+i+'" data-tal47-path="'+i+'" aria-pressed="'+(talentPath61===i)+'" data-node-color="'+color+'">'+
   '<span class="tal47-symbol">'+skillIcon63(theme.icons[i]||'arcane',color)+'</span>'+
   '<span><b>'+esc(theme.paths[i]||p.name)+'</b><small>'+esc(theme.focus[i]||'Especialização')+'</small>'+
   '<small>'+pts+' pts · '+(theme.synergy?.[i]?esc(theme.synergy[i]):'Sinergia do caminho')+'</small></span></button>';
 }).join('')+'</nav>';
 const filters='<div class="tal47-tools tal95-tools"><nav aria-label="Filtros">'+
  [['all','Todos'],['active','Ativas'],['passive','Passivas'],['ready','Disponíveis'],['learned','Aprendidos']].map(([k,label])=>
   '<button type="button" data-tfilter62="'+k+'" data-tal47-filter="'+k+'" aria-pressed="'+(talentFilter61===k)+'">'+label+'</button>'
  ).join('')+'</nav></div>';
 const treePane=
  '<section class="forge75-block tal47-tree tal95-tree">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">▣</span>'+
    '<div><b>'+esc(theme.paths[talentPath61]||path.name)+'</b><small>'+esc(theme.focus[talentPath61]||'')+' · '+pathPts+' pts neste caminho</small></div>'+
    '<span class="px-chip px-mono">'+visible.length+'/'+path.nodes.length+'</span></header>'+
   '<div class="tal47-legend"><span>Disponível</span><span>Investido</span><span>Bloqueado</span></div>'+
   '<div class="tal47-grid"><svg class="tal47-edges" aria-hidden="true"></svg>'+
   [...groups].sort((a,b)=>a[0]-b[0]).map(([d,nodes])=>'<div class="tal47-tier"><small>ETAPA '+(d+1)+'</small><div>'+nodes.map(tile).join('')+'</div></div>').join('')+
   (visible.length?'':'<p class="tal47-empty">Nenhum talento neste filtro.</p>')+
   '</div></section>';
 const detailPane='<aside class="forge75-block tal47-details tal95-details tal96-details codex62-detail">'+
  '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">◎</span><div><b>Inspeção</b><small>Métricas, tags, requisitos e maestria</small></div></header>'+
  detailBody+'</aside>';
 const synergyPane=
  '<section class="forge75-block tal95-synergy">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">✦</span>'+
    '<div><b>Sinergias da vocação</b><small>Cada caminho reforça uma condição de combate</small></div></header>'+
   '<div class="tal95-syn-grid">'+c.talentTree.slice(0,3).map((p,i)=>{
    const root=p.nodes.find(node=>!node.active)||p.nodes[0];
    const syn=root?.synergy;
    const color=theme.colors[i]||theme.accent;
    return '<article class="tal95-syn-card" style="--node:'+color+'">'+
     '<span class="tal47-symbol">'+skillIcon63(theme.icons[i]||'arcane',color)+'</span>'+
     '<div><b>'+esc(theme.paths[i]||p.name)+'</b><small>'+esc(theme.focus[i]||'')+'</small>'+
     (syn?'<p><b>'+esc(syn.name)+'</b> · '+esc(syn.condition)+' → '+esc(syn.effect)+'</p>':
      '<p class="muted">Aprenda a passiva raiz para ativar a sinergia.</p>')+
     '</div></article>';
   }).join('')+'</div>'+
   (tips?'<ul class="tal95-tips">'+tips+'</ul>':'')+
  '</section>';
 const activesPane=
  '<section class="forge75-block tal96-actives">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">⚔</span>'+
    '<div><b>Habilidades ativas</b><small>Aprenda, melhore e prepare a rotação</small></div></header>'+
   '<div class="tal96-active-grid">'+all.filter(x=>x.active).map(node=>{
    const color=theme.colors[node.pathIndex]||theme.accent;
    return '<article class="tal96-active-card'+(node.rank?' learned':'')+(node.id===talentSelected61?' selected':'')+'" style="--node:'+color+'">'+
     '<button type="button" data-node62="'+esc(node.id)+'" class="tal96-active-pick">'+
      '<span class="tal47-symbol">'+abilityIcon(node)+'</span>'+
      '<div><small>'+(node.rank?'Grau '+node.rank+'/'+node.max:'Não aprendida')+' · Nv. '+node.level+'</small><b>'+esc(node.name)+'</b>'+
      talentTags61(node)+
      '<p>'+esc(talentText61(node).split(' · ').slice(0,4).join(' · '))+'</p></div>'+
     '</button></article>';
   }).join('')+'</div></section>';
 const treeBody=hero+
  '<section class="forge75-block tal95-paths-block">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">1</span>'+
    '<div><b>Caminhos</b><small>Especialize ativas e passivas por escola</small></div></header>'+
   pathNav+filters+
  '</section>'+
  '<div class="tal47-work tal95-work tal96-work">'+treePane+detailPane+'</div>'+
  '<p class="tal47-foot">Saldo: '+nf(c.gold)+' ouro · Maestria '+c.skill+' · Combos e status agora alimentam o recurso de vocação.</p>';
 const body=talentTab95==='synergy'?hero+synergyPane:talentTab95==='actives'?hero+activesPane+detailPane:treeBody;
 return '<div id="content-talent" class="tal47 tal95 tal96" data-vocation-color="'+theme.accent+'" data-path-color="'+pathColor+'" style="--sheet-accent:'+theme.accent+'">'+body+'</div>';
}

const elementNames={physical:'Físico',fire:'Fogo',ice:'Gelo',shock:'Elétrico',arcane:'Arcano',holy:'Sagrado',dark:'Sombrio',poison:'Veneno',bleed:'Sangramento'};
function equipmentSockets(d,c){
 const runes=d.runes||[],count=Math.max(d.sockets||0,runes.length);
 if(!count)return '';
 const sockets=Array.from({length:count},(_,i)=>{
  const id=runes[i],rune=c.runeCatalog?.[id],position='Encaixe '+(i+1);
  return {label:position+': '+(id?rune?.name||'Runa':'vazio'),filled:!!id,rune};
 });
 return '<h4>Encaixes <span>'+runes.filter(Boolean).length+' / '+count+'</span></h4><ol class="item-tooltip-sockets">'+sockets.map(({label,filled,rune})=>
  '<li aria-label="'+esc(label)+'"><span aria-hidden="true" class="item-tooltip-socket'+(filled?' filled rarity61-'+(rune?.rarity??0):'')+'"></span></li>'
 ).join('')+'</ol>'+sockets.filter(socket=>socket.filled).map(({label,rune})=>
  '<div class="item-tooltip-rune rarity61-'+(rune?.rarity??0)+'">'+runeIcon(rune)+'<strong>'+esc(label)+'</strong>'+(rune?.desc?'<p>'+esc(rune.desc)+'</p>':'')+'</div>'
 ).join('');
}
function itemPowerDesc(meta,value){
 if(!meta)return '';
 if(typeof meta.desc==='function')return meta.desc(value);
 const raw=meta.tpl||meta.desc||'';
 return String(raw).replaceAll('{v}',String(value));
}
function itemPerkBlock(d,c){
 const power=d.power,perkKey=d.perk;
 const powerMeta=power?.key?c.powerCatalog?.[power.key]:null;
 const perkMeta=perkKey?c.perkCatalog?.[perkKey]:null;
 const bits=[];
 if(powerMeta&&Number.isFinite(power.value))bits.push('<div class="item-perk-hit is-power"><span class="item-perk-mark" aria-hidden="true">✦</span><div><b>'+esc(powerMeta.name)+'</b><p>'+esc(itemPowerDesc(powerMeta,power.value))+'</p></div></div>');
 if(perkMeta)bits.push('<div class="item-perk-hit is-perk"><span class="item-perk-mark" aria-hidden="true">◆</span><div><b>'+esc(perkMeta.name)+'</b><p>'+esc(perkMeta.desc||'')+'</p></div></div>');
 if(d.unique)bits.push('<div class="item-perk-hit is-unique"><span class="item-perk-mark" aria-hidden="true">♛</span><div><b>Único</b><p>Peça nomeada · perk e poder garantidos.</p></div></div>');
 return bits.length?'<div class="item-perk-stack">'+bits.join('')+'</div>':'';
}
function itemDetails(i){
 const d=i.data||{},c=data.character,relic=c.relicCatalog?.[d.relic];
 const attributes=Object.entries(d.mods||{}).filter(([,value])=>Number.isFinite(value)&&value!==0)
  .map(([key,value])=>[itemStatName(key),itemStatValue(key,value)]);
 return '<details class="item53-details rarity61-'+i.rarity+'"><summary>Detalhes</summary>'+
  itemPerkBlock(d,c)+
  tooltipRows([['Vocação',voc[d.vocation]||'Todas'],['Refino',d.refine?['','I','II','III'][d.refine]:'Sem refino'],['Qualidade dos materiais',Number.isFinite(d.materialQuality)?nf(d.materialQuality)+' / 4':null]])+
  (attributes.length?'<h4>Atributos</h4>'+tooltipRows(attributes):'')+
  tooltipEffects('Efeitos especiais',[
   ['Relíquia',relic?.effect],
   ['Encantamento',d.enchant?'Resistência a '+elementNames[d.enchant]+'.':null],
   ['Despertar',d.awake?'Aumenta a potência em 4%.':null],
   ['Corrupção',({power:'Aumenta o dano em 3,5%.',ward:'Aumenta as resistências em 2,5 pontos percentuais.',scar:'Cicatriz sem bônus.'})[d.corrupt]]
  ].filter(([,description])=>description))+equipmentSockets(d,c)+'</details>';
}
function gearMatChips(req,c){
 return '<ul class="gear74-mats">'+(Object.entries(req||{}).map(([k,need])=>{
  const have=c.materials[k]||0,ok=have>=need,{name,grade}=materialInfo(k,c);
  return '<li class="'+(ok?'ok':'short')+'"'+materialTarget(k)+'><b>'+esc(name)+'</b><small>'+esc(rar[grade]||'Especial')+'</small><strong>'+nf(have)+'/'+nf(need)+'</strong></li>';
 }).join('')||'<li class="muted">Sem materiais</li>')+'</ul>';
}
function gearMeter(label,cur,max){
 const cap=Math.max(0,max|0),val=Math.min(Math.max(0,cur|0),cap||cur|0);
 return '<div class="gear74-meter"><span>'+esc(label)+' <b>'+nf(val)+(cap?'/'+nf(cap):'')+'</b></span><progress max="'+(cap||1)+'" value="'+(cap?val:0)+'" aria-label="'+esc(label)+'"></progress></div>';
}
function advancedServices(i,c){
 const q=i.advancedQuotes,d=i.data;if(!q)return '';
 const busy=!!c.activity;
 const row=(a,title,blurb,doneLabel)=>{
  const quote=q[a],done=!!doneLabel,allowed=!done&&quote?.allowed&&!busy;
  return '<div class="gear74-adv'+(done?' is-done':'')+(quote?.allowed?'':' is-locked')+'">'+
   '<div class="gear74-adv-copy"><b>'+esc(title)+'</b><p>'+esc(blurb)+'</p>'+(!done?gearMatChips(quote.req,c):'')+'</div>'+
   '<button type="button" data-act="'+a+'" data-id="'+esc(i.id)+'" '+(allowed?'':'disabled')+'>'+
   (done?esc(doneLabel):esc(title)+' · '+nf(quote.cost)+' ◈')+'</button></div>';
 };
 const corruptDone=d.corrupt?({power:'Poder (+3,5% dano)',ward:'Égide (+2,5 p.p. resistências)',scar:'Cicatriz (sem bônus)'})[d.corrupt]||'Corrompido':null;
 return '<details class="gear74-adv-wrap"><summary>Serviços avançados</summary>'+
  '<div class="gear74-adv-body">'+
  '<p class="gear74-adv-lead">Encantamento, despertar, encaixes extras e corrupção. Exigem cidade e consomem ouro + materiais da cotação.</p>'+
  '<label class="gear74-element"><span>Resistência do encanto</span><select data-element53>'+options(elementNames,d.enchant)+'</select></label>'+
  row('enchant',d.enchant?'Trocar encanto':'Encantar','+6% resistência ao elemento escolhido (+0,3% por tier). Substitui o encanto anterior.')+
  row('awaken','Despertar','+4% potência de habilidades. Exige relíquia, ou Épica+ com aprimoramento +5.',d.awake?'Desperto':null)+
  row('addSocket','Abrir encaixe','Adiciona 1 encaixe de runa (máximo 3).')+
  row('reroll','Recalibrar afixo','Sorteia de novo o último atributo base. Guarda o valor original na primeira vez.')+
  row('corrupt','Corromper','Único e irreversível: +3,5% dano, +2,5 p.p. resistências, ou cicatriz.',corruptDone)+
  '</div></details>';
}
function gearServices(){
 const c=data.character,busy=!!c.activity;
 const stock=Object.entries(c.runeStock||{}).filter(([,n])=>n>0);
 const items=data.items.filter(i=>i.equipped&&!i.starter&&!i.escrow);
 const refineMark=['—','I','II','III'];
 const cards=items.map(i=>{
  const d=i.data,q=i.upgradeQuote,r=i.refineQuote;
  const up=d.upgrade||0,rf=d.refine||0,sock=d.sockets||0,filled=(d.runes||[]).length;
  const mods=Object.entries(d.mods||{}).filter(([,v])=>Number.isFinite(v)&&v!==0)
   .map(([k,v])=>esc(itemStatName(k)+' '+itemStatValue(k,v))).join(' · ');
  const nextUp=up+1,upBlurb=up>=10
   ?'Teto +10 · base ×'+(1+.1*up).toLocaleString('pt-BR',{maximumFractionDigits:1})+'.'
   :'+'+nextUp+' · base ×'+(1+.1*nextUp).toLocaleString('pt-BR',{maximumFractionDigits:1})+' · sucesso garantido.';
  const rfBlurb=rf>=3
   ?'Refino III · +10,5% acumulado.'
   :'Grau '+refineMark[rf+1]+' · +3,5% sobre a base aprimorada.';
  const canUp=q.allowed&&!busy,canRf=r.allowed&&!busy;
  const socketDots=Array.from({length:Math.max(sock,filled)},(_,j)=>{
   const id=d.runes[j],rune=id?c.runeCatalog?.[id]:null;
   return '<span class="gear74-sock'+(id?' filled rarity61-'+(rune?.rarity??0):'')+'" title="'+(id?esc(rune?.name||id):'Encaixe vazio')+'"></span>';
  }).join('')||'<span class="muted">Sem encaixes</span>';
  const installed=(d.runes||[]).map((k,j)=>{
   const rune=c.runeCatalog?.[k];
   return '<div class="gear74-rune rarity61-'+(rune?.rarity??0)+'">'+
    '<div class="gear74-rune-info">'+runeIcon(rune)+'<div><b>'+esc(rune?.name||k)+'</b></div></div>'+
    '<button type="button" class="secondary gear74-danger" data-act="removeRune" data-id="'+esc(i.id)+'" data-index="'+j+'" '+(busy?'disabled':'')+' title="Remove e destrói a runa">Remover</button></div>';
  }).join('');
  const candidates=stock.filter(([k])=>c.runeCatalog[k]?.slot===i.slot).map(([k,n])=>{
   const rune=c.runeCatalog[k],full=filled>=sock;
   return '<div class="gear74-rune rarity61-'+(rune?.rarity??0)+'">'+
    '<div class="gear74-rune-info">'+runeIcon(rune)+'<div><b>'+esc(rune.name)+' ×'+nf(n)+'</b></div></div>'+
    '<button type="button" class="primary" data-act="socketRune" data-id="'+esc(i.id)+'" data-rune="'+esc(k)+'" '+(busy||full?'disabled':'')+' title="'+(full?'Sem encaixe livre':'Custo fixo 25 ◈')+'">Inserir · 25 ◈</button></div>';
  }).join('');
  return '<article class="gear74-card is-compact rarity61-'+i.rarity+'">'+
   '<header class="gear74-head">'+itemIcon(i)+'<div><small>'+esc(slots[i.slot]||i.slot)+' · Equipado</small><b>'+label(i)+'</b></div></header>'+
   '<div class="gear74-meters">'+gearMeter('Aprimoramento',up,10)+gearMeter('Refino',rf,3)+gearMeter('Encaixes',filled,sock)+'</div>'+
   itemDetails(i)+
   (mods?'<p class="gear74-mods">'+mods+'</p>':'')+
   '<div class="gear74-actions">'+
    '<div class="gear74-action'+(canUp?'':' is-disabled')+'">'+
     '<header><small>APRIMORAR</small><b>+'+up+' → '+(up>=10?'máx':'+'+nextUp)+'</b></header>'+
     '<p>'+esc(upBlurb)+'</p>'+gearMatChips(q.req,c)+
     '<button type="button" class="primary" data-act="upgrade" data-id="'+esc(i.id)+'" '+(canUp?'':'disabled')+'>Aprimorar · '+nf(q.cost)+' ◈</button></div>'+
    '<div class="gear74-action'+(canRf?'':' is-disabled')+'">'+
     '<header><small>REFINAR</small><b>'+esc(refineMark[rf])+' → '+(rf>=3?'máx':refineMark[rf+1])+'</b></header>'+
     '<p>'+esc(rfBlurb)+'</p>'+gearMatChips(r.req,c)+
     '<button type="button" class="secondary" data-act="refine" data-id="'+esc(i.id)+'" '+(canRf?'':'disabled')+'>Refinar · '+nf(r.cost)+' ◈</button></div>'+
   '</div>'+
   '<section class="gear74-runes"><header><h4>Runas</h4><div class="gear74-socks" aria-label="Encaixes">'+socketDots+'</div></header>'+
    '<p class="gear74-rune-lead">Slot <b>'+esc(slots[i.slot]||i.slot)+'</b> · inserir 25 ◈ · remover <em>destrói</em> a runa.</p>'+
    (installed||'<p class="muted">Nenhuma runa inserida.</p>')+
    (candidates?'<h5>Estoque compatível</h5>'+candidates:(sock?'<p class="muted">Sem runas compatíveis no estoque.</p>':''))+
   '</section>'+
   advancedServices(i,c)+
  '</article>';
 }).join('');
 const vault=stock.length
  ?'<ul class="gear74-stock">'+stock.map(([k,n])=>{
   const rune=c.runeCatalog[k];
   return '<li class="rarity61-'+(rune?.rarity??0)+'" tabindex="0" data-rune-tip="'+esc(k)+'">'+runeIcon(rune)+'<span><b>'+esc(rune?.name||k)+'</b><small>'+esc(slots[rune?.slot]||'')+' · ×'+nf(n)+'</small></span></li>';
  }).join('')+'</ul>'
  :'<p class="muted">Nenhuma runa no estoque. Chefes finais de dungeons podem conceder runas (~11%).</p>';
 return '<section class="gear74">'+
  '<div class="px-banner"><div><h3>Oficina · Equipados</h3><p>Só peças equipadas. Aprimorar +10%/nível · Refinar +3,5%/grau · Runas por slot.</p></div><span class="px-chip">'+items.length+' peça(s)</span></div>'+
  (cards||'<p class="gear74-empty">Equipe uma peça para aprimorar, refinar ou inserir runas.</p>')+
  '<div class="gear74-vault"><h3>Runas guardadas</h3>'+vault+'</div></section>';
}
const craftQuoteRequests=new WeakMap();
const forgeKindLabels={mob:'Monstro',mining:'Mineração',wood:'Lenhador',herb:'Herbalismo'};
const forgeKindGlyph={mob:'⚔',mining:'⛏',wood:'🪓',herb:'🌿'};
function forgeMatThumb(kind,zone){
 const src=window.eldoria52Art?.materials?.[kind+':'+zone];
 if(src)return '<img class="forge72-ico" src="'+esc(src)+'" alt="" width="28" height="28" loading="lazy">';
 return '<span class="forge72-ico forge72-ico-glyph" aria-hidden="true">'+forgeKindGlyph[kind]+'</span>';
}
function paintForgeGrade(field){ /* forge48-ui */
 if(!field)return;
 const grade=Number(field.value)||0;
 const tint=['#b9bec6','#88c88f','#7aaff0','#c29ae5','#efc36e'][grade];
 field.classList.remove('rarity61-0','rarity61-1','rarity61-2','rarity61-3','rarity61-4');
 field.classList.add('rarity61-'+grade);
 field.style.setProperty('--rar61',tint);
}
function refreshCraftQuote(form){
 const output=form.querySelector('[data-craft-quote]');
 if(!output)return;
 const {zone,slot,baseId}=form.elements;
 const submit=form.querySelector('button[type=submit]');
 if(submit)submit.disabled=true;
 const ticket={};
 craftQuoteRequests.set(form,ticket);
 const params=new URLSearchParams({zone:zone.value,slot:slot?.value??'accessory',kind:slot?'normal':'rare',baseId:baseId?.value||''});
 for(const kind of ['mob','mining','wood','herb']){
  const grade=form.elements['grade_'+kind];
  if(grade){params.set(kind,grade.value);paintForgeGrade(grade);}
 }
 output.textContent='Calculando…';
 request('/craft-quote?'+params).then(q=>{
  if(!form.isConnected||craftQuoteRequests.get(form)!==ticket)return;
  const percent=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
  const ingredients=new Map(Object.entries(q.req).map(([key,count])=>[key.split(':')[0],count]));
  for(const kind of ['mob','mining','wood','herb']){
   const field=form.elements['grade_'+kind];
   if(!field)continue;
   const needed=ingredients.get(kind);
   const row=field.closest('[data-forge-mat]')||field.closest('label');
   if(row)row.hidden=!needed;
   for(const option of field.options){
    const key=kind+':'+zone.value+':'+option.value;
    option.textContent=rar[Number(option.value)]+(needed?' · '+nf(q.stock[key]||0)+' / '+nf(needed):'');
   }
   paintForgeGrade(field);
  }
  const band=form.querySelector('[data-forge-band]');
  if(band){
   const z=Number(zone.value);
   band.innerHTML='<span class="forge72-band-ico" aria-hidden="true">⚒</span><div><b>Peça Nv. '+nf(q.level)+'</b><small>Faixa '+nf(q.levelMin)+'–'+nf(q.levelMax)+' · '+esc(regions[z])+'</small></div>'+
    (q.qualityLabel?'<span class="forge72-chip">'+esc(q.qualityLabel)+'</span>':'');
  }
  const zoneThumb=form.querySelector('[data-forge-zone-art]');
  if(zoneThumb)zoneThumb.src='assets/maps/zone'+Number(zone.value)+'-mini.webp';
  const slotPreview=form.querySelector('[data-forge-slot-ico]');
  if(slotPreview)slotPreview.innerHTML=itemIcon({tier:Number(zone.value),slot:slot?.value??'accessory'})||emblem63('equip');
  for(const kind of ['mob','mining','wood','herb']){
   const thumb=form.querySelector('[data-forge-mat-ico="'+kind+'"]');
   if(thumb)thumb.innerHTML=forgeMatThumb(kind,Number(zone.value));
  }
  const rarColors=['#b9bec6','#88c88f','#7aaff0','#c29ae5','#efc36e'];
  const matRows=Object.entries(q.req).map(([key,count])=>{
   const available=q.stock[key]||0,info=materialInfo(key,data.character),ok=available>=count;
   const grade=Number.isFinite(info.grade)?info.grade:null;
   const tone=grade!=null?' rarity61-'+grade:'';
   const tint=grade!=null?' style="--rar61:'+rarColors[grade]+'"':'';
   return '<div class="forge72-mat'+tone+(ok?' ok':' miss')+'"'+tint+materialTarget(key)+'>'+(info.src?'<img src="'+esc(info.src)+'" alt="" width="32" height="32">':'<span class="forge72-fallback">◆</span>')+
    '<div><b>'+esc(info.name)+'</b><small>'+esc(rar[info.grade]||'Troféu')+'</small></div><strong class="px-mono">'+nf(available)+' / '+nf(count)+'</strong></div>';
  }).join('');
  const blocked=q.checks.filter(c=>!c.ok);
  const checks=blocked.length
   ?'<ul class="forge72-checks-list">'+blocked.map(({label,value})=>'<li class="miss"><span aria-hidden="true">✗</span> '+esc(label)+(value?' · '+esc(value):'')+'</li>').join('')+'</ul>'
   :'<p class="forge72-ready"><span aria-hidden="true">✓</span> Pronto para fabricar</p>';
  if(submit)submit.disabled=!!blocked.length||!!data.character.activity;
  const item={tier:Number(zone.value),slot:slot?.value??'accessory'};
  const base=data.items.find(i=>i.id===baseId?.value);
  const preview='<div class="forge-result forge72-result" data-forge-result>'+itemIcon(item)+'<div><small>PEÇA</small><b>'+esc(slots[item.slot])+'</b><small>Nv. '+nf(q.level)+' · '+esc(voc[data.character.cls])+(q.qualityLabel?' · '+esc(q.qualityLabel):'')+'</small></div></div>';
  const basePreview=base?'<div class="forge-result forge72-result forge72-base-preview">'+itemIcon(base)+'<div><small>BASE</small><b>'+esc(base.name)+'</b><small>Só some no sucesso</small></div></div>':'';
  output.dataset.success=String(q.success);
  output.innerHTML='<div class="forge72-quote-head"><span>Prévia da forja</span><small>'+esc(regions[Number(zone.value)])+'</small></div>'+
   '<div class="forge72-previews">'+preview+basePreview+'</div>'+
   '<div class="forge72-summary">'+
   '<div class="forge72-stat"><span class="forge72-stat-ico" aria-hidden="true">◈</span><b>'+nf(q.cost)+'</b><small>custo</small></div>'+
   '<div class="forge72-stat ok"><span class="forge72-stat-ico" aria-hidden="true">↑</span><b>'+percent(q.success*100)+'</b><small>sucesso</small></div>'+
   '<div class="forge72-stat fail"><span class="forge72-stat-ico" aria-hidden="true">↓</span><b>'+percent((1-q.success)*100)+'</b><small>falha</small></div>'+
   '<div class="forge72-stat"><span class="forge72-stat-ico" aria-hidden="true">✦</span><b>+'+nf(q.xpGain)+'</b><small>XP se ok</small></div>'+
   (q.failRefund?'<div class="forge72-stat"><span class="forge72-stat-ico" aria-hidden="true">↩</span><b>'+nf(q.failRefund)+'</b><small>volta na falha</small></div>':'')+
   '</div>'+
   '<div class="forge72-dual" aria-hidden="true"><i class="ok" style="width:'+(q.success*100)+'%"></i><i class="fail" style="width:'+((1-q.success)*100)+'%"></i></div>'+
   '<div class="forge72-section-label"><span>Materiais necessários</span></div>'+
   '<div class="forge72-mats-needed">'+matRows+'</div>'+
   '<details class="forge72-odds"><summary>Raridade no sucesso</summary><div class="forge72-strip">'+
   q.odds.map((n,i)=>'<i class="rarity61-'+i+'" style="flex:'+Math.max(0.01,n)+';background:var(--rar61)"></i>').join('')+
   '</div><div class="forge72-odds-list">'+q.odds.map((n,i)=>'<span class="rarity61-'+i+'" style="color:var(--rar61)">'+esc(rar[i])+' <b>'+percent(n)+'</b></span>').join('')+'</div></details>'+
   '<div class="forge72-checks">'+checks+'</div>';
  const cta=form.querySelector('[data-forge-cta]');
  if(cta)cta.innerHTML='<span class="forge72-cta-ico" aria-hidden="true">⚒</span><span>'+(form.id==='rare58'?'Fabricar joia':'Fabricar')+' · '+nf(q.cost)+' ◈</span>';
 }).catch(e=>{if(form.isConnected&&craftQuoteRequests.get(form)===ticket)output.textContent=e.message;});
}
let pendingCraftFeedback='';
let forgeRevealBusy=false;
let forgeTab75='craft';
const forgeTabs75=[
 {id:'craft',label:'Fabricar',ico:'⚒',hint:'Receita e bigorna'},
 {id:'stock',label:'Estoque',ico:'🗃',hint:'Materiais na mochila'},
 {id:'guide',label:'Guia',ico:'📜',hint:'Regras e maestria'}
];
/* Shell padrão da Forja — referência de layout para as demais janelas em estágio. */
const hallBlurbs65={
 character:'Ficha, atributos e equipamentos',
 bag:'Mochila, materiais e runas',
 talent:'Caminhos, sinergias e maestria da vocação',
 sub:'Caminhos após a Ascensão',
 achieve:'Títulos e marcos da jornada',
 meta:'Diárias, contratos, temporada, pets e auras',
 pets:'Sprites, buffs e companheiros da Vigília',
 play:'Caça, coleta, dungeon e treino',
 bestiary:'Espécies, domínio e atlas',
 hunt:'Enfrente monstros da região',
 dungeon:'Expedições e torre infinita',
 boss:'Chefes e relíquias',
 city:'Serviços de Vespera',
 train:'Maestria sem XP de personagem',
 prof:'Coleta, maestria e ofícios',
 craft:'Fabricar, estoque e guia',
 merchant:'Venda, recompra e runas',
 vault:'Cofre seguro da cidade',
 market:'Anúncios entre jogadores',
 cons:'Poções e elixires',
 rotation:'Prioridade de habilidades',
 analyzer:'Sessões e DPS',
 log:'Eventos recentes',
 chronicles:'Eventos raros do mundo',
 ranking:'Comparativo de poder',
 guild:'Bandeira, MotD, roster e gestão do líder',
 party:'Grupo leve 2–3 · split em DG e Boss',
 settings:'Interface, som e atalhos'
};
const hallKickers65={
 craft:'Oficina de Vespera',prof:'Oficina de Vespera',merchant:'Praça de Vespera',vault:'Praça de Vespera',market:'Praça de Vespera',
 play:'Atlas de Nethar',dungeon:'Atlas de Nethar',bestiary:'Atlas de Nethar',hunt:'Atlas de Nethar',boss:'Atlas de Nethar',
 character:'Herói de Nethar',bag:'Herói de Nethar',talent:'Herói de Nethar',sub:'Herói de Nethar',achieve:'Herói de Nethar',meta:'Herói de Nethar',pets:'Herói de Nethar',
 cons:'Herói de Nethar',rotation:'Herói de Nethar',city:'Vespera',train:'Vespera',guild:'Vespera',party:'Vespera',
 analyzer:'Campo de batalha',log:'Arquivo',chronicles:'Arquivo',ranking:'Arquivo',settings:'Conta'
};
function hallTabs75(tabs,active,attr='data-hall-tab'){
 return tabs.map(t=>
  '<button type="button" class="forge75-tab'+(t.id===active?' is-on':'')+'" '+attr+'="'+esc(t.id)+'" aria-pressed="'+(t.id===active?'true':'false')+'"'+(t.hint?' title="'+esc(t.hint)+'"':'')+'>'+
  (t.ico?'<span class="forge75-tab-ico" aria-hidden="true">'+t.ico+'</span>':'')+
  '<span class="forge75-tab-label">'+esc(t.label)+'</span></button>'
 ).join('');
}
function hallMetaGold75(c){return '<span class="forge75-gold px-mono" title="Ouro">◈ '+nf(c.gold)+'</span>';}
function hallShell75({id,icon,title,blurb,kicker,meta='',tabs=[],tab='',tabAttr='data-hall-tab',body='',scrollHtml='',feedback=null,extraClass=''}){
 const d=defs65[id]||[icon||'bag',title||id];
 const ico=icon||d[0],ttl=title||d[1];
 const kick=kicker||hallKickers65[id]||'Nethar · Última Vigília';
 const line=blurb!=null?blurb:(hallBlurbs65[id]||'');
 const key=keys65[id];
 const keyHint=key?'<kbd class="hall76-key" title="Atalho">'+esc(keyLabel65(key))+'</kbd>':'';
 const nav=tabs.length?'<nav class="forge75-tabs" role="tablist" aria-label="Seções de '+esc(ttl)+'">'+hallTabs75(tabs,tab,tabAttr)+'</nav>':'';
 const status=feedback==null?'':('<p data-hall-feedback data-forge-feedback class="forge72-feedback" role="status" '+(feedback?'':'hidden')+'>'+esc(feedback||'')+'</p>');
 const scroll=scrollHtml||('<div class="forge75-pane is-on hall77-body">'+body+'</div>');
 return '<div class="forge72 forge75-hall hall77'+(extraClass?' '+extraClass:'')+'" data-hall-id="'+esc(id)+'">'+
  '<header class="forge75-top">'+
  '<div class="forge75-top-brand"><span class="forge75-top-ico" aria-hidden="true">'+emblem63(ico)+'</span>'+
  '<div><p class="forge75-kicker">'+esc(kick)+'</p><h3>'+esc(ttl)+'</h3>'+(line?'<p>'+esc(line)+'</p>':'')+'</div></div>'+
  '<div class="forge75-top-meta">'+meta+
  '<div class="forge75-top-actions">'+keyHint+
  '<button type="button" class="secondary" data-hall-refresh data-hall-id="'+esc(id)+'" title="Atualizar" aria-label="Atualizar '+esc(ttl)+'">↻</button>'+
  '<button type="button" class="forge75-close" data-hall-close data-hall-id="'+esc(id)+'" title="Fechar" aria-label="Fechar '+esc(ttl)+'">×</button>'+
  '</div></div></header>'+nav+status+
  '<div class="forge75-scroll">'+scroll+'</div></div>';
}
function bindHallShell75(panel,id){
 panel.querySelectorAll('[data-hall-close]').forEach(btn=>btn.onclick=()=>close65(btn.dataset.hallId||id));
 panel.querySelectorAll('[data-hall-refresh]').forEach(btn=>btn.onclick=()=>run(async()=>{
  const target=btn.dataset.hallId||id;
  data=await request('/state');display();await renderPanel(target);status('Dados atualizados.');
 }));
}
function setForgeTab75(root,tab){
 if(tab==='queue')tab='craft';
 if(!root||!forgeTabs75.some(t=>t.id===tab))return;
 forgeTab75=tab;
 for(const btn of root.querySelectorAll('[data-forge-tab]')){
  const on=btn.dataset.forgeTab===tab;
  btn.setAttribute('aria-pressed',String(on));
  btn.classList.toggle('is-on',on);
 }
 for(const pane of root.querySelectorAll('[data-forge-pane]')){
  const on=pane.dataset.forgePane===tab;
  pane.hidden=!on;
  pane.classList.toggle('is-on',on);
 }
 const scroll=root.querySelector('.forge75-scroll');
 if(scroll)scroll.scrollTop=0;
}
const craftQueue=[];
let craftQueueBusy=false;
let craftQueueStop=false;
function reduceForgeMotion(){
 try{return matchMedia('(prefers-reduced-motion: reduce)').matches||localStorage.getItem('eldoria-scene-motion')==='reduced';}catch{return false;}
}
function forgeItemPreview(raw){
 if(!raw)return null;
 if(raw.data?.mods)return raw;
 const bag=raw.id?data?.items?.find(i=>i.id===raw.id):null;
 if(bag)return bag;
 return {...raw,data:{mods:raw.mods||{},materialQuality:raw.materialQuality,vocation:raw.vocation,upgrade:raw.upgrade,refine:raw.refine}};
}
function forgeCraftedCard(raw){
 const item=forgeItemPreview(raw);
 if(!item)return '';
 const mods=item.data?.mods||item.mods||{};
 const attrs=Object.entries(mods).filter(([,v])=>Number.isFinite(v)&&v!==0)
  .map(([k,v])=>'<li><span>'+esc(itemStatName(k))+'</span><b>'+esc(itemStatValue(k,v))+'</b></li>').join('');
 const color=tooltipRarity[item.rarity]||'#efc36e';
 return '<article class="forge73-item rarity61-'+item.rarity+'" style="--rar61:'+color+'">'+
  itemIcon(item)+
  '<div class="forge73-item-meta"><small>'+esc(rar[item.rarity]||'')+' · Nv. '+nf(item.level)+(item.slot?' · '+esc(slots[item.slot]||''):'')+'</small>'+
  '<b>'+esc(item.name||'Peça forjada')+'</b></div>'+
  (attrs?'<ul class="forge73-attrs">'+attrs+'</ul>':'')+
  '</article>';
}
function showCraftFloat(raw){
 const item=forgeItemPreview(raw);
 document.querySelectorAll('.forge74-float').forEach(el=>el.remove());
 if(!item)return;
 const el=document.createElement('aside');
 el.className='forge74-float rarity61-'+item.rarity;
 el.style.setProperty('--rar61',tooltipRarity[item.rarity]||'#efc36e');
 el.setAttribute('role','status');
 el.innerHTML=forgeCraftedCard(item)+'<button type="button" class="secondary" aria-label="Fechar">×</button>';
 el.querySelector('button').onclick=()=>el.remove();
 document.body.append(el);
 requestAnimationFrame(()=>el.classList.add('is-in'));
 const calm=reduceForgeMotion();
 setTimeout(()=>el.classList.add('is-out'),calm?2200:3600);
 setTimeout(()=>el.remove(),calm?2800:4200);
}
function playForgeReveal({ok,message,chance=.6,item=null,queued=false}){
 return new Promise(resolve=>{
  document.querySelector('.forge73-reveal')?.remove();
  forgeRevealBusy=true;
  const remaining=craftQueue.length;
  const overlay=document.createElement('div');
  overlay.className='forge73-reveal';
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-labelledby','forge73-title');
  overlay.innerHTML='<div class="forge73-card">'+
   '<h3 id="forge73-title">Forjando…</h3>'+
   (queued||remaining?'<p class="forge73-queue-note">Fila · '+(remaining+1)+' restante(s)</p>':'')+
   '<div class="forge73-race">'+
   '<div class="forge73-lane ok"><div class="forge73-lane-head"><span>Sucesso</span><b data-forge73-ok>0%</b></div><div class="forge73-bar"><i data-forge73-ok-bar></i></div></div>'+
   '<div class="forge73-lane fail"><div class="forge73-lane-head"><span>Falha</span><b data-forge73-fail>0%</b></div><div class="forge73-bar"><i data-forge73-fail-bar></i></div></div>'+
   '</div>'+
   '<p class="forge73-status" data-forge73-status>O metal responde…</p>'+
   '<div class="forge73-finale" data-forge73-finale hidden></div>'+
   '<button type="button" class="secondary" data-forge73-close hidden>Continuar</button>'+
   '</div>';
  document.body.append(overlay);
  const okBar=overlay.querySelector('[data-forge73-ok-bar]');
  const failBar=overlay.querySelector('[data-forge73-fail-bar]');
  const okLbl=overlay.querySelector('[data-forge73-ok]');
  const failLbl=overlay.querySelector('[data-forge73-fail]');
  const statusEl=overlay.querySelector('[data-forge73-status]');
  const finale=overlay.querySelector('[data-forge73-finale]');
  const close=overlay.querySelector('[data-forge73-close]');
  let settled=false;
  const finish=()=>{
   if(settled)return;
   settled=true;
   forgeRevealBusy=false;
   overlay.remove();
   resolve();
  };
  close.onclick=finish;
  const showResult=()=>{
   overlay.classList.add(ok?'forge73-win':'forge73-lose');
   statusEl.textContent=ok?'A peça toma forma.':'O metal cede.';
   finale.hidden=false;
   finale.className='forge73-finale '+(ok?'ok':'fail');
   finale.innerHTML='<b>'+(ok?'Sucesso':'Falha')+'</b>'+
    (ok&&item?forgeCraftedCard(item):'<p>'+esc(message||'')+'</p>')+
    (ok&&item&&message?'<p class="forge73-note">'+esc(message)+'</p>':'');
   close.hidden=false;
   close.textContent=remaining?'Próximo ('+remaining+')':'Continuar';
   close.focus();
   window.eldoria52Scene?.cue?.(ok?((item?.rarity||0)>=2?'craft-rare':'forge-ok'):'forge-fail');if(ok&&(item?.rarity||0)>=3)window.eldoria52Scene?.cue?.('rare');
   if(queued||remaining){
    const wait=reduceForgeMotion()?1800:3800;
    setTimeout(()=>{if(overlay.isConnected)finish();},wait);
   }
  };
  const calm=reduceForgeMotion();
  const duration=calm?1800:(queued||remaining?4500:5000);
  const loserCap=calm?Math.round(38+chance*22):42+Math.random()*28;
  const start=performance.now();
  const ease=t=>1-Math.pow(1-t,3);
  const wobble=t=>calm?1:0.92+0.08*Math.sin(t*14+2.1);
  const phrases=ok
   ?['O metal aquece…','A bigorna responde…','A forma se firma…','O brilho sobe…','Quase lá…']
   :['O metal aquece…','A peça treme…','A rachadura avança…','O risco sobe…','O metal cede…'];
  let phrase=0;
  const frame=now=>{
   if(!overlay.isConnected){forgeRevealBusy=false;resolve();return;}
   const u=Math.min(1,(now-start)/duration);
   const win=ease(u)*100;
   const lose=ease(u)*loserCap*wobble(u);
   const okW=ok?win:lose,failW=ok?lose:win;
   okBar.style.width=okW.toFixed(1)+'%';
   failBar.style.width=failW.toFixed(1)+'%';
   okLbl.textContent=Math.round(okW)+'%';
   failLbl.textContent=Math.round(failW)+'%';
   const next=Math.min(phrases.length-1,Math.floor(u*phrases.length));
   if(next!==phrase){phrase=next;statusEl.textContent=phrases[phrase];}
   if(u<1){requestAnimationFrame(frame);return;}
   okBar.style.width=(ok?100:loserCap)+'%';
   failBar.style.width=(ok?loserCap:100)+'%';
   okLbl.textContent=Math.round(ok?100:loserCap)+'%';
   failLbl.textContent=Math.round(ok?loserCap:100)+'%';
   showResult();
  };
  requestAnimationFrame(frame);
 });
}
function craftJobsFromForm(form){
 const f=new FormData(form);
 const qty=Math.max(1,Math.min(20,Math.floor(Number(f.get('qty'))||1)));
 const chance=Number(form.querySelector('[data-craft-quote]')?.dataset.success||.6);
 if(form.id==='rare58'){
  const zone=Number(f.get('zone'));
  const label='Joia · '+(regions[zone]||'Região');
  return Array.from({length:qty},()=>({kind:'rareCraft',zone,baseId:f.get('baseId')||'',chance,label}));
 }
 const zone=Number(f.get('zone')),slot=f.get('slot');
 const label=(slots[slot]||slot)+' · '+(regions[zone]||'Região');
 const grades=Object.fromEntries(['mob','mining','wood','herb'].map(k=>[k,Number(f.get('grade_'+k)||0)]));
 return Array.from({length:qty},()=>({kind:'craft',zone,slot,baseId:f.get('baseId')||'',grades,chance,label}));
}
function paintCraftQueue(){
 const host=document.querySelector('[data-forge-queue]');
 if(!host)return;
 const empty=document.querySelector('[data-forge-queue-empty]');
 const total=craftQueue.length+(craftQueueBusy?1:0);
 if(!total&&!craftQueueBusy){
  host.hidden=true;host.innerHTML='';
  if(empty)empty.hidden=false;
  return;
 }
 host.hidden=false;
 if(empty)empty.hidden=true;
 const rows=craftQueue.slice(0,12).map((job,i)=>'<li><b>'+esc(job.label||'Peça')+'</b><small>#'+(i+1)+'</small></li>').join('');
 host.innerHTML='<header class="forge74-queue-head"><span class="px-mono">'+nf(craftQueue.length)+(craftQueueBusy?' · forjando':'')+'</span>'+
  '<button type="button" class="secondary" data-forge-queue-clear '+(craftQueue.length||craftQueueBusy?'':'disabled')+'>Cancelar fila</button></header>'+
  (craftQueueBusy?'<p class="forge74-queue-live">Fabricando agora…</p>':'')+
  (rows?'<ol class="forge74-queue-list">'+rows+(craftQueue.length>12?'<li class="muted">+ '+(craftQueue.length-12)+' na fila</li>':'')+'</ol>':'');
}
function enqueueCraftJobs(jobs,{start=true}={}){
 if(!jobs.length)return;
 if(craftQueue.length+jobs.length>40){
  status('Fila cheia (máx. 40).');
  return;
 }
 craftQueue.push(...jobs);
 paintCraftQueue();
 if(start)setTimeout(()=>processCraftQueue(),0);
 else status(jobs.length+' adicionado(s) à fila · '+craftQueue.length+' pendente(s).');
}
async function runCraftJob(job){
 const beforeS=data.character.craft.success;
 const payload=job.kind==='rareCraft'
  ?{action:'rareCraft',zone:job.zone,baseId:job.baseId}
  :{action:'craft',zone:job.zone,slot:job.slot,baseId:job.baseId,grades:job.grades};
 data=await request('/action','POST',payload);
 const ok=data.character.craft.success>beforeS;
 const preview=ok?forgeItemPreview(data.character.lastCrafted):null;
 await playForgeReveal({ok,message:data.character.lastEvent,chance:job.chance,item:preview,queued:craftQueue.length>0&&!craftQueueStop});
 if(ok&&preview)showCraftFloat(preview);
 pendingCraftFeedback=data.character.lastEvent;
 status(data.character.lastEvent);
}
async function processCraftQueue(){
 if(craftQueueBusy)return;
 if(busy){setTimeout(()=>processCraftQueue(),0);return;}
 craftQueueBusy=true;
 craftQueueStop=false;
 busy=true;
 paintCraftQueue();
 try{
  while(craftQueue.length&&!craftQueueStop){
   const job=craftQueue.shift();
   paintCraftQueue();
   try{
    await runCraftJob(job);
   }catch(err){
    status(err.message||String(err));
    craftQueue.length=0;
    break;
   }
   display();
   await refresh65();
   paintCraftQueue();
  }
 }finally{
  craftQueueBusy=false;
  busy=false;
  paintCraftQueue();
 }
}
function bindCraftForms(panel,selected){
 for(const form of panel.querySelectorAll('#forge,#rare58')){
  const {zone,slot,baseId}=form.elements,old=selected?.get(form.id);
  if(old&&Array.from(zone.options).some(option=>option.value===old.get('zone'))){
   zone.value=old.get('zone');
   if(slot)slot.value=old.get('slot');
   const z=Number(zone.value);
   baseId.innerHTML=craftBaseOptions(z,slot?.value??'accessory');
   baseId.required=z>0;
   if(Array.from(baseId.options).some(option=>option.value===old.get('baseId')))baseId.value=old.get('baseId');
   for(const kind of ['mob','mining','wood','herb']){
    const grade=form.elements['grade_'+kind];
    if(grade){grade.value=old.get(grade.name)??'0';paintForgeGrade(grade);}
   }
  }else for(const kind of ['mob','mining','wood','herb'])paintForgeGrade(form.elements['grade_'+kind]);
  refreshCraftQuote(form);
 }
}
function renderCraftPanel(panel){
 if(forgeRevealBusy)return;
 const name=data.character.name,same=panel.dataset.crafter===name;
 const selected=new Map();
 if(same)for(const form of panel.querySelectorAll('#forge'))selected.set(form.id,new FormData(form));
 const feedback=pendingCraftFeedback||(same?panel.querySelector('[data-forge-feedback]')?.textContent:'');
 pendingCraftFeedback='';
 panel.dataset.crafter=name;
 panel.innerHTML=forgeShell(feedback);
 bindCraftForms(panel,selected);
 paintCraftQueue();
 setForgeTab75(panel,forgeTab75);
 bindHallShell75(panel,'craft');
 panel.querySelector('.forge75-tabs')?.addEventListener('click',e=>{
  const btn=e.target.closest('[data-forge-tab]');
  if(!btn)return;
  setForgeTab75(panel,btn.dataset.forgeTab);
  paintCraftQueue();
 });
 const zone=panel.querySelector('#forge select[name="zone"]');
 if(forgeTab75==='craft'&&zone&&document.activeElement?.tagName!=='SELECT'&&document.activeElement?.tagName!=='INPUT'){
  requestAnimationFrame(()=>zone.focus({preventScroll:true}));
 }
}
function renderProfPanel(panel){
 const selected=new Map();
 for(const form of panel.querySelectorAll('#rare58,#brew59'))selected.set(form.id,new FormData(form));
 const selectedPotion=selected.get('brew59')?.get('key');
 const tab=profTab72==='talents'?'talents':'gather';
 panel.innerHTML=hallShell75({
  id:'prof',
  meta:hallMetaGold75(data.character),
  tabs:[
   {id:'gather',label:'Coleta',ico:'⛏',hint:'Expedição, escada e maestria'},
   {id:'talents',label:'Talentos',ico:'✦',hint:'Pontos, ferramenta e especialização'}
  ],
  tab,
  tabAttr:'data-proftab72',
  body:tab==='talents'?professionProgress():professions()
 });
 const brew=panel.querySelector('#brew59');
 if(brew){if(selectedPotion&&data.character.potionRecipes[selectedPotion])brew.elements.key.value=selectedPotion;updateBrewQuote(brew);}
 bindCraftForms(panel,selected);
}
function craftBaseOptions(zone,slot){
 if(!zone)return '<option value="">Dispensada no tier 1</option>';
 const bases=data.items.filter(i=>i.craftBaseAvailable&&i.tier===zone-1&&i.slot===slot);
 return '<option value="">'+(bases.length?'Selecione uma peça do tier anterior':'Nenhuma peça elegível')+'</option>'+
  bases.map(i=>'<option value="'+esc(i.id)+'">'+label(i)+'</option>').join('');
}
function forgeMaterialsBag(c,limit=40){
 const mats=Object.entries(c.materials).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).slice(0,limit);
 if(!mats.length)return '<p class="muted">Nenhum material na mochila.</p>';
 return '<div class="px-grid forge71-mats">'+mats.map(([k,v])=>{
  const info=materialInfo(k,c);
  const grade=Number.isInteger(info.grade)?info.grade:0;
  const tint=tooltipRarity[grade]||'#b9bec6';
  return '<article class="px-card forge71-mat rarity61-'+grade+'" style="--rar61:'+tint+'"'+materialTarget(k)+'>'+(info.src?'<img src="'+esc(info.src)+'" alt="" width="32" height="32">':'')+'<div><b>'+esc(info.name)+'</b><small class="px-mono">'+esc(rar[info.grade]||'Troféu')+' · ×'+nf(v)+'</small></div></article>';
 }).join('')+'</div>';
}
function forgeGuidePanel(c){
 const streak=c.craft.failStreak||0;
 const xpLabel=c.craft.level===100?'Máximo':nf(c.craft.xp)+' / '+nf(c.craftXpNeed)+' XP';
 const xpVal=c.craft.level===100?c.craftXpNeed:c.craft.xp;
 const focusBonus=Math.min(5,streak)*3;
 const qualities=['Tosca','Sólida','Refinada','Exímia','Obra-prima'];
 const craftOdds=[
  ['68%','26%','5%','1%','<1%'],
  ['42%','38%','16%','4%','1%'],
  ['18%','36%','34%','10%','2%'],
  ['7%','20%','40%','26%','7%'],
  ['2%','9%','28%','46%','16%']
 ];
 const slotGroups=[
  {title:'Metal · Mineração',ico:'⛏',tone:'metal',slots:'Arma, peitoral, cabeça, calças e mão secundária',primary:'Mineração ×4',secondary:'Madeira ×2'},
  {title:'Madeira · Lenhador',ico:'🪓',tone:'wood',slots:'Luvas e botas',primary:'Lenhador ×4',secondary:'Mineração ×2'},
  {title:'Ervas · Herbalismo',ico:'🌿',tone:'herb',slots:'Anel e amuleto',primary:'Herbalismo ×4',secondary:'Mineração ×2'}
 ];
 return '<div class="forge75-guide-rich">'+
  '<section class="forge75-block forge75-guide-hero">'+
  '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">📜</span><div><b>Guia da Forja</b><small>Maestria, receita, qualidade e risco</small></div></header>'+
  '<div class="forge75-guide-mastery forge72-mastery"><div class="forge72-mastery-head"><b>Maestria de fabricação</b><span class="px-chip">Nv. '+c.craft.level+'/100</span></div>'+
  '<progress aria-label="Maestria de fabricação" max="'+c.craftXpNeed+'" value="'+xpVal+'"></progress>'+
  '<small class="px-mono">'+esc(xpLabel)+'</small></div>'+
  '<div class="forge75-guide-stats">'+
  '<article class="forge75-guide-stat ok"><b>'+nf(c.craft.success)+'</b><small>Sucessos</small></article>'+
  '<article class="forge75-guide-stat fail"><b>'+nf(c.craft.fail)+'</b><small>Falhas</small></article>'+
  '<article class="forge75-guide-stat'+(streak?' hot':'')+'"><b>'+streak+'/5</b><small>Foco'+(focusBonus?' · +'+focusBonus+' p.p.':'')+'</small></article>'+
  '<article class="forge75-guide-stat"><b>'+nf(c.gold)+'</b><small>Ouro</small></article>'+
  '</div></section>'+

  '<div class="forge75-guide-callouts">'+
  '<article class="forge75-guide-callout"><span aria-hidden="true">①</span><div><b>Nível automático</b><p>A peça nasce na faixa da região (ex.: Clareira 1–5). Personagem e maestria precisam alcançar o mínimo da faixa.</p></div></article>'+
  '<article class="forge75-guide-callout accent"><span aria-hidden="true">②</span><div><b>Qualidade decide o risco</b><p>Materiais melhores elevam a qualidade da peça, a chance de sucesso e empurram raridades altas — e pedem chefes a partir de Refinada.</p></div></article>'+
  '<article class="forge75-guide-callout warn"><span aria-hidden="true">③</span><div><b>Falha não é perda total</b><p>Materiais e ouro saem na tentativa. A peça base só some no sucesso. Parte do ouro volta na falha (10–22%).</p></div></article>'+
  '</div>'+

  '<section class="forge75-block forge75-guide-section">'+
  '<header class="forge75-guide-sec-head"><b>Fluxo da oficina</b><small>Três passos no Fabricar</small></header>'+
  '<ol class="forge75-guide-steps">'+
  '<li><b>Receita</b><span>Escolha região e slot. A faixa de nível e a qualidade prevista aparecem no resumo.</span></li>'+
  '<li><b>Materiais</b><span>Defina a raridade de monstro e ofícios. Estoque e custo atualizam na bigorna.</span></li>'+
  '<li><b>Bigorna</b><span>Confira chance, XP, materiais e fabricar ou enfileirar até 20 por lote.</span></li>'+
  '</ol></section>'+

  '<section class="forge75-block forge75-guide-section">'+
  '<header class="forge75-guide-sec-head"><b>Receita de materiais</b><small>Sempre 5 monstro · 4 ofício principal · 2 secundário</small></header>'+
  '<div class="forge75-guide-slots">'+slotGroups.map(g=>
   '<article class="forge75-guide-slot tone-'+g.tone+'"><span class="forge75-guide-slot-ico" aria-hidden="true">'+g.ico+'</span>'+
   '<div><b>'+esc(g.title)+'</b><small>'+esc(g.slots)+'</small>'+
   '<p><em>'+esc(g.primary)+'</em> · '+esc(g.secondary)+' · Monstro ×5</p></div></article>'
  ).join('')+'</div></section>'+

  '<section class="forge75-block forge75-guide-section">'+
  '<header class="forge75-guide-sec-head"><b>Qualidade da peça</b><small>Média ponderada dos 11 materiais (5+4+2)</small></header>'+
  '<div class="forge75-guide-qualities">'+qualities.map((name,i)=>
   '<article class="forge75-guide-quality rarity61-'+i+'" style="--rar61:'+(tooltipRarity[i]||'#b9bec6')+'">'+
   '<b>'+esc(name)+'</b><small>Grau '+i+'</small>'+
   (i>=2?'<span class="forge75-guide-boss">Chefe ×'+(i-1)+'</span>':'<span class="forge75-guide-boss mute">Sem chefe</span>')+
   '</article>'
  ).join('')+'</div>'+
  '<p class="forge75-guide-note">Cada ponto de qualidade soma cerca de <b>+5 p.p.</b> na chance base. Qualidade Refinada+ exige troféu de chefe da mesma região.</p>'+
  '</section>'+

  '<section class="forge75-block forge75-guide-section">'+
  '<header class="forge75-guide-sec-head"><b>Raridade no sucesso</b><small>Tabela por faixa de qualidade</small></header>'+
  '<div class="forge75-guide-odds" role="table" aria-label="Odds de raridade por qualidade">'+
  '<div class="forge75-guide-odds-row head"><span>Qualidade</span><span class="rarity61-0">Comum</span><span class="rarity61-1">Incomum</span><span class="rarity61-2">Raro</span><span class="rarity61-3">Épico</span><span class="rarity61-4">Lendário</span></div>'+
  qualities.map((name,i)=>'<div class="forge75-guide-odds-row"><span>'+esc(name)+'</span>'+
   craftOdds[i].map((v,ri)=>'<span class="rarity61-'+ri+'" style="--rar61:'+(tooltipRarity[ri]||'#b9bec6')+'">'+v+'</span>').join('')+
   '</div>').join('')+
  '</div></section>'+

  '<div class="forge75-guide-grid2">'+
  '<section class="forge75-block forge75-guide-section">'+
  '<header class="forge75-guide-sec-head"><b>Chance de sucesso</b><small>Faixa 40%–96%</small></header>'+
  '<ul class="forge75-guide-list">'+
  '<li><b>~60%</b> com maestria igual à receita e qualidade Tosca.</li>'+
  '<li><b>±2,2 p.p.</b> por nível de diferença entre maestria e receita.</li>'+
  '<li><b>+5 p.p.</b> por grau de qualidade (até Obra-prima).</li>'+
  '<li><b>+3 p.p.</b> por falha seguida (Foco), até 5 · +15 p.p.</li>'+
  '<li>Ferraria (ofício) reforça levemente a chance.</li>'+
  '</ul></section>'+
  '<section class="forge75-block forge75-guide-section">'+
  '<header class="forge75-guide-sec-head"><b>XP, base e fila</b><small>Progressão e economia</small></header>'+
  '<ul class="forge75-guide-list">'+
  '<li>Receitas acima da maestria pagam mais XP; abaixo, menos.</li>'+
  '<li>Falha ainda concede XP (~40%+), para o foco valer a pena.</li>'+
  '<li>Tier 1 (Bosque) dispensa peça base; tier 2+ gasta a base só no sucesso.</li>'+
  '<li>Na falha, a base fica e parte do ouro volta (10% + 3% por grau).</li>'+
  '<li>Enfileirar processa o lote em sequência; cada peça é validada no servidor.</li>'+
  '</ul></section>'+
  '</div>'+
  '</div>';
}
function forgeCraftForm(c){
 const streak=c.craft.failStreak||0;
 const next=forgeNextGoal(c);
 const nextCard=next?'<article class="forge75-next'+(next.done?' is-ready':'')+'"><span class="forge75-next-ico" aria-hidden="true">◎</span><div><b>Próximo objetivo</b><strong>'+esc(next.label)+'</strong>'+(next.hint?'<small>'+esc(next.hint)+'</small>':'')+'</div>'+(next.pct!=null?'<em class="px-mono">'+next.pct+'%</em>':'')+'</article>':'';
 return '<form id="forge" class="forge72-form forge75-form">'+nextCard+
  '<aside class="forge75-rail forge75-rail-left">'+
  '<section class="forge75-block">'+
  '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">1</span><div><b>Receita</b><small>Região e peça</small></div></header>'+
  '<div class="forge72-selects forge72-selects-2">'+
  '<label class="forge72-field forge72-field-media"><span>Região</span><div class="forge72-media"><img data-forge-zone-art src="assets/maps/zone0-mini.webp" alt="" width="36" height="36" loading="lazy"><select name="zone">'+options(regions)+'</select></div></label>'+
  '<label class="forge72-field forge72-field-media"><span>Slot</span><div class="forge72-media"><span data-forge-slot-ico class="forge72-slot-ico">'+emblem63('equip')+'</span><select name="slot">'+options(slots)+'</select></div></label>'+
  '</div>'+
  '<div class="forge72-band" data-forge-band><span class="forge72-band-ico" aria-hidden="true">⚒</span><div><b>Nível automático</b><small>pela faixa da região</small></div></div>'+
  '</section>'+
  '<section class="forge75-block">'+
  '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">2</span><div><b>Materiais</b><small>Qualidade por raridade</small></div></header>'+
  '<div class="forge72-grades forge75-grades">'+['mob','mining','wood','herb'].map(k=>
   '<label class="forge72-field forge72-field-media" data-forge-mat="'+k+'"><span>'+esc(forgeKindLabels[k])+'</span>'+
   '<div class="forge72-media"><span data-forge-mat-ico="'+k+'" class="forge72-mat-ico">'+forgeMatThumb(k,0)+'</span>'+
   '<select name="grade_'+k+'" class="forge72-grade rarity61-0">'+options(rar)+'</select></div></label>'
  ).join('')+'</div>'+
  '<label class="forge72-field forge72-base"><span>Peça base</span><select name="baseId">'+craftBaseOptions(0,'weapon')+'</select></label>'+
  (streak?'<p class="forge72-focus"><span aria-hidden="true">🔥</span> Foco +'+Math.min(5,streak)*3+' p.p. · '+streak+'/5 falhas seguidas</p>':'')+
  '</section>'+
  '</aside>'+
  '<section class="forge75-anvil" aria-label="Bigorna">'+
  '<header class="forge75-block-head forge75-anvil-head"><span class="forge75-step" aria-hidden="true">3</span><div><b>Bigorna</b><small>Prévia e fabricação</small></div></header>'+
  '<div class="forge75-hearth" aria-hidden="true"><span class="forge75-ember"></span><span class="forge75-ember"></span><span class="forge75-ember"></span><div class="forge75-anvil-mark">⚒</div></div>'+
  '<div class="forge75-workbench">'+
  '<div class="forge71-quote forge72-quote" data-craft-quote></div>'+
  '</div>'+
  '<div class="forge74-actions forge75-actions">'+
  '<label class="forge72-field forge74-qty"><span>Quantidade</span><input name="qty" type="number" min="1" max="20" value="1" inputmode="numeric"></label>'+
  '<button type="submit" class="forge72-cta" data-forge-cta '+(c.activity?'disabled':'')+'><span class="forge72-cta-ico" aria-hidden="true">⚒</span><span>Fabricar</span></button>'+
  '<button type="button" class="secondary forge74-enqueue" data-forge-enqueue '+(c.activity?'disabled':'')+'>Enfileirar</button>'+
  '</div></section>'+
  '</form>';
}
function forgeShell(feedback){
 const c=data.character;
 const xpLabel=c.craft.level===100?'Máximo':nf(c.craft.xp)+' / '+nf(c.craftXpNeed)+' XP';
 const xpVal=c.craft.level===100?c.craftXpNeed:c.craft.xp;
 const tab=forgeTabs75.some(t=>t.id===forgeTab75)?forgeTab75:'craft';
 const disc=c.recipeDiscovery||{};
 const newBadge=disc.newCount?'<button type="button" class="recipe-new93" data-act="dismissRecipeNew" title="Novas receitas descobertas">novo '+disc.newCount+'</button>':'';
 const meta='<div class="forge75-mastery-inline" title="Maestria de fabricação"><span class="px-chip">Nv. '+c.craft.level+'</span>'+newBadge+
  '<progress aria-label="Maestria de fabricação" max="'+c.craftXpNeed+'" value="'+xpVal+'"></progress>'+
  '<small class="px-mono">'+esc(xpLabel)+' · '+c.craft.success+'✓ '+c.craft.fail+'✗'+(disc.known?' · '+disc.known+' receitas':'')+'</small></div>'+hallMetaGold75(c);
 const scroll=
  '<div class="forge75-pane forge75-grid'+(tab==='craft'?' is-on':'')+'" data-forge-pane="craft" data-forge-body="craft"'+(tab==='craft'?'':' hidden')+'>'+forgeCraftForm(c)+'</div>'+
  '<div class="forge75-pane'+(tab==='stock'?' is-on':'')+'" data-forge-pane="stock"'+(tab==='stock'?'':' hidden')+'>'+
  '<section class="forge75-block forge75-stock"><header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">🗃</span><div><b>Estoque</b><small>Materiais na mochila</small></div></header>'+forgeMaterialsBag(c,48)+'</section></div>'+
  '<div class="forge75-pane'+(tab==='guide'?' is-on':'')+'" data-forge-pane="guide"'+(tab==='guide'?'':' hidden')+'>'+forgeGuidePanel(c)+'</div>';
 return hallShell75({
  id:'craft',icon:'forge',title:'Forja',blurb:'Use as abas para fabricar, estoque e guia',
  meta,tabs:forgeTabs75,tab,tabAttr:'data-forge-tab',scrollHtml:scroll,feedback,extraClass:'forge75-craft'
 });
}
function forge(){return forgeShell('');}
let marketSlot='all',marketRarity='all',marketSort='recent';
function marketFairTag(price,npc){
 if(!npc||!price)return null;
 const ratio=price/npc;
 if(ratio<.85)return {tone:'deal',label:'Abaixo do NPC',hint:ratio.toFixed(2)+'× venda NPC'};
 if(ratio<=1.6)return {tone:'near',label:'Perto do NPC',hint:ratio.toFixed(2)+'× venda NPC'};
 if(ratio<=3)return {tone:'fair',label:'Preço justo',hint:ratio.toFixed(2)+'× venda NPC'};
 return {tone:'high',label:'Acima do justo',hint:ratio.toFixed(2)+'× venda NPC'};
}
function marketPanel(){
 const d=market;
 const bySlot=items=>items.filter(i=>marketSlot==='all'||i.slot===marketSlot)
  .filter(i=>marketRarity==='all'||String(i.rarity)===String(marketRarity));
 const sortList=items=>{
  const list=items.slice();
  if(marketSort==='priceAsc')list.sort((a,b)=>(a.price||0)-(b.price||0));
  else if(marketSort==='priceDesc')list.sort((a,b)=>(b.price||0)-(a.price||0));
  else if(marketSort==='fair')list.sort((a,b)=>{
   const ra=a.npcValue?Math.abs((a.price||0)/a.npcValue-2):9;
   const rb=b.npcValue?Math.abs((b.price||0)/b.npcValue-2):9;
   return ra-rb;
  });
  return list;
 };
 const fairChip=i=>{
  if(i.price==null||i.npcValue==null)return i.npcValue!=null?'<p class="market71-fair" title="Referência da mercadora">NPC · '+nf(i.npcValue)+' ◈</p>':'';
  const tag=marketFairTag(i.price,i.npcValue);
  return '<p class="market71-fair is-'+tag.tone+'" title="'+esc(tag.hint)+'"><span class="px-chip">'+esc(tag.label)+'</span> NPC '+nf(i.npcValue)+' ◈</p>';
 };
 const tile=(i,detail,action)=>'<article class="market-stock px-card market71-row rarity61-'+i.rarity+'"><div class="market-item" tabindex="0" data-market-item="'+esc(i.id)+'" aria-label="'+esc(i.name+' · '+rar[i.rarity]+' · Nv. '+i.level+(i.price!=null?' · '+nf(i.price)+' ◈':''))+'">'+itemIcon(i)+
  '<div><b>'+esc(i.name)+'</b><small>'+esc(rar[i.rarity])+' · Nv. '+i.level+' · '+esc(slots[i.slot]||i.slot||'Equipamento')+'</small></div></div>'+
  '<div class="px-mono"><span class="px-chip" title="Raridade do equipamento">'+esc(rar[i.rarity])+'</span>'+(i.price!=null?' <span class="px-chip" title="Preço de venda · a taxa de venda é descontada na compra">'+nf(i.price)+' ◈</span>':'')+fairChip(i)+detail+'</div>'+action+'</article>';
 if(marketTab65==='sell'){
  const items=bySlot(d.items);
  const cards=items.map(i=>tile(i,'<p title="Taxa cobrada ao anunciar, sem devolução">Taxa de anúncio · '+nf(i.listingFee)+' ◈ · sugestão '+nf(i.fairHint||Math.max(2,Math.round((i.npcValue||0)*2)))+' ◈</p>',
   '<button type="button" data-market-pick="'+esc(i.id)+'" aria-pressed="false">Selecionar</button>')).join('');
  return '<form id="listing"><label>Equipamento<select name="itemId" required><option value="">Selecionar</option>'+
   items.map(i=>'<option value="'+esc(i.id)+'">'+label(i)+'</option>').join('')+'</select></label>'+
   '<div class="market-grid market71-list">'+(cards||'<p>Nenhum equipamento disponível neste slot.</p>')+'</div>'+
   '<label>Preço<input name="price" type="number" min="2" max="1000000000" required></label>'+
   '<p class="forge71-quote">Taxa de anúncio: 1 ouro por nível, sem devolução. Sugestão justa ≈ 2× venda NPC.</p>'+
   '<p id="quote" aria-live="polite"></p><button type="submit" '+(!items.length?'disabled':'')+'>Anunciar</button></form>';
 }
 const mine=marketTab65==='mine';
 const cards=sortList(bySlot(mine?d.mine:d.offers)).map(i=>mine?
  tile(i,'<p><span class="px-chip">'+esc({open:'Ativo',sold:'Vendido',cancelled:'Cancelado'}[i.status]||i.status)+'</span> Taxa '+nf(i.listingFee)+' ◈</p>',
   i.status==='open'?'<button data-act="cancel" data-id="'+esc(i.id)+'" data-cancel-at="'+i.cancelAt+'">Remover anúncio</button>':''):
  tile(i,'<p title="Vendedor do anúncio">Vendedor · '+esc(i.sellerName)+'</p>'+itemDetails(i),'<button data-act="buy" data-id="'+esc(i.id)+'" data-price="'+i.price+'" title="'+(i.own?'Este anúncio é seu':d.gold<i.price?'Saldo insuficiente':'Comprar por '+nf(i.price)+' ◈')+'" '+(i.own||d.gold<i.price?'disabled':'')+'>Comprar</button>')
 ).join('');
 return '<div class="market-grid market71-list">'+(cards||'<p>Nenhum anúncio com esses filtros.</p>')+'</div>';
}
let marketClock={server:0,observed:0};
function updateMarketCountdown(){
 const now=marketClock.server+performance.now()-marketClock.observed;
 for(const button of document.querySelectorAll('#win-market [data-cancel-at]')){
  const left=Math.max(0,Math.ceil((Number(button.dataset.cancelAt)-now)/1000));
  button.disabled=left>0;
  button.textContent=left?'Remover em '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'Remover anúncio';
 }
}
setInterval(updateMarketCountdown,1000);

const masteryNames={war:'Combate físico',ranger:'Pontaria',mage:'Domínio arcano',cleric:'Fé',necro:'Domínio dos mortos'};
function masteryProgress(c,compact=false){
 const name=masteryNames[c.cls]??'Maestria';
 const maxed=c.skill>=100,pct=maxed?100:Math.min(100,100*(c.skillXp||0)/Math.max(1,c.skillXpNeed||1));
 const label=maxed?'Máximo':nf(c.skillXp)+' / '+nf(c.skillXpNeed)+' XP';
 if(!compact)return '<p class="mastery-progress"><b>'+name+' · Nv. '+c.skill+'/100</b> · '+label+'</p>';
 return '<div class="sheet-meter sheet-meter-mastery'+(maxed?' is-max':'')+'" title="'+esc(name+' · Nv. '+c.skill+'/100 · '+label)+'">'+
  '<div class="sheet-meter-copy"><b>'+esc(name)+'</b><span>Nv. '+c.skill+'/100'+(maxed?' · Máximo':'')+'</span></div>'+
  '<progress max="100" value="'+pct.toFixed(1)+'" aria-label="Progresso de maestria"></progress></div>';
}
const vocationCrests={
 war:'M9 24L21 9l2-2-1 4-11 15m-4-7 8 7M11 14 7 10m14 14-4-4',
 ranger:'M9 7q23 9 0 18V7Zm0 9h16m-3-3 3 3-3 3',
 mage:'M16 6l8 17H8Zm0 3v10m-3-3h6m-7 8 4 4 4-4',
 cleric:'M16 6v17M9 13h14m-13 9q6 7 12 0M8 9l2 2m14-2-2 2',
 necro:'M10 10a6 6 0 0 1 12 0v7l-3 2v4h-6v-4l-3-2Zm3 3h1m4 0h1m-5 8v2m4-2v2'
};
function vocationCrest(cls,color){
 return '<svg class="vocation-crest" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2l12 5v13L16 30 4 20V7Z" fill="'+color+'24" stroke="'+color+'"/>'+
  '<path d="'+vocationCrests[cls]+'" fill="none" stroke="'+color+'" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
function sheet65(c){
 const s=c.stats;
 const seal=({war:'blade',ranger:'bow',mage:'arcane',cleric:'holy',necro:'dark'})[c.cls];
 const accent=themes64[c.cls].accent;
 const stats=[
  ['Vida máxima',s.hp,'','PV totais após equipamentos, talentos e bônus'],['Mana máxima',s.mana,'','Reserva de mana para habilidades'],
  ['Dano',s.damage,'','Dano básico por golpe'],['Defesa',s.def,'','Reduz o dano recebido via armadura'],
  ['Chance de crítico',s.crit*100,'%','Probabilidade de golpe crítico'],['Dano crítico',s.critMult*100,'%','Multiplicador aplicado em críticos'],
  ['Ataque extra',s.haste*100,'%','Chance de um segundo golpe no mesmo turno'],['Tenacidade',s.tenacity*100,'%','Resistência a atordoamento e lentidão'],
  ['Esquiva',s.dodge*100,'%','Chance de anular o golpe inimigo'],['Bônus de cura',s.heal*100,'%','Amplifica curas recebidas e aplicadas'],
  ['Regeneração de mana',s.manaRegen,' PM/s','Mana recuperada por segundo'],['Maestria de combate',c.skill,'','Nível de maestria da vocação']
 ];
 const xpPct=Math.min(100,100*(c.xp||0)/Math.max(1,c.xpNeed||1));
 const free=c.freeAttrs||0;
 const title=c.activeTitle?.name||'Sem título';
 const portrait='<div class="identity13 sheet65"><span class="sheet-atmosphere" aria-hidden="true"></span>'+
  '<div class="sheet-portrait"><img src="'+heroPortrait(c.cls,c.gender)+'" alt=""><span class="sheet-level-badge">Nv. '+c.level+'</span></div>'+
  '<div class="sheet-identity">'+
  '<div class="sheet-identity-top"><small class="sheet-vocation">'+vocationCrest(c.cls,accent)+esc(voc[c.cls])+'</small>'+
  '<span class="sheet-power-inline" title="Poder de combate · índice de ameaça"><small>Poder</small><b>'+nf(c.power)+'</b></span></div>'+
  '<h3>'+esc(c.name)+'</h3>'+
  '<div class="sheet-chips"><span class="sheet-chip sheet-chip-title" title="Título equipado">'+esc(title)+'</span>'+
  '<span class="sheet-chip sheet-chip-role" title="Papel de combate">'+esc(classDesc[c.cls])+'</span></div>'+
  '<div class="sheet-meters">'+
  '<div class="sheet-meter sheet-meter-xp" title="Experiência do personagem"><div class="sheet-meter-copy"><b>Experiência</b><span>'+nf(c.xp)+' / '+nf(c.xpNeed)+'</span></div>'+
  '<progress max="100" value="'+xpPct.toFixed(1)+'" aria-label="Progresso de experiência"></progress></div>'+
  masteryProgress(c,true)+
  '</div></div></div>';
 const exact=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
 const icons=['hp','mp','blade','guard','bow','blade','shock','guard','slow','holy','mp',seal];
 const statCell=([name,value,unit='',hint=''],index)=>'<div class="stat13 sheet-stat" title="'+esc(name+' · '+exact.format(value)+unit+(hint?' · '+hint:''))+'"><span class="sheet-stat-icon">'+skillIcon63(icons[index],accent)+'</span><div><small>'+name+'</small><b class="px-mono">'+nf(Math.round(value))+unit+'</b></div></div>';
 const attributes=Object.entries(s.a||{}).map(([k,n])=>{
  const primary=vocationPrimaryAttribute[c.cls]===k,tone=attributePalette[k]||accent;
  return '<article class="sheet-attr'+(primary?' primary':'')+'" data-attribute-summary="'+esc(k)+'" data-attr="'+esc(k)+'" data-attr-tip="'+esc(k)+'" tabindex="0" style="--attr-tone:'+tone+'" title="'+esc((attrNames67[k]||k)+' · '+attributeDescriptions[k])+'">'+
   '<span class="sheet-attr-ico">'+attributeIcon(k,tone,14)+'</span>'+
   '<span class="sheet-attr-name">'+esc(attrNames67[k]||k)+'</span>'+
   (primary?'<em title="Atributo principal">P</em>':'')+
   '<strong class="px-mono">'+nf(Math.round(n))+'</strong>'+
   '<span class="sheet-attr-hint">'+esc(attributeTags[k][0])+(attributeTags[k][1]?' · '+esc(attributeTags[k][1]):'')+'</span></article>';
 }).join('');
 const idn=c.vocationIdentity||{};
 const sigBlock=idn.fantasy||idn.role
  ?'<section class="sheet-sig forge75-block"><header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">✦</span><div><b>Assinatura · '+esc(voc[c.cls])+'</b><small>'+esc(idn.role||'Papel')+(idn.attrs?' · '+esc(idn.attrs):'')+'</small></div></header>'+
   '<p class="sheet-sig-fantasy">'+esc(idn.fantasy||'')+'</p>'+
   ((idn.tips||[]).length?'<ul class="sheet-sig-tips">'+(idn.tips||[]).slice(0,2).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')+
   '</section>'
  :'';
 return '<section class="vocation-sheet" data-vocation-theme="'+esc(c.cls)+'">'+portrait+sigBlock+
  (attributes?'<header class="sheet-section-head"><h3>Atributos</h3><span class="px-chip'+(free?' sheet-free-chip':'')+'" title="Pontos livres">'+(free?nf(free)+' livres':'Sem pontos')+'</span></header><div class="sheet-attr-grid">'+attributes+'</div>':'')+
  '<header class="sheet-section-head"><h3>Combate</h3></header>'+
  '<div class="stats65 sheet-stats-core">'+stats.slice(0,4).map((stat,index)=>statCell(stat,index)).join('')+'</div>'+
  '<header class="sheet-section-head subtle"><h3>Secundários</h3></header>'+
  '<div class="stats65 sheet-stats-sec">'+stats.slice(4).map((stat,index)=>statCell(stat,index+4)).join('')+'</div>'+
  '<details class="attribute-precision"><summary>Valores detalhados</summary>'+
  '<dl>'+stats.map(([name,value,unit=''])=>'<div><dt>'+name+'</dt><dd>'+exact.format(value)+unit+'</dd></div>').join('')+'</dl></details>'+
  (function(){const u=nextLevelUnlocks(c);return u.length?'<section class="qol92-unlocks"><header class="sheet-section-head"><h3>Próximo nível</h3><span class="px-chip">Nv. '+(c.level+1)+'</span></header><ul>'+u.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></section>':'';})()+
  deathLogBlock(c)+'</section>';
}

const attrNames67={str:'Força',dex:'Destreza',int:'Intelecto',vit:'Vitalidade',wis:'Sabedoria'};
const itemStatLabels={
 ...attrNames67,damage:'Dano',def:'Defesa',hp:'Vida máxima',mana:'Mana máxima',
 crit:'Chance de crítico',haste:'Chance de ataque extra',tenacity:'Tenacidade',skill:'Maestria efetiva',
 regen:'Regeneração de mana',r30regen:'Regeneração de mana',r30reduction:'Redução de dano',r30recovery:'Recuperação de vida por abate',
 r30dodge:'Chance de esquiva',r30critmult:'Dano crítico',r30special:'Potência de habilidade',r30heal:'Potência de cura',r30move:'Velocidade em combate'
};
const itemPercentStats=new Set(['crit','haste','tenacity','r30reduction','r30recovery','r30dodge','r30critmult','r30special','r30heal','r30move']);
const itemStatName=key=>itemStatLabels[key]||'Atributo legado';
function itemStatValue(key,value){
 const amount=key==='r30regen'?value/10:value;
 const unit=key==='r30regen'||key==='regen'?' PM/s':itemPercentStats.has(key)?'%':'';
 return (amount>0?'+':'')+nf(amount)+unit;
}

let achieveTab82='all';
const achieveTabs82=[
 {id:'all',label:'Todas',ico:'✦'},
 {id:'level',label:'Nível',ico:'⬆'},
 {id:'profession',label:'Profissão',ico:'⛏'},
 {id:'gather',label:'Coleta',ico:'🧺'},
 {id:'dungeon',label:'Dungeon',ico:'🕳'},
 {id:'boss',label:'Boss',ico:'☠'},
 {id:'craft',label:'Craft',ico:'⚒'},
 {id:'power',label:'Combate',ico:'⚔'}
];
const achieveCatIcon82={level:'⬆',profession:'⛏',gather:'🧺',dungeon:'🕳',boss:'☠',craft:'⚒',power:'⚔'};
const achieveAttrIcon82={str:'⚔',dex:'🏹',int:'✦',vit:'❤',wis:'☽'};
const achieveRarColors82=['#a8afb6','#73b88d','#75a9dc','#c28de5','#e2bd75'];
const achieveRarFx82=['','','','achieve-fx-epic','achieve-fx-legend'];
function achieveRewardChips82(t){
 const attrTone=attributePalette[t.attribute]||'#e2c57a';
 const chips=['<span class="achieve82-chip attr" style="--chip:'+attrTone+'" title="Bônus enquanto equipado"><span class="achieve82-chip-ico" aria-hidden="true">'+achieveAttrIcon82[t.attribute]+'</span>'+esc(t.bonusText||('+'+t.bonus+' '+(attrNames67[t.attribute]||t.attribute)))+'</span>'];
 if(t.reward?.gold)chips.push('<span class="achieve82-chip gold'+(t.claimed?' is-claimed':'')+'" title="'+(t.claimed?'Já resgatado':'Ouro na 1ª equipada')+'"><span class="achieve82-chip-ico" aria-hidden="true">◈</span>'+nf(t.reward.gold)+' ouro</span>');
 const extras=(t.rewardText||'').split(' · ').map(s=>s.trim()).filter(s=>s&&!/^\d+\s*ouro$/i.test(s));
 for(const part of extras){
  const potion=/×/.test(part);
  chips.push('<span class="achieve82-chip '+(potion?'loot':'mat')+(t.claimed?' is-claimed':'')+'" title="'+(t.claimed?'Já resgatado':'Itens na 1ª equipada')+'"><span class="achieve82-chip-ico" aria-hidden="true">'+(potion?'⚗':'◆')+'</span>'+esc(part)+'</span>');
 }
 return chips.join('');
}
function achieveCard82(t,c,opts={}){
 const colors=achieveRarColors82,cat=t.cat||'power',catLabel=t.catLabel||'Geral';
 const done=!!t.earned,equipped=c.title===t.id,preview=!!opts.preview;
 const ico=achieveCatIcon82[cat]||'✦',shine=t.rarity>=3?' achieve82-title-shine':'';
 const fx=achieveRarFx82[t.rarity]||'',pct=Math.min(100,t.goal?Math.floor((t.progress||0)/t.goal*100):0);
 const btn=equipped?'Remover':done?'Equipar':'Bloqueado';
 const cta=done&&!c.activity&&!preview?(equipped?'secondary':'forge72-cta'):'secondary';
 const status=preview?'Exemplo · lendário'
  :done?(equipped?'Em uso':t.claimed?'Conquistado':'Pronto · resgata ao equipar')
  :'Em progresso';
 return '<article class="achieve82-card achievement11 rar-'+t.rarity+(fx?' '+fx:'')+(done?' is-earned':'')+(equipped?' is-equipped':'')+(preview?' is-preview':'')+'" style="--ach:'+colors[t.rarity]+';--attr:'+(attributePalette[t.attribute]||colors[t.rarity])+'" data-achievement-color="'+colors[t.rarity]+'" data-ach-cat="'+esc(cat)+'">'+
  '<div class="achieve82-aura" aria-hidden="true"></div>'+
  '<div class="achieve82-top">'+
   '<span class="achieve82-emblem" aria-hidden="true">'+ico+'</span>'+
   '<div class="achieve82-card-head">'+
    '<div class="achieve82-badges"><span class="achieve82-rar">'+esc(rar[t.rarity]||'Título')+'</span><span class="achieve82-cat">'+ico+' '+esc(catLabel)+'</span></div>'+
    '<b class="achieve82-title'+shine+'">'+esc(t.name)+'</b>'+
    '<small class="achieve82-desc">'+esc(t.desc)+'</small>'+
   '</div>'+
  '</div>'+
  '<div class="achieve82-rewards">'+achieveRewardChips82(t)+'</div>'+
  '<div class="achieve82-meter"><progress max="'+(t.goal||1)+'" value="'+Math.min(t.progress||0,t.goal||1)+'"></progress>'+
  '<div class="achieve82-meter-meta"><small class="px-mono">'+nf(t.progress||0)+' / '+nf(t.goal||0)+'</small><small>'+pct+'%</small></div></div>'+
  '<footer class="achieve82-card-foot">'+
   '<span class="achieve82-status'+(equipped?' is-on':'')+(preview?' is-preview':'')+'">'+status+'</span>'+
   (preview
    ?'<button type="button" class="secondary" disabled title="Prévia visual">Prévia</button>'
    :'<button type="button" class="'+cta+'" data-act="title" data-id="'+(equipped?'none':t.id)+'" '+(!done||c.activity?'disabled':'')+'>'+btn+'</button>')+
  '</footer></article>';
}
function achieve67(){
 const c=data.character,colors=achieveRarColors82;
 const titles=c.titles||[];
 const earned=titles.filter(t=>t.earned).length;
 const claimed=titles.filter(t=>t.claimed).length;
 const goldPool=titles.reduce((n,t)=>n+(t.reward?.gold||0),0);
 const active=c.activeTitle;
 const tab=achieveTabs82.some(t=>t.id===achieveTab82)?achieveTab82:'all';
 achieveTab82=tab;
 const list=tab==='all'?titles:titles.filter(t=>(t.cat||'power')===tab);
 const showcase=titles.find(t=>t.id==='capstone')||titles.find(t=>t.rarity>=4)||null;
 const activeHtml=active
  ?'<div class="achieve82-active rar-'+active.rarity+' '+(achieveRarFx82[active.rarity]||'')+'" style="--ach:'+colors[active.rarity]+'"><span class="achieve82-emblem sm" aria-hidden="true">'+(achieveCatIcon82[active.cat]||'✦')+'</span><div><span class="px-chip">Equipado</span><b class="achieve82-title'+(active.rarity>=3?' achieve82-title-shine':'')+'">'+esc(active.name)+'</b><small>'+esc(active.bonusText||'')+(active.rewardText?' · '+esc(active.rewardText):'')+'</small></div></div>'
  :'<div class="achieve82-active is-empty"><small>Sem título equipado — conquiste uma meta e equipe para ativar o bônus de atributo.</small></div>';
 const cards=list.length?list.map(t=>achieveCard82(t,c)).join(''):'<p class="achieve82-empty">Nenhuma conquista nesta categoria ainda.</p>';
 const body='<div class="achieve82">'+
  '<section class="forge75-block achieve82-hero">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">🏆</span><div><b>Crônicas da jornada</b><small>Cores por raridade · ouro e atributos destacados</small></div></header>'+
   '<p class="achieve82-lead">Títulos comuns ficam sóbrios; raros, épicos e lendários ganham brilho e aura. Ouro, poções e bônus de atributo usam cores próprias. Só um título permanece ativo.</p>'+
   '<div class="achieve82-summary">'+
    '<div class="achieve82-stat"><b class="px-mono">'+nf(earned)+'/'+nf(titles.length)+'</b><small>Conquistadas</small></div>'+
    '<div class="achieve82-stat"><b class="px-mono">'+nf(claimed)+'</b><small>Recompensas</small></div>'+
    '<div class="achieve82-stat tone-gold"><b class="px-mono">◈ '+nf(goldPool)+'</b><small>Ouro no catálogo</small></div>'+
   '</div>'+activeHtml+
   (showcase?'<div class="achieve82-example"><header class="achieve82-example-head"><span aria-hidden="true">✧</span><div><b>Exemplo · título lendário</b><small>Assim aparece um marco difícil (Última Vigília)</small></div></header>'+achieveCard82({...showcase,progress:showcase.goal,earned:true,claimed:false},c,{preview:true})+'</div>':'')+
  '</section>'+
  '<section class="forge75-block achieve82-list">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">'+(achieveTabs82.find(t=>t.id===tab)?.ico||'✦')+'</span><div><b>'+(tab==='all'?'Todas as conquistas':(achieveTabs82.find(t=>t.id===tab)?.label||'Conquistas'))+'</b><small>'+nf(list.length)+' nesta aba · progresso no servidor</small></div></header>'+
   '<div class="achieve82-grid">'+cards+'</div>'+
  '</section></div>';
 return hallShell75({
  id:'achieve',
  meta:'<span class="px-chip px-mono">'+nf(earned)+'/'+nf(titles.length)+'</span>'+hallMetaGold75(c),
  tabs:achieveTabs82,tab,tabAttr:'data-achieve82',
  body
 });
}
function potionRecharge(c,kind){
 const seconds=Math.ceil(c.potionCD[kind]||0),max=c.potionCDMax?.[kind]||Math.max(1,seconds);
 return '<span class="potion-recharge" data-potion-recharge="'+kind+'" '+(seconds?'':'hidden')+'><progress aria-label="Progresso da recarga" max="'+max+'" value="'+Math.max(0,max-seconds)+'"></progress><small>'+seconds+' s</small></span>';
}
function potionAutomation(c,kind,options){
 const threshold=c.autoPotion[kind],label=kind==='hp'?'Vida':'Mana',key=c.autoPotion[kind+'Key']||kind+'1';
 const tone=kind==='hp'?'hp':'mp';
 const ico=kind==='hp'?potionIcon(key,{kind:'hp'}):potionIcon(key,{kind:'mp'});
 return '<article class="cons79-auto tone-'+tone+'">'+
  '<header class="cons79-auto-head"><span class="cons79-auto-ico" aria-hidden="true">'+ico+'</span>'+
  '<div><b>Automação · '+label+'</b><small class="cons79-auto-state'+(threshold?' is-on':'')+'">'+(threshold?'Ativa · '+threshold+'%':'Desativada')+'</small></div>'+
  potionRecharge(c,kind)+'</header>'+
  '<form id="auto-'+kind+'" class="cons79-auto-form"><input type="hidden" name="key" value="'+kind+'">'+
  '<label class="cons79-switch"><input type="checkbox" name="enabled" '+(threshold?'checked':'')+'><span>Ativar recuperação automática</span></label>'+
  '<div class="cons79-auto-fields">'+
   '<label class="cons79-field"><span>Usar abaixo de</span><input name="threshold" type="number" min="1" max="95" value="'+(threshold||50)+'" required><small>%</small></label>'+
   '<label class="cons79-field"><span>Poção preferida</span><select name="potion">'+options.filter(([,p])=>p.kind===kind).map(([id,p])=>'<option value="'+id+'" '+(key===id?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>'+
  '</div>'+
  '<label class="cons79-switch"><input type="checkbox" name="fallback" '+(c.autoPotion[kind+'Fallback']?'checked':'')+'><span>Usar outro grau se faltar estoque</span></label>'+
  '<button type="submit" class="cons79-auto-save">Salvar automação</button></form></article>';
}
function updatePotionRecharge(c){
 const panel=windows65.get('cons');
 if(!panel||panel.hidden)return;
 for(const badge of panel.querySelectorAll('[data-potion-recharge]')){
  const kind=badge.dataset.potionRecharge,seconds=Math.ceil(c.potionCD[kind]||0),max=c.potionCDMax?.[kind]||Math.max(1,seconds);
  badge.hidden=!seconds;
  const meter=badge.querySelector('progress');
  meter.max=max;
  meter.value=Math.max(0,max-seconds);
  badge.querySelector('small').textContent=seconds+' s';
 }
}
function cons65(){
 const c=data.character;
 const desc=(k,p)=>p.kind==='attr'?'+3 '+attrNames67[p.attribute]+' · '+p.cd+' s':p.kind==='loot'?'+15% relativo na chance de equipamento em caçada · '+p.cd+' s':'Recupera '+Math.round(p.fraction*100)+'% · '+p.cd+' s de recarga';
 const toneOf=p=>p.kind==='hp'?'hp':p.kind==='mp'?'mp':p.kind==='loot'?'loot':'attr';
 const kindLabel=p=>p.kind==='hp'?'Vida':p.kind==='mp'?'Mana':p.kind==='loot'?'Fortuna':'Elixir';
 const opts=Object.entries(c.potionsCatalog);
 const potions=opts.filter(([,p])=>p.kind==='hp'||p.kind==='mp');
 const elixirs=opts.filter(([,p])=>p.kind!=='hp'&&p.kind!=='mp');
 const stockTotal=opts.reduce((n,[k])=>n+(c.potions[k]||0),0);
 const card=([k,p])=>{
  const stock=c.potions[k]||0;
  const cd=p.kind==='hp'||p.kind==='mp'?c.potionCD[p.kind]||0:c.elixirs[k]||0;
  const tone=toneOf(p);
  const canUse=stock>0&&!cd;
  const canBuy=!c.activity&&c.gold>=p.price;
  return '<article class="cons79-card tone-'+tone+(stock?' is-stocked':' is-empty')+(cd?' is-cd':'')+'">'+
   '<header class="cons79-card-head">'+
    '<button type="button" class="cons79-glyph" tabindex="0" data-potion-tip="'+esc(k)+'" aria-label="'+esc(p.name)+'">'+potionIcon(k,p)+'</button>'+
    '<div class="cons79-card-copy"><span class="cons79-kind">'+kindLabel(p)+'</span><b>'+esc(p.name)+'</b><small>'+esc(desc(k,p))+'</small></div>'+
    '<div class="cons79-stock" title="Estoque"><strong class="px-mono">'+nf(stock)+'</strong><small>estoque</small></div>'+
   '</header>'+
   (cd?'<div class="cons79-cd" role="status"><span class="cons79-cd-dot" aria-hidden="true"></span>Recarga · '+nf(cd)+' s</div>':'')+
   '<div class="cons79-actions">'+
    '<button type="button" class="cons79-use" data-act="usePotion" data-id="'+esc(k)+'" '+(canUse?'':'disabled')+'>'+
     '<span class="cons79-use-ico" aria-hidden="true">✚</span><span>Usar</span></button>'+
    '<form class="cons79-buy potion-buy-batch" data-buy-potion="'+esc(k)+'" data-unit-price="'+p.price+'">'+
     '<label class="cons79-field cons79-qty"><span>Qtd.</span><input name="count" type="number" min="1" max="99" value="1" required></label>'+
     '<button type="submit" class="cons79-buy-btn" '+(canBuy?'':'disabled')+'>Comprar · <span data-potion-total>'+nf(p.price)+'</span> ◈</button>'+
     '<small class="cons79-unit">'+nf(p.price)+' ◈ / un.</small>'+
    '</form>'+
   '</div></article>';
 };
 const section=(title,hint,ico,list)=>'<section class="forge75-block cons79-section">'+
  '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">'+ico+'</span><div><b>'+title+'</b><small>'+hint+'</small></div></header>'+
  '<div class="cons79-grid">'+list.map(card).join('')+'</div></section>';
 const body='<div class="cons79">'+
  '<section class="forge75-block cons79-hero">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">⚗</span><div><b>Bolsa de consumíveis</b><small>Frascos empilháveis · recarga no servidor</small></div></header>'+
   '<p class="cons79-lead">Poções restauram vida e mana. Elixires concedem bônus temporários. Compras só na cidade; uso funciona em combate quando houver estoque e sem recarga.</p>'+
   '<div class="cons79-summary">'+
    '<div class="cons79-stat"><b class="px-mono">'+nf(stockTotal)+'</b><small>Frascos</small></div>'+
    '<div class="cons79-stat tone-hp"><b>'+(c.autoPotion.hp?'Ativa':'Off')+'</b><small>Auto vida'+(c.autoPotion.hp?' · '+c.autoPotion.hp+'%':'')+'</small></div>'+
    '<div class="cons79-stat tone-mp"><b>'+(c.autoPotion.mp?'Ativa':'Off')+'</b><small>Auto mana'+(c.autoPotion.mp?' · '+c.autoPotion.mp+'%':'')+'</small></div>'+
   '</div></section>'+
  '<div class="cons79-autos">'+['hp','mp'].map(k=>potionAutomation(c,k,opts)).join('')+'</div>'+
  section('Poções','Vida e mana · graus menor ao superior','❤',potions)+
  section('Elixirs','Atributos e fortuna de combate','✦',elixirs)+
 '</div>';
 return hallShell75({
  id:'cons',
  meta:'<span class="px-chip px-mono" title="Frascos na bolsa">'+nf(stockTotal)+' frascos</span>'+hallMetaGold75(c),
  body
 });
}

function formatPassive71(p){
 if(!p||typeof p==='string')return esc(p||'');
 const val=Number.isFinite(p.value)?(Math.abs(p.value)<2&&p.value%1?Math.round(p.value*100)+'%':nf(p.value)):'';
 return esc(p.name||p.stat||'Passiva')+(val?' · '+val:'')+(p.stat?' <span class="muted">('+esc(p.stat)+')</span>':'');
}
function subclassCompare71(cards){
 const keys=[...new Set(cards.flatMap(c=>Object.keys(c.bonuses||{})))];
 if(!keys.length)return '';
 const label={damage:'Dano',hp:'PV',special:'Habilidades',arenaDamage:'Arena',crit:'Crítico',critMult:'Dano crítico',dodge:'Esquiva',reduction:'Redução',healMultiplier:'Cura',heal:'Cura flat'};
 const fmt=(b,k)=>{if(b?.[k]==null)return '—';const v=b[k];return ['crit','critMult','dodge','reduction','heal'].includes(k)?'+'+Math.round(v*100)+' p.p.':'+'+Math.round((v-1)*100)+'%';};
 return '<section class="sub71-compare"><h4>Comparar caminhos</h4><div class="sub71-compare-table" role="table"><div class="sub71-compare-row head" role="row"><span></span>'+
  cards.map(c=>'<span role="columnheader">'+esc(c.name)+'</span>').join('')+'</div>'+
  keys.map(k=>'<div class="sub71-compare-row" role="row"><span role="rowheader">'+esc(label[k]||k)+'</span>'+
   cards.map(c=>'<span>'+fmt(c.bonuses,k)+'</span>').join('')+'</div>').join('')+'</div></section>';
}
function sub65(){
 const c=data.character;
 const cards=c.subclassCards||c.subclasses.map((n,i)=>({index:i,name:n,role:'Ascensão',lore:'Prove seu valor na provação.',synergy:'',bonusLines:[],tradeOffs:[],chosen:c.subclass===i}));
 const reqs=[
  {ok:c.level>=18,label:'Nível 18+',detail:'Atual · Nv. '+c.level},
  {ok:(c.skill||0)>=5,label:'Maestria 5+',detail:'Atual · '+nf(c.skill||0)},
  {ok:(c.zoneDungeons?.[1]||0)>=1,label:'Dungeon de Valdren',detail:(c.zoneDungeons?.[1]||0)>=1?'Concluída':'Pendente'},
  {ok:(c.zoneBosses?.[1]||0)>=1,label:'Chefe de Valdren',detail:(c.zoneBosses?.[1]||0)>=1?'Derrotado':'Pendente'}
 ];
 const gate='<ul class="sub71-reqs">'+(reqs.map(r=>'<li class="'+(r.ok?'ok':'miss')+'"><span>'+(r.ok?'✓':'○')+'</span><div><b>'+esc(r.label)+'</b><small>'+esc(r.detail)+'</small></div></li>').join(''))+'</ul>';
 const ready=c.trialReady&&!c.activity&&c.subclass==null;
 const canRespec=c.subclass!=null&&!c.activity;
 const respecCost=c.subclassRespecCost??0;
 const freeLeft=c.subclassRespecFree|0;
 const respecLabel=freeLeft>0?'Trocar caminho · grátis ('+freeLeft+')':'Trocar caminho · '+nf(respecCost)+' ◈';
 return '<div class="px-banner"><div><h3>Subclasses</h3><p>Cada caminho redefine a identidade da vocação. Provação em Valdren · 1 troca gratuita após a Ascensão.</p></div><span class="px-chip">'+(c.subclass!=null?'Caminho ativo':ready?'Elegível':'Bloqueada')+'</span></div>'+
  '<section class="sub71-gate"><h4>Requisitos da provação</h4>'+gate+(c.subclass!=null?'<p class="muted">Após a Ascensão você ganha 1 troca gratuita. Depois, ouro libera novas trocas (juramentos são reiniciados).</p>':ready?'<p class="muted">Compare os caminhos, aceite o trade-off e inicie a provação. Vitória aplica a subclasse no servidor.</p>':'<p class="muted">Complete os requisitos acima para liberar “Iniciar provação”.</p>')+'</section>'+
  subclassCompare71(cards)+
  '<div class="sub71-grid">'+(cards.map(card=>{
   const locked=c.subclass==null&&!ready;
   const focus=card.path?.focus;
   return '<article class="sub71-card'+(card.chosen?' chosen':'')+(locked?' is-locked':'')+'">'+
    '<span class="px-chip">'+(esc(card.element||card.role||'Via'))+'</span>'+
    (focus?'<span class="px-chip sub71-focus">'+esc(focus)+'</span>':'')+
    '<h4>'+esc(card.name)+'</h4>'+
    '<p>'+esc(card.lore||'')+'</p>'+
    (card.synergy?'<p class="sub71-syn"><b>Sinergia</b> · '+esc(card.synergy)+'</p>':'')+
    (card.tradeOffs?.length?'<ul class="sub71-trade"><li><b>Trade-off</b></li>'+card.tradeOffs.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>':'')+
    (card.bonusLines?.length?'<ul class="sub71-bonus">'+card.bonusLines.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>':'')+
    (card.passives?.length?'<small><b>Passivas</b> · '+card.passives.map(formatPassive71).join(' · ')+'</small>':'')+
    (card.active?'<small><b>Ativa</b> · '+esc(card.active.name||'')+' · '+nf(card.active.mana||0)+' PM · CD '+nf(card.active.cd||0)+'s'+(card.active.power?' · '+nf(card.active.power)+'×':'')+'</small>':'')+
    '<small class="muted">Ranks pós-provação: Disciplina 30 → Doutrina 60 → Domínio 90</small>'+
    (c.subclass==null?'<button class="primary" data-act="trial" data-id="'+card.index+'" '+(!ready?'disabled':'')+'>'+(ready?'Iniciar provação':'Requisitos incompletos')+'</button>':card.chosen?'<b class="bestiary71-complete">Caminho ativo</b>':'<button data-act="subclassRespec" data-id="'+card.index+'" '+(canRespec?'':'disabled')+'>'+esc(respecLabel)+'</button>')+
   '</article>';
  }).join(''))+'</div>'+oathsPanel()+grimoire();
}
function activity65(id){const c=data.character,train=id==='train',gate=id==='boss'?7:id==='dungeon'?4:0,desc={hunt:'Enfrente monstros da região para obter experiência, ouro e equipamentos.',boss:'Enfrente chefes e dispute relíquias exclusivas.',train:'Aprimore a habilidade da vocação sem obter XP de personagem, ouro ou loot.'};return '<div class="activity-card"><p>'+desc[id]+'</p><form id="activity-'+id+'"><input name="mode" type="hidden" value="'+id+'">'+(train?'<input name="zone" type="hidden" value="0">'+masteryProgress(c):'<label>Região<select name="zone">'+regions.map((n,i)=>'<option value="'+i+'" '+(c.level<1+i*10+gate?'disabled':'')+'>'+esc(n)+' · Nv. '+(1+i*10+gate)+'</option>').join('')+'</select></label>')+'<button class="primary" '+(c.activity||c.catchupSeconds||train&&c.skill>=100?'disabled':'')+'>Iniciar atividade</button></form></div>';}
function dungeon65(){
 const c=data.character,z=dungeonZone66,req=5+10*z,diff=dungeonDiff66,tower=dungeonTower66;
 const gate=req+diff*2,mods=expeditionMods71(diff,1,tower),suggested=req+3+diff*2;
 const canEnter=!c.activity&&!c.catchupSeconds&&c.level>=gate;
 const bossOdds=expeditionLootOdds71(lootOdds71.boss,diff,1,tower);
 const diffOpts=difficultyNames71.map((n,i)=>{
  const need=req+i*2,locked=c.level<need;
  return '<option value="'+i+'" '+(i===diff?'selected':'')+(locked?' disabled':'')+'>'+esc(n)+(locked?' · Nv. '+need+'+':'')+'</option>';
 }).join('');
 const modeLabel=tower?'Torre Infinita':'Dungeon';
 const tw=c.towerWeek||{};
 const summary=tower
  ?'<div><small>Modo</small><b>Torre Infinita</b></div><div><small>Recorde</small><b>Andar '+nf(c.towerRecord)+'</b></div><div><small>Semana</small><b>Andar '+nf(tw.best||0)+'</b></div>'
  :'<div><small>Entrada</small><b>Nv. '+gate+'+</b></div><div><small>Nível sugerido</small><b>'+suggested+'+</b></div><div><small>Inimigos</small><b>9 elites + chefe</b></div>';
 const preview='<div class="dungeon-preview71 px-card"><header><b>'+esc(difficultyNames71[diff])+(tower?' · Torre':'')+'</b><small>Balanceado ao Nv. '+c.level+' na região</small></header>'+
  '<div class="dungeon-preview71-grid">'+
   '<span><small>PV inimigos</small><b>×'+(mods.health/100).toFixed(2).replace('.',',')+'</b></span>'+
   '<span><small>Ataque</small><b>×'+(mods.attack/100).toFixed(2).replace('.',',')+'</b></span>'+
   '<span><small>XP</small><b>×'+(mods.xp/100).toFixed(2).replace('.',',')+'</b></span>'+
   '<span><small>Ouro</small><b>×'+(mods.gold/100).toFixed(2).replace('.',',')+'</b></span>'+
   '<span><small>Afixos</small><b>'+mods.affixes+'</b></span>'+
   '<span><small>Loot</small><b>×'+(mods.drop/100).toFixed(2).replace('.',',')+'</b></span>'+
  '</div>'+
  (tower?'<p class="muted">Cada andar +9% PV e +5,5% ataque. Marcos a cada 5 andares concedem ouro e materiais. A derrota encerra a subida e registra o recorde.</p>':
   '<p class="muted">Dificuldade maior exige nível e entrega mais XP, ouro, raridade de loot e afixos nos elites.</p>')+
  '</div>';
 return '<div id="content-dungeon"><div class="dungeon11"><aside><div class="atlas-heading">EXPEDIÇÕES</div>'+original66.names.map((n,i)=>'<button class="atlas-select '+(i===z?'sel':'')+'" data-dungeon-zone="'+i+'" aria-pressed="'+(i===z)+'"><img src="assets/maps/crypt'+i+'-mini.webp" alt=""><span><b>'+esc(n)+'</b><small>Nv. '+(5+i*10)+'+</small></span></button>').join('')+'</aside><div class="atlas66-body"><div class="atlas-hero" data-atlas-map="crypt'+z+'"><div><small>'+esc(regions[z])+' · '+esc(modeLabel)+'</small><h2>'+esc(original66.names[z])+'</h2><p>'+esc(original66.descs[z])+'</p></div></div><div class="dungeon-summary11">'+summary+'</div><form id="expedition57"><input type="hidden" name="zone" value="'+z+'"><label>Dificuldade<select name="difficulty" data-dungeon-diff>'+diffOpts+'</select></label><label>Expedição<select name="tower" data-dungeon-tower><option value="false" '+(!tower?'selected':'')+'>Dungeon</option><option value="true" '+(tower?'selected':'')+'>Torre Infinita</option></select></label><button class="primary" '+(canEnter?'':'disabled')+'>'+(tower?'Subir a Torre':'Viajar à entrada')+'</button></form>'+preview+'<p id="dungeon-progress66" role="status">'+esc(c.activity?.z===z?dungeonProgress(c.activity):'')+'</p><h3>Loot pool · '+esc(difficultyNames71[diff])+'</h3>'+lootPool71('dungeon',z,diff,tower,1)+'<small>Chefe final · '+bossOdds.map((p,i)=>esc(rar[i])+' '+p+'%').join(' · ')+'</small>'+(tower?'<h3>Torre Infinita</h3><div class="dungeon-floor11 px-card"><b>Subida contínua</b><p>Quatro câmaras por andar (9 elites + chefe). Ao vencer o chefe, o andar sobe e o combate continua. Recorde pessoal: <b>'+nf(c.towerRecord)+'</b>. Marcos: andares 5, 10, 15, 20…</p>'+
  (function(){const tw=c.towerWeek||{};return '<div class="tower93-week"><header><b>Marco semanal</b><small>'+esc(tw.id||'—')+(tw.bracketLabel?' · '+esc(tw.bracketLabel):'')+'</small></header>'+
   '<p>Melhor andar da semana: <b class="px-mono">'+nf(tw.best||0)+'</b> · meta '+nf(tw.need||3)+'</p>'+
   '<p class="muted">Recompensa ('+esc(tw.bracketLabel||'bracket')+'): '+nf(tw.rewardGold||0)+' ◈ + '+nf(tw.rewardMats||0)+' mat. · +15 XP temporada</p>'+
   '<button type="button" data-act="claimTowerWeek" '+(tw.ready&&!c.activity?'':'disabled')+'>'+(tw.claimed?'Resgatado':tw.ready?'Resgatar marco':'Alcance andar 3')+'</button></div>';})()+
  '</div>':'')+'<h3>Câmaras e inimigos</h3>'+original66.rooms[z].map((n,i)=>'<div class="dungeon-floor11 px-card"><b>'+(i+1)+' · '+esc(n)+'</b>'+creatures66(c,z)+'</div>').join('')+'<div class="dungeon-floor11 px-card"><b>Câmara final</b>'+creatures66(c,z,true)+'</div></div></div></div>';
}
function chronicles65(){const html=chronicles();return html.slice(html.indexOf('<h3>Eventos raros'));}
let guildTab94='hall';
const guildTabs94=[
 {id:'hall',label:'Salão',ico:'🏛',hint:'Bandeira e MotD'},
 {id:'roster',label:'Membros',ico:'▣',hint:'Roster e presença'},
 {id:'manage',label:'Gestão',ico:'⚙',hint:'Convites e liderança'}
];
function socialMemberCard94(m,{empty=false,label='Vago',kickAct=null,canKick=false}={}){
 if(empty)return '<article class="social94-member is-empty" aria-hidden="true"><span class="social94-avatar">·</span><div><b>'+esc(label)+'</b><small>Aguardando herói</small></div></article>';
 const role=m.leader?'Líder':(m.you?'Você':'Membro');
 const cls=voc[m.cls]||m.cls||'—';
 const live=m.online?'<span class="social94-dot is-on" title="Na cidade" aria-label="Online"></span>':'';
 const kick=canKick&&kickAct&&!m.leader&&!m.you
  ?'<button type="button" class="secondary social94-kick" data-act="'+esc(kickAct)+'" data-id="'+esc(m.id)+'" title="Remover">✕</button>'
  :'';
 return '<article class="social94-member'+(m.leader?' is-leader':'')+(m.you?' is-you':'')+(m.online?' is-online':'')+'">'+
  '<span class="social94-avatar" aria-hidden="true">'+(m.leader?'♛':'⚔')+live+'</span>'+
  '<div><b>'+esc(m.name)+(m.you?' · você':'')+'</b><small>'+esc(role)+' · '+esc(cls)+(m.level!=null?' · Nv. '+nf(m.level):'')+(m.power!=null?' · Poder '+nf(m.power):'')+'</small></div>'+
  (m.leader?'<span class="px-chip">Líder</span>':kick||'')+
 '</article>';
}
function guildVocChips94(g){
 const map=g?.vocations||{};
 const order=['war','ranger','mage','cleric','necro'];
 return order.filter(k=>map[k]).map(k=>'<span class="px-chip">'+esc(voc[k]||k)+' · '+nf(map[k])+'</span>').join('')||'<span class="px-chip muted">Sem roster</span>';
}
function guildPane93(c){
 const g=c.guild,busy=!!c.activity;
 const cap=g?.cap||40,count=g?.members??0;
 const role=g?(g.leader?'Fundador / líder':'Membro'):'Sem guilda';
 const tab=guildTabs94.some(t=>t.id===guildTab94)?guildTab94:(g?'hall':'hall');
 guildTab94=g?tab:'hall';
 const hero='<section class="forge75-block social94-hero'+(g?' is-guild':'')+'">'+
  '<div class="social94-banner" aria-hidden="true"><span class="social94-banner-tag">'+(g?'['+esc(g.tag)+']':'🏛')+'</span></div>'+
  '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">'+(g?'['+esc(g.tag)+']':'🏛')+'</span>'+
   '<div><b>'+(g?esc(g.name):'Salão da Guilda')+'</b><small>'+(g?(g.leaderName?'Liderada por '+esc(g.leaderName)+' · ':'')+'identidade social · sem baú'):'Crie ou entre com código · economia individual')+'</small></div></header>'+
  '<p class="social94-lead">'+(g
   ?'Tag no nameplate da cidade e no chat mundial. Sem buffs nem ouro compartilhado — a guilda é bandeira e companhia.'
   :'Funde uma bandeira ou entre com o código do líder. A tag marca presença; o progresso continua só seu.')+'</p>'+
  (g?.motd?'<blockquote class="social94-motd"><b>MotD</b><p>'+esc(g.motd)+'</p></blockquote>':'')+
  '<div class="social94-summary">'+
   '<div class="social94-stat"><b class="px-mono">'+(g?'['+esc(g.tag)+']':'—')+'</b><small>Tag</small></div>'+
   '<div class="social94-stat"><b class="px-mono">'+nf(count)+'/'+nf(cap)+'</b><small>Membros</small></div>'+
   '<div class="social94-stat"><b>'+esc(role)+'</b><small>Seu papel</small></div>'+
   (g?'<div class="social94-stat"><b class="px-mono">'+nf(g.avgLevel||0)+'</b><small>Nv. médio</small></div>'+
    '<div class="social94-stat tone-gold"><b class="px-mono">'+nf(g.powerSum||0)+'</b><small>Poder somado</small></div>'+
    '<div class="social94-stat"><b class="px-mono">'+nf(g.ageDays||0)+'d</b><small>Idade</small></div>':'')+
  '</div>'+
  (g?'<div class="social94-vocs">'+guildVocChips94(g)+'</div>':'')+
  (busy?'<p class="meta93-tip muted">Volte a Vespera para criar, entrar, gerir ou sair.</p>':'')+
 '</section>';
 if(!g){
  return '<div class="social94">'+hero+
   '<div class="social94-cols">'+
    '<section class="forge75-block">'+
     '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">1</span>'+
      '<div><b>Fundar guilda</b><small>Nome único · tag 2–4</small></div></header>'+
     '<form id="guildCreate93" class="social94-form">'+
      '<label class="forge72-field"><span>Nome</span><input name="name" maxlength="24" required placeholder="Vigilantes de Nethar"></label>'+
      '<label class="forge72-field"><span>Tag</span><input name="tag" maxlength="4" required pattern="[A-Za-z0-9]{2,4}" placeholder="NV" title="2 a 4 letras ou números"></label>'+
      '<button class="primary forge72-cta" '+(busy?'disabled':'')+'>Fundar guilda</button>'+
     '</form>'+
     '<p class="forge75-guide-note">Você vira líder, define MotD e distribui o código.</p>'+
    '</section>'+
    '<section class="forge75-block">'+
     '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">2</span>'+
      '<div><b>Entrar com código</b><small>6 caracteres do líder</small></div></header>'+
     '<form id="guildJoin93" class="social94-form">'+
      '<label class="forge72-field"><span>Código</span><input name="code" maxlength="6" required pattern="[A-Za-z0-9]{6}" placeholder="ABC123" style="text-transform:uppercase" autocomplete="off"></label>'+
      '<button class="secondary" '+(busy?'disabled':'')+'>Entrar na guilda</button>'+
     '</form>'+
    '</section>'+
   '</div>'+
   '<aside class="meta93-sources social94-rules"><b>O que a guilda faz</b><ul>'+
    '<li><span>Tag / nameplate / chat</span><b>Sim</b></li>'+
    '<li><span>MotD e roster</span><b>Sim</b></li>'+
    '<li><span>Buffs / baú / ouro</span><b>Não</b></li>'+
    '<li><span>Capacidade</span><b>40</b></li>'+
   '</ul></aside></div>';
 }
 const rosterSorted=[...(g.roster||[])].sort((a,b)=>(b.leader-a.leader)||(b.online-a.online)||String(a.name).localeCompare(String(b.name),'pt'));
 const roster=rosterSorted.map(m=>socialMemberCard94(m,{kickAct:'guildKick',canKick:!!g.leader&&!busy})).join('')||'<p class="muted">Nenhum membro listado.</p>';
 const hallBody=
  '<section class="forge75-block">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">✦</span>'+
    '<div><b>Presença da Vigília</b><small>Identidade cosmético · sem economia compartilhada</small></div></header>'+
   '<div class="social94-actions-row">'+
    '<button type="button" class="secondary" data-open65="party">Abrir Party</button>'+
    '<button type="button" class="secondary" data-open65="city">Voltar à cidade</button>'+
   '</div>'+
   '<aside class="meta93-sources social94-rules"><b>Regras</b><ul>'+
    '<li><span>Tag no nameplate e chat</span><b>Sim</b></li>'+
    '<li><span>Kick / MotD / código</span><b>Líder</b></li>'+
    '<li><span>Alterar em atividade</span><b>Bloqueado</b></li>'+
   '</ul></aside>'+
  '</section>';
 const rosterBody=
  '<section class="forge75-block">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">▣</span>'+
    '<div><b>Roster</b><small>'+nf(count)+'/'+nf(cap)+' · online na cidade marcado</small></div></header>'+
   '<div class="social94-roster">'+roster+'</div>'+
  '</section>';
 const manageBody=g.leader
  ?'<section class="forge75-block">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">✉</span>'+
     '<div><b>Código de convite</b><small>Só você vê · 6 caracteres</small></div></header>'+
    '<div class="social94-code-row">'+
     '<code class="social94-code px-mono" aria-label="Código da guilda">'+esc(g.code||'')+'</code>'+
     '<button type="button" class="secondary" data-copy65="'+esc(g.code||'')+'">Copiar</button>'+
     '<button type="button" class="secondary" data-act="guildRegenCode" '+(busy?'disabled':'')+'>Novo código</button>'+
    '</div>'+
    '<p class="forge75-guide-note">Regenerar invalida o código anterior imediatamente.</p>'+
   '</section>'+
   '<section class="forge75-block">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">📜</span>'+
     '<div><b>Mensagem do dia</b><small>Até 120 caracteres · visível a todos</small></div></header>'+
    '<form id="guildMotd93" class="social94-form">'+
     '<label class="forge72-field"><span>MotD</span><input name="text" maxlength="120" value="'+esc(g.motd||'')+'" placeholder="Assembleia na praça ao anoitecer" '+(busy?'disabled':'')+'></label>'+
     '<button class="secondary" '+(busy?'disabled':'')+'>Salvar MotD</button>'+
    '</form>'+
   '</section>'+
   '<section class="forge75-block social94-actions">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">⚠</span>'+
     '<div><b>Sair / transferir</b><small>A liderança passa ao membro mais antigo</small></div></header>'+
    '<button type="button" class="secondary" data-act="guildLeave" '+(busy?'disabled':'')+'>Sair da guilda</button>'+
   '</section>'
  :'<section class="forge75-block">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">✉</span>'+
     '<div><b>Convites</b><small>Peça o código ao líder</small></div></header>'+
    '<p class="muted">Somente o líder vê o código, regenera convites e edita o MotD. Expulsões também são exclusivas do líder.</p>'+
   '</section>'+
   '<section class="forge75-block social94-actions">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">⚠</span>'+
     '<div><b>Sair da guilda</b><small>Remove a tag da sua presença</small></div></header>'+
    '<button type="button" class="secondary" data-act="guildLeave" '+(busy?'disabled':'')+'>Sair da guilda</button>'+
   '</section>';
 const body=guildTab94==='roster'?rosterBody:guildTab94==='manage'?manageBody:hallBody;
 return '<div class="social94">'+hero+body+'</div>';
}
function partyPane93(c){
 const p=c.party,inv=c.partyInvite,busy=!!c.activity;
 const cap=p?.cap||3,size=p?.members?.length||0;
 const hero='<section class="forge75-block social94-hero is-party">'+
  '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">⚑</span>'+
   '<div><b>'+(p?'Party ativa':'Party leve')+'</b><small>Dungeon · Boss · Torre · split autoritativo</small></div></header>'+
  '<p class="social94-lead">'+(p
   ?'Membros ociosos elegíveis entram juntos quando o líder abre dungeon ou chefe (instâncias separadas). XP e ouro do split vêm do servidor.'
   :'Monte 2–3 heróis para expedições. Convide pelo nome exato. A party sobrevive à caçada e dissolve ao sair da conta ou trocar de herói.')+'</p>'+
  '<div class="social94-summary">'+
   '<div class="social94-stat"><b class="px-mono">'+nf(size)+'/'+nf(cap)+'</b><small>Heróis</small></div>'+
   '<div class="social94-stat"><b>'+(p?(p.youLeader?'Líder':'Membro'):(inv?'Convite':'Solo'))+'</b><small>Seu estado</small></div>'+
   '<div class="social94-stat"><b>DG / Boss</b><small>Modos com split</small></div>'+
  '</div></section>';
 if(p){
  const slots=[];
  for(let i=0;i<cap;i++)slots.push(p.members[i]?socialMemberCard94(p.members[i],{kickAct:'partyKick',canKick:!!p.youLeader&&!busy}):socialMemberCard94(null,{empty:true,label:'Slot '+(i+1)}));
  const invites=(p.invites||[]).length
   ?'<p class="meta93-tip">Convites abertos · '+p.invites.map(i=>esc(i.name)+(i.seconds!=null?' <span class="px-mono">'+nf(i.seconds)+'s</span>':'')).join(' · ')+'</p>'
   :'';
  const inviteForm=p.youLeader
   ?'<form id="partyInvite93" class="social94-form social94-inline">'+
     '<label class="forge72-field"><span>Convidar por nome</span><input name="name" maxlength="24" required placeholder="nome do herói" '+(busy||size>=cap?'disabled':'')+'></label>'+
     '<button class="secondary" '+(busy||size>=cap?'disabled':'')+'>Convidar</button>'+
    '</form>'
   :'<p class="muted">Só o líder envia novos convites.</p>';
  return '<div class="social94">'+hero+
   '<section class="forge75-block">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">1</span>'+
     '<div><b>Formação</b><small>'+nf(size)+' de '+nf(cap)+' · líder pode remover</small></div></header>'+
    '<div class="social94-roster">'+slots.join('')+'</div>'+invites+
   '</section>'+
   '<section class="forge75-block">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">2</span>'+
     '<div><b>Convites</b><small>Expira em cerca de 2 minutos</small></div></header>'+
    inviteForm+
   '</section>'+
   '<section class="forge75-block">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">3</span>'+
     '<div><b>Próximo passo</b><small>Expedição sincronizada</small></div></header>'+
    '<div class="social94-actions-row">'+
     '<button type="button" class="secondary" data-open65="dungeon">Abrir Dungeons</button>'+
     '<button type="button" class="secondary" data-open65="boss">Abrir Bosses</button>'+
     '<button type="button" class="secondary" data-open65="guild">Abrir Guilda</button>'+
     '<button type="button" class="secondary" data-act="partyLeave">Sair da party</button>'+
    '</div>'+
    '<p class="forge75-guide-note">Sair da conta ou trocar personagem também encerra sua vaga na party.</p>'+
   '</section>'+
   '<aside class="meta93-sources social94-rules"><b>Como funciona o split</b><ul>'+
    '<li><span>Modos</span><b>DG · Boss · Torre</b></li>'+
    '<li><span>Rally do líder</span><b>Membros ociosos</b></li>'+
    '<li><span>Instâncias</span><b>Separadas</b></li>'+
    '<li><span>Autoridade</span><b>Servidor</b></li>'+
   '</ul></aside></div>';
 }
 const pending=inv
  ?'<section class="forge75-block social94-invite is-ready">'+
    '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">✦</span>'+
     '<div><b>Convite pendente</b><small>'+(inv.leaderName?'De '+esc(inv.leaderName)+' · ':'')+'expira em <span class="px-mono">'+nf(inv.seconds)+'s</span></small></div></header>'+
    '<p class="social94-lead">Aceite em Vespera para entrar na formação ('+nf(inv.size||1)+'/'+nf(inv.cap||3)+').</p>'+
    '<div class="social94-actions-row">'+
     '<button type="button" class="primary" data-act="partyAccept" '+(busy?'disabled':'')+'>Aceitar</button>'+
     '<button type="button" class="secondary" data-act="partyDecline" '+(busy?'disabled':'')+'>Recusar</button>'+
    '</div>'+
   '</section>'
  :'<section class="forge75-block"><header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">✦</span><div><b>Convites recebidos</b><small>Nenhum no momento</small></div></header><p class="muted">Quando alguém te convidar, o chip ⚑ da HUD acende e o aceite aparece aqui.</p></section>';
 return '<div class="social94">'+hero+
  '<section class="forge75-block">'+
   '<header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">1</span>'+
    '<div><b>Criar / convidar</b><small>Você vira líder ao enviar o primeiro convite</small></div></header>'+
   '<form id="partyInvite93" class="social94-form social94-inline">'+
    '<label class="forge72-field"><span>Nome do herói</span><input name="name" maxlength="24" required placeholder="exato como no jogo" '+(busy?'disabled':'')+'></label>'+
    '<button class="primary" '+(busy?'disabled':'')+'>Convidar</button>'+
   '</form>'+
   (busy?'<p class="meta93-tip muted">Volte a Vespera para montar a party.</p>':'')+
  '</section>'+pending+
  '<aside class="meta93-sources social94-rules"><b>Limites da party</b><ul>'+
   '<li><span>Tamanho</span><b>2–3</b></li>'+
   '<li><span>PvP entre membros</span><b>Não</b></li>'+
   '<li><span>Persistência</span><b>Até leave / logout</b></li>'+
  '</ul></aside></div>';
}
function city65(){return '<h3>Vespera</h3><div class="city65-grid">'+[['train','Treinamento'],['play','Regiões'],['craft','Forja'],['merchant','Mercador'],['guild','Guilda'],['party','Party'],['sub','Subclasses'],['prof','Profissões'],['vault','Depósito'],['market','Mercado']].map(([id,n])=>{
 const key=keys65[id];
 return '<button type="button" class="secondary hall76-city" data-open65="'+id+'">'+emblem63(defs65[id][0])+'<span>'+esc(n)+'</span>'+(key?'<kbd class="navkey65" aria-hidden="true">'+esc(keyLabel65(key))+'</kbd>':'')+'</button>';
}).join('')+'</div><button data-act="stop" '+(!data.character.activity?'disabled':'')+'>Retornar a Vespera</button>';}
function settings65(){
 const animation=window.eldoria52Scene?.motionMode()||'system';
 const audioControls=[['master','Volume geral'],['music','Trilha ambiente'],['effects','Efeitos e stingers']].map(([channel,label])=>{
  const value=window.eldoria52Scene.volume(channel);
  return '<label class="audio-slider"><span>'+label+'</span><input type="range" min="0" max="100" step="1" data-audio-volume="'+channel+'" value="'+value+'"><output>'+value+'%</output></label>';
 }).join('');
 const shortcutRows=Object.entries(keys65).filter(([id])=>defs65[id]).map(([id,key])=>{
  const name=defs65[id][1];
  return '<div class="hall76-shortcut"><b>'+esc(name)+'</b><kbd class="navkey65">'+esc(keyLabel65(key))+'</kbd></div>';
 }).join('');
 const body='<section class="forge75-block"><header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">1</span><div><b>Interface</b><small>Cena e conta</small></div></header>'+
  '<label>Movimento da cena<select data-scene-motion>'+options({system:'Usar preferência do navegador',full:'Animações completas',reduced:'Movimento reduzido'},animation)+'</select></label>'+
  '<div class="settings65"><a href="wiki.html" target="_blank" rel="noopener">Abrir Wiki</a><button type="button" class="secondary" data-ui65="reset">Restaurar preferências locais</button><button type="button" class="secondary" data-ui65="security">Segurança da conta</button><button type="button" class="secondary" data-ui65="logout">Sair da conta</button></div></section>'+
  '<section class="forge75-block"><header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">⌨</span><div><b>Atalhos de janela</b><small>Evita WASD, E e P · pausa continua em P</small></div></header>'+
  '<div class="hall76-shortcuts">'+shortcutRows+'</div><p class="forge75-guide-note">P pausa/retoma a atividade. Esc fecha a janela atual.</p></section>'+
  '<section class="forge75-block"><header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">2</span><div><b>Som e HUD</b><small>Volumes e visibilidade</small></div></header>'+
  audioControls+'<div class="hud-options">'+Object.entries(hudLabels).map(([key,label])=>'<label><input type="checkbox" data-hud-visible="'+key+'" '+(hiddenHud[key]?'':'checked')+'>'+label+'</label>').join('')+'</div>'+combatDetails()+'</section>';
 return hallShell75({id:'settings',body});
}
function log65(){const c=data.character;return '<h3>Registro da aventura</h3><p>'+esc(c.lastEvent)+'</p><p>'+esc(c.lastCast||'')+'</p><h4>Sessões recentes</h4>'+c.history.map(a=>'<p>'+esc(regions[a.z])+' · '+esc(a.reason||a.mode)+' · '+nf(a.kills)+' abates</p>').join('');}
let marketTab65='offers';
function market65(){
 const rarityOpts={all:'Todas raridades',...Object.fromEntries(rar.map((name,i)=>[i,name]))};
 const sortOpts={recent:'Mais recentes',priceAsc:'Preço ↑',priceDesc:'Preço ↓',fair:'Mais justos'};
 const body='<div class="market71-filters">'+
  '<label class="forge72-field"><span>Slot</span><select id="market-slot">'+options({all:'Todos os slots',...slots},marketSlot)+'</select></label>'+
  '<label class="forge72-field"><span>Raridade</span><select id="market-rarity">'+options(rarityOpts,marketRarity)+'</select></label>'+
  '<label class="forge72-field"><span>Ordenar</span><select id="market-sort">'+options(sortOpts,marketSort)+'</select></label></div>'+marketPanel();
 return hallShell75({
  id:'market',meta:'<span class="forge75-gold px-mono" title="Saldo">◈ '+nf(market.gold)+'</span>',
  tabs:[{id:'offers',label:'Ofertas',ico:'🏷'},{id:'sell',label:'Anunciar',ico:'✚'},{id:'mine',label:'Meus',ico:'☰'}],
  tab:marketTab65,tabAttr:'data-market65',body
 });
}

function wrapStageHall75(id,body,opts={}){
 if(!isStage65(id))return body;
 if(typeof body==='string'&&body.includes('data-hall-id="'+id+'"'))return body;
 return hallShell75({id,...opts,body});
}
function captureHallScroll65(w){
 const body=w.querySelector('.window-body'),panel=w.querySelector('.panel65'),scroll=w.querySelector('.forge75-scroll');
 return {body:body?.scrollTop||0,panel:panel?.scrollTop||0,hall:scroll?.scrollTop||0};
}
function restoreHallScroll65(w,snap){
 if(!snap)return;
 const body=w.querySelector('.window-body'),panel=w.querySelector('.panel65'),scroll=w.querySelector('.forge75-scroll');
 if(body)body.scrollTop=snap.body;
 if(panel)panel.scrollTop=snap.panel;
 if(scroll)scroll.scrollTop=snap.hall;
}
async function renderPanel(id=page,open=true){if(!data?.character||!defs65[id])return;const w=win65(id),panel=w.querySelector('.panel65');const scrollSnap=!w.hidden?captureHallScroll65(w):null;if(open){const was=w.hidden;w.hidden=false;if(was)fit65(id);focus65(id);}else if(w.hidden)return;pressed65();if(id==='play'){
 panel.innerHTML=hallShell75({id:'play',meta:hallMetaGold75(data.character),body:'<div data-hall-journey class="hall77-journey"></div><section class="forge75-block hall77-live"><header class="forge75-block-head"><span class="forge75-step" aria-hidden="true">◎</span><div><b>Ao vivo</b><small>Estado da atividade</small></div></header>'+play()+'</section>'});
 const host=panel.querySelector('[data-hall-journey]');
 if(host){host.append($('journey61'));$('journey61').hidden=false;journey61(data.character);}
}
else if(id==='character')panel.innerHTML=character();
else if(id==='bag')panel.innerHTML=inventoryHall66();
else if(id==='vault'){panel.innerHTML=vaultPanel();filterVault(w);}
else if(id==='chronicles')panel.innerHTML=wrapStageHall75('chronicles',chronicles65());
else if(id==='dungeon')panel.innerHTML=wrapStageHall75('dungeon',dungeon65(),{meta:hallMetaGold75(data.character)});
else if(id==='analyzer')paintAnalyzer66(true);
else if(id==='log')panel.innerHTML=wrapStageHall75('log',log65());
else if(id==='settings')panel.innerHTML=settings65();
else if(id==='city')panel.innerHTML=wrapStageHall75('city',city65());
else if(['hunt','boss','train'].includes(id))panel.innerHTML=wrapStageHall75(id,activity65(id),{meta:hallMetaGold75(data.character)});
else if(id==='sub')panel.innerHTML=wrapStageHall75('sub',sub65(),{meta:hallMetaGold75(data.character)});
else if(id==='achieve')panel.innerHTML=achieve67();
else if(id==='meta')panel.innerHTML=meta93();
else if(id==='pets')panel.innerHTML=petsPanel93();
else if(id==='guild'){
 const g=data.character.guild;
 if(!g)guildTab94='hall';
 else if(!guildTabs94.some(t=>t.id===guildTab94))guildTab94='hall';
 panel.innerHTML=hallShell75({
  id:'guild',
  blurb:g?'Bandeira · MotD · roster · gestão do líder':'Crie ou entre · identidade social sem economia compartilhada',
  meta:(g?'<span class="px-chip px-mono">['+esc(g.tag)+'] · '+nf(g.members)+'/'+nf(g.cap||40)+'</span>':'<span class="px-chip">Sem guilda</span>')+hallMetaGold75(data.character),
  tabs:g?guildTabs94:[],
  tab:guildTab94,
  tabAttr:'data-guildtab94',
  body:guildPane93(data.character)
 });
}
else if(id==='party'){
 const p=data.character.party,inv=data.character.partyInvite;
 const chip=p
  ?'<span class="px-chip px-mono">⚑ '+nf(p.members.length)+'/'+nf(p.cap||3)+'</span>'
  :(inv?'<span class="px-chip is-ready">Convite · '+nf(inv.seconds)+'s</span>':'<span class="px-chip">Solo</span>');
 panel.innerHTML=hallShell75({
  id:'party',
  blurb:p?'Formação ativa · split em DG/Boss':'Convide 2–3 heróis para expedições',
  meta:chip+hallMetaGold75(data.character),
  body:partyPane93(data.character)
 });
}
else if(id==='cons')panel.innerHTML=cons65();
else if(id==='rotation'){panel.innerHTML=rotation();bindRotation78(panel);}
else if(id==='merchant'){
 if(open&&!merchantId&&!data.character.activity){
  const opened=await request('/action','POST',{action:'openMerchant'});
  const id=opened.character.merchant.id;
  if(w.hidden){await request('/action','POST',{action:'closeMerchant',merchantId:id});return;}
  data=opened;merchantId=id;merchantTab='sell';
 }
 panel.innerHTML=merchant();
 filterMerchant(w);
}
else if(id==='bestiary')panel.innerHTML=wrapStageHall75('bestiary',bestiary(),{meta:hallMetaGold75(data.character)});
else if(id==='prof')renderProfPanel(panel);
else if(id==='craft')renderCraftPanel(panel);
else if(id==='talent'){panel.innerHTML=hallShell75({id:'talent',meta:'<span class="px-chip px-mono">'+data.character.freeTalents+' pts</span>'+hallMetaGold75(data.character),tabs:[{id:'tree',label:'Árvore',ico:'▣',hint:'Caminhos e nós'},{id:'synergy',label:'Sinergias',ico:'✦',hint:'Identidade da vocação'}],tab:talentTab95,tabAttr:'data-talenttab95',body:talents()});requestAnimationFrame(connect64);}
else if(id==='market'){market=await request('/market');marketClock={server:market.serverNow??Date.now(),observed:performance.now()};panel.innerHTML=market65();updateMarketCountdown();}
else if(id==='ranking'){
 const useBracket=category==='tower'||category==='towerWeek';
 const qs='/ranking?category='+encodeURIComponent(category)+'&page='+rankPage+(rankCls?'&cls='+encodeURIComponent(rankCls):'')+(useBracket&&rankBracket?'&bracket='+encodeURIComponent(rankBracket):'');
 const r=await request(qs);
 const medals={1:['✦','Ouro'],2:['◆','Prata'],3:['▲','Bronze']};
 const mineName=data.character.name;
 const rows=r.rows.map(i=>{
  const you=i.you||i.name===mineName,medal=medals[i.rank],accent=themes64[i.cls]?.accent||'#d7b775',crest=vocationCrests[i.cls]?vocationCrest(i.cls,accent):'';
  return '<article class="px-card rank71-row'+(you?' is-you':'')+(medal?' ranking-medal rank-'+i.rank:i.rank<=10?' ranking-top-ten':'')+'" title="'+esc(i.name+' · '+(voc[i.cls]||i.cls)+' · Nv. '+i.level+' · '+cats[category]+' '+nf(i.score))+'"><div class="px-mono"><span class="px-chip">'+
   (medal?'<span class="ranking-insignia" aria-label="'+medal[1]+'">'+medal[0]+'</span> ':'')+'#'+i.rank+'</span> '+
   '<b>'+esc(i.name)+(you?' <span class="px-chip rank71-you">Você</span>':'')+'</b><small>'+crest+esc(voc[i.cls]||i.cls)+' · Nv. '+i.level+'</small></div>'+
   '<span class="px-chip px-mono" title="Nível do personagem">Nv. '+i.level+'</span><strong class="px-mono" title="'+esc(cats[category])+'">'+nf(i.score)+'</strong></article>';
 }).join('');
 const self=r.self;rankSelf=self||null;
 const selfCard=self
  ?'<aside class="rank71-self'+(self.onPage?' is-onpage':'')+'"><b>Você está aqui · #'+self.rank+'</b><small>'+esc(self.name)+' · '+(voc[self.cls]||self.cls)+' · '+esc(cats[category])+' '+nf(self.score)+(self.onPage?' · nesta página':' · fora desta página')+'</small>'+
   (!self.onPage?'<button type="button" class="secondary" data-act="rank-jump">Ir à minha página</button>':'')+'</aside>'
  :'';
 const clsOpts={'':'Todas as vocações',...voc};
 const bracketOpts=(r.brackets||[]).map(b=>'<option value="'+esc(b.id)+'" '+(rankBracket===b.id?'selected':'')+'>'+esc(b.label)+'</option>').join('');
 panel.innerHTML=hallShell75({id:'ranking',blurb:cats[category]+(rankCls?' · '+(voc[rankCls]||rankCls):'')+(useBracket&&rankBracket?' · '+rankBracket:'')+' · página '+(rankPage+1),body:
  '<div class="rank71-filters"><label class="forge72-field"><span>Categoria</span><select id="rankcat">'+options(cats,category)+'</select></label>'+
  (useBracket?'<label class="forge72-field"><span>Bracket</span><select id="rankbracket"><option value="">Todos</option>'+bracketOpts+'</select></label>':'')+
  '<label class="forge72-field"><span>Vocação</span><select id="rankcls">'+options(clsOpts,rankCls)+'</select></label></div>'+
  selfCard+
  '<div class="ranking-table px-grid" style="grid-template-columns:1fr">'+rows+'</div>'+
  (rows?'':'<p>Nenhum personagem nesta página.</p>')+
  '<div class="row"><button data-act="prev" '+(!rankPage?'disabled':'')+'>Anterior</button><button data-act="next" '+(r.rows.length<50?'disabled':'')+'>Próxima</button></div><p class="forge75-guide-note">Poder = 10 × nível + soma do poder equipado (iLvl, melhorias e runas) × multiplicador de raridade.</p>'});
}
if(id!=='analyzer')bindHallShell75(panel,id);
for(const banner of panel.querySelectorAll('[data-atlas-map]')){
 banner.style.backgroundImage='linear-gradient(0deg,#101218ee,transparent),url(assets/maps/'+banner.dataset.atlasMap+'.webp)';
}
for(const meter of panel.querySelectorAll('[data-stock-width]'))meter.style.width=meter.dataset.stockWidth;
for(const [attribute,property] of [
 ['data-slot-color','--slotrar'],['data-rarity-color','--rar'],['data-node-color','--node'],
 ['data-vocation-color','--vocation'],['data-path-color','--path'],['data-achievement-color','--ac']
]){
 for(const element of panel.querySelectorAll('['+attribute+']'))element.style.setProperty(property,element.getAttribute(attribute));
}
 if(scrollSnap)restoreHallScroll65(w,scrollSnap);
 if(id==='bag')positionBagActions(panel);
}
async function refresh65(){const id=page;await renderPanel(id);for(const [k,w] of windows65)if(k!==id&&!w.hidden&&!['market','ranking'].includes(k))await renderPanel(k,false);}
async function run(fn){if(busy)return;busy=true;try{if(polling)await polling;await fn();}catch(e){status(e.message);}finally{busy=false;}}

// Client-only presentation. No game state is calculated or saved here.
function connect64(){const grid=document.querySelector('.tal47-grid'),svg=grid?.querySelector('svg');if(!svg||!data?.character)return;const r=grid.getBoundingClientRect();if(!r.width||!r.height)return;svg.setAttribute('viewBox','0 0 '+r.width+' '+r.height);const nodes=new Map([...grid.querySelectorAll('[data-node62]')].map(e=>[e.dataset.node62,e]));const model=data.character.talentTree.flatMap(p=>p.nodes);let markup='';for(const n of model){const e=nodes.get(n.id);if(!e)continue;const t=e.getBoundingClientRect();for(const id of n.req){const from=nodes.get(id);if(!from)continue;const s=from.getBoundingClientRect(),x=s.left+s.width/2-r.left,y=s.bottom-r.top,X=t.left+t.width/2-r.left,Y=t.top-r.top,mid=(y+Y)/2;markup+='<path class="'+((model.find(k=>k.id===id)?.rank||0)>=2?'lit':'')+'" d="M'+x+' '+y+' V'+mid+' H'+X+' V'+Y+'"/>';}}svg.innerHTML=markup;}
const panelObserver64=new ResizeObserver(connect64);
const tooltip64=document.createElement('div');tooltip64.id='tal47-tip';tooltip64.hidden=true;tooltip64.setAttribute('role','tooltip');document.body.append(tooltip64);
const tooltipTargets='[data-node62],[data-bag64],[data-gearitem66],[data-hud-skill],[data-potion-tip],[data-material-tip],[data-rune-tip],[data-merchant-item],[data-mastery-tip],[data-market-item],[data-chat-item],[data-chat-who],[data-attr-tip]';
const tooltipRarity=['#b9bec6','#88c88f','#7aaff0','#c29ae5','#efc36e'];
let tooltipAnchor=null;
function clearTipRarity64(){
 tooltip64.classList.remove('rarity61-0','rarity61-1','rarity61-2','rarity61-3','rarity61-4','is-unique-tip');
}
function hide64(){
 tooltip64.hidden=true;
 tooltip64.classList.remove('bag-compare-tip','chat71-who-tip');
 clearTipRarity64();
 if(tooltipAnchor?.getAttribute('aria-describedby')===tooltip64.id)tooltipAnchor.removeAttribute('aria-describedby');
 tooltipAnchor=null;
}
function tooltipHeader(icon,type,name){
 return '<div class="tal47-detailhead">'+icon+'<div><small>'+esc(type)+'</small><h3>'+esc(name)+'</h3></div></div>';
}
function tooltipRows(rows){
 return '<dl class="detail-tooltip-rows">'+rows.filter(([,v])=>v!=null).map(([k,v,delta])=>'<div><dt>'+esc(k)+'</dt><dd'+(delta?' class="'+(delta>0?'better':'worse')+'"':'')+'>'+esc(v)+'</dd></div>').join('')+'</dl>';
}
function tooltipEffects(title,entries){
 const descriptions=entries.filter(([,text])=>text);
 if(!descriptions.length)return '';
 return '<h4>'+esc(title)+'</h4><div class="detail-tooltip-effects">'+descriptions.map(([label,text])=>
  '<div>'+(label?'<strong>'+esc(label)+'</strong>':'')+'<p>'+esc(text)+'</p></div>'
 ).join('')+'</div>';
}
function abilityTooltip(n,c){
 const k=n.skill,s=n.synergy;
 const conditions={...Object.fromEntries(Object.entries(heroStatuses).map(([id,[label]])=>[id,label])),curse:'Maldição'};
 return tooltipHeader('<span class="tal47-symbol">'+(n.active?abilityIcon(n):skillIcon63('attr'))+'</span>',n.active?'Habilidade ativa':'Talento passivo',n.name)+
  tooltipRows([['Grau',n.rank+' / '+n.max],['Nível necessário',n.level],['Elemento',elementNames[k?.element]],['Custo de mana',k?k.mana+' PM':null],['Custo agora',k?(c.mana<c.stats.mana*.35&&k.lowManaCost!=null?k.lowManaCost:k.mana)+' PM'+(c.mana<c.stats.mana*.35&&k.lowManaCost!=null?' · mana baixa':''):null],['Custo abaixo de 35% de mana',k?.lowManaCost!=null?k.lowManaCost+' PM':null],['Recarga',k?k.cd+' s':null],['Recarga restante',c.cooldowns?.[n.id]>0?c.cooldowns[n.id]+' s':null],['Potência',k?.power?nf(k.power)+'×':null],['Cura base',k?.heal?nf(k.heal*100)+'%':null]])+
  tooltipEffects('Efeito e condições',[
   [null,k?n.desc:n.desc||n.name],
   ['Condições aplicadas',k?.effects?.map(id=>conditions[id]||id).join(' · ')],
   ['Guarda',k?.guard?'Concede guarda ao personagem.':null],
   ['Bônus temporário',k?.buff13?(attrNames67[k.buff13.stat]||n.name)+' por '+k.buff13.duration+' s.':null]
  ])+
  (s?tooltipEffects('Sinergia',[[s.name,[s.condition,s.effect,s.requirement,s.rank?'Grau '+s.rank:'Prévia do grau 1'].filter(Boolean).join(' · ')] ]):'');
}
function itemTooltip(i,c,other=null,comparisonEquipped=false){
 const d=i.data;
 const relic=d.relic!=null?c.relicCatalog[d.relic]:null;
 const corruption={ward:'Concede +2,5 pontos percentuais de resistência.',power:'Aumenta o dano em 3,5%.',scar:'Cicatriz sem bônus de combate.'};
 const effects=[
  [relic?.name||'Relíquia',relic?.effect],
  ['Encantamento',d.enchant?'Concede resistência a '+elementNames[d.enchant]+'.':null],
  ['Despertar',d.awake?'Aumenta a potência em 4%.':null],
  ['Corrupção',corruption[d.corrupt]]
 ].filter(([,description])=>description);
 const own=d.mods||{},against=other?.data?.mods||{};
 const keys=new Set([...Object.keys(own),...Object.keys(against)]);
 const attributes=[...keys].map(k=>{
  const v=own[k]||0,delta=other?Math.sign(v-(against[k]||0)):0;
  return [itemStatName(k),(delta>0?'▲ ':delta<0?'▼ ':'')+itemStatValue(k,v),delta];
 });
 const typeLabel=(d.unique?'Único · ':'')+(d.relic!=null?'Relíquia · ':'')+rar[i.rarity];
 return tooltipHeader(itemIcon(i),typeLabel,i.name+(d.upgrade?' +'+d.upgrade:''))+(comparisonEquipped?'<span class="comparison-equipped">Equipado</span>':'')+
  itemPerkBlock(d,c)+
  tooltipRows([['Tipo',slots[i.slot]],['Nível necessário',i.level],['Nível do item',i.power],['Vocação',voc[d.vocation]||'Todas'],['Refino',d.refine?['','I','II','III'][d.refine]:null],['Qualidade dos materiais',Number.isFinite(d.materialQuality)?nf(d.materialQuality)+' / 4':null],['Venda',i.npcValue==null?null:nf(i.npcValue)+' ◈']])+
  (attributes.length?'<h4>Atributos</h4>'+tooltipRows(attributes):'')+
  tooltipEffects('Efeitos especiais',effects)+
  equipmentSockets(d,c);
}
function potionTooltip(id,p,c){
 const instant=p.kind==='hp'||p.kind==='mp',life=p.kind==='hp',target=life?'PV':'PM';
 const effects=instant?'Recupera '+Math.round(p.fraction*100)+'% dos '+target+' máximos ('+nf(Math.ceil((life?c.stats.hp:c.stats.mana)*p.fraction))+' '+target+').':
  p.kind==='attr'?'+3 '+attrNames67[p.attribute]+'.':'+15% relativo na chance de encontrar equipamento em caçada.';
 const remaining=instant?c.potionCD[p.kind]:c.elixirs[id];
 return tooltipHeader('<span class="tal47-symbol">'+potionIcon(id,p)+'</span>',instant?'Poção':'Elixir',p.name)+
  tooltipRows([[instant?'Recarga':'Duração',p.cd+' s'],['Estoque',nf(c.potions[id]||0)],['Mercador',nf(p.price)+' ◈'],['Tempo restante',remaining>0?remaining+' s':null]])+tooltipEffects('Efeito',[[null,effects]]);
}
function show64(e){
 const el=e.target.closest?.(tooltipTargets),c=data?.character,chatItem=el?.dataset?.chatItem?(()=>{try{return JSON.parse(el.dataset.chatItem)}catch{return null}})():null;
 const chatWho=el?.dataset?.chatWho?(()=>{try{return JSON.parse(el.dataset.chatWho)}catch{return null}})():null;
 if(!el||!c||e.pointerType==='touch'||el===tooltipAnchor||el.matches('[data-bag64].active'))return;
 const mastery=el.dataset.masteryTip;
 const attrTip=el.dataset.attrTip;
 const nodeId=el.dataset.node62||el.dataset.hudSkill||mastery;
 const path=nodeId?c.talentTree?.findIndex(p=>p.nodes.some(n=>n.id===nodeId)):-1;
 const n=path>=0?c.talentTree[path].nodes.find(n=>n.id===nodeId):null;
 const i=el.dataset.marketItem?[...(market?.items||[]),...(market?.offers||[]),...(market?.mine||[])].find(item=>item.id===el.dataset.marketItem):
 (el.dataset.merchantItem?[...data.items,...(data.merchantSales||[])]:data.items).find(i=>String(i.id)===(el.dataset.bag64||el.dataset.gearitem66||el.dataset.merchantItem));
 const potionId=el.dataset.potionTip,p=c.potionsCatalog?.[potionId];
 const key=el.dataset.materialTip,m=key?materialInfo(key,c):null;
 const runeId=el.dataset.runeTip,rune=c.runeCatalog?.[runeId];
 if(chatWho){
  hide64();tooltipAnchor=el;
  if(!el.hasAttribute('aria-describedby'))el.setAttribute('aria-describedby',tooltip64.id);
  tooltip64.style.setProperty('--path',themes64[chatWho.cls]?.accent||'#d7b775');
  tooltip64.innerHTML=chatWhoTip71(chatWho);
  tooltip64.classList.add('chat71-who-tip');
  tooltip64.hidden=false;
  positionTooltip64(el);
  return;
 }
 if(chatItem){
  hide64();tooltipAnchor=el;
  if(!el.hasAttribute('aria-describedby'))el.setAttribute('aria-describedby',tooltip64.id);
  tooltip64.style.setProperty('--path',tooltipRarity[chatItem.rarity]||'#efc36e');
  tooltip64.innerHTML=chatPreviewTip71(chatItem,c);
  tooltip64.hidden=false;
  positionTooltip64(el);
  return;
 }
 if(attrTip&&attributeGlyphs[attrTip]){
  hide64();tooltipAnchor=el;
  if(!el.hasAttribute('aria-describedby'))el.setAttribute('aria-describedby',tooltip64.id);
  tooltip64.style.setProperty('--path',themes64[c.cls].accent);
  tooltip64.innerHTML=attributeTooltip(attrTip,c);
  tooltip64.classList.remove('bag-compare-tip');
  tooltip64.hidden=false;
  positionTooltip64(el);
  return;
 }
 if(!n&&!i&&!p&&!m&&!rune)return;
 hide64();tooltipAnchor=el;
 if(!el.hasAttribute('aria-describedby'))el.setAttribute('aria-describedby',tooltip64.id);
 const theme=themes64[c.cls],color=rune?tooltipRarity[rune.rarity]:m?tooltipRarity[m.grade]:i?tooltipRarity[i.rarity]:n?theme.colors[path]||theme.accent:({hp:'#d98289',mp:'#8eb4f2',attr:'#b5a0df',loot:'#efc36e'}[p.kind]);
 tooltip64.style.setProperty('--path',color||'#d7b775');
 clearTipRarity64();
 if(i){
  tooltip64.classList.add('rarity61-'+i.rarity);
  if(i.data?.unique)tooltip64.classList.add('is-unique-tip');
 }else if(rune)tooltip64.classList.add('rarity61-'+rune.rarity);
 else if(m&&Number.isInteger(m.grade))tooltip64.classList.add('rarity61-'+m.grade);
 tooltip64.innerHTML=mastery?tooltipHeader('<span class="tal47-symbol">'+abilityIcon(n)+'</span>','Maestria',n.name)+
  tooltipRows([['Conjurações',nf(c.casts[n.id]||0)],['Primeira escolha','30 conjurações · grátis'],['Domínio','120 conjurações'],['Troca de forma',nf(60+c.level*3)+' ◈']])+
  tooltipEffects('Formas',Object.values(masteryForms).map(form=>[form.name,form.details])):rune?tooltipHeader('<span class="tal47-symbol">'+runeIcon(rune)+'</span>',rar[rune.rarity],rune.name)+
  tooltipRows([['Encaixe',slots[rune.slot]],['Estoque',nf(c.runeStock[runeId]||0)]])+tooltipEffects('Efeito',[[null,rune.desc]]):m?tooltipHeader(m.src?'<img class="material-tooltip-icon" src="'+esc(m.src)+'" alt="">':'<span class="tal47-symbol">◆</span>',rar[m.grade]||'Material',m.name)+
  tooltipRows([['Origem',m.source],['Região',regions[m.zone]],['Tier',m.zone+1],['Estoque',nf(c.materials[key]||0)],['Venda por unidade',c.materialQuotes?.[key]?nf(c.materialQuotes[key])+' ◈':null]])+
  tooltipEffects('Uso',[[null,m.uses]]):i?itemTooltip(i,c):p?potionTooltip(potionId,p,c):abilityTooltip(n,c);
 const equipped=i&&!i.equipped&&(el.dataset.bag64||el.dataset.marketItem)&&data.items.find(item=>item.equipped&&item.slot===i.slot);
 tooltip64.classList.toggle('bag-compare-tip',!!equipped);
 if(equipped){
  tooltip64.innerHTML='<section class="rarity61-'+i.rarity+'">'+itemTooltip(i,c,equipped)+'</section>'+
   '<section class="rarity61-'+equipped.rarity+'">'+itemTooltip(equipped,c,i,true)+'</section>';
 }
 tooltip64.hidden=false;
 positionTooltip64(el);
}
function positionTooltip64(el){
 const r=el.getBoundingClientRect(),w=tooltip64.offsetWidth,h=tooltip64.offsetHeight;
 tooltip64.style.left=Math.max(6,Math.min(innerWidth-w-6,r.right+8+w<=innerWidth?r.right+8:r.left-w-8))+'px';
 tooltip64.style.top=Math.max(6,Math.min(r.top,innerHeight-h-6))+'px';
}
function leave64(e){if(tooltipAnchor?.contains(e.target)&&!(e.relatedTarget instanceof Node&&tooltipAnchor.contains(e.relatedTarget)))hide64();}
document.addEventListener('pointerover',show64);
document.addEventListener('focusin',show64);
document.addEventListener('pointerout',leave64);
document.addEventListener('focusout',leave64);
document.addEventListener('pointerdown',e=>{
 const bagTile=e.target.closest?.('[data-bag64]');
 if(bagTile){
  // Evita o foco nativo rolar a lista até o slot clicado.
  e.preventDefault();
 }
 const popup=document.querySelector('#win-bag:not([hidden]) .bag-action-popup:not([hidden])');
 if(popup&&!e.target.closest('.bag-action-popup,[data-bag64]')){
  popup.hidden=true;
  document.querySelector('#win-bag [data-bag64].active')?.classList.remove('active');
  selectedBag64=null;
 }
});
document.addEventListener('scroll',e=>{
 if(e.target.closest?.('#win-bag')){
  const panel=document.querySelector('#win-bag .panel65');
  if(panel)positionBagActions(panel);
 }
},true);
document.addEventListener('scroll',e=>{
 if(!tooltipAnchor)return;
 const anchor=tooltipAnchor,rect=anchor.getBoundingClientRect(),scroller=e.target;
 const bounds=scroller.contains?.(anchor)&&scroller.getBoundingClientRect?.();
 if(!anchor.isConnected||rect.bottom<=0||rect.top>=innerHeight||bounds&&(rect.bottom<=bounds.top||rect.top>=bounds.bottom))hide64();
 else positionTooltip64(anchor);
},true);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&selectedBag64&&document.querySelector('#win-bag:not([hidden]) .bag71-inspect')){
  e.preventDefault();e.stopImmediatePropagation();
  selectedBag64=null;hide64();
  const panel=document.querySelector('#win-bag .panel65');
  if(panel)run(()=>renderPanel('bag',false));
  return;
 }
 if(e.key==='Escape'&&!tooltip64.hidden){e.preventDefault();e.stopImmediatePropagation();hide64();}
},true);
window.addEventListener('resize',()=>{hide64();connect64();});


$('auth').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),op=e.submitter?.value==='register'?'register':'login',user=String(f.get('username')||''),pass=String(f.get('password')||''),keep=f.get('remember')==='1';run(async()=>{const r=await request('/auth/'+op,'POST',{username:user,password:pass,...(op==='register'?{invite:f.get('invite')||''}:{})});setSessionToken(r.token);if(keep)writeRememberedLogin(user);else clearRememberedLogin();e.target.reset();applyRememberedLogin();if(r.recoveryCode)showRecovery(r.recoveryCode);creating71=false;selectedCharId=null;data=await request('/state');display();closeAll65();status('Conectado ao servidor.');});};
$('character').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);run(async()=>{const r=await request('/character','POST',Object.fromEntries(f));creating71=false;selectedCharId=r.character?.id||null;data={character:null,roster:r.roster||[]};display();status('Personagem criado. Selecione o slot e toque em Jogar.');});};
$('roster71-cards')?.addEventListener('click',e=>{
 const card=e.target.closest('[data-slot71]');if(!card||!$('roster')||$('roster').hidden)return;
 if(card.classList.contains('roster71-empty')){creating71=true;selectedCharId=null;display();status('Escolha nome, aparência e vocação.');return;}
 selectedCharId=card.dataset.char71||null;renderRoster71();
});
$('roster71-play')?.addEventListener('click',()=>{if(!selectedCharId)return;run(async()=>{data=await request('/character/select','POST',{id:selectedCharId});display();closeAll65();status('Bem-vindo a Vespera.');});});
$('roster71-create')?.addEventListener('click',()=>{if(rosterSlots.filter(s=>!s.empty).length>=4)return;creating71=true;display();});
$('roster71-delete')?.addEventListener('click',()=>{
 if(!selectedCharId)return;
 const slot=rosterSlots.find(s=>s.id===selectedCharId);if(!slot||slot.empty)return;
 if(!confirm('Excluir permanentemente '+slot.name+'? Esta ação não pode ser desfeita.'))return;
 run(async()=>{const r=await request('/character','DELETE',{id:selectedCharId});selectedCharId=null;data={character:null,roster:r.roster||[]};display();status('Personagem excluído.');});
});
$('create71-back')?.addEventListener('click',()=>{creating71=false;display();});
$('swap71')?.addEventListener('click',()=>run(async()=>{
 try{
  if(data?.character?.party)await request('/action','POST',{action:'partyLeave'}).catch(()=>{});
  await leaveCityPresence();
 }catch{}
 const r=await request('/character/deselect','POST');
 creating71=false;selectedCharId=null;data={character:null,roster:r.roster||[]};closeAll65();page='play';window.eldoriaChat71?.resetSession?.();display();status('Escolha um personagem.');
}));
function showRecovery(code){$('code54').textContent=code;$('recovery54-dialog').showModal();}
$('code54-close').onclick=()=>{$('recovery54-dialog').close();};$('recovery54-dialog').addEventListener('close',()=>{$('code54').textContent='';});
$('recover54').onsubmit=e=>{e.preventDefault();const form=e.target,p=Object.fromEntries(new FormData(form));run(async()=>{const r=await request('/auth/recover','POST',p);form.reset();showRecovery(r.recoveryCode);status('Senha redefinida. Entre com a nova senha.');});};
$('security54').onclick=()=>{$('security54-status').textContent='';$('security54-dialog').showModal();};$('security54-close').onclick=()=>$('security54-dialog').close();$('security54-dialog').addEventListener('close',()=>{$('security54-form').reset();});
$('security54-form').onsubmit=e=>{e.preventDefault();const form=e.target,p=Object.fromEntries(new FormData(form)),change=e.submitter?.value==='change';run(async()=>{if(change&&!p.newPassword)throw Error('Informe a nova senha.');const r=await request(change?'/auth/change-password':'/auth/recovery-code','POST',p);form.reset();$('security54-dialog').close();if(change){clearRememberedLogin();clearSession({gate:true});page='play';window.eldoriaChat71?.resetSession?.();display();status('Senha alterada. Entre novamente e gere um novo código de recuperação.');}else showRecovery(r.recoveryCode);});};
$('logout').onclick=()=>run(logout71);
$('play71')?.addEventListener('click',enterLogin71);
$('back71')?.addEventListener('click',leaveLogin71);
async function confirmReturnToCity(c){
 const mode=c?.activity?.mode;
 if(!['dungeon','boss','trial'].includes(mode))return true;
 const label=mode==='boss'?'o confronto com o chefe':mode==='trial'?'a provação':'a expedição de dungeon';
 return confirmGame('Retornar a Vespera agora? Isso encerra '+label+' e aplica a venda automática de loot.');
}
async function runActivityAction(action){
 data=await request('/action','POST',{action});
 display();
 if(windows65.has('play')&&!windows65.get('play').hidden)await renderPanel('play',false);
 if(windows65.has('rotation')&&!windows65.get('rotation').hidden)await renderPanel('rotation',false);
 status(data.character.lastEvent);
}
async function setPotionGrade(kind,potion){
 const c=data.character;if(!c||!['hp','mp'].includes(kind)||!potion)return;
 data=await request('/action','POST',{action:'autoPotion',key:kind,threshold:c.autoPotion[kind]||0,potion,fallback:!!c.autoPotion[kind+'Fallback']});
 display();
 status('Poção de '+(kind==='hp'?'vida':'mana')+' ativa: '+(data.character.potionsCatalog?.[potion]?.name||potion)+'.');
}
async function cyclePotionGrade(kind){
 const c=data.character;if(!c||!['hp','mp'].includes(kind))return;
 const grades=[1,2,3].map(n=>kind+n).filter(id=>Object.hasOwn(c.potionsCatalog||{},id)||Object.hasOwn(c.potions,id));
 if(!grades.length)return;
 const current=c.autoPotion[kind+'Key']||potionHudKey(c,kind);
 await setPotionGrade(kind,grades[(Math.max(0,grades.indexOf(current))+1)%grades.length]);
}
$('journey61').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;
 if(b.id==='start61'||b.dataset.start61!=null){
  if(b.dataset.zone61!==undefined)journeyZone61=Number(b.dataset.zone61);
  run(async()=>{rememberLastJourney(journeyMode61,journeyMode61==='train'?0:journeyZone61,journeyProf61);data=await request('/action','POST',{action:'start',mode:journeyMode61,zone:journeyMode61==='train'?0:journeyZone61,prof:journeyProf61});display();close65('play');status(data.character.lastEvent);});
  return;
 }
 if(b.dataset.mode61){journeyMode61=b.dataset.mode61;journeyZone61=0;}
 else if(b.dataset.zone61!==undefined)journeyZone61=Number(b.dataset.zone61);
 else if(b.dataset.prof61)journeyProf61=b.dataset.prof61;
 journey61(data.character);
};
let lastPotionCue=0;
function flashOrb(kind){
 const orb=document.querySelector('#combatHUD22 .c22-orb.'+(kind==='mp'?'mp':'hp'));
 if(!orb)return;
 orb.classList.remove('is-flash');
 void orb.offsetWidth;
 orb.classList.add('is-flash');
}
function signalPotion(kind){
 const now=performance.now();
 if(now-lastPotionCue<450)return;
 lastPotionCue=now;
 window.eldoria52Scene?.cue?.('potion');
 flashOrb(kind);
}
$('quick61').onclick=e=>{
 const grade=e.target.closest('[data-potion-set]');
 if(grade){e.preventDefault();window.eldoria52Scene?.cue?.('ui');run(()=>setPotionGrade(grade.dataset.potionKind,grade.dataset.potionSet));return;}
 const b=e.target.closest('[data-quick61]');if(!b||b.disabled)return;run(async()=>{const k=b.dataset.quick61;if(k==='stop'){if(!await confirmReturnToCity(data.character))return;await runActivityAction('stop');return;}if(['pauseActivity','resumeActivity'].includes(k)){await runActivityAction(k);return;}if(k==='resumeLast'){const j=lastJourneyPref();if(!j||data.character.activity)return;rememberLastJourney(j.mode,j.zone,j.prof);data=await request('/action','POST',{action:'start',mode:j.mode,zone:j.mode==='train'?0:j.zone,prof:j.prof});display();status(data.character.lastEvent);return;}const kind=k.startsWith('mp')?'mp':'hp';data=await request('/action','POST',{action:'usePotion',key:k});display();signalPotion(kind);if(windows65.has('play')&&!windows65.get('play').hidden)await renderPanel('play',false);status(data.character.lastEvent);});
};
$('quick61').oncontextmenu=e=>{const b=e.target.closest('[data-potion-kind]');if(!b||e.target.closest('[data-potion-set]'))return;e.preventDefault();run(()=>cyclePotionGrade(b.dataset.potionKind));};
$('loc-return93')?.addEventListener('click',e=>{
 e.preventDefault();
 const b=e.currentTarget;if(b.disabled||b.hidden)return;
 run(async()=>{if(!await confirmReturnToCity(data.character))return;await runActivityAction('stop');});
});
$('combatHUD22')?.addEventListener('click',e=>{
 const open=e.target.closest('#c22-meta [data-open65]');
 if(!open)return;
 e.preventDefault();
 if(open.dataset.metatab93)metaTab93=open.dataset.metatab93;
 run(()=>toggleTab65(open.dataset.open65));
});
document.getElementById('sessionGoals93')?.addEventListener('click',e=>{
 const open=e.target.closest('[data-open65]');
 if(!open)return;
 e.preventDefault();
 if(open.dataset.metatab93)metaTab93=open.dataset.metatab93;
 run(()=>toggleTab65(open.dataset.open65));
});
$('skill52').onclick=e=>{if(!e.target.closest('.c22-slot,[data-hud-skill]'))return;run(async()=>{data=await request('/state');display();await renderPanel('rotation');});};
$('zoomIn61').onclick=()=>window.eldoria52Scene.zoom(.15);$('zoomOut61').onclick=()=>window.eldoria52Scene.zoom(-.15);

$('character63').onclick=()=>run(async()=>{data=await request('/state');display();await renderPanel('character');});
$('tabs').onclick=e=>{const g=e.target.closest('[data-group65]');if(g){const d=g.parentElement.querySelector('.navDrawer13'),show=d.hidden;menus65();d.hidden=!show;g.setAttribute('aria-expanded',String(show));return;}if(e.target.closest('#fold65')){$('tabs').classList.toggle('fold14');$('fold65').textContent=$('tabs').classList.contains('fold14')?'›':'‹';menus65();return;}const b=e.target.closest('[data-tab]');if(!b)return;menus65();run(()=>toggleTab65(b.dataset.tab));};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#tabs'))menus65();});

function openGlobalSearch92(){
 let overlay=$('search92');
 if(!overlay){
  overlay=document.createElement('div');
  overlay.id='search92';
  overlay.className='search92';
  overlay.hidden=true;
  overlay.innerHTML='<div class="search92-panel" role="dialog" aria-modal="true" aria-label="Busca global">'+
   '<label class="search92-field"><span class="sr61">Buscar</span><input type="search" id="search92-input" placeholder="Itens, talentos, receitas… (Ctrl+K)" autocomplete="off"></label>'+
   '<ul id="search92-results" class="search92-results"></ul><p class="search92-hint muted">Enter abre · Esc fecha</p></div>';
  document.body.appendChild(overlay);
  overlay.addEventListener('click',e=>{if(e.target===overlay)closeGlobalSearch92();});
  $('search92-input').addEventListener('input',()=>paintGlobalSearch92());
  $('search92-input').addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();closeGlobalSearch92();return;}
   if(e.key==='Enter'){const first=$('search92-results')?.querySelector('[data-search-go]');if(first){e.preventDefault();first.click();}}
  });
  overlay.addEventListener('click',e=>{
   const go=e.target.closest('[data-search-go]');
   if(!go)return;
   closeGlobalSearch92();
   const page=go.dataset.searchGo,extra=go.dataset.searchExtra;
   run(async()=>{
    if(page==='bag'&&extra){bagFilter61='all';selectedBag64=extra;writeQolPrefs({bagFilter:bagFilter61});}
    if(page==='talents'&&extra){talentSelected61=extra;talentTab95='tree';const pathIdx=data.character?.talentTree?.findIndex(p=>p.nodes.some(n=>n.id===extra));if(pathIdx>=0)talentPath61=pathIdx;}
    await toggleTab65(page);
   });
  });
 }
 overlay.hidden=false;
 paintGlobalSearch92();
 queueMicrotask(()=>$('search92-input')?.focus());
}
function closeGlobalSearch92(){const o=$('search92');if(o)o.hidden=true;}
function paintGlobalSearch92(){
 const q=($('search92-input')?.value||'').trim().toLowerCase();
 const list=$('search92-results');if(!list||!data?.character)return;
 if(q.length<1){list.innerHTML='<li class="muted">Digite para buscar itens, talentos e receitas.</li>';return;}
 const hits=[];
 for(const i of (data.items||[])){
  const hay=(i.name+' '+(slots[i.slot]||'')+' '+(rar[i.rarity]||'')).toLowerCase();
  if(hay.includes(q))hits.push({label:i.name+' · '+rar[i.rarity]+' · '+slots[i.slot],page:'bag',extra:i.id,group:'Itens'});
 }
 for(const n of (data.character.talentTree||[]).flatMap(p=>p.nodes)){
  if((n.name||'').toLowerCase().includes(q)||(n.desc||'').toLowerCase().includes(q))
   hits.push({label:n.name+(n.rank?' · '+n.rank+'/'+n.max:' · Nv. '+n.level),page:'talents',extra:n.id,group:'Talentos'});
 }
 const recipes=data.character.recipes||{};
 for(let z=0;z<10;z++){
  if(!recipes[z]&&z>0)continue;
  const name='Receita · '+regions[z];
  if(name.toLowerCase().includes(q)||('forja '+regions[z]).toLowerCase().includes(q))
   hits.push({label:name+(recipes[z]||z===0?'':' · bloqueada'),page:'forge',extra:String(z),group:'Receitas'});
 }
 if(q.length>=2&&['diária','diaria','diárias','diarias','temporada','vigília','vigilia','daily','season','meta'].some(w=>w.includes(q)||q.includes(w)))
  hits.push({label:'Diárias e temporada',page:'meta',extra:'',group:'Janelas'});
 const shown=hits.slice(0,24);
 list.innerHTML=shown.map(h=>'<li><button type="button" data-search-go="'+esc(h.page)+'" data-search-extra="'+esc(h.extra||'')+'"><small>'+esc(h.group)+'</small><b>'+esc(h.label)+'</b></button></li>').join('')||
  '<li class="muted">Nenhum resultado.</li>';
}

function typingTarget65(el){
 const tag=el?.tagName;
 return tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||!!el?.isContentEditable||!!el?.closest?.('input,textarea,select,[contenteditable=true],#chat71');
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('security54-dialog').open&&!$('recovery54-dialog').open&&!gameConfirmation.open){if($('search92')&&!$('search92').hidden){closeGlobalSearch92();return;}menus65();close65(page);return;}
 if((e.ctrlKey||e.metaKey)&&!e.altKey&&(e.key==='k'||e.key==='K')&&data?.character&&!document.body.classList.contains('gate61')){e.preventDefault();openGlobalSearch92();return;}
 if(e.ctrlKey||e.metaKey||e.altKey||busy||gameConfirmation.open||$('security54-dialog').open||$('recovery54-dialog').open)return;
 if(typingTarget65(e.target))return;
 if((e.key==='p'||e.key==='P')&&data?.character?.activity){
  e.preventDefault();
  run(()=>runActivityAction(data.character.activity.paused?'resumeActivity':'pauseActivity'));
  return;
 }
 if((e.key==='l'||e.key==='L')&&data?.character&&!data.character.activity&&lastJourneyPref()){
  e.preventDefault();
  run(async()=>{
   const j=lastJourneyPref();
   rememberLastJourney(j.mode,j.zone,j.prof);
   data=await request('/action','POST',{action:'start',mode:j.mode,zone:j.mode==='train'?0:j.zone,prof:j.prof});
   display();status(data.character.lastEvent);
  });
  return;
 }
 if(!data?.character||document.body.classList.contains('gate61'))return;
 const id=keyByCode65[e.key.toLowerCase()]||keyByCode65[e.key];
 if(!id)return;
 e.preventDefault();
 menus65();
 run(()=>toggleTab65(id));
});
$('windowLayer65').addEventListener('submit',e=>{e.preventDefault();if(busy)return;focus65(e.target.closest('.floating65').dataset.page);const f=new FormData(e.target),id=e.target.id,potion=e.target.dataset.buyPotion,merchantTrade=e.target.dataset.merchantTrade;run(async()=>{if(merchantTrade){
 data=await request('/action','POST',{action:merchantTrade,key:f.get('key'),count:Number(f.get('count'))});status(data.character.lastEvent);
 }else if(potion){
 data=await request('/action','POST',{action:'buyPotion',key:potion,count:Number(f.get('count'))});status(data.character.lastEvent);
 }else if(id==='listing'){await request('/market','POST',{action:'list',itemId:f.get('itemId'),price:Number(f.get('price'))});data=await request('/state');marketTab65='mine';status('Item reservado para venda.');}else if(id==='guildCreate93'){data=await request('/action','POST',{action:'guildCreate',name:f.get('name'),tag:f.get('tag')});guildTab94='manage';status(data.character.lastEvent);}else if(id==='guildJoin93'){data=await request('/action','POST',{action:'guildJoin',code:f.get('code')});guildTab94='hall';status(data.character.lastEvent);}else if(id==='guildMotd93'){data=await request('/action','POST',{action:'guildSetMotd',text:f.get('text')});status(data.character.lastEvent);}else if(id==='partyInvite93'){data=await request('/action','POST',{action:'partyInvite',name:f.get('name')});status(data.character.lastEvent);}else if(id==='brew59'){data=await request('/action','POST',{action:'brew',key:f.get('key'),count:Number(f.get('count'))});status(data.character.lastEvent);}else if(id==='loot58'){data=await request('/action','POST',{action:'lootRules',protect:Number(f.get('protect')),sell:Number(f.get('sell')),notify:Number(f.get('notify'))});status('Filtros salvos.');}else if(id==='rare58'||id==='forge'){enqueueCraftJobs(craftJobsFromForm(e.target));return;}else if(id==='expedition57'){dungeonDiff66=Number(f.get('difficulty'))||0;dungeonTower66=f.get('tower')==='true';data=await request('/action','POST',{action:'start',mode:'dungeon',zone:Number(f.get('zone')),difficulty:dungeonDiff66,tower:dungeonTower66});status(data.character.lastEvent||'Expedição iniciada.');}else if(id==='rotation56'){const ids=Array.from({length:6},(_,i)=>f.get('slot'+i)).filter(Boolean),conditions=Object.fromEntries(Array.from({length:6},(_,i)=>[f.get('slot'+i),f.get('cond'+i)]).filter(([k])=>k));data=await request('/action','POST',{action:'rotation',ids:f.get('mode')==='auto'?null:ids,conditions:f.get('mode')==='auto'?{}:conditions});status('Rotação atualizada.');}else if(id==='sellMaterial56'||id==='buyRune56'){data=await request('/action','POST',{action:id==='sellMaterial56'?'sellMaterial':'buyRune',key:f.get('key'),count:Number(f.get('count'))});status(data.character.lastEvent);}else if(id==='auto-hp'||id==='auto-mp'){data=await request('/action','POST',{action:'autoPotion',key:f.get('key'),threshold:f.has('enabled')?Number(f.get('threshold')):0,potion:f.get('potion'),fallback:f.has('fallback')});status('Automação atualizada.');}else if(id==='potions'||id==='auto52'){data=await request('/action','POST',id==='potions'?{action:'buyPotion',key:f.get('key'),count:Number(f.get('count'))}:{action:'autoPotion',key:f.get('key'),threshold:Number(f.get('threshold'))});status('Configuração atualizada.');}else{const p=Object.fromEntries(f);p.zone=Number(p.zone);if(id==='gatherTravel')p.mode='gather';data=await request('/action','POST',{...p,action:'start'});status(data.character.lastEvent);}display();await refresh65();});});
function showSalvageReceipt(win){
 const c=data.character,receipt=c.lastSalvage;
 if(!receipt||win.hidden)return;
 win.querySelector('.salvage-receipt')?.remove();
 const mats=Object.entries(receipt.materials).filter(([,count])=>count>0);
 const countLabel=receipt.name||(receipt.count===1?'1 equipamento':receipt.count+' equipamentos');
 const card=document.createElement('aside');
 card.className='salvage-receipt merchant88-receipt forge75-block';
 card.setAttribute('role','status');
 card.innerHTML=
  '<header class="forge75-block-head">'+
   '<span class="forge75-step" aria-hidden="true">⚒</span>'+
   '<div><b>Desmantelamento concluído</b><small>'+esc(countLabel)+' · +'+nf(receipt.xp)+' XP de Ferraria</small></div>'+
   '<button class="secondary merchant88-ghost" type="button" aria-label="Fechar resultado">×</button>'+
  '</header>'+
  '<div class="merchant88-summary merchant88-receipt-summary">'+
   '<div class="merchant88-stat"><b class="px-mono">'+nf(receipt.count||1)+'</b><small>Peças</small></div>'+
   '<div class="merchant88-stat tone-gold"><b class="px-mono">+'+nf(receipt.xp)+'</b><small>XP Ferraria</small></div>'+
   '<div class="merchant88-stat"><b class="px-mono">'+nf(mats.length)+'</b><small>Materiais</small></div>'+
  '</div>'+
  (mats.length
   ?'<div class="merchant88-receipt-grid">'+mats.map(([key,count])=>{
     const m=materialInfo(key,c);
     const tone=merchantRarTone[m.grade]||'#b9bec6';
     return '<article class="merchant88-receipt-mat rarity61-'+m.grade+'" style="--rar61:'+tone+'"'+materialTarget(key)+'>'+
      '<span class="merchant88-glyph">'+(m.src?'<img class="gear61-icon" src="'+esc(m.src)+'" alt="">':'◆')+'</span>'+
      '<span class="merchant88-copy"><span class="merchant88-rar-badge">'+esc(rar[m.grade]||'Troféu')+'</span>'+
      '<b>'+esc(m.name)+'</b></span>'+
      '<span class="merchant88-value px-mono">×'+nf(count)+'</span></article>';
    }).join('')+'</div>'
   :'<p class="merchant88-empty">Nenhum material recuperado.</p>');
 card.querySelector('button').onclick=()=>{hide64();card.remove();};
 const host=win.querySelector('.merchant88')||win.querySelector('.panel65');
 host?.prepend(card);
 card.scrollIntoView({block:'nearest',behavior:'smooth'});
}
function merchantSelection(win){
 const ids=new Set([...win.querySelectorAll('[data-batch-item]:checked')].map(input=>input.dataset.batchItem));
 return data.items.filter(i=>ids.has(i.id));
}
function syncMerchantBatch(win){
 const sell=win.querySelector('[data-merchant-batch=sell]');
 if(!sell)return;
 const selected=merchantSelection(win),boxes=[...win.querySelectorAll('[data-batch-item]')];
 const visible=boxes.filter(box=>!box.closest('.merchant-stock').hidden);
 for(const box of boxes){
  const card=box.closest('.merchant88-card,.merchant-stock');
  if(card)card.classList.toggle('is-selected',box.checked);
 }
 for(const group of win.querySelectorAll('[data-batch-rarity]')){
  const matches=visible.filter(box=>box.dataset.rarity===group.dataset.batchRarity);
  const checked=matches.filter(box=>box.checked).length;
  group.disabled=!matches.length;
  group.checked=matches.length>0&&checked===matches.length;
  group.indeterminate=checked>0&&!group.checked;
  const chip=group.closest('.merchant88-rar');
  if(chip){
   chip.classList.toggle('is-on',group.checked);
   chip.classList.toggle('is-partial',group.indeterminate);
   chip.classList.toggle('is-empty',!matches.length);
  }
 }
 const total=selected.reduce((sum,item)=>sum+item.npcValue,0);
 const salvageable=selected.filter(i=>!i.equipped&&!i.starter);
 const hidden=boxes.filter(box=>box.checked&&box.closest('.merchant-stock').hidden).length;
 const blocked=!!selected.length&&hidden>0;
 win.querySelector('[data-merchant-selection]').textContent=selected.length?
  selected.length+' selecionado(s) · '+nf(total)+' ◈ em venda'+(hidden?' · '+hidden+' fora da busca · limpe a busca para negociar':''):'Nenhuma peça selecionada';
 const selCount=win.querySelector('[data-merchant-sel-count]');
 if(selCount)selCount.textContent=nf(selected.length);
 const selStat=win.querySelector('[data-merchant-sel-stat]');
 if(selStat)selStat.classList.toggle('is-hot',selected.length>0);
 sell.disabled=!selected.length||blocked;
 const salvage=win.querySelector('[data-merchant-batch=salvage]');
 if(salvage)salvage.disabled=!salvageable.length||blocked||selected.some(i=>i.equipped||i.starter);
 const clear=win.querySelector('[data-merchant-clear]');
 if(clear)clear.disabled=!selected.length;
 const all=win.querySelector('[data-merchant-all]');
 if(all)all.disabled=!visible.length||visible.every(box=>box.checked);
 const sellLabel=win.querySelector('[data-merchant-sell-label]');
 if(sellLabel)sellLabel.textContent=selected.length?'Vender · '+nf(total)+' ◈':'Vender selecionados';
 const salvageLabel=win.querySelector('[data-merchant-salvage-label]');
 if(salvageLabel)salvageLabel.textContent=salvageable.length?'Desmantelar · '+nf(salvageable.length):'Desmantelar selecionados';
}
$('windowLayer65').addEventListener('change',e=>{
 if(!e.target.matches('[data-batch-item],[data-batch-rarity]'))return;
 const win=e.target.closest('#win-merchant');
 if(e.target.matches('[data-batch-rarity]')){
  for(const item of win.querySelectorAll('.merchant-stock:not([hidden]) [data-batch-item]')){
   if(item.dataset.rarity===e.target.dataset.batchRarity)item.checked=e.target.checked;
  }
 }
 syncMerchantBatch(win);
});
$('windowLayer65').addEventListener('input',e=>{
 if(e.target.matches('[data-merchant-search]')){
  hide64();
  merchantSearch=e.target.value;
  filterMerchant(e.target.closest('#win-merchant'));
  return;
 }
 if(e.target.matches('[data-vault-search]')){
  hide64();
  vaultSearch=e.target.value;
  filterVault(e.target.closest('#win-vault'));
 }
});
$('windowLayer65').addEventListener('click',e=>{
 const win=e.target.closest('#win-merchant');
 if(!win)return;
 if(e.target.closest('[data-merchant-clear]')){
  for(const box of win.querySelectorAll('[data-batch-item]:checked'))box.checked=false;
  syncMerchantBatch(win);
  return;
 }
 if(e.target.closest('[data-merchant-all]')){
  for(const box of win.querySelectorAll('.merchant-stock:not([hidden]) [data-batch-item]'))box.checked=true;
  syncMerchantBatch(win);
 }
});
const gameConfirmation=document.createElement('dialog');
gameConfirmation.id='game-confirmation';
gameConfirmation.setAttribute('aria-labelledby','game-confirmation-title');
gameConfirmation.setAttribute('aria-describedby','game-confirmation-message');
gameConfirmation.innerHTML='<form method="dialog"><h3 id="game-confirmation-title">Confirmar ação</h3><p id="game-confirmation-message"></p><div class="confirmation-actions"><button type="submit" value="cancel" class="secondary" autofocus>Cancelar</button><button type="submit" value="confirm">Confirmar</button></div></form>';
document.body.append(gameConfirmation);
function confirmGame(message,opts={}){
 hide64();
 $('game-confirmation-title').textContent=opts.title||'Confirmar ação';
 $('game-confirmation-message').textContent=message;
 const cancelBtn=gameConfirmation.querySelector('button[value=cancel]');
 const confirmBtn=gameConfirmation.querySelector('button[value=confirm]');
 if(cancelBtn)cancelBtn.textContent=opts.cancel||'Cancelar';
 if(confirmBtn)confirmBtn.textContent=opts.confirm||'Confirmar';
 gameConfirmation.returnValue='cancel';
 return new Promise(resolve=>{
  gameConfirmation.addEventListener('close',async()=>{
   const confirmed=gameConfirmation.returnValue==='confirm';
   if(confirmed&&polling)await polling;
   resolve(confirmed);
  },{once:true});
  gameConfirmation.showModal();
  (cancelBtn||confirmBtn)?.focus();
 });
}
$('windowLayer65').addEventListener('click',e=>{
 const copyBtn=e.target.closest('[data-copy65]');
 if(copyBtn){
  const text=copyBtn.dataset.copy65||'';
  if(text){
   const done=()=>status('Código copiado.');
   if(navigator.clipboard?.writeText)navigator.clipboard.writeText(text).then(done).catch(()=>status('Selecione e copie o código manualmente.'));
   else status('Selecione e copie o código manualmente.');
  }
  return;
 }
 const enqueueBtn=e.target.closest('[data-forge-enqueue]');
 if(enqueueBtn&&!enqueueBtn.disabled){
  const form=enqueueBtn.closest('form');
  if(form)enqueueCraftJobs(craftJobsFromForm(form),{start:true});
  return;
 }
 if(e.target.closest('[data-forge-queue-clear]')){
  craftQueueStop=true;
  craftQueue.length=0;
  paintCraftQueue();
  status('Fila de craft cancelada.');
  return;
 }
 if(busy)return;const win=e.target.closest('.floating65');if(!win)return;focus65(win.dataset.page);const pick=e.target.closest('[data-gearslot66],[data-geartab66],[data-bagtab66],[data-proftab72],[data-talenttab95],[data-dungeon-zone],[data-bestiary-zone],[data-analyzer66],[data-gearbag66]');if(pick){hide64();const d=pick.dataset;if(d.gearslot66)gearSlot66=d.gearslot66;if(d.geartab66)gearTab66=d.geartab66;if(d.bagtab66)bagTab66=d.bagtab66;if(d.proftab72)profTab72=d.proftab72;if(d.talenttab95)talentTab95=d.talenttab95;if(d.dungeonZone!==undefined){dungeonZone66=Number(d.dungeonZone);const maxDiff=Math.max(0,Math.min(4,Math.floor(Math.max(0,(data?.character?.level||1)-(5+10*dungeonZone66))/2)));if(dungeonDiff66>maxDiff)dungeonDiff66=maxDiff;}if(d.bestiaryZone!==undefined)bestiaryZone66=Number(d.bestiaryZone);if(d.analyzer66)analyzerTab66=d.analyzer66;if(d.gearbag66){bagTab66='equip';bagFilter61=d.gearbag66;selectedBag64=null;run(()=>renderPanel('bag'));return;}run(renderPanel);return;}const open=e.target.closest('[data-open65]');if(open){if(open.dataset.journeyMode)journeyMode61=open.dataset.journeyMode;if(open.dataset.journeyZone!==undefined)journeyZone61=Number(open.dataset.journeyZone);if(open.dataset.journeyProf)journeyProf61=open.dataset.journeyProf;if(open.dataset.metatab93)metaTab93=open.dataset.metatab93;run(()=>renderPanel(open.dataset.open65));return;}
 const petFocus=e.target.closest('[data-pet-focus]');if(petFocus){petFocus93=petFocus.dataset.petFocus;hide64();run(()=>renderPanel('pets',false));return;}const ui=e.target.closest('[data-ui65]');if(ui){const k=ui.dataset.ui65;if(k==='security')$('security54').click();else if(k==='logout'){run(logout71);return;}else{prefs65.clear();try{localStorage.removeItem('eldoria-online-layout-65');}catch{}for(const [id,w] of windows65)if(!w.hidden)fit65(id);}return;}const batchButton=e.target.closest('[data-merchant-batch]');if(batchButton&&!batchButton.disabled){
 const selected=merchantSelection(win),operation=batchButton.dataset.merchantBatch;
 const equipped=new Map(data.items.filter(i=>i.equipped).map(i=>[i.slot,i.power]));
 const valuable=selected.some(i=>i.rarity>=3||equipped.has(i.slot)&&i.power>equipped.get(i.slot));
 run(async()=>{
  if(valuable&&!await confirmGame((operation==='sell'?'Vender':'Desmantelar')+' '+selected.length+' itens? A seleção inclui equipamento épico, lendário ou superior ao equipado.'))return;
  data=await request('/action','POST',{action:'merchantBatch',operation,merchantId,itemIds:selected.map(i=>i.id),confirm:valuable});
  display();await refresh65();status(data.character.lastEvent);if(operation==='salvage')showSalvageReceipt(win);
 });return;
 }const merchantButton=e.target.closest('[data-merchant-tab]');if(merchantButton){merchantTab=merchantButton.dataset.merchantTab;merchantSearch='';hide64();run(()=>renderPanel('merchant'));return;}const marketPick=e.target.closest('[data-market-pick]');if(marketPick){
 const form=marketPick.closest('form'),select=form.elements.itemId;select.value=marketPick.dataset.marketPick;
 const item=market?.items?.find(x=>x.id===select.value);if(item&&form.elements.price&&!form.elements.price.value)form.elements.price.value=String(item.fairHint||Math.max(2,Math.round((item.npcValue||0)*2)));
 select.dispatchEvent(new Event('input',{bubbles:true}));return;
 }const m=e.target.closest('[data-market65]');if(m){marketTab65=m.dataset.market65;run(renderPanel);return;}const achievePick=e.target.closest('[data-achieve82]');if(achievePick){achieveTab82=achievePick.dataset.achieve82;hide64();run(()=>renderPanel('achieve'));return;}const metaPick=e.target.closest('[data-metatab93]');if(metaPick){metaTab93=metaPick.dataset.metatab93;hide64();run(()=>renderPanel('meta'));return;}const guildPick=e.target.closest('[data-guildtab94]');if(guildPick){guildTab94=guildPick.dataset.guildtab94;hide64();run(()=>renderPanel('guild'));return;}
 const deathAct=e.target.closest('[data-death-act]');if(deathAct){hide64();run(()=>runRecoveryAct(deathAct));return;}
 const tab=e.target.closest('[data-bag64],[data-character61],[data-filter61],[data-path61],[data-node62],[data-tfilter62],[data-jump62],[data-tal96-tab]');if(tab){hide64();if(tab.dataset.bag64){e.preventDefault();selectedBag64=selectedBag64===tab.dataset.bag64?null:tab.dataset.bag64;}if(tab.dataset.character61)characterTab61=tab.dataset.character61;if(tab.dataset.filter61){bagFilter61=tab.dataset.filter61;writeQolPrefs({bagFilter:bagFilter61});}if(tab.dataset.tal96Tab){talentTab95=tab.dataset.tal96Tab;if(talentTab95==='actives')talentFilter61='active';}if(tab.dataset.path61!==undefined){talentPath61=Number(tab.dataset.path61);talentSelected61=null;talentFilter61='all';talentTab95='tree';}if(tab.dataset.node62){talentSelected61=tab.dataset.node62;const pathIdx=data.character?.talentTree?.findIndex(p=>p.nodes.some(n=>n.id===tab.dataset.node62));if(pathIdx>=0)talentPath61=pathIdx;}if(tab.dataset.tfilter62)talentFilter61=tab.dataset.tfilter62;if(tab.dataset.jump62){const i=data.character.talentTree.findIndex(p=>p.nodes.some(n=>n.id===tab.dataset.jump62));if(i>=0){talentPath61=i;talentSelected61=tab.dataset.jump62;talentFilter61='all';talentTab95='tree';}}run(()=>renderPanel(page,false));return;}const b=e.target.closest('[data-act]');if(!b||b.disabled)return;run(async()=>{const a=b.dataset.act;if(a==='prev'||a==='next'){rankPage=Math.max(0,rankPage+(a==='next'?1:-1));await renderPanel();return;}
  if(a==='rank-jump'&&rankSelf?.rank){rankPage=Math.max(0,Math.floor((rankSelf.rank-1)/50));await renderPanel();return;}if(a==='buy'||a==='cancel'){if(a==='buy'&&!await confirmGame('Comprar por '+nf(+b.dataset.price)+' ouro?'))return;await request('/market','POST',{action:a,id:b.dataset.id,price:+b.dataset.price});data=await request('/state');}else {if(['presetSave','presetLoad','presetDelete'].includes(a)&&!await confirmGame(a==='presetLoad'?'Restaurar perfil? Mudanças de atributos ou talentos têm custo de reset.':a==='presetDelete'?'Excluir perfil salvo?':'Salvar ou substituir perfil?'))return;if(['sellItem','salvage','resetAttrs'].includes(a)&&!await confirmGame(a==='resetAttrs'?'Gastar ouro para redistribuir atributos?':a==='sellItem'?'Vender o equipamento? A recompra fica disponível até fechar a mercadora.':'Esta ação consome o equipamento permanentemente. Confirmar?'))return;if(a==='corrupt'&&!await confirmGame('Corrupção é irreversível e pode não conceder bônus. Continuar?'))return;if(a==='removeRune'&&!await confirmGame('Destruir esta runa permanentemente?'))return;
  if(a==='subclassRespec'&&!await confirmGame('Trocar de caminho? Juramentos serão reiniciados.'+(data.character.subclassRespecFree>0?' (troca gratuita)':' · custo '+nf(data.character.subclassRespecCost||0)+' ◈')))return;if(a==='resetAnalyzer'&&data.character.analyzer?.seconds&&!await confirmGame('Arquivar os resultados atuais e iniciar uma nova medição?'))return;if(a==='stop'&&!await confirmReturnToCity(data.character))return;if(a==='guildLeave'&&!await confirmGame(data.character.guild?.leader?'Sair e transferir a liderança ao membro mais antigo?':'Sair da guilda e remover a tag?'))return;if(a==='guildKick'&&!await confirmGame('Expulsar este membro da guilda?'))return;if(a==='guildRegenCode'&&!await confirmGame('Gerar novo código? O anterior deixa de funcionar.'))return;if(a==='partyKick'&&!await confirmGame('Remover este herói da party?'))return;if(a==='resetTalents'){const c=data.character,n=Object.values(c.talents).reduce((a,b)=>a+b,0),cost=100+50*c.level+25*n;if(!await confirmGame('Recuperar '+n+' pontos por '+nf(cost)+' ouro? Saldo após reset: '+nf(c.gold-cost)+' ouro.'))return;}data=await request('/action','POST',{action:a,itemId:b.dataset.id,merchantId,key:a==='trackCreature'&&data.character.trackCreature===b.dataset.id?null:b.dataset.id,points:b.dataset.points61?Number(b.dataset.points61):undefined,locked:b.dataset.locked==='true',enabled:b.dataset.enabled==='true',prof:b.dataset.prof,choice:Number(b.dataset.choice),index:Number(b.dataset.index??b.dataset.id),form:b.dataset.form,rune:b.dataset.rune,element:b.closest('article')?.querySelector('[data-element53]')?.value,confirm:['corrupt','sellItem','salvage'].includes(a)});}if(a==='equip'||a==='unequip'){selectedBag64=null;hide64();}if(['claimDaily','claimContracts','claimSeason','claimTowerWeek','title','equipPet','equipAura','guildRegenCode','guildCreate'].includes(a))pulseClaimFeel(b);display();await refresh65();if(a==='salvage')showSalvageReceipt(win);});});
$('windowLayer65').addEventListener('change',e=>{
 if(e.target.matches('[data-dungeon-diff],[data-dungeon-tower]')){
  if(e.target.matches('[data-dungeon-diff]'))dungeonDiff66=Number(e.target.value)||0;
  if(e.target.matches('[data-dungeon-tower]'))dungeonTower66=e.target.value==='true';
  hide64();run(()=>renderPanel('dungeon'));return;
 }
 if(e.target.id==='market-slot'){marketSlot=e.target.value;hide64();run(()=>renderPanel('market'));return;}if(e.target.id==='market-rarity'){marketRarity=e.target.value;hide64();run(()=>renderPanel('market'));return;}if(e.target.id==='market-sort'){marketSort=e.target.value;hide64();run(()=>renderPanel('market'));return;}
 if(e.target.id==='rankcat'){focus65('ranking');category=e.target.value;rankPage=0;if(category!=='tower'&&category!=='towerWeek')rankBracket='';run(renderPanel);}
 if(e.target.id==='rankcls'){focus65('ranking');rankCls=e.target.value||'';rankPage=0;run(renderPanel);}
 if(e.target.id==='rankbracket'){focus65('ranking');rankBracket=e.target.value||'';rankPage=0;run(renderPanel);}
});
$('windowLayer65').addEventListener('input',e=>{
 const form=e.target.closest('[data-merchant-trade]');
 if(!form)return;
 const count=form.elements.count,total=Number(count.value)*Number(form.dataset.unitPrice);
 form.querySelector('[data-merchant-total]').textContent=nf(total);
 form.querySelector('button').disabled=!count.validity.valid||!!data.character.activity||
  form.dataset.merchantTrade==='buyRune'&&data.character.gold<total;
});
$('windowLayer65').addEventListener('input',e=>{
 const brew=e.target.closest('#brew59');
 if(brew){updateBrewQuote(brew);return;}
 const form=e.target.closest('[data-buy-potion]');
 if(!form)return;
 const count=Number(form.elements.count.value),total=count*Number(form.dataset.unitPrice);
 form.querySelector('[data-potion-total]').textContent=nf(total);
 form.querySelector('button').disabled=!form.elements.count.validity.valid||!!data.character.activity||data.character.gold<total;
});
$('windowLayer65').addEventListener('input',e=>{const f=e.target.closest('#listing');if(!f||!market)return;const d=new FormData(f),i=market.items.find(i=>i.id===d.get('itemId')),p=Number(d.get('price'));for(const button of f.querySelectorAll('[data-market-pick]'))button.setAttribute('aria-pressed',String(button.dataset.marketPick===d.get('itemId')));
 if(!i||!Number.isSafeInteger(p)||p<2||p>1e9){$('quote').textContent='';return;}const bps=Math.min(1200,300+4*(i.level-1)+80*i.rarity+({hunt:0,craft:50,dungeon:100,boss:200}[i.source]||0)),burn=Math.ceil(p*bps/10000);const tag=marketFairTag(p,i.npcValue);$('quote').textContent='Taxa '+(bps/100).toFixed(2)+'% · Queima '+nf(burn)+' ◈ · Recebe '+nf(p-burn)+' ◈'+(tag?' · '+tag.label+' ('+tag.hint+')':'')+(i.npcValue!=null?' · NPC '+nf(i.npcValue)+' ◈':'');});
let lastStateRequest=0;
setInterval(()=>{syncCityPresence();},350);
setInterval(()=>{
 const character=data?.character;
 if(!token||!character||(busy&&!gameConfirmation.open)||polling||document.hidden)return;
 const activeCombat=character.activity?.enemy&&!character.activity.paused;
 const now=performance.now();
 if(now-lastStateRequest<(activeCombat?950:1450))return;
 lastStateRequest=now;
 polling=(async()=>{const old=data.character,snap=await request('/state?compact=1');if(!snap.character){data=snap;}else if(old.level!==snap.character.level||old.subclass!==snap.character.subclass||!!old.activity!==!!snap.character.activity){data=await request('/state');}else data={...data,character:{...old,...snap.character}};clearPollingNotice();display();const c=data?.character;if(c){updatePotionRecharge(c);for(const kind of['hp','mp']){if((c.potionCD?.[kind]||0)>(old.potionCD?.[kind]||0))signalPotion(kind);}}const gather=$('gatheringStatus');if(c&&gather&&!windows65.get('prof')?.hidden){
 const progress=gather.querySelector('progress');
 const kind=c.activity?.prof;
 if(kind&&c.prof[kind].total!==old.prof[kind].total)$('professionMastery').innerHTML=professionMastery(c);
 const a=c.activity,key=a?.mode==='gather'?[a.prof,a.z,!!a.paused].join(':'):null;
 const statusEl=gather.querySelector('[data-gather-key]');
 if(progress&&c.gatherCycle&&statusEl?.dataset.gatherKey===key){progress.value=c.gatherCycle.interval-c.gatherCycle.remaining;
 const msg=gather.querySelector('.prof72-status-msg');
 if(msg)msg.textContent=c.activity.paused?'Coleta pausada':c.catchupSeconds?'Sincronizando progresso offline':'Próxima coleta em '+Math.ceil(c.gatherCycle.remaining)+' s';
 for(const button of gather.querySelectorAll('button'))button.disabled=!!c.catchupSeconds;
 }else if(progress||c.gatherCycle)gather.innerHTML=gatheringStatus(c);
}if(c)paintAnalyzer66();if(c&&windows65.has('play')&&!windows65.get('play').hidden){if($('live-event'))$('live-event').textContent=c.lastEvent;if($('live-activity'))$('live-activity').textContent=activityText(c);if($('live-enemy'))$('live-enemy').innerHTML=enemyHTML(c);if($('live-cast'))$('live-cast').textContent=c.lastCast?'Última habilidade: '+c.lastCast:'';}})().catch(e=>{if(pollingNotice!==e.message)clearPollingNotice();pollingNotice=e.message;status(pollingNotice);}).finally(()=>{polling=null;});},500);
$('windowLayer65').addEventListener('change',e=>{
 const field=e.target,form=field.form;
 if(field.matches('[data-scene-motion]')){window.eldoria52Scene?.setMotionMode(field.value);return;}
 if(form?.id==='gatherTravel'){
  const {prof:kind,zone}=form.elements;
  if(field===kind)zone.innerHTML=gatherRegions(data.character,kind.value,Number(zone.value));
  gatherChoice={prof:kind.value,zone:Number(zone.value)};
  form.querySelector('[data-gather-resources]').innerHTML=gatherResourcePreview(data.character,gatherChoice.prof,gatherChoice.zone);
  return;
 }
 if(!['forge','rare58'].includes(form?.id))return;
 if(field.name?.startsWith('grade_'))paintForgeGrade(field);
 if(!['zone','slot'].includes(field.name)){
  if(field.name==='baseId'||field.name?.startsWith('grade_'))refreshCraftQuote(form);
  return;
 }
 const {zone,slot,baseId}=form.elements,z=Number(zone.value);
 baseId.innerHTML=craftBaseOptions(z,slot?.value??'accessory');
 baseId.required=z>0;
 refreshCraftQuote(form);
});
const hudParts=document.querySelectorAll('#tabs,.world52-top,#resource63,#target60,#combatHUD22,.maptools61,#buffbar11');
const hudStorage='eldoria-online-hud';
const hudLabels={'world52-top':'Região',resource63:'Ouro',target60:'Alvo',combatHUD22:'Barra de combate',buffbar11:'Efeitos ativos'};
const hudKey=part=>part.id||part.classList[0];
let hiddenHud={};
let hudPositions={};
try{hudPositions=JSON.parse(localStorage.getItem(hudStorage))||{};hiddenHud=JSON.parse(localStorage.getItem(hudStorage+'-hidden'))||{};}catch{}
const hudEdit=document.createElement('button');
hudEdit.type='button';
hudEdit.id='editHud';
hudEdit.textContent='✥';
hudEdit.title='Mover elementos da HUD';
hudEdit.setAttribute('aria-label',hudEdit.title);
document.querySelector('.maptools61').append(hudEdit);
const hudBar=document.createElement('div');
hudBar.id='hudEditBar';
hudBar.hidden=true;
hudBar.innerHTML='<button type="button" id="resetHud">Restaurar HUD</button><button type="button" id="finishHud">Concluir edição</button>';
$('game').append(hudBar);
function editHud(enabled){
 $('game').classList.toggle('editing-hud',enabled);
 hudBar.hidden=!enabled;
 hudEdit.setAttribute('aria-pressed',String(enabled));
}
function placeHud(part,x,y){
 const {width,height}=part.getBoundingClientRect();
 part.style.setProperty('--hud-x',Math.max(0,Math.min(x,innerWidth-width))+'px');
 part.style.setProperty('--hud-y',Math.max(0,Math.min(y,innerHeight-height))+'px');
 part.classList.add('placed-hud');
}
function applyHud(){
 for(const part of hudParts){
  const key=hudKey(part),pos=hudPositions[key];
  part.classList.toggle('hidden-hud',!!hiddenHud[key]);
  if(Number.isFinite(pos?.x)&&Number.isFinite(pos?.y))placeHud(part,pos.x,pos.y);
  else part.classList.remove('placed-hud');
 }
 placeSessionGoals();
}
function saveHud(){
 try{localStorage.setItem(hudStorage,JSON.stringify(hudPositions));localStorage.setItem(hudStorage+'-hidden',JSON.stringify(hiddenHud));}catch{}
}
for(const part of hudParts){
 const key=hudKey(part);
 part.classList.add('movable-hud');
 part.addEventListener('pointerdown',ev=>{
  if(hudBar.hidden||ev.button!==0||ev.target.closest('#editHud'))return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  const {left,top}=part.getBoundingClientRect(),dx=ev.clientX-left,dy=ev.clientY-top;
  placeHud(part,left,top);
  part.setPointerCapture(ev.pointerId);
  const move=e=>{if(e.pointerId===ev.pointerId)placeHud(part,e.clientX-dx,e.clientY-dy);};
  const finish=e=>{
   if(e.pointerId!==ev.pointerId)return;
   part.removeEventListener('pointermove',move);
   part.removeEventListener('lostpointercapture',finish);
   const {left:x,top:y}=part.getBoundingClientRect();
   hudPositions[key]={x,y};
   saveHud();
  };
  part.addEventListener('pointermove',move);
  part.addEventListener('lostpointercapture',finish);
 },true);
 part.addEventListener('click',ev=>{
  if(hudBar.hidden||ev.target.closest('#editHud'))return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
 },true);
}
hudEdit.onclick=()=>editHud(hudBar.hidden);
$('finishHud').onclick=()=>editHud(false);
$('resetHud').onclick=()=>{
 hudPositions={};hiddenHud={};saveHud();applyHud();
 for(const checkbox of document.querySelectorAll('[data-hud-visible]'))checkbox.checked=true;
};
$('windowLayer65').addEventListener('change',e=>{
 const key=e.target.dataset.hudVisible;
 if(!Object.hasOwn(hudLabels,key))return;
 hiddenHud[key]=!e.target.checked;
 saveHud();
 applyHud();
});
$('windowLayer65').addEventListener('input',e=>{
 const control=e.target.closest('[data-audio-volume]');
 if(!control)return;
 window.eldoria52Scene.setVolume(control.dataset.audioVolume,control.valueAsNumber);
 control.parentElement.querySelector('output').textContent=control.value+'%';
});
window.addEventListener('resize',applyHud);
editHud(false);
applyRememberedLogin();
if(!configured()){status('Servidor ainda não publicado/configurado. O jogo online permanece bloqueado.');for(const b of $('auth').querySelectorAll('button'))b.disabled=true;display();}
else if(token){display();run(async()=>{try{data=await request('/state');display();status('Sessão restaurada.');}catch{applyRememberedLogin();}});}
else display();
function chatWhoTip71(who){
 if(!who)return '';
 const accent=themes64[who.cls]?.accent||'#d7b775';
 const crest=vocationCrests[who.cls]?vocationCrest(who.cls,accent):'<span class="chat71-who-mark" style="color:'+accent+'">◆</span>';
 const vocation=voc[who.cls]||'Aventureiro';
 const level=who.level?nf(who.level):'—';
 const power=Number.isFinite(+who.power)?nf(+who.power):'—';
 return '<article class="chat71-who">'+
  '<header class="chat71-who-head">'+crest+
   '<div><b class="chat71-who-name">'+esc(who.name||'Desconhecido')+'</b>'+
   '<small class="chat71-who-voc">'+esc(vocation)+'</small></div></header>'+
  '<dl class="chat71-who-stats">'+
   '<div><dt>Nível</dt><dd>'+level+'</dd></div>'+
   '<div><dt>Poder</dt><dd>'+power+'</dd></div>'+
  '</dl></article>';
}
function chatPreviewTip71(p,c){
 if(!p)return '';
 const color=tooltipRarity[p.rarity]||'#efc36e';
 const corruption={ward:'Concede +2,5 pontos percentuais de resistência.',power:'Aumenta o dano em 3,5%.',scar:'Cicatriz sem bônus de combate.'};
 const attributes=Object.entries(p.mods||{}).filter(([,v])=>Number.isFinite(v)&&v!==0).map(([k,v])=>[itemStatName(k),itemStatValue(k,v)]);
 const runes=Array.isArray(p.runes)?p.runes.filter(Boolean):[];
 const sockets=Math.max(p.sockets||0,runes.length);
 const previewData={power:p.itemPower||p.condPower||null,perk:p.perk||null,unique:!!p.unique,relic:p.relic};
 const effects=[
  [p.relic!=null?(c?.relicCatalog?.[p.relic]?.name||'Relíquia'):null,p.relic!=null?(c?.relicCatalog?.[p.relic]?.effect||'Relíquia especial.'):null],
  ['Encantamento',p.enchant?'Concede resistência a '+(elementNames[p.enchant]||p.enchant)+'.':null],
  ['Despertar',p.awake?'Aumenta a potência em 4%.':null],
  ['Corrupção',corruption[p.corrupt]]
 ].filter(([,description])=>description);
 const socketBlock=sockets?'<h4>Encaixes <span>'+runes.length+' / '+sockets+'</span></h4><ol class="item-tooltip-sockets">'+
  Array.from({length:sockets},(_,i)=>{
   const id=runes[i],rune=c?.runeCatalog?.[id];
   return '<li aria-label="Encaixe '+(i+1)+': '+(id?esc(rune?.name||'Runa'):'vazio')+'"><span aria-hidden="true" class="item-tooltip-socket'+(id?' filled rarity61-'+(rune?.rarity??0):'')+'"></span></li>';
  }).join('')+'</ol>':'';
 return tooltipHeader('<span class="tal47-symbol" style="color:'+color+'">◆</span>',rar[p.rarity]||'Item',(p.name||'Item')+(p.upgrade?' +'+p.upgrade:''))+
  (c?itemPerkBlock(previewData,c):'')+
  tooltipRows([
   ['Tipo',slots[p.slot]||p.slot||null],
   ['Nível necessário',p.level||null],
   ['Nível do item',p.power||null],
   ['Vocação',voc[p.vocation]||(p.vocation?null:'Todas')],
   ['Refino',p.refine?['','I','II','III'][p.refine]:null],
   ['Qualidade dos materiais',Number.isFinite(p.materialQuality)?nf(p.materialQuality)+' / 4':null],
   ['Preço',Number.isFinite(p.price)?nf(p.price)+' ◈':null],
   ['Origem',p.source||null]
  ])+
  (attributes.length?'<h4>Atributos</h4>'+tooltipRows(attributes):'')+
  tooltipEffects('Efeitos especiais',effects)+
  socketBlock;
}
window.eldoriaOnline={get token(){return token;},status,showItemTip(el,preview){if(!el||!preview)return;el.title=[preview.name,rar[preview.rarity]||'',preview.slot?slots[preview.slot]:'',preview.level?('Nv. '+preview.level):'',Number.isFinite(preview.price)?(preview.price.toLocaleString('pt-BR')+' ◈'):''].filter(Boolean).join(' · ');}};
})();
