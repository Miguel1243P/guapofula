/* Gestos de espectador sobre el esqueleto REAL (numérico, sin navegador): dónde quedan las manos y que todo sea finito. */
const assert=require('assert'),{sk,N,CP,G}=require('../tools/check_grip.js');global.CombatPose=CP;const SP=require('../client/src/player/SpectatorPose.js');
const hp=N('Hips').translation;let ok=0;const t=(n,f)=>{try{f();console.log('OK  ',n);ok++}catch(e){console.log('FALLA',n,'->',e.message);process.exitCode=1}};
const pose=(act,tt=.3,k=1)=>{const out={q:{},hipsPos:hp.slice()};const r=SP.apply(sk,out,{act,t:tt,k});const W=CP.fk(sk,out.q,hp.slice());return{out,W,r,L:W.LeftHand.p,R:W.RightHand.p,fin:Object.values(out.q).every(q=>q.every(Number.isFinite))}};
t('todos los gestos y reacciones producen cuaterniones finitos',()=>{for(const a of Object.keys(SP.POSES))for(const tt of[0,.1,.5,1.3,2.9]){const p=pose(a,tt);assert(p.r&&p.fin,a+' '+tt)}});
t('animar: ambas manos por encima de la cabeza (y > 1.55 m)',()=>{const p=pose('cheer');assert(p.L[1]>1.55&&p.R[1]>1.55,p.L[1].toFixed(2)+' '+p.R[1].toFixed(2))});
t('abuchear: manos por debajo del pecho (y < 1.3 m)',()=>{const p=pose('boo');assert(p.L[1]<1.3&&p.R[1]<1.3,p.L[1].toFixed(2))});
t('aplaudir: las manos se juntan delante (separación < 0.25 m, z > 0.2)',()=>{const p=pose('clap',.2);assert(Math.abs(p.L[0]-p.R[0])<.25&&p.L[2]>.2,Math.abs(p.L[0]-p.R[0]).toFixed(2))});
t('señalar: la mano derecha se extiende hacia delante (z > 0.4, brazo casi estirado) y la izquierda no se toca',()=>{const p=pose('point');assert(p.R[2]>.4,p.R[2].toFixed(2));const o={q:{},hipsPos:hp.slice()};SP.apply(sk,o,{act:'point',t:0,k:1});assert(!o.q.LeftUpperArm)});
t('gritar: manos a la altura de la boca (1.4–1.7 m)',()=>{const p=pose('shout');assert(p.L[1]>1.4&&p.L[1]<1.75,p.L[1].toFixed(2))});
t('peso 0 no cambia la pose; peso parcial interpola',()=>{const a=pose('cheer',.3,0);assert(!a.r);const m=pose('cheer',.3,.5),f=pose('cheer',.3,1);assert(m.L[1]<f.L[1])});
console.log(ok+'/7 OK');
