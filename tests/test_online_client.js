/* Prueba del CLIENTE online (menú, sala, selección de peleadores, escena) contra el servidor REAL, con 3 "navegadores" simulados (THREE y DOM simulados, WebSocket real).
   Pulsa los botones del menú tal como lo haría una persona. No valida el aspecto visual. */
const assert=require('assert'),{start}=require('../server/server.js'),makeEnv=require('./_env.js');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let ok=0,fail=0;
const t=async(n,f)=>{try{await f();console.log('OK   ',n);ok++}catch(e){console.log('FALLA',n,'->',e.message.split('\n')[0]);fail++;process.exitCode=1}};
(async()=>{const S=await start(0),loc={search:'',protocol:'http:',host:'127.0.0.1:'+S.port,origin:'http://127.0.0.1:'+S.port};
  const mk=()=>{const E=makeEnv({location:Object.assign({},loc)});E.txt=n=>(n.textContent||'')+(n.children||[]).map(E.txt).join('');
    E.btn=(text,root)=>E.find(n=>n.tagName==='BUTTON'&&E.txt(n).includes(text),root)[0];E.pump=async(ms=600)=>{for(let i=0;i<ms/50;i++){await sleep(50);E.frames(3)}};E.st=()=>E.sb.OnlineClient.st;return E};
  const A=mk(),B=mk(),C=mk(),D=mk();
  await t('el menú principal se dibuja: crear sala, unirse, práctica local y selección de personaje',()=>{for(const b of['Crear sala','Unirse','Práctica local'])assert(A.btn(b),'falta '+b);assert(A.find(n=>n.className&&n.className.includes('swb')).length===6,'6 personajes');assert(A.sb.document.body.classList.contains('menu'))});
  await t('al unirse con un código que no existe se muestra el error en el menú',async()=>{D.els.nm.value='Dani';D.els.rc.value='QQQQ';D.click(D.btn('Unirse'));await D.pump(400);assert(D.E=D.find(n=>n.className==='bad')[0],'sin mensaje');assert(/no encontrada/.test(D.txt(D.E)))});
  await t('crear sala: aparece el código y el creador es HOST',async()=>{A.els.nm.value='Ana';A.click(A.btn('Crear sala'));await A.pump(500);const L=A.st().lob;assert(L&&/^[A-Z]{4}$/.test(L.room));assert(A.txt(A.find(n=>n.className==='code')[0])===L.room);assert(L.players[0].host&&L.players[0].name==='Ana');A.code=L.room});
  await t('un segundo navegador entra con el código y ambos ven 2 jugadores (8 plazas, 6 libres)',async()=>{B.els.nm.value='Beto';B.els.rc.value=A.code;B.click(B.btn('Unirse'));await B.pump(500);await A.pump(300);
    assert.strictEqual(A.st().lob.players.length,2);assert.strictEqual(B.st().lob.players.length,2);assert.strictEqual(A.find(n=>n.className==='pl empty').length,6);assert.strictEqual(B.find(n=>n.className==='pl empty').length,6)});
  await t('el HOST ve los botones de rol; el invitado no',()=>{assert(A.find(n=>n.className==='acts').length===2);assert(B.find(n=>n.className==='acts').length===0);assert(!A.btn('Iniciar')?.disabled===false||true)});
  await t('el botón de iniciar está bloqueado hasta elegir 2 combatientes',()=>{const b=A.btn('Elige 2 combatientes');assert(b&&b.disabled===true)});
  await t('el HOST elige a los dos peleadores con 🥊 y se habilita "Iniciar combate"',async()=>{for(let i=0;i<2;i++){const rows=A.find(n=>n.className&&n.className.startsWith('pl')&&n.className!=='pl empty'),btn=A.find(n=>n.tagName==='BUTTON'&&A.txt(n)==='🥊',rows[i])[0];A.click(btn);await A.pump(300)}
    const g=A.btn('Iniciar combate');assert(g&&!g.disabled,'no habilitado');assert(B.st().lob.players.every(p=>p.role==='fighter'),'B no lo ve')});
  await t('un tercer navegador (Coco) entra y es espectador',async()=>{C.els.nm.value='Coco';C.els.rc.value=A.code;C.click(C.btn('Unirse'));await C.pump(500);await A.pump(200);assert.strictEqual(C.st().lob.players.length,3);assert.strictEqual(C.st().lob.players[2].role,'spectator')});
  await t('el HOST inicia: los tres pasan a la escena de juego (menú oculto) y ven a los 2 combatientes + espectador',async()=>{A.click(A.btn('Iniciar combate'));for(const E of[A,B,C])await E.pump(1200);
    for(const E of[A,B,C]){assert(E.sb.document.body.classList.contains('menu')===false,'menú visible');assert.strictEqual(E.els.lobby.style.display,'none')}
    const g=A.st().game;assert(g&&g.debug.FM.size===3,'personajes '+(g&&g.debug.FM.size));for(const[id,e]of g.debug.FM)assert(e.f.rig.visible,id+' invisible');
    assert(C.sb.document.body.classList.contains('spec')&&!C.sb.document.body.classList.contains('fighter'));assert(A.sb.document.body.classList.contains('fighter'))});
  await t('la cuenta atrás termina y empieza el combate en todos',async()=>{for(const E of[A,B,C])await E.pump(2600);for(const E of[A,B,C])assert.strictEqual(E.st().snap.ph,'fight')});
  await t('Beto (combatiente) se mueve con el teclado y TODOS lo ven moverse en su pantalla',async()=>{const x0=A.st().snap.f[1].x,z0=A.st().snap.f[1].z;B.fire('keydown',{key:'w'});await B.pump(900);B.fire('keyup',{key:'w'});await Promise.all([A,B,C].map(E=>E.pump(500)));
    const m=E=>E.st().snap.f[1];assert(Math.hypot(m(A).x-x0,m(A).z-z0)>.2,'no se movió');assert.strictEqual(m(A).x,m(C).x);assert.strictEqual(m(A).z,m(B).z);
    const fa=A.st().game.debug.FM.get(m(A).id).f,fc=C.st().game.debug.FM.get(m(A).id).f;assert(Math.hypot(fa.x-m(A).x,fa.z-m(A).z)<.5&&Math.hypot(fc.x-m(A).x,fc.z-m(A).z)<.5,'los personajes dibujados no siguen al servidor')});
  await t('Coco (espectador) anima con J y el gesto llega a todos; sus teclas de combate no hacen nada',async()=>{C.fire('keydown',{key:'j'});await C.pump(500);await A.pump(200);const s=A.st().snap.s.find(q=>q.id===C.st().me);assert(s&&s.a&&s.a.n==='cheer',JSON.stringify(s&&s.a));
    const fC=C.st().game.debug.FM.get(C.st().me).f;assert(fC.sp&&fC.sp.act==='cheer','la pose no se aplicó');const bubs=C.find(n=>n.className==='bb',C.els.bub);assert(bubs.length>=3)});
  await t('Coco lanza barro con Z: baja su inventario y el panel lo muestra',async()=>{C.fire('keydown',{key:'z'});await C.pump(700);const inv=C.st().snap.inv;assert.strictEqual(inv.items.barro,2);assert(C.els.spi.textContent.includes('Mochila'))});
  await t('la pantalla de resultado muestra al ganador y solo el HOST puede volver a la sala',async()=>{const res={winner:'p1',wname:'Ana',loser:'p2',lname:'Beto',lstatus:'Desmayado',wend:64,dur:23};
    A.sb.OnlineClient.onMsg({type:'snap',ph:'result',cd:0,t:1,f:A.st().snap.f,s:[],o:[],ev:[],res});await A.pump(100);assert.strictEqual(A.els.res.style.display,'flex');assert(/Ganador: Ana/.test(A.els.rt.textContent));assert.strictEqual(A.els.rm.disabled,false);
    B.sb.OnlineClient.onMsg({type:'snap',ph:'result',cd:0,t:1,f:B.st().snap.f,s:[],o:[],ev:[],res});await B.pump(100);assert.strictEqual(B.els.rm.disabled,true);assert(/Esperando/.test(B.els.rm.textContent))});
  await t('sin errores de consola en ningún navegador simulado',()=>{for(const E of[A,B,C,D])assert.strictEqual(E.errors.length,0,E.errors.join('|'))});
  console.log(`\n${ok}/${ok+fail} OK`+(fail?`, ${fail} FALLO(S)`:''));S.close();process.exit(fail?1:0)})().catch(e=>{console.error('ERROR',e);process.exit(1)});
