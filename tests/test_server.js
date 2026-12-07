/* Prueba REAL de red: arranca el servidor y conecta varios clientes WebSocket (cliente WebSocket nativo de Node 22) a la misma sala.
   Comprueba salas, aforo, roles, autoridad del servidor, sincronización, espectadores, inventario, pelea hasta incapacitación, resultado, vuelta a la sala,
   segundo combate, desconexiones, transferencia de HOST y protección ante abusos. */
const {start}=require('../server/server.js'),AS=require('../client/src/core/ArenaSystem.js'),arena=AS.create();
let okN=0,failN=0;const t=(n,c,d='')=>{if(c){okN++;console.log('OK   ',n,d?'— '+d:'')}else{failN++;process.exitCode=1;console.log('FALLA',n,d?'— '+d:'')}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
class Cl{constructor(url,name){this.name=name;this.msgs=[];this.lobby=null;this.snap=null;this.errs=[];this.res=[];this.closed=null;this.snaps=[];this.ws=new WebSocket(url);
  this.ws.onmessage=e=>{const m=JSON.parse(e.data);this.msgs.push(m);if(m.type==='lobby')this.lobby=m;else if(m.type==='snap'){this.snap=m;this.snaps.push(m);if(this.snaps.length>400)this.snaps.shift()}else if(m.type==='err')this.errs.push(m.reason);else if(m.type==='res')this.res.push(m)};
  this.ws.onclose=e=>{this.closed=e.code}}
  ready(){return new Promise((r,j)=>{this.ws.onopen=r;this.ws.onerror=()=>j(new Error('no conecta'))})}
  send(o){this.ws.send(JSON.stringify(o))}
  async until(f,ms=5000){const t0=Date.now();while(Date.now()-t0<ms){const v=f(this);if(v)return v;await sleep(15)}return null}
  join(room,name,color=0){this.send({type:'hello',mode:room?'join':'create',room,name,color})}
  me(){return this.lobby&&this.lobby.you}}
(async()=>{const S=await start(0),url='ws://127.0.0.1:'+S.port+'/ws';
  const mk=async n=>{const c=new Cl(url,n);await c.ready();return c};
  const h=await fetch('http://127.0.0.1:'+S.port+'/health').then(r=>r.json());t('el servidor responde en /health',h.ok===true);
  /* ---- salas ---- */
  const A=await mk('Ana');A.join(null,'Ana',2);await A.until(c=>c.lobby);const code=A.lobby&&A.lobby.room;
  t('crear sala: código de 4 letras y el creador es HOST',/^[A-Z]{4}$/.test(code||'')&&A.lobby.host===A.me()&&A.lobby.players.length===1,code);
  const X=await mk('X');X.join('ZZZZ','X');await X.until(c=>c.errs.length);t('unirse a una sala inexistente da error',X.errs[0]==='Sala no encontrada');X.ws.close();
  const B=await mk('Beto'),C=await mk('Coco');B.join(code.toLowerCase(),'Beto',1);C.join(code,'Coco',3);await C.until(c=>c.lobby&&c.lobby.players.length===3);
  t('otros navegadores entran con el código (mayúsculas o minúsculas) y todos ven la misma lista',[A,B,C].every(c=>c.lobby&&c.lobby.players.length===3)&&A.lobby.players.map(p=>p.name).join()==='Ana,Beto,Coco');
  t('cada jugador recibe su propio id y solo uno es HOST',new Set([A,B,C].map(c=>c.me())).size===3&&A.lobby.players.filter(p=>p.host).length===1);
  /* ---- roles ---- */
  B.send({type:'role',id:C.me(),role:'fighter'});await B.until(c=>c.errs.length);t('un no-HOST no puede asignar roles',B.errs[0]==='Solo el HOST puede cambiar roles'&&A.lobby.players.every(p=>p.role==='spectator'));
  A.send({type:'start'});await A.until(c=>c.errs.length);t('no se puede iniciar sin 2 combatientes',A.errs[0]==='Elige exactamente 2 combatientes');
  A.send({type:'role',id:A.me(),role:'fighter'});A.send({type:'role',id:B.me(),role:'fighter'});A.send({type:'role',id:C.me(),role:'fighter'});await A.until(c=>c.errs.length>1);
  t('el HOST puede ser combatiente y NUNCA hay más de 2 combatientes',A.lobby.players.filter(p=>p.role==='fighter').length===2&&A.errs[1]==='Ya hay 2 combatientes');
  /* ---- aforo de 8 ---- */
  const extra=[];for(let i=0;i<5;i++){const c=await mk('E'+i);c.join(code,'E'+i,i);extra.push(c)}await A.until(c=>c.lobby.players.length===8);
  const N=await mk('Noveno');N.join(code,'Noveno');await N.until(c=>c.errs.length);t('no se admiten más de 8 jugadores por sala (el 9º es rechazado)',A.lobby.players.length===8&&N.errs[0]==='Sala llena (8/8)');N.ws.close();
  /* ---- inicio ---- */
  const all=[A,B,C,...extra];A.send({type:'start'});await A.until(c=>c.snap&&c.snap.ph==='countdown',3000);
  t('el HOST inicia el combate: todos pasan a cuenta atrás con 2 combatientes y 6 espectadores',all.every(c=>c.snap&&c.snap.ph==='countdown')&&A.snap.f.length===2&&A.snap.s.length===6);
  await A.until(c=>c.snap.ph==='fight',5000);t('tras la cuenta atrás comienza el combate',A.snap.ph==='fight');
  const fA=A.me(),fB=B.me(),spec=C;/* C era el tercero: espectador */
  t('los combatientes son Ana y Beto; Coco y los demás son espectadores',A.snap.f.map(f=>f.id).join()===fA+','+fB&&A.snap.s.some(s=>s.id===C.me()));
  /* ---- sincronización de movimiento ---- */
  const x0=A.snap.f[0].x;A.send({type:'in',x:1,z:0,run:false});await sleep(800);A.send({type:'in',x:0,z:0});await sleep(400);
  const sa=A.snap.f[0],sb=B.snap.f[0],sc=C.snap.f[0],sx=extra[4].snap.f[0];
  t('el movimiento de un combatiente lo ven igual TODOS los clientes (misma posición en el servidor)',sa.x>x0+.4&&sa.x===sb.x&&sa.x===sc.x&&sa.x===sx.x&&sa.z===sx.z,`x ${x0.toFixed?x0.toFixed(2):x0} → ${sa.x}`);
  /* ---- los clientes no mandan posiciones ---- */
  const p0=A.snap.f[1].x;C.send({type:'pos',x:0,z:0});B.send({type:'snap',f:[{x:0,z:0}]});B.send({type:'tp',x:0,z:0});await sleep(300);
  t('mensajes de teletransporte/posición inventados se ignoran (no existe ese canal)',A.snap.f[1].x===p0||Math.abs(A.snap.f[1].x-p0)<.05);
  /* ---- espectador intenta entrar al ring ---- */
  const sp=C.snap.s.find(s=>s.id===C.me());let viol=0,maxv=0;
  for(let k=0;k<4;k++){const cur=C.snap.s.find(s=>s.id===C.me());const dx=-cur.x,dz=-cur.z,l=Math.hypot(dx,dz)||1;C.send({type:'in',x:dx/l*1000,z:dz/l*1000,run:true});
    for(let i=0;i<30;i++){await sleep(50);const q=C.snap.s.find(s=>s.id===C.me());if(arena.inRing(q.x,q.z)||arena.inBarrier(q.x,q.z))viol++;maxv=Math.max(maxv,Math.hypot(q.vx,q.vz))}
    C.send({type:'in',x:0,z:0});const q=C.snap.s.find(s=>s.id===C.me());}
  t('un espectador que corre hacia el ring (con entrada absurda x=1000) NO entra: 6 s empujando contra la barrera',viol===0,`${viol} violaciones, velocidad máx ${maxv.toFixed(2)} m/s`);
  t('la velocidad del espectador está limitada por el servidor (≤ 3.6 m/s aunque pida 1000)',maxv<=3.7);
  /* ---- lanzar objetos ---- */
  const inv0=C.snap.inv&&C.snap.inv.items.barro;C.send({type:'throw',item:'barro',t:0});await C.until(c=>c.snap.inv&&c.snap.inv.items.barro===inv0-1,2000);
  t('lanzar consume 1 del inventario (controlado por el servidor) y activa la espera',C.snap.inv.items.barro===inv0-1&&C.snap.inv.cd>0,`barro ${inv0} → ${C.snap.inv.items.barro}`);
  C.send({type:'throw',item:'barro',t:0});await C.until(c=>c.res.length,1500);t('un segundo lanzamiento inmediato se rechaza (espera)',C.res[0]&&C.res[0].reason==='en espera'&&C.snap.inv.items.barro===inv0-1);
  let sawObj=false;for(const m of C.snaps)if(m.o&&m.o.some(o=>o.item==='barro'))sawObj=true;t('el objeto lanzado aparece en el servidor y todos lo ven',sawObj&&extra[0].snaps.some(m=>m.o&&m.o.some(o=>o.item==='barro')));
  const e0=extra[0];e0.send({type:'throw',item:'machete',t:0});e0.send({type:'throw',item:'palo',t:1});e0.send({type:'throw',item:'botella',t:0});e0.send({type:'throw',item:'botella',t:0});await sleep(400);
  t('un cliente no puede lanzar armas ni más objetos de los que tiene (inventario limitado por el servidor)',e0.res.filter(r=>r.reason==='objeto no permitido').length===2&&(e0.snap.inv.items.botella===0||e0.snap.inv.items.botella===undefined));
  /* ---- órdenes de quien no corresponde ---- */
  const endB=()=>A.snap.f[1].end;C.send({type:'cmd',c:'punch'});C.send({type:'blk',v:true});await sleep(200);t('un espectador no puede dar órdenes de combate',A.snap.f[0].v.s==='idle');
  /* ---- pelea hasta incapacitación ---- */
  const t0=Date.now();let lastAct=0;
  while(!A.snap.res&&Date.now()-t0<110000){const me=A.snap.f[0],op=A.snap.f[1],dx=op.x-me.x,dz=op.z-me.z,d=Math.hypot(dx,dz);
    if(d>1.15)A.send({type:'in',x:dx/d,z:dz/d,run:d>3});else{A.send({type:'in',x:0,z:0});if(Date.now()-lastAct>260){A.send({type:'cmd',c:Math.random()<.6?'punch':'kick'});lastAct=Date.now()}}await sleep(40)}
  A.send({type:'in',x:0,z:0});await A.until(c=>c.lobby&&c.lobby.phase==='result',3000);
  const res=A.snap.res;t('el combate termina por incapacitación y el servidor decide el ganador',!!res&&res.winner===fA&&res.loser===fB,res?`${res.wname} gana a ${res.lname} (${res.lstatus}) en ${res.dur}s`:'sin resultado en 110 s');
  await sleep(300);t('TODOS reciben el mismo resultado',all.every(c=>c.snap.res&&c.snap.res.winner===fA));
  t('al terminar, la fase es "resultado" y los combatientes quedan deshabilitados',A.snap.ph==='result'&&A.snap.f.every(f=>f.v.s!=='attack'));
  B.send({type:'back'});await B.until(c=>c.errs.includes('Solo el HOST'),1500);t('solo el HOST puede volver a la sala',B.errs.includes('Solo el HOST'));
  A.send({type:'back'});await all[7].until(c=>c.lobby.phase==='lobby',2000);t('el HOST devuelve a TODOS a la sala (sin desconectarse)',all.every(c=>c.lobby.phase==='lobby'&&!c.closed)&&A.lobby.players.length===8);
  /* ---- otro combate ---- */
  A.send({type:'role',id:C.me(),role:'fighter'});await A.until(c=>c.errs.length>2,500);A.send({type:'role',id:fB,role:'spectator'});A.send({type:'role',id:C.me(),role:'fighter'});await sleep(200);
  A.send({type:'start'});await A.until(c=>c.snap&&c.snap.ph==='countdown'&&c.snap.f.some(f=>f.id===C.me()),3000);
  t('el HOST organiza otro combate con otros combatientes',A.snap.f.map(f=>f.id).sort().join()===[fA,C.me()].sort().join());
  /* ---- desconexión de un combatiente ---- */
  await A.until(c=>c.snap.ph==='fight',5000);C.ws.close();await A.until(c=>c.lobby.phase==='lobby',2000);
  t('si un combatiente se va, el combate se cancela y la sala vuelve a un estado coherente',A.lobby.phase==='lobby'&&A.lobby.players.length===7&&/desconect/.test(A.lobby.notice||'')||A.msgs.some(m=>m.type==='lobby'&&/desconect/.test(m.notice||'')));
  /* ---- transferencia de HOST ---- */
  A.ws.close();await B.until(c=>c.lobby.host!==fA,2000);
  t('si el HOST se va, la autoridad pasa al jugador más antiguo y la sala sigue',B.lobby.host===fB&&B.lobby.players.length===6,'nuevo HOST: '+B.lobby.host);
  B.send({type:'role',id:extra[0].me(),role:'fighter'});await sleep(150);t('el nuevo HOST puede asignar roles',B.lobby.players.find(p=>p.id===extra[0].me()).role==='fighter');
  /* ---- abusos ---- */
  const bad=await mk('bad');bad.ws.send('esto no es json');bad.ws.send('{"type":5}');bad.ws.send('{"type":"hello","mode":"zzz"}');await sleep(200);
  const h2=await fetch('http://127.0.0.1:'+S.port+'/health').then(r=>r.json());t('mensajes malformados no tumban el servidor',h2.ok&&bad.errs.includes('Modo no válido'));
  const big=await mk('big');big.ws.send('x'.repeat(5000));await big.until(c=>c.closed!==null,1500);t('mensajes demasiado grandes cierran la conexión',big.closed===1009||big.closed===1006||big.closed!==null,'código '+big.closed);
  const fl=await mk('flood');for(let i=0;i<600;i++)fl.ws.send('{"type":"ping"}');await fl.until(c=>c.closed!==null,2000);t('el envío masivo de mensajes (flood) cierra la conexión',fl.closed===1008,'código '+fl.closed);
  /* ---- aislamiento entre salas ---- */
  const A2=await mk('Otra');A2.join(null,'Otra');await A2.until(c=>c.lobby);t('las salas están aisladas: una sala nueva solo contiene a su creador',A2.lobby.players.length===1&&A2.lobby.room!==code);
  console.log(`\n${okN}/${okN+failN} OK`+(failN?`, ${failN} FALLO(S)`:''));S.close();process.exit(failN?1:0)})().catch(e=>{console.error('ERROR',e);process.exit(1)});
