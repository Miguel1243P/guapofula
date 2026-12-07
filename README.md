# 🥊 Peleas callejeras — multijugador online (Etapas 6 y 7)

1 contra 1 en un ring; el resto del grupo mira desde fuera, anima, abuchea y lanza objetos. Hasta 8 jugadores por sala (1 HOST, 2 combatientes, hasta 6 espectadores).

## Jugar con tus amigos EN TU RED (lo más rápido, sin subir nada)
    node server/server.js          # necesita Node 18 o superior; no hay que instalar nada
Abre http://localhost:8080. Tus amigos, en el mismo WiFi: `http://IP-DE-TU-PC:8080` (en Windows: `ipconfig`).

## Subirlo GRATIS para jugar por internet (Render)
1. Crea un repositorio en GitHub y sube TODO el contenido de esta carpeta (en la raíz debe quedar `package.json`).
2. En https://render.com entra con tu cuenta de GitHub → **New + → Web Service** → elige el repositorio.
3. Ajustes: Runtime **Node**, Build Command `echo ok`, Start Command `node server/server.js`, Instance Type **Free**. (O usa **Blueprint**: ya incluye `render.yaml`.)
4. Cuando termine (unos minutos) Render te da una URL tipo `https://peleas-callejeras-xxxx.onrender.com`. Ábrela, crea una sala y pásales el código (o el botón «Copiar enlace»).
Limitaciones del plan gratis (según la documentación de Render): se duerme tras 15 min sin tráfico y tarda ~1 min en despertar; 750 horas gratis al mes; mientras haya gente jugando no se duerme. Elige la región más cercana a tus amigos.

## Cómo se juega
- **Menú**: nombre + color de personaje → Crear sala / Unirse con código / Práctica local.
- **Sala**: el HOST toca 🥊 en dos jugadores (combatientes; el resto son espectadores) y pulsa **Iniciar combate**. Al terminar aparece el ganador y el HOST pulsa **Volver a la sala**; nadie se desconecta. Si el HOST se va, la autoridad pasa al jugador más antiguo.
- **Combatiente**: WASD · J golpe · K patada · L bloquear · I/Espacio esquiva · E recoger · Q cambiar · G soltar. En móvil: joystick izquierdo y botones.
- **Espectador**: WASD · gestos J animar, K abuchear, L provocar, I aplaudir, U señalar, O gritar, H chocar los cinco · Z barro, X trapo, C botella, V cono, Y elegir objetivo. Arrastra para girar la cámara.

## Arquitectura
- `server/ws.js` WebSocket RFC 6455 sin dependencias · `server/server.js` HTTP + salas · `server/FightRoom.js` sala autoritativa (roles, fases, simulación).
- El servidor reutiliza los módulos del cliente (`CombatSystem`, `ObjectSystem`, `InventorySystem`, `SpectatorSystem`, `ArenaSystem`, `MoveSim`): una sola fuente de reglas.
- El cliente solo manda intenciones (dirección, órdenes, peticiones). Posiciones, impactos, inventarios, objetos y resultado los decide el servidor; los snapshots salen a 20 Hz.
- `client/src/net/OnlineClient.js` menú + sala + escena online. `data/*.json` configuran objetos y reglas.
- **¿Por qué no Colyseus?** Quería entregarte algo probado de verdad. En el entorno donde trabajé no se pueden instalar paquetes, así que no habría podido ejecutar Colyseus. Un servidor sin dependencias, con las mismas ideas (salas, estado autoritativo, snapshots), se pudo probar con clientes reales. Migrar a Colyseus más adelante es viable: la lógica de juego está separada de la red.

## Pruebas (todas ejecutadas)
    node tools/build.js                 # genera dist/ y server/public/index.html
    node tests/test_server.js           # 34: red real con 12 clientes: salas, 8 máx., roles, ring infranqueable, inventario, pelea hasta KO, resultado, otro combate, desconexión, HOST, abusos
    node tests/test_online_client.js    # 15: menú/sala/escena con 3 navegadores simulados contra el servidor real
    node tests/test_integration.js      # 18: práctica local
    node tests/test_objects.js · test_spectators.js · test_spectator_pose.js · test_grip.js · test_etapa2.js · test_fighter.js

## No verificado
No lo he abierto en un navegador real ni en móvil, ni lo he subido a ningún hosting: el aspecto visual, la latencia por internet y el rendimiento con 8 personajes están sin comprobar. Sin cuentas, sin base de datos ni reconexión: si alguien recarga la página sale de la sala.
