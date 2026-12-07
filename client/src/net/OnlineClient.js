/* OnlineClient — menú, sala de espera, selección de peleadores y escena multijugador (Etapas 6–7).
   El cliente SOLO envía intenciones (dirección, órdenes, peticiones) y DIBUJA lo que manda el servidor (snapshots a 20 Hz).
   Los personajes se animan localmente con su GaitCore usando la velocidad del servidor y se corrigen hacia su posición. */
(()=>{
const $=id=>document.getElementById(id),GD=window.GAME_DATA,OD=window.OBJECT_DATA,CS=window.CombatSystem;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),damp=(k,dt)=>1-Math.exp(-k*dt),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const COLORS=GD.spectator.tints.map(c=>'#'+c.toString(16).padStart(6,'0'));
const TXT={hit:'¡Golpe!',block:'Bloqueado',dodge:'¡Esquivado!',knockdown:'¡Derribo!',guardbreak:'¡Guardia rota!',ko:'¡KO!',stain:'¡Plaf!',cloth:'¡A ciegas!',itembreak:'¡Se rompió!'};
/* ---- helper DOM ---- */
function h(tag,props,...kids){const e=document.createElement(tag);for(const k in props||{}){if(k==='class')e.className=props[k];else if(k==='style')e.style.cssText=props[k];else if(k.startsWith('on'))e.addEventListener(k.slice(2),props[k]);else e[k]=props[k]}
  for(const c of kids.flat())if(c!=null)e.appendChild(typeof c==='string'?Object.assign(document.createElement('span'),{textContent:c}):c);return e}
const clear=el=>{if(el.replaceChildren)el.replaceChildren();else while(el.children.length)el.removeChild(el.children[0])};
const st={ws:null,me:null,lob:null,snap:null,name:localStorage_get('sf_name')||'',color:+(localStorage_get('sf_color')||0),game:null,err:'',started:false,tgt:0};
function localStorage_get(k){try{return window.localStorage.getItem(k)}catch(e){return null}}
function localStorage_set(k,v){try{window.localStorage.setItem(k,v)}catch(e){}}
const send=o=>{if(st.ws&&st.ws.readyState===1)st.ws.send(JSON.stringify(o))};
function serverUrl(){const v=($('srvurl')&&$('srvurl').value||'').trim();if(v)return v.replace(/^http/,'ws').replace(/\/$/,'')+(/\/ws$/.test(v)?'':'/ws');
  if(location.protocol==='http:'||location.protocol==='https:')return(location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws';return 'ws://localhost:8080/ws'}
function connect(mode,room){st.err='';const name=($('nm')&&$('nm').value||st.name).trim()||'Jugador';st.name=name;localStorage_set('sf_name',name);localStorage_set('sf_color',st.color);
  let ws;try{ws=new WebSocket(serverUrl())}catch(e){st.err='Dirección de servidor no válida';return render()}
  st.ws=ws;ws.onopen=()=>ws.send(JSON.stringify({type:'hello',mode,room,name,color:st.color}));
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}onMsg(m)};
  ws.onerror=()=>{st.err='No se pudo conectar con el servidor ('+serverUrl()+')';render()};
  ws.onclose=()=>{if(st.lob){st.err='Conexión perdida con el servidor';st.lob=null;toMenu()}else if(!st.err){st.err='No se pudo conectar con el servidor';render()}st.ws=null};
  clearInterval(st.ping);st.ping=setInterval(()=>send({type:'ping'}),20000)}
function toMenu(){document.body.classList.add('menu');document.body.classList.remove('spec','fighter');$('lobby').style.display='flex';$('res').style.display='none';render()}
function onMsg(m){
  if(m.type==='lobby'){const first=!st.lob;st.lob=m;st.me=m.you;if(m.notice)toast(m.notice);
    if(m.phase==='lobby'){st.snap=null;if(st.game)st.game.leave();$('res').style.display='none';document.body.classList.add('menu');$('lobby').style.display='flex';render()}
    else{if(!st.game)st.game=makeGame();st.game.enter(m)}}
  else if(m.type==='snap'){st.snap=m;if(st.game)st.game.onSnap(m)}
  else if(m.type==='err'){if(!st.lob){st.err=m.reason;try{st.ws.close()}catch(e){}st.ws=null;render()}else toast(m.reason)}
  else if(m.type==='res')toast(m.reason)}
let toastT=null;function toast(t){const e=$('toast');if(!e||!t)return;e.textContent=t;e.style.display='block';clearTimeout(toastT);toastT=setTimeout(()=>{e.style.display='none'},2600)}
/* ---------- pantallas ---------- */
function swatches(sel,on){return h('div',{class:'sw'},COLORS.map((c,i)=>h('button',{class:'swb'+(i===sel?' on':''),style:'background:'+c,title:'Personaje '+(i+1),onclick:()=>on(i)})))}
function render(){const L=$('lobby');clear(L);if(!st.lob)return L.appendChild(menu());L.appendChild(room())}
function menu(){const q=new URLSearchParams(location.search||'').get('room')||'';
  return h('div',{class:'card'},h('h1',{},'🥊 Peleas callejeras'),h('p',{class:'sub'},'1 contra 1 · el resto del grupo mira desde fuera y lo hace todo más caótico'),
    st.err?h('div',{class:'bad'},st.err):null,
    h('label',{},'Tu nombre'),h('input',{id:'nm',value:st.name,maxLength:14,placeholder:'Ej: Lucho'}),
    h('label',{},'Tu personaje (color)'),swatches(st.color,i=>{st.color=i;st.name=$('nm').value;render()}),
    h('button',{class:'big',onclick:()=>connect('create')},'➕ Crear sala'),
    h('div',{class:'row'},h('input',{id:'rc',value:q,maxLength:4,placeholder:'CÓDIGO',style:'text-transform:uppercase;text-align:center;letter-spacing:6px'}),
      h('button',{class:'big',onclick:()=>{const c=($('rc').value||'').trim().toUpperCase();if(c.length!==4){st.err='El código tiene 4 letras';return render()}connect('join',c)}},'🔑 Unirse')),
    h('button',{onclick:()=>{$('lobby').style.display='none';document.body.classList.remove('menu');window.startLocal&&window.startLocal()}},'🎮 Práctica local (sin amigos)'),
    h('details',{},h('summary',{},'⚙️ Opciones'),h('label',{},'Dirección del servidor (déjalo vacío si abriste el juego desde la web del servidor)'),h('input',{id:'srvurl',placeholder:'ej. wss://mi-juego.onrender.com'})))}
function room(){const L=st.lob,me=L.players.find(p=>p.id===st.me)||{},host=!!me.host,fighters=L.players.filter(p=>p.role==='fighter'),specs=L.players.filter(p=>p.role!=='fighter');
  const rows=[];for(let i=0;i<L.max;i++){const p=L.players[i];
    rows.push(p?h('div',{class:'pl'+(p.id===st.me?' me':'')},h('i',{class:'dot',style:'background:'+COLORS[p.color]}),h('b',{},p.name+(p.id===st.me?' (tú)':'')),
      p.host?h('em',{class:'tag h'},'HOST'):null,h('em',{class:'tag '+(p.role==='fighter'?'f':'s')},p.role==='fighter'?'🥊 Combatiente':'👀 Espectador'),
      host?h('span',{class:'acts'},h('button',{onclick:()=>send({type:'role',id:p.id,role:'fighter'}),disabled:p.role==='fighter'},'🥊'),h('button',{onclick:()=>send({type:'role',id:p.id,role:'spectator'}),disabled:p.role!=='fighter'},'👀')):null)
      :h('div',{class:'pl empty'},'Libre'))}
  const link=location.origin&&location.origin!=='null'?location.origin+'/?room='+L.room:L.room;
  return h('div',{class:'card wide'},h('h1',{},'Sala ',h('span',{class:'code'},L.room)),
    h('p',{class:'sub'},'Pasa el código '+L.room+' a tus amigos ('+L.players.length+'/'+L.max+' jugadores)'),
    h('button',{onclick:()=>{try{navigator.clipboard.writeText(link);toast('Enlace copiado')}catch(e){toast(link)}}},'📋 Copiar enlace'),
    h('div',{class:'vs'},h('div',{class:'slot'},fighters[0]?[h('i',{class:'dot',style:'background:'+COLORS[fighters[0].color]}),fighters[0].name]:'Peleador 1'),h('b',{},'VS'),h('div',{class:'slot'},fighters[1]?[h('i',{class:'dot',style:'background:'+COLORS[fighters[1].color]}),fighters[1].name]:'Peleador 2')),
    h('p',{class:'sub'},'Espectadores: '+specs.length+' · '+(host?'Toca 🥊 para elegir a los dos que pelean; el resto mira y lanza cosas':'El HOST elige quién pelea')),
    h('div',{class:'list'},rows),
    h('label',{},'Cambiar mi personaje'),swatches(me.color||0,i=>{st.color=i;send({type:'profile',color:i})}),
    host?h('button',{class:'big go',disabled:fighters.length!==2,onclick:()=>send({type:'start'})},fighters.length===2?'▶ Iniciar combate':'Elige 2 combatientes para empezar'):h('div',{class:'sub'},'Esperando a que el HOST inicie el combate…'),
    h('button',{onclick:()=>location.reload()},'⬅ Salir de la sala'))}
/* ---------- escena de juego ---------- */
function makeGame(){
  const T=THREE,R=new T.WebGLRenderer({canvas:$('c'),antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,2));R.outputEncoding=T.sRGBEncoding;
  const S=new T.Scene();S.background=new T.Color(0x20283a);S.fog=new T.Fog(0x20283a,22,60);const cam=new T.PerspectiveCamera(50,1,.1,200);
  S.add(new T.HemisphereLight(0xdfe8ff,0x4a4438,.95));const sun=new T.DirectionalLight(0xfff0d8,.8);sun.position.set(6,12,5);S.add(sun);
  const resize=()=>{R.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()};addEventListener('resize',resize);resize();
  const arena=ArenaSystem.create();buildArenaView(T,S,arena);ObjectView.buildProps(T,S,OD.props,GD.scenery.props);CS.setCatalog(OD);
  const wv=new ObjectView.WorldView(T,S,OD.items,GD.world),NW={objs:new Map(),time:0},FM=new Map(),pending=new Set(),BUB=new Map(),CM={yaw:Math.PI,off:0,drag:null},keys={},J={id:null,ox:0,oy:0,x:0,y:0};
  let snap=null,evq=[],last=0,sendT=0,lastIn='',shake=0,needReset=true,run=false,tgt=0,popT=0,pv=new T.Vector3(),ctrl={blk:false};
  const loadChar=()=>new Promise((ok,ko)=>{const raw=atob(window.GLB_B64);new T.GLTFLoader().parse(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer,'',g=>ok(g.scene),ko)});
  const info=id=>(st.lob&&st.lob.players.find(p=>p.id===id))||{name:id,color:0};
  function ensure(id){if(FM.has(id)||pending.has(id))return;pending.add(id);loadChar().then(m=>{const p=info(id),f=new Fighter(T,m,FM.size,GD.spectator.tints[p.color%GD.spectator.tints.length]);S.add(f.rig);f.rig.visible=false;
      const d=new T.Mesh(new T.RingGeometry(.3,.38,16),new T.MeshBasicMaterial({color:GD.spectator.tints[p.color%GD.spectator.tints.length],side:T.DoubleSide}));d.rotation.x=-Math.PI/2;d.position.y=.03;f.rig.add(d);
      const e=document.createElement('div');e.className='bb';const em=document.createElement('span');em.className='em';const nm=document.createElement('span');e.appendChild(em);e.appendChild(nm);e._em=em;e._nm=nm;$('bub').appendChild(e);BUB.set(id,e);
      FM.set(id,{f,dress:new ObjectView.FighterDress(T,f,OD.items),init:false});pending.delete(id)}).catch(e=>{$('toast').textContent='Error cargando personaje';console.error(e)})}
  const mv=n=>n?(n.startsWith('item:')?CS.itemMove({id:n.slice(5)}):CS.MOVES[n]||null):null;
  const buildVis=v=>({state:v.s,p:v.p,move:mv(v.mv),block:v.b,hit:v.h,fall:v.f,win:v.w,fat:v.ft,stag:v.sg,exh:v.ex,item:v.it,stow:v.st,stains:v.sn,cloth:v.cl});
  const camBasis=()=>{const fx=-Math.sin(CM.yaw),fz=-Math.cos(CM.yaw);return{fx,fz,rx:-fz,rz:fx}};
  const role=()=>{const p=st.lob&&st.lob.players.find(q=>q.id===st.me);return p?p.role:'spectator'};
  const g={
    enter(m){document.body.classList.remove('menu');$('lobby').style.display='none';$('bt').style.display='none';const r=role();document.body.classList.toggle('spec',r!=='fighter');document.body.classList.toggle('fighter',r==='fighter');
      $('res').style.display='none';if(m.phase==='countdown')needReset=true;for(const p of m.players)ensure(p.id);
      if(m.phase==='result'&&snap&&snap.res)g.showResult(snap.res)},
    leave(){for(const[id,e]of FM){e.f.rig.visible=false;e.init=false}for(const[id,b]of BUB)b.style.display='none';NW.objs.clear();wv.clear();needReset=true;snap=null},
    showResult(r){const host=st.lob&&st.lob.host===st.me;$('rt').textContent='Ganador: '+r.wname;$('rd').textContent=r.lname+' queda '+String(r.lstatus).toLowerCase()+' · resistencia restante del ganador '+r.wend+'% · duración '+r.dur+' s';
      $('rm').textContent=host?'Volver a la sala':'Esperando al HOST…';$('rm').disabled=!host;$('res').style.display='flex'},
    onSnap(m){snap=m;for(const f of m.f||[])ensure(f.id);for(const s of m.s||[])ensure(s.id);
      if(m.o){const seen=new Set();for(const o of m.o){seen.add(o.id);let x=NW.objs.get(o.id);if(!x){x={};NW.objs.set(o.id,x)}Object.assign(x,o,{ttl:o.ttl<0?Infinity:o.ttl,outside:o.state==='ground'&&!o.pick,pickAt:0})}for(const id of[...NW.objs.keys()])if(!seen.has(id))NW.objs.delete(id)}
      for(const e of m.ev||[]){evq.push(e);if(TXT[e.t]){$('fx').textContent=TXT[e.t];popT=.7}if(e.t==='hit'||e.t==='knockdown'||e.t==='ko')shake=e.heavy||e.t!=='hit'?.16:.07}
      if(m.res&&$('res').style.display!=='flex')g.showResult(m.res)}};
  /* ---------- entrada ---------- */
  const dirNow=()=>{let ix=(keys.d?1:0)-(keys.a?1:0)+J.x,iy=(keys.w?1:0)-(keys.s?1:0)+J.y;const il=Math.hypot(ix,iy);if(il>1){ix/=il;iy/=il}const c=camBasis();return{x:+((c.fx*iy+c.rx*ix)).toFixed(3),z:+((c.fz*iy+c.rz*ix)).toFixed(3),run:run||!!keys.shift}};
  const cmd=c=>send({type:'cmd',c}),act=n=>send({type:'act',name:n}),thr=i=>send({type:'throw',item:i,t:tgt}),blk=v=>{if(ctrl.blk!==v){ctrl.blk=v;send({type:'blk',v})}};
  const cycle=()=>{tgt=(tgt+1)%3;$('tgt').textContent=['J1','J2','Centro'][tgt]};
  addEventListener('keydown',e=>{if(e.repeat||document.body.classList.contains('menu'))return;const k=e.key.toLowerCase();keys[k]=true;
    if(role()==='fighter'){if(k==='j')cmd('punch');if(k==='k')cmd('kick');if(k==='i'||k===' ')cmd('dodge');if(k==='l')blk(true);if(k==='e')cmd('pickup');if(k==='q')cmd('swap');if(k==='g')cmd('drop')}
    else{const m={j:'cheer',k:'boo',l:'taunt',i:'clap',u:'point',o:'shout',h:'highfive'}[k];if(m)act(m);const t={z:'barro',x:'trapo',c:'botella',v:'cono'}[k];if(t)thr(t);if(k==='y')cycle()}
    if(k.startsWith('arrow')||k===' ')e.preventDefault()});
  addEventListener('keyup',e=>{const k=e.key.toLowerCase();keys[k]=false;if(k==='l')blk(false)});
  const hold=(id,on,off)=>{const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();b.classList.add('on');on()});for(const ev of['pointerup','pointercancel','pointerleave'])b.addEventListener(ev,()=>{if(b.classList.contains('on')){b.classList.remove('on');off&&off()}})};
  hold('ap',()=>cmd('punch'));hold('ak',()=>cmd('kick'));hold('ad',()=>cmd('dodge'));hold('ab',()=>blk(true),()=>blk(false));hold('ae',()=>cmd('pickup'));hold('aq',()=>cmd('swap'));hold('ag',()=>cmd('drop'));
  for(const b of document.querySelectorAll('#spa button[data-a]'))b.addEventListener('pointerdown',e=>{e.preventDefault();act(b.dataset.a)});
  for(const b of document.querySelectorAll('#sp button[data-i]'))b.addEventListener('pointerdown',e=>{e.preventDefault();thr(b.dataset.i)});
  $('stg').addEventListener('pointerdown',e=>{e.preventDefault();cycle()});$('bR').onclick=()=>{run=!run;$('bR').classList.toggle('on',run)};
  $('rm').onclick=()=>send({type:'back'});
  const jb=$('jb'),jk=$('jk');
  addEventListener('touchstart',e=>{for(const t of e.changedTouches){if(t.target.tagName==='BUTTON'||t.target.tagName==='INPUT')continue;if(t.clientX<innerWidth/2&&J.id===null){J.id=t.identifier;J.ox=t.clientX;J.oy=t.clientY;jb.style.cssText=`display:block;left:${J.ox}px;top:${J.oy}px`}else if(CM.drag===null)CM.drag={id:t.identifier,x:t.clientX}}},{passive:true});
  addEventListener('touchmove',e=>{for(const t of e.changedTouches){if(t.identifier===J.id){let dx=t.clientX-J.ox,dy=t.clientY-J.oy;const l=Math.hypot(dx,dy),m=45;if(l>m){dx*=m/l;dy*=m/l}J.x=dx/m;J.y=-dy/m;jk.style.transform=`translate(${dx}px,${dy}px)`}else if(CM.drag&&t.identifier===CM.drag.id){CM.off-=(t.clientX-CM.drag.x)*.008;CM.drag.x=t.clientX}}},{passive:true});
  const tend=e=>{for(const t of e.changedTouches){if(t.identifier===J.id){J.id=null;J.x=J.y=0;jb.style.display='none';jk.style.transform=''}if(CM.drag&&t.identifier===CM.drag.id)CM.drag=null}};addEventListener('touchend',tend);addEventListener('touchcancel',tend);
  let md=false,mx=0;addEventListener('mousedown',e=>{if(e.target.tagName!=='BUTTON'&&e.target.tagName!=='INPUT'){md=true;mx=e.clientX}});addEventListener('mouseup',()=>md=false);addEventListener('mousemove',e=>{if(md){CM.off-=(e.clientX-mx)*.006;mx=e.clientX}});
  /* ---------- bucle ---------- */
  function frame(dt){
    if(snap&&snap.f){
      sendT+=dt;const d=dirNow(),key=d.x+','+d.z+','+d.run;if((key!==lastIn&&sendT>.04)||sendT>.5){send({type:'in',x:d.x,z:d.z,run:d.run});lastIn=key;sendT=0}
      for(const o of NW.objs.values())if(o.state==='air'){o.x+=o.vx*dt;o.y+=o.vy*dt;o.z+=o.vz*dt;o.vy-=9.8*dt;o.rot+=7*dt}
      NW.time+=dt;const evs=evq;evq=[];wv.sync(NW,evs,dt);
      const hide=new Set(FM.keys());
      snap.f.forEach((s,i)=>{const e=FM.get(s.id);if(!e)return;hide.delete(s.id);const f=e.f;f.rig.visible=true;
        if(!e.init||needReset||Math.hypot(s.x-f.x,s.z-f.z)>1.8){f.reset(s.x,s.z,s.yaw);f.facing=s.yaw;e.init=true}
        const n=Math.max(1,Math.ceil(dt*60-1e-6)),hh=dt/n;for(let k=0;k<n;k++)f.step(hh,s.vx,s.vz,s.yaw,null);const c=damp(10,dt);f.x+=(s.x-f.x)*c;f.z+=(s.z-f.z)*c;
        f.vis=buildVis(s.v);f.sp=null;f.applyPose();f.label(s.vx,s.vz);e.dress.sync(f.vis);
        const b=BUB.get(s.id);if(b){pv.set(f.x,2.15,f.z).project(cam);b.style.display=pv.z<1?'block':'none';b.style.left=((pv.x*.5+.5)*innerWidth)+'px';b.style.top=((-pv.y*.5+.5)*innerHeight)+'px';b._em.textContent='';b._nm.textContent='🥊 '+info(s.id).name}
        const bar=i;$('e'+bar).style.width=Math.max(0,s.end)+'%';$('f'+bar).style.width=s.fa+'%';$('g'+bar).style.width=(s.gd/CS.CFG.guardMax*100)+'%';$('s'+bar).textContent=info(s.id).name+' · '+s.sts;$('s'+bar).className=s.sts==='Normal'?'':'w';
        const nm=id=>OD.items[id].icon+' '+OD.items[id].name;$('i'+bar).textContent=(s.v.it?nm(s.v.it):'✋ vacío')+(s.v.st?' · 🎒 '+nm(s.v.st):'')+(s.v.sn.length?' · 🟤×'+s.v.sn.length:'')+(s.v.cl>0?' · 🧻':'')});
      (snap.s||[]).forEach(s=>{const e=FM.get(s.id);if(!e)return;hide.delete(s.id);const f=e.f;f.rig.visible=true;
        if(!e.init||needReset||Math.hypot(s.x-f.x,s.z-f.z)>1.8){f.reset(s.x,s.z,s.yaw);f.facing=s.yaw;e.init=true}
        const n=Math.max(1,Math.ceil(dt*60-1e-6)),hh=dt/n;for(let k=0;k<n;k++)f.step(hh,s.vx,s.vz,s.yaw,null);const c=damp(10,dt);f.x+=(s.x-f.x)*c;f.z+=(s.z-f.z)*c;
        f.vis=null;f.sp=s.a?{act:s.a.n,t:s.a.t,k:Math.max(0,Math.min(1,s.a.t/.15,(s.a.d-s.a.t)/.25))}:null;f.applyPose();f.label(s.vx,s.vz);e.dress.sync({item:null,stow:null,stains:[],cloth:0});
        const b=BUB.get(s.id);if(b){pv.set(f.x,2.15,f.z).project(cam);b.style.display=pv.z<1?'block':'none';b.style.left=((pv.x*.5+.5)*innerWidth)+'px';b.style.top=((-pv.y*.5+.5)*innerHeight)+'px';
          const a=s.a&&(GD.spectator.actions[s.a.n]||GD.spectator.reactions[s.a.n]);b._em.textContent=a?a.emoji:'';b._nm.textContent=(s.id===st.me?'▶ ':'')+info(s.id).name}});
      for(const id of hide){const e=FM.get(id);if(e){e.f.rig.visible=false;e.init=false}const b=BUB.get(id);if(b)b.style.display='none'}
      if(snap.ph==='fight')needReset=false;
      if(snap.inv){const inv=snap.inv;for(const b of document.querySelectorAll('#sp button[data-i]')){const n=inv.items[b.dataset.i]||0;b.querySelector('small').textContent='x'+n;b.classList.toggle('cd',inv.cd>0||n<1)}
        $('spi').textContent='Mochila '+inv.used+'/'+inv.cap+(inv.cd>0?' · espera '+inv.cd.toFixed(1)+'s':' · listo')}
      if(snap.ph==='countdown'){$('fx').textContent=snap.cd>0?String(Math.ceil(snap.cd)):'';popT=.2}
      const a=snap.f[0],b=snap.f[1],fa=FM.get(a.id),fb=FM.get(b.id);
      if(fa&&fb){const mx=(fa.f.x+fb.f.x)/2,mz=(fa.f.z+fb.f.z)/2,sep=Math.hypot(fa.f.x-fb.f.x,fa.f.z-fb.f.z),dx=fb.f.x-fa.f.x,dz=fb.f.z-fa.f.z,dl=Math.hypot(dx,dz)||1;
        let base=Math.atan2(-dz/dl,dx/dl);const c1=base,c2=base+Math.PI,cur=CM.yaw-CM.off;base=Math.abs(wrap(c1-cur))<=Math.abs(wrap(c2-cur))?c1:c2;CM.yaw=cur+wrap(base-cur)*damp(3,dt)+CM.off;
        const dist=clamp(4.6+sep*.85,5.2,8.5),t=cam.userData.t||(cam.userData.t=new T.Vector3(mx,1,mz));t.lerp(new T.Vector3(mx,1.05,mz),damp(6,dt));shake=Math.max(0,shake-dt*.5);const sx=(Math.random()-.5)*shake,sy=(Math.random()-.5)*shake;
        cam.position.set(t.x+Math.sin(CM.yaw)*Math.cos(.34)*dist+sx,t.y+Math.sin(.34)*dist+sy,t.z+Math.cos(CM.yaw)*Math.cos(.34)*dist);cam.lookAt(t)}}
    if(popT>0){popT-=dt;if(popT<=0)$('fx').textContent=''}}
  function loop(){requestAnimationFrame(loop);const n=performance.now();let dt=Math.min((n-last)/1000,.05);last=n;if(dt>0){try{frame(dt)}catch(e){console.error(e);toast('Error: '+(e&&e.message))}}R.render(S,cam)}
  loop();g.debug={FM,NW,CM,cam};return g}
window.OnlineClient={st,render,connect,send,onMsg,h,toMenu};
function boot(){const q=new URLSearchParams(location.search||'');if(q.get('local')==='1'){$('lobby').style.display='none';document.body.classList.remove('menu');window.startLocal&&window.startLocal();return}toMenu()}
boot();
})();
