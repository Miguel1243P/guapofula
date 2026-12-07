/* Entorno simulado (THREE + DOM mínimos) para ejecutar el HTML empaquetado en Node sin navegador. */
module.exports=function makeEnv(opts={}){
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'../dist/peleas_callejeras_online.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const glb=fs.readFileSync(path.join(__dirname,'../client/assets/character.glb')),jl=glb.readUInt32LE(12),J=JSON.parse(glb.slice(20,20+jl).toString());
/* ---- THREE simulado ---- */
class V3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}set(x,y,z){this.x=x;this.y=y;this.z=z;return this}copy(o){return this.set(o.x,o.y,o.z)}clone(){return new V3(this.x,this.y,this.z)}lerp(o,t){this.x+=(o.x-this.x)*t;this.y+=(o.y-this.y)*t;this.z+=(o.z-this.z)*t;return this}
  project(){this.z=.5;return this}toArray(){return[this.x,this.y,this.z]}length(){return Math.hypot(this.x,this.y,this.z)}setScalar(k){return this.set(k,k,k)}}
class Q{constructor(){this.x=this.y=this.z=0;this.w=1}set(x,y,z,w){this.x=x;this.y=y;this.z=z;this.w=w;return this}setFromUnitVectors(a,b){this.set(0,0,0,1);return this}}
class O3{constructor(){this.name='';this.position=new V3();this.quaternion=new Q();this.rotation={x:0,y:0,z:0,order:'XYZ',set(x,y,z){this.x=x;this.y=y;this.z=z}};this.scale=new V3(1,1,1);this.children=[];this.parent=null;this.visible=true;this.userData={}}
  add(...a){for(const c of a){if(c.parent)c.parent.remove(c);c.parent=this;this.children.push(c)}return this}remove(...a){for(const c of a){const i=this.children.indexOf(c);if(i>=0){this.children.splice(i,1);c.parent=null}}return this}
  traverse(f){f(this);this.children.slice().forEach(c=>c.traverse(f))}getObjectByName(n){let r=null;this.traverse(o=>{if(o.name===n)r=o});return r}updateMatrixWorld(){}clone(){const o=new this.constructor(this.geometry,this.material);o.position.copy(this.position);o.rotation=Object.assign({},this.rotation);return o}}
class Group extends O3{}class Bone extends O3{constructor(){super();this.isBone=true}}class Mesh extends O3{constructor(g,m){super();this.geometry=g;this.material=m;this.isMesh=true}}
const geoC=n=>class{constructor(...a){this.args=a;this.kind=n}};const col=()=>({setHex(){},set(){}});
const T={Vector3:V3,Group,Mesh,Object3D:O3,Bone,Color:class{constructor(c){this.c=c}setHex(){}},Scene:class extends O3{},Fog:class{},PerspectiveCamera:class extends O3{constructor(){super();this.aspect=1;this.fov=50;this.userData={}}updateProjectionMatrix(){}lookAt(){}},
  HemisphereLight:class extends O3{},DirectionalLight:class extends O3{},WebGLRenderer:class{constructor(){this.frames=0}setPixelRatio(){}setSize(){}render(){this.frames++}},
  MeshLambertMaterial:class{constructor(o){Object.assign(this,o);this.color=col()}clone(){return new T.MeshLambertMaterial()}},MeshBasicMaterial:class{constructor(o){Object.assign(this,o)}},DoubleSide:2,sRGBEncoding:1,
  BoxGeometry:geoC('box'),CylinderGeometry:geoC('cyl'),SphereGeometry:geoC('sph'),ConeGeometry:geoC('cone'),IcosahedronGeometry:geoC('ico'),TetrahedronGeometry:geoC('tet'),OctahedronGeometry:geoC('oct'),CircleGeometry:geoC('circ'),RingGeometry:geoC('ring')};
T.GLTFLoader=class{parse(buf,_,ok){const nodes=J.nodes.map(n=>{const isJ=J.skins[0].joints.includes(J.nodes.indexOf(n));const o=(isJ?new Bone():new Group());o.name=n.name||'';if(n.translation)o.position.set(...n.translation);return o});
  J.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>nodes[i].add(nodes[c])));ok({scene:nodes[0]})}};
/* ---- DOM simulado ---- */
const els={},handlers={},mkEl=id=>({id,style:{},dataset:{},children:[],textContent:'',classList:{s:new Set(),add(c){this.s.add(c)},remove(c){this.s.delete(c)},toggle(c,f){f===undefined?(this.s.has(c)?this.s.delete(c):this.s.add(c)):(f?this.s.add(c):this.s.delete(c))},contains(c){return this.s.has(c)}},
  appendChild(c){this.children.push(c);reg(c);return c},removeChild(c){const i=this.children.indexOf(c);if(i>=0)this.children.splice(i,1)},replaceChildren(...k){this.children=[];k.forEach(c=>this.appendChild(c))},addEventListener(t,f){(this.h=this.h||{})[t]=f},querySelector(){return this._small||(this._small={textContent:''})},tagName:'DIV'});
const reg=c=>{if(c&&c.id)els[c.id]=c;(c&&c.children||[]).forEach(reg)};
for(const m of html.matchAll(/id="(\w+)"/g))els[m[1]]=els[m[1]]||mkEl(m[1]);
const sp=[...html.matchAll(/<button data-i="(\w+)"/g)].map(m=>{const e=mkEl('sp_'+m[1]);e.dataset.i=m[1];e.tagName='BUTTON';return e});
const spa=[...html.matchAll(/<button data-a="(\w+)"/g)].map(m=>{const e=mkEl('spa_'+m[1]);e.dataset.a=m[1];e.tagName='BUTTON';return e});
const doc={body:mkEl('body'),createElement:tag=>Object.assign(mkEl(''),{tagName:tag.toUpperCase()}),getElementById:id=>els[id]||(els[id]=mkEl(id)),querySelectorAll:q=>q.includes('data-i')?sp:q.includes('data-a')?spa:[],addEventListener(){}};
let now=0,raf=null;const errors=[];
const sb={document:doc,THREE:T,performance:{now:()=>now},requestAnimationFrame:f=>{raf=f},matchMedia:()=>({matches:false}),innerWidth:900,innerHeight:500,devicePixelRatio:1,location:opts.location||{search:'',protocol:'file:',host:'',origin:'null'},WebSocket:global.WebSocket,URLSearchParams,setInterval,clearInterval,clearTimeout,navigator:{},atob,Uint8Array,console:{log(){},error:(...a)=>errors.push(a.join(' '))},setTimeout,
  addEventListener:(t,f)=>{(handlers[t]=handlers[t]||[]).push(f)},Math,JSON,Promise,Number,Object,Array,Set,Map,Float32Array,Error,isFinite};
sb.window=sb;vm.createContext(sb);
for(const s of scripts)vm.runInContext(s,sb);
if(opts.local)sb.startLocal();
const fire=(t,e)=>(handlers[t]||[]).forEach(f=>f(Object.assign({preventDefault(){},repeat:false,target:{tagName:'DIV'}},e)));
const frames=n=>{for(let i=0;i<n;i++){now+=16.67;raf&&raf()}};

return{sb,els,handlers,fire,frames,errors,doc,T,html,find:(pred,root)=>{const out=[];const w=n=>{if(!n)return;if(pred(n))out.push(n);(n.children||[]).forEach(w)};w(root||els.lobby);return out},click:(n)=>{(n.h&&n.h.click)?n.h.click({preventDefault(){}}):null}}}
