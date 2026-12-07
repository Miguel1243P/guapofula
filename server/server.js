/* server.js — servidor HTTP + WebSocket de "Peleas callejeras". Sin dependencias (solo Node 18+). Uso: node server/server.js  (PORT por variable de entorno).
   Sirve el cliente en "/" y el juego en "/ws". Salas por código de 4 letras, hasta 8 jugadores. Toda la lógica de juego vive en FightRoom (autoridad del servidor). */
const http=require('http'),fs=require('fs'),path=require('path'),ws=require('./ws.js'),{FightRoom,MAX_PLAYERS}=require('./FightRoom.js');
const ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ',MAX_ROOMS=40,MAX_MSG=4096,RATE=120,IDLE_MS=120000;
function start(port,opts={}){
  const rooms=new Map(),pub=path.join(__dirname,'public','index.html');
  const server=http.createServer((req,res)=>{const u=req.url.split('?')[0];
    if(u==='/health'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,rooms:rooms.size,players:[...rooms.values()].reduce((a,r)=>a+r.players.size,0)}));return}
    if(u==='/'||u==='/index.html'){fs.readFile(pub,(e,d)=>{if(e){res.writeHead(404);res.end('Falta server/public/index.html (ejecuta node tools/build.js)');return}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'});res.end(d)});return}
    res.writeHead(404);res.end('No encontrado')});
  const newCode=()=>{for(let k=0;k<200;k++){let c='';for(let i=0;i<4;i++)c+=ALPHA[Math.floor(Math.random()*ALPHA.length)];if(!rooms.has(c))return c}return null};
  ws.attach(server,'/ws',(conn)=>{
    let room=null,pid=null,tokens=RATE,last=Date.now(),seen=Date.now();
    const send=s=>conn.send(s),err=r=>conn.send(JSON.stringify({type:'err',reason:r}));
    const idle=setInterval(()=>{if(Date.now()-seen>IDLE_MS)conn.close(1001)},10000);
    conn.onclose=()=>{clearInterval(idle);if(room){room.removePlayer(pid);if(room.players.size===0)rooms.delete(room.code);room=null}};
    conn.onmessage=txt=>{seen=Date.now();const now=Date.now();tokens=Math.min(RATE*2,tokens+(now-last)/1000*RATE);last=now;if(--tokens<0){conn.close(1008);return}
      if(txt.length>MAX_MSG){conn.close(1009);return}let m;try{m=JSON.parse(txt)}catch(e){return}if(!m||typeof m!=='object'||typeof m.type!=='string')return;
      if(m.type==='ping'){conn.send('{"type":"pong"}');return}
      if(!room){if(m.type!=='hello')return;let r;
        if(m.mode==='create'){if(rooms.size>=MAX_ROOMS)return err('Servidor lleno, inténtalo más tarde');const c=newCode();if(!c)return err('No se pudo crear la sala');r=new FightRoom(c);rooms.set(c,r)}
        else if(m.mode==='join'){r=rooms.get(String(m.room||'').toUpperCase().trim());if(!r)return err('Sala no encontrada')}else return err('Modo no válido');
        const a=r.addPlayer(send,m.name,m.color);if(!a.ok){if(m.mode==='create')rooms.delete(r.code);return err(a.reason)}room=r;pid=a.p.id;return}
      room.handle(pid,m)};
  });
  let t0=process.hrtime.bigint();
  const loop=setInterval(()=>{const t=process.hrtime.bigint(),dt=Number(t-t0)/1e9;t0=t;for(const r of rooms.values())if(r.phase!=='lobby'){try{r.tick(dt)}catch(e){console.error('[sala '+r.code+']',e);r.notice='Error del servidor: combate cancelado';r._toLobby();r.broadcastLobby()}}},1000/60);
  return new Promise(res=>server.listen(port,()=>res({server,rooms,port:server.address().port,close:()=>{clearInterval(loop);for(const r of rooms.values())for(const p of r.list())try{p.send('{"type":"err","reason":"Servidor detenido"}')}catch(e){}server.close();server.closeAllConnections&&server.closeAllConnections()}})))}
module.exports={start};
if(require.main===module){const port=+process.env.PORT||8080;start(port).then(s=>console.log('Peleas callejeras escuchando en http://localhost:'+s.port+'  (WebSocket /ws, '+MAX_PLAYERS+' jugadores por sala)'))}
