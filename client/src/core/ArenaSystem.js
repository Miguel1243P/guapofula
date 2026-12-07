/* ArenaSystem — ring cuadrado + perímetro de espectadores. Lógica pura (sin Three.js), reutilizable en el servidor (Etapa 6).
   Plano XZ, metros. El ring es el cuadrado [-half,half]². Las barreras son un anillo de grosor `wall`.
   Combatientes: solo dentro del ring. Espectadores: solo fuera del ring + barrera, dentro del recinto. */
const ArenaSystem=(()=>{
const DEF={half:4.0,wall:0.35,radius:0.32,outer:11.0,gate:0}; // gate=0: sin puertas; los espectadores nunca entran
function create(cfg){
  const c=Object.assign({},DEF,cfg),inner=c.half-c.radius,outerMin=c.half+c.wall+c.radius,outerMax=c.outer-c.radius;
  const clamp=(x,a,b)=>x<a?a:x>b?b:x;
  const inRing=(x,z)=>Math.abs(x)<=c.half&&Math.abs(z)<=c.half;
  const inBarrier=(x,z)=>!inRing(x,z)&&Math.abs(x)<=c.half+c.wall&&Math.abs(z)<=c.half+c.wall;
  /* Combatiente: empuja hacia dentro del ring (cuadrado reducido por el radio). Devuelve {x,z,hit}. */
  function constrainFighter(x,z){const nx=clamp(x,-inner,inner),nz=clamp(z,-inner,inner);return{x:nx,z:nz,hit:nx!==x||nz!==z}}
  /* Espectador: fuera del cuadrado ampliado de la barrera y dentro del recinto exterior. Si está dentro, se expulsa por el eje de menor penetración. */
  function constrainSpectator(x,z){
    x=clamp(x,-outerMax,outerMax);z=clamp(z,-outerMax,outerMax);let hit=false;
    if(Math.abs(x)<outerMin&&Math.abs(z)<outerMin){hit=true;
      const px=outerMin-Math.abs(x),pz=outerMin-Math.abs(z);
      if(px<pz)x=(x>=0?1:-1)*outerMin;else z=(z>=0?1:-1)*outerMin}
    return{x,z,hit}}
  /* Movimiento validado: el paso entero se descarta si cruzaría la frontera (anti-teletransporte). Para el servidor. */
  function validateMove(role,from,to,maxStep){
    if(Math.hypot(to.x-from.x,to.z-from.z)>maxStep)return{ok:false,reason:'paso demasiado largo',x:from.x,z:from.z};
    const r=role==='fighter'?constrainFighter(to.x,to.z):constrainSpectator(to.x,to.z);
    return{ok:!r.hit,reason:r.hit?'corregido por frontera':'',x:r.x,z:r.z}}
  /* Separación entre dos cápsulas (círculos 2D): empuja a ambos a partes iguales. */
  function separate(a,b,minDist){const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);if(d>=minDist)return false;
    const nx=d>1e-6?dx/d:1,nz=d>1e-6?dz/d:0,p=(minDist-d)/2;a.x-=nx*p;a.z-=nz*p;b.x+=nx*p;b.z+=nz*p;return true}
  /* Orientación hacia el oponente (yaw con +Z adelante, como GaitCore: yaw=atan2(dx,dz)). */
  const yawTo=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
  /* Trayectoria de un objeto lanzado desde fuera: puede entrar en el ring (solo objetos, nunca jugadores). */
  function throwStep(o,dt,g=9.8){o.vy-=g*dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.z+=o.vz*dt;
    if(o.y<=0){o.y=0;if(Math.abs(o.vy)>1.2){o.vy=-o.vy*.35;o.vx*=.6;o.vz*=.6}else{o.vy=0;o.vx=o.vz=0;o.landed=true}}
    const lim=c.outer;o.x=clamp(o.x,-lim,lim);o.z=clamp(o.z,-lim,lim);return o}
  return{cfg:c,inRing,inBarrier,constrainFighter,constrainSpectator,validateMove,separate,yawTo,throwStep,
    /* cajas de colisión de las 4 barreras (para dibujar y para Rapier/AABB) */
    barriers:()=>{const h=c.half,w=c.wall;return[{cx:0,cz:h+w/2,sx:2*h+2*w,sz:w},{cx:0,cz:-(h+w/2),sx:2*h+2*w,sz:w},{cx:h+w/2,cz:0,sx:w,sz:2*h},{cx:-(h+w/2),cz:0,sx:w,sz:2*h}]}}}
return{create,DEF}})();
if(typeof module!=='undefined')module.exports=ArenaSystem;if(typeof window!=='undefined')window.ArenaSystem=ArenaSystem;
