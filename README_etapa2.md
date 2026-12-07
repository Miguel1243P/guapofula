# streetfight — Etapa 2: ring + locomoción de dos combatientes

## Cómo abrirlo
Abre `client/index.html` con doble clic (necesita internet: Three.js r128 y GLTFLoader vienen de CDN).
- J1: WASD (⇧ correr) · J2: flechas (Enter correr) · B: J2 pasa a bot · R reiniciar · T autotest
- Arrastrar con ratón/dedo (lado derecho): rotar cámara. Móvil: joystick izquierdo = J1, J2 = bot.
- `client/index.html?test=1` ejecuta el autotest al cargar y lo muestra en pantalla/consola.

## Pruebas en Node (sin navegador)
    node tests/test_etapa2.js    # GaitCore + ArenaSystem (11)
    node tests/test_fighter.js   # Fighter con THREE simulado (7)

## Estructura
client/src/core/GaitCore.js (V12 sin cambios) · core/ArenaSystem.js · player/Fighter.js · world/ArenaView.js · main.js
client/assets/character.glb + character_b64.js (mismo modelo, para abrir sin servidor)
backup/ — V12 y auditoría originales intactos.
