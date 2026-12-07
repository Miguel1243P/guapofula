const fs=require('fs'),assert=require('assert');
const Gait=require('../client/src/core/GaitCore.js'),Arena=require('../client/src/core/ArenaSystem.js');
let ok=0;const t=(n,f)=>{try{f();console.log('OK  ',n);ok++}catch(e){console.log('FALLA',n,'->',e.message);process.exitCode=1}};
/* ---- GLB: medidas reales del rig para instanciar GaitCore ---- */
const b=fs.readFileSync(__dirname+'/../client/assets/character.glb'),jl=b.readUInt32LE(12),j=JSON.parse(b.slice(20,20+jl).toString());
const N=n=>j.nodes.find(x=>x.name===n),len=v=>Math.hypot(...v);
const hipOff=N('LeftUpperLeg').translation,l1=len(N('LeftLowerLeg').translation),l2=len(N('LeftFoot').translation);
console.log('rig: hipOff',hipOff,'l1',l1.toFixed(3),'l2',l2.toFixed(3));
const flat=()=>({y:0,n:[0,1,0]});
t('GaitCore se instancia por jugador (2 instancias independientes)',()=>{const a=Gait.create({hipOff,l1,l2}),c=Gait.create({hipOff,l1,l2});assert(a!==c&&a.state!==c.state)});
t('GaitCore: 10 s caminando a 1.3 m/s -> cuaterniones finitos y pies apoyando',()=>{
  const g=Gait.create({hipOff,l1,l2});g.reset({pos:[0,0,0],yaw:0},flat);let o,z=0,sw=0,prev=null;
  for(let i=0;i<600;i++){const h=1/60;z+=1.3*h;o=g.step(h,{pos:[0,0,z],yaw:0,vel:[0,0,1.3],acc:[0,0,0],yawRate:0,turnErr:0,want:1.3,ground:flat});
    for(const k in o.q)assert(o.q[k].every(Number.isFinite),'NaN en '+k);
    const pl=o.dbg.feet.map(f=>f.pl);if(prev&&(pl[0]!==prev[0]||pl[1]!==prev[1]))sw++;prev=pl}
  assert(sw>=8,'pocos cambios de apoyo: '+sw);console.log('     cambios de apoyo en 10 s:',sw)});
t('GaitCore: dos jugadores a la vez con entradas distintas no se contaminan',()=>{
  const A=Gait.create({hipOff,l1,l2}),B=Gait.create({hipOff,l1,l2});A.reset({pos:[0,0,0],yaw:0},flat);B.reset({pos:[0,0,0],yaw:0},flat);let zA=0,oB;
  for(let i=0;i<120;i++){zA+=4.2/60;A.step(1/60,{pos:[0,0,zA],yaw:0,vel:[0,0,4.2],acc:[0,0,0],yawRate:0,turnErr:0,want:4.2,ground:flat});
    oB=B.step(1/60,{pos:[0,0,0],yaw:0,vel:[0,0,0],acc:[0,0,0],yawRate:0,turnErr:0,want:0,ground:flat})}
  assert.strictEqual(oB.dbg.mode,'idle')});
/* ---- Arena ---- */
const R=Arena.create();
t('combatiente no sale del ring (1000 puntos aleatorios)',()=>{for(let i=0;i<1000;i++){const r=R.constrainFighter((Math.random()-.5)*40,(Math.random()-.5)*40);assert(R.inRing(r.x,r.z))}});
t('espectador no entra al ring ni a la barrera (1000 puntos aleatorios)',()=>{for(let i=0;i<1000;i++){const r=R.constrainSpectator((Math.random()-.5)*40,(Math.random()-.5)*40);assert(!R.inRing(r.x,r.z)&&!R.inBarrier(r.x,r.z),`(${r.x},${r.z})`)}});
t('espectador intentando teletransportarse al centro es rechazado',()=>{const v=R.validateMove('spectator',{x:6,z:0},{x:0,z:0},1);assert(!v.ok)});
t('paso de espectador dentro del ring es corregido a la frontera',()=>{const v=R.validateMove('spectator',{x:5,z:0},{x:4.2,z:0},1);assert(!v.ok&&!R.inRing(v.x,v.z)&&!R.inBarrier(v.x,v.z))});
t('combatiente puede moverse normalmente dentro',()=>{const v=R.validateMove('fighter',{x:0,z:0},{x:.1,z:0},1);assert(v.ok)});
t('separación de cápsulas deja distancia mínima',()=>{const a={x:0,z:0},b={x:.1,z:0};R.separate(a,b,.7);assert(Math.hypot(b.x-a.x,b.z-a.z)>=.6999)});
t('orientación hacia el oponente',()=>{assert(Math.abs(R.yawTo({x:0,z:0},{x:0,z:3}))<1e-9&&Math.abs(R.yawTo({x:0,z:0},{x:3,z:0})-Math.PI/2)<1e-9)});
t('objeto lanzado desde fuera aterriza dentro del ring y queda en reposo',()=>{const o={x:6,y:1.5,z:0,vx:-4,vy:2,vz:0};for(let i=0;i<600&&!o.landed;i++)R.throwStep(o,1/60);assert(o.landed);assert(R.inRing(o.x,o.z),`aterrizó en ${o.x.toFixed(2)},${o.z.toFixed(2)}`)});
console.log(`\n${ok} pruebas OK`);
