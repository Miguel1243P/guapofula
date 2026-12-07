/* CombatPose — capa procedural de combate sobre la pose de GaitCore (matemática pura, sin Three.js).
   Cinemática directa (FK) con las longitudes reales del rig + IK de 2 huesos para brazos (golpes, guardia, victoria) y piernas (patadas).
   Espacio: el del rig (+Y arriba, el personaje mira a +Z, su izquierda es +X). Un solo escritor por hueso: este módulo reemplaza
   (con mezcla por peso) los cuaterniones de brazos/piernas/torso que dejó GaitCore en out.q; nunca modifica los arrays en sitio. */
const CombatPose=(()=>{
const {qmul,qinv,qrot,qx,qy,qyxz}=GaitCore.q,{add,sub,mul,dot,cross,len,norm}=GaitCore.v;
const PAR={Spine:'Hips',Chest:'Spine',UpperChest:'Chest',LeftShoulder:'UpperChest',LeftUpperArm:'LeftShoulder',LeftLowerArm:'LeftUpperArm',LeftHand:'LeftLowerArm',
  RightShoulder:'UpperChest',RightUpperArm:'RightShoulder',RightLowerArm:'RightUpperArm',RightHand:'RightLowerArm',
  LeftUpperLeg:'Hips',LeftLowerLeg:'LeftUpperLeg',LeftFoot:'LeftLowerLeg',RightUpperLeg:'Hips',RightLowerLeg:'RightUpperLeg',RightFoot:'RightLowerLeg'};
const ORDER=Object.keys(PAR),I=[0,0,0,1],cl=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,ss=t=>{t=cl(t,0,1);return t*t*(3-2*t)};
const vl=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const nl=(a,b,t)=>{if(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]<0)b=[-b[0],-b[1],-b[2],-b[3]];const r=[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t),lerp(a[3],b[3],t)],l=Math.hypot(...r)||1;return[r[0]/l,r[1]/l,r[2]/l,r[3]/l]};
const qarc=(a,b)=>{const d=dot(a,b);if(d<-.99999){let ax=cross([1,0,0],a);if(len(ax)<1e-3)ax=cross([0,1,0],a);ax=norm(ax);return[ax[0],ax[1],ax[2],0]}
  const c=cross(a,b),r=[c[0],c[1],c[2],1+d],l=Math.hypot(...r);return[r[0]/l,r[1]/l,r[2]/l,r[3]/l]};
/* skeleton offsets: sk[name] = posición local del hueso (T-pose) */
function fk(sk,q,hp){const W={Hips:{p:hp,r:q.Hips||I}};for(const n of ORDER){const pw=W[PAR[n]];W[n]={p:add(pw.p,qrot(pw.r,sk[n])),r:qmul(pw.r,q[n]||I)}}return W}
/* IK de 2 huesos: coloca `end` en `T`. Devuelve {qU,qL,E,T} (cuaterniones locales de los dos huesos y posición del codo/rodilla). */
function ik2(sk,W,q,U,L,E,T,pole){
  const R=W[U].p,l1=len(sk[L]),l2=len(sk[E]);let v=sub(T,R),d=cl(len(v),.05,l1+l2-1e-3);const dir=norm(v,[0,0,1]);
  let pv=sub(pole,mul(dir,dot(pole,dir)));pv=len(pv)<1e-4?norm(cross(dir,[0,1,0]),[1,0,0]):norm(pv);
  const a=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-a*a)),Ep=add(add(R,mul(dir,a)),mul(pv,h)),Tp=add(R,mul(dir,d));
  const d0=qrot(W[U].r,norm(sk[L])),newU=qmul(qarc(d0,norm(sub(Ep,R))),W[U].r),qU=qmul(qinv(W[PAR[U]].r),newU);
  const lr=qmul(newU,q[L]||I),d1=qrot(lr,norm(sk[E])),newL=qmul(qarc(d1,norm(sub(Tp,Ep))),lr),qL=qmul(qinv(newU),newL);
  return{qU,qL,E:Ep,T:Tp,rL:newL}}
/* v = Combatant.vis(). Modifica out.q y devuelve {fall} para que Fighter incline el rig entero (derribo/KO). */
function apply(sk,out,v){
  const q=out.q,hp=out.hipsPos,m=v.move,p=v.p,P=Math.max(p,0),kick=m&&m.type==='kick',punch=m&&m.type==='punch';
  const wLeg=kick?cl(Math.max(-p/.35,p*1.4),0,1):0,alive=1-v.fall;
  /* --- torso: giro del golpe, inclinación por impacto/patada/cansancio --- */
  let twist=0,lean=0;
  if(punch)twist=(m.hand===0?-1:1)*.5*p;               // el hombro del brazo que golpea avanza
  if(kick)twist=(m.leg===0?1:-1)*.12*p;
  lean+=.5*v.hit+.35*v.stag+.25*wLeg-.32*v.exh-.07*v.block;   // + = hacia atrás
  if(v.win)lean-=.0;
  const wob=v.stag?.12*Math.sin(performance_now()*.012):0;
  for(const[n,k]of[['Spine',.3],['Chest',.4],['UpperChest',.3]])q[n]=qmul(q[n]||I,qyxz(twist*k,-lean*k+wob*k,0));
  q.Head=qmul(q.Head||I,qyxz(0,.25*v.hit-.2*v.exh,0));
  const W=fk(sk,q,hp),chR=W.UpperChest.r,fwd=qrot(chR,[0,0,1]),lat=qrot(chR,[1,0,0]),up=[0,1,0];
  /* --- brazos --- */
  for(const s of[0,1]){const pre=s?'Right':'Left',sg=s?-1:1,U=pre+'UpperArm',L=pre+'LowerArm',sh=W[U].p;
    const at=(f,u,l)=>add(add(add(sh,mul(fwd,f)),mul(up,u)),mul(lat,l*sg));       // l>0: hacia fuera
    let T=at(.20+(s?0:.04),.16,-.10),w=.9;                                          // guardia
    if(v.block)T=vl(T,at(.20,.30,-.17),v.block);
    if(punch&&m.hand===s){const ext=m.hook?at(.30,.02,-.30):at(.45,.0,-.02),ch=at(.10,.08,-.10);T=p>=0?vl(T,ext,p):vl(T,ch,-p/.35);w=1}
    if(v.exh||v.stag){T=vl(T,at(.06,-.50,.05),Math.max(v.exh*.8,v.stag));}
    if(v.win)T=vl(T,at(.04,.64,.14),v.win);
    const pole=add(add([0,-1,0],mul(lat,.5*sg)),mul(fwd,-.1)),r=ik2(sk,W,q,U,L,pre+'Hand',T,pole),wt=w*alive*(1-.85*v.hit);
    q[U]=nl(q[U]||I,r.qU,wt);q[L]=nl(q[L]||I,r.qL,wt)}
  /* --- pierna de patada --- */
  if(kick&&wLeg>0){const pre=m.leg?'Right':'Left',sg=m.leg?-1:1,U=pre+'UpperLeg',L=pre+'LowerLeg',hip=W[U].p,hf=qrot(W.Hips.r,[0,0,1]),hl=qrot(W.Hips.r,[1,0,0]);
    const at=(f,u,l)=>add(add(add(hip,mul(hf,f)),mul(up,u)),mul(hl,l*sg));
    const ch=at(.26,-.40,.04),ext=m.round?at(.50,-.06,-.38):at(.70,-.12,0),T=vl(ch,ext,P),r=ik2(sk,W,q,U,L,pre+'Foot',T,add(hf,[0,.3,0])),wt=wLeg*alive;
    q[U]=nl(q[U]||I,r.qU,wt);q[L]=nl(q[L]||I,r.qL,wt);q[pre+'Foot']=nl(q[pre+'Foot']||I,qinv(r.rL),wt)}
  return{fall:v.fall}}
let performance_now=()=>typeof performance!=='undefined'?performance.now():0;
return{apply,fk,ik2,PAR,ORDER}})();
if(typeof module!=='undefined')module.exports=CombatPose;if(typeof window!=='undefined')window.CombatPose=CombatPose;
