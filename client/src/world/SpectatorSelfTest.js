/* SpectatorSelfTest — pruebas de la lógica de espectadores (Etapa 5). Mismas en Node y en el navegador. */
const SpectatorSelfTest=(()=>{
function run(D){
  const {SpectatorSystem:SS,ObjectSystem:OS,InventorySystem:IS,ArenaSystem:AS,CombatSystem:CS,OBJECT_DATA:CAT,GAME}=D,res=[],ok=(n,c,d='')=>res.push((c?'OK    ':'FALLA ')+n+(d?' — '+d:''));
  const arena=AS.create(),clone=o=>JSON.parse(JSON.stringify(o));
  const mk=(seed=3)=>{const rng=OS.rngMake(seed);return new SS.Spectators({config:GAME,arena,rng,props:CAT.props})};
  const bad=(s)=>arena.inRing(s.x,s.z)||arena.inBarrier(s.x,s.z);
  /* aforo */
  {const s=mk();let n=0;for(let i=0;i<9;i++)if(s.join('p'+i).ok)n++;const dup=s.join('p0');
    ok('aforo: máximo 6 espectadores (+2 combatientes = 8 por sala); el 7º y los duplicados se rechazan',n===GAME.spectator.maxSpectators&&s.count()===6&&!dup.ok&&6+2===8,`aceptados ${n}`);
    s.leave('p0');ok('al salir uno, su plaza queda libre',s.join('nuevo').ok&&s.count()===6);
    ok('todos aparecen fuera del ring y sin solaparse',s.list().every(p=>!bad(p))&&s.list().every((a,i)=>s.list().every((b,j)=>i===j||Math.hypot(a.x-b.x,a.z-b.z)>1)))}
  /* no entrar al ring por ningún método */
  {const s=mk(9);for(let i=0;i<6;i++)s.join('p'+i);let viol=0,rej=0,acc=0,tp=0;const r=OS.rngMake(5);
    for(let k=0;k<4000;k++){for(const p of s.list()){const dt=1/60,m=r()<.2;let nx,nz;
        if(m){nx=(r()-.5)*40;nz=(r()-.5)*40;tp++}else{const a=r()*6.283,v=r()*5;nx=p.x+Math.sin(a)*v*dt;nz=p.z+Math.cos(a)*v*dt}
        const o=s.report(p.id,nx,nz,dt);if(o.ok)acc++;else rej++;if(bad(s.get(p.id)))viol++}
      s.update(1/60);for(const p of s.list())if(bad(p))viol++}
    ok('ningún espectador entra al ring ni a la barrera (6 jugadores, 4000 pasos aleatorios + teletransportes + empujones entre ellos)',viol===0,`${viol} violaciones, ${acc} pasos aceptados, ${rej} rechazados, ${tp} teletransportes`)}
  {const s=mk();s.join('a');const p=s.get('a'),x0=p.x,z0=p.z,o=s.report('a',0,0,1/60);
    ok('teletransportarse al centro del ring se rechaza y la posición no cambia',!o.ok&&p.x===x0&&p.z===z0&&o.reason==='paso demasiado largo');
    const o2=s.report('a',p.x+.03,p.z,1/60);ok('un paso normal de caminar se acepta',o2.ok);
    const o3=s.report('a',NaN,0,1/60),o4=s.report('a',p.x,p.z,Infinity);ok('NaN/Infinity se rechazan',!o3.ok&&!o4.ok);
    const e=arena.cfg.half+arena.cfg.wall+.01;const q=s.get('a');q.x=0;q.z=e+.5;let moved=0;for(let i=0;i<120;i++){const r=s.report('a',q.x,q.z-.06,1/60);if(r.ok)moved++}
    ok('empujar contra la barrera: se queda fuera (no se cruza caminando)',!bad(q)&&Math.abs(q.z)>=arena.cfg.half+arena.cfg.wall+arena.cfg.radius-1e-6,'z final '+q.z.toFixed(2))}
  /* obstáculos y separación */
  {const s=mk();s.join('a');const pr=GAME.scenery.props[0],c=CAT.props[pr.prop],q=s.get('a');q.x=pr.x+1.5;q.z=pr.z;for(let i=0;i<200;i++)s.report('a',q.x-.05,q.z,1/60);
    ok('los barriles y cajas del escenario son sólidos para los espectadores',Math.hypot(q.x-pr.x,q.z-pr.z)>=c.radius+arena.cfg.radius-1e-6,'distancia '+Math.hypot(q.x-pr.x,q.z-pr.z).toFixed(2));
    s.join('b');const a=s.get('a'),b=s.get('b');a.x=b.x=7;a.z=b.z=-3;a.x+=.01;s.update(1/60);
    ok('dos espectadores no se superponen (separación blanda) y siguen fuera del ring',Math.hypot(a.x-b.x,a.z-b.z)>=GAME.spectator.minDist-.02&&!bad(a)&&!bad(b))}
  /* acciones */
  {const s=mk();s.join('a');s.join('b');const A=s.get('a'),B=s.get('b');B.x=A.x+1;B.z=A.z;
    ok('acción desconocida o de un no-espectador se rechaza',!s.requestAction('a','volar').ok&&!s.requestAction('zzz','cheer').ok);
    const r1=s.requestAction('a','cheer');ok('animar se acepta y queda sincronizado como estado',r1.ok&&A.act&&A.act.name==='cheer'&&s.snapshot().find(p=>p.id==='a').act.n==='cheer'&&s.emoji(A)==='🙌');
    ok('mientras gesticula no puede empezar otra acción (ocupado)',!s.requestAction('a','boo').ok&&s.requestAction('a','boo').reason==='ocupado');
    s.update(GAME.spectator.actions.cheer.dur+.01);ok('al terminar la duración vuelve a reposo',A.act===null);
    ok('la espera por acción se respeta (no se puede repetir al instante)',!s.requestAction('a','cheer').ok);s.update(2);ok('…y tras la espera sí',s.requestAction('a','cheer').ok);
    s.update(3);const hf=s.requestAction('a','highfive','b');ok('chocar los cinco: ambos gesticulan, orientados el uno al otro',hf.ok&&A.act.name==='highfive'&&B.act.name==='highfive'&&Math.abs(A.yaw-Math.atan2(B.x-A.x,B.z-A.z))<1e-9);
    s.update(4);B.x=A.x+5;ok('chocar los cinco con alguien lejos se rechaza',!s.requestAction('a','highfive','b').ok&&s.requestAction('a','highfive','b').reason==='demasiado lejos');
    ok('chocar los cinco consigo mismo o sin objetivo se rechaza',!s.requestAction('a','highfive','a').ok&&!s.requestAction('a','highfive').ok)}
  /* reacciones */
  {const s=mk(11);for(let i=0;i<6;i++)s.join('p'+i);s.requestAction('p0','boo');s.react([{t:'knockdown',to:1}]);
    const reacted=s.list().filter(p=>p.act&&p.act.auto).length;ok('un derribo hace reaccionar a todos los espectadores libres',reacted===5,reacted+'/5');
    ok('las reacciones automáticas nunca pisan un gesto elegido por el jugador',s.get('p0').act.name==='boo'&&!s.get('p0').act.auto);
    s.update(3);ok('una reacción automática puede ser sustituida por una acción del jugador',(s.react([{t:'ko'}]),s.update(.01),s.requestAction('p1','clap').ok||s.get('p1').act&&!s.get('p1').act.auto));
    ok('las reacciones terminan solas',(s.update(5),s.list().every(p=>!p.act)))}
  /* no afectan a combatientes + lanzar desde la posición real */
  {const s=mk(),w=new OS.ObjectWorld({catalog:CAT,config:GAME,arena,rng:OS.rngMake(2)}),inv=new IS.Inventories(CAT.items,GAME.spectator);s.join('a');inv.give('a');
    const A=new CS.Combatant(0,{x:-1.6,z:0,kx:0,kz:0}),B=new CS.Combatant(1,{x:1.6,z:0,kx:0,kz:0}),before=JSON.stringify([A.body,B.body]);
    for(const n of Object.keys(GAME.spectator.actions)){s.requestAction('a',n,'a');s.update(4)}
    ok('las acciones sociales no tienen ningún efecto sobre los combatientes (ni posición ni estado)',JSON.stringify([A.body,B.body])===before&&A.state==='idle'&&B.state==='idle');
    const p=s.get('a'),r=w.requestThrow(p,inv.get('a'),'barro',{x:-1.6,z:0},.8);ok('un espectador lanza desde su posición autoritativa y el servidor acepta',r.ok&&r.obj.by==='a');
    p.x=0;p.z=0;const r2=w.requestThrow(p,inv.get('a'),'trapo',{x:2,z:2},.8);ok('…pero si su posición fuese dentro del ring, el lanzamiento se rechaza',!r2.ok)}
  return res}
return{run}})();
if(typeof module!=='undefined')module.exports=SpectatorSelfTest;if(typeof window!=='undefined')window.SpectatorSelfTest=SpectatorSelfTest;
