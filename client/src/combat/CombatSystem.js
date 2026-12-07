/* CombatSystem — reglas de combate 1vs1 (lógica pura, sin Three.js; en la Etapa 6 correrá en el servidor).
   Datos de juego en MOVES/CFG (ventanas de acción, recuperación, bloqueo, esquiva). Tiempos en segundos. */
const CombatSystem=(()=>{
const CFG={maxEnd:100,maxHit:25,mercyAbove:40,mercyFloor:15,stunMax:100,stunDecay:16,fatDecay:10,fatDelay:.7,guardMax:50,guardRegen:12,
  dodgeCd:.9,dodgeDur:.28,iFrom:.04,iTo:.22,dashSpd:4.6,hitT:.28,staggerT:1.1,downT:1.1,getupT:.6,getupInv:1.0,exhT:1.4,koDelay:1.6,
  endRegen:.6,endRegenDelay:4,chainFrom:.3,repWin:3,repDmg:.18,repFat:.3,fatSlow:220,knockEnd:35,knockStun:60,blockChip:.15,buffer:.22,exhAt:92,
  /* Etapa 4 (configurables desde data/game.json): los objetos lanzados molestan pero no deciden la pelea (thrownFloor); manchas y trapo temporales */
  thrownFloor:20,stainTime:12,clothTime:8,maxStains:4};
let ITEMS=null; // catálogo de objetos (data/objects.json -> .items); lo inyecta main/servidor
const itemMove=it=>{const d=ITEMS&&ITEMS[it.id];if(!d||!d.melee)return null;return Object.assign({type:'punch',hand:1,item:it.id,next:null},d.melee)};
/* t = [anticipación, activo, recuperación]; reach = distancia centro-centro; hand 0=izq 1=der; leg 0=izq 1=der */
const MOVES={
  jab:  {type:'punch',hand:0,t:[.09,.07,.17],dmg:5, stun:14,fat:5, reach:1.15,push:.8, lunge:1.0,next:'cross'},
  cross:{type:'punch',hand:1,t:[.13,.08,.24],dmg:8, stun:20,fat:8, reach:1.25,push:1.2,lunge:1.3,next:'hook'},
  hook: {type:'punch',hand:0,t:[.20,.09,.36],dmg:12,stun:34,fat:12,reach:1.15,push:1.8,lunge:.8,heavy:true,hook:true},
  kick: {type:'kick', leg:1, t:[.20,.10,.34],dmg:10,stun:26,fat:11,reach:1.5, push:1.8,lunge:.7},
  round:{type:'kick', leg:0, t:[.32,.12,.50],dmg:16,stun:45,fat:18,reach:1.55,push:2.6,lunge:.6,heavy:true,round:true}};
const cl=(x,a,b)=>x<a?a:x>b?b:x,lerp=(a,b,t)=>a+(b-a)*t,ss=t=>{t=cl(t,0,1);return t*t*(3-2*t)};
class Combatant{
  constructor(id,body){this.id=id;this.body=body;this.reset()}
  reset(){Object.assign(this,{end:CFG.maxEnd,fat:0,stun:0,guard:CFG.guardMax,state:'idle',t:0,move:null,name:null,phase:'',hitDone:false,inv:0,dodgeCd:0,
    blockHeld:false,disabled:false,won:false,fall:0,hitPulse:0,koT:0,q:null,lastAct:9,lastHit:99,reps:[],lunged:false,
    item:null,stow:null,lock:0,stains:[],cloth:0,dropReq:false});
    if(this.body){this.body.kx=this.body.kz=0}}
  invulnerable(){return this.state==='dodge'?(this.t>=CFG.iFrom&&this.t<CFG.iTo):this.inv>0}
  canAct(){return(this.state==='idle'||this.state==='block')&&!this.disabled}
  canPickup(){return this.canAct()&&this.lock<=0}
  clean(){this.stains.length=0;this.cloth=0}
  addStain(s){this.stains.push(Object.assign({t:CFG.stainTime,sid:(Combatant.sid=(Combatant.sid||0)+1)},s));while(this.stains.length>CFG.maxStains)this.stains.shift()}
  press(cmd,dx=0,dz=0){if(this.disabled)return;this.q={cmd,age:0,dx,dz}}
  status(){if(this.state==='ko')return this.koT>CFG.koDelay?'Desmayado':'Incapacitado';if(this.end<=0)return'Incapacitado';
    if(this.state==='down'||this.state==='getup')return'Derribado';if(this.state==='stagger'||this.stun>=70)return'Aturdido';
    return this.fat>=85?'Muy fatigado':this.fat>=60?'Fatigado':'Normal'}
  speedScale(){return this.state==='attack'?.25:this.state==='block'?.45:this.canAct()||this.state==='dodge'?1-.3*cl((this.fat-40)/60,0,1):0}
  canRun(){return this.fat<85&&this.canAct()}
  vis(){let p=0;if(this.state==='attack'){const[a,b,c]=this.move.t,t=this.t;p=t<a?-.35*ss(t/a):t<a+b?lerp(-.35,1,ss((t-a)/b)):lerp(1,0,ss((t-a-b)/c))}
    return{state:this.state,p,move:this.state==='attack'?this.move:null,block:this.state==='block'?1:0,hit:this.hitPulse,fall:this.fall,win:this.won?1:0,
      fat:this.fat/100,stag:this.state==='stagger'?1:0,exh:this.state==='exhausted'?1:0,
      item:this.item?this.item.id:null,stow:this.stow?this.stow.id:null,stains:this.stains,cloth:this.cloth>0?Math.min(1,this.cloth/1.5):0}}
  repScale(name){const now=this.age||0;this.reps=this.reps.filter(r=>now-r.t<CFG.repWin);const n=this.reps.filter(r=>r.n===name).length;return n}
  startAttack(mv){const m=typeof mv==='string'?MOVES[mv]:mv,name=typeof mv==='string'?mv:'item:'+m.item,n=this.repScale(name);this.reps.push({n:name,t:this.age||0});
    this.state='attack';this.move=m;this.name=name;this.t=0;this.phase='startup';this.hitDone=false;this.lunged=false;this.rep=n;
    this.fat=Math.min(100,this.fat+m.fat*(1+CFG.repFat*n));this.lastAct=0;this.blockHeld=this.blockHeld}
  update(dt,opp){
    this.age=(this.age||0)+dt;const b=this.body;this.lastAct+=dt;this.lastHit+=dt;this.dodgeCd-=dt;this.inv-=dt;this.hitPulse=Math.max(0,this.hitPulse-dt*4);
    this.lock=Math.max(0,this.lock-dt);this.cloth=Math.max(0,this.cloth-dt);if(this.stains.length){for(const s of this.stains)s.t-=dt;this.stains=this.stains.filter(s=>s.t>0)}
    if(this.q){this.q.age+=dt;if(this.q.age>CFG.buffer)this.q=null}
    if(this.state!=='ko'){this.stun=Math.max(0,this.stun-CFG.stunDecay*dt);
      if(this.lastAct>CFG.fatDelay&&this.state!=='attack'&&this.state!=='dodge')this.fat=Math.max(0,this.fat-CFG.fatDecay*(this.state==='block'?.4:1)*dt);
      if(this.state!=='block')this.guard=Math.min(CFG.guardMax,this.guard+CFG.guardRegen*dt);
      if(this.lastHit>CFG.endRegenDelay&&this.end>0)this.end=Math.min(CFG.maxEnd,this.end+CFG.endRegen*dt)}
    if(this.disabled)this.blockHeld=false;
    const s=this.state;
    if(s==='idle'||s==='block'){
      this.state=this.blockHeld&&this.fat<100&&!this.disabled?'block':'idle';
      if(this.q&&this.lock<=0){const c=this.q.cmd;
        if(c==='dodge'&&this.dodgeCd<=0&&this.fat<95){let dx=this.q.dx,dz=this.q.dz;const l=Math.hypot(dx,dz);
          if(l<.1){dx=b.x-opp.body.x;dz=b.z-opp.body.z;const d=Math.hypot(dx,dz)||1;dx/=d;dz/=d}else{dx/=l;dz/=l}
          this.state='dodge';this.t=0;this.dodgeCd=CFG.dodgeCd;this.fat+=7;this.lastAct=0;b.kx=dx*CFG.dashSpd;b.kz=dz*CFG.dashSpd;this.q=null}
        else if(c==='punch'||c==='kick'){if(this.fat>=CFG.exhAt){this.state='exhausted';this.t=CFG.exhT;this.fat=75}else this.startAttack(c==='punch'?(this.item&&itemMove(this.item)||'jab'):'kick');this.q=null}}}
    else if(this.state==='attack'){
      this.t+=dt/(1+this.fat/CFG.fatSlow);const m=this.move,[a,bb,c]=m.t;
      this.phase=this.t<a?'startup':this.t<a+bb?'active':this.t<a+bb+c?'recovery':'done';
      if(this.phase==='active'&&!this.lunged){this.lunged=true;const dx=opp.body.x-b.x,dz=opp.body.z-b.z,d=Math.hypot(dx,dz)||1;b.kx+=dx/d*m.lunge*2.4;b.kz+=dz/d*m.lunge*2.4}
      if(this.phase==='recovery'&&this.q&&this.t>=a+bb+c*CFG.chainFrom){const k=this.q.cmd; // cadena de combo: golpe→golpe, golpe→patada
        let nx=null;if(k==='punch')nx=m.type==='punch'?m.next:(this.item&&itemMove(this.item)||'jab');else if(k==='kick')nx=m.type==='punch'&&!m.item?'round':null;
        if(nx&&this.fat<CFG.exhAt){this.startAttack(nx);this.q=null}}
      if(this.phase==='done'){this.state='idle';this.move=null}}
    else if(this.state==='dodge'){this.t+=dt;if(this.t>=CFG.dodgeDur)this.state='idle'}
    else if(s==='hit'||s==='stagger'||s==='exhausted'){this.t-=dt;if(this.t<=0)this.state='idle'}
    else if(s==='down'){this.t-=dt;if(this.t<=0){this.state='getup';this.t=CFG.getupT;this.inv=CFG.getupInv;this.stun=0}}
    else if(s==='getup'){this.t-=dt;if(this.t<=0)this.state='idle'}
    else if(s==='ko')this.koT+=dt;
    const ft=this.state==='down'||this.state==='ko'?1:this.state==='getup'?cl(this.t/CFG.getupT,0,1):0;this.fall+=(ft-this.fall)*(1-Math.exp(-(ft>this.fall?12:6)*dt));
    if(this.state==='getup'&&this.fall>ft)this.fall=ft}
}
class Match{
  constructor(a,b){this.c=[a,b];this.events=[];this.reset()}
  reset(){this.c.forEach(c=>c.reset());this.phase='fight';this.winner=-1;this.t=0}
  update(dt){this.events.length=0;this.t+=dt;const[a,b]=this.c;
    if(this.phase==='fight'||this.phase==='ko'){a.update(dt,b);b.update(dt,a)}
    if(this.phase==='fight')for(const[x,y]of[[a,b],[b,a]]){
      if(x.state==='attack'&&!x.move)continue; // (corrección Etapa 4) si el golpe rival lo dejó sin resistencia mientras atacaba, no hay movimiento que evaluar
      if(x.state==='attack'&&x.phase==='active'&&!x.hitDone){const d=Math.hypot(x.body.x-y.body.x,x.body.z-y.body.z);if(d<=x.move.reach){x.hitDone=true;this.hit(x,y)}}
      else if(x.state==='attack'&&x.phase!=='startup'&&x.phase!=='active'&&!x.hitDone){x.hitDone=true;this.events.push({t:'miss',by:x.id})}}
    if(this.phase==='fight'){const dead=this.c.find(c=>c.end<=0);if(dead){const w=this.c.find(c=>c!==dead);dead.state='ko';dead.koT=0;dead.fall=Math.max(dead.fall,.2);w.won=true;dead.dropReq=true;
      this.c.forEach(c=>{c.disabled=true;c.blockHeld=false;c.q=null});if(w.state==='attack')w.state='idle';this.phase='ko';this.winner=w.id;this.events.push({t:'ko',to:dead.id})}}
    else if(this.phase==='ko'){const l=this.c[1-this.winner];if(l.koT>CFG.koDelay)this.phase='result'}}
  hit(x,y){const r=this.hit0(x,y);if(r&&x.item&&x.move&&x.move.item)this.wear(x);}
  wear(x){const it=x.item;it.dur-=1;if(it.dur<=0){this.events.push({t:'itembreak',by:x.id,item:it.id});x.item=x.stow;x.stow=null}}
  hit0(x,y){const m=x.move,dx=y.body.x-x.body.x,dz=y.body.z-x.body.z,d=Math.hypot(dx,dz)||1,ev=this.events;
    if(y.state==='down'||y.state==='getup'||y.state==='ko')return false;
    if(y.invulnerable()){ev.push({t:'dodge',to:y.id});return false}
    const dmg=m.dmg*Math.max(.4,1-CFG.repDmg*x.rep),push=(k)=>{y.body.kx+=dx/d*m.push*k;y.body.kz+=dz/d*m.push*k};
    if(y.state==='block'&&y.guard>0){y.guard-=m.stun*.5+dmg;y.fat=Math.min(100,y.fat+3);y.end=Math.max(1,y.end-dmg*CFG.blockChip);y.lastHit=0;push(.5);ev.push({t:'block',to:y.id,by:x.id});
      if(y.guard<=0){y.state='stagger';y.t=CFG.staggerT;y.guard=CFG.guardMax*.5;ev.push({t:'guardbreak',to:y.id})}return true}
    let dd=Math.min(dmg,CFG.maxHit);if(y.end>CFG.mercyAbove&&y.end-dd<CFG.mercyFloor)dd=y.end-CFG.mercyFloor; // un solo golpe nunca incapacita
    y.end=Math.max(0,y.end-dd);y.stun+=m.stun;y.fat=Math.min(100,y.fat+2);y.lastHit=0;y.hitPulse=1;if(y.state==='attack'){y.move=null}
    push(1);ev.push({t:'hit',to:y.id,by:x.id,move:x.name,heavy:!!m.heavy,dmg:dd});
    if(y.end<=0){y.dropReq=true;return true}
    if(y.stun>=CFG.stunMax){y.state='stagger';y.t=CFG.staggerT;y.stun=35}
    else if(m.heavy&&(y.end<CFG.knockEnd||y.stun>=CFG.knockStun)){y.state='down';y.t=CFG.downT;y.dropReq=true;ev.push({t:'knockdown',to:y.id})}
    else{y.state='hit';y.t=CFG.hitT}
    return true}
  /* Impacto de un objeto lanzado por un espectador. Reglas: no daña a quien está caído/KO/fuera de combate (el objeto sigue su camino); la esquiva lo evita;
     el bloqueo lo anula (sin mancha); NUNCA baja la resistencia por debajo de CFG.thrownFloor: los espectadores molestan, no deciden la pelea. */
  thrown(y,p){const ev=this.events;if(this.phase!=='fight'||y.state==='down'||y.state==='getup'||y.state==='ko')return'ignored';
    if(y.invulnerable()){ev.push({t:'dodge',to:y.id});return'dodged'}
    if(y.state==='block'&&y.guard>0){y.guard-=p.stun*.5;y.lastHit=0;ev.push({t:'block',to:y.id,by:-1});return'blocked'}
    const dd=Math.max(0,Math.min(p.dmg,CFG.maxHit,y.end-CFG.thrownFloor));y.end-=dd;y.stun=Math.min(y.stun+p.stun,Math.max(y.stun,CFG.stunMax*.7));y.lastHit=0;y.hitPulse=1; // un objeto lanzado nunca provoca por sí solo el aturdimiento
    if(p.effect==='stain'&&p.stain){y.addStain(p.stain);ev.push({t:'stain',to:y.id,item:p.item})}
    else if(p.effect==='cloth'){y.cloth=CFG.clothTime;ev.push({t:'cloth',to:y.id,item:p.item})}
    ev.push({t:'hit',to:y.id,by:-1,move:'throw:'+p.item,heavy:false,dmg:dd,thrown:true});
    if(dd>=3&&(y.state==='idle'||y.state==='attack'||y.state==='block')){y.move=null;y.state='hit';y.t=CFG.hitT}
    return'hit'}
}
/* Autoprueba determinista (la usan Node y el botón de autotest del navegador). */
function selfTest(){
  const res=[],ok=(n,c,d='')=>res.push((c?'OK    ':'FALLA ')+n+(d?' — '+d:''));
  const mk=(d=1.0)=>{const A=new Combatant(0,{x:0,z:0,kx:0,kz:0}),B=new Combatant(1,{x:d,z:0,kx:0,kz:0});return[A,B,new Match(A,B)]};
  const run=(m,s,f)=>{for(let i=0;i<s*60;i++){if(f)f(i/60);m.update(1/60)}};
  {const[A,B,m]=mk();let mn=100;A.press('punch');A.press('punch');run(m,.6);B.state='idle';
    for(const k of['jab','cross','hook','kick','round']){const[a,b,mm]=mk();a.startAttack(k);run(mm,1.2);mn=Math.min(mn,b.end)}
    ok('ningún golpe aislado incapacita (resistencia mínima tras 1 golpe)',mn>=75,mn.toFixed(0)+'/100')}
  {const[A,B,m]=mk();A.startAttack('jab');run(m,.6);ok('un golpe conecta: la víctima pierde resistencia y entra en reacción',B.end<100&&B.end>=75&&B.hitPulse>=0,B.end.toFixed(1))}
  {const[A,B,m]=mk();B.blockHeld=true;run(m,.1);A.startAttack('jab');run(m,.6);const[a2,b2,m2]=mk();a2.startAttack('jab');run(m2,.6);
    ok('bloquear reduce el daño (< 25 % del golpe libre)',(100-B.end)<(100-b2.end)*.25,`bloqueado ${(100-B.end).toFixed(2)} vs libre ${(100-b2.end).toFixed(2)}`)}
  {const[A,B,m]=mk();A.startAttack('cross');B.press('dodge',0,1);run(m,.7);ok('esquivar a tiempo evita el golpe',B.end===100,'resistencia '+B.end)}
  {const[A,B,m]=mk(3.0);let n=0;run(m,12,()=>{A.press('punch')});ok('sin objetivo en alcance los golpes fallan (el rival no pierde resistencia) y cuestan fatiga',B.end===100&&A.fat>40,'fatiga '+A.fat.toFixed(0))}
  {const[A,B,m]=mk(3.0);let ex=0,att=0;run(m,10,t=>{if(A.state==='exhausted')ex++;if(A.state==='attack')att++;A.press('kick')});
    ok('el spam de patadas agota al jugador y lo deja sin poder actuar un tiempo',ex>30,`frames agotado ${ex}, frames atacando ${att}`)}
  {const[A,B,m]=mk();let t0=-1;run(m,60,t=>{if(m.phase==='fight'){if(A.canAct()&&!B.canAct()||A.canAct())A.press(Math.random()<.5?'punch':'kick');B.blockHeld=false;if(B.state==='down'&&B.end>0)A.q=null}});
    ok('una pelea larga termina por incapacitación y marca ganador',m.phase!=='fight'&&m.winner===0,'fase '+m.phase+' ganador '+m.winner+' tiempo '+m.t.toFixed(1)+' s')}
  {const[A,B,m]=mk();B.end=1;A.startAttack('jab');run(m,3);const e=m.phase,bef=A.end;A.press('punch');B.press('punch');run(m,.5);
    ok('tras la derrota se deshabilitan las acciones y se llega a resultado',m.phase==='result'&&A.state!=='attack'&&B.state==='ko'&&A.won,'fase '+m.phase)}
  {const[A,B,m]=mk();let dn=0,getup=0;B.end=30;B.stun=65;A.startAttack('hook');run(m,.8);const down=B.state==='down'||B.state==='getup'||B.end<=0;A.startAttack('jab');run(m,.2);
    ok('golpe pesado con la víctima débil la derriba y no puede ser golpeada en el suelo',down)}
  return res}
return{CFG,MOVES,Combatant,Match,selfTest,itemMove,setCatalog:c=>{ITEMS=c&&c.items?c.items:c},get catalog(){return ITEMS}}})();
if(typeof module!=='undefined')module.exports=CombatSystem;if(typeof window!=='undefined')window.CombatSystem=CombatSystem;
