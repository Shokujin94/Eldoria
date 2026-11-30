/* Presentation only. Server snapshots are the only source of progress. */
(()=>{'use strict';
const art=window.eldoria52Art,canvas=()=>document.getElementById('scene52'),systemMotion=matchMedia('(prefers-reduced-motion: reduce)'),cache=new Map();
const heroFrames=(cls,gender)=>art.heroFrames?.(cls,gender)||art.hero[cls]||[];
let motionMode='system';
try{const saved=localStorage.getItem('eldoria-scene-motion');if(saved==='full'||saved==='reduced')motionMode=saved;}catch{}
const motion={get matches(){return motionMode==='reduced'||motionMode==='system'&&systemMotion.matches;}};
function setMotionMode(mode){
 if(!['system','full','reduced'].includes(mode))return;
 motionMode=mode;
 try{localStorage.setItem('eldoria-scene-motion',mode);}catch{}
}
const CITY_W=1100,CITY_H=600;
const citySpawn={x:550/CITY_W,y:320/CITY_H};
let cityPos={...citySpawn},cityFacingLeft=false,cityDest=null,cityNear=null,cityClickNPC=null,cityRoute=[],cityKeys=new Set(),lastCityFrame=0,projection=null,huntCamera=null;
let cityPeers=[],cityPeerVisual=new Map(),citySpeech=new Map(),cityEmote=new Map();
const SPEECH_LIFE_MS=4800,SPEECH_MAX_LINES=3,SPEECH_MAX_CHARS=120;
const CITY_EMOTE_LIFE_MS=2600;
const CITY_EMOTE_CATALOG={wave:{glyph:'◎',text:'Acena'},bow:{glyph:'⤵',text:'Reverência'},cheer:{glyph:'✦',text:'Brado!'},think:{glyph:'…',text:'Hmm'}};
const cityNPC=[
 {x:120,y:205,name:'Bram',role:'Ferreiro',mode:'forge'},
 {x:290,y:200,name:'Mira',role:'Mercadora',mode:'merchant'},
 {x:480,y:172,name:'Cartógrafo',role:'Viagens e regiões',mode:'zones'},
 {x:700,y:198,name:'Mestre de Provas',role:'Ascensão',mode:'sub'},
 {x:920,y:205,name:'Mestre de Ofícios',role:'Profissões',mode:'prof'},
 {x:560,y:445,name:'Orven',role:'Depósito',mode:'vault'}
].map(n=>({...n,x:n.x/CITY_W,y:n.y/CITY_H}));
const baseZoom=.55;
const cityZoom=.46;
let zoom61=baseZoom,state=null,previous=null,minionVisual=[],visual={hero:.32,enemy:.68,servant:.46},fx=[],combatQueue=[],heroAction=null,enemyAction=null,bossAction=null,heroStride=0,enemyStride=0,heroHitAt=-Infinity,flash=0,defeated=null,levelEffect=null,seen='',audio=null,sound=false,soundWanted=true,lastFrame=0,raf=0,trauma=0,shakeClock=0,hitStopUntil=0,hitStopToken=0,enemyPop=null,knockNudge=0;
try{const savedSound=localStorage.getItem('nethar-audio-enabled');if(savedSound==='0')soundWanted=false;else if(savedSound==='1')soundWanted=true;}catch{}
const statusLabels={bleed:'Sangramento',stun:'Atordoamento',slow:'Lentidão',expose:'Exposição',poison:'Veneno',burn:'Queimadura',freeze:'Congelamento',shock:'Choque'};
const easeOutBack=k=>{const c1=1.70158,c3=c1+1,m=k-1;return 1+c3*m*m*m+c1*m*m;};
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
// The 0.45.0 gather points use the legacy 800 × 600 stage and its walkable floor.
const gatherBounds=[[.09,.91],[.06,.94],[.11,.89],[.10,.90],[.11,.89],[.075,.925],[.07,.93],[.12,.88],[.075,.925],[.10,.90]];
const gatherFloors=[.59,.59,.59,.59,.59,.58,.59,.62,.58,.60];
const gatherHash=(x,y)=>((Math.imul(x+21,374761393)^Math.imul(y+19,668265263))>>>0)%997;
const gatherFields=gatherBounds.map(([left,right],zone)=>{
 const top=Math.round((gatherFloors[zone]-.33)*600/.62-11);
 return Array.from({length:18},(_,index)=>{
  let x=50+gatherHash(index,31)%700,y=70+gatherHash(index,57)%460;
  if(x<left*800||x>=right*800||y<top||y>=512){
   x=clamp(6+12*Math.round((x-6)/12),6+12*Math.ceil((left*800-6)/12),6+12*(Math.ceil((right*800-6)/12)-1));
   y=clamp(6+12*Math.round((y-6)/12),6+12*Math.ceil((top-6)/12),510);
  }
  return {x:x/800,y:y/600,index};
 }).sort((a,b)=>a.y-b.y);
});
let gatherHero=null,lastGatherFrame=0,gatherCycleSync=null,gatherStandSide=null,gatherStandNode=-1;
// Stand beside the material (not on top): ~half sprite + gap in legacy 800px stage space.
const gatherStandGap=54/800;
function gatherStandPoint(node,from,zone){
 if(!node)return{x:from?.x??.5,y:from?.y??.7};
 const [left,right]=gatherBounds[zone]||[.08,.92];
 if(gatherStandNode!==node.index){gatherStandNode=node.index;gatherStandSide=null;}
 let side=gatherStandSide;
 if(side==null){
  const fx=from?.x??node.x;
  side=fx<=node.x?-1:1;
  const trial=node.x+side*gatherStandGap;
  if(trial<left+.03||trial>right-.03)side=-side;
  gatherStandSide=side;
 }
 return{x:clamp(node.x+side*gatherStandGap,left+.02,right-.02),y:node.y};
}
// Vespera walkable plaza on a wider logical stage (CITY_W × CITY_H), mapped onto city.webp.
const cityFloor=[[48,188],[150,184],[260,176],[390,168],[470,138],[560,118],[720,118],[820,150],[960,178],[1045,208],[1045,300],[940,305],[880,360],[800,430],[730,515],[320,515],[280,440],[220,372],[150,320],[70,302],[48,250]];
// Footprints of the foreground parapet, stalls and brazier (scaled to CITY_W).
const cityObstacles=[
 [[70,248],[145,248],[190,292],[175,320],[90,315]],
 [[175,318],[250,348],[285,395],[270,420],[235,380]],
 [[900,240],[940,234],[970,255],[960,285],[925,290],[900,268]],
 [[960,185],[1030,184],[1040,245],[1005,255],[975,225]]
];
// City sprites are drawn inside scale(scale,scaleY); on-screen height ≈ actorH * scale.
// Invert map scale so zoom-out / wider plaza keeps characters readable next to stalls.
const cityActorHeight=(w,h)=>{
 const sx=Math.max(.78,projection?.scale||1);
 const desiredScreen=Math.min(h*.205,w*.092,98);
 return Math.max(120,Math.min(168,desiredScreen/sx));
};
function insideCityPolygon(px,py,polygon){
 let inside=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const [a,b]=polygon[i],[c,d]=polygon[j];
  if((b>py)!==(d>py)&&px<(c-a)*(py-b)/(d-b)+a)inside=!inside;
 }
 return inside;
}
function cityWalkable(x,y){
 const px=x*CITY_W,py=y*CITY_H;
 if(cityNPC.some(n=>Math.hypot(px-n.x*CITY_W,py-n.y*CITY_H)<16))return false;
 // Check the width of the feet and a small depth margin at every boundary.
 return [[-7,0],[7,0],[0,-4],[0,4]].every(([dx,dy])=>
  insideCityPolygon(px+dx,py+dy,cityFloor)&&
  !cityObstacles.some(polygon=>insideCityPolygon(px+dx,py+dy,polygon))
 );
}
function openSegment(a,b){
 const n=Math.max(1,Math.ceil(Math.hypot((b.x-a.x)*CITY_W,(b.y-a.y)*CITY_H)/5));
 for(let i=1;i<=n;i++){
  if(!cityWalkable(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n))return false;
 }
 return true;
}
const cityGrid=new Map();
for(let y=6;y<CITY_H;y+=12)for(let x=6;x<CITY_W;x+=12){
 if(cityWalkable(x/CITY_W,y/CITY_H))cityGrid.set(x+','+y,{x:x/CITY_W,y:y/CITY_H,gx:x,gy:y});
}
function nearestCityNode(p,connect=false){
 let best=null,distance=Infinity;
 for(const node of cityGrid.values()){
  const d=((p.x-node.x)*CITY_W)**2+((p.y-node.y)*CITY_H)**2;
  if(d<distance&&(!connect||openSegment(p,node))){best=node;distance=d;}
 }
 return best;
}
function routeCity(from,to){
 if(openSegment(from,to))return [to];
 const first=nearestCityNode(from,true),last=nearestCityNode(to,true);
 if(!first||!last)return [];
 const queue=[first],parents=new Map([[first,null]]);
 for(let i=0;i<queue.length&&!parents.has(last);i++){
  const node=queue[i];
  for(const [dx,dy] of [[12,0],[-12,0],[0,12],[0,-12],[12,12],[12,-12],[-12,12],[-12,-12]]){
   const next=cityGrid.get((node.gx+dx)+','+(node.gy+dy));
   if(!next||parents.has(next)||!openSegment(node,next))continue;
   parents.set(next,node);queue.push(next);
  }
 }
 if(!parents.has(last))return [];
 const path=[to];
 for(let node=last;node;node=parents.get(node))path.push(node);
 return path.reverse();
}
const colors=['#c4c8ce','#92c88e','#86b7ee','#caa0ef','#ebc778'];
const image=src=>{if(!src)return null;if(!cache.has(src)){const im=new Image();im.decoding='async';im.src=src;cache.set(src,im);}return cache.get(src);};
function draw(c,src,x,y,h,flip=false,bright=false,lean=0,stretch=1,outline=null){const im=image(src);if(!im?.complete||!im.naturalWidth)return;c.save();c.translate(x,y);c.scale(flip?-1:1,projection?projection.scale/projection.scaleY*stretch:stretch);if(lean)c.rotate(lean);if(bright){if('filter' in c)c.filter='brightness(1.5)';else{c.shadowColor='#fff';c.shadowBlur=6;}}c.imageSmoothingEnabled=false;const w=h*im.naturalWidth/im.naturalHeight;if(outline){
 c.shadowColor=outline;c.shadowBlur=8;
 c.drawImage(im,-w/2,-h,w,h);
 c.shadowBlur=0;
}c.drawImage(im,-w/2,-h,w,h);c.restore();}
let audioMix,audioEffects,audioMusic,noiseSample,musicTimer,musicStep=0;
const volumes={master:100,effects:100,music:65};
try{
 const saved=JSON.parse(localStorage.getItem('nethar-audio-mix')||'{}');
 for(const key of Object.keys(volumes))if(Number.isFinite(saved[key]))volumes[key]=clamp(saved[key],0,100);
}catch{}
function busGain(slider){const g=clamp(slider,0,100)/100;return g<=0?0:g*g;}
function applyBusGains(at=audio?.currentTime||0){
 const master=busGain(volumes.master);
 if(audioEffects)audioEffects.gain.setTargetAtTime(busGain(volumes.effects)*master,at,.035);
 if(audioMusic)audioMusic.gain.setTargetAtTime(busGain(volumes.music)*master,at,.035);
}
function setVolume(channel,value){
 if(!Object.hasOwn(volumes,channel)||!Number.isFinite(value))return;
 volumes[channel]=clamp(value,0,100);
 if(audio)applyBusGains(audio.currentTime);
 try{localStorage.setItem('nethar-audio-mix',JSON.stringify(volumes));}catch{}
}
function audioReady(){return sound&&audio?.state==='running'&&!document.hidden;}
function note(at,start,end,level,duration,type='triangle',attack=.012,bus=audioEffects){
 const osc=audio.createOscillator(),gain=audio.createGain();
 osc.type=type;
 osc.frequency.setValueAtTime(start,at);
 osc.frequency.exponentialRampToValueAtTime(Math.max(.01,end),at+duration);
 gain.gain.setValueAtTime(.0001,at);
 gain.gain.exponentialRampToValueAtTime(level,at+attack);
 gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
 osc.connect(gain).connect(bus);
 osc.start(at);
 osc.stop(at+duration);
}
function texture(at,frequency,level,duration){
 if(!noiseSample){
  noiseSample=audio.createBuffer(1,Math.ceil(audio.sampleRate*.6),audio.sampleRate);
  const samples=noiseSample.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
 }
 const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
 source.buffer=noiseSample;
 filter.type='bandpass';
 filter.frequency.value=frequency;
 filter.Q.value=.9;
 gain.gain.setValueAtTime(level,at);
 gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
 source.connect(filter).connect(gain).connect(audioEffects);
 source.start(at);
 source.stop(at+duration);
}
function addTrauma(amount){
 if(motion.matches||!Number.isFinite(amount)||amount<=0)return;
 trauma=Math.min(1,trauma+amount);
}
function hitStop(now,duration=55){
 if(motion.matches||!(duration>0))return;
 hitStopToken++;
 hitStopUntil=Math.max(hitStopUntil,now+duration);
}
function combatFeel(tier,now,side=1){
 if(motion.matches)return;
 if(tier==='small'){addTrauma(.14);knockNudge=side*.006;return;}
 if(tier==='medium'){addTrauma(.34);hitStop(now,48);knockNudge=side*.012;enemyPop={at:now,sx:1.18,sy:.82};return;}
 addTrauma(.58);hitStop(now,95);knockNudge=side*.02;enemyPop={at:now,sx:1.32,sy:.7};
}
function tone(kind,delay=0){
 if(!audioReady())return;
 const at=audio.currentTime+delay;
 if(kind==='hit'){
  texture(at,900,.12,.16);
  note(at,118,42,.085,.22,'sine');
  note(at+.013,1120,620,.023,.16);
 }else if(kind==='skill'||kind==='buff'){
  texture(at,kind==='skill'?1800:650,.065,.33);
  note(at,kind==='skill'?180:260,kind==='skill'?390:520,.051,.39,'sine',.035);
  note(at+.075,588,441,.028,.43);
 }else if(kind==='hurt'){
  texture(at,420,.1,.2);
  note(at,90,36,.07,.28,'triangle');
  note(at+.02,210,90,.03,.18,'sine');
 }else if(kind==='death'||kind==='defeat'){
  texture(at,180,.09,.42);
  note(at,98,32,.055,.45,'triangle');
  note(at+.12,72,28,.04,.5,'sine');
 }else if(kind==='potion'){
  texture(at,1400,.045,.22);
  note(at,330,520,.045,.28,'sine',.02);
  note(at+.08,440,660,.03,.32,'triangle',.02);
 }else if(kind==='ui'){
  note(at,520,390,.028,.12,'triangle',.008);
 }else if(kind==='rare'){
  note(at,392,392,.04,.55,'sine',.03);
  note(at+.14,523,523,.032,.6,'triangle',.03);
  note(at+.28,659,659,.026,.7,'sine',.03);
 }else if(kind==='forge-ok'){
  texture(at,2100,.09,.12);
  note(at,150,72,.065,.16,'triangle',.006);
  note(at+.04,392,523,.048,.32,'sine',.018);
  note(at+.14,523,659,.04,.4,'triangle',.02);
  note(at+.26,784,880,.03,.55,'sine',.025);
 }else if(kind==='forge-fail'){
  texture(at,260,.12,.26);
  note(at,170,48,.075,.3,'triangle',.008);
  note(at+.04,210,70,.04,.26,'sine',.012);
  texture(at+.1,140,.07,.34);
  note(at+.14,98,36,.045,.42,'sine',.02);
 }else if(kind==='crit'){
  const j=.94+Math.random()*.12;
  texture(at,2400,.08,.14);
  note(at,180*j,90*j,.07,.2,'triangle',.006);
  note(at+.02,880*j,1320*j,.035,.55,'sine',.02);
  note(at+.09,1175*j,1760*j,.028,.65,'triangle',.02);
 }else if(kind==='boss'){
  texture(at,220,.12,.5);
  note(at,65,40,.08,.55,'triangle');
  note(at+.16,98,72,.06,.6,'sine');
  note(at+.34,196,147,.05,.7,'triangle',.03);
  note(at+.5,294,220,.04,.8,'sine',.03);
 }else if(kind==='warn'){
  texture(at,520,.07,.22);
  note(at,220,140,.045,.35,'triangle',.01);
  note(at+.09,330,220,.035,.4,'sine',.015);
 }else if(kind==='telegraph'){
  note(at,180+delay*40,120,.03,.28,'sine',.008);
  texture(at,900,.03,.18);
 }else if(kind==='phase'){
  texture(at,160,.1,.45);
  note(at,98,70,.07,.5,'triangle');
  note(at+.14,147,110,.055,.55,'sine',.02);
  note(at+.3,220,165,.04,.65,'triangle',.025);
 }else if(kind==='craft-rare'){
  const j=.96+Math.random()*.1;
  note(at,330*j,330*j,.04,.5,'sine',.025);
  note(at+.1,440*j,440*j,.035,.55,'triangle',.025);
  note(at+.22,554*j,554*j,.03,.65,'sine',.03);
  note(at+.36,740*j,880*j,.028,.75,'triangle',.03);
  texture(at+.08,1600,.05,.28);
 }else if(kind==='level'){
  [146.83,220,293.66,349.23,440].forEach((pitch,i)=>note(at+i*.12,pitch,pitch,.04,.9,i%2?'sine':'triangle',.035));
 }else if(kind==='victory'){
  texture(at,900,.04,.1);
  note(at,262,392,.04,.22,'triangle',.01);
  note(at+.08,392,523,.032,.28,'sine',.015);
 }else if(kind==='claim'){
  note(at,330,440,.038,.32,'sine',.018);
  note(at+.09,523,659,.032,.42,'triangle',.02);
  texture(at+.04,1400,.035,.18);
 }else if(kind==='title'){
  note(at,392,523,.042,.48,'sine',.025);
  note(at+.11,523,784,.036,.55,'triangle',.025);
  note(at+.26,659,880,.028,.65,'sine',.03);
  texture(at+.08,1100,.04,.22);
 }else{
  const [high,low]={mining:[720,130],wood:[140,44],herb:[340,180]}[kind]||[120,48];
  texture(at,high,.07,.12);
  note(at,high,low,.04,.17,'sine');
 }
}
function cue(kind,delay=0){tone(kind,delay);}
const musicChords=[[73.42,110,146.83,174.61],[58.27,87.31,116.54,146.83],[65.41,98,130.81,164.81],[55,82.41,110,138.59]];
function playMusicBar(){
 if(!audioReady()||!state)return;
 const at=audio.currentTime+.04;
 const chord=musicChords[musicStep++%musicChords.length];
 chord.forEach((pitch,i)=>{
  note(at,pitch,pitch,.012,4.4,i<2?'triangle':'sine',.65,audioMusic);
  if(i>1)note(at+.7*i,pitch*2,pitch*2,.013,1.5,'sine',.1,audioMusic);
 });
}
function popup(text,color,now,x=.68,y=.44,actor=false,opts={}){
 if(motion.matches)return;
 fx.push({text,color,at:now,x,y,actor,crit:!!opts.crit,spark:!!opts.spark,drift:(Math.random()-.5)*.05,scale:opts.scale||(opts.crit?1.2:1)});
 if(fx.length>18)fx.shift();
}
function burstSparks(x,y,color,now,count=8){
 if(motion.matches)return;
 fx.push({at:now,sparks:Array.from({length:count},(_,i)=>({
  x,y,vx:(Math.random()-.5)*1.1,vy:-.2-Math.random()*.9,color
 }))});
 if(fx.length>16)fx.shift();
}
const impactColors={physical:'#d6d0c4',bleed:'#cf5969',fire:'#ff9b51',ice:'#91d8f4',arcane:'#bb9bea',
 holy:'#e9cc82',poison:'#87bd63',shock:'#aaa4ff',dark:'#b17ba6',heal:'#8ccfa3'};
function combatProjectile(event,cls,incoming){
 const p=event.positions,heroY=p.heroY??.84,enemyY=p.enemyY??.84;
 const element=incoming?event.enemyShot.element:event.element;
 const kind=incoming?(event.enemyShot.kind||'dark'):cls==='ranger'?'arrow':element==='ice'?'ice':'magic';
 const x=incoming?p.enemy:p.hero,y=incoming?enemyY:heroY;
 const toX=incoming?p.hero:p.enemy,toY=incoming?heroY:enemyY;
 // Legacy projectile velocities are expressed in pixels on its 800 × 600 stage.
 const distance=Math.hypot((toX-x)*800,(toY-y)*600);
 const nominal=kind==='arrow'?650:kind==='ice'?780:930;
 const speed=clamp(distance/nominal,.105,.39);
 const flight=Math.max(0,distance-(kind==='arrow'?15:19))/speed;
 const color=kind==='arrow'&&element!=='poison'?'#d6d8d1':impactColors[kind]??impactColors[element]??'#bb9bea';
 return {x,y,toX,toY,flight,color,kind,element,incoming,encounter:event.encounter};
}
// Attack transforms interpolate continuously between preparation, release and recovery.
const heroAttackMotion={
 melee:{duration:460,peak:.34,from:[-.07,0,-.10,.97],hit:[.22,.035,.18,1.06]},
 ranged:{duration:500,peak:.33,from:[.025,0,.06,1.02],hit:[-.095,.018,-.14,.97]},
 cast:{duration:540,peak:.32,from:[-.025,.018,-.04,.98],hit:[.035,.075,.09,1.09]}
};
const enemyAttackMotion={
 melee:{duration:410,peak:.34,from:[-.045,0,-.075,.96],hit:[.18,.028,.15,1.045]},
 ranged:{duration:440,peak:.36,from:[.02,.025,.06,1.035],hit:[-.09,.01,-.11,.96]}
};
const bossAttackMotion={duration:640,peak:.37,from:[-.05,.012,-.08,.92],hit:[.12,.065,.11,1.12]};
const neutralAttackPose=[0,0,0,1];
function blendAttackPose(from,to,t){
 const ease=t*t*(3-2*t);
 return from.map((value,i)=>value+(to[i]-value)*ease);
}
function attackPose({peak,from,hit},progress){
 const prepare=peak*.55,hold=peak+.18;
 if(progress<prepare)return blendAttackPose(neutralAttackPose,from,progress/prepare);
 if(progress<peak)return blendAttackPose(from,hit,(progress-prepare)/(peak-prepare));
 if(progress<=hold)return hit;
 return blendAttackPose(hit,neutralAttackPose,(progress-hold)/(1-hold));
}
function settleVisualProjectile(impact,encounter,incoming,now){
 if(!Number.isFinite(impact?.contactX)||!Number.isFinite(impact.contactY))return now;
 let flight;
 for(let index=fx.length-1;index>=0;index--){
  const entry=fx[index],shot=entry.projectile;
  if(entry.at<now&&shot?.encounter===encounter&&!shot.confirmed&&shot.incoming===incoming){flight=entry;break;}
 }
 const shot=flight?.projectile,point=shot?.drawn;
 if(!point||now>=flight.at+shot.flight)return now;
 const distance=Math.hypot((impact.contactX-point.x)*800,(impact.contactY-point.y)*600);
 if(distance<1)return now;
 const remaining=clamp(distance/.39,30,110);
 Object.assign(shot,{x:point.x,y:point.y,toX:impact.contactX,toY:impact.contactY,flight:remaining,confirmed:true});
 flight.at=now;
 return now+remaining;
}
function showCombat(event,cls,now,currentEncounter){
 if(motion.matches)return;
 const {positions:p,dealt,received,critical,heroHit,heroLanded,heroImpact,heroShot,element,skill,support,enemyShot,enemyImpact,enemyMelee,dodged,energyProc,haste,statuses,combo,minion}=event;
 const heroContactAt=settleVisualProjectile(heroImpact,event.encounter,false,now);
 const enemyContactAt=settleVisualProjectile(enemyImpact,event.encounter,true,now);
 const side=Math.sign((p?.enemy??.68)-(p?.hero??.32))||1;
 let release=now;
 if(heroShot||support||(heroHit&&!heroLanded)){
  const kind=support?'cast':cls==='war'?'melee':cls==='ranger'?'ranged':'cast';
  const {duration,peak}=heroAttackMotion[kind];
  release=now+duration*peak;
  heroAction={at:now,kind,vertical:(p.enemyY??.84)-(p.heroY??.84)};
 }
 if(support){
  popup(support.skill,impactColors[support.element]??'#8ccfa3',release,p.hero,p.heroY??.84,true);
  fx.push({at:release,impact:{x:p.hero,y:p.heroY??.84,color:impactColors[support.element]??'#8ccfa3',element:support.element,support:true}});
  tone('buff',(release-now)/1000);
  combatFeel('small',release,-side);
 }
 if(heroShot){
  const shot=combatProjectile({...event,element:heroShot.element},cls,false);
  if(shot.flight)fx.push({at:release,projectile:shot});
 }
 if(dealt){
  const color=impactColors[element]??(critical||energyProc?'#f4cf79':'#fff1cf');
  const shot=heroHit&&!heroLanded&&cls!=='war'?combatProjectile(event,cls,false):null,impactTime=(heroHit&&!heroLanded?release:heroContactAt)+(shot?.flight||0);
  const x=heroImpact?.x??p.enemy,y=heroImpact?.y??p.enemyY??.84;
  if(defeated?.finalSeq===event.seq)defeated.at=impactTime;
  if(shot?.flight)fx.push({at:release,projectile:shot});
  if(heroHit){
   if(event.encounter===currentEncounter)flash=impactTime;
   fx.push({at:impactTime,impact:{x:heroImpact?.contactX??x,y:heroImpact?.contactY??y,color,element,skill,melee:cls==='war',side,crit:!!critical,proc:!!energyProc}});
   burstSparks(heroImpact?.contactX??x,heroImpact?.contactY??y,color,impactTime,critical||energyProc?16:skill?10:7);
   combatFeel(critical||energyProc?'large':skill?'medium':'small',impactTime,side);
   if(skill&&typeof skill==='string'){
    popup(skill,color,impactTime-20,x,y-.05,true,{scale:1.05});
    tone('skill',(impactTime-now)/1000);
   }
   if(energyProc)popup('FORTALECIDO',color,impactTime,x,y-.04,true,{scale:1.15});
   if(haste)popup('Duplo', '#e8d6a8',impactTime+40,x+.03,y,true,{scale:.9});
   if(combo)popup(combo,impactColors[element]??'#f4cf79',impactTime+70,x,y-.07,true);
   for(const [i,key] of (statuses||[]).entries()){
    const label=statusLabels[key];
    if(!label)continue;
    const accent=['expose','shock','stun'].includes(key);
    popup(label,combatConditions[key]?.[0]??'#d8c6a4',impactTime+90+i*55,x+(i%2?.04:-.04),y-.1-i*.03,true,{scale:accent?.95:.85});
    if(accent)tone('ui',(impactTime-now)/1000+.05*i);
   }
  }
  popup((critical?'CRÍTICO ':'')+Math.ceil(dealt),color,impactTime,x,y,true,{crit:!!critical||!!energyProc});
 }
 if(minion>0){
  const mx=p.servant??((p.hero??.32)*.55+(p.enemy??.68)*.45),my=(p.enemyY??.84)-.02;
  popup('+'+Math.ceil(minion),'#b7d4c2',now+30,mx,my,true,{scale:.9});
  burstSparks(mx,my,'#9fc9b0',now+30,5);
 }
 if(event.partyAssist>0){
  popup('Party +'+Math.ceil(event.partyAssist),'#d4c07a',now+50,p.enemy??.68,(p.enemyY??.84)-.08,true,{scale:.88});
  tone('ui',.05);
 }
 if(event.packSplash>0){
  const sx=(p.enemy??.68)+.08,sy=(p.enemyY??.84)-.02;
  popup('Salpico '+Math.ceil(event.packSplash),'#e0a060',now+80,sx,sy,true,{scale:.86});
  burstSparks(sx,sy,'#e08a4c',now+80,6);
  tone('ui',.04);
 }
 if(event.energyProc)tone('buff',.02);
 if(dodged){
  popup('Esquiva!','#9fd7c2',now,p.hero,p.heroY??.84,true,{scale:1.05});
  tone('ui');addTrauma(.1);
 }
 let enemyRelease=now;
 if(enemyMelee||enemyShot){
  const dx=p.hero-p.enemy,dy=(p.heroY??.84)-(p.enemyY??.84);
  const profile=enemyAttackMotion[enemyShot?'ranged':'melee'];
  enemyRelease=now+profile.duration*profile.peak;
  if(event.encounter===currentEncounter)enemyAction={at:now,dx,dy,profile};
 }
 if(enemyShot){
  const shot=combatProjectile(event,cls,true);
  if(shot.flight)fx.push({at:enemyRelease,projectile:shot});
  if(enemyShot.damage){
   const land=enemyRelease+shot.flight;
   popup('-'+Math.ceil(enemyShot.damage),'#f38585',land,p.hero,shot.toY,true);
   tone('hurt',(land-now)/1000);combatFeel('medium',land,-side);
   burstSparks(p.hero,shot.toY,'#f38585',land,6);
  }
 }
 if(enemyImpact){
  popup('-'+Math.ceil(enemyImpact.damage),'#f38585',enemyContactAt,enemyImpact.x,enemyImpact.y,true);
  tone('hurt',Math.max(0,enemyContactAt-now)/1000);combatFeel('medium',enemyContactAt,-side);
  if(Number.isFinite(enemyImpact.contactX)){
   fx.push({at:enemyContactAt,impact:{
    x:enemyImpact.contactX,y:enemyImpact.contactY,element:enemyImpact.element,
    color:impactColors[enemyImpact.element]||'#f38585',elemental:true
   }});
   burstSparks(enemyImpact.contactX,enemyImpact.contactY,'#f38585',enemyContactAt,8);
  }
 }
 if(enemyMelee){
  popup('-'+Math.ceil(enemyMelee.damage),'#f38585',enemyRelease,p.hero,p.heroY??.84,true);
  tone('hurt',(enemyRelease-now)/1000);combatFeel('medium',enemyRelease,-side);
  fx.push({at:enemyRelease,impact:{x:p.hero,y:p.heroY??.84,color:'#f38585',element:'physical',melee:true,side:Math.sign(p.hero-p.enemy)||1}});
  burstSparks(p.hero,p.heroY??.84,'#f38585',enemyRelease,7);
 }
 if(event.encounter===currentEncounter&&(enemyImpact?.damage||enemyMelee?.damage||enemyShot?.damage))heroHitAt=Math.max(heroHitAt,enemyImpact?.damage?enemyContactAt:enemyShot?.damage?enemyRelease+(combatProjectile(event,cls,true)?.flight||0):enemyRelease);
 const otherDamage=Math.max(0,received-(enemyImpact?.damage??enemyShot?.damage??0)-(enemyMelee?.damage??0));
 if(otherDamage){popup('-'+Math.ceil(otherDamage),'#f38585',now,p.hero,p.heroY??.84,true);tone('hurt');combatFeel('small',now,-side);}
}
function syncPendingProjectiles(a,old,cls,now){
 if(motion.matches||!a?.enemy)return;
 for(const incoming of [false,true]){
  const key=incoming?'pendingEnemyShot':'pendingHeroShot';
  const pending=a[key],p=pending?.projectile;
  if(!p)continue;
  const prev=old?.encounter===a.encounter?old[key]?.projectile:null;
  if(prev?.x===p.x&&prev?.y===p.y)continue;
  const sameShot=f=>f.projectile?.encounter===a.encounter&&!f.projectile.confirmed&&f.projectile.incoming===incoming;
  // showCombat already started the visual if this snapshot contains a new launch.
  if(!prev&&(fx.some(sameShot)||combatQueue.some(({hit})=>
   hit.encounter===a.encounter&&(incoming?hit.enemyShot:hit.heroShot)
  )))continue;
  const element=pending.element??pending.cast?.element??({mage:'arcane',cleric:'holy',necro:'dark'}[cls]||'physical');
  const shot=combatProjectile({positions:a.positions,encounter:a.encounter,element,enemyShot:{element,kind:p.kind}},cls,incoming);
  shot.x=p.x/800;
  shot.y=(p.y+8)/600;
  const distance=Math.hypot((shot.toX-shot.x)*800,(shot.toY-shot.y)*600);
  shot.flight=Math.max(0,distance-(shot.kind==='arrow'?15:19))/p.speed;
  fx=fx.filter(f=>!sameShot(f));
  if(shot.flight)fx.push({at:now,projectile:shot});
 }
}
const elementalShapes={fire:'flame',ice:'crystal',arcane:'sigil',holy:'rays',poison:'cloud',shock:'bolt',dark:'vortex',heal:'rays'};
const combatConditions={
 bleed:['#d65b65','drop'],stun:['#dfb655','rays'],slow:['#9bb4d0','clock'],
 expose:['#c391e8','sigil'],poison:['#75b86b','cloud'],burn:['#ee9150','flame'],
 freeze:['#75c9ef','crystal'],shock:['#b1a1ef','bolt']
};
function combatGlyph(c,shape,r,t){
 const count=shape==='bolt'?4:6;
 if(shape==='sigil'||shape==='clock'){
  c.beginPath();
  if(shape==='clock')c.arc(0,0,r*.65,0,2*Math.PI);
  else for(let j=0;j<=count;j++){
   const angle=j*2*Math.PI/count-Math.PI/2;
   c[j?'lineTo':'moveTo'](Math.cos(angle)*r,Math.sin(angle)*r);
  }
  c.stroke();
  c.beginPath();
  c.moveTo(0,-r*.42);c.lineTo(0,0);c.lineTo(r*.3,0);
  c.stroke();
  return;
 }
 if(shape==='drop'){
  c.beginPath();c.moveTo(0,-r);
  c.bezierCurveTo(r*.9,r*.2,r*.58,r*.77,0,r*.77);
  c.bezierCurveTo(-r*.58,r*.77,-r*.9,r*.2,0,-r);c.stroke();
  return;
 }
 for(let i=0;i<count;i++){
  c.save();c.rotate(i*2*Math.PI/count+t);
  c.beginPath();
  switch(shape){
   case 'flame':
    c.moveTo(-r*.14,-r*.4);c.quadraticCurveTo(-r*.37,-r*.65,0,-r);
    c.quadraticCurveTo(r*.35,-r*.64,r*.13,-r*.41);break;
   case 'crystal':
    c.moveTo(0,-r*.2);c.lineTo(0,-r);
    c.moveTo(-r*.18,-r*.76);c.lineTo(0,-r*.57);c.lineTo(r*.18,-r*.76);break;
   case 'cloud':
    c.arc(0,-r*.56,r*.24,0,Math.PI*2);break;
   case 'bolt':
    c.moveTo(0,-r*.17);c.lineTo(r*.24,-r*.41);c.lineTo(-r*.08,-r*.56);
    c.lineTo(r*.17,-r*.74);c.lineTo(0,-r);break;
   case 'vortex':
    c.moveTo(0,-r*.2);c.quadraticCurveTo(r*.85,-r*.3,r*.33,-r*.94);break;
   default:
    c.moveTo(0,-r*.38);c.lineTo(0,-r);
  }
  c.stroke();c.restore();
 }
}
const titleColors=['#b9bec6','#88c88f','#7aaff0','#c29ae5','#efc36e'];
const PET_VISUAL={
 umbral_moth:{glyph:'🦋',color:'#9b7dff',orbit:18,bob:5,sprite:'assets/images/pets/umbral-moth.svg',scale:.42},
 ash_hound:{glyph:'🐺',color:'#e08a4c',orbit:14,bob:3,sprite:'assets/images/pets/ash-hound.svg',scale:.46},
 vigil_wisp:{glyph:'✦',color:'#efc36e',orbit:16,bob:6,sprite:'assets/images/pets/vigil-wisp.svg',scale:.4}
};
for(const pet of Object.values(PET_VISUAL))if(pet.sprite)image(pet.sprite);
const AURA_VISUAL={
 penumbra:{color:'#c9a45c',radius:.55,pulse:1},
 ember_ring:{color:'#e07a3a',radius:.62,pulse:1.2},
 eclipse_veil:{color:'#7aaff0',radius:.68,pulse:.9},
 vigil_crown:{color:'#efc36e',radius:.72,pulse:1.35}
};
function drawHeroAura(c,px,feetY,actorH,auraId,now){
 const aura=AURA_VISUAL[auraId];if(!aura||motion.matches)return;
 const top=actorSpriteTop(feetY,actorH);
 const midY=(top+feetY)*.5;
 const t=now/900;
 const r=actorH*aura.radius*(1+.04*Math.sin(t*aura.pulse));
 c.save();
 c.globalAlpha=.28+.1*Math.sin(t*1.4);
 const g=c.createRadialGradient(px,midY,r*.15,px,midY,r);
 g.addColorStop(0,aura.color+'99');
 g.addColorStop(.55,aura.color+'33');
 g.addColorStop(1,aura.color+'00');
 c.fillStyle=g;
 c.beginPath();c.ellipse(px,midY,r*.72,r,0,0,Math.PI*2);c.fill();
 if(auraId==='ember_ring'||auraId==='vigil_crown'){
  c.globalAlpha=.45;
  for(let i=0;i<5;i++){
   const a=(t*.8+i/5)*Math.PI*2;
   const ox=Math.cos(a)*r*.55,oy=Math.sin(a)*r*.35;
   c.fillStyle=aura.color;
   c.beginPath();c.arc(px+ox,midY+oy,1.6+((i+now/400)%2),0,Math.PI*2);c.fill();
  }
 }
 c.restore();
}
function drawHeroPet(c,px,feetY,actorH,petId,facingLeft,now){
 const pet=PET_VISUAL[petId];if(!pet)return;
 const side=facingLeft?-1:1;
 const bob=motion.matches?0:Math.sin(now/380+pet.bob);
 const ox=side*(actorH*.42+pet.orbit*(.5+.5*Math.sin(now/520)));
 const oy=-actorH*(.55+.08*bob);
 const x=px+ox,y=feetY+oy;
 const size=Math.max(18,actorH*(pet.scale||.42));
 c.save();
 if(!motion.matches){
  c.shadowColor=pet.color;c.shadowBlur=10;
  c.globalAlpha=.32;
  c.fillStyle=pet.color;
  c.beginPath();c.ellipse(x,y+size*.28,size*.28,size*.12,0,0,Math.PI*2);c.fill();
 }
 c.globalAlpha=1;
 const im=pet.sprite?image(pet.sprite):null;
 if(im?.complete&&im.naturalWidth){
  c.translate(x,y);
  if(facingLeft)c.scale(-1,1);
  c.drawImage(im,-size/2,-size*.78,size,size);
 }else{
  c.font=(Math.max(12,Math.round(actorH*.28)))+'px Georgia,serif';
  c.textAlign='center';c.textBaseline='middle';
  c.fillStyle=pet.color;
  c.fillText(pet.glyph,x,y);
 }
 c.restore();
}
// Arte 0.48.8+: monstros miram à direita; bosses solos miram à esquerda.
// faceRight recebe enemyOnLeft do combate (herói à esq. → inimigo deve olhar p/ esq. → flip).
const leftFacingMonsters=[[],[],[],[],[],[],[],[],[],[]];
const leftFacingBosses=new Set([0,1,2,3,4,5,6,7,8,9]);
function monsterFlip(zone,index,boss,faceRight){
 const nativeRight=boss?!leftFacingBosses.has(zone|0):!leftFacingMonsters[zone|0]?.includes(index|0);
 return faceRight!==nativeRight;
}
function drawCombatLabel(c,x,y,text,color,font){
 if(!text)return;
 c.save();
 c.translate(x,y);c.scale(1/projection.scale,1/projection.scaleY);
 c.font=font;c.textAlign='center';c.lineJoin='round';
 c.lineWidth=3;c.strokeStyle='#0b0c10';c.strokeText(text,0,0);
 c.fillStyle=color;c.fillText(text,0,0);
 c.restore();
}
function actorSpriteTop(feetY,height){
 const p=projection,sx=p?.scale||1,sy=p?.scaleY||1;
 return feetY-height*(sx/sy);
}
function nameplateOffset(px){
 return px/(projection?.scaleY||1);
}
function drawActorNameplate(c,px,feetY,actorH,name,title,opts={}){
 if(!name)return;
 const top=actorSpriteTop(feetY,actorH);
 const nameY=top-nameplateOffset(opts.gap??7)-(opts.lift?nameplateOffset(opts.lift):0);
 const sub=title?.name||opts.subtitle||null;
 if(sub){
  const color=title?.color||(title?titleColors[title.rarity]||titleColors[0]:opts.subtitleColor||'#c3a36d');
  const font=title?'italic 600 11px Georgia':opts.subtitleFont||'600 10px system-ui';
  const titleY=nameY-nameplateOffset(14);
  const rarity=Number(title?.rarity)||0;
  const fancy=title&&(rarity>=2||title.fx||title.season)&&!motion.matches;
  if(fancy){
   c.save();
   c.shadowColor=color;
   c.shadowBlur=rarity>=4||title.fx==='crown'?12:rarity>=3||title.fx?8:5;
   const mark=title.fx==='crown'||title.fx==='eclipse';
   drawCombatLabel(c,px,titleY,(mark?'✧ ':'')+sub+(mark?' ✧':''),color,font);
   c.restore();
  }else drawCombatLabel(c,px,titleY,sub,color,font);
 }
 const tag=typeof opts.guildTag==='string'&&opts.guildTag?('['+opts.guildTag+'] '):'';
 drawCombatLabel(c,px,nameY,tag+name,opts.nameColor||'#ede2c8',opts.nameFont||'600 12px system-ui');
}
function drawCityNameplate(c,px,py,actorH,name,title,opts){
 drawActorNameplate(c,px,py,actorH,name,title,opts);
}
function wrapSpeechLines(c,text,maxW){
 const words=String(text||'').split(/\s+/).filter(Boolean);
 const lines=[];
 let line='';
 const fitWord=word=>{
  if(c.measureText(word).width<=maxW)return word;
  let cut='';
  for(const ch of word){
   if(cut&&c.measureText(cut+ch+'…').width>maxW)return cut+'…';
   cut+=ch;
  }
  return cut||'…';
 };
 for(const word of words){
  const chunk=fitWord(word);
  const next=line?line+' '+chunk:chunk;
  if(line&&c.measureText(next).width>maxW){
   lines.push(line);
   if(lines.length>=SPEECH_MAX_LINES){
    lines[SPEECH_MAX_LINES-1]=lines[SPEECH_MAX_LINES-1].replace(/…?$/,'…');
    return lines;
   }
   line=chunk;
  }else line=next;
 }
 if(line)lines.push(line);
 return lines.slice(0,SPEECH_MAX_LINES);
}
function drawCitySpeechBubble(c,px,feetY,actorH,bubble,now){
 if(!bubble?.text||!projection)return false;
 const age=now-bubble.at;
 if(age>=SPEECH_LIFE_MS)return false;
 const top=actorSpriteTop(feetY,actorH);
 const baseY=top-nameplateOffset(bubble.hasTitle?36:22);
 let alpha=1,scale=1;
 const fadeIn=age<160,fadeOut=age>SPEECH_LIFE_MS-700;
 if(fadeIn){
  const t=age/160;
  scale=.72+.28*easeOutBack(Math.min(1,t));
  alpha=Math.min(1,Math.max(0.08,t*1.4));
 }else if(fadeOut){
  alpha=Math.max(0,(SPEECH_LIFE_MS-age)/700);
 }
 // Só considera "morto" no fim do fade-out — no fade-in alpha baixo não pode apagar o balão.
 if(alpha<=0.02)return !fadeOut?true:false;
 c.save();
 c.translate(px,baseY);
 c.scale(1/projection.scale,1/projection.scaleY);
 c.globalAlpha*=alpha;
 c.font='600 11px system-ui,Segoe UI,sans-serif';
 const padX=8,padY=6,lineH=13,maxW=148,tail=6;
 const lines=wrapSpeechLines(c,bubble.text,maxW);
 let textW=0;
 for(const line of lines)textW=Math.max(textW,c.measureText(line).width);
 const boxW=Math.max(28,Math.min(maxW,textW)+padX*2);
 const boxH=lines.length*lineH+padY*2;
 const boxY=-boxH*scale-tail;
 c.translate(0,boxY+(boxH+tail)*(1-scale));
 c.scale(scale,scale);
 c.fillStyle='#141018f2';
 c.strokeStyle='#d7b775cc';
 c.lineWidth=1.5;
 c.beginPath();
 const r=5,x=-boxW/2,y=0;
 c.moveTo(x+r,y);c.lineTo(x+boxW-r,y);c.quadraticCurveTo(x+boxW,y,x+boxW,y+r);
 c.lineTo(x+boxW,y+boxH-r);c.quadraticCurveTo(x+boxW,y+boxH,x+boxW-r,y+boxH);
 c.lineTo(6,y+boxH);c.lineTo(0,y+boxH+tail);c.lineTo(-6,y+boxH);
 c.lineTo(x+r,y+boxH);c.quadraticCurveTo(x,y+boxH,x,y+boxH-r);
 c.lineTo(x,y+r);c.quadraticCurveTo(x,y,x+r,y);c.closePath();
 c.fill();c.stroke();
 c.fillStyle='#f2e6cf';
 c.textAlign='center';c.textBaseline='top';
 for(const [i,line] of lines.entries())c.fillText(line,0,padY+i*lineH);
 c.restore();
 return true;
}
function drawCityEmote(c,px,feetY,actorH,emote,now){
 if(!emote?.key||!projection)return false;
 const cat=CITY_EMOTE_CATALOG[emote.key];
 if(!cat)return false;
 const age=now-emote.at;
 if(age>=CITY_EMOTE_LIFE_MS)return false;
 const top=actorSpriteTop(feetY,actorH);
 const baseY=top-nameplateOffset(emote.hasTitle?48:34);
 let alpha=1,scale=1;
 const fadeIn=age<140,fadeOut=age>CITY_EMOTE_LIFE_MS-500;
 if(fadeIn){const t=age/140;scale=.55+.45*easeOutBack(Math.min(1,t));alpha=Math.min(1,t*1.5);}
 else if(fadeOut)alpha=Math.max(0,(CITY_EMOTE_LIFE_MS-age)/500);
 if(alpha<=0.02)return !fadeOut;
 c.save();
 c.translate(px,baseY);
 c.scale(1/projection.scale,1/projection.scaleY);
 c.globalAlpha*=alpha;
 c.translate(0,-18*(scale));
 c.scale(scale,scale);
 c.fillStyle='#1a141cf5';
 c.strokeStyle='#d7b775cc';
 c.lineWidth=1.4;
 const label=cat.glyph+' '+cat.text;
 c.font='700 12px system-ui,Segoe UI,sans-serif';
 const w=Math.max(36,c.measureText(label).width+16),h=22,r=8;
 c.beginPath();
 c.moveTo(-w/2+r,-h);c.lineTo(w/2-r,-h);c.quadraticCurveTo(w/2,-h,w/2,-h+r);
 c.lineTo(w/2,-r);c.quadraticCurveTo(w/2,0,w/2-r,0);
 c.lineTo(5,0);c.lineTo(0,5);c.lineTo(-5,0);
 c.lineTo(-w/2+r,0);c.quadraticCurveTo(-w/2,0,-w/2,-r);
 c.lineTo(-w/2,-h+r);c.quadraticCurveTo(-w/2,-h,-w/2+r,-h);c.closePath();
 c.fill();c.stroke();
 c.fillStyle='#f4ead4';
 c.textAlign='center';c.textBaseline='middle';
 c.fillText(label,0,-h/2);
 c.restore();
 return true;
}
function pruneCitySpeech(now=performance.now()){
 for(const [name,bubble] of citySpeech){
  if(!bubble||now-bubble.at>=SPEECH_LIFE_MS)citySpeech.delete(name);
 }
}
function showCityEmote(name,key,serverAt){
 if(!state||state.activity)return false;
 const who=String(name||'').trim();
 if(!who||!CITY_EMOTE_CATALOG[key])return false;
 const isSelf=state.name===who;
 const peer=cityPeers.find(p=>p.name===who);
 if(!isSelf&&!peer)return false;
 const stamp=Number.isFinite(Number(serverAt))?Number(serverAt):null;
 const cur=cityEmote.get(who);
 // Mesmo gesto do servidor: não reinicia o timer local a cada poll.
 if(stamp!=null&&cur&&cur.key===key&&cur.serverAt===stamp)return true;
 cityEmote.set(who,{key,at:performance.now(),serverAt:stamp,hasTitle:!!(isSelf?state.activeTitle:peer?.title)});
 return true;
}
function showCitySpeech(name,text,speechId){
 if(!state||state.activity)return false;
 const who=String(name||'').trim();
 let msg=String(text||'').replace(/\s+/g,' ').trim();
 if(!who||!msg)return false;
 if(msg.length>SPEECH_MAX_CHARS)msg=msg.slice(0,SPEECH_MAX_CHARS-1)+'…';
 const isSelf=state.name===who;
 const peer=cityPeers.find(p=>p.name===who);
 if(!isSelf&&!peer)return false;
 const id=Number.isFinite(Number(speechId))?Number(speechId):null;
 const cur=citySpeech.get(who);
 // Mesmo id: mantém o balão ativo (não reinicia o timer).
 if(id!=null&&cur&&cur.id===id)return true;
 citySpeech.set(who,{text:msg,at:performance.now(),id,hasTitle:!!(isSelf?state.activeTitle:peer?.title)});
 return true;
}
function setCityPeers(list){
 const next=Array.isArray(list)?list:[];
 const keep=new Set();
 const speeches=[];
 cityPeers=next.filter(p=>{
  if(!p||typeof p.id!=='string'||typeof p.name!=='string'||!art.hero[p.cls])return false;
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
  keep.add(p.id);
  const vis=cityPeerVisual.get(p.id);
  if(!vis)cityPeerVisual.set(p.id,{x:p.x,y:p.y,facingLeft:!!p.facingLeft,moving:false});
  else{
   vis.targetX=p.x;vis.targetY=p.y;vis.facingLeft=!!p.facingLeft;
  }
  if(p.speech&&typeof p.speech.text==='string'&&Number.isFinite(p.speech.id)){
   speeches.push({name:p.name,text:p.speech.text,id:p.speech.id});
  }
  if(p.emote&&typeof p.emote.key==='string'){
   showCityEmote(p.name,p.emote.key,p.emote.at);
  }
  return true;
 }).map(p=>({
  id:p.id,name:p.name,cls:p.cls,gender:p.gender==='f'?'f':'m',level:p.level||1,
  x:p.x,y:p.y,facingLeft:!!p.facingLeft,
  guildTag:typeof p.guildTag==='string'&&p.guildTag.length?p.guildTag.slice(0,4):null,
  pet:typeof p.pet==='string'?p.pet:null,
  aura:typeof p.aura==='string'?p.aura:null,
  title:p.title&&typeof p.title.name==='string'?{name:p.title.name,rarity:Number(p.title.rarity)||0,fx:p.title.fx||null,color:p.title.color||null,season:!!p.title.season}:null
 }));
 for(const id of [...cityPeerVisual.keys()])if(!keep.has(id))cityPeerVisual.delete(id);
 for(const s of speeches)showCitySpeech(s.name,s.text,s.id);
}
function citySnapshot(){
 return state&&!state.activity?{x:cityPos.x,y:cityPos.y,facingLeft:cityFacingLeft}:null;
}
function drawCombatHealth(c,x,y,ratio,color){
 if(!Number.isFinite(ratio))return;
 c.save();
 c.translate(x,y);c.scale(1/projection.scale,1/projection.scaleY);
 c.fillStyle='#101013';c.fillRect(-22,5,44,5);
 c.fillStyle=color;c.fillRect(-21,6,42*clamp(ratio,0,1),3);
 c.restore();
}
function drawConditions(c,effects,x,y,height,now=performance.now()){
 const active=Object.entries(effects||{}).filter(([key,status])=>status.left>0&&combatConditions[key]);
 const size=Math.max(7,Math.min(15,height*.135));
 for(const [i,[key]] of active.entries()){
  const [color,shape]=combatConditions[key];
  const pulse=['expose','shock','stun','burn'].includes(key)?1+.08*Math.sin(now/180+i):1;
  c.save();
  c.translate(x+(i-(active.length-1)/2)*size*2.55,y-height-size*.45);
  c.scale(pulse,pulse);
  c.fillStyle='#11141de8';c.beginPath();c.arc(0,0,size*1.18,0,2*Math.PI);c.fill();
  c.strokeStyle=color;c.lineWidth=1.4;
  c.shadowColor=color;c.shadowBlur=pulse>1?6:0;
  combatGlyph(c,shape,size*.82,now/400);
  c.restore();
 }
}
function drawImpact(c,hit,w,h,hh,t){
 if(t>.55)return;
 const progress=t/.55,x=hit.x*w,y=hit.y*h-hh*.43,boost=hit.crit?1.35:1;
 c.globalAlpha*=1-progress;
 c.strokeStyle=c.fillStyle=hit.color;
 c.lineWidth=(hit.skill?3:2)*boost;
 c.beginPath();
 if(hit.support){
  const radius=hh*(.14+progress*.42)*boost;
  c.ellipse(x,hit.y*h-hh*.08,radius,radius*.28,0,0,Math.PI*2);
  c.stroke();
  for(let i=0;i<6;i++){
   const angle=i*Math.PI/3+progress;
   const px=x+Math.cos(angle)*radius,py=hit.y*h-hh*(.13+progress*.62)+Math.sin(angle)*radius*.25;
   c.fillRect(px,py,2,5);
  }
  return;
 }
 if(hit.melee){
  const angle=hit.side>0?0:Math.PI;
  c.arc(x,y,(15+progress*8)*boost,angle-2.4,angle+.9);
 }else c.ellipse(x,y,(8+progress*24)*boost,(5+progress*15)*boost,0,0,Math.PI*2);
 c.stroke();
 if(hit.crit){
  c.save();c.globalAlpha*=.55;c.beginPath();
  c.arc(x,y,22+progress*28,0,Math.PI*2);c.stroke();c.restore();
 }
 if(!hit.skill&&!hit.elemental)return;
 const shape=elementalShapes[hit.element];
 if(shape){
  c.save();c.translate(x,y);
  combatGlyph(c,shape,Math.max(12,hh*.19)*(1+progress)*boost,progress*.65);
  c.restore();
 }
 if(!hit.skill)return;
 c.font='bold 11px monospace';
 c.textAlign='center';
 c.fillText(hit.skill,x,y-47);
}
function drawProjectile(c,shot,w,h,hh,t){
 if(t<0||t*1000>shot.flight)return;
 const progress=t*1000/shot.flight;
 // Blend toward the displayed target in flight and land at the server's impact position.
 const follows=shot.encounter===state.activity?.encounter;
 const side=shot.incoming?'hero':'enemy';
 const tracking=follows&&!shot.confirmed?1-progress:0;
 const targetX=shot.toX+((visual[side]??shot.toX)-shot.toX)*tracking;
 const targetY=shot.toY+((visual[side+'Y']??shot.toY)-shot.toY)*tracking;
 const dx=w*(targetX-shot.x),dy=h*(targetY-shot.y);
 const x=shot.x+(targetX-shot.x)*progress,y=shot.y+(targetY-shot.y)*progress;
 shot.drawn={x,y};
 c.translate(w*x,h*y-hh*.43);
 c.rotate(Math.atan2(dy,dx));
 c.fillStyle=shot.color;
 if(shot.kind==='arrow'){
  c.fillStyle='#292623';c.fillRect(-25,-1,30,2);
  c.fillStyle='#bca17a';c.fillRect(-24,-1,28,1);
  c.fillStyle=shot.element==='poison'?'#b9d58c':'#d4d5ca';
  c.beginPath();c.moveTo(9,0);c.lineTo(1,-4);c.lineTo(3,0);c.lineTo(1,4);c.fill();
  c.fillStyle='#b5a58e';
  c.beginPath();c.moveTo(-17,0);c.lineTo(-28,-5);c.lineTo(-24,0);c.lineTo(-28,5);c.fill();
  return;
 }
 const element=shot.kind==='ice'||shot.kind==='fire'?shot.kind:shot.element;
 c.globalAlpha*=.68;
 for(let i=0;i<6;i++)c.fillRect(-10-i*5,Math.sin(t*8+i*2)*5,3,2);
 c.globalAlpha/=.68;
 c.beginPath();
 if(element==='ice'){
  c.moveTo(10,0);c.lineTo(0,-6);c.lineTo(-9,-3);c.lineTo(-10,3);c.lineTo(0,6);c.closePath();c.fill();
  c.fillStyle='#e1f6fc';c.beginPath();c.moveTo(10,0);c.lineTo(0,-5);c.lineTo(-3,0);c.fill();
 }else if(element==='fire'){
  c.fillStyle='#d76535';c.moveTo(9,0);c.lineTo(4,-6);c.lineTo(-4,-8);c.lineTo(-13,-4);
  c.lineTo(-7,0);c.lineTo(-15,5);c.lineTo(0,7);c.lineTo(7,4);c.fill();
  c.fillStyle='#ffce80';c.beginPath();c.arc(2,0,4,0,Math.PI*2);c.fill();
 }else if(element==='holy'){
  c.arc(0,0,6,0,Math.PI*2);c.fill();
  c.fillStyle='#fff0c5';c.fillRect(-8,-1,16,2);c.fillRect(-1,-8,2,16);
 }else{
  c.ellipse(0,0,7,5,0,0,Math.PI*2);c.fill();
  c.fillStyle='#e9dbef';c.beginPath();c.ellipse(2,0,4,2,0,0,Math.PI*2);c.fill();
 }

}
function breakPixels(kind,z,index,now){
 if(motion.matches)return;
 const sample=document.createElement('canvas');
 sample.width=96;sample.height=120;
 const ctx=sample.getContext('2d',{willReadFrequently:true});
 art.drawGatherNode(ctx,48,108,kind,z,index,1.45);
 const pixels=ctx.getImageData(0,0,96,108).data,parts=[];
 for(let y=0;y<108;y+=3)for(let x=0;x<96;x+=3){
  const i=(y*96+x)*4;
  if(pixels[i+3]>140)parts.push({
   x:x-48,y:y-108,color:'rgb('+pixels[i]+','+pixels[i+1]+','+pixels[i+2]+')',
   vx:(Math.random()-.5)*170,vy:-40-Math.random()*90
  });
 }
 fx=fx.filter(f=>!(f.parts||f.gatherLoot));
 fx.push({parts,index,at:now});
 const node=gatherFields[state?.activity?.z||0]?.find(n=>n.index===index);
 if(node){
  burstSparks(node.x,node.y-0.04,({mining:'#c9d4dc',wood:'#9bbb7a',herb:'#d7c48a'})[kind]||'#e8d4a8',now,14);
  fx.push({gatherLoot:{kind,z,fromX:node.x,fromY:node.y,toX:gatherHero?.x??node.x,toY:gatherHero?.y??node.y},at:now});
 }
 if(!motion.matches)addTrauma(.16);
}
function drawGatherProgress(c,px,py,actorH,progress,kind){
 const barH=Math.max(28,actorH*.42),barW=7;
 const x=px+Math.max(18,actorH*.28),y=py-actorH*.72;
 const tone=({mining:'#9eb6c8',wood:'#8fba72',herb:'#d2b56a'})[kind]||'#e2c48a';
 c.save();
 c.fillStyle='#050406cc';c.fillRect(x-2,y-2,barW+4,barH+4);
 c.strokeStyle='#6a5438';c.lineWidth=1;c.strokeRect(x-2,y-2,barW+4,barH+4);
 c.fillStyle='#1a1410';c.fillRect(x,y,barW,barH);
 const fill=clamp(progress,0,1)*barH;
 c.fillStyle=tone;c.fillRect(x,y+barH-fill,barW,fill);
 c.fillStyle='#fff4';c.fillRect(x,y+barH-fill,barW,Math.min(3,fill));
 c.restore();
}
function apply(s){if(!s){cityKeys.clear();cityNear=null;cityDest=null;cityRoute=[];cityClickNPC=null;projection=null;huntCamera=null;gatherHero=null;lastGatherFrame=0;gatherCycleSync=null;gatherStandSide=null;gatherStandNode=-1;seen='';cityPos={...citySpawn};cityFacingLeft=false;cityPeers=[];cityPeerVisual.clear();citySpeech.clear();cityEmote.clear();zoom61=cityZoom;state=previous=null;fx=[];combatQueue=[];heroAction=null;enemyAction=null;bossAction=null;heroStride=enemyStride=0;heroHitAt=-Infinity;defeated=null;levelEffect=null;minionVisual=[];trauma=0;shakeClock=0;hitStopUntil=0;enemyPop=null;knockNudge=0;if(raf)cancelAnimationFrame(raf);raf=0;return;}if(!state||state.cls!==s.cls||state.gender!==s.gender)for(const src of heroFrames(s.cls,s.gender))image(src);const now=performance.now(),a=s.activity,old=previous?.activity,oldRare=previous?.rareEvent,key=a?a.mode+':'+a.z+':'+(a.prof||''):'city';if(a){cityPeers=[];cityPeerVisual.clear();citySpeech.clear();cityEmote.clear();}if(key!==seen||a?.encounter!==old?.encounter){const areaChanged=key!==seen;seen=key;fx=[];combatQueue=[];heroAction=null;enemyAction=null;bossAction=null;enemyStride=0;heroHitAt=-Infinity;
 const keepHero=!areaChanged&&!motion.matches&&a?.enemy&&old?.enemy;
 if(!keepHero)heroStride=0;
 visual={
  hero:keepHero?visual.hero:a?.positions?.hero??.32,heroY:keepHero?visual.heroY:a?.positions?.heroY??.84,
  enemy:a?.positions?.enemy??.68,enemyY:a?.positions?.enemyY??.84,servant:a?.positions?.servant??.46
 };if(areaChanged){levelEffect=null;gatherHero=null;lastGatherFrame=0;gatherCycleSync=null;gatherStandSide=null;gatherStandNode=-1;previous=null;cityDest=null;cityRoute=[];cityClickNPC=null;minionVisual=[];cityKeys.clear();if(!a){cityPos={...citySpawn};cityFacingLeft=false;if(zoom61>cityZoom*1.05&&zoom61<=baseZoom*1.05)zoom61=cityZoom;}}}if(defeated?.next!==a?.encounter)defeated=null;
if(previous){const event=s.lastCombat;
 const offline=(s.analyzer||s.history?.[0])?.offlineSeconds||0;
 const priorOffline=(previous.analyzer||previous.history?.[0])?.offlineSeconds||0;
 if(s.level>previous.level&&!s.catchupSeconds&&!previous.catchupSeconds&&offline<=priorOffline&&!document.hidden){
  levelEffect={at:now,level:s.level};
  tone('level');
  if(!motion.matches){addTrauma(.28);burstSparks(.5,.42,'#f0d59c',now,18);}
 }
 const mechanic=a?.mechanicEvent;
 if(mechanic&&(a.encounter!==old?.encounter||mechanic.seq!==old?.mechanicEvent?.seq)){
  const retreat=mechanic.kind==='retreat',side=retreat?'hero':'enemy',p=a.positions;
  const label=mechanic.kind==='warning'?mechanic.name+' iminente'
   :mechanic.kind==='telegraph'?mechanic.name
   :mechanic.name;
  popup(label,retreat?'#8ccfa3':impactColors[mechanic.element]??'#f4cf79',now,p[side],p[side+'Y']??.84,true);
  if(mechanic.kind==='warning')tone('warn');
  else if(mechanic.kind==='telegraph')tone('telegraph');
  else if(mechanic.kind==='impact')tone('hurt');
  if(!motion.matches&&(mechanic.kind==='impact'||retreat)){
   bossAction={at:now,dx:p.hero-p.enemy,dy:(p.heroY??.84)-(p.enemyY??.84),profile:bossAttackMotion};
  }
  if(!motion.matches&&mechanic.kind==='impact'){
   const release=now+bossAttackMotion.duration*bossAttackMotion.peak;
   heroHitAt=release;
   const element=mechanic.element??'physical';
   fx.push({at:release,impact:{x:p.hero,y:p.heroY??.84,color:impactColors[element],element,elemental:true,side:Math.sign(p.hero-p.enemy)||1,melee:element==='physical'}});
  }
 }
 if(a?.phaseChanged!=null&&a.phaseChanged!==old?.phaseChanged){
  tone('phase');
  popup('Fase '+(a.phaseChanged+1),impactColors[a.mechanicEvent?.element]??'#f4cf79',now,.68,.28,true,{scale:1.2});
 }
 if(defeated&&event?.encounter===defeated.next&&event.seq!==previous.lastCombat?.seq)defeated=null;
 const fallen=s.lastDefeat;
 const packPromote=!!fallen?.packPromote;
 if(!motion.matches&&a?.enemy&&fallen&&s.kills===previous.kills+1&&fallen.encounter===old?.encounter
    &&(fallen.encounter!==a.encounter||packPromote)&&fallen.mode===a.mode&&fallen.zone===a.z
    &&(event?.encounter!==a.encounter||packPromote)){
  const side=Math.sign((fallen.positions.enemy??.68)-(fallen.positions.hero??.32))||1;
  defeated={
   next:a.encounter,at:now,boss:fallen.boss,index:fallen.index,positions:fallen.positions,
   finalSeq:fallen.finalHit?.seq,side,duration:fallen.boss?1480:(packPromote?820:1120)
  };
  tone(fallen.boss?'boss':'defeat');
  combatFeel(fallen.boss?'large':packPromote?'small':'medium',now,side);
  if(fallen.boss&&!motion.matches){addTrauma(.22);hitStop(now,120);}
  else if(packPromote&&!motion.matches)addTrauma(.12);
  burstSparks(fallen.positions.enemy,fallen.positions.enemyY??.84,fallen.boss?'#f4cf79':'#e8c98c',now,fallen.boss?28:packPromote?10:14);
  popup(fallen.boss?'Chefe abatido':packPromote?'Matilha · 1º abate':'Derrotado','#f0d59c',now,fallen.positions.enemy,(fallen.positions.enemyY??.84)-.06,true,{scale:fallen.boss?1.28:packPromote?1.05:1.15});
 }
 if(a?.enemy&&event&&event.seq!==previous.lastCombat?.seq){
  const current=(s.recentCombat||[event]).filter(hit=>hit.seq>(previous.lastCombat?.seq||0)&&hit.mode===a.mode&&hit.zone===a.z&&
   (hit.encounter===a.encounter||defeated&&hit.seq===fallen?.finalHit?.seq));
  const foreground=offline<=priorOffline&&!s.catchupSeconds&&!previous.catchupSeconds&&!document.hidden;
  const events=foreground?current:current.slice(-1);
  if(events.length)showCombat(events[0],s.cls,now,a.encounter);
  for(const [index,hit] of events.slice(1).entries())combatQueue.push({hit,at:now+170*(index+1)});
 }
const g=s.lastGather,pg=previous.lastGather;if(a?.mode==='gather'&&g&&g.kind===a.prof&&g.zone===a.z&&g.total!==(pg?.total??previous.prof[a.prof].total)){const count=g.amount??Math.max(1,s.prof[a.prof].total-previous.prof[a.prof].total);popup('+'+count+' '+({mining:'Minério',wood:'Madeira',herb:'Erva'}[g.kind]),colors[g.rarity]||colors[0],now);breakPixels(g.kind,g.zone,g.node??previous.prof[g.kind].total%18,now);tone(g.kind);if(s.gatherCycle)gatherCycleSync={at:now,interval:s.gatherCycle.interval,remaining:s.gatherCycle.remaining,paused:!!a.paused};}if(s.lastRune?.seq&&s.lastRune.seq!==previous.lastRune?.seq){popup('Runa encontrada!', '#caa0ef',now,.68,.26);tone('rare');}if(s.kills>previous.kills){popup('+'+(s.kills-previous.kills)+' abate(s)','#e8c98c',now,.68,.32);if(offline<=priorOffline&&!document.hidden&&!s.catchupSeconds)tone(fallen?.boss?'boss':'victory');}const loot=s.lastLoot,prevLoot=previous.lastLoot;if(loot?.seq&&loot.seq!==prevLoot?.seq&&offline<=priorOffline&&!document.hidden&&!s.catchupSeconds){if((loot.rarity||0)>=3)tone('craft-rare');else if((loot.rarity||0)>=2||loot.kind==='rune')tone('rare');else if(loot.slot||loot.kind==='potion')tone('ui');}}
if(s.rareEventName&&(s.rareEvent?.k!==oldRare?.k||s.rareEvent?.z!==oldRare?.z)){
 popup(s.rareEventName+' · Crônicas','#e9cc82',now,.5,.26);tone('rare');addTrauma(.2);
}
if(previous&&(s.analyzer?.deaths||0)>(previous.analyzer?.deaths||0)){tone('death');addTrauma(.55);}
if(previous&&!!previous.activity!==!!s.activity)tone('ui');
syncPendingProjectiles(a,old,s.cls,now);
previous=s;state=s;if(!raf)raf=requestAnimationFrame(frame);}
function drawLevelEffect(c,x,y,height,now){
 if(!levelEffect)return;
 const t=(now-levelEffect.at)/1450;
 if(t>=1){levelEffect=null;return;}
 const fade=Math.min(1,(1-t)*2.4);
 c.save();c.translate(x,y);c.globalAlpha=fade;
 if(!motion.matches){
  const aura=c.createRadialGradient(0,-height*.45,0,0,-height*.45,height*.75);
  aura.addColorStop(0,'#ffe08f50');aura.addColorStop(1,'#ffbb3e00');
  c.fillStyle=aura;c.fillRect(-height,-height*1.25,height*2,height*1.6);
  c.strokeStyle='#f8d786';c.lineWidth=2;c.beginPath();
  const radius=18+t*24;
  c.ellipse(0,-1,radius,radius*.28,0,0,Math.PI*2);c.stroke();
  c.fillStyle='#ffe8a0';
  for(let i=0;i<22;i++){
   const angle=i*2.399+t*1.1,u=(t+i*.037)%1;
   c.globalAlpha=fade*Math.sin(Math.PI*u);
   c.fillRect(Math.cos(angle)*(13+22*u),-height*(.12+1.03*u),2+i%3,2+i%3);
  }
 }
 c.globalAlpha=fade;c.textAlign='center';c.font='bold 15px system-ui';c.lineWidth=3;
 c.strokeStyle='#15100a';c.fillStyle='#ffe6a3';
 const label='Nível '+levelEffect.level;
 c.strokeText(label,0,-height-10);c.fillText(label,0,-height-10);
 c.restore();
}
function drawAtmosphere(c,w,h,d,now,mode,z){
 if(motion.matches)return;
 c.save();
 c.setTransform(d,0,0,d,0,0);
 if(mode==='city'||mode==='hunt'){
  c.fillStyle='rgba(14,20,39,'+((1-Math.cos(now/95000))*.045)+')';
  c.fillRect(0,0,w,h);
 }
 const rain=mode==='city'||[0,1,3,6].includes(z);
 const snow=z===4,ash=[2,7,8,9].includes(z);
 if(rain||snow||ash){
  c.globalAlpha=rain?.22:.36;
  c.strokeStyle=snow?'#d0e6ee':ash?'#ba8662':'#a9b6c7';
  c.fillStyle=c.strokeStyle;
  c.lineWidth=1;
  c.beginPath();
  for(let i=0;i<75;i++){
   const x=(i*173+now*(rain?.10:.025))%w,y=(i*113+now*(rain?.35:.055))%h;
   if(rain){c.moveTo(x,y);c.lineTo(x-5,y+16);}
   else c.fillRect(x,y,2,2);
  }
  if(rain)c.stroke();
 }
 c.restore();
}
function frame(now){raf=requestAnimationFrame(frame);const realDt=Math.min(64,Math.max(0,now-lastFrame));lastFrame=now;const frozen=now<hitStopUntil;const dt=frozen?realDt*.05:realDt;const el=canvas();if(!el||!state||el.closest('[hidden]'))return;const r=el.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1),W=Math.round(r.width*d),H=Math.round(r.height*d);if(!W||!H)return;if(el.width!==W||el.height!==H){el.width=W;el.height=H;}while(combatQueue.length&&combatQueue[0].at<=now){
 const {hit,at}=combatQueue.shift();
 if(now-at<500&&state.activity?.enemy)showCombat(hit,state.cls,now,state.activity.encounter);
}const c=el.getContext('2d');c.setTransform(d,0,0,d,0,0);const w=W/d,h=H/d,s=state,a=s.activity,z=a?.z||0,key=!a||a.mode==='train'?'city':['boss','dungeon','trial'].includes(a.mode)?'crypt'+z:'zone'+z,full=image('assets/maps/'+key+'.webp'),preview=image('assets/maps/'+key+'-mini.webp'),im=full?.complete&&full.naturalWidth?full:preview;const focus=a?.mode==='gather'?(gatherHero??{x:.5,y:.64}):a?{x:visual.hero,y:visual.heroY??.84}:cityPos;const hunt=a?.mode==='hunt';
const cityView=!a;
// City map must always cover the viewport: scale < 1 + ox clamp left a black letterbox strip.
const fixedScale=clamp(zoom61/(cityView?cityZoom:baseZoom),1,1.8);
let scale=Math.max(1,fixedScale),scaleY=scale*.62,panorama=.5;
let ox=clamp(w*.5-focus.x*w*scale,w*(1-scale),0);
let backgroundY=clamp(h*(.62-focus.y*scaleY-.33*scale),h*(1-scale),0),oy=backgroundY+h*.33*scale;
if(hunt){
 const width=clamp(w/(2.45*zoom61),440,1600),span=1600-width;
 const hero=focus.x*1600;
 const desired=clamp(hero-width*.45,0,span);
 const same=huntCamera?.zone===a.z&&huntCamera.w===w&&huntCamera.h===h&&huntCamera.width===width;
 const pan=same&&Math.abs(huntCamera.pan-desired)<=width*.8
  ?huntCamera.pan+(desired-huntCamera.pan)*(1-Math.exp(-realDt/84)):desired;
 panorama=span?pan/span:.5;
 huntCamera={zone:a.z,w,h,width,pan};
 scale=1600/width;
 scaleY=1200/(h*width/w);
 ox=-pan*w/width;
 oy=h*.73-(.84*1200+11)*w/width;
 backgroundY=0;
}else huntCamera=null;
projection={scale,scaleY,ox,oy,backgroundY,w,h};
if(trauma>0)trauma=Math.max(0,trauma-1.35*(realDt/1000));
knockNudge+=(0-knockNudge)*(1-Math.exp(-realDt/90));
shakeClock+=realDt/1000;
const shake=motion.matches?0:trauma*trauma;
const shakeX=9*shake*(.6*Math.sin(shakeClock*17)+.4*Math.sin(shakeClock*23.1));
const shakeY=6*shake*(.6*Math.sin(shakeClock*19.3+1.1)+.4*Math.sin(shakeClock*29.7));
c.fillStyle='#151719';c.fillRect(0,0,w,h);c.save();c.translate(shakeX+knockNudge*w*.35,shakeY);
if(hunt&&im?.complete&&im.naturalWidth){
 c.imageSmoothingEnabled=true;
 const iw=im.naturalWidth,ih=im.naturalHeight;
 c.drawImage(im,iw*.26*panorama,0,iw*.74,ih,0,0,w,h);
}
if(!hunt&&im?.complete&&im.naturalWidth){
 c.imageSmoothingEnabled=true;
 c.drawImage(im,ox,backgroundY,w*scale,h*scale);
}
c.save();c.translate(ox,oy);c.scale(scale,scaleY);drawAtmosphere(c,w,h,d,now,a?.mode??'city',z);const hh=hunt?125*w/1600:Math.min(h*.43,w*.19,150),y=h*.84,target=a?.positions||{hero:.32,enemy:.68,servant:.46};const blend=motion.matches?1:1-Math.exp(-dt/290);
const heroBeforeX=visual.hero,heroBeforeY=visual.heroY??.84;
const enemyBeforeX=visual.enemy,enemyBeforeY=visual.enemyY??.84;
for(const k of ['hero','enemy','servant'])visual[k]+=(target[k]-visual[k])*blend;for(const axis of ['heroY','enemyY']){visual[axis]??=.84;visual[axis]+=((target[axis]??.84)-visual[axis])*blend;}const x=w*visual.hero,heroY=h*visual.heroY,enemyY=h*visual.enemyY;
function shadow(x,y,h){c.fillStyle='#0008';c.beginPath();c.ellipse(x,y,Math.max(12,h*.24),Math.max(5,h*.06),0,0,Math.PI*2);c.fill();}
if(!a){const dt=Math.min(.06,Math.max(0,(now-lastCityFrame)/1000));lastCityFrame=now;const keys=cityKeys;let dx=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),dy=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));if(dx||dy){cityDest=null;cityRoute=[];cityClickNPC=null;}else if(cityDest){const waypoint=cityRoute[0];if(waypoint){dx=waypoint.x-cityPos.x;dy=waypoint.y-cityPos.y;}else cityDest=null;}const lastX=cityPos.x;const distance=Math.hypot(dx,dy);if(distance){const step=Math.min(.18*dt,distance),nx=cityPos.x+dx/distance*step,ny=cityPos.y+dy/distance*step;if(openSegment(cityPos,{x:nx,y:ny}))cityPos={x:nx,y:ny};else if(!cityDest){if(cityWalkable(nx,cityPos.y))cityPos.x=nx;if(cityWalkable(cityPos.x,ny))cityPos.y=ny;}}if(cityPos.x!==lastX)cityFacingLeft=cityPos.x<lastX;if(cityRoute[0]&&Math.hypot(cityRoute[0].x-cityPos.x,cityRoute[0].y-cityPos.y)<.001)cityRoute.shift();
 const actorH=cityActorHeight(w,h);
 const peerBlend=1-Math.exp(-dt/0.18);
 const peerActors=[];
 for(const peer of cityPeers){
  let vis=cityPeerVisual.get(peer.id);
  if(!vis){vis={x:peer.x,y:peer.y,facingLeft:peer.facingLeft,moving:false};cityPeerVisual.set(peer.id,vis);}
  const tx=peer.x,ty=peer.y;
  const beforeX=vis.x,beforeY=vis.y;
  vis.x+=(tx-vis.x)*peerBlend;vis.y+=(ty-vis.y)*peerBlend;
  const moved=Math.hypot((vis.x-beforeX)*800,(vis.y-beforeY)*600)>0.35;
  if(Math.abs(tx-beforeX)>0.0004)vis.facingLeft=tx<beforeX?true:tx>beforeX?false:vis.facingLeft;
  else vis.facingLeft=peer.facingLeft;
  vis.moving=moved||Math.hypot((tx-vis.x)*800,(ty-vis.y)*600)>1.2;
  peerActors.push({...peer,x:vis.x,y:vis.y,facingLeft:vis.facingLeft,moving:vis.moving,peer:true,npc:false});
for(const src of heroFrames(peer.cls,peer.gender))image(src);
  }
 pruneCitySpeech(now);
 const actors=cityNPC.map(n=>({...n,npc:true})).concat([{...cityPos,cls:s.cls,gender:s.gender,npc:false,self:true,name:s.name,title:s.activeTitle||null,pet:s.pet||null,aura:s.aura||null,facingLeft:cityFacingLeft,moving:!!distance}]).concat(peerActors).sort((a,b)=>a.y-b.y);
 for(const n of actors){
  const px=n.x*w,py=n.y*h;
  shadow(px,py,actorH);
  if(n.npc){
   draw(c,art.npcs[n.mode],px,py,actorH,false);
   drawCityNameplate(c,px,py,actorH,n.name,null,{subtitle:n.role,nameColor:'#f0d59c',subtitleColor:'#c3a36d'});
  }else{
   const walk=n.moving&&!motion.matches;
   if(n.aura)drawHeroAura(c,px,py,actorH,n.aura,now);
   draw(c,heroFrames(n.cls,n.gender)[walk?1+Math.floor(now/130)%2:0],px,py,actorH,!!n.facingLeft);
   if(n.pet)drawHeroPet(c,px,py,actorH,n.pet,!!n.facingLeft,now);
   drawCityNameplate(c,px,py,actorH,n.name,n.title,{guildTag:n.self?(state?.guild?.tag||null):n.guildTag});
   const bubble=citySpeech.get(n.name);
   if(bubble){
    bubble.hasTitle=!!n.title;
    if(!drawCitySpeechBubble(c,px,py,actorH,bubble,now))citySpeech.delete(n.name);
   }
   const emo=cityEmote.get(n.name);
   if(emo){
    emo.hasTitle=!!n.title;
    if(!drawCityEmote(c,px,py,actorH,emo,now))cityEmote.delete(n.name);
   }
  }
 }
 cityNear=cityNPC.map(n=>({n,d:Math.hypot((n.x-cityPos.x)*w,(n.y-cityPos.y)*h)})).sort((a,b)=>a.d-b.d).find(x=>x.d<=Math.max(35,actorH*.8))?.n||null;if(cityClickNPC&&cityNear===cityClickNPC){cityDest=null;cityRoute=[];cityClickNPC=null;interact();}c.restore();c.restore();return;}
if(a.mode!=='gather'){
 const heroTravel=Math.hypot(x-heroBeforeX*w,heroY-heroBeforeY*h);
 const enemyTravel=Math.hypot(visual.enemy*w-enemyBeforeX*w,enemyY-enemyBeforeY*h);
 const moving=!motion.matches&&heroTravel>dt*hh*.00008;
 const enemyMoving=!motion.matches&&enemyTravel>dt*hh*.00008;
 if(moving)heroStride+=heroTravel/(hh*.22);
 if(enemyMoving)enemyStride+=enemyTravel/(hh*.21);
 const action=motion.matches?null:heroAction;
 const progress=action?(now-action.at)/heroAttackMotion[action.kind].duration:1;
 const striking=progress>=0&&progress<1;
 const [advance,rise,angle,stretch]=striking?attackPose(heroAttackMotion[action.kind],progress):neutralAttackPose;
 const deathMs=defeated?.duration||1120;
 const falling=!motion.matches&&defeated&&now-defeated.at<deathMs;
 const facingTarget=falling?defeated.positions.enemy:visual.enemy;
 const enemyOnLeft=facingTarget===visual.hero?target.enemy<target.hero:facingTarget<visual.hero;
 const facing=!!a.enemy&&enemyOnLeft;
 const dx=(facing?-1:1)*hh*advance;
 const dy=striking&&action.kind==='melee'?clamp(action.vertical*h,-hh*.35,hh*.35)*advance:0;
 const heroGait=Math.min(1,heroTravel/Math.max(.001,dt*hh*.0018));
 const walk=moving&&!striking?Math.sin(heroStride*Math.PI)*heroGait:0;
 const breathing=!motion.matches&&a.enemy?Math.sin(now/245):0;
 const lift=hh*(rise+.035*Math.abs(walk));
 const peak=action?heroAttackMotion[action.kind].peak:0;
 const sprite=striking?(progress<peak*.65?0:progress<.79?3:0):moving?1+Math.floor(heroStride)%2:0;
 // Separação visual em melee: sprites largos se cruzam com gap lógico ~0.12.
 const spriteGapPx=a.enemy?Math.abs((visual.hero-visual.enemy)*w*scale):999;
 const meleePush=(!motion.matches&&a.enemy&&spriteGapPx<118)?(118-spriteGapPx)*.42:0;
 const pushSide=facing?-1:1;
 const heroDrawX=x+dx-pushSide*meleePush*.45;
 const enemyDrawPush=pushSide*meleePush*.55;
 shadow(heroDrawX,heroY+dy,hh);
 if(s.aura)drawHeroAura(c,heroDrawX,heroY+dy,hh,s.aura,now);
 draw(c,heroFrames(s.cls,s.gender)[sprite],heroDrawX,heroY+dy-lift,hh,facing,!motion.matches&&now>=heroHitAt&&now-heroHitAt<130,angle+walk*.035,stretch+breathing*.009*(1-heroGait));
 if(s.pet)drawHeroPet(c,heroDrawX,heroY+dy,hh,s.pet,facing,now);
 drawConditions(c,a.heroEffects,heroDrawX,heroY+dy,hh,now);
 if(a.enemy){
  drawCombatHealth(c,heroDrawX,heroY+dy,s.hp/s.stats.hp,'#83ac75');
  const close=spriteGapPx<105;
  drawActorNameplate(c,heroDrawX,heroY+dy,hh,s.name,s.activeTitle,{lift:close?12:0});
 }
 if(a?.enemy){const boss=a.mode==='boss'||a.mode==='trial'||a.mode==='dungeon'&&a.wave===4,eh=hh*(boss?1.30:.96),ex=w*visual.enemy+enemyDrawPush;if(falling){
 const p=defeated.positions,height=hh*(defeated.boss?1.30:.96);
 const fall=clamp((now-defeated.at)/deathMs,0,1);
 const hit=Math.min(1,fall*4.2);
 const settle=fall<.22?easeOutBack(fall/.22):1;
 const knock=defeated.side*(.028+.04*Math.min(1,fall*2.4))*(1-fall*.35);
 const px=w*(p.enemy+knock),py=h*(p.enemyY??.84);
 const squash=1+.22*(1-settle)-.32*Math.min(1,Math.max(0,(fall-.18)/.35));
 const stretch=.78+.22*settle+.28*Math.min(1,Math.max(0,(fall-.12)/.4));
 const tilt=(-.42*defeated.side)*Math.min(1,fall*2.1)*(1-Math.max(0,fall-.55)/.45);
 const sink=height*(.04*hit+.16*Math.max(0,fall-.35)/.65);
 c.save();
 c.globalAlpha=Math.max(0,1-Math.pow(Math.max(0,(fall-.42)/.58),1.35));
 shadow(px,py+sink*.2,height*(1.05-fall*.25));
 draw(c,defeated.boss?art.boss[z]:art.monsters[z]?.[defeated.index||0],px,py+sink,height*squash,
  monsterFlip(z,defeated.index,defeated.boss,p.hero>p.enemy),now-defeated.at<160,tilt,stretch);
 if(fall<.55){
  c.globalAlpha*=.55*(1-fall/.55);
  c.strokeStyle=defeated.boss?'#f4cf79':'#fff1cf';
  c.lineWidth=2;
  c.beginPath();
  c.ellipse(px,py-height*.35,height*(.18+fall*.55),height*(.08+fall*.2),0,0,Math.PI*2);
  c.stroke();
 }
 c.restore();
}else{
 let enemyX=ex,enemyFeet=enemyY,lean=0,stretch=1;
 const enemyGait=Math.min(1,enemyTravel/Math.max(.001,dt*hh*.0018));
 const gait=enemyMoving?Math.sin(enemyStride*Math.PI)*enemyGait:0;
 const enemyBreathing=!motion.matches?Math.sin(now/280+1.8)*(1-enemyGait):0;
 const enemyLift=Math.abs(gait)*eh*.045;
 let attackLift=0;
 const attack=bossAction&&now-bossAction.at<bossAttackMotion.duration?bossAction:enemyAction;
 if(!motion.matches&&attack&&now-attack.at<attack.profile.duration){
  const phase=clamp((now-attack.at)/attack.profile.duration,0,1);
  const [advance,rise,angle,scale]=attackPose(attack.profile,phase);
  const dx=w*attack.dx,dy=h*attack.dy;
  const distance=Math.hypot(dx,dy)||1;
  const step=eh*advance;
  enemyX+=dx/distance*step;enemyFeet+=dy/distance*step;
  lean=angle;
  stretch=scale;
  attackLift=eh*rise;
 }
 shadow(enemyX,enemyFeet,eh);
 if(a.warning){
  const pulse=motion.matches?.7:.68+.22*Math.sin(now/110);
  const col=impactColors[a.mechanicEvent?.element]??'#f4cf79';
  const ticks=Math.max(0,(a.telegraph??a.warningLeft)|0);
  c.save();
  c.globalAlpha=pulse;c.strokeStyle=col;c.lineWidth=2+ticks;
  c.beginPath();c.ellipse(enemyX,enemyFeet,eh*(.33+ticks*.04),eh*(.095+ticks*.02),0,0,Math.PI*2);c.stroke();
  if(ticks>0){
   c.globalAlpha=.92;c.fillStyle=col;c.font='800 '+Math.round(eh*.38)+'px system-ui';
   c.textAlign='center';c.textBaseline='middle';
   c.fillText(String(ticks),enemyX,enemyFeet-eh*.72);
   c.font='600 11px system-ui';c.fillStyle='#f4e6c0';
   c.fillText(a.warning,enemyX,enemyFeet-eh*.92);
  }
  c.restore();
 }
 let popStretch=0;
 if(enemyPop&&!motion.matches){
  const age=(now-enemyPop.at)/180;
  if(age>=1)enemyPop=null;
  else{
   const k=easeOutBack(clamp(age,0,1));
   stretch*=enemyPop.sy+(1-enemyPop.sy)*k;
   popStretch=(enemyPop.sx-1)*(1-k);
  }
 }
 if(boss&&!motion.matches){
  const pulse=.55+.45*Math.sin(now/420+z);
  const hues=['#6a9840','#c9b896','#f0a040','#4a7040','#9ad4f0','#e8dcc0','#b0a090','#ff8c28','#b478ff','#9570ff'];
  const g=c.createRadialGradient(enemyX,enemyFeet-eh*.55,eh*.08,enemyX,enemyFeet-eh*.5,eh*(.85+pulse*.12));
  g.addColorStop(0,(hues[z]||'#efb45a')+'66');
  g.addColorStop(.55,(hues[z]||'#efb45a')+'18');
  g.addColorStop(1,'#0000');
  c.fillStyle=g;c.beginPath();c.ellipse(enemyX,enemyFeet-eh*.42,eh*(.72+pulse*.08),eh*(.92+pulse*.06),0,0,Math.PI*2);c.fill();
  c.save();c.strokeStyle=(hues[z]||'#efb45a')+'55';c.lineWidth=1.5;c.setLineDash([3,5]);c.lineDashOffset=-now/80;
  c.beginPath();c.ellipse(enemyX,enemyFeet-eh*.45,eh*.78,eh*.98,0,0,Math.PI*2);c.stroke();c.restore();
 }
 draw(c,boss?art.boss[z]:art.monsters[z]?.[a.index||0],enemyX,enemyFeet-enemyLift-attackLift,eh*(1+popStretch*.08),monsterFlip(z,a.index||0,boss,enemyOnLeft),!motion.matches&&now>=flash&&now-flash<130,lean+gait*.045,stretch-gait*.055+enemyBreathing*.014,s.enemyAppearance?.affixes?.length?titleColors[s.enemyAppearance.rarity]:null);
 drawConditions(c,a.effects,enemyX,enemyFeet,eh,now);
 drawCombatHealth(c,enemyX,enemyFeet,a.enemyHp/a.enemy.hp,'#ac4b47');
 const appearance=s.enemyAppearance,color=appearance?.affixes?.length?titleColors[appearance.rarity]:'#e4d6bd';
 const rank=a.mode==='trial'?'Provação':boss?'Chefe':a.mode==='dungeon'?'Elite':a.pack?'Matilha':null;
 drawActorNameplate(c,enemyX,enemyFeet,eh,appearance?.name||a.enemy.name,null,{
  nameColor:color,subtitle:rank,subtitleColor:'#edb477',subtitleFont:'600 10px system-ui'
 });
 if(a.pack&&a.packHp>0){
  const px=enemyX+eh*.55,py=enemyFeet+eh*.04,ph=eh*.72;
  const packSrc=art.monsters[z]?.[a.packIndex??((a.index||0)+1)%5]||art.monsters[z]?.[0];
  shadow(px,py,ph);
  draw(c,packSrc,px,py,ph,monsterFlip(z,a.packIndex||0,false,true),false,0,1);
  drawCombatHealth(c,px,py,a.packHp/Math.max(1,a.pack.hp),'#b86a3a');
  drawActorNameplate(c,px,py,ph,a.pack.name,null,{nameColor:'#e8c9a0',nameFont:'600 10px system-ui',gap:4});
 }
 if(a.bossAdds?.length){
  for(const [i,add] of a.bossAdds.entries()){
   if(add.hp<=0)continue;
   const ax=enemyX+eh*(.42+.28*i),ay=enemyFeet+eh*.08,ah=eh*.55;
   const src=art.monsters[z]?.[((a.index||0)+1+i)%5]||art.monsters[z]?.[0];
   shadow(ax,ay,ah);
   draw(c,src,ax,ay,ah,true,false,0,1);
   drawCombatHealth(c,ax,ay,add.hp/Math.max(1,add.maxHp||add.hp),'#9a5a3a');
   drawActorNameplate(c,ax,ay,ah,add.name,null,{nameColor:'#d8b892',nameFont:'600 9px system-ui',gap:3});
  }
 }
}minionVisual.length=Math.min(minionVisual.length,(s.minions||[]).length);if(s.cls==='necro')for(const [i,m] of (s.minions||[]).entries()){const slot=minionVisual[i]??={x:m.x,y:m.y??0},step=motion.matches?1:1-Math.exp(-dt/172);slot.x+=(m.x-slot.x)*step;slot.y+=((m.y??0)-slot.y)*step;const mx=w*slot.x,my=enemyY+h*slot.y;const roleScale=({bone:.46,sentinel:.58,archer:.5,herald:.48})[m.role]||.48;const mh=Math.min(hh*roleScale,eh*.62);const minionSrc=({bone:art.monsters[0]?.[1],sentinel:art.monsters[3]?.[0],archer:art.monsters[1]?.[2],herald:art.monsters[5]?.[1]})[m.role]||art.monsters[0]?.[0];shadow(mx,my,mh);c.save();if(m.role!=='bone')c.filter=({sentinel:'saturate(.45) brightness(1.12)',archer:'sepia(.35) hue-rotate(65deg)',herald:'sepia(.6) hue-rotate(220deg)'})[m.role]||'none';draw(c,minionSrc,mx,my,mh,monsterFlip(1,0,false,mx>w*visual.enemy));c.restore();drawActorNameplate(c,mx,my,mh,({bone:'Servo',sentinel:'Sentinela',archer:'Arqueiro',herald:'Arauto'})[m.role]||'Servo',null,{nameColor:'#d4e1d2',nameFont:'600 10px system-ui',gap:4});} }}
if(a.mode==='gather'){
 const field=gatherFields[z]||[],active=s.prof[a.prof].total%18,targetNode=field.find(node=>node.index===active);
 if(!targetNode){c.restore();c.restore();return;}
 const matSrc=art.materialSrc?.(a.prof,z);if(matSrc)image(matSrc);
 const scale=hh/88,burst=fx.find(f=>f.parts),gatherH=hh*1.12;
 const top=Math.round((gatherFloors[z]-.33)*600/.62-11);
 gatherHero??={x:400/800,y:Math.max(300,top)/600};
 const dt=Math.min(50,Math.max(0,now-(lastGatherFrame||now)));
 lastGatherFrame=now;
 if(s.gatherCycle){
  const gc=s.gatherCycle;
  if(!gatherCycleSync||gatherCycleSync.interval!==gc.interval||Math.abs(gatherCycleSync.remaining-gc.remaining)>.35||!!a.paused!==!!gatherCycleSync.paused)
   gatherCycleSync={at:now,interval:gc.interval,remaining:gc.remaining,paused:!!a.paused};
 }
 const stand=gatherStandPoint(targetNode,gatherHero,z);
 const dx=stand.x-gatherHero.x,dy=stand.y-gatherHero.y;
 const distance=Math.hypot(dx*800,dy*600);
 const moving=distance>2;
 const step=a.paused?0:!moving||motion.matches?1:Math.min(1,dt*.19/distance);
 gatherHero.x+=dx*step;
 gatherHero.y+=dy*step;
 const faceLeft=targetNode.x<gatherHero.x;
 const actors=[...field,gatherHero].sort((a,b)=>a.y-b.y);
 for(const node of actors){
  const px=node.x*w,py=node.y*h;
  if(node===gatherHero){
   shadow(px,py,gatherH);
   draw(c,heroFrames(s.cls,s.gender)[moving&&!a.paused&&!motion.matches?1+Math.floor(now/130)%2:0],px,py,gatherH,faceLeft);
   if(!moving&&!a.paused&&gatherCycleSync){
    const rem=Math.max(0,gatherCycleSync.remaining-((now-gatherCycleSync.at)/1000));
    const progress=1-rem/Math.max(.001,gatherCycleSync.interval);
    drawGatherProgress(c,px,py,gatherH,progress,a.prof);
   }
   continue;
  }
  const opacity=burst?.index===node.index?clamp((now-burst.at-750)/400,0,1):1;
  if(!opacity)continue;
  c.save();
  c.globalAlpha=opacity;
  art.drawGatherNode(c,px,py,a.prof,z,node.index,scale);
  if(node.index===active){
   c.strokeStyle='#e9dca3';
   c.lineWidth=1.8;
   c.beginPath();
   c.ellipse(px,py,32*scale,9*scale,0,0,Math.PI*2);
   c.stroke();
  }
  c.restore();
 }
}
if(a.mode!=='gather')drawLevelEffect(c,x,heroY,hh,now);
fx=fx.filter(f=>now-f.at<(f.gatherLoot?900:f.projectile?.flight??(f.sparks?700:1250)));for(const f of fx){const t=(now-f.at)/1000;if(t<0)continue;c.save();c.globalAlpha=Math.max(0,1-t/(f.gatherLoot?.9:f.sparks?.7:1.25));if(f.gatherLoot){const g=f.gatherLoot,u=Math.min(1,t/.9),ease=1-Math.pow(1-u,2.4);const lx=w*(g.fromX+(g.toX-g.fromX)*ease),ly=h*(g.fromY+(g.toY-g.fromY)*ease)-28*(1-Math.abs(u-.45)*1.4);const src=art.materialSrc?.(g.kind,g.z);if(src)draw(c,src,lx,ly,Math.max(22,hh*.28*(1.15-u*.35)));else{c.fillStyle='#e8d4a8';c.beginPath();c.arc(lx,ly-10,6,0,Math.PI*2);c.fill();}}else if(f.parts){const node=gatherFields[z]?.find(n=>n.index===f.index);if(node){const scale=hh/88;for(const p of f.parts){c.fillStyle=p.color;c.fillRect(node.x*w+p.x*scale+p.vx*t,node.y*h+p.y*scale+p.vy*t+100*t*t,4*scale,4*scale);}}}else if(f.sparks){for(const p of f.sparks){c.fillStyle=p.color;c.fillRect(w*p.x+p.vx*t*hh,h*p.y-hh*.4+p.vy*t*hh+40*t*t,3,3);}}else if(f.projectile){drawProjectile(c,f.projectile,w,h,hh,t);}else if(f.impact){if(!f.played){f.played=true;if(!f.impact.support)tone(f.impact.crit?'crit':f.impact.skill||f.impact.element&&f.impact.element!=='physical'||f.impact.proc?'skill':'hit');}drawImpact(c,f.impact,w,h,hh,t);}else if(f.text){const rise=t*(f.crit?48:32);const pop=easeOutBack(Math.min(1,t/.18));const boost=((f.scale||1)-.85)*pop*.55*(1-Math.min(1,t/.55));const labelX=w*(f.x+(f.drift||0)*Math.min(1,t*1.4));const labelY=h*f.y-(f.actor?hh*.82:0)-rise;c.translate(labelX,labelY);c.scale(1+boost,1+boost);c.font=(f.crit?'bold 22px':'bold 17px')+' system-ui';c.textAlign='center';c.lineWidth=f.crit?5:4;c.strokeStyle='#08080b';c.strokeText(f.text,0,0);c.fillStyle=f.color;c.fillText(f.text,0,0);}c.restore();}c.restore();c.restore();}
function mini(){}
function syncSoundButton(){
 const button=document.getElementById('sound52');
 if(!button)return;
 const on=sound||soundWanted;
 button.textContent=on?'Som ligado':'Som desligado';
 button.setAttribute('aria-pressed',String(on));
}
function persistSoundWanted(){
 try{localStorage.setItem('nethar-audio-enabled',soundWanted?'1':'0');}catch{}
}
function startSound(){
 if(sound){
  if(audio?.state==='suspended')audio.resume().then(()=>{if(sound)playMusicBar();}).catch(()=>{});
  return;
 }
 sound=true;
 try{
  if(!audio){
   const Context=window.AudioContext||window.webkitAudioContext;
   audio=new Context();
   audioMix=audio.createGain();
   audioMix.connect(audio.destination);
   audioEffects=audio.createGain();
   audioEffects.connect(audioMix);
   audioMusic=audio.createGain();
   audioMusic.connect(audioMix);
   applyBusGains(audio.currentTime);
  }
  audioMix.gain.setTargetAtTime(.8,audio.currentTime,.02);
  audio.resume().then(()=>{if(sound)playMusicBar();}).catch(()=>{sound=false;syncSoundButton();});
  clearInterval(musicTimer);
  musicTimer=setInterval(playMusicBar,4000);
 }catch{sound=false;}
 syncSoundButton();
}
function stopSound(){
 sound=false;
 clearInterval(musicTimer);
 musicTimer=null;
 audioMix?.gain.setTargetAtTime(.0001,audio.currentTime,.02);
 syncSoundButton();
}
function toggle(){
 soundWanted=!soundWanted;
 persistSoundWanted();
 if(soundWanted)startSound();
 else stopSound();
}
function unlockSound(){
 if(!soundWanted)return;
 startSound();
}
['pointerdown','keydown','touchstart'].forEach(type=>{
 document.addEventListener(type,unlockSound,{passive:true});
});
queueMicrotask(syncSoundButton);
function interact(){if(!state||state.activity||!cityNear)return;window.eldoria61CityService?.(cityNear.mode);}
const blocked=()=>!state||state.activity||document.querySelector('dialog[open]')||document.querySelector('#window53.floating53:not([hidden])');document.addEventListener('keydown',e=>{if(blocked()||e.target.closest?.('input,select,textarea,button,[contenteditable]'))return;const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){e.preventDefault();cityKeys.add(k);}else if(k==='e'){e.preventDefault();interact();}});document.addEventListener('keyup',e=>cityKeys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>cityKeys.clear());document.addEventListener('visibilitychange',()=>{cityKeys.clear();if(document.hidden)levelEffect=null;});canvas()?.addEventListener('click',e=>{if(blocked()||!projection)return;const r=canvas().getBoundingClientRect(),p=projection,x=((e.clientX-r.left)/r.width*p.w-p.ox)/(p.w*p.scale),y=((e.clientY-r.top)/r.height*p.h-p.oy)/(p.h*p.scaleY),actorH=cityActorHeight(p.w,p.h);cityClickNPC=cityNPC.filter(n=>Math.abs((x-n.x)*p.w)<actorH*.32&&(y-n.y)*p.h*p.scaleY>=-actorH*p.scale&&(y-n.y)*p.h*p.scaleY<actorH*p.scale*.20).sort((a,b)=>Math.abs(x-a.x)-Math.abs(x-b.x)||b.y-a.y)[0]||null;const clicked=cityClickNPC?{x:cityClickNPC.x,y:cityClickNPC.y+.04}:{x,y};cityDest=cityWalkable(clicked.x,clicked.y)?clicked:nearestCityNode(clicked);cityRoute=cityDest?routeCity(cityPos,cityDest):[];canvas().focus({preventScroll:true});});
window.eldoria52Scene={apply,toggle,interact,cue,setMotionMode,motionMode:()=>motionMode,setVolume,volume:channel=>volumes[channel],zoom:delta=>{zoom61=clamp(zoom61+delta,cityZoom,1);},view:()=>projection?{...projection}:null,setCityPeers,citySnapshot,showCitySpeech,showCityEmote,cityEmotes:()=>CITY_EMOTE_CATALOG};
})();
