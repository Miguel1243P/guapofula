/* Comprueba NUMÉRICAMENTE (sin navegador) hacia dónde apunta el eje largo de un objeto sujeto al socket de la mano derecha en las poses de combate.
   Usa el esqueleto real del GLB y el mismo CombatPose que el juego. Salida: dirección de la punta en el espacio del personaje (+Z delante, +Y arriba). */
const fs=require('fs');global.window=global;
const G=require('../client/src/core/GaitCore.js');global.GaitCore=G;const CP=require('../client/src/player/CombatPose.js'),CS=require('../client/src/combat/CombatSystem.js');
const b=fs.readFileSync(__dirname+'/../client/assets/character.glb'),jl=b.readUInt32LE(12),j=JSON.parse(b.slice(20,20+jl).toString());
const N=n=>j.nodes.find(x=>x.name===n),sk={};for(const n of CP.ORDER)sk[n]=N(n).translation;
const {qmul,qrot,qx}=G.q,hp=N('Hips').translation,SOCK=N('Socket_RightHand').rotation,mount=(rx)=>qx(rx);
function tip(vis,rx=-Math.PI/2,extra=[0,0,0,1]){const out={q:{},hipsPos:hp.slice()},W0=null;CP.apply(sk,out,Object.assign({state:'x',p:0,move:null,block:0,hit:0,fall:0,win:0,fat:0,stag:0,exh:0},vis));
  const W=CP.fk(sk,out.q,hp.slice()),r=qmul(qmul(qmul(W.RightHand.r,SOCK),mount(rx)),extra);return{dir:qrot(r,[0,1,0]).map(v=>+v.toFixed(2)),hand:W.RightHand.p.map(v=>+v.toFixed(2))}}
module.exports={tip,sk,N,CP,CS,G};
if(require.main===module){
  const M=(t,o)=>Object.assign({type:t,hand:1},o);
  const rows=[['guardia',{}],['bloqueo',{block:1}],['golpe recto (p=1)',{p:1,move:M('punch')}],['preparación (p=-.35)',{p:-.35,move:M('punch')}],['barrido amplio (p=1, hook)',{p:1,move:M('punch',{hook:true})}],['victoria',{win:1}]];
  for(const rx of[-Math.PI/2])for(const[n,v]of rows){const r=tip(v,rx);console.log(n.padEnd(28),'punta',JSON.stringify(r.dir),'mano',JSON.stringify(r.hand))}}
