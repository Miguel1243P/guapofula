/* ObjectView — presentación Three.js de objetos (low-poly, flatShading). NO decide nada de juego: solo dibuja el estado que dan ObjectWorld y Combatant.vis().
   · buildItem: modelo a partir del catálogo (data/objects.json)   · WorldView: objetos del ring, sombras, anillos de "recogible", fragmentos y manchas del escenario
   · FighterDress: objeto en la mano (socket del GLB), objeto guardado a la espalda, manchas y trapo sobre el personaje */
const ObjectView=(()=>{
/* Rotación de agarre en el socket de la mano derecha [x,y,z,w]. Calculada con el esqueleto real y CombatPose (tools/check_grip.js):
   con ella el eje largo apunta arriba/delante en guardia, delante en el golpe recto y barre hacia delante/izquierda en el golpe amplio. */
const GRIP=[-0.61237,0.35355,0.61237,0.35355];
const geo={},mat={};
function G(T,k,f){return geo[k]||(geo[k]=f())}
function M(T,c){return mat[c]||(mat[c]=new T.MeshLambertMaterial({color:new T.Color(c),flatShading:true}))}
function part(T,p){let g;const d=p.d;
  switch(p.s){case'cyl':g=G(T,'c'+d,()=>new T.CylinderGeometry(d[0],d[1],d[2],7,1));break;
    case'box':g=G(T,'b'+d,()=>new T.BoxGeometry(d[0],d[1],d[2]));break;
    case'sph':g=G(T,'s'+d,()=>new T.SphereGeometry(d[0],6,4));break;
    case'cone':g=G(T,'k'+d,()=>new T.ConeGeometry(d[0],d[1],7));break;
    default:g=G(T,'i'+d,()=>new T.IcosahedronGeometry(d[0],0))}
  const m=new T.Mesh(g,M(T,p.c));m.position.set(p.p[0],p.p[1],p.p[2]);if(p.r)m.rotation.set(p.r[0],p.r[1],p.r[2]);return m}
function buildItem(T,def){const g=new T.Group();for(const p of def.model)g.add(part(T,p));return g}
const blob=(T,c,n,r)=>{const g=new T.Group(),m=M(T,c);for(let i=0;i<n;i++){const k=i?.35+Math.random()*.3:1,s=new T.Mesh(G(T,'blob',()=>new T.IcosahedronGeometry(1,0)),m);
  const a=Math.random()*6.283,d=i?r*(.9+Math.random()*.5):0;s.scale.set(r*k,r*k,r*k*.16);s.position.set(Math.cos(a)*d,Math.sin(a)*d,0);s.rotation.z=Math.random()*3;g.add(s)}return g};

class WorldView{
  constructor(T,scene,cat,cfg){this.T=T;this.scene=scene;this.cat=cat;this.cfg=cfg;this.m=new Map();this.fx=[];this.decals=[];this.t=0;this.root=new T.Group();scene.add(this.root);
    this.sh=new T.Mesh(new T.CircleGeometry(.2,10),new T.MeshBasicMaterial({color:0,transparent:true,opacity:.28,depthWrite:false}));this.sh.rotation.x=-Math.PI/2;
    this.rg=new T.RingGeometry(.3,.37,14);this.rm=new T.MeshBasicMaterial({color:0xffdd44,side:T.DoubleSide,transparent:true,opacity:.85})}
  _make(o){const T=this.T,it=this.cat[o.item],g=buildItem(T,it),root=new T.Group();root.add(g);
    const sh=this.sh.clone();sh.rotation.x=-Math.PI/2;this.root.add(sh);const rg=new T.Mesh(this.rg,this.rm);rg.rotation.x=-Math.PI/2;rg.visible=false;this.root.add(rg);
    this.root.add(root);const e={root,g,sh,rg};this.m.set(o.id,e);return e}
  /* world: ObjectWorld, events: world.events del fotograma, dt en s */
  sync(world,events,dt){const T=this.T;this.t+=dt;
    for(const o of world.objs.values()){const e=this.m.get(o.id)||this._make(o),it=this.cat[o.item];
      e.root.position.set(o.x,o.y,o.z);
      if(o.state==='air'){e.root.rotation.set(o.rot,o.yaw,0);e.root.scale.setScalar(1);e.sh.position.set(o.x,.015,o.z);const k=Math.max(.3,1-o.y*.25);e.sh.scale.setScalar(k);e.rg.visible=false}
      else{e.root.rotation.set(0,o.yaw,it.upright?0:Math.PI/2);const f=o.ttl===Infinity?1:Math.max(0,Math.min(1,o.ttl/1.5));e.root.scale.setScalar(f);
        e.sh.position.set(o.x,.015,o.z);e.sh.scale.setScalar(f);const pk=!o.outside&&o.pickAt<=world.time;
        e.rg.visible=pk;if(pk){e.rg.position.set(o.x,.025,o.z);e.rg.scale.setScalar(.9+.12*Math.sin(this.t*6))}}}
    for(const[id,e]of this.m)if(!world.objs.has(id)){this.root.remove(e.root,e.sh,e.rg);this.m.delete(id)}
    for(const ev of events){
      if(ev.t==='break')this._shards(ev);
      else if(ev.t==='splat')this._decal(ev);
      else if(ev.t==='thrownhit'&&(ev.res==='hit'||ev.res==='blocked'))this._puff(ev.x,ev.y,ev.z,ev.res==='blocked'?0xdddddd:0xffe066)}
    this._fx(dt)}
  _shards(ev){const T=this.T;for(let i=0;i<7;i++){const m=new T.Mesh(G(T,'sh',()=>new T.TetrahedronGeometry(.045,0)),M(T,ev.color||'#3f8f4e'));
    m.position.set(ev.x,ev.y,ev.z);this.root.add(m);this.fx.push({m,vx:(Math.random()-.5)*3,vy:1+Math.random()*2.5,vz:(Math.random()-.5)*3,t:.9,g:1})}}
  _puff(x,y,z,c){const T=this.T;for(let i=0;i<5;i++){const m=new T.Mesh(G(T,'pf',()=>new T.OctahedronGeometry(.05,0)),M(T,'#'+c.toString(16).padStart(6,'0')));
    m.position.set(x,y,z);this.root.add(m);this.fx.push({m,vx:(Math.random()-.5)*2.5,vy:(Math.random())*2,vz:(Math.random()-.5)*2.5,t:.45,g:.3})}}
  _fx(dt){const T=this.T;for(const f of this.fx){f.t-=dt;f.vy-=9.8*f.g*dt;f.m.position.x+=f.vx*dt;f.m.position.y=Math.max(.02,f.m.position.y+f.vy*dt);f.m.position.z+=f.vz*dt;f.m.rotation.x+=dt*8;f.m.scale.setScalar(Math.max(.01,Math.min(1,f.t*3)))}
    this.fx=this.fx.filter(f=>{if(f.t>0)return true;this.root.remove(f.m);return false});
    for(const d of this.decals){d.t-=dt;const k=Math.max(0,Math.min(1,d.t/2));d.g.scale.setScalar(d.s*k)}
    this.decals=this.decals.filter(d=>{if(d.t>0)return true;this.root.remove(d.g);return false})}
  _decal(ev){const T=this.T,g=blob(T,ev.color,5,.16+Math.random()*.08),n=new T.Vector3(ev.nx,ev.ny,ev.nz);
    g.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),n);g.position.set(ev.x+ev.nx*.02,Math.max(.02,ev.y+ev.ny*.02),ev.z+ev.nz*.02);this.root.add(g);
    this.decals.push({g,t:this.cfg.decalTime,s:1});while(this.decals.length>this.cfg.maxDecals){const d=this.decals.shift();this.root.remove(d.g)}}
  clear(){for(const[id,e]of this.m)this.root.remove(e.root,e.sh,e.rg);this.m.clear();for(const f of this.fx)this.root.remove(f.m);this.fx=[];for(const d of this.decals)this.root.remove(d.g);this.decals=[]}
}

/* Decoración fija del escenario (barriles y cajas fuera del ring), a partir de data/game.json -> scenery.props y data/objects.json -> props */
function buildProps(T,scene,props,list){const g=new T.Group();scene.add(g);for(const s of list||[]){const d=props[s.prop];if(!d)continue;const m=buildItem(T,d);m.position.set(s.x,0,s.z);m.rotation.y=(s.x*7.3+s.z*3.1)%6.28;g.add(m)}return g}

/* Posición de una mancha en el hueso (calibrada con la malla real del personaje: frente del torso z≈.13, de la cara z≈.115) */
function stainPlace(s){const a=s.a,sa=Math.sin(a),ca=Math.cos(a);
  if(s.part==='Head')return{p:[sa*.125,.07+s.h*.17,ca*.12+.012]};
  if(s.part==='UpperChest')return{p:[sa*.18,-.1+s.h*.2,ca*.13+.012]};
  return{p:[sa*.17,.02+s.h*.12,ca*.125+.012]}}
class FighterDress{
  constructor(T,f,cat){this.T=T;this.f=f;this.cat=cat;this.held=null;this.stowId=null;this.st=new Map();this.cloth=null;
    this.mount=new T.Group();this.mount.quaternion.set(GRIP[0],GRIP[1],GRIP[2],GRIP[3]);if(f.S.Socket_RightHand)f.S.Socket_RightHand.add(this.mount);
    this.back=new T.Group();this.back.position.set(0,-.02,-.17);this.back.rotation.z=.9;this.back.scale.setScalar(.8);f.B.UpperChest.add(this.back)}
  _swap(holder,cur,id){if(cur===id)return cur;while(holder.children.length)holder.remove(holder.children[0]);if(id)holder.add(buildItem(this.T,this.cat[id]));return id}
  sync(v){const T=this.T,B=this.f.B;
    this.held=this._swap(this.mount,this.held,v.item||null);this.stowId=this._swap(this.back,this.stowId,v.stow||null);
    const live=new Set();for(const s of v.stains||[]){live.add(s.sid);let e=this.st.get(s.sid);
      if(!e){const g=blob(T,s.col,5,s.sz),pl=stainPlace(s),bone=B[s.part];g.position.set(pl.p[0],pl.p[1],pl.p[2]);g.rotation.y=s.a;if(bone)bone.add(g);e={g,bone};this.st.set(s.sid,e)}
      e.g.scale.setScalar(Math.max(.01,Math.min(1,s.t/1.5)))}
    for(const[id,e]of this.st)if(!live.has(id)){if(e.bone)e.bone.remove(e.g);this.st.delete(id)}
    if(v.cloth>0){if(!this.cloth){const g=new T.Group(),m=M(T,'#d8d2c0');
        const cap=new T.Mesh(G(T,'cap',()=>new T.SphereGeometry(.17,7,4,0,6.2832,0,1.5708)),m);cap.position.set(0,.17,-.045);cap.scale.set(1,.85,1.2);g.add(cap);
        const fr=new T.Mesh(G(T,'fr',()=>new T.BoxGeometry(.27,.17,.025)),m);fr.position.set(0,.13,.135);fr.rotation.x=.12;g.add(fr);
        B.Head.add(g);this.cloth=g}
      this.cloth.scale.setScalar(Math.max(.01,v.cloth))}
    else if(this.cloth){B.Head.remove(this.cloth);this.cloth=null}}
}
return{GRIP,buildItem,WorldView,FighterDress,buildProps,stainPlace}})();
if(typeof module!=='undefined')module.exports=ObjectView;if(typeof window!=='undefined')window.ObjectView=ObjectView;
