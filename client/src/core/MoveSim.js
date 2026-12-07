/* MoveSim — simulación cinemática de movimiento (SIN huesos ni Three.js), idéntica en velocidad/aceleración a Fighter.motion.
   La usa el SERVIDOR (autoridad) para combatientes y espectadores; el cliente solo dibuja con su GaitCore lo que el servidor decide. */
const MoveSim=(()=>{
const cl=(x,a,c)=>x<a?a:x>c?c:x,ss=t=>{t=cl(t,0,1);return t*t*(3-2*t)};
function newBody(x,z,yaw=0){return{x,z,vx:0,vz:0,kx:0,kz:0,yaw,facing:yaw}}
/* b: cuerpo; (wantX,wantZ): velocidad deseada en mundo (m/s); constrain(x,z)->{x,z,hit} impone los límites */
function step(b,h,wantX,wantZ,constrain){
  const wl=Math.hypot(wantX,wantZ);
  if(wl>.02){const ux=wantX/wl,uz=wantZ/wl,vp=b.vx*ux+b.vz*uz,vqx=b.vx-ux*vp,vqz=b.vz-uz*vp,d=wl-vp;
    const rate=d>0?(vp<-.05?5.5:(wl>2.5?2.6:4.2)):(wl>2.5?3.4:5),nvp=vp+cl(d,-rate*h,rate*h),ql=Math.hypot(vqx,vqz),nq=Math.max(0,ql-(3.5+1.2*ql)*h);
    b.vx=ux*nvp;b.vz=uz*nvp;if(ql>1e-6){b.vx+=vqx*nq/ql;b.vz+=vqz*nq/ql}}
  else{const s0=Math.hypot(b.vx,b.vz),rate=1.5+1.3*ss(s0/4.2),k=s0>1e-6?Math.max(0,s0-rate*h)/s0:0;b.vx*=k;b.vz*=k}
  b.x+=(b.vx+b.kx)*h;b.z+=(b.vz+b.kz)*h;const kd=Math.exp(-7*h);b.kx*=kd;b.kz*=kd;
  if(constrain){const r=constrain(b.x,b.z);if(r.hit){if(r.x!==b.x)b.vx=0;if(r.z!==b.z)b.vz=0;b.x=r.x;b.z=r.z}}}
return{newBody,step}})();
if(typeof module!=='undefined')module.exports=MoveSim;if(typeof window!=='undefined')window.MoveSim=MoveSim;
