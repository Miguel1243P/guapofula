/* main — práctica local (Etapas 2–5; en el juego online lo sustituye net/OnlineClient.js): ring + combate 1vs1 + objetos + ESPECTADORES con personaje (fuera del ring, gestos, reacciones, lanzamientos desde su posición). Sin red todavía (Etapa 6):
   el jugador controla al espectador 'Tú' (modo P) y el resto son jugadores SIMULADOS de prueba que hacen las mismas peticiones que haría un cliente real. */
window.startLocal=()=>{
const T=THREE,$=id=>document.getElementById(id),hud=$('hud');
const fail=m=>{hud.style.display='block';hud.textContent='ERROR\n'+m;console.error('[streetfight]',m)};
if(!window.THREE)return fail('No se pudo cargar Three.js r128 (¿sin internet?).');
if(typeof T.GLTFLoader!=='function')return fail('No se pudo cargar GLTFLoader de Three.js r128.');
if(!window.GLB_B64||!window.GaitCore||!window.ArenaSystem||!window.Fighter||!window.CombatSystem||!window.CombatPose||!window.ObjectSystem||!window.InventorySystem||!window.ObjectView||!window.SpectatorSystem||!window.SpectatorPose||!window.SpectatorSelfTest||!window.OBJECT_DATA||!window.GAME_DATA)return fail('Faltan archivos de src/ o assets/.');
const CFG={walk:1.4,run:3.6,backPenalty:.55,minDist:.7},CS=CombatSystem;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),damp=(k,dt)=>1-Math.exp(-k*dt),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const R=new T.WebGLRenderer({canvas:$('c'),antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,2));R.outputEncoding=T.sRGBEncoding;
const S=new T.Scene();S.background=new T.Color(0x20283a);S.fog=new T.Fog(0x20283a,22,60);
const cam=new T.PerspectiveCamera(50,1,.1,200);
S.add(new T.HemisphereLight(0xdfe8ff,0x4a4438,.95));const sun=new T.DirectionalLight(0xfff0d8,.8);sun.position.set(6,12,5);S.add(sun);
const resize=()=>{R.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()};addEventListener('resize',resize);resize();
const arena=ArenaSystem.create();buildArenaView(T,S,arena);
/* ---------- objetos (Etapa 4): datos -> lógica -> vista. El 'espectador' es simulado hasta la Etapa 5 (personajes) y 6 (red, donde el servidor valida cada petición) ---------- */
const OD=window.OBJECT_DATA,GD=window.GAME_DATA;CS.setCatalog(OD);Object.assign(CS.CFG,GD.combat);
const world=new ObjectSystem.ObjectWorld({catalog:OD,config:GD,arena}),invs=new InventorySystem.Inventories(OD.items,GD.spectator);
const wv=new ObjectView.WorldView(T,S,OD.items,GD.world);ObjectView.buildProps(T,S,OD.props,GD.scenery.props);
let dress=[],tgt=0;const TG=['J1','J2','Centro'],fr=()=>F.map((f,i)=>({x:f.x,z:f.z,yaw:f.yaw,c:C[i]}));
function loadChar(){return new Promise((ok,ko)=>{const raw=atob(window.GLB_B64);if(raw.slice(0,4)!=='glTF')return ko(new Error('GLB inválido'));
  new T.GLTFLoader().parse(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer,'',g=>ok(g.scene),ko)})}
const TINT=[0xffc8c8,0xc8d4ff],COL=[0xff4d4d,0x4d7dff],F=[];let C=[],match=null;

/* ---------- entrada ---------- */
const keys={},J={id:null,ox:0,oy:0,x:0,y:0},CM={yaw:Math.PI,off:0,drag:null},st={run:false,bot:false};let w1=[0,0],shake=0;
const act=(i,c)=>{if(st.spec&&i===0)return;if(C[i])C[i].press(c,i?w2[0]:w1[0],i?w2[1]:w1[1])},blk=(i,v)=>{if(st.spec&&i===0)return;if(C[i])C[i].blockHeld=v};let w2=[0,0];
addEventListener('keydown',e=>{if(e.repeat)return;const k=e.key.toLowerCase();keys[k]=true;
  if(k==='p')setMode(!st.spec);if(st.spec){const m={j:'cheer',k:'boo',l:'taunt',i:'clap',u:'point',o:'shout',h:'highfive'}[k];if(m)doAct(m)}
  if(k==='r')rematch();if(k==='t')runSelfTest();if(k==='b')toggleBot();
  if(k==='j')act(0,'punch');if(k==='k')act(0,'kick');if(k==='i'||k===' ')act(0,'dodge');if(k==='l')blk(0,true);
  if(!st.bot){if(k==='7')act(1,'punch');if(k==='8')act(1,'kick');if(k==='0')act(1,'dodge');if(k==='9')blk(1,true);if(k==='4')doObj(1,'pickup');if(k==='5')doObj(1,'swap');if(k==='6')doObj(1,'drop')}
  if(k==='e')doObj(0,'pickup');if(k==='q')doObj(0,'swap');if(k==='g')doObj(0,'drop');
  const th={z:'barro',x:'trapo',c:'botella',v:'cono'}[k];if(th)doThrow(th);if(k==='y'){tgt=(tgt+1)%3;$('tgt').textContent=TG[tgt]}
  if(k.startsWith('arrow')||k===' ')e.preventDefault()});
addEventListener('keyup',e=>{const k=e.key.toLowerCase();keys[k]=false;if(k==='l')blk(0,false);if(k==='9')blk(1,false)});
const hold=(id,on,off)=>{const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();b.classList.add('on');on()});for(const ev of['pointerup','pointercancel','pointerleave'])b.addEventListener(ev,()=>{if(b.classList.contains('on')){b.classList.remove('on');off&&off()}})};
for(const b of document.querySelectorAll('#spa button[data-a]'))b.addEventListener('pointerdown',e=>{e.preventDefault();doAct(b.dataset.a)});
$('bM').onclick=()=>setMode(!st.spec);
hold('ae',()=>doObj(0,'pickup'));hold('aq',()=>doObj(0,'swap'));hold('ag',()=>doObj(0,'drop'));
for(const b of document.querySelectorAll('#sp button[data-i]'))b.addEventListener('pointerdown',e=>{e.preventDefault();doThrow(b.dataset.i)});
$('stg').addEventListener('pointerdown',e=>{e.preventDefault();tgt=(tgt+1)%3;$('tgt').textContent=TG[tgt]});
hold('ap',()=>act(0,'punch'));hold('ak',()=>act(0,'kick'));hold('ad',()=>act(0,'dodge'));hold('ab',()=>blk(0,true),()=>blk(0,false));
const jb=$('jb'),jk=$('jk');
addEventListener('touchstart',e=>{for(const t of e.changedTouches){if(t.target.tagName==='BUTTON')continue;
  if(t.clientX<innerWidth/2&&J.id===null){J.id=t.identifier;J.ox=t.clientX;J.oy=t.clientY;jb.style.cssText=`display:block;left:${J.ox}px;top:${J.oy}px`}
  else if(CM.drag===null){CM.drag={id:t.identifier,x:t.clientX}}}},{passive:true});
addEventListener('touchmove',e=>{for(const t of e.changedTouches){if(t.identifier===J.id){let dx=t.clientX-J.ox,dy=t.clientY-J.oy;const l=Math.hypot(dx,dy),m=45;if(l>m){dx*=m/l;dy*=m/l}J.x=dx/m;J.y=-dy/m;jk.style.transform=`translate(${dx}px,${dy}px)`}
  else if(CM.drag&&t.identifier===CM.drag.id){CM.off-=(t.clientX-CM.drag.x)*.008;CM.drag.x=t.clientX}}},{passive:true});
const tend=e=>{for(const t of e.changedTouches){if(t.identifier===J.id){J.id=null;J.x=J.y=0;jb.style.display='none';jk.style.transform=''}if(CM.drag&&t.identifier===CM.drag.id)CM.drag=null}};
addEventListener('touchend',tend);addEventListener('touchcancel',tend);
let md=false,mx=0;addEventListener('mousedown',e=>{if(e.target.tagName!=='BUTTON'){md=true;mx=e.clientX}});addEventListener('mouseup',()=>md=false);
addEventListener('mousemove',e=>{if(md){CM.off-=(e.clientX-mx)*.006;mx=e.clientX}});
$('bR').onclick=()=>{st.run=!st.run;$('bR').classList.toggle('on',st.run)};$('bB').onclick=toggleBot;$('bX').onclick=()=>rematch();$('bT').onclick=()=>runSelfTest();$('rm').onclick=()=>rematch();
function toggleBot(){st.bot=!st.bot;$('bB').textContent='J2: '+(st.bot?'Bot':'Manual');$('bB').classList.toggle('on',st.bot)}
if(matchMedia('(pointer:coarse)').matches)toggleBot();

function camBasis(){const f=[-Math.sin(CM.yaw),-Math.cos(CM.yaw)];return{fx:f[0],fz:f[1],rx:-f[1],rz:f[0]}}
function wantFromAxes(ix,iy,run,fi){const il=Math.hypot(ix,iy);if(il>1){ix/=il;iy/=il}const c=camBasis(),sp=(run?CFG.run:CFG.walk)*Math.min(1,il)*C[fi].speedScale();
  let wx=(c.fx*iy+c.rx*ix)*sp,wz=(c.fz*iy+c.rz*ix)*sp;const w=Math.hypot(wx,wz);
  if(w>0){const fw=F[fi].facing,bf=(wx*Math.sin(fw)+wz*Math.cos(fw))/w,k=1-CFG.backPenalty*clamp(-bf,0,1);wx*=k;wz*=k}return[wx,wz]}

/* ---------- bot (J2): se acerca, rodea, ataca en combos cortos, a veces bloquea o esquiva con retraso de reacción ---------- */
const mkBot=()=>({cd:1,rt:0,roll:0,sd:1,sdT:0,q:[]}),bots=[mkBot(),mkBot()],bot=bots[1];
function botWant(dt,i=1){const me=C[i],op=C[1-i],bot=bots[i];me.blockHeld=false;if(match.phase!=='fight')return[0,0];
  const dx=op.body.x-me.body.x,dz=op.body.z-me.body.z,d=Math.hypot(dx,dz)||1,ux=dx/d,uz=dz/d;bot.cd-=dt;
  for(const e of bot.q){e.t-=dt;if(e.t<=0&&me.canAct()){me.press(e.c);e.done=true}}bot.q=bot.q.filter(e=>!e.done);
  if(op.state==='attack'&&op.phase!=='recovery'&&d<1.9){bot.rt+=dt;if(bot.rt>.22){if(bot.roll===0)bot.roll=Math.random();
    if(bot.roll<.3){if(me.dodgeCd<=0&&me.canAct()){me.press('dodge',-uz*bot.sd,ux*bot.sd);bot.roll=2}}else if(bot.roll<.75)me.blockHeld=true}}else{bot.rt=0;bot.roll=0}
  bot.sdT-=dt;if(bot.sdT<=0){bot.sdT=1+Math.random()*1.5;bot.sd=Math.random()<.5?1:-1}
  const sc=me.speedScale();let wx=0,wz=0;
  if(d>1.35){const sp=(d>3?CFG.run:CFG.walk)*sc;wx=ux*sp;wz=uz*sp}else if(d<.9){wx=-ux*CFG.walk*.6*sc;wz=-uz*CFG.walk*.6*sc}else{wx=-uz*bot.sd*CFG.walk*.5*sc;wz=ux*bot.sd*CFG.walk*.5*sc}
  if(!me.item&&d>1.8){let best=null,bd=4.2;for(const o of world.objs.values()){if(o.state==='ground'&&!o.outside&&o.pickAt<=world.time&&OD.items[o.item].melee){const q=Math.hypot(o.x-me.body.x,o.z-me.body.z);if(q<bd){bd=q;best=o}}}
    if(best){const ox=best.x-me.body.x,oz=best.z-me.body.z,l=Math.hypot(ox,oz)||1;wx=ox/l*CFG.walk*sc;wz=oz/l*CFG.walk*sc;if(bd<.8&&me.canPickup())world.pickup(fr()[i])}}
  if(d<1.5&&bot.cd<=0&&me.canAct()){const r=Math.random();bot.cd=.6+Math.random()*1.1;
    if(r<.55){me.press('punch');if(Math.random()<.5)bot.q.push({t:.3,c:'punch'});if(Math.random()<.2)bot.q.push({t:.65,c:'kick'})}else if(r<.8)me.press('kick')}
  return[wx,wz]}

/* ---------- objetos: acciones de combatientes y lanzamiento del espectador simulado ---------- */
let toastT=0;const toast=t=>{if(!t)return;const e=$('toast');e.textContent=t;e.style.display='block';toastT=1.6};
function doObj(i,what){if(match.phase!=='fight'||C[i].disabled)return;const r=world[what](fr()[i]);if(!r.ok)toast('J'+(i+1)+': '+r.reason)}
/* ---------- espectadores (Etapa 5) ---------- */
const SPN=['Tú','Rita','Beto','Nico','Lola','Omar'],specs=new SpectatorSystem.Spectators({config:GD,arena,props:OD.props}),SF=new Map(),SB=new Map(),BUB=new Map(),human='s1',pv=new T.Vector3(),simCfg={act:true,throw:true};
const conS=(x,z)=>{const c=arena.constrainSpectator(x,z);return{x:c.x,z:c.z,hit:c.hit}};
function addSpectator(id,name,model,sim,idx){const j=specs.join(id,name,{sim});if(!j.ok)return null;const sp=j.spec;invs.give(id);
  const f=new Fighter(T,model,10+idx,sp.tint);S.add(f.rig);f.reset(sp.x,sp.z,sp.yaw);SF.set(id,f);SB.set(id,{wp:null,wpT:0,actT:2+Math.random()*3,thT:6+Math.random()*6});
  const d=new T.Mesh(new T.RingGeometry(.3,.38,16),new T.MeshBasicMaterial({color:sp.tint,side:T.DoubleSide}));d.rotation.x=-Math.PI/2;d.position.y=.03;f.rig.add(d);
  const e=document.createElement('div');e.className='bb';const em=document.createElement('span');em.className='em';const nm=document.createElement('span');nm.textContent=(sim?'':'▶ ')+name;e.appendChild(em);e.appendChild(nm);e._em=em;$('bub').appendChild(e);BUB.set(id,e);return sp}
function specWant(ix,iy,run){const il=Math.hypot(ix,iy);if(il>1){ix/=il;iy/=il}const c=camBasis(),sp=(run?3.4:1.5)*Math.min(1,il);return[(c.fx*iy+c.rx*ix)*sp,(c.fz*iy+c.rz*ix)*sp]}
function throwFrom(id,item,ti){if(match.phase!=='fight')return{ok:false,reason:'no hay combate'};const s=specs.get(id);let aim={x:0,z:0,y:.1};
  if(ti<2){const f=F[ti];aim={x:f.x+f.vx*.4,z:f.z+f.vz*.4}} // apunta un poco por delante de su movimiento
  return world.requestThrow(s,invs.get(id),item,aim,.75)}
function doThrow(item){const r=throwFrom(human,item,tgt);if(!r.ok)toast('Espectador: '+r.reason)}
function doAct(name){let tg=null;if(name==='highfive'){let bd=9;const me=specs.get(human);for(const o of specs.list())if(o!==me){const d=Math.hypot(o.x-me.x,o.z-me.z);if(d<bd){bd=d;tg=o.id}}}const r=specs.requestAction(human,name,tg);if(!r.ok)toast(r.reason)}
function setMode(v){st.spec=!!v;document.body.classList.toggle('spec',st.spec);$('bM').textContent='Modo: '+(st.spec?'Espectador':'Combatiente');$('bM').classList.toggle('on',st.spec);C[0]&&(C[0].blockHeld=false)}
function specBotWant(s,f,dt){const b=SB.get(s.id);b.wpT-=dt;
  if(b.wpT<=0||!b.wp){b.wpT=3+Math.random()*4;const a=Math.random()*6.283,r=5.2+Math.random()*3;b.wp=conS(Math.sin(a)*r,Math.cos(a)*r)}
  b.actT-=dt;if(b.actT<=0){b.actT=2+Math.random()*4;if(simCfg.act&&Math.random()<.75){const nm=Object.keys(GD.spectator.actions),n=nm[Math.floor(Math.random()*nm.length)];let tg=null;
    if(n==='highfive'){let bd=9;for(const o of specs.list())if(o!==s){const d=Math.hypot(o.x-s.x,o.z-s.z);if(d<bd){bd=d;tg=o.id}}}specs.requestAction(s.id,n,tg)}}
  b.thT-=dt;if(b.thT<=0){b.thT=7+Math.random()*8;if(simCfg.throw){const inv=invs.get(s.id),av=['barro','trapo','botella','cono'].filter(k=>inv.count(k)>0);if(av.length)throwFrom(s.id,av[Math.floor(Math.random()*av.length)],Math.random()<.5?0:1)}}
  const dx=b.wp.x-f.x,dz=b.wp.z-f.z,d=Math.hypot(dx,dz);return d>.4&&!s.act?[dx/d*1.3,dz/d*1.3]:[0,0]}
function updateSpectators(dt){const mid={x:(F[0].x+F[1].x)/2,z:(F[0].z+F[1].z)/2},n=Math.max(1,Math.ceil(dt*60-1e-6)),h=dt/n,
    ax=(keys.d?1:0)-(keys.a?1:0)+J.x,ay=(keys.w?1:0)-(keys.s?1:0)+J.y;
  for(const s of specs.list()){const f=SF.get(s.id);if(!f)continue;const w=(st.spec&&s.id===human)?specWant(ax,ay,st.run||keys.shift):specBotWant(s,f,dt);
    const face=s.act&&s.act.name==='highfive'?s.yaw:arena.yawTo(f,mid);for(let k=0;k<n;k++)f.step(h,w[0],w[1],face,conS);
    const r=specs.report(s.id,f.x,f.z,dt);if(r){if(!r.ok){f.vx=f.vz=0}f.x=r.x;f.z=r.z}specs.face(s.id,f.yaw)}
  specs.react(match.events);specs.update(dt);
  for(const s of specs.list()){const f=SF.get(s.id);if(!f)continue;f.x=s.x;f.z=s.z;const a=s.act;
    f.sp=a?{act:a.name,t:a.t,k:Math.max(0,Math.min(1,a.t/.15,(a.dur-a.t)/.25))}:null;f.vis=null;f.applyPose();f.label(0,0);
    const e=BUB.get(s.id);pv.set(f.x,2.15,f.z).project(cam);e.style.display=pv.z<1?'block':'none';e.style.left=((pv.x*.5+.5)*innerWidth)+'px';e.style.top=((-pv.y*.5+.5)*innerHeight)+'px';e._em.textContent=specs.emoji(s)||''}}
function rematch(){world.reset();wv.clear();for(const s of specs.list())invs.give(s.id);match.reset();for(const b of bots){b.q=[];b.cd=1}F[0].reset(-1.6,0,Math.PI/2);F[1].reset(1.6,0,-Math.PI/2);F.forEach(f=>f.facing=f.yaw);$('res').style.display='none';popT=0;$('fx').textContent=''}

/* ---------- avisos, barras y resultado ---------- */
let popT=0;const pop=(t)=>{$('fx').textContent=t;popT=.7};
const TXT={hit:'¡Golpe!',block:'Bloqueado',dodge:'¡Esquivado!',miss:'',knockdown:'¡Derribo!',guardbreak:'¡Guardia rota!',ko:'¡KO!',stain:'¡Plaf!',cloth:'¡A ciegas!',itembreak:'¡Se rompió!'};
function updateUI(){for(let i=0;i<2;i++){const c=C[i];$('e'+i).style.width=Math.max(0,c.end)+'%';$('f'+i).style.width=c.fat+'%';$('g'+i).style.width=(c.guard/CS.CFG.guardMax*100)+'%';$('s'+i).textContent=c.status();$('s'+i).className=c.status()==='Normal'?'':'w';
    const nm=o=>OD.items[o.id].icon+' '+OD.items[o.id].name+(OD.items[o.id].melee.dur>1?' ('+o.dur+')':'');
    $('i'+i).textContent=(c.item?nm(c.item):'✋ vacío')+(c.stow?' · 🎒 '+nm(c.stow):'')+(c.stains.length?' · 🟤×'+c.stains.length:'')+(c.cloth>0?' · 🧻':'')}
  {const inv=invs.get(human),cd=inv.cooldownLeft(world.time);for(const b of document.querySelectorAll('#sp button[data-i]')){const n=inv.count(b.dataset.i);b.querySelector('small').textContent='x'+n;b.classList.toggle('cd',cd>0||n<1)}
   $('spi').textContent='Mochila '+inv.used()+'/'+inv.cap+(cd>0?' · espera '+cd.toFixed(1)+'s':' · listo')}
  if(match.phase==='result'){const w=match.winner;$('rt').textContent='Ganador: J'+(w+1);$('rd').textContent='J'+(2-w)+' queda '+C[1-w].status().toLowerCase()+' · resistencia restante del ganador '+Math.round(C[w].end)+'%';$('res').style.display='flex'}}

/* ---------- bucle ---------- */
let hudT=0,last=0,ready=false;
function tick(dt){
  const a=F[0],b=F[1];
  const ax=(keys.d?1:0)-(keys.a?1:0)+J.x,ay=(keys.w?1:0)-(keys.s?1:0)+J.y;
  w1=C[0].disabled?[0,0]:st.spec?botWant(dt,0):wantFromAxes(ax,ay,(st.run||keys.shift)&&C[0].canRun(),0);
  if(C[1].disabled)w2=[0,0];else if(st.bot)w2=botWant(dt);else{const bx=(keys.arrowright?1:0)-(keys.arrowleft?1:0),by=(keys.arrowup?1:0)-(keys.arrowdown?1:0);w2=wantFromAxes(bx,by,keys.enter&&C[1].canRun(),1)}
  const consume=l=>{for(const e of l){if(TXT[e.t])pop(TXT[e.t]);if(e.t==='hit'||e.t==='knockdown'||e.t==='ko')shake=e.heavy||e.t!=='hit'?.16:.07}};
  match.update(dt);consume(match.events);const n0=match.events.length;
  invs.update(dt);world.update(dt,fr(),{hit:(fi,p)=>match.thrown(C[fi],p)});consume(match.events.slice(n0));
  for(const e of world.events){if(e.t==='pickup')toast('J'+(e.by+1)+' recoge: '+OD.items[e.item].name);else if(e.t==='clean')toast('J'+(e.by+1)+' se limpia con el trapo');else if(e.t==='throw'&&e.by===human)toast('Lanzado: '+OD.items[e.item].name)}
  wv.sync(world,world.events,dt);dress.forEach((d,i)=>d.sync(C[i].vis()));if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').style.display='none'}
  updateSpectators(dt);
  const con=(x,z)=>arena.constrainFighter(x,z),n=Math.max(1,Math.ceil(dt*60-1e-6)),h=dt/n;
  for(let k=0;k<n;k++){a.facing=arena.yawTo(a,b);b.facing=arena.yawTo(b,a);
    a.step(h,w1[0],w1[1],a.facing,con);b.step(h,w2[0],w2[1],b.facing,con);
    const pa={x:a.x,z:a.z},pb={x:b.x,z:b.z};if(arena.separate(pa,pb,CFG.minDist)){const ca=con(pa.x,pa.z),cb=con(pb.x,pb.z);a.x=ca.x;a.z=ca.z;b.x=cb.x;b.z=cb.z}}
  a.vis=C[0].vis();b.vis=C[1].vis();a.applyPose();b.applyPose();a.label(w1[0],w1[1]);b.label(w2[0],w2[1]);
  const mx=(a.x+b.x)/2,mz=(a.z+b.z)/2,sep=Math.hypot(a.x-b.x,a.z-b.z),dx=b.x-a.x,dz=b.z-a.z,dl=Math.hypot(dx,dz)||1;
  let base=Math.atan2(-dz/dl,dx/dl);const c1=base,c2=base+Math.PI,cur=CM.yaw-CM.off;base=Math.abs(wrap(c1-cur))<=Math.abs(wrap(c2-cur))?c1:c2;
  CM.yaw=cur+wrap(base-cur)*damp(3,dt)+CM.off;
  const dist=clamp(4.6+sep*.85,5.2,8.5),t=cam.userData.t||(cam.userData.t=new T.Vector3(mx,1,mz));t.lerp(new T.Vector3(mx,1.05,mz),damp(6,dt));
  shake=Math.max(0,shake-dt*.5);const sx=(Math.random()-.5)*shake,sy=(Math.random()-.5)*shake;
  cam.position.set(t.x+Math.sin(CM.yaw)*Math.cos(.34)*dist+sx,t.y+Math.sin(.34)*dist+sy,t.z+Math.cos(CM.yaw)*Math.cos(.34)*dist);cam.lookAt(t);
  if(popT>0){popT-=dt;if(popT<=0)$('fx').textContent=''}
  hudT+=dt;if(hudT>.08){hudT=0;updateUI()}}
function loop(){requestAnimationFrame(loop);const n=performance.now();let dt=Math.min((n-last)/1000,.05);last=n;if(ready&&dt>0){try{tick(dt)}catch(e){fail((e&&e.message)||e)}}R.render(S,cam)}

/* ---------- autotest (T o botón): locomoción + reglas de combate ---------- */
function runSelfTest(){
  const res=[],ok=(n,c,d='')=>res.push((c?'OK    ':'FALLA ')+n+(d?' — '+d:''));
  const a=F[0],b=F[1],con=(x,z)=>arena.constrainFighter(x,z);const sv=F.map(f=>[f.x,f.z,f.yaw]);a.reset(-1.6,0,Math.PI/2);b.reset(1.6,0,-Math.PI/2);
  const sa=a.vis,sb=b.vis;a.vis=b.vis=null;let nan=false,out=false,minD=9;
  for(let i=0;i<360;i++){a.step(1/60,0,CFG.run,arena.yawTo(a,b),con);b.step(1/60,0,-CFG.run,arena.yawTo(b,a),con);const pa={x:a.x,z:a.z},pb={x:b.x,z:b.z};if(arena.separate(pa,pb,CFG.minDist)){Object.assign(a,pa);Object.assign(b,pb)}
    for(const f of F){for(const k in f.out.q)if(!f.out.q[k].every(Number.isFinite))nan=true;if(!arena.inRing(f.x,f.z))out=true}minD=Math.min(minD,Math.hypot(a.x-b.x,a.z-b.z))}
  ok('locomoción: dentro del ring',!out);ok('locomoción: pose sin valores inválidos',!nan);ok('locomoción: no se atraviesan',minD>=CFG.minDist-.02,minD.toFixed(2)+' m');
  /* combate: todas las poses sobre los dos rigs reales */
  let bad=false;for(const v of[{p:1,move:CS.MOVES.jab},{p:1,move:CS.MOVES.hook},{p:1,move:CS.MOVES.kick},{p:1,move:CS.MOVES.round},{block:1},{hit:1},{stag:1},{exh:1},{fall:1},{win:1}]){
    a.vis=Object.assign({state:'x',p:0,move:null,block:0,hit:0,fall:0,win:0,fat:0,stag:0,exh:0},v);try{a.applyPose();for(const k in a.out.q)if(!a.out.q[k].every(Number.isFinite))bad=true}catch(e){bad=true;console.error(e)}}
  ok('combate: las 10 poses (golpes, patadas, guardia, caída, victoria) se aplican al rig sin errores',!bad);
  res.push(...CS.selfTest());
  res.push(...SpectatorSelfTest.run({SpectatorSystem,ObjectSystem,InventorySystem,ArenaSystem,CombatSystem:CS,OBJECT_DATA:OD,GAME:GD}));
  {let bad=false,n=0;for(const f of SF.values())for(const a of Object.keys(SpectatorPose.POSES)){f.sp={act:a,t:.4,k:1};try{f.applyPose();n++;for(const k in f.out.q)if(!f.out.q[k].every(Number.isFinite))bad=true}catch(e){bad=true;console.error(e)}f.sp=null}
    ok('espectadores: cada gesto se aplica a cada personaje real sin valores inválidos',!bad&&n>0&&SF.size===1+GD.spectator.demoBots,n+' poses, '+SF.size+' espectadores')}
  res.push(...ObjectSelfTest.run({ObjectSystem,InventorySystem,ArenaSystem,CombatSystem:CS,OBJECT_DATA:OD,GAME:GD}));
  {let bad='';try{for(const id in OD.items){const g=ObjectView.buildItem(T,OD.items[id]);if(!g.children.length)bad+=id+' '}
    const d=dress[0];d.sync({item:'palo',stow:'botella',stains:[{sid:991,part:'Head',a:.2,h:.5,sz:.1,col:'#6b4423',t:5}],cloth:1});const n1=d.mount.children.length,s1=d.st.size,c1=!!d.cloth,sk=!!F[0].S.Socket_RightHand;d.sync({item:null,stow:null,stains:[],cloth:0});
    ok('vista: los modelos del catálogo, el objeto en la mano (socket del GLB) y espalda, las manchas y el trapo se montan y se retiran',!bad&&sk&&n1===1&&s1===1&&c1&&d.mount.children.length===0&&d.st.size===0&&!d.cloth,bad)}catch(e){ok('vista de objetos',false,e.message)}}
  F.forEach((f,i)=>f.reset(sv[i][0],sv[i][1],sv[i][2]));F.forEach(f=>f.facing=f.yaw);a.vis=sa;b.vis=sb;match.reset();
  const nb=res.filter(r=>r.startsWith('FALLA')).length;const txt=res.join('\n')+`\n\n${nb?nb+' FALLO(S)':'TODAS LAS PRUEBAS OK'}`;
  console.log('[AUTOTEST]\n'+txt);window.__autotest={ok:nb===0,lines:res};hud.style.display='block';hud.textContent='AUTOTEST (toca para cerrar)\n'+txt;hud.onclick=()=>{hud.style.display='none'};return window.__autotest}
window.runSelfTest=runSelfTest;

Promise.all(Array.from({length:3+GD.spectator.demoBots},loadChar)).then(([m1,m2,...ms])=>{
  F.push(new Fighter(T,m1,0,TINT[0]),new Fighter(T,m2,1,TINT[1]));
  F.forEach((f,i)=>{S.add(f.rig);const d=new T.Mesh(new T.RingGeometry(.42,.52,24),new T.MeshBasicMaterial({color:COL[i],side:T.DoubleSide}));d.rotation.x=-Math.PI/2;d.position.y=.03;f.rig.add(d)});
  ms.forEach((m,i)=>addSpectator('s'+(i+1),SPN[i%SPN.length],m,i>0,i));
  dress=F.map(f=>new ObjectView.FighterDress(T,f,OD.items));C=[new CS.Combatant(0,F[0]),new CS.Combatant(1,F[1])];match=new CS.Match(C[0],C[1]);
  window.__sf={world,invs,C,F,match,wv,dress,doThrow,doObj,rematch,bot,bots,specs,SF,simCfg,st,doAct,setMode,throwFrom,human,get tgt(){return tgt},set tgt(v){tgt=v}}; // asa de depuración/pruebas (consola del navegador)
  rematch();hud.textContent='';hud.style.display='none';ready=true;last=performance.now();loop();
  if(/[?&]test=1/.test(location.search))setTimeout(runSelfTest,300);
}).catch(e=>fail('Falló la carga del personaje: '+((e&&e.message)||e)));
};
if(!window.NO_AUTOSTART)window.startLocal();
