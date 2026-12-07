/* ObjectSelfTest — pruebas de la lógica de la Etapa 4 (catálogo, inventario, lanzamientos, barreras, recogida, manchas, armas).
   Se ejecuta igual en Node (tests/test_objects.js) y en el navegador (botón Autotest). No usa Three.js ni el GLB. */
const ObjectSelfTest=(()=>{
function run(D){
  const {ObjectSystem:OS,InventorySystem:IS,ArenaSystem:AS,CombatSystem:CS,OBJECT_DATA:CAT,GAME}=D,res=[],ok=(n,c,d='')=>res.push((c?'OK    ':'FALLA ')+n+(d?' — '+d:''));
  const clone=o=>JSON.parse(JSON.stringify(o)),arena=AS.create(),top=GAME.world.barrierTop;
  CS.setCatalog(CAT);Object.assign(CS.CFG,GAME.combat);
  const mk=(over,seed=7)=>{const g=clone(GAME);if(over)over(g);const w=new OS.ObjectWorld({catalog:CAT,config:g,arena,rng:OS.rngMake(seed)}),inv=new IS.Inventories(CAT.items,g.spectator);
    const A=new CS.Combatant(0,{x:-1.6,z:0,kx:0,kz:0}),B=new CS.Combatant(1,{x:1.6,z:0,kx:0,kz:0}),m=new CS.Match(A,B);
    const fr=()=>[{x:A.body.x,z:A.body.z,yaw:1.57,c:A},{x:B.body.x,z:B.body.z,yaw:-1.57,c:B}],hooks={hit:(fi,p)=>m.thrown(fi?B:A,p)};
    const log=[],step=(s)=>{for(let i=0;i<s*60;i++){m.update(1/60);log.push(...m.events);w.update(1/60,fr(),hooks);log.push(...m.events.slice(0),...w.events)}};return{w,inv,A,B,m,fr,hooks,step,g,log}};
  const spec=(x,z,id='e1')=>({id,role:'spectator',x,z}),NO=()=>{};
  /* 1 catálogo */
  {let bad=[];for(const[id,it]of Object.entries(CAT.items)){if(!it.model||!it.model.length||!(it.size>=1)||!(it.radius>0)||!(it.lifetime>0))bad.push(id+':base');
      if(it.spectator&&!it.throw)bad.push(id+':spectator sin throw');if(it.melee&&it.melee.t.length!==3)bad.push(id+':t');if(!it.melee&&it.onPickup!=='clean'&&!(it.throw&&it.throw.onGround==='splat'))bad.push(id+':sin uso');
      if(it.throw&&['consume','break','drop'].indexOf(it.throw.onHit)<0)bad.push(id+':onHit')}
    ok('catálogo: todos los objetos tienen modelo, tamaño, radio y reglas coherentes (sin hardcodear en el código)',!bad.length&&Object.keys(CAT.items).length>=7,bad.join(',')||Object.keys(CAT.items).join(','))}
  /* 2 inventario */
  {const inv=new IS.Inventory(CAT.items,GAME.spectator);const n=inv.add('cono',5),n2=inv.add('palo',1),n3=inv.add('barro',99),n4=inv.add('botella',-1),n5=inv.add('barro',1.5);
    ok('inventario: respeta capacidad por tamaño de objeto y no admite armas ni cantidades inválidas',n===Math.floor(GAME.spectator.inventoryCapacity/CAT.items.cono.size)&&n2===0&&n4===0&&n5===0&&inv.used()<=inv.cap&&inv.free()>=0,`capacidad ${inv.cap}: cono +${n}, palo +${n2}, barro +${n3}, usado ${inv.used()}`)}
  /* 3-4 consumo + espera + existencias */
  {const x=mk(),inv=x.inv.give('e1'),p=spec(0,-6),c0=inv.count('barro');const r1=x.w.requestThrow(p,inv,'barro',{x:0,z:0},.7),r2=x.w.requestThrow(p,inv,'barro',{x:0,z:0},.7);
    ok('lanzar consume 1 unidad y activa la espera (el segundo intento inmediato se rechaza)',r1.ok&&inv.count('barro')===c0-1&&!r2.ok&&r2.reason==='en espera'&&inv.count('barro')===c0-1,r2.reason);
    x.step(1.3);const r3=x.w.requestThrow(p,inv,'barro',{x:0,z:0},.7);ok('tras la espera se puede volver a lanzar',r3.ok);
    let n=0;for(let i=0;i<10;i++){x.step(1.3);if(x.w.requestThrow(p,inv,'barro',{x:0,z:0},.7).ok)n++}
    ok('sin existencias no se lanza: el total lanzado nunca supera lo que había',n+2===c0&&!x.w.requestThrow(p,inv,'barro',{x:0,z:0},.7).ok,`lanzados en total ${n+2} de ${c0}`)}
  /* 5 validaciones del servidor */
  {const x=mk(),inv=x.inv.give('e1'),snap=JSON.stringify(inv.snapshot(0));
    const bad=[x.w.requestThrow(spec(0,0),inv,'barro',{x:3,z:3},.7),x.w.requestThrow(spec(0,4.2),inv,'barro',{x:0,z:0},.7),x.w.requestThrow({id:'f',role:'fighter',x:0,z:-7},inv,'barro',{x:0,z:0},.7),
      x.w.requestThrow(spec(0,-7),inv,'machete',{x:0,z:0},.7),x.w.requestThrow(spec(0,-7),inv,'palo',{x:0,z:0},.7),x.w.requestThrow(spec(0,-7),inv,'__x',{x:0,z:0},.7),
      x.w.requestThrow(spec(0,-7),inv,'barro',{x:NaN,z:0},.7),x.w.requestThrow(spec(0,-7),inv,'barro',{x:0,z:0},Infinity),x.w.requestThrow(spec(0,-7),inv,'barro',{x:0,z:-6.5},.7)];
    ok('el servidor rechaza: espectador dentro del ring/barrera, rol equivocado, armas, objeto inexistente, NaN/Infinity y objetivo pegado',bad.every(r=>!r.ok),bad.map(r=>r.reason).join(' | '));
    ok('un lanzamiento rechazado no consume inventario ni activa la espera',JSON.stringify(inv.snapshot(0))===snap&&x.w.objs.size===Object.keys(GAME.scenery.pickups).length)}
  /* 6 en vuelo / 7 saturación */
  {const x=mk(g=>{g.spectator.throwCooldown=0}),inv=x.inv.give('e1'),p=spec(0,-7);let okN=0;for(let i=0;i<5;i++)if(x.w.requestThrow(p,inv,'trapo',{x:0,z:0},.7).ok)okN++;
    ok('límite de objetos en vuelo por espectador (maxInFlight)',okN<=GAME.spectator.maxInFlight,okN+' aceptados de 5 seguidos')}
  {const x=mk(g=>{g.spectator.throwCooldown=0;g.spectator.maxInFlight=99;g.spectator.startItems={trapo:10}}),ids=[];let mx=0;
    for(let i=0;i<8;i++)ids.push('e'+i);for(const id of ids)x.inv.give(id);
    for(let k=0;k<40;k++){for(const id of ids){x.w.requestThrow(spec(-7+k%5*.2,-7-(k%3)*.2,id),x.inv.get(id),'trapo',{x:0,z:0},.8)}x.step(.05);mx=Math.max(mx,x.w.objs.size)}
    ok('los espectadores no pueden saturar el ring: nunca más de maxObjects objetos a la vez',mx<=GAME.world.maxObjects&&mx>=GAME.world.maxObjects-1,`máximo observado ${mx}/${GAME.world.maxObjects}`)}
  /* 8 trayectorias y 9 barreras */
  {let inR=0,tot=0,bad=0,nan=0,viol=0;const items=['trapo','botella','cono'];
    for(let i=0;i<150;i++){const x=mk(g=>{g.spectator.throwCooldown=0;g.scenery.pickups=[]},100+i),inv=x.inv.give('e1');const a=(i/150)*6.283,R=5.2+(i%5)*.9,p=spec(Math.sin(a)*R,Math.cos(a)*R),c=arena.constrainSpectator(p.x,p.z);p.x=c.x;p.z=c.z;
      const it=items[i%3];inv.add(it,1);const r=x.w.requestThrow(p,inv,it,{x:(Math.random()-.5)*5,z:(Math.random()-.5)*5},.55+(i%4)*.15);if(!r.ok)continue;tot++;const o=r.obj;
      for(let s=0;s<600;s++){x.w.update(1/60,[],null);if(!x.w.objs.has(o.id))break;if(!Number.isFinite(o.x+o.y+o.z))nan++;
        const r_=CAT.items[it].radius;for(const b of x.w.bar)if(o.x>b[0]&&o.x<b[1]&&o.z>b[2]&&o.z<b[3]&&o.y-r_<top-.05)viol++;}
      const o2=x.w.objs.get(o.id);if(o2&&o2.state==='ground'){if(!o2.outside)inR++;}else if(o2)bad++}
    ok('trayectorias: 150 lanzamientos aleatorios sin NaN y todos terminan en reposo',nan===0&&bad===0&&tot>=140,`${tot} lanzados, ${bad} sin reposo`);
    ok('trayectorias: lanzados desde fuera hacia el ring, la mayoría cae dentro y queda disponible',inR/tot>=.5,`${inR}/${tot} (${(100*inR/tot).toFixed(0)} %) dentro del ring`);
    ok('barreras: ningún objeto atraviesa la barrera por debajo de su altura',viol===0,viol+' violaciones')}
  {const x=mk(g=>{g.scenery.pickups=[]}),inv=x.inv.give('e1');let hit=false;
    const r=x.w.requestThrow(spec(0,-5),inv,'botella',{x:0,z:3,y:.2},.0);// potencia mínima y objetivo lejos: se queda corto y choca con la barrera
    for(let i=0;i<300&&!hit;i++){x.w.update(1/60,[],null);for(const e of x.w.events)if(e.t==='barrier')hit=true}
    ok('un lanzamiento flojo y bajo choca contra la barrera (colisión física) y no entra',hit,hit?'evento barrera':'no chocó')}
  /* 10 permanencia */
  {const x=mk(g=>{g.scenery.pickups=[]}),inv=x.inv.give('e1');x.w.requestThrow(spec(0,-5.5),inv,'trapo',{x:0,z:0},.6);x.step(2);const o=[...x.w.objs.values()][0];
    ok('el objeto caído queda en el suelo, disponible',o&&o.state==='ground'&&!o.outside);x.step(CAT.items.trapo.lifetime-1.5);const still=x.w.objs.size;x.step(3);
    ok('desaparece al terminar su tiempo de permanencia',still===1&&x.w.objs.size===0,`a ${CAT.items.trapo.lifetime-1.5+2}s: ${still}, después: ${x.w.objs.size}`);
    const y=mk(g=>{g.scenery.pickups=[]}),i2=y.inv.give('e1');y.w.requestThrow(spec(0,-5.5),i2,'trapo',{x:0,z:-9},.5);y.step(2);y.step(GAME.world.outsideLifetime+1);
    ok('lo que cae fuera del ring (inalcanzable) se elimina antes (outsideLifetime)',y.w.objs.size===0)}
  /* 11-15 recogida, mochila de 2, soltar, cambiar, trapo limpia */
  {const x=mk(g=>{g.scenery.pickups=[]}),put=(item,px,pz)=>{const it=CAT.items[item],o=x.w._add(item,px,.3,pz,{harmless:true});x.w._settle(o,it);o.pickAt=0;return o};
    const o=put('botella',1.5,0);const near=x.w.pickup(x.fr()[0]);ok('recoger: solo si el objeto está cerca (a 3 m no)',!near.ok&&near.reason==='nada cerca');
    x.B.body.x=1.2;const b=x.w.pickup({x:1.2,z:0,yaw:0,c:x.B});ok('cualquiera de los dos combatientes puede recogerlo (no importa quién lo lanzó)',b.ok&&x.B.item&&x.B.item.id==='botella'&&!x.w.objs.has(o.id));
    x.B.lock=0;const o2=put('palo',1.2,.3),o3=put('cuchillo',1.2,-.3);x.w.pickup({x:1.2,z:0,yaw:0,c:x.B});x.B.lock=0;
    ok('mochila de 2: el segundo objeto equipa y guarda el anterior',x.B.item.id==='palo'&&x.B.stow&&x.B.stow.id==='botella');
    const before=x.w.objs.size;x.w.pickup({x:1.2,z:0,yaw:0,c:x.B});
    ok('con las manos y la espalda llenas, el tercer objeto sustituye al de la mano y éste cae al suelo',x.B.item.id==='cuchillo'&&x.B.stow.id==='botella'&&[...x.w.objs.values()].some(q=>q.item==='palo'&&q.harmless),'mano '+x.B.item.id);
    x.B.lock=0;const sw=x.w.swap({x:1.2,z:0,yaw:0,c:x.B});ok('cambiar de objeto intercambia mano y espalda',sw.ok&&x.B.item.id==='botella'&&x.B.stow.id==='cuchillo');
    x.B.lock=0;const dr=x.w.drop({x:1.2,z:0,yaw:0,c:x.B});const dropped=[...x.w.objs.values()].find(q=>q.item==='botella'&&q.by===null&&q.state==='air');
    ok('soltar: el objeto cae delante, el de la espalda pasa a la mano, y no se puede recoger al instante',dr.ok&&x.B.item.id==='cuchillo'&&!x.B.stow&&dropped&&dropped.pickAt>x.w.time);
    x.A.state='attack';const pa=x.w.pickup({x:-1.5,z:0,yaw:0,c:x.A});ok('no se puede recoger en mitad de un ataque',!pa.ok&&pa.reason==='ocupado');x.A.state='idle';
    x.B.addStain({part:'Head',a:0,h:.5,sz:.1,col:'#6b4423'});x.B.cloth=5;put('trapo',1.3,.1);x.B.lock=0;const cl=x.w.pickup({x:1.2,z:0,yaw:0,c:x.B});
    ok('recoger un trapo limpia manchas y trapo de la cabeza',cl.ok&&cl.action==='clean'&&x.B.stains.length===0&&x.B.cloth===0)}
  /* 16 impactos cómicos */
  {const x=mk(g=>{g.scenery.pickups=[]}),hit=(item,fi=0)=>x.m.thrown(fi?x.B:x.A,{item,dmg:CAT.items[item].throw.dmg,stun:CAT.items[item].throw.stun,effect:CAT.items[item].throw.effect,stain:CAT.items[item].throw.effect==='stain'?x.w.makeStain(CAT.items[item]):null,by:'e1'});
    const r=hit('barro');ok('el barro mancha al combatiente (mancha con duración configurada)',r==='hit'&&x.A.stains.length===1&&Math.abs(x.A.stains[0].t-GAME.combat.stainTime)<.01);
    x.step(GAME.combat.stainTime+.5);ok('la mancha desaparece pasado el tiempo configurado',x.A.stains.length===0);
    for(let i=0;i<9;i++)hit('barro');ok('máximo de manchas simultáneas',x.A.stains.length===GAME.combat.maxStains);
    x.A.stains.length=0;x.A.invuln=0;x.A.state='dodge';x.A.t=.1;const rd=hit('barro');ok('esquivando a tiempo no se recibe el impacto',rd==='dodged'&&x.A.stains.length===0);x.A.state='idle';
    x.A.state='block';x.A.guard=50;const rb=hit('barro');ok('bloqueando no hay mancha',rb==='blocked'&&x.A.stains.length===0);x.A.state='idle';
    const rc=hit('trapo');ok('el trapo cubre la cabeza el tiempo configurado y luego se quita',rc==='hit'&&Math.abs(x.A.cloth-GAME.combat.clothTime)<.01);x.step(GAME.combat.clothTime+.3);ok('…y desaparece',x.A.cloth===0);
    const e0=x.B.end;for(let i=0;i<200;i++){x.B.state='idle';x.B.down=0;hit('botella',1);x.m.events.length=0}
    ok('los objetos lanzados nunca incapacitan ni deciden la pelea (resistencia ≥ suelo, sigue el combate)',x.B.end>=GAME.combat.thrownFloor-1e-6&&x.m.phase==='fight'&&x.B.stun<=CS.CFG.stunMax*.7+1e-6,`resistencia ${x.B.end.toFixed(1)}, aturdimiento ${x.B.stun.toFixed(0)}`)}
  /* impacto de ida y vuelta: objeto real contra combatiente real */
  {const x=mk(g=>{g.scenery.pickups=[]}),inv=x.inv.give('e1');let hits=0,stain=0;
    for(let i=0;i<30;i++){x.A.body.x=-1.6;x.A.stains.length=0;inv.readyAt=0;inv.add('barro',1);const r=x.w.requestThrow(spec(-7,0),inv,'barro',{x:-1.6,z:0},.9);if(!r.ok)continue;x.step(1.2);if(x.A.stains.length)stain++}
    ok('un barro lanzado desde fuera impacta de verdad al combatiente y deja mancha (simulación completa)',stain>=22,`${stain}/30 manchan (el resto falla por dispersión o cae antes)`)}
  /* 18-20 armas */
  {const mkb=(item)=>{const x=mk(g=>{g.scenery.pickups=[]});x.A.item={id:item,dur:CAT.items[item].melee.dur};x.B.body.x=-1.0;return x},dmg=[];
    for(const id of Object.keys(CAT.items).filter(k=>CAT.items[k].melee)){const x=mkb(id);x.A.press('punch');x.step(1.3);dmg.push([id,100-x.B.end])}
    const one=Object.fromEntries(dmg);ok('cada arma hace daño propio y ningún golpe aislado incapacita',dmg.every(d=>d[1]>0&&d[1]<=25)&&one.machete>one.palo&&one.palo>one.cuchillo,JSON.stringify(one));
    const j=mk(g=>{g.scenery.pickups=[]});j.B.body.x=-1.0;j.A.press('punch');j.step(1.3);ok('con las manos vacías el golpe sigue siendo el jab original',Math.abs((100-j.B.end)-5)<.01);
    const x=mkb('botella');x.A.stow={id:'palo',dur:14};x.A.press('punch');x.step(1.3);ok('la botella se rompe al primer impacto, avisa (itembreak) y el objeto de la espalda pasa a la mano',x.log.some(e=>e.t==='itembreak'&&e.item==='botella')&&x.A.item&&x.A.item.id==='palo'&&!x.A.stow,'mano: '+(x.A.item&&x.A.item.id));
    const y=mkb('palo');const d0=y.A.item.dur;y.A.press('punch');y.step(1.3);ok('el palo se desgasta con cada impacto',y.A.item.dur===d0-1);
    const z=mkb('machete');z.B.end=30;z.B.stun=65;z.A.press('punch');z.step(1.0);ok('un golpe pesado a un rival débil lo derriba y suelta su objeto',(z.B.state==='down'||z.B.state==='getup')||z.B.end<=0);
    const k=mk(g=>{g.scenery.pickups=[]});k.B.item={id:'palo',dur:5};k.B.body.x=-1;k.B.end=30;k.B.stun=65;k.A.item={id:'machete',dur:20};k.A.press('punch');k.step(.9);k.w.update(1/60,k.fr(),k.hooks);
    ok('al ser derribado se suelta el objeto de la mano al suelo (inofensivo y recogible)',!k.B.item&&[...k.w.objs.values()].some(q=>q.item==='palo'&&q.harmless),'item B: '+(k.B.item&&k.B.item.id))}
  /* 22-24 snapshot y determinismo y pelea completa */
  {const run=()=>{const x=mk(g=>{g.spectator.throwCooldown=.3},42),inv=x.inv.give('e1');for(let i=0;i<20;i++){x.step(.35);inv.add('trapo',1);x.w.requestThrow(spec(Math.sin(i)*6,-6-(i%3)),inv,'trapo',{x:Math.cos(i)*3,z:Math.sin(i*2)*3},.4+(i%5)*.12)}x.step(3);return JSON.stringify(x.w.snapshot())};
    const s1=run(),s2=run();ok('determinista: misma semilla y mismas entradas dan el mismo estado (sincronizable en servidor)',s1===s2&&s1.length>10);ok('snapshot serializable para la red',(()=>{try{JSON.parse(s1);return true}catch(e){return false}})())}
  {const x=mk(),a=x.A,b=x.B;let ended=false,items=0;x.B.body.x=-.9;
    for(let i=0;i<60*120&&x.m.phase==='fight';i++){if(i%5===0){for(const c of[a,b]){const o=c===a?b:a;const f={x:c.body.x,z:c.body.z,yaw:0,c};if(!c.item&&c.canPickup())x.w.pickup(f);if(c.canAct()&&Math.hypot(c.body.x-o.body.x,c.body.z-o.body.z)<1.4&&Math.random()<.35)c.press(Math.random()<.7?'punch':'kick')}}
      if(a.item||b.item)items++;x.m.update(1/60);x.w.update(1/60,x.fr(),x.hooks);if(x.m.phase!=='fight')ended=true}
    ok('una pelea con armas y recogidas termina por incapacitación con ganador',ended&&x.m.winner>=0,`fase ${x.m.phase}, ganador ${x.m.winner}, ${(x.m.t).toFixed(1)} s`)}
  return res}
return{run}})();
if(typeof module!=='undefined')module.exports=ObjectSelfTest;if(typeof window!=='undefined')window.ObjectSelfTest=ObjectSelfTest;
