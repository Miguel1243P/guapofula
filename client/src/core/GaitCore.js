/* GaitCore — extraído SIN CAMBIOS de locomocion_lowpoly_v12_muros.html (bloque GaitCore completo). */
const GaitCore=(()=>{
const {sin,cos,sqrt,atan2,abs,min,max,PI,exp,log}=Math,TAU=PI*2;
const clamp=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,sstep=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const damp=(k,dt)=>1-exp(-k*dt),frac=x=>x-Math.floor(x);
const wrapPi=a=>atan2(sin(a),cos(a));
/* ---- vec ---- */
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>sqrt(dot(a,a)),norm=(a,f=[0,0,1])=>{const l=len(a);return l<1e-9?f.slice():[a[0]/l,a[1]/l,a[2]/l]};
const mix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)],fin=a=>Number.isFinite(a[0])&&Number.isFinite(a[1])&&Number.isFinite(a[2]);
/* ---- quat ---- */
const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const qinv=q=>[-q[0],-q[1],-q[2],q[3]],QI=[0,0,0,1];
const qax=(ax,a)=>{const s=sin(a/2);return[ax[0]*s,ax[1]*s,ax[2]*s,cos(a/2)]};
const qx=a=>[sin(a/2),0,0,cos(a/2)],qy=a=>[0,sin(a/2),0,cos(a/2)],qz=a=>[0,0,sin(a/2),cos(a/2)];
const qrot=(q,v)=>{const u=[q[0],q[1],q[2]],t=mul(cross(u,v),2);return add(add(v,mul(t,q[3])),cross(u,t))};
const qnorm=q=>{const l=sqrt(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3])||1;return[q[0]/l,q[1]/l,q[2]/l,q[3]/l]};
function qbasis(x,y,z){ // columnas de la matriz de rotación
  const m11=x[0],m12=y[0],m13=z[0],m21=x[1],m22=y[1],m23=z[1],m31=x[2],m32=y[2],m33=z[2],tr=m11+m22+m33;let s,q;
  if(tr>0){s=.5/sqrt(tr+1);q=[(m32-m23)*s,(m13-m31)*s,(m21-m12)*s,.25/s]}
  else if(m11>m22&&m11>m33){s=2*sqrt(1+m11-m22-m33);q=[.25*s,(m12+m21)/s,(m13+m31)/s,(m32-m23)/s]}
  else if(m22>m33){s=2*sqrt(1+m22-m11-m33);q=[(m12+m21)/s,.25*s,(m23+m32)/s,(m13-m31)/s]}
  else{s=2*sqrt(1+m33-m11-m22);q=[(m13+m31)/s,(m23+m32)/s,.25*s,(m21-m12)/s]}
  return qnorm(q)}
const qyxz=(yaw,pitch,roll)=>qmul(qmul(qy(yaw),qx(pitch)),qz(roll));
const qslerp=(a,b,t)=>{let c=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];if(c<0){b=[-b[0],-b[1],-b[2],-b[3]];c=-c}
  if(c>.9995)return qnorm([lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t),lerp(a[3],b[3],t)]);
  const th=Math.acos(c),s=sin(th),wa=sin((1-t)*th)/s,wb=sin(t*th)/s;return[a[0]*wa+b[0]*wb,a[1]*wa+b[1]*wb,a[2]*wa+b[2]*wb,a[3]*wa+b[3]*wb]};

/* ---- geometría del pie (relativa al tobillo, plano z=adelante, y=arriba) ---- */
const ANK_H=.0819,BALL=[.1456,-.0819],HEEL=[-.075,-.0819]; // [z,y]
function pivotDisp(th,pv){ // desplazamiento del tobillo al rotar th (+ = puntas abajo) alrededor del pivote
  const a=[-pv[0],-pv[1]],c=cos(th),s=sin(th); // a = tobillo - pivote en (z,y)
  const y=a[1]*c-a[0]*s,z=a[1]*s+a[0]*c;return[z-a[0],y-a[1]]}

/* ======================================================================
   create(skel, groundFn?) — skel: {Hips:[x,y,z] (pos local), UpperLegL..., etc.}
   Se leen solo longitudes/desplazamientos del esqueleto.
   ====================================================================== */
function create(sk){
  const hipOff=sk.hipOff,l1=sk.l1,l2=sk.l2,L=l1+l2;     // hipOff: [x,y,z] del muslo izq. respecto a Hips
  const S={mode:'idle',phi:0,g:0,gT:0,t:0,hy:null,base:null,sway:0,roll:0,lean:0,leanA:0,hyaw:0,swayI:0,idleSw:0,
    armA:[0,0],pole:[[0,0,1],[0,0,1]],qp:{},feet:[0,1].map(i=>({s:i?-1:1,pos:[0,0,0],yaw:0,n:[0,1,0],nc:[0,1,0],pl:true,s_:0,from:[0,0,0],to:[0,0,0],fromYaw:0,toYaw:0,nTo:[0,1,0],
      dur:.34,peak:.05,duty:.62,td:true,pitch:0,pitchPrev:0,toe:0,wB:1,wH:1,idle:false,thEnd:.5}))};
  const P={walkDuty:.6};
  const FWv=y=>[sin(y),0,cos(y)],LVv=y=>[cos(y),0,-sin(y)];
  const home=(f,c,yaw,w)=>{const lv=LVv(yaw);return[c.pos[0]+lv[0]*f.s*w,0,c.pos[2]+lv[2]*f.s*w]};

  /* ---- plantar pie en el suelo ---- */
  function plant(f,gr){const g=gr(f.pos[0],f.pos[2]);f.pos[1]=(c_&&Math.abs(g.y-c_.pos[1])>.5)?c_.pos[1]:g.y;f.n=g.n.slice()}

  function reset(c,gr){
    S.mode='idle';S.still=0;S.phi=0;S.g=0;S.gT=0;S.hy=null;S.base=null;S.sway=0;S.roll=0;S.lean=0;S.leanA=0;S.hyaw=0;S.armA=[0,0];S.pole=[[0,0,1],[0,0,1]];S.qp={};
    for(const f of S.feet){const h=home(f,c,c.yaw,.12);f.pos=[h[0],0,h[2]];f.yaw=c.yaw+f.s*.06;f.pl=true;f.td=true;f.pitch=0;f.toe=0;f.wB=f.wH=1;f.idle=false;plant(f,gr);f.nc=f.n.slice()}}

  /* ---- parámetros de marcha según velocidad ---- */
  /* Tablas de marcha humana. Valores y límites verificados con banco de pruebas sin navegador (cadencia, apoyo, alcance de pierna, rodilla, pelvis) */
  const CAD=[[0,1.05],[.4,1.2],[.8,1.5],[1,1.65],[1.3,1.88],[1.6,2.05],[2,2.3],[2.5,2.55],[3,2.72],[4.2,2.98],[6,3.2]],DUTY=[[0,.64],[1,.62],[1.3,.60],[1.7,.56],[2,.52],[2.4,.46],[3,.40],[3.6,.36],[4.2,.33],[6,.28]];
  function tab(t,x){if(x<=t[0][0])return t[0][1];for(let i=1;i<t.length;i++)if(x<=t[i][0]){const a=t[i-1],b=t[i];return lerp(a[1],b[1],sstep((x-a[0])/(b[0]-a[0])))}return t[t.length-1][1]}
  function params(v){
    const r=sstep((v-1.4)/1); // transición marcha→carrera gradual (1.4–2.4 m/s), sin salto de patrón
    const fStep=tab(CAD,v)*(1+.103*sstep((v-1.4)/2.6)),T=2/fStep*(1+.18*(S.cr||0)); // T = ciclo completo (2 pasos). Cadencia humana por velocidad (~99 ppm a 1 m/s, 113 a 1.3, 147 a 2.2, 176 a 3, 200 a 4.2), corregida +10 % a alta velocidad por la longitud de pierna del modelo
    const duty=tab(DUTY,v)*(1-.16*sstep((v-1.8)/1.8)); // factor de apoyo: .62 marcha lenta → ~.5 en la transición → ~.29 en carrera rápida
    return{vFinal:.55,r,T,duty,Tst:duty*T,Tsw:(1-duty)*T,lead:lerp(.457,.4,r)*lerp(.383,1,sstep(v/1.536))*(1-.25*(S.cr||0)),leadCap:lerp(.425,.35,r)*lerp(.383,1,sstep(v/1.536))*(1-.25*(S.cr||0)),clr:lerp(.11,.2,r)*(1-.45*(S.cr||0)),
      thTO:lerp(.5,.85,r),thMid:lerp(.15,.55,r),thHS:lerp(-.2,-.04,r),uHeel:lerp(.45,.55,r),
      lat:lerp(.108,.085,r)*(1+.14*(S.wpS||0))*(1+.22*(S.cr||0)),toeOut:lerp(.07,.02,r)}}

  /* ---- inicio de balanceo ---- */
  function beginSwing(f,c,gr,gp,idle,dur){
    f.pl=false;f.tInit=false;f.dW=null;f.idle=idle;f.s_=0;f.from=f.pos.slice();f.fromYaw=f.yaw;f.nFrom=f.n.slice();f.thEnd=f.pitch;
    if(idle)f.dur=dur||.34}
  function swingTarget(f,c,gr,gp,vel,remain,idle){
    let tx,tz,ty;
    if(idle){const h=home(f,c,c.yaw,.12);tx=h[0];tz=h[2];f.toYaw=c.yaw+f.s*.06}
    else{
      const ac=c.acc,px=c.pos[0]+vel[0]*remain+.5*ac[0]*remain*remain,pz=c.pos[2]+vel[2]*remain+.5*ac[2]*remain*remain,fw=FWv(c.yaw),lv=LVv(c.yaw);
      const vx=vel[0]+ac[0]*remain,vz=vel[2]+ac[2]*remain,v=sqrt(vx*vx+vz*vz);
      const lead=min(gp.lead*v*gp.Tst,gp.leadCap),ux=v>.05?vx/v:fw[0],uz=v>.05?vz/v:fw[2]; // avance según la dirección real del movimiento (válido hacia atrás)
      tx=px+ux*lead+lv[0]*f.s*gp.lat;tz=pz+uz*lead+lv[2]*f.s*gp.lat;
      // límite de alcance horizontal respecto a la cadera prevista
      let dx=tx-px,dz=tz-pz;const r=sqrt(dx*dx+dz*dz);if(r>.564){dx*=.564/r;dz*=.564/r}
      // el pie nunca cruza la línea media: mantiene al menos .075 m hacia su lado
      const lat=dx*lv[0]+dz*lv[2],mn=.09;if(f.s*lat<mn){const k=f.s*mn-lat;dx+=lv[0]*k;dz+=lv[2]*k}
      tx=px+dx;tz=pz+dz;
      f.toYaw=c.yaw+f.s*gp.toeOut}
    for(let k=0;k<6&&gr(tx,tz).y>c.pos[1]+.5;k++){tx+=(c.pos[0]-tx)*.3;tz+=(c.pos[2]-tz)*.3} /* un muro no es suelo: el pie se aparta del obstáculo */
    const g=gr(tx,tz);ty=Math.abs(g.y-c.pos[1])>.5?c.pos[1]:g.y; /* desnivel > 0.5 m: el pie se queda a la altura actual (borde de caída u obstáculo) */
    f.to=f.tInit?mix(f.to,[tx,ty,tz],1-exp(-20*dtS)):[tx,ty,tz];f.tInit=true;f.nTo=g.n.slice();
    // pico del arco: por encima del punto más alto del recorrido
    let mx=max(f.from[1],ty);for(let i=1;i<=3;i++){const gy_=gr(lerp(f.from[0],tx,i/3),lerp(f.from[2],tz,i/3)).y;if(Math.abs(gy_-c.pos[1])<=.5)mx=max(mx,gy_)} /* los muros no cuentan como escalón: el arco no se eleva sobre ellos */
    f.peak=mx+(idle?.05:gp.clr)}
  let c_=null,dtS=1/60;
  function swingPose(f,s){
    const e=sstep(clamp((s-.05)/.95,0,1)); // el pie despega un poco antes de avanzar
    f.pos[0]=lerp(f.from[0],f.to[0],e);f.pos[2]=lerp(f.from[2],f.to[2],e);
    const u=Math.pow(s,.5);/* el pie sube pronto tras el despegue: la pierna llega a su alcance */f.pos[1]=u<.5?lerp(f.from[1],f.peak,sstep(u*2)):lerp(f.peak,f.to[1],sstep(u*2-1));
    let w=wrapPi(f.toYaw-f.fromYaw);if(f.dW!=null&&abs(w-f.dW)>PI)w+=w<f.dW?TAU:-TAU;f.dW=w;f.yaw=f.fromYaw+w*sstep(s); // giro continuo del pie (sin saltos de ±π)
    if(c_){ // circunducción lateral leve (más en giros) + separación respecto al pie de apoyo
      const lv=LVv(c_.yaw),b=(.012+min(.02,abs(c_.yawRate)*.012))*sin(PI*s);f.pos[0]+=lv[0]*f.s*b;f.pos[2]+=lv[2]*f.s*b;
      const o=S.feet[f.s>0?1:0]; // separación lateral continua respecto al pie de apoyo (sin saltos)
      if(o.pl){const g=f.s*((f.pos[0]-o.pos[0])*lv[0]+(f.pos[2]-o.pos[2])*lv[2]),mn=.14,dy=f.pos[1]-o.pos[1];
        if(g<mn&&dy<.3){const k=(mn-g)*sstep((.3-dy)/.1);f.pos[0]+=lv[0]*f.s*k;f.pos[2]+=lv[2]*f.s*k}}}}
  function land(f,gr){const ex=f.pos[0]-f.to[0],ez=f.pos[2]-f.to[2];if(ex*ex+ez*ez>.0144)f.pos=f.to.slice();f.yaw=f.toYaw;f.pl=true;f.td=true;plant(f,gr)}

  /* ======================================================================
     step(dt, c): c = {pos:[x,y,z], yaw, vel:[x,0,z], acc:[x,0,z], yawRate, turnErr, want, ground(x,z)->{y,n}}
     ====================================================================== */
  function step(dt,c){
    c_=c;dtS=dt;S.wpS=c.wp||0;S.cr=c.crouch||0;const gr=c.ground,v=sqrt(c.vel[0]*c.vel[0]+c.vel[2]*c.vel[2]),gp=params(v),F=S.feet,fw=FWv(c.yaw),lv=LVv(c.yaw);
    S.t+=dt;
    const ov=(c.ovr&&c.ovr.w>.001)?c.ovr:null; // override (salto / trepada): los pies y la pelvis los dicta ACT
    S.kl=(S.kl||0)+((ov&&ov.kneeLock?1:0)-(S.kl||0))*damp(14,dt); // rodilla-bisagra: entra y sale de forma suave
    if(ov){S.mode='idle';S.gT=0;S.g+=(0-S.g)*damp(8,dt);S.ovA=true;
      for(let i=0;i<2;i++){const f=F[i],t=ov.feet[i],k=damp(ov.k||45,dt);f.pl=false;f.idle=false;f.tInit=false;f.s_=.5;f.td=true;
        f.pos=[lerp(f.pos[0],t.p[0],k),lerp(f.pos[1],t.p[1],k),lerp(f.pos[2],t.p[2],k)];f.yaw+=wrapPi(c.yaw-f.yaw)*k;f.pitch+=(t.pitch-f.pitch)*damp(25,dt);f.pitchS=f.pitch;f.wB=f.wH=1;f.n=[0,1,0];f.nc=[0,1,0];f.thEnd=f.pitch}
    }else{
    if(S.ovA){S.ovA=false;S.base=null;S.mode='idle';S.still=0;for(const f of F){f.pl=true;f.idle=false;f.td=true;f.pitch=0;f.thEnd=0;f.pitchS=0;f.wB=f.wH=1;plant(f,gr);f.nc=f.n.slice()}
      if(v>1.2){const rel=F.map(f=>(f.pos[0]-c.pos[0])*fw[0]+(f.pos[2]-c.pos[2])*fw[2]),lf=rel[0]>=rel[1]?0:1,sf=1-lf; /* aterrizaje en carrera: el pie adelantado apoya y el otro sigue en balanceo, sin parada */
        S.mode='move';S.g=.6;S.phi=frac(.03-(lf?.5:0));F[0].duty=F[1].duty=gp.duty;F[lf].td=true;F[sf].td=false;beginSwing(F[sf],c,gr,gp,false)}} // fin del override: los pies se plantan donde están
    /* ---- modo ---- */
    const bothPl=F[0].pl&&F[1].pl;
    if(S.mode==='idle'&&v>.18&&(c.want>.05||v>.6)){ // arrancar: el pie trasero da el primer paso
      const sw=F.findIndex(f=>!f.pl);
      if(sw>=0){ // un pie ya estaba en balanceo (último paso): se continúa su arco sin saltos
        const f=F[sw],s=clamp(f.s_,0,.98);f.idle=false;f.s_=s;S.phi=frac(gp.duty+s*(1-gp.duty)-(sw?.5:0));F[0].duty=F[1].duty=gp.duty;F[sw?0:1].td=false}
      else{const rel=F.map(f=>(f.pos[0]-c.pos[0])*fw[0]+(f.pos[2]-c.pos[2])*fw[2]),lead=rel[0]>=rel[1]?0:1;
        S.phi=lead===0?frac(gp.duty+.5)+.0001:gp.duty+.0001;F[0].duty=F[1].duty=gp.duty;F[0].td=F[1].td=false}
      S.mode='move'}
    S.still=v<.09?(S.still||0)+dt:0;
    if(S.mode==='move'&&v<.09&&bothPl&&(c.want<.05||S.still>.3)){S.mode='idle'}
    S.gT=S.mode==='move'?1:0;S.g+=(S.gT-S.g)*damp(S.gT?10:5,dt);

    const stopReq=c.want<.05;
    /* ---- fase y eventos de pies ---- */
    if(S.mode==='move'){
      const prev=S.phi;S.phi=frac(S.phi+dt/gp.T);
      for(let i=0;i<2;i++){const f=F[i],off=i?.5:0,psi=frac(S.phi+off),psiP=frac(prev+off);
        if(psi<psiP){ // cruce de fase 0 => toque de suelo
          if(!f.pl)land(f,gr);f.duty=gp.duty;f.td=true}
        const duty=f.duty;
        if(f.pl&&psi>=duty){
          // detención: con la entrada soltada y poca velocidad, el siguiente despegue es el último paso (hacia la posición de reposo)
          if(stopReq&&v<gp.vFinal&&F[1-i].pl){beginSwing(f,c,gr,gp,true,.3+.25*clamp(v/.55,0,1));S.mode='idle';break}
          beginSwing(f,c,gr,gp,false)}
        f.psi=psi;
        if(!f.pl){const s=clamp((psi-duty)/(1-duty),0,.9999);f.s_=s;
          swingTarget(f,c,gr,gp,c.vel,(1-s)*gp.Tsw,false);swingPose(f,s)}
        else{const g_=gr(f.pos[0],f.pos[2]);f.pos[1]=(Math.abs(g_.y-c.pos[1])>.5)?c.pos[1]:g_.y;f.n=g_.n.slice()}}
    }else{
      // reposo: un pie a la vez vuelve a su sitio si se ha desplazado
      let sw=F.find(f=>!f.pl);
      for(const f of F)if(!f.pl){f.s_+=dt/f.dur;swingTarget(f,c,gr,gp,c.vel,max(0,(1-f.s_)*f.dur),true);swingPose(f,min(f.s_,1));if(f.s_>=1)land(f,gr)}
      else{const g=gr(f.pos[0],f.pos[2]);f.pos[1]=(Math.abs(g.y-c.pos[1])>.5)?c.pos[1]:g.y;f.n=g.n.slice()}
      if(F[0].pl&&F[1].pl){
        let best=null,bd=0;
        for(const f of F){const h=home(f,c,c.yaw,.12),d=sqrt((f.pos[0]-h[0])**2+(f.pos[2]-h[2])**2),dy=abs(wrapPi(f.yaw-(c.yaw+f.s*.06)));
          const sc=max(d/.1,dy/.5);if(sc>1&&sc>bd){bd=sc;best=f}}
        if(best){beginSwing(best,c,gr,gp,true,.3+.05*bd>.5?.5:.3+.05*bd)}}
    }
    for(const f of F){ // orientación del pie respecto a la superficie
      const tgt=f.pl?f.n:(f.s_>.7?f.nTo:[0,1,0]);f.nc=norm(mix(f.nc,tgt,damp(14,dt)),[0,1,0])}

    /* ---- pitch del pie (+ = puntas abajo) ---- */
    for(const f of F){
      if(S.mode==='move'||!f.idle||f.pl){
        if(f.pl){const u=clamp(f.psi!==undefined&&S.mode==='move'?f.psi/f.duty:0,0,1);
          let th=0;if(S.mode==='move'){const hs=gp.thHS;th=hs*(1-sstep(u/.15));if(u>gp.uHeel){const k=(u-gp.uHeel)/(1-gp.uHeel);th=gp.thTO*k*k}}
          f.pitch=th;f.wB=1;f.wH=1;f.thEnd=th}
        else{const s=f.s_;let th;
          if(s<.5)th=lerp(f.thEnd,gp.thMid,sstep(s*2));else th=lerp(gp.thMid,gp.thHS,sstep((s-.5)*2));
          f.pitch=th;f.wB=1-sstep(s/.3);f.wH=sstep((s-.7)/.3)}}
      else{const s=f.s_;f.pitch=lerp(f.thEnd,-.05,sstep(s));f.wB=1-sstep(s/.3);f.wH=sstep((s-.7)/.3)}
      if(f.pl&&S.mode==='idle'){f.pitch*=.0;f.thEnd=0}
      f.pitchS=f.pitch}

    } // fin override
    /* ---- pelvis ---- */
    const r=gp.r,gW=S.g,ph=S.phi,duty=gp.duty,wp=c.wp||0,aimW=c.aim||0; // wp: peso de arma equipada, aim: peso de apuntado

    const swf=F.find(f=>!f.pl&&f.idle);
    let baseT=(F[0].pos[1]+F[1].pos[1])/2;if(S.mode==='idle'||F[0].pl!==F[1].pl){const pl=F.filter(f=>f.pl);if(pl.length)baseT=pl.reduce((a,f)=>a+f.pos[1],0)/pl.length*.75+baseT*.25}
    if(S.base===null)S.base=baseT;S.base+=(baseT-S.base)*damp(9,dt);
    const hMean=lerp(.884,lerp(.862,.832,r),sstep(v/1.0))-.025*wp-.02*aimW-.17*S.cr; // postura de combate y agachado: pelvis más baja
    const amp=lerp(.018,-.028,sstep(r)),bob=amp*cos(2*TAU*(ph-duty/2))*gW*(1-.3*wp);
    let hyT=S.base+hMean+bob+ (swf?-.01:0)-(c.dip||0);
    const swayT=S.mode==='move'?lerp(.032,.016,r)*sin(TAU*(ph+.25-duty/2)):(swf?swf.s*.032*0+ -swf.s*.0:0);
    // en reposo con un pie en balanceo, la pelvis se carga sobre el pie de apoyo
    const idleShift=swf?-swf.s*.03:0,rollT=S.mode==='move'?lerp(.04,.05,r)*sin(TAU*(ph+.25-duty/2)):(swf?-swf.s*.025:0);
    S.sway+=((S.mode==='move'?swayT:idleShift)-S.sway)*damp(S.mode==='move'?30:8,dt);
    S.roll+=(rollT-S.roll)*damp(S.mode==='move'?30:8,dt);
    const hy_yaw=-lerp(.1,.15,r)*cos(TAU*ph)*gW*(1-.25*wp); // pelvis gira: la cadera del pie que avanza va por delante
    /* respiración / reposo */
    const br=sin(TAU*S.t/3.6)*(1-gW),weight=sin(TAU*S.t/9)*(1-gW);
    /* inclinación */
    const aF=c.acc[0]*fw[0]+c.acc[2]*fw[2],aL=c.acc[0]*lv[0]+c.acc[2]*lv[2];
    const vfw=c.vel[0]*fw[0]+c.vel[2]*fw[2],vl=max(vfw,0)+.35*abs(c.vel[0]*lv[0]+c.vel[2]*lv[2]);
    const leanT=clamp(.02+.05*sstep(vl/1.5)+.19*r*clamp(vl/max(v,.01),0,1)+clamp(aF*.05,-.14,.26),-.1,.5)*(1-.3*wp)+.42*S.cr+(c.lean||0); // agachado / aterrizaje / trepada: torso adelantado
    S.lean+=(leanT-S.lean)*damp(7,dt);
    const bank=-clamp(c.yawRate*v*.06+aL*.0,-.2,.2);S.bankS=(S.bankS||0)+(bank-(S.bankS||0))*damp(6,dt);

    /* reach clamp: la pelvis nunca sube más de lo que permiten los pies de apoyo */
    const pelvQ_noT=null;
    const qPitchH=S.lean*.3;
    const qH=qyxz(hy_yaw,qPitchH,S.roll+S.bankS*.0),qRig=qy(c.yaw),qHW=qmul(qRig,qH);
    const hipW=i=>qrot(qHW,[hipOff[0]*(i?-1:1),hipOff[1],hipOff[2]]);
    const pxz=[c.pos[0]+lv[0]*S.sway,c.pos[2]+lv[2]*S.sway];
    // pie de apoyo fuera de alcance (frenadas/giros muy bruscos): se recoge hacia la cadera en vez de forzar el IK
    S.drag=0;for(let i=0;i<2;i++){const f=F[i];if(!f.pl)continue;const o=hipW(i),dx=f.pos[0]-(pxz[0]+o[0]),dz=f.pos[2]-(pxz[1]+o[2]),d=sqrt(dx*dx+dz*dz);
      if(d>.5){const k=(d-.5)/d;f.pos[0]-=dx*k;f.pos[2]-=dz*k;S.drag=1}}
    let lim=1e9;const Lm=L*.985;
    const anklesTmp=F.map(f=>ankleOf(f));
    for(let i=0;i<2;i++){const f=F[i];if(!f.pl&&f.s_<.55)continue;
      const o=hipW(i),hx=pxz[0]+o[0],hz=pxz[1]+o[2],a=anklesTmp[i],h2=(a[0]-hx)**2+(a[2]-hz)**2,
        li=a[1]+sqrt(max(0,Lm*Lm-h2))-o[1];lim=min(lim,li)}
    const sm=(a,b,k)=>b>1e8?a:-k*log(exp(-a/k)+exp(-b/k));
    let hy=sm(hyT,lim,.012);
    if(S.hy===null||!Number.isFinite(S.hy))S.hy=hy;
    if(ov)S.hy+=(ov.hy-S.hy)*damp(ov.hk||90,dt);else S.hy+=clamp((hy-S.hy)*damp(68.46,dt),-(1+4*(c.fast||0))*dt,(1+4*(c.fast||0))*dt); // sin saltos: la pelvis sigue el límite de alcance con velocidad acotada
    if(!Number.isFinite(S.hy))S.hy=c.pos[1]+.85;

    /* ---- salida de huesos (locales) ---- */
    const out={q:{},dbg:{}};
    const hipsWorld=[pxz[0],S.hy,pxz[1]];
    out.hipsPos=qrot(qinv(qRig),sub(hipsWorld,[c.pos[0],c.pos[1],c.pos[2]]));
    out.q.Hips=qH;
    // torso
    const yawSum=-(1+lerp(.9,1.3,r))*hy_yaw*1,rollSum=-S.roll*.9,wTw=wp*(c.wk===2?.14:.1)*(1+.5*aimW); // torso girado: hombro del arma adelante
    const lean=S.lean,pitchRest=lean*.7+.012*br;
    out.q.Spine=qyxz(yawSum*.3+wTw*.4,pitchRest*.35,rollSum*.4+S.bankS*.45+weight*.004);
    out.q.Chest=qyxz(yawSum*.4+wTw*.35,pitchRest*.35,rollSum*.3+S.bankS*.35);
    out.q.UpperChest=qyxz(yawSum*.3+wTw*.25,pitchRest*.3+.006*br,rollSum*.3+S.bankS*.2);
    // cabeza: estabilizada y con mirada anticipada hacia el giro
    const sumYaw=hy_yaw+yawSum,sumPitch=qPitchH+pitchRest,sumRoll=S.roll+rollSum+S.bankS;
    S.hyaw+=(clamp(c.turnErr*.6,-.55,.55)-S.hyaw)*damp(5,dt);
    const ny=-sumYaw*.4+S.hyaw*.4-wTw*.4,hyaw2=-sumYaw*.6+S.hyaw*.6-wTw*.6;
    out.q.Neck=qyxz(ny,-sumPitch*.35,-sumRoll*.35);
    out.q.Head=qyxz(hyaw2,-sumPitch*.45+.02*(1-gW)*sin(TAU*S.t/5.3)*.5,-sumRoll*.5+.015*(1-gW)*sin(TAU*S.t/6.1));
    out.q.LeftShoulder=qz(-.03*r-.01*br);out.q.RightShoulder=qz(.03*r+.01*br);
    // brazos
    const vA=sstep(v/1.5),amW=.5*vA,amR=1.0,amp2=lerp(amW,amR,r);
    for(let i=0;i<2;i++){const sd=i?-1:1,ph2=ph+(i?.5:0)+.04;
      const swing=cos(TAU*ph2)*amp2*gW+lerp(.0,.16,r)*gW-(ov?ov.armFwd:0); // + = atrás (Rx +)
      const fwdness=clamp(-swing/(amp2||1),0,1.2);
      const elbow=lerp(.24+.28*fwdness*vA,1.45+.12*fwdness,sstep(r*1.4))*1+(1-gW)*.04*br;
      const abd=1.2425-.14*r-.55*(ov?ov.armOut:0);
      const nm=i?'Right':'Left';
      out.q[nm+'UpperArm']=qmul(qx(swing+(1-gW)*.015*br),qz(-sd*abd));
      out.q[nm+'LowerArm']=qy(-sd*elbow);
      out.q[nm+'Hand']=qx(0)}
    /* ---- piernas: IK de 2 huesos resuelto en el sistema de la pelvis (plano de rodilla estable, límites, continuidad) ---- */
    const qHi=qinv(qHW),dMax=L*.985,dMin=.30;
    const solve=(i,extra)=>{
      const f=F[i],s=f.s,hp=[hipOff[0]*(i?-1:1),hipOff[1],hipOff[2]],Al=qrot(qHi,sub(ankleOf(f),hipsWorld));
      const d=sub(Al,hp);let dist=len(d),cd=norm(d,[0,-1,0]),lm=0;
      // cadera: flexión (+) y abducción (+) con límites anatómicos
      const aS=atan2(cd[2],-cd[1]),aF=atan2(s*cd[0],-cd[1]),cS=clamp(aS,-.75,1.5),cF=clamp(aF,-.3,.75);
      if(abs(cS-aS)>.04||abs(cF-aF)>.04)lm=1;
      if(cS!==aS||cF!==aF)cd=norm([s*Math.tan(cF),-1,Math.tan(cS)]);
      const dc=clamp(dist,dMin,dMax);if(abs(dc-dist)>.015)lm=1;dist=dc;
      // polo: rodilla hacia delante de la pelvis, girada hacia el pie (limitado) y algo hacia fuera
      const rel=clamp(wrapPi(f.yaw-(c.yaw+hy_yaw)),-.5,.5),ang=(1-(S.kl||0))*(rel*.55+s*(.1+extra)),p0=[sin(ang),0,cos(ang)]; // en el aire la rodilla es una bisagra: solo se dobla hacia delante, sin giro lateral
      
      let p=sub(p0,mul(cd,dot(p0,cd)));if(len(p)<.3){const q=S.pole[i];p=sub(q,mul(cd,dot(q,cd)))}
      p=norm(p,[0,0,1]);p=norm(mix(S.pole[i],p,1-exp(-40*dt)),p);p=norm(sub(p,mul(cd,dot(p,cd))),[0,0,1]);
      const ca=clamp((l1*l1+dist*dist-l2*l2)/(2*l1*dist),-1,1),sa=sqrt(1-ca*ca);
      return{f,hp,p,K:add(add(hp,mul(cd,l1*ca)),mul(p,l1*sa)),Ad:add(hp,mul(cd,dist)),hinge:norm(cross(p,cd)),dist,lm,err:len(sub(add(hp,mul(cd,dist)),Al)),
        flex:(PI-Math.acos(clamp((l1*l1+l2*l2-dist*dist)/(2*l1*l2),-1,1)))*180/PI,aS:aS*180/PI,aF:aF*180/PI}};
    const ko=ov?(ov.kneeOut||0):0;let LG=[solve(0,ko),solve(1,ko)];const kg=LG[0].K[0]-LG[1].K[0];
    if(kg<.15&&(S.kl||0)<.5){const ex=clamp((.15-kg)*5,0,.6)+ko;LG=[solve(0,ex),solve(1,ex)]} // rodillas demasiado juntas: se abre el plano de flexión
    const toW=v=>add(hipsWorld,qrot(qHW,v)),dbgF=[];
    LG.forEach((g,i)=>{const nm=i?'Right':'Left',f=g.f;S.pole[i]=g.p;
      const bone=dd=>{const y=mul(dd,-1);return qbasis(g.hinge,y,cross(g.hinge,y))},bT=bone(norm(sub(g.K,g.hp))),bS=bone(norm(sub(g.Ad,g.K))),qS=qmul(qHW,bS);
      out.q[nm+'UpperLeg']=bT;out.q[nm+'LowerLeg']=qmul(qinv(bT),bS);
      out.q[nm+'Foot']=qmul(qinv(qS),qmul(footFrame(f),qx(f.pitchS)));
      out.q[nm+'Toes']=qx(-clamp(max(f.pitchS,0)*f.wB,0,1.2)*.95);
      dbgF.push({pos:f.pos.slice(),pl:f.pl,hip:toW(g.hp),knee:toW(g.K),ankle:toW(g.Ad),flex:g.flex,aS:g.aS,aF:g.aF,reach:g.dist/L,lim:g.lm,err:g.err})});
    const lgp=F.map(f=>f.s*((f.pos[0]-c.pos[0])*lv[0]+(f.pos[2]-c.pos[2])*lv[2]));
    out.dbg={feet:dbgF,mode:S.mode,phi:S.phi,v,hy:S.hy,lim,hipsWorld,gp,bob,kgap:kg,lg:lgp,drag:S.drag,cross:lgp[0]<.02||lgp[1]<.02,settle:S.mode==='idle'&&F.some(f=>!f.pl),fstep:2/gp.T,stride:v*gp.T/2};
    for(const k in out.q){const q=out.q[k],p=S.qp[k]; // continuidad de signo de los cuaterniones
      if(p&&p[0]*q[0]+p[1]*q[1]+p[2]*q[2]+p[3]*q[3]<0){q[0]=-q[0];q[1]=-q[1];q[2]=-q[2];q[3]=-q[3]}S.qp[k]=q}
    return out}

  function footFrame(f){
    const u=norm(f.nc,[0,1,0]),f0=FWv(f.yaw);let fw=sub(f0,mul(u,dot(f0,u)));fw=norm(fw);
    const x=cross(u,fw);return qbasis(x,u,fw)}
  function ankleOf(f){
    const u=norm(f.nc,[0,1,0]),f0=FWv(f.yaw);let fw=norm(sub(f0,mul(u,dot(f0,u))));
    let dz=0,dy=0;
    if(f.pitch>0){const d=pivotDisp(f.pitch,BALL);dz+=d[0]*f.wB;dy+=d[1]*f.wB}
    else if(f.pitch<0){const d=pivotDisp(f.pitch,HEEL);dz+=d[0]*f.wH;dy+=d[1]*f.wH}
    return add(add(f.pos,mul(u,ANK_H+dy)),mul(fw,dz))}

  const LIMY=1.5; // rango natural de rotación de cadera respecto al pie apoyado (rad)
  function limitYaw(y){for(const f of S.feet){if(!f.pl)continue;const r=wrapPi(f.yaw-y);if(abs(r)>LIMY)y=f.yaw-Math.sign(r)*LIMY}return y}
  return{state:S,step,reset,params,pivotDisp,limitYaw}
}
return{create,v:{add,sub,mul,dot,cross,len,norm},q:{qmul,qinv,qrot,qx,qy,qz,qyxz,qbasis},clamp,lerp,sstep}
})();
if(typeof module!=='undefined')module.exports=GaitCore;if(typeof window!=='undefined')window.GaitCore=GaitCore;
