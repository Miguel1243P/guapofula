/* SpectatorPose — capa procedural de gestos de espectador sobre la pose de GaitCore (matemática pura, sin Three.js).
   Misma técnica que CombatPose (FK + IK de 2 huesos para los brazos, inclinación de torso, cabeza) con las longitudes reales del rig.
   v = {act:'cheer'|'boo'|..., t:segundos desde el inicio, k:peso 0..1}. Un solo escritor por hueso: mezcla por peso sobre out.q, sin tocar arrays en sitio. */
const SpectatorPose=(()=>{
const {qmul,qyxz}=GaitCore.q,{add,mul}=GaitCore.v,CP=CombatPose,I=[0,0,0,1],cl=(x,a,b)=>x<a?a:x>b?b:x;
const nl=(a,b,t)=>{if(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]<0)b=[-b[0],-b[1],-b[2],-b[3]];const r=[0,1,2,3].map(i=>a[i]+(b[i]-a[i])*t),l=Math.hypot(...r)||1;return r.map(x=>x/l)};
/* objetivos de mano respecto al hombro: [delante, arriba, hacia fuera]; null = no tocar ese brazo. lean>0 = pecho hacia atrás */
const POSES={
  cheer:t=>{const b=Math.sin(t*9);return{R:[.05,.44+.05*b,.16],L:[.05,.44-.05*b,.16],lean:.14,head:[0,-.12],twist:.05*b}},
  boo:t=>{const b=Math.sin(t*7);return{R:[.28,-.24,.12],L:[.28,-.24,.12],lean:-.05,head:[.25*b,.18],twist:0}},
  taunt:t=>({R:[.32,.30,.10+.1*Math.sin(t*10)],L:[.02,-.12,.26],lean:.18,head:[.15*Math.sin(t*5),-.1],twist:.1*Math.sin(t*4)}),
  clap:t=>{const s=.07+.07*Math.sin(t*15);return{R:[.34,.06,-.17+s*.5],L:[.34,.06,-.17+s*.5],lean:0,head:[0,0],twist:0}},
  point:()=>({R:[.62,.12,.02],L:null,lean:-.04,head:[0,0],twist:-.12}),
  shout:t=>({R:[.17,.32,.04],L:[.17,.32,.04],lean:.2+.04*Math.sin(t*12),head:[0,-.25],twist:0}),
  highfive:()=>({R:[.40,.40,.10],L:null,lean:.05,head:[0,0],twist:0}),
  gasp:t=>({R:[.12,.40,.10],L:[.12,.40,.10],lean:.22,head:[0,-.1],twist:0}),
  shock:t=>({R:[.12,.42,.12],L:[.12,.42,.12],lean:.26,head:[.05*Math.sin(t*14),-.05],twist:0}),
  cheer_r:t=>POSES.cheer(t)
};
POSES.cheer=POSES.cheer;
function apply(sk,out,v){const P=POSES[v.act];if(!P||!(v.k>0))return false;const q=out.q,hp=out.hipsPos,d=P(v.t),w=cl(v.k,0,1);
  for(const[n,k]of[['Spine',.3],['Chest',.4],['UpperChest',.3]])q[n]=nl(q[n]||I,qmul(q[n]||I,qyxz(d.twist*k,-d.lean*k,0)),w);
  q.Head=nl(q.Head||I,qmul(q.Head||I,qyxz(d.head[0],d.head[1],0)),w);
  const W=CP.fk(sk,q,hp),chR=W.UpperChest.r,{qrot}=GaitCore.q,fwd=qrot(chR,[0,0,1]),lat=qrot(chR,[1,0,0]),up=[0,1,0];
  for(const s of[0,1]){const T=s?d.R:d.L;if(!T)continue;const pre=s?'Right':'Left',sg=s?-1:1,U=pre+'UpperArm',L=pre+'LowerArm',sh=W[U].p;
    const tgt=add(add(add(sh,mul(fwd,T[0])),mul(up,T[1])),mul(lat,T[2]*sg)),pole=add(add([0,-1,0],mul(lat,.5*sg)),mul(fwd,-.1));
    const r=CP.ik2(sk,W,q,U,L,pre+'Hand',tgt,pole);q[U]=nl(q[U]||I,r.qU,w);q[L]=nl(q[L]||I,r.qL,w)}
  return true}
return{apply,POSES}})();
if(typeof module!=='undefined')module.exports=SpectatorPose;if(typeof window!=='undefined')window.SpectatorPose=SpectatorPose;
