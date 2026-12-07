/* Agarre de armas (numérico, esqueleto real + CombatPose + GRIP de ObjectView): hacia dónde apunta la punta del objeto. */
const assert=require('assert'),{tip,G}=require('../tools/check_grip.js'),OV=require('../client/src/world/ObjectView.js');
const M=(t,o)=>Object.assign({type:t,hand:1},o),g=(v)=>tip(v,0,OV.GRIP).dir;let ok=0;
const t=(n,f)=>{try{f();console.log('OK  ',n);ok++}catch(e){console.log('FALLA',n,'->',e.message);process.exitCode=1}};
t('guardia: la punta apunta arriba y algo adelante',()=>{const d=g({});assert(d[1]>.7&&d[2]>.1,d)});
t('bloqueo: la punta apunta arriba',()=>{assert(g({block:1})[1]>.8)});
t('golpe recto/estocada: la punta apunta hacia delante',()=>{assert(g({p:1,move:M('punch')})[2]>.85)});
t('golpe amplio: barre hacia delante',()=>{assert(g({p:1,move:M('punch',{hook:true})})[2]>.4)});
t('preparación: la punta no apunta hacia atrás',()=>{assert(g({p:-.35,move:M('punch')})[2]>-.1)});
console.log(ok+'/5 OK');
