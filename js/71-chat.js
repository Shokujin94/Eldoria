(()=>{'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rar=['Comum','Incomum','Raro','Épico','Lendário'];
let since=0,channel='world',timer=null,seen=new Set(),collapsed=false;

function api(){return String(window.ELDORIA_CONFIG?.onlineApi||'').replace(/\/$/,'');}
function token(){return window.eldoriaOnline?.token||'';}
function authHeaders(){const t=token();return t?{Authorization:'Bearer '+t}:{};}

function ensureDom(){
 if($('chat71'))return;
 const el=document.createElement('aside');
 el.id='chat71';
 el.hidden=true;
 el.innerHTML=
  '<div class="chat71-head" role="tablist">'+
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
  if(e.target.closest('[data-chat-toggle]')){collapsed=!collapsed;el.classList.toggle('collapsed',collapsed);e.target.textContent=collapsed?'▴':'▾';}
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
   await poll();
  }catch(err){window.eldoriaOnline?.status?.(err.message||'Chat indisponível');}
 };
}

function itemLabel(p){
 if(!p)return '';
 const price=Number.isFinite(p.price)?' · '+Number(p.price).toLocaleString('pt-BR')+' ◈':'';
 return '<span class="chat71-item" tabindex="0" data-chat-item="'+esc(JSON.stringify(p))+'" style="--rar61:var(--rar'+(p.rarity||0)+',#efc36e)">'+(esc(p.name)||'Item')+price+'</span>';
}

function line(m){
 if(m.channel==='market'||m.channel==='loot'){
  return '<div class="chat71-msg"><b>'+esc(m.name)+'</b>'+(m.channel==='market'?'anunciou ':'dropou ')+itemLabel(m.itemPreview)+'</div>';
 }
 return '<div class="chat71-msg"><b>'+esc(m.name)+'</b>'+esc(m.text||'')+'</div>';
}

function paint(){
 const body=$('chat71-body');if(!body)return;
 const msgs=[...seen].map(id=>window.__chat71Bag?.get(id)).filter(m=>m&&m.channel===channel);
 body.innerHTML=msgs.map(line).join('')||'<div class="chat71-msg muted">Sem mensagens neste canal.</div>';
 body.scrollTop=body.scrollHeight;
}

async function poll(){
 if(!token()||!document.body.classList.contains('playing61'))return;
 try{
  const r=await fetch(api()+'/chat?since='+since,{headers:authHeaders(),cache:'no-store'});
  if(!r.ok)return;
  const j=await r.json();
  if(!window.__chat71Bag)window.__chat71Bag=new Map();
  if(j.last<since){seen.clear();window.__chat71Bag.clear();since=0;}
  for(const m of j.messages||[]){window.__chat71Bag.set(m.id,m);seen.add(m.id);}
  since=Math.max(since,j.last||0);
  paint();
 }catch{}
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
 if(show&&!timer){timer=setInterval(poll,2500);poll();}
 if(!show&&timer){clearInterval(timer);timer=null;}
}

const obs=new MutationObserver(syncVisibility);
obs.observe(document.body,{attributes:true,attributeFilter:['class']});
document.addEventListener('DOMContentLoaded',()=>{ensureDom();tipBind();syncVisibility();});
ensureDom();tipBind();syncVisibility();

window.eldoriaChat71={poll,syncVisibility};
})();
