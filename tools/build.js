/* build.js — genera src/gen/data.js a partir de data/*.json y empaqueta client/index.html en UN SOLO HTML autocontenido (como la Etapa 3).
   Uso: node tools/build.js   ->  dist/peleas_callejeras_online.html */
const fs=require('fs'),path=require('path'),R=p=>path.join(__dirname,'..',p);
const obj=JSON.parse(fs.readFileSync(R('data/objects.json'),'utf8')),game=JSON.parse(fs.readFileSync(R('data/game.json'),'utf8'));
fs.mkdirSync(R('client/src/gen'),{recursive:true});
fs.writeFileSync(R('client/src/gen/data.js'),'/* GENERADO por tools/build.js desde data/objects.json y data/game.json — no editar a mano */\nwindow.OBJECT_DATA='+JSON.stringify(obj)+';\nwindow.GAME_DATA='+JSON.stringify(game)+';\n');
let html=fs.readFileSync(R('client/index.html'),'utf8');
html=html.replace(/<script src="(?!http)([^"]+)"><\/script>\n?/g,(m,src)=>{const f=fs.readFileSync(R('client/'+src),'utf8');if(f.includes('</script'))throw new Error('</script en '+src);return`<script>\n/* ==== ${src} ==== */\n${f}\n</script>\n`});
fs.mkdirSync(R('dist'),{recursive:true});const out=R('dist/peleas_callejeras_online.html');fs.writeFileSync(out,html);fs.mkdirSync(R('server/public'),{recursive:true});fs.writeFileSync(R('server/public/index.html'),html);console.log('OK',out,(html.length/1024).toFixed(0)+' KB');
