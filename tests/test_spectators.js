const fs=require('fs'),path=require('path'),R=p=>path.join(__dirname,'..',p);
const D={SpectatorSystem:require(R('client/src/world/SpectatorSystem.js')),ObjectSystem:require(R('client/src/world/ObjectSystem.js')),InventorySystem:require(R('client/src/world/InventorySystem.js')),ArenaSystem:require(R('client/src/core/ArenaSystem.js')),CombatSystem:require(R('client/src/combat/CombatSystem.js')),
 OBJECT_DATA:JSON.parse(fs.readFileSync(R('data/objects.json'),'utf8')),GAME:JSON.parse(fs.readFileSync(R('data/game.json'),'utf8'))};
D.CombatSystem.setCatalog(D.OBJECT_DATA);
const lines=require(R('client/src/world/SpectatorSelfTest.js')).run(D);lines.forEach(l=>console.log(l));const bad=lines.filter(l=>l.startsWith('FALLA')).length;console.log(`\n${lines.length-bad}/${lines.length} OK`+(bad?`, ${bad} FALLO(S)`:''));process.exitCode=bad?1:0;
