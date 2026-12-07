/* InventorySystem — inventario limitado de espectadores (lógica pura; en la Etapa 6 vive SOLO en el servidor).
   Capacidad en "huecos": cada objeto ocupa `size` huecos. Al lanzar se consume y se activa una espera.
   El cliente nunca escribe aquí: solo pide lanzar (ObjectSystem.requestThrow) y recibe el estado resultante. */
const InventorySystem=(()=>{
class Inventory{
  constructor(catalog,cfg){this.cat=catalog;this.cap=cfg.inventoryCapacity;this.cd=cfg.throwCooldown;this.counts={};this.readyAt=0}
  used(){let u=0;for(const k in this.counts)u+=this.counts[k]*this.cat[k].size;return u}
  free(){return this.cap-this.used()}
  count(id){return this.counts[id]||0}
  /* Añade hasta n unidades que quepan. Devuelve las que realmente entraron (nunca supera la capacidad). */
  add(id,n=1){const it=this.cat[id];if(!it||!it.throw||!it.spectator||!Number.isInteger(n)||n<1)return 0;
    const fit=Math.min(n,Math.floor(this.free()/it.size));if(fit>0)this.counts[id]=this.count(id)+fit;return fit}
  cooldownLeft(now){return Math.max(0,this.readyAt-now)}
  can(id,now){if(!this.cat[id])return{ok:false,reason:'objeto desconocido'};if(this.count(id)<1)return{ok:false,reason:'sin existencias'};
    if(this.cooldownLeft(now)>0)return{ok:false,reason:'en espera'};return{ok:true,reason:''}}
  /* Consume una unidad y arranca la espera. Solo se llama tras validar TODO lo demás. */
  consume(id,now){if(this.count(id)<1)return false;this.counts[id]--;if(this.counts[id]<=0)delete this.counts[id];this.readyAt=now+this.cd;return true}
  snapshot(now){return{cap:this.cap,used:this.used(),items:Object.assign({},this.counts),cd:this.cooldownLeft(now),cdMax:this.cd}}
}
/* Gestor: un inventario por jugador (creado por el servidor con la configuración). */
class Inventories{
  constructor(catalog,cfg){this.cat=catalog;this.cfg=cfg;this.map=new Map();this.acc=new Map()}
  give(pid){const inv=new Inventory(this.cat,this.cfg);for(const id in this.cfg.startItems)inv.add(id,this.cfg.startItems[id]);this.map.set(pid,inv);this.acc.set(pid,0);return inv}
  get(pid){return this.map.get(pid)||null}
  remove(pid){this.map.delete(pid);this.acc.delete(pid)}
  /* Reposición lenta y acotada (desactivada por defecto): nunca supera stockCap ni la capacidad. */
  update(dt){const r=this.cfg.refill;if(!r||!r.enabled)return;
    for(const[pid,inv]of this.map){const a=(this.acc.get(pid)||0)+dt;if(a>=r.every){this.acc.set(pid,0);if(inv.count(r.item)<r.stockCap)inv.add(r.item,1)}else this.acc.set(pid,a)}}
}
return{Inventory,Inventories}})();
if(typeof module!=='undefined')module.exports=InventorySystem;if(typeof window!=='undefined')window.InventorySystem=InventorySystem;
