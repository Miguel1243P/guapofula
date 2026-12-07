/* Prueba de Fighter.js con un THREE simulado mínimo (huesos reales leídos del GLB). Valida simulación + límites + orientación; NO valida el render. */
const fs=require('fs'),assert=require('assert');
global.window=global;const Gait=require('../client/src/core/GaitCore.js'),Arena=require('../client/src/core/ArenaSystem.js');global.GaitCore=Gait;
require('../client/src/player/Fighter.js');
const b=fs.readFileSync(__dirname+'/../client/assets/character.glb'),jl=b.readUInt32LE(12),j=JSON.parse(b.slice(20,20+jl).toString());
const mk=(n)=>{const nd=j.nodes[n],o={isBone:true,name:nd.name,position:{_v:nd.translation||[0,0,0],toArray(){return this._v.slice()},length(){return Math.hypot(...this._v)},set(x,y,z){this._v=[x,y,z]}},quaternion:{set(){}},children:(nd.children||[]),traverse(f){f(this);o.kids.forEach(k=>k.traverse(f))}};o.kids=o.children.map(mk);return o};
const sk=j.skins[0].joints,root=j.nodes.findIndex(n=>n.name==='Hips');
const model=mk(root);
const T={Group:class{constructor(){this.position={set(){}};this.rotation={};this.kids=[]}add(m){this.kids.push(m)}updateMatrixWorld(){}}};
const mkF=(id)=>{const f=new Fighter(T,mk(root),id,null);f.skin=[];return f};
const arena=Arena.create(),con=(x,z)=>arena.constrainFighter(x,z);let ok=0;
const t=(n,f)=>{try{f();console.log('OK  ',n);ok++}catch(e){console.log('FALLA',n,'->',e.message);process.exitCode=1}};
const a=mkF(0),c=mkF(1);a.reset(-1.6,0,Math.PI/2);c.reset(1.6,0,-Math.PI/2);
let nan=false,out=false,minD=9,maxS=0,sw=0,pp=null;
const run=(s,w1,w2)=>{for(let i=0;i<s*60;i++){a.step(1/60,...w1,arena.yawTo(a,c),con);c.step(1/60,...w2,arena.yawTo(c,a),con);
  const pa={x:a.x,z:a.z},pb={x:c.x,z:c.z};if(arena.separate(pa,pb,.7)){Object.assign(a,pa);Object.assign(c,pb)}
  for(const f of[a,c]){for(const k in f.out.q)if(!f.out.q[k].every(Number.isFinite))nan=true;if(!arena.inRing(f.x,f.z))out=true;maxS=Math.max(maxS,f.speed)}
  minD=Math.min(minD,Math.hypot(a.x-c.x,a.z-c.z));const pl=a.out.dbg.feet.map(x=>x.pl);if(pp&&(pl[0]!==pp[0]||pl[1]!==pp[1]))sw++;pp=pl}};
run(6,[0,3.6],[0,-3.6]);
t('siempre dentro del ring (J1 y J2 corriendo contra las barreras)',()=>assert(!out));
t('pose sin valores inválidos',()=>assert(!nan));
t('no se atraviesan',()=>assert(minD>=.68,'mín '+minD));
t('velocidad coherente',()=>assert(maxS<=3.9,'máx '+maxS));
run(2.5,[0,0],[0,0]);
const e1=Math.atan2(Math.sin(arena.yawTo(a,c)-a.yaw),Math.cos(arena.yawTo(a,c)-a.yaw));
t('al parar quedan mirándose',()=>assert(Math.abs(e1)<.3,'error '+e1));
a.reset(-1.6,0,Math.PI/2);c.reset(1.6,0,-Math.PI/2);const x0=a.x,z0=a.z;sw=0;run(2,[1.4,0],[0,0]);
t('strafe lateral: se desplaza y mantiene la orientación',()=>{const e=Math.atan2(Math.sin(arena.yawTo(a,c)-a.yaw),Math.cos(arena.yawTo(a,c)-a.yaw));console.log('     desplaz',Math.hypot(a.x-x0,a.z-z0).toFixed(2),'m, error de giro',e.toFixed(2));assert(Math.hypot(a.x-x0,a.z-z0)>1.2&&Math.abs(e)<.9)});
t('hay pasos',()=>assert(sw>4,sw+''));
console.log(ok+' pruebas OK');
