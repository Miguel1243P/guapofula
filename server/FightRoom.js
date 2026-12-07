/* FightRoom — sala autoritativa: roles, fases (lobby → cuenta atrás → combate → resultado → lobby), simulación del combate, objetos y espectadores.
   Reutiliza EXACTAMENTE los módulos del cliente (CombatSystem, ObjectSystem, InventorySystem, SpectatorSystem, ArenaSystem, MoveSim): una sola fuente de reglas.
   El cliente solo envía intenciones (dirección, órdenes, peticiones); nunca posiciones, impactos, inventarios ni resultados. */
const path=require('path'),fs=require('fs'),R=p=>path.join(__dirname,'..',p);
const CS=require(R('client/src/combat/CombatSystem.js')),AS=require(R('client/src/core/ArenaSystem.js')),OS=require(R('client/src/world/ObjectSystem.js')),IS=require(R('client/src/world/InventorySystem.js')),
  SS=require(R('client/src/world/SpectatorSystem.js')),MS=require(R('client/src/core/MoveSim.js'));
const CAT=JSON.parse(fs.readFileSync(R('data/objects.json'),'utf8')),GAME=JSON.parse(fs.readFileSync(R('data/game.json'),'utf8'));
CS.setCatalog(CAT);Object.assign(CS.CFG,GAME.combat);
const MAX_PLAYERS=8,MAX_FIGHTERS=2,COLORS=GAME.spectator.tints.length,CFG={walk:1.4,run:3.6,backPenalty:.55,minDist:.7}; // mismos valores que el cliente local
const clean=(s)=>String(s==null?'':s).replace(/[\u0000-\u001f<>&"'`]/g,'').trim().slice(0,14);
const num=(v,lim)=>Number.isFinite(v)?Math.max(-lim,Math.min(lim,v)):0;
const round=(v,n=3)=>Math.round(v*10**n)/10**n;

class FightRoom{
  constructor(code){this.code=code;this.players=new Map();this.nextId=1;this.hostId=null;this.phase='lobby';this.notice='';this.created=Date.now();this.evq=[];this.snapAcc=0;this.cd=0;this.result=null;this.resultAt=0;this.log=()=>{}}
  list(){return[...this.players.values()]}
  fighters(){return this.list().filter(p=>p.role==='fighter')}
  /* ---------- sala ---------- */
  addPlayer(send,name,color){
    if(this.players.size>=MAX_PLAYERS)return{ok:false,reason:'Sala llena (8/8)'};
    const p={id:'p'+this.nextId++,name:clean(name)||'Jugador',color:Number.isInteger(color)&&color>=0&&color<COLORS?color:0,role:'spectator',send,joined:Date.now(),in:{x:0,z:0,run:false},blk:false,body:null,last:0};
    this.players.set(p.id,p);if(!this.hostId)this.hostId=p.id;
    if(this.phase!=='lobby')this._joinSim(p); // quien entra con el combate en marcha es espectador
    this.broadcastLobby();return{ok:true,p}}
  removePlayer(id){const p=this.players.get(id);if(!p)return;const wasFighter=p.role==='fighter',live=this.phase==='countdown'||this.phase==='fight';
    this.players.delete(id);if(this.specs&&this.specs.get(id)){this.specs.leave(id);this.invs.remove(id)}
    if(this.hostId===id){const n=this.list().sort((a,b)=>a.joined-b.joined)[0];this.hostId=n?n.id:null;if(n)this.notice=n.name+' es ahora el HOST'}
    if(wasFighter&&live){this.notice='Un combatiente se desconectó: combate cancelado';this._toLobby()}
    else if(wasFighter&&this.phase==='result'){this._toLobby()}
    this.broadcastLobby()}
  setRole(by,target,role){const t=this.players.get(target);
    if(by!==this.hostId)return{ok:false,reason:'Solo el HOST puede cambiar roles'};if(this.phase!=='lobby')return{ok:false,reason:'Solo en la sala de espera'};
    if(!t)return{ok:false,reason:'Jugador inexistente'};if(role!=='fighter'&&role!=='spectator')return{ok:false,reason:'Rol no válido'};
    if(role==='fighter'&&t.role!=='fighter'&&this.fighters().length>=MAX_FIGHTERS)return{ok:false,reason:'Ya hay 2 combatientes'};
    t.role=role;this.broadcastLobby();return{ok:true}}
  setProfile(id,name,color){const p=this.players.get(id);if(!p)return;if(name!=null)p.name=clean(name)||p.name;if(Number.isInteger(color)&&color>=0&&color<COLORS)p.color=color;this.broadcastLobby()}
  lobbyMsg(forId){return{type:'lobby',room:this.code,you:forId,host:this.hostId,phase:this.phase,notice:this.notice,max:MAX_PLAYERS,
    players:this.list().map(p=>({id:p.id,name:p.name,color:p.color,role:p.role,host:p.id===this.hostId}))}}
  broadcastLobby(){for(const p of this.list())p.send(JSON.stringify(this.lobbyMsg(p.id)));this.notice=''}
  /* ---------- inicio y fin ---------- */
  start(by){if(by!==this.hostId)return{ok:false,reason:'Solo el HOST inicia el combate'};if(this.phase!=='lobby')return{ok:false,reason:'Ya hay un combate'};
    const f=this.fighters();if(f.length!==2)return{ok:false,reason:'Elige exactamente 2 combatientes'};this._begin(f);return{ok:true}}
  _begin(fs_){this.seed=(Date.now()&0xffffff)>>>0;const rng=OS.rngMake(this.seed);this.arena=AS.create();
    this.world=new OS.ObjectWorld({catalog:CAT,config:GAME,arena:this.arena,rng});this.invs=new IS.Inventories(CAT.items,GAME.spectator);
    this.specs=new SS.Spectators({config:GAME,arena:this.arena,rng,props:CAT.props});
    this.fp=fs_;fs_.forEach((p,i)=>{p.body=MS.newBody(i?1.6:-1.6,0,i?-Math.PI/2:Math.PI/2);p.in={x:0,z:0,run:false};p.blk=false});
    this.C=fs_.map((p,i)=>new CS.Combatant(i,p.body));this.match=new CS.Match(this.C[0],this.C[1]);
    for(const p of this.list())if(p.role!=='fighter')this._joinSim(p);
    this.phase='countdown';this.cd=3;this.result=null;this.evq.length=0;this.snapAcc=0;this.broadcastLobby()}
  _joinSim(p){if(p.role==='fighter')return;const j=this.specs.join(p.id,p.name,{});if(!j.ok)return;this.invs.give(p.id);p.body=MS.newBody(j.spec.x,j.spec.z,j.spec.yaw);p.in={x:0,z:0,run:false}}
  backToLobby(by){if(by!==this.hostId)return{ok:false,reason:'Solo el HOST'};if(this.phase!=='result')return{ok:false,reason:'El combate no ha terminado'};this._toLobby();this.broadcastLobby();return{ok:true}}
  _toLobby(){this.phase='lobby';this.match=null;this.world=null;this.specs=null;this.invs=null;this.C=null;this.fp=null;for(const p of this.list()){p.body=null;p.blk=false}this.result=null}
  /* ---------- mensajes del cliente (solo intenciones) ---------- */
  handle(id,m){const p=this.players.get(id);if(!p||!m||typeof m.type!=='string')return;
    switch(m.type){
      case'profile':return this.setProfile(id,m.name,m.color);
      case'role':{const r=this.setRole(id,String(m.id),m.role);if(!r.ok)p.send(JSON.stringify({type:'err',reason:r.reason}));return}
      case'start':{const r=this.start(id);if(!r.ok)p.send(JSON.stringify({type:'err',reason:r.reason}));return}
      case'back':{const r=this.backToLobby(id);if(!r.ok)p.send(JSON.stringify({type:'err',reason:r.reason}));return}
      case'in':p.in={x:num(+m.x,1.5),z:num(+m.z,1.5),run:m.run===true};return;
      case'blk':p.blk=m.v===true;return;
      case'cmd':return this._cmd(p,String(m.c));
      case'act':return this._act(p,String(m.name));
      case'throw':return this._throw(p,String(m.item),m.t|0);
    }}
  _cmd(p,c){if(p.role!=='fighter'||this.phase!=='fight'||!this.match||this.match.phase!=='fight')return;const i=this.fp.indexOf(p),cb=this.C[i];if(cb.disabled)return;
    const rec=this._recs()[i];
    if(c==='punch'||c==='kick')cb.press(c);else if(c==='dodge'){const w=this._fWant(p,i);cb.press('dodge',w[0],w[1])}
    else if(c==='pickup'||c==='swap'||c==='drop'){const r=this.world[c](rec);if(!r.ok)p.send(JSON.stringify({type:'res',op:c,ok:false,reason:r.reason}))}}
  _act(p,name){if(!this.specs||!this.specs.get(p.id))return;let tg=null;
    if(name==='highfive'){const me=this.specs.get(p.id);let bd=1e9;for(const o of this.specs.list())if(o!==me){const d=Math.hypot(o.x-me.x,o.z-me.z);if(d<bd){bd=d;tg=o.id}}}
    const r=this.specs.requestAction(p.id,name,tg);if(!r.ok)p.send(JSON.stringify({type:'res',op:'act',ok:false,reason:r.reason}))}
  _throw(p,item,t){if(!this.specs||!this.specs.get(p.id)||this.phase!=='fight'||!this.match||this.match.phase!=='fight')return;const s=this.specs.get(p.id);
    let aim={x:0,z:0,y:.1};if(t===0||t===1){const b=this.fp[t].body;aim={x:b.x+b.vx*.4,z:b.z+b.vz*.4}}
    const r=this.world.requestThrow(s,this.invs.get(p.id),item,aim,.75);if(!r.ok)p.send(JSON.stringify({type:'res',op:'throw',ok:false,reason:r.reason}))}
  _recs(){return this.fp.map((p,i)=>({x:p.body.x,z:p.body.z,yaw:p.body.facing,c:this.C[i]}))}
  /* velocidad deseada del combatiente según su intención (misma regla que el cliente local: correr/andar, penalización hacia atrás) */
  _fWant(p,i){const c=this.C[i],ix=p.in.x,iz=p.in.z,il=Math.hypot(ix,iz);if(il<.05||c.disabled)return[0,0];
    const ux=il>1?ix/il:ix,uz=il>1?iz/il:iz,l=Math.min(1,il),run=p.in.run&&c.canRun(),sp=(run?CFG.run:CFG.walk)*l*c.speedScale(),f=p.body.facing,fx=Math.sin(f),fz=Math.cos(f),dot=(ux*fx+uz*fz)/(Math.hypot(ux,uz)||1);
    return[ux/(Math.hypot(ux,uz)||1)*sp*(dot<-.3?CFG.backPenalty:1),uz/(Math.hypot(ux,uz)||1)*sp*(dot<-.3?CFG.backPenalty:1)]}
  /* ---------- simulación ---------- */
  tick(dt){dt=Math.min(dt,.05);
    if(this.phase==='countdown'){this.cd-=dt;this._moveSpectators(dt);if(this.cd<=0)this.phase='fight'}
    else if(this.phase==='fight'){const m=this.match,A=this.fp[0].body,B=this.fp[1].body;
      this.C.forEach((c,i)=>{c.blockHeld=this.fp[i].blk&&!c.disabled});const w=this.fp.map((p,i)=>this._fWant(p,i));
      A.facing=this.arena.yawTo(A,B);B.facing=this.arena.yawTo(B,A);A.yaw=A.facing;B.yaw=B.facing;
      m.update(dt);const ev=m.events.slice();const n0=m.events.length;
      this.invs.update(dt);this.world.update(dt,this._recs(),{hit:(fi,p)=>m.thrown(this.C[fi],p)});const ev2=m.events.slice(n0);
      const con=(x,z)=>this.arena.constrainFighter(x,z),n=Math.max(1,Math.ceil(dt*60-1e-6)),h=dt/n;
      for(let k=0;k<n;k++){this.fp.forEach((p,i)=>MS.step(p.body,h,w[i][0],w[i][1],con));this.arena.separate(A,B,.7);const ca=con(A.x,A.z),cb=con(B.x,B.z);A.x=ca.x;A.z=ca.z;B.x=cb.x;B.z=cb.z}
      this._moveSpectators(dt);this.specs.react(m.events);this.specs.update(dt);this._syncSpec();
      this.evq.push(...ev,...ev2,...this.world.events,...this.specs.events);this.specs.events.length=0;
      if(m.phase==='result'&&this.phase==='fight'){this.phase='result';this.resultAt=Date.now();this._makeResult();this.broadcastLobby()}}
    else if(this.phase==='result'&&Date.now()-this.resultAt>90000){this._toLobby();this.broadcastLobby()}
    this.snapAcc+=dt;if(this.snapAcc>=.05&&this.phase!=='lobby'){this.snapAcc=0;this._snapshot()}}
  _moveSpectators(dt){const mid={x:(this.fp[0].body.x+this.fp[1].body.x)/2,z:(this.fp[0].body.z+this.fp[1].body.z)/2},con=(x,z)=>{const c=this.arena.constrainSpectator(x,z);return{x:c.x,z:c.z,hit:c.hit}},n=Math.max(1,Math.ceil(dt*60-1e-6)),h=dt/n;
    for(const p of this.list()){if(p.role==='fighter'||!p.body||!this.specs.get(p.id))continue;const il=Math.hypot(p.in.x,p.in.z),l=Math.min(1,il),sp=(p.in.run?3.4:1.5)*l,wx=il>.05?p.in.x/il*sp:0,wz=il>.05?p.in.z/il*sp:0;
      for(let k=0;k<n;k++)MS.step(p.body,h,wx,wz,con);const r=this.specs.report(p.id,p.body.x,p.body.z,dt);if(r){if(!r.ok){p.body.vx=p.body.vz=0}p.body.x=r.x;p.body.z=r.z}
      const s=this.specs.get(p.id),a=s.act&&s.act.name==='highfive'?s.yaw:this.arena.yawTo(p.body,mid);p.body.yaw=a;this.specs.face(p.id,a)}}
  _syncSpec(){for(const p of this.list()){if(p.role==='fighter'||!p.body)continue;const s=this.specs.get(p.id);if(s){p.body.x=s.x;p.body.z=s.z}}}
  _makeResult(){const m=this.match,w=m.winner,l=1-w,C=this.C;this.result={winner:this.fp[w].id,wname:this.fp[w].name,loser:this.fp[l].id,lname:this.fp[l].name,
      wend:Math.round(C[w].end),lstatus:C[l].status(),dur:Math.round(m.t)}}
  _vis(c){const v=c.vis();return{s:v.state,p:round(v.p),mv:c.state==='attack'&&c.move?c.name:null,b:round(v.block),h:round(v.hit),f:round(v.fall),w:v.win?1:0,
      ft:round(v.fat),sg:v.stag,ex:v.exh,it:v.item,st:v.stow,sn:c.stains.map(s=>({sid:s.sid,part:s.part,a:round(s.a),h:round(s.h),sz:round(s.sz),col:s.col,t:round(s.t,1)})),cl:round(v.cloth)}}
  _snapshot(){const base={type:'snap',ph:this.phase,cd:round(Math.max(0,this.cd),2),t:Math.round(this.match?this.match.t*1000:0)};
    if(this.phase==='countdown'||this.phase==='fight'||this.phase==='result'){
      base.f=this.fp.map((p,i)=>{const b=p.body,c=this.C[i];return{id:p.id,x:round(b.x),z:round(b.z),vx:round(b.vx+b.kx),vz:round(b.vz+b.kz),yaw:round(b.facing),v:this._vis(c),end:round(c.end,1),gd:round(c.guard,1),fa:round(c.fat,1),sts:c.status()}});
      base.s=this.list().filter(p=>p.role!=='fighter'&&p.body&&this.specs.get(p.id)).map(p=>{const s=this.specs.get(p.id);return{id:p.id,x:round(p.body.x),z:round(p.body.z),vx:round(p.body.vx),vz:round(p.body.vz),yaw:round(p.body.yaw),a:s.act?{n:s.act.name,t:round(s.act.t,2),d:s.act.dur}:null}});
      base.o=this.world.snapshot().map(o=>({id:o.id,item:o.item,x:round(o.x),y:round(o.y),z:round(o.z),vx:round(o.vx,2),vy:round(o.vy,2),vz:round(o.vz,2),state:o.state,rot:round(o.rot,2),yaw:round(o.yaw,2),ttl:round(o.ttl,1),pick:o.pick}));
      if(this.result)base.res=this.result}
    base.ev=this.evq.map(e=>e);this.evq.length=0;
    for(const p of this.list()){const m=Object.assign({},base);if(this.invs&&this.invs.get(p.id))m.inv=this.invs.get(p.id).snapshot(this.world.time);p.send(JSON.stringify(m))}}
}
module.exports={FightRoom,MAX_PLAYERS,MAX_FIGHTERS,clean};
