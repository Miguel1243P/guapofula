/* Fighter — un combatiente = estado de movimiento + instancia propia de GaitCore + rig clonado.
   Etapa 2: locomoción sobre suelo plano, orientación hacia el oponente (sin bloquear el strafe), límites del ring.
   La simulación (pos/vel/yaw) está separada de la presentación (applyPose) para poder moverla al servidor en la Etapa 6. */
class Fighter{
  constructor(T,model,id,tint){
    this.T=T;this.id=id;this.B={};this.skin=[];
    this.S={};model.traverse(o=>{if(o.name&&o.name.indexOf('Socket_')===0)this.S[o.name]=o;if(o.isBone)this.B[o.name]=o;if(o.isMesh){o.frustumCulled=false;if(o.isSkinnedMesh)this.skin.push(o)}});
    const need=['Hips','Spine','Chest','UpperChest','Neck','Head','LeftUpperLeg','LeftLowerLeg','LeftFoot','RightUpperLeg'];
    const miss=need.filter(n=>!this.B[n]);if(miss.length)throw new Error('Faltan huesos: '+miss.join(','));
    if(tint!=null)this.skin.forEach(m=>{m.material=m.material.clone();m.material.color.setHex(tint)}); // personalización simple sin tocar la geometría
    this.rig=new T.Group();this.rig.add(model);
    const B=this.B;
    this.gait=GaitCore.create({hipOff:B.LeftUpperLeg.position.toArray(),l1:B.LeftLowerLeg.position.length(),l2:B.LeftFoot.position.length()});
    this.kx=0;this.kz=0;this.vis=null;this.sk={};if(window.CombatPose)for(const n of CombatPose.ORDER)this.sk[n]=B[n].position.toArray();
    this.x=0;this.z=0;this.vx=0;this.vz=0;this.ax=0;this.az=0;this.yaw=0;this.yawRate=0;this.yerr=0;this.state='Quieto';this.speed=0;
    this.ground=()=>({y:0,n:[0,1,0]});
  }
  reset(x,z,yaw){this.kx=this.kz=0;this.vis=null;this.x=x;this.z=z;this.vx=this.vz=this.ax=this.az=0;this.yaw=yaw;this.yawRate=0;this.gait.reset({pos:[x,0,z],yaw},this.ground)}
  /* wantX/wantZ: velocidad deseada en mundo (m/s). faceYaw: yaw objetivo (hacia el oponente) o null. */
  motion(wantX,wantZ,faceYaw,h){
    const cl=GaitCore.clamp,wl=Math.hypot(wantX,wantZ),ox=this.vx,oz=this.vz,spd0=Math.hypot(ox,oz);
    if(wl>.02){const ux=wantX/wl,uz=wantZ/wl,vp=this.vx*ux+this.vz*uz,vqx=this.vx-ux*vp,vqz=this.vz-uz*vp,d=wl-vp;
      const rate=d>0?(vp<-.05?5.5:(wl>2.5?2.6:4.2)):(wl>2.5?3.4:5),nvp=vp+cl(d,-rate*h,rate*h),ql=Math.hypot(vqx,vqz),nq=Math.max(0,ql-(3.5+1.2*ql)*h);
      this.vx=ux*nvp;this.vz=uz*nvp;if(ql>1e-6){this.vx+=vqx*nq/ql;this.vz+=vqz*nq/ql}
    }else{const rate=1.5+1.3*GaitCore.sstep(spd0/4.2),k=spd0>1e-6?Math.max(0,spd0-rate*h)/spd0:0;this.vx*=k;this.vz*=k}
    this.x+=(this.vx+this.kx)*h;this.z+=(this.vz+this.kz)*h;const kd=Math.exp(-7*h);this.kx*=kd;this.kz*=kd; // kx/kz: empujón de golpes, esquivas y avances
    const a=Math.exp(-8*h);this.ax+=((this.vx-ox)/h-this.ax)*(1-a);this.az+=((this.vz-oz)/h-this.az)*(1-a);
    const sp=Math.hypot(this.vx,this.vz);let yerr=0,tgt=null;
    if(faceYaw!==null)tgt=faceYaw;else if(sp>.15)tgt=Math.atan2(this.vx,this.vz);
    if(tgt!==null){yerr=Math.atan2(Math.sin(tgt-this.yaw),Math.cos(tgt-this.yaw));
      const rm=GaitCore.lerp(7,faceYaw!==null?4.5:2.8,GaitCore.sstep(sp/4.2));
      this.yawRate+=(cl(yerr*9,-rm,rm)-this.yawRate)*(1-Math.exp(-10*h))}
    else this.yawRate*=Math.exp(-8*h);
    this.yaw+=this.yawRate*h;
    const yc=this.gait.limitYaw(this.yaw);if(yc!==this.yaw){this.yaw=yc;this.yawRate*=.6} // el cuerpo no gira más de ~85° respecto a un pie apoyado
    this.yerr=yerr;return wl}
  /* un paso de simulación (≤1/60 s) + marcha. `constrain(x,z)` -> {x,z} impone los límites del ring. */
  step(h,wantX,wantZ,faceYaw,constrain){
    const wl=this.motion(wantX,wantZ,faceYaw,h);
    if(constrain){const r=constrain(this.x,this.z);if(r.hit){if(r.x!==this.x)this.vx=0;if(r.z!==this.z)this.vz=0;this.x=r.x;this.z=r.z}}
    this.speed=Math.hypot(this.vx,this.vz);
    this.out=this.gait.step(h,{pos:[this.x,0,this.z],yaw:this.yaw,vel:[this.vx+this.kx,0,this.vz+this.kz],acc:[this.ax,0,this.az],yawRate:this.yawRate,turnErr:this.yerr,want:wl,ground:this.ground});
    return this.out}
  update(dt,wantX,wantZ,faceYaw,constrain){
    const n=Math.max(1,Math.ceil(dt*60-1e-6)),h=dt/n;for(let k=0;k<n;k++)this.step(h,wantX,wantZ,faceYaw,constrain);
    this.applyPose();this.label(wantX,wantZ)}
  applyPose(){const o=this.out,B=this.B;let fall=0;
    if(this.vis&&window.CombatPose)fall=CombatPose.apply(this.sk,o,this.vis).fall;
    else if(this.sp&&window.SpectatorPose)SpectatorPose.apply(this.sk,o,this.sp); // gestos de espectador (Etapa 5)
    for(const k in o.q){const b=B[k],q=o.q[k];if(b&&Number.isFinite(q[0]+q[1]+q[2]+q[3]))b.quaternion.set(q[0],q[1],q[2],q[3])}
    if(Number.isFinite(o.hipsPos[0]+o.hipsPos[1]+o.hipsPos[2]))B.Hips.position.set(o.hipsPos[0],o.hipsPos[1],o.hipsPos[2]);
    this.rig.position.set(this.x,.14*fall,this.z);this.rig.rotation.order='YXZ';this.rig.rotation.y=this.yaw;this.rig.rotation.x=-1.52*fall; // derribo/KO: el cuerpo entero cae de espaldas
    this.rig.updateMatrixWorld(true);for(const s of this.skin)s.skeleton.update()}
  label(wx,wz){const d=this.out.dbg,sp=this.speed,wl=Math.hypot(wx,wz);
    const f=this.vx*Math.sin(this.yaw)+this.vz*Math.cos(this.yaw),l=this.vx*Math.cos(this.yaw)-this.vz*Math.sin(this.yaw);
    this.state=d.settle?'Deteniéndose':sp<.08?(wl>.01?'Arrancando':'Quieto'):Math.abs(this.yerr)>1.0&&sp<1.2?'Girando':Math.abs(l)>Math.abs(f)*1.2?'Lateral':f<-.2?'Hacia atrás':sp>3?'Corriendo':'Caminando'}
}
if(typeof window!=='undefined')window.Fighter=Fighter;
