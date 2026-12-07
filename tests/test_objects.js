/* Pruebas de la Etapa 4 en Node (lógica pura): catálogo, inventario, lanzamientos, barreras, recogida, manchas, armas, determinismo. */
const fs=require('fs'),path=require('path'),R=p=>path.join(__dirname,'..',p);
const OS=require(R('client/src/world/ObjectSystem.js')),IS=require(R('client/src/world/InventorySystem.js')),AS=require(R('client/src/core/ArenaSystem.js')),CS=require(R('client/src/combat/CombatSystem.js')),T=require(R('client/src/world/ObjectSelfTest.js'));
const CAT=JSON.parse(fs.readFileSync(R('data/objects.json'),'utf8')),GAME=JSON.parse(fs.readFileSync(R('data/game.json'),'utf8'));
const lines=T.run({ObjectSystem:OS,InventorySystem:IS,ArenaSystem:AS,CombatSystem:CS,OBJECT_DATA:CAT,GAME});
lines.forEach(l=>console.log(l));const bad=lines.filter(l=>l.startsWith('FALLA')).length;console.log(`\n${lines.length-bad}/${lines.length} OK`+(bad?`, ${bad} FALLO(S)`:''));process.exitCode=bad?1:0;
