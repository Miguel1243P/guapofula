/* ArenaView — dibuja el ring y la zona de espectadores a partir de ArenaSystem (mismas cajas que usa la colisión). */
function buildArenaView(T,scene,arena){
  const c=arena.cfg,M=(col)=>new T.MeshLambertMaterial({color:col,flatShading:true}),g=new T.Group();scene.add(g);
  const box=(sx,sy,sz,x,y,z,col)=>{const m=new T.Mesh(new T.BoxGeometry(sx,sy,sz),M(col));m.position.set(x,y,z);g.add(m);return m};
  box(c.outer*2+6,.1,c.outer*2+6,0,-.06,0,0x5a5d66);                       // asfalto
  box(c.half*2,.06,c.half*2,0,-.01,0,0xb9a98a);                              // lona del ring
  box(c.half*2-.6,.02,c.half*2-.6,0,.025,0,0xa89a7c);
  box((c.outer-c.half-c.wall)*2+c.half*2+c.wall*2,.04,.2,0,.02,c.half+c.wall+.9,0xd0c56a); // línea de zona de espectadores
  const h=1.15;
  for(const b of arena.barriers()){                                          // barreras = mismas cajas que bloquean
    box(b.sx,.14,b.sz,b.cx,h,b.cz,0xd24a4a);box(b.sx,.1,b.sz,b.cx,.65,b.cz,0xe8e8e8);box(b.sx,.1,b.sz,b.cx,.2,b.cz,0x3a6fd2)}
  for(const sx of[-1,1])for(const sz of[-1,1])box(.28,1.5,.28,sx*(c.half+c.wall/2),.75,sz*(c.half+c.wall/2),0x30343e); // postes
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2,r=c.outer-.6;box(.5,2.6,.5,Math.cos(a)*r,1.3,Math.sin(a)*r,0x8c93a6)} // farolas/pilares
  return g}
if(typeof window!=='undefined')window.buildArenaView=buildArenaView;
