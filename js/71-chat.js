(()=>{'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const vocAccent={war:'#dc9b82',ranger:'#a4cf91',mage:'#b9a9ef',cleric:'#efd296',necro:'#a3d5bc'};
const POS_KEY='eldoria-chat71-pos';
let since=0,channel='world',timer=null,seen=new Set(),collapsed=false,sessionLive=false,bootstrapping=false,drag=null,keysBound=false;
const CHAT_POLL_CITY_MS=400,CHAT_POLL_IDLE_MS=2500;

function api(){return String(window.ELDORIA_CONFIG?.onlineApi||'').replace(/\/$/,'');}
function token(){return window.eldoriaOnline?.token||'';}
function authHeaders(){const t=token();return t?{Authorization:'Bearer '+t}:{};}

function loadPos(){
 try{const raw=sessionStorage.getItem(POS_KEY);if(!raw)return null;const p=JSON.parse(raw);return Number.isFinite(p?.x)&&Number.isFinite(p?.y)?p:null;}catch{return null;}
}
function savePos(x,y){
 try{sessionStorage.setItem(POS_KEY,JSON.stringify({x,y}));}catch{}
}
function clampPos(el,x,y){
 const w=el.offsetWidth||360,h=el.offsetHeight||40;
 const maxX=Math.max(4,innerWidth-w-4),maxY=Math.max(4,innerHeight-h-4);
 return {x:Math.max(4,Math.min(maxX,x)),y:Math.max(4,Math.min(maxY,y))};
}
function applyPos(el,x,y){
 const p=clampPos(el,x,y);
 el.style.left=p.x+'px';
 el.style.top=p.y+'px';
 el.style.right='auto';
 el.style.bottom='auto';
 el.classList.add('chat71-moved');
 savePos(p.x,p.y);
}
function restorePos(el){
 const p=loadPos();
 if(!p)return;
 requestAnimationFrame(()=>applyPos(el,p.x,p.y));
}

function setCollapsed(next){
 const el=$('chat71');if(!el)return;
 collapsed=!!next;
 el.classList.toggle('collapsed',collapsed);
 const btn=el.querySelector('[data-chat-toggle]');
 if(btn){btn.textContent=collapsed?'▴':'▾';btn.title=collapsed?'Expandir chat':'Recolher chat';}
 if(el.classList.contains('chat71-moved')){
  const rect=el.getBoundingClientRect();
  applyPos(el,rect.left,rect.top);
 }
}
function toggleCollapsed(){setCollapsed(!collapsed);}

function editableTarget(t){
 if(!(t instanceof Element))return false;
 if(t.closest('input,textarea,select,[contenteditable="true"],[contenteditable=""]'))return true;
 return false;
}

function bindKeys(){
 if(keysBound)return;
 keysBound=true;
 document.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
  if(!document.body.classList.contains('playing61')||!token())return;
  const el=$('chat71');if(!el||el.hidden)return;
  const t=e.target;
  // No campo de mensagem: Enter envia (submit nativo do form). Fora dele: min/max.
  if(t instanceof HTMLInputElement&&el.contains(t)&&t.name==='text')return;
  if(editableTarget(t))return;
  e.preventDefault();
  toggleCollapsed();
 });
}

function bindDrag(el){
 const head=el.querySelector('.chat71-head');
 if(!head||head.dataset.dragBound)return;
 head.dataset.dragBound='1';
 head.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  if(e.target.closest('button'))return;
  const rect=el.getBoundingClientRect();
  drag={el,ox:e.clientX-rect.left,oy:e.clientY-rect.top,pid:e.pointerId};
  head.setPointerCapture(e.pointerId);
  el.classList.add('chat71-dragging');
  e.preventDefault();
 });
 head.addEventListener('pointermove',e=>{
  if(!drag||drag.el!==el||drag.pid!==e.pointerId)return;
  applyPos(el,e.clientX-drag.ox,e.clientY-drag.oy);
 });
 const end=e=>{
  if(!drag||drag.el!==el)return;
  if(e.pointerId!=null&&drag.pid!==e.pointerId)return;
  el.classList.remove('chat71-dragging');
  drag=null;
 };
 head.addEventListener('pointerup',end);
 head.addEventListener('pointercancel',end);
 window.addEventListener('resize',()=>{
  if(!el.classList.contains('chat71-moved'))return;
  const rect=el.getBoundingClientRect();
  applyPos(el,rect.left,rect.top);
 });
}

function ensureDom(){
 if($('chat71'))return;
 const el=document.createElement('aside');
 el.id='chat71';
 el.hidden=true;
 el.innerHTML=
  '<div class="chat71-head" role="tablist" title="Arraste para reposicionar · Enter minimiza/maximiza">'+
   '<button type="button" data-chat-tab="world" aria-pressed="true">World</button>'+
   '<button type="button" data-chat-tab="market" aria-pressed="false">Market</button>'+
   '<button type="button" data-chat-tab="loot" aria-pressed="false">Loot</button>'+
   '<button type="button" class="chat71-toggle" data-chat-toggle title="Recolher chat">▾</button>'+
  '</div>'+
  '<div class="chat71-body" id="chat71-body" aria-live="polite"></div>'+
  '<form class="chat71-compose" id="chat71-form">'+
   '<input name="text" maxlength="160" placeholder="Mensagem no World Chat…" autocomplete="off">'+
   '<button type="submit">Enviar</button>'+
  '</form>';
 document.body.append(el);
 el.addEventListener('click',e=>{
  const tab=e.target.closest('[data-chat-tab]');
  if(tab){channel=tab.dataset.chatTab;for(const b of el.querySelectorAll('[data-chat-tab]'))b.setAttribute('aria-pressed',String(b===tab));paint();return;}
  if(e.target.closest('[data-chat-toggle]')){toggleCollapsed();return;}
 });
 $('chat71-form').onsubmit=async e=>{
  e.preventDefault();
  const input=e.target.text;
  const text=String(input.value||'').trim();
  if(!text||channel!=='world')return;
  try{
   const r=await fetch(api()+'/chat',{method:'POST',headers:{...authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({text})});
   const j=await r.json().catch(()=>({}));
   if(!r.ok)throw Error(j.error||'Falha ao enviar');
   input.value='';
   if(j.message){
    if(!window.__chat71Bag)window.__chat71Bag=new Map();
    window.__chat71Bag.set(j.message.id,j.message);
    seen.add(j.message.id);
    since=Math.max(since,j.message.id||0);
    emitCitySpeech(j.message);
    paint();
   }
   await poll();
  }catch(err){window.eldoriaOnline?.status?.(err.message||'Chat indisponível');}
 };
 bindDrag(el);
 bindKeys();
 restorePos(el);
}

function clearLocal(){
 since=0;seen.clear();
 if(window.__chat71Bag)window.__chat71Bag.clear();
 else window.__chat71Bag=new Map();
}

function fmtTime(at){
 const d=new Date(Number(at)||Date.now());
 if(Number.isNaN(d.getTime()))return '--:--';
 return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
}

function whoPayload(m){
 return esc(JSON.stringify({name:m.name,cls:m.cls||'',level:m.level||0,power:m.power||0}));
}

function nameLabel(m){
 const color=vocAccent[m.cls]||'var(--px-brass)';
 const tag=m.guildTag?'<span class="chat71-tag">['+esc(m.guildTag)+']</span> ':'';
 return '<time class="chat71-time" datetime="'+esc(new Date(m.at||Date.now()).toISOString())+'">'+fmtTime(m.at)+'</time>'+
  tag+'<b class="chat71-name" style="color:'+color+'" tabindex="0" data-chat-who="'+whoPayload(m)+'">'+esc(m.name)+'</b>';
}

function itemLabel(p){
 if(!p)return '';
 const price=Number.isFinite(p.price)?' · '+Number(p.price).toLocaleString('pt-BR')+' ◈':'';
 return '<span class="chat71-item" tabindex="0" data-chat-item="'+esc(JSON.stringify(p))+'" style="--rar61:var(--rar'+(p.rarity||0)+',#efc36e)">'+(esc(p.name)||'Item')+price+'</span>';
}

function line(m){
 if(m.channel==='market'||m.channel==='loot'){
  return '<div class="chat71-msg">'+nameLabel(m)+(m.channel==='market'?'anunciou ':'dropou ')+itemLabel(m.itemPreview)+'</div>';
 }
 return '<div class="chat71-msg">'+nameLabel(m)+esc(m.text||'')+'</div>';
}

function paint(){
 const body=$('chat71-body');if(!body)return;
 const msgs=[...seen].map(id=>window.__chat71Bag?.get(id)).filter(m=>m&&m.channel===channel);
 body.innerHTML=msgs.map(line).join('')||'<div class="chat71-msg muted">Sem mensagens neste canal.</div>';
 body.scrollTop=body.scrollHeight;
}

function emitCitySpeech(m){
 if(!m||m.channel!=='world'||!m.text)return;
 if(!window.eldoria52Scene?.citySnapshot?.())return;
 window.eldoria52Scene.showCitySpeech?.(m.name,m.text,m.id);
}

function chatPollMs(){
 return window.eldoria52Scene?.citySnapshot?.()?CHAT_POLL_CITY_MS:CHAT_POLL_IDLE_MS;
}

function schedulePoll(){
 if(timer){clearTimeout(timer);timer=null;}
 if(!sessionLive)return;
 timer=setTimeout(async()=>{
  timer=null;
  await poll();
  if(sessionLive)schedulePoll();
 },chatPollMs());
}

async function poll(){
 if(!token()||!document.body.classList.contains('playing61')||bootstrapping)return;
 try{
  const r=await fetch(api()+'/chat?since='+since,{headers:authHeaders(),cache:'no-store'});
  if(!r.ok)return;
  const j=await r.json();
  if(!window.__chat71Bag)window.__chat71Bag=new Map();
  if(j.last<since){clearLocal();}
  for(const m of j.messages||[]){
   const fresh=!seen.has(m.id);
   window.__chat71Bag.set(m.id,m);
   seen.add(m.id);
   if(fresh)emitCitySpeech(m);
  }
  since=Math.max(since,j.last||0);
  paint();
 }catch{}
}

async function beginSession(){
 if(bootstrapping)return;
 bootstrapping=true;
 clearLocal();
 paint();
 try{
  const r=await fetch(api()+'/chat?since=0',{headers:authHeaders(),cache:'no-store'});
  if(r.ok){
   const j=await r.json();
   // Nova sessão: descarta histórico anterior e só acompanha mensagens a partir de agora.
   since=Math.max(0,j.last||0);
  }
 }catch{}
 finally{bootstrapping=false;}
 paint();
}

function endSession(){
 if(timer){clearTimeout(timer);timer=null;}
 clearLocal();
 sessionLive=false;
 paint();
}

function tipBind(){
 document.addEventListener('pointerover',e=>{
  const tip=e.target.closest?.('[data-chat-item]');
  if(!tip||!window.eldoriaOnline?.showItemTip)return;
  try{window.eldoriaOnline.showItemTip(tip,JSON.parse(tip.dataset.chatItem));}catch{}
 });
}

function syncVisibility(){
 ensureDom();
 const el=$('chat71');
 const show=document.body.classList.contains('playing61')&&!!token();
 el.hidden=!show;
 if(show)restorePos(el);
 if(show&&!sessionLive){
  sessionLive=true;
  beginSession().then(()=>{if(sessionLive){poll().finally(()=>{if(sessionLive)schedulePoll();});}});
 }
 if(!show&&sessionLive)endSession();
}

const obs=new MutationObserver(syncVisibility);
obs.observe(document.body,{attributes:true,attributeFilter:['class']});
document.addEventListener('DOMContentLoaded',()=>{ensureDom();tipBind();syncVisibility();});
ensureDom();tipBind();syncVisibility();

window.eldoriaChat71={poll,syncVisibility,resetSession:()=>{endSession();if(document.body.classList.contains('playing61')&&token()){sessionLive=false;syncVisibility();}}};
})();
