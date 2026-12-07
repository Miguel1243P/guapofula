/* SpectatorSystem — espectadores JUGADORES REALES (lógica pura, sin Three.js; en la Etapa 6 corre en el servidor con autoridad).
   Garantías (todas con pruebas): máximo de espectadores; ninguno entra al ring ni a la barrera por NINGÚN método (pasos, teletransporte, empujones entre ellos);
   los pasos imposibles se rechazan; obstáculos del escenario (barriles/cajas) colisionan; las acciones sociales se validan (existencia, espera, objetivo, alcance)
   y se sincronizan como estado; reaccionan a lo que pasa en el ring. Los espectadores no tienen NINGUNA vía de modificar a los combatientes: este módulo ni los conoce. */
const SpectatorSystem=(()=>{
class Spectators{
  constructor({config,arena,rng,props}){this.cfg=config.spectator;this.arena=arena;this.rand=rng||Math.random;this.map=new Map();this.events=[];this.time=0;
    this.cols=(config.scenery&&config.scenery.props||[]).map(s=>({x:s.x,z:s.z,r:(props&&props[s.prop]?props[s.prop].radius:.5)}))}
  count(){return this.map.size}
  get(id){return this.map.get(id)||null}
  list(){return[...this.map.values()]}
  _spawn(i){const R=this.cfg.spawnRadius,a=(i%6)/6*Math.PI*2+.4,p=this.arena.constrainSpectator(Math.sin(a)*R,Math.cos(a)*R);return p}
  join(id,name,opts={}){if(this.map.has(id))return{ok:false,reason:'ya está en la sala'};
    if(this.map.size>=this.cfg.maxSpectators)return{ok:false,reason:'sala de espectadores llena'};
    let slot=0;const used=new Set(this.list().map(s=>s.slot));while(used.has(slot))slot++;const p=this._spawn(slot);
    const s={id,name:name||id,role:'spectator',slot,x:p.x,z:p.z,yaw:Math.atan2(-p.x,-p.z),act:null,cd:{},gcd:0,tint:this.cfg.tints[slot%this.cfg.tints.length],sim:!!opts.sim};
    this.map.set(id,s);this.events.push({t:'join',id});return{ok:true,spec:s}}
  leave(id){if(this.map.delete(id))this.events.push({t:'leave',id})}
  /* Posición pedida por el jugador (el cliente solo "propone"); el servidor decide la posición final. Devuelve la posición autoritativa. */
  report(id,x,z,dt){const s=this.map.get(id);if(!s)return null;
    if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(dt)){return{x:s.x,z:s.z,ok:false,reason:'datos inválidos'}}
    const maxStep=this.cfg.maxSpeed*Math.max(dt,1/120)+this.cfg.stepSlack;
    if(Math.hypot(x-s.x,z-s.z)>maxStep){this.events.push({t:'rejected',id,why:'paso demasiado largo'});return{x:s.x,z:s.z,ok:false,reason:'paso demasiado largo'}}
    const c=this._fix(x,z);s.x=c.x;s.z=c.z;return{x:s.x,z:s.z,ok:true}}
  /* Restricciones: fuera del ring y la barrera, dentro del recinto, fuera de los obstáculos del escenario */
  _fix(x,z){let p=this.arena.constrainSpectator(x,z);
    for(let k=0;k<3;k++){for(const c of this.cols){const dx=p.x-c.x,dz=p.z-c.z,d=Math.hypot(dx,dz),m=c.r+this.arena.cfg.radius+this.cfg.propPad*0;if(d<m){const nx=d>1e-6?dx/d:1,nz=d>1e-6?dz/d:0;p={x:c.x+nx*m,z:c.z+nz*m}}}
      p=this.arena.constrainSpectator(p.x,p.z)}return p}
  /* Orientación (la decide el cliente, no afecta a nada más) */
  face(id,yaw){const s=this.map.get(id);if(s&&Number.isFinite(yaw))s.yaw=yaw}
  /* ---- acciones sociales ---- */
  requestAction(id,name,targetId){const s=this.map.get(id),a=this.cfg.actions[name];const fail=r=>({ok:false,reason:r});
    if(!s||s.role!=='spectator')return fail('solo los espectadores');if(!a)return fail('acción desconocida');
    if(s.act&&!s.act.auto)return fail('ocupado');if(s.gcd>0||(s.cd[name]||0)>0)return fail('en espera');
    let tg=null;if(a.needsTarget){tg=this.map.get(targetId);if(!tg||tg===s)return fail('objetivo no válido');
      if(Math.hypot(tg.x-s.x,tg.z-s.z)>this.cfg.highfiveRange)return fail('demasiado lejos');if(tg.act&&!tg.act.auto)return fail('el otro está ocupado')}
    s.act={name,t:0,dur:a.dur,auto:false,target:tg?tg.id:null};s.gcd=this.cfg.actionCooldown;s.cd[name]=a.dur+a.cd;
    if(tg){tg.act={name:'highfive',t:0,dur:a.dur,auto:false,target:s.id};tg.cd.highfive=a.dur+a.cd;
      s.yaw=Math.atan2(tg.x-s.x,tg.z-s.z);tg.yaw=Math.atan2(s.x-tg.x,s.z-tg.z)}
    this.events.push({t:'action',id,name,target:tg?tg.id:null});return{ok:true}}
  /* Reacciones automáticas ante lo que ocurre en el ring (nunca pisan una acción elegida por el jugador) */
  react(evs){const R=this.cfg.reactions,ch=R.chance;
    for(const e of evs){let kind=null,p=0;
      if(e.t==='ko'){kind=this.rand()<.5?'shock':'cheer';p=ch.ko}else if(e.t==='knockdown'){kind='shock';p=ch.knockdown}
      else if(e.t==='hit'&&!e.thrown){kind='gasp';p=e.heavy?ch.heavy:ch.hit}else if(e.t==='stain'||(e.t==='hit'&&e.thrown)){kind='cheer';p=ch.stain}
      if(!kind)continue;
      for(const s of this.map.values()){if(s.act)continue;if(this.rand()<p){const r=R[kind];s.act={name:kind,t:0,dur:r.dur,auto:true,target:null};this.events.push({t:'reaction',id:s.id,name:kind})}}}}
  update(dt){this.time+=dt;
    for(const s of this.map.values()){s.gcd=Math.max(0,s.gcd-dt);for(const k in s.cd)s.cd[k]=Math.max(0,s.cd[k]-dt);
      if(s.act){s.act.t+=dt;if(s.act.t>=s.act.dur)s.act=null}}
    /* separación blanda entre espectadores; después se vuelven a imponer las restricciones del ring y los obstáculos */
    const L=this.list(),md=this.cfg.minDist;
    for(let it=0;it<2;it++){for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++)this.arena.separate(L[i],L[j],md);
      for(const s of L){const c=this._fix(s.x,s.z);s.x=c.x;s.z=c.z}}}
  /* estado mínimo para sincronizar (Etapa 6) */
  snapshot(){return this.list().map(s=>({id:s.id,name:s.name,x:s.x,z:s.z,yaw:s.yaw,act:s.act?{n:s.act.name,t:s.act.t,d:s.act.dur,a:s.act.auto}:null}))}
  emoji(s){if(!s.act)return null;const a=this.cfg.actions[s.act.name]||this.cfg.reactions[s.act.name];return a?a.emoji:null}
}
return{Spectators}})();
if(typeof module!=='undefined')module.exports=SpectatorSystem;if(typeof window!=='undefined')window.SpectatorSystem=SpectatorSystem;
