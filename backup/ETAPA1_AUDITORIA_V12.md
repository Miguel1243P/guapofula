# ETAPA 1 — Auditoría de locomocion_lowpoly_v12_muros.html y arquitectura propuesta

Alcance: lectura completa del código. No se ha ejecutado nada ni se ha modificado el original.
Todo lo de abajo sale de leer el código, no de pruebas.

## 1. Arquitectura actual (un solo HTML, ~1 MB por el GLB en Base64)

Bloques dentro del archivo, de abajo a arriba:

| Bloque | Qué es | Depende de Three.js |
|---|---|---|
| `GaitCore` | Marcha procedural: fase de ciclo, pies, pelvis, torso, brazos, IK de piernas. Instanciable (`create(skel)`). Devuelve cuaterniones locales por hueso. | No (matemática pura) |
| `ACT` | Agacharse, saltar, caer, trepar/saltar obstáculos. | No, pero es un **singleton** (objeto `A` global) |
| `motionStep` / `simStep` | Aceleración, frenado, cambio de dirección, giro del cuerpo, colisión por altura de escalón (0,5 m). Subpasos ≤ 1/60 s. | Usa `ground()` (raycast Three) |
| `WP` + `ACTV` | Armas de fuego con inercia (muelle), IK de 2 huesos de brazos hacia agarres, manos al borde al trepar. | Sí, singleton |
| `MX` | Capa opcional de mocap: mezcla clips Idle/Walk con la pose procedural (5 modos), IK de pies sobre mocap. | Sí |
| `TEL` + `locoClassify` | Telemetría real (velocidad, deslizamiento de pies, anomalías) y clasificador de 13 estados de locomoción. | Sí |
| Carga GLB + entrada + cámara | `GLTFLoader.parse`, teclado/táctil, cámara orbital. | Sí |

## 2. Inventario pedido

- **Movimiento**: `motionStep`. Separa aceleración, frenada, inversión, componente lateral y giro con aceleración angular. Velocidades: `WALK=1.3`, `RUN=4.2`. Giro: tope de ~85° respecto a un pie apoyado (`limitYaw`).
- **Articulación corporal**: `GaitCore.step()` escribe Hips (pos+rot), Spine, Chest, UpperChest, Neck, Head, Shoulders, UpperArm, LowerArm, Hand, UpperLeg, LowerLeg, Foot, Toes (22 huesos).
- **IK de piernas**: `solve()` dentro de `step()`: IK de 2 huesos en el sistema de la pelvis, vector polo estable, límites de cadera, separación mínima de rodillas, rodilla-bisagra en el aire.
- **Apoyo de pies**: cada pie tiene `pl` (apoyo/balanceo), `beginSwing`/`swingTarget`/`swingPose`/`land`, rodado talón→punta (`pivotDisp`, `ankleOf`), pie orientado a la normal del suelo.
- **Detección de suelo**: `ground(x,z)` lanza un raycast hacia abajo contra `terr[]` (mallas). `grd()` añade la normal. `ENV.cast` para paredes.
- **Control de velocidad**: tablas `CAD` (cadencia) y `DUTY` (tiempo de apoyo) por velocidad, `params(v)`.
- **Transiciones**: `S.mode` idle/move con mezcla `S.g`, último paso de detención (`settle`), arranque con el pie trasero, continuidad de signo de cuaterniones.
- **Colisiones con muros**: `ok()` en `motionStep` (paso máx. 0,5 m, desliza por ejes); los pies rechazan destinos sobre muros y no cruzan la línea media.
- **Controles**: WASD/flechas, joystick táctil izq., arrastre der./Q-E para cámara, Shift correr, B orientación fija, C agacharse, Espacio saltar/trepar, 1/2/3 arma, F apuntar, X disparar, G debug, M capa mocap, P FPS simulado, R reiniciar.
- **Cámara**: orbital a 5,2 m, objetivo suavizado (`damp(8)`), yaw libre.

## 3. Qué se reutiliza y qué sobra

**Se reutiliza tal cual**: `GaitCore` completo (es la parte valiosa), subpasos de `simStep`, `limitFoot`, saltar/agacharse de `ACT`, `aimBone` y el IK de brazos de `WP.arm`/`ACTV.arm` (sirve para sujetar palo/botella/cuchillo), la carga del GLB, `TEL` (útil para depurar sincronización).

**Se adapta**: `ACT` (convertir en clase por jugador), `WP` (de armas de fuego a objetos cuerpo a cuerpo), `motionStep` (la versión con autoridad vive en el servidor), cámara (encuadre de pelea).

**Sobra para este juego**: pistola/rifle (`fire2`, trazador, retroceso), `planClimb` y trepar muros (opcional: no hay muros que trepar en el ring), el entorno de pruebas (escalones, rampas, paredes), la capa mocap `MX` (solo hay clips Idle/Walk; la dejo como opción desactivada, no la borro).

## 4. Problemas encontrados

1. **Error real de código**: la línea de `document.querySelectorAll('button')...blur()` termina en un comentario `// ...` que en el mismo renglón se come el texto `$('bP').onclick=cycleFPS;`. Resultado: el botón "FPS sim" no hace nada (la tecla P sí). Es trivial de arreglar.
2. **Todo es global y de un solo jugador**: `P`, `gait`, `B` (mapa de huesos), `rig`, `ACT.A`, `WP`, `TEL`. Con 2 combatientes + 6 espectadores hay que instanciar todo por jugador.
3. **No es determinista ni ejecutable en servidor**: depende de raycasts contra mallas Three y de `dt` variable. El servidor no puede correr esto. Hay que separar **simulación** (servidor, simple, sin huesos) de **presentación** (cliente, el gait actual).
4. **Un modelo parseado por jugador no escala**: 8 personajes × GLB de ~440 KB parseado. Se parsea una vez y se clona con `SkeletonUtils.clone` (disponible en Three r128 como script de examples).
5. **GLB en Base64 dentro del HTML**: impide cargar varios personajes y personalizar. Se saca a archivo `.glb` externo.
6. **El suelo por raycast en cada pie y cada paso** es caro para 8 personajes; el ring es plano, así que para espectadores y combatientes se usa suelo analítico y raycast solo si hay desniveles.
7. Rendimiento: `rig.updateMatrixWorld(true)` y `skeleton.update()` forzados varias veces por fotograma por personaje. Con 8 hay que reducirlos.

## 5. Limitaciones técnicas del rig actual (explicadas antes de tocar nada)

- **No hay animaciones de combate** y el rig no trae clips para ello (solo Idle y Walk, sin Toes). Los golpes, patadas, bloqueos, reacciones y levantarse tienen que ser **procedurales** sobre el mismo esqueleto: capa superior (torso+brazos) con curvas de ataque (anticipación → impacto → recuperación) y capa inferior (pisada/paso hacia el golpe) por encima del `GaitCore`.
- **El gait solo gira la pelvis en Y** (yaw). Para derribo, caída y desmayo hay que añadir una **capa de cuerpo completo** que incline/rote el rig entero (tumbarse) y retire el IK de pies mientras tanto. Es el cambio más profundo; lo diseñaré como capa aparte, no tocando `GaitCore`.
- **Manos sin dedos (mitones)**: el agarre de objetos será por posición/orientación de la mano, no por dedos. Para low-poly es suficiente.
- **Morph targets** `blink` y `mouthOpen` existen: se pueden usar para gritos y expresiones.
- **Personalización**: el modelo usa un atlas de color de 24×24 px. Cambiar colores por jugador es posible modificando el material/atlas clonado, sin cambiar la geometría.

## 6. Decisión técnica de red y física

- **Colyseus**: lo recomiendo. Da salas, `MapSchema` sincronizado, matchmaking por código y transferencia manual de HOST. Encaja con 1 sala de 8. Antes de implementar en la Etapa 6 compruebo la versión actual de su API en la documentación (no la he consultado todavía; no doy por cierto ningún detalle de versión).
- **Rapier**: **no lo usaría** de entrada. Ring plano, personajes como cápsulas 2D, objetos lanzados con integración balística simple (gravedad + rebote + suelo) y colisiones círculo/AABB. Menos peso y comportamiento determinista. Lo reconsideraré solo si los objetos necesitan rodar o apilarse.
- **Autoridad**: el servidor corre una simulación cinemática propia a 20–30 Hz. El cliente envía solo entradas (dirección, acciones). El cliente local predice su movimiento; los demás se interpolan. Las animaciones **no se sincronizan hueso a hueso**: se sincroniza estado + parámetros (velocidad, yaw, acción, fase de ataque) y cada cliente los convierte en pose con su `GaitCore` local.

## 7. Estructura propuesta

```
streetfight/
  client/
    index.html
    assets/character.glb              (sacado del Base64)
    src/
      core/GaitCore.js                (V12 intacto)
      core/ActionSystem.js            (ACT en clase)
      player/PlayerController.js
      player/LocomotionSystem.js
      player/AnimationSystem.js       (gait + capas de combate + capa de cuerpo completo)
      combat/CombatSystem.js          (datos de movimientos, ventanas)
      combat/DamageSystem.js          (resistencia, fatiga, estados)
      world/ArenaSystem.js
      world/ObjectSystem.js           (catálogo data-driven)
      world/InventorySystem.js        (solo UI; manda el servidor)
      world/SpectatorSystem.js
      net/MultiplayerClient.js
      ui/LobbyUI.js, HudUI.js, ResultUI.js, UIManager.js
  server/
    src/index.js
    src/rooms/FightRoom.js            (ServerRoom)
    src/match/MatchManager.js
    src/schema/*.js
    src/systems/ (Combat, Damage, Objects, Inventory, Arena)
    config/game.json                  (capacidad de inventario, esperas, límites, duración de manchas)
  data/objects.json                   (id, modelo, categoría, propiedades)
  README.md
```

## 8. Máquina de estados de partida (servidor)

`LOBBY → SELECCION → CUENTA_ATRAS → COMBATE → RESULTADO → LOBBY`
Combatiente se desconecta: `COMBATE → INTERRUPCIÓN → LOBBY`. El HOST se va: se promueve al jugador más antiguo.

## 9. Plan inmediato

- **Etapa 2** entrega: `client/` con el V12 modularizado (GaitCore intacto, ACT por instancia), ring con colisión real (cápsulas + barreras), 2 personajes locales orientados entre sí con movimiento lateral, cámara de pelea. Arreglo del bug de la línea del botón FPS. Pruebas: las haré en un navegador de este entorno si tengo acceso; si no, te diré exactamente qué quedó sin ejecutar.
- Copia de seguridad: el original no se toca. Conserva tú el archivo tal cual; yo trabajo en archivos nuevos.

## 10. Preguntas abiertas (necesito tu decisión)

1. ¿Las armas de combate (cuchillo, machete, palo, botella) serán solo un objeto en la mano con efecto abstracto y sin sangre? Asumo que sí.
2. ¿Dónde se jugará la prueba? Asumo `localhost` con Node.js instalado. No se publicará online hasta que lo pidas.
3. ¿El HOST puede pelear? Sí, según tu especificación.
