/* ObjectSystem — mundo de objetos del ring (lógica pura, sin Three.js; en la Etapa 6 corre en el servidor con autoridad total).
   Crea objetos SOLO por tres vías validadas: escenario (spawn points), lanzamiento de espectador (requestThrow) y suelta de un combatiente.
   Se encarga de: trayectoria balística, colisión con barreras, impacto contra combatientes, caída, permanencia, recogida, suelta y cambio de objeto.
   Todo se expresa con datos del catálogo (data/objects.json) y de la configuración (data/game.json). */
const ObjectSystem=(()=>{
const clamp=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,fin=(...a)=>a.every(Number.isFinite);
function rngMake(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
class ObjectWorld{
  constructor({catalog,config,arena,rng}){
    this.cat=catalog.items;this.cfg=config.world;this.sp=config.spectator;this.scenery=config.scenery||{pickups:[]};this.arena=arena;
    this.rand=rng||rngMake(1);this.objs=new Map();this.events=[];this.time=0;this.nextId=1;
    this.bar=arena.barriers().map(q=>[q.cx-q.sx/2,q.cx+q.sx/2,q.cz-q.sz/2,q.cz+q.sz/2]);this.reset()}
  ev(e){this.events.push(e)}
  reset(){this.objs.clear();this.events.length=0;this.time=0;
    for(const s of this.scenery.pickups||[]){const it=this.cat[s.item];if(!it)continue;
      const c=this.arena.constrainFighter(s.x,s.z);this._add(s.item,c.x,it.rest||it.radius,c.z,{state:'ground',scen:true,ttl:Infinity,pickAt:0})}}
  _add(item,x,y,z,o){const it=this.cat[item];
    const ob=Object.assign({id:this.nextId++,item,x,y,z,vx:0,vy:0,vz:0,state:'air',age:0,rot:0,spin:0,yaw:this.rand()*6.283,by:null,harmless:true,
      dur:it.melee?it.melee.dur:0,ttl:Infinity,pickAt:0,pass:{},scen:false,outside:false},o);this.objs.set(ob.id,ob);return ob}
  inFlight(pid){let n=0;for(const o of this.objs.values())if(o.state==='air'&&o.by===pid)n++;return n}
  makeStain(it){const r=this.rand,p=r();return{part:p<.35?'Head':p<.8?'UpperChest':'Spine',a:(r()-.5)*1.6,h:r(),sz:.07+r()*.05,col:it.splat||'#6b4423'}}

  /* ---- lanzamiento de un espectador. p = {id,x,z,role} con la posición AUTORITATIVA (nunca la del cliente); aim = {x,z,y?} objetivo pedido; power 0..1 ---- */
  requestThrow(p,inv,itemId,aim,power){
    const fail=r=>({ok:false,reason:r}),it=this.cat[itemId],cfg=this.cfg;
    if(!p||p.role!=='spectator')return fail('solo los espectadores lanzan');
    if(!it||!it.throw||!it.spectator)return fail('objeto no permitido');
    if(!aim||!fin(aim.x,aim.z,power,p.x,p.z))return fail('datos inválidos');
    if(this.arena.inRing(p.x,p.z)||this.arena.inBarrier(p.x,p.z))return fail('posición no válida');
    const chk=inv.can(itemId,this.time);if(!chk.ok)return fail(chk.reason);
    if(this.inFlight(p.id)>=this.sp.maxInFlight)return fail('demasiados objetos en vuelo');
    if(this.objs.size>=cfg.maxObjects)return fail('ring saturado');
    const lim=this.arena.cfg.outer,tx=clamp(aim.x,-lim,lim),tz=clamp(aim.z,-lim,lim),ty=clamp(Number.isFinite(aim.y)?aim.y:cfg.targetHeight,0,1.9);
    const dx=tx-p.x,dz=tz-p.z,d=Math.hypot(dx,dz);if(d<cfg.minThrowDistance)return fail('demasiado cerca');
    const t=it.throw,hs=lerp(t.speedMin,t.speedMax,clamp(power,0,1)),T=d/hs,gg=cfg.gravity*(t.gravity==null?1:t.gravity),oy=cfg.throwOriginHeight;
    const vy=clamp((ty-oy+.5*gg*T*T)/T,-cfg.maxVy,cfg.maxVy),ang=Math.atan2(dx,dz)+(this.rand()-.5)*2*(t.spread||0);
    if(!inv.consume(itemId,this.time))return fail('sin existencias');
    const o=this._add(itemId,p.x+Math.sin(ang)*.4,oy,p.z+Math.cos(ang)*.4,{vx:Math.sin(ang)*hs,vz:Math.cos(ang)*hs,vy,spin:(t.spin||0)*(this.rand()<.5?-1:1),by:p.id,harmless:false});
    this.ev({t:'throw',id:o.id,item:itemId,by:p.id});return{ok:true,obj:o}}

  /* ---- acciones de combatientes. f = {x,z,yaw,c:Combatant} ---- */
  _evict(){let v=null;for(const o of this.objs.values())if(o.state==='ground'&&!o.scen&&(!v||o.ttl<v.ttl))v=o;if(!v)return false;this.objs.delete(v.id);this.ev({t:'expire',id:v.id,item:v.item});return true}
  _dropItem(f,it){if(this.objs.size>=this.cfg.maxObjects&&!this._evict()){this.ev({t:'lost',item:it.id});return null}
    const s=Math.sin(f.yaw),c=Math.cos(f.yaw),p=this.arena.constrainFighter(f.x+s*.55,f.z+c*.55);
    const o=this._add(it.id,p.x,.9,p.z,{vx:s*1.2,vz:c*1.2,vy:1.5,spin:5,dur:it.dur,harmless:true,pickAt:this.time+this.cfg.dropPickupDelay});
    this.ev({t:'drop',id:o.id,item:it.id,by:f.c.id});return o}
  pickup(f){const c=f.c,cfg=this.cfg;if(!c.canPickup())return{ok:false,reason:'ocupado'};
    let best=null,bd=1e9;for(const o of this.objs.values()){if(o.state!=='ground'||o.outside||o.pickAt>this.time)continue;const d=Math.hypot(o.x-f.x,o.z-f.z);if(d<=cfg.pickupRadius&&d<bd){best=o;bd=d}}
    if(!best)return{ok:false,reason:'nada cerca'};
    const it=this.cat[best.item];this.objs.delete(best.id);c.lock=cfg.actionLock;c.lastAct=0;
    if(it.onPickup==='clean'){c.clean();this.ev({t:'clean',by:c.id,item:best.item});return{ok:true,action:'clean'}}
    const nw={id:best.item,dur:best.dur};
    if(!c.item)c.item=nw;else if(!c.stow){c.stow=c.item;c.item=nw}else{this._dropItem(f,c.item);c.item=nw}
    this.ev({t:'pickup',by:c.id,item:best.item});return{ok:true,action:'pickup',item:best.item}}
  drop(f){const c=f.c;if(!c.canPickup()||!c.item)return{ok:false,reason:c.item?'ocupado':'manos vacías'};
    this._dropItem(f,c.item);c.item=c.stow;c.stow=null;c.lock=this.cfg.actionLock;c.lastAct=0;return{ok:true}}
  swap(f){const c=f.c;if(!c.canPickup()||(!c.item&&!c.stow))return{ok:false,reason:(c.item||c.stow)?'ocupado':'sin objetos'};
    const a=c.item;c.item=c.stow;c.stow=a;c.lock=this.cfg.actionLock;c.lastAct=0;this.ev({t:'swap',by:c.id});return{ok:true}}

  /* ---- simulación. fighters = [{x,z,yaw,c}] (índice = id de combatiente). hooks.hit(fi,params) -> 'hit'|'blocked'|'dodged'|'ignored' ---- */
  update(dt,fighters,hooks){this.events.length=0;
    for(const f of fighters)if(f.c.dropReq){f.c.dropReq=false;if(f.c.item){this._dropItem(f,f.c.item);f.c.item=f.c.stow;f.c.stow=null}}
    const n=Math.max(1,Math.ceil(dt*60-1e-6)),h=dt/n;for(let k=0;k<n;k++){this.time+=h;this._step(h,fighters,hooks)}}
  _settle(o,it){o.state='ground';o.vx=o.vy=o.vz=0;o.spin=0;o.y=it.rest||it.radius;o.outside=!this.arena.inRing(o.x,o.z);
    o.ttl=o.outside?Math.min(it.lifetime,this.cfg.outsideLifetime):it.lifetime;o.pickAt=Math.max(o.pickAt,this.time+this.cfg.pickupDelay);
    this.ev({t:'land',id:o.id,item:o.item,x:o.x,z:o.z,inRing:!o.outside})}
  _splat(o,it,surface,x,y,z,nx,ny,nz){this.objs.delete(o.id);this.ev({t:'splat',surface,x,y,z,nx,ny,nz,item:o.item,color:it.splat||'#6b4423'})}
  _step(h,fighters,hooks){
    const cfg=this.cfg,top=cfg.barrierTop,out=this.arena.cfg.outer,rest=cfg.restitution;
    for(const o of Array.from(this.objs.values())){
      if(o.state==='ground'){if(o.ttl!==Infinity){o.ttl-=h;if(o.ttl<=0){this.objs.delete(o.id);this.ev({t:'expire',id:o.id,item:o.item})}}continue}
      const it=this.cat[o.item],r=it.radius,th=it.throw||{};
      o.vy-=cfg.gravity*(th.gravity==null?1:th.gravity)*h;o.x+=o.vx*h;o.y+=o.vy*h;o.z+=o.vz*h;o.age+=h;o.rot+=o.spin*h;
      if(o.x>out){o.x=out;o.vx=-Math.abs(o.vx)*.3}else if(o.x<-out){o.x=-out;o.vx=Math.abs(o.vx)*.3}
      if(o.z>out){o.z=out;o.vz=-Math.abs(o.vz)*.3}else if(o.z<-out){o.z=-out;o.vz=Math.abs(o.vz)*.3}
      /* impacto contra un combatiente (solo objetos lanzados por espectadores; los soltados por combatientes son inofensivos) */
      if(!o.harmless&&th.dmg!=null&&hooks&&hooks.hit){
        for(let fi=0;fi<fighters.length;fi++){const f=fighters[fi];if(o.pass[fi])continue;
          if(Math.hypot(o.x-f.x,o.z-f.z)<cfg.fighterRadius+r&&o.y>.08&&o.y<cfg.fighterHeight){
            const stain=th.effect==='stain'?this.makeStain(it):null;
            const res=hooks.hit(fi,{item:o.item,dmg:th.dmg,stun:th.stun,effect:th.effect||null,stain,by:o.by,obj:o.id});
            this.ev({t:'thrownhit',id:o.id,item:o.item,to:fi,res,by:o.by,x:o.x,y:o.y,z:o.z});
            if(res==='hit'||res==='blocked'){
              if(res==='blocked'||th.onHit==='drop'){const dx=o.x-f.x,dz=o.z-f.z,d=Math.hypot(dx,dz)||1;o.harmless=true;o.vx=dx/d*1.5;o.vz=dz/d*1.5;o.vy=Math.max(o.vy,0)+1.8}
              else{this.objs.delete(o.id);if(th.onHit==='break')this.ev({t:'break',item:o.item,x:o.x,y:o.y,z:o.z,color:(it.model[0]||{}).c})}
              break}
            o.pass[fi]=true}}
        if(!this.objs.has(o.id))continue}
      /* barreras: colisión física real (cajas inflables por el radio del objeto) */
      let gone=false;
      for(const b of this.bar){
        if(o.y-r>=top||o.y+r<=0||o.x<=b[0]-r||o.x>=b[1]+r||o.z<=b[2]-r||o.z>=b[3]+r)continue;
        const px=Math.min(o.x-(b[0]-r),b[1]+r-o.x),pz=Math.min(o.z-(b[2]-r),b[3]+r-o.z),pt=top+r-o.y;
        if(pt<=px&&pt<=pz){ // cae sobre el borde superior
          o.y=top+r;if(th.onGround==='splat'){this._splat(o,it,'top',o.x,top,o.z,0,1,0);gone=true;break}
          o.vy=Math.abs(o.vy)>1.4?-o.vy*rest:.6;const alongX=b[1]-b[0]>b[3]-b[2];
          if(alongX)o.vz+=(o.z>=(b[2]+b[3])/2?1:-1)*1.6;else o.vx+=(o.x>=(b[0]+b[1])/2?1:-1)*1.6;
        }else if(px<pz){const left=o.x<(b[0]+b[1])/2,nx=left?-1:1;o.x=left?b[0]-r:b[1]+r;
          if(th.onGround==='splat'){this._splat(o,it,'wall',left?b[0]:b[1],o.y,o.z,nx,0,0);gone=true;break}
          if(o.vx*nx<0)o.vx=-o.vx*rest;o.vz*=.8;this.ev({t:'barrier',id:o.id,item:o.item,x:o.x,z:o.z})}
        else{const left=o.z<(b[2]+b[3])/2,nz=left?-1:1;o.z=left?b[2]-r:b[3]+r;
          if(th.onGround==='splat'){this._splat(o,it,'wall',o.x,o.y,left?b[2]:b[3],0,0,nz);gone=true;break}
          if(o.vz*nz<0)o.vz=-o.vz*rest;o.vx*=.8;this.ev({t:'barrier',id:o.id,item:o.item,x:o.x,z:o.z})}}
      if(gone)continue;
      if(o.y<=r){o.y=r;
        if(th.onGround==='splat'){this._splat(o,it,'floor',o.x,0,o.z,0,1,0);continue}
        if(Math.abs(o.vy)>1.4){o.vy=-o.vy*rest;o.vx*=cfg.friction;o.vz*=cfg.friction;o.spin*=.6}else this._settle(o,it)}}}
  /* estado mínimo para sincronizar (Etapa 6) */
  snapshot(){const a=[];for(const o of this.objs.values())a.push({id:o.id,item:o.item,x:o.x,y:o.y,z:o.z,vx:o.vx,vy:o.vy,vz:o.vz,state:o.state,rot:o.rot,yaw:o.yaw,ttl:o.ttl===Infinity?-1:o.ttl,pick:o.state==='ground'&&!o.outside});return a}
}
return{ObjectWorld,rngMake}})();
if(typeof module!=='undefined')module.exports=ObjectSystem;if(typeof window!=='undefined')window.ObjectSystem=ObjectSystem;
