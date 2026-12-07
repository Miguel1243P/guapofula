/* ws.js — servidor WebSocket mínimo (RFC 6455) SIN dependencias, sobre el módulo http de Node.
   Soporta: handshake, tramas de texto, fragmentación, ping/pong, cierre, máscara del cliente, límites de tamaño. No soporta extensiones (permessage-deflate) ni binarios. */
const crypto=require('crypto'),GUID='258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
class Conn{
  constructor(sock,opts){this.sock=sock;this.max=opts.maxPayload||8192;this.buf=Buffer.alloc(0);this.frag=null;this.open=true;this.onmessage=()=>{};this.onclose=()=>{};
    sock.on('data',d=>{try{this._data(d)}catch(e){this.close(1002)}});sock.on('close',()=>this._closed());sock.on('error',()=>this._closed());sock.setNoDelay(true)}
  _closed(){if(this.open){this.open=false;this.onclose()}}
  _data(d){this.buf=Buffer.concat([this.buf,d]);
    for(;;){const b=this.buf;if(b.length<2)return;const fin=(b[0]&128)!==0,op=b[0]&15,masked=(b[1]&128)!==0;let len=b[1]&127,off=2;
      if(!masked)return this.close(1002); // el cliente SIEMPRE enmascara
      if(len===126){if(b.length<4)return;len=b.readUInt16BE(2);off=4}else if(len===127){if(b.length<10)return;const hi=b.readUInt32BE(2);if(hi)return this.close(1009);len=b.readUInt32BE(6);off=10}
      if(len>this.max)return this.close(1009);if(b.length<off+4+len)return;
      const mask=b.slice(off,off+4),pl=Buffer.from(b.slice(off+4,off+4+len));for(let i=0;i<len;i++)pl[i]^=mask[i&3];this.buf=b.slice(off+4+len);
      if(op===8){this.close(1000);return}
      if(op===9){this._frame(10,pl);continue}if(op===10)continue;
      if(op===1||op===0){if(op===1)this.frag=[];if(!this.frag)return this.close(1002);this.frag.push(pl);if(this.frag.reduce((a,x)=>a+x.length,0)>this.max)return this.close(1009);
        if(fin){const s=Buffer.concat(this.frag).toString('utf8');this.frag=null;this.onmessage(s)}}
      else return this.close(1003)}}
  _frame(op,pl){if(!this.open)return;const n=pl.length;let h;
    if(n<126)h=Buffer.from([128|op,n]);else if(n<65536){h=Buffer.alloc(4);h[0]=128|op;h[1]=126;h.writeUInt16BE(n,2)}else{h=Buffer.alloc(10);h[0]=128|op;h[1]=127;h.writeUInt32BE(n,6)}
    try{this.sock.write(Buffer.concat([h,pl]))}catch(e){}}
  send(s){this._frame(1,Buffer.from(s,'utf8'))}
  close(code=1000){if(!this.open)return;const p=Buffer.alloc(2);p.writeUInt16BE(code);this._frame(8,p);this.open=false;try{this.sock.end()}catch(e){}this.onclose()}
}
function attach(server,path,onconn,opts={}){
  server.on('upgrade',(req,sock)=>{
    if(req.url.split('?')[0]!==path||(req.headers.upgrade||'').toLowerCase()!=='websocket'||!req.headers['sec-websocket-key']){sock.destroy();return}
    if(opts.verify&&!opts.verify(req)){sock.write('HTTP/1.1 403 Forbidden\r\n\r\n');sock.destroy();return}
    const acc=crypto.createHash('sha1').update(req.headers['sec-websocket-key']+GUID).digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+acc+'\r\n\r\n');
    onconn(new Conn(sock,opts),req)})}
module.exports={attach,Conn};
