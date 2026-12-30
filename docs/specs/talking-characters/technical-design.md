# Diseño técnico

Basado en el código del commit 8d0d42f. Las rutas parten de src/web/.

## Identidad de un personaje
El mapa solo guarda el nombre visible, y eso no basta: hay 14 figuras llamadas «Guardia» y tres Tony Stark.

- **Clave:** el nombre en inglés, en minúsculas y con guiones, sin acentos ni apóstrofos (`T’Challa` → `tchalla`). La calcula una sola función, `talkKey()`.
- **Archivo:** el de su zona. Los puestos del Escudo usan `the-shield-posts` y los genéricos, `common`.
- **Figura:** grupo e índice dentro del grupo (`n`, `i`). `Actors.tags()` debe devolverlos junto al nombre.

La lista completa está en [roster.md](roster.md).

## Archivos de datos
| Archivo | Contenido | Se edita a mano |
|---|---|---|
| research/domains/&lt;zona&gt;/cast.json (raíz del proyecto) | Perfil investigado | Sí |
| talk/&lt;archivo&gt;.json | Estructura y voz, común a los tres idiomas | Sí |
| locales/&lt;idioma&gt;/talk/&lt;archivo&gt;.json | Textos | Sí |
| locales/talk-lock.json | Huella del español con que se hizo cada traducción | No |
| public/talk/&lt;idioma&gt;/&lt;archivo&gt;.json | Resultado que descarga el navegador | No |

### Perfil
```json
{ "characters": [{
  "key": "valeria-richards", "name": "Valeria Richards", "lead": true,
  "who": "quién es en esta zona",
  "story": [{ "text": "", "status": "verificado | tercero | por confirmar", "url": "" }],
  "personality": "", "humor": "",
  "speech": { "length": "corta | media | larga", "address": "tú | usted | vos", "uses": [""], "avoids": [""] },
  "bonds": [{ "to": "god-emperor-doom", "text": "", "status": "tercero", "url": "" }],
  "ignores": ["lo que no puede saber en su escena"],
  "sources": [{ "title": "", "url": "" }]
}] }
```

### Estructura
```json
{ "valeria-richards": {
  "voice": { "pitch": 320, "pace": 7, "grit": 0.1 },
  "after": { "story-4": "story-1" },
  "zone": { "guide-1": 18 },
  "reading": ["guide-2"]
} }
```
- `voice`: tono en hercios (vibraciones por segundo; 100 es grave, 320 es de niña), sílabas por segundo y aspereza de 0 a 1.
- `after`: una pregunta que aparece solo después de otra.
- `zone`: zona que abre el botón de esa respuesta. `reading`: respuestas con botón a los cómics de la zona.

### Textos
```json
{ "valeria-richards": {
  "hello-1": "…", "poke-1": "…", "bye-1": "…",
  "story-1": { "ask": "…", "say": "…" }
} }
```
El identificador ya dice el tema, así no se repite en la estructura:

| Identificador | Tema | Protagonista | Resto y tipos |
|---|---|---|---|
| `story-N` | Historia y zona | 9 | 4 |
| `bond-N` | Relaciones | 7 | 3 |
| `self-N` | Humor y personalidad | 5 | 3 |
| `guide-N` | Guía | 3 | 1 |
| `hello-N` | Saludo | 2 | 1 |
| `poke-N` | Varios clics | 3 | 2 |
| `bye-N` | Despedida | 1 | 1 |

## Comprobación y armado
Nuevo `scripts/build-talk.ts`, con el mismo estilo que `sync-research.ts`.

| Comando | Qué hace |
|---|---|
| `npm run talk` | Comprueba todo y escribe public/talk/ |
| `npm run talk -- --partial` | Igual, pero acepta archivos que todavía no existen |
| `npm run talk -- --lock` | Acepta las traducciones actuales como vigentes |

**Se detiene si:**
1. Falta un personaje del mapa, sobra uno o no tiene perfil con fuente.
2. La cantidad por tema no coincide con la tabla anterior.
3. Una pregunta pasa de 60 caracteres o una respuesta de 240.
4. Hay dos respuestas iguales en cualquier parte del mismo idioma.
5. `after` apunta a algo que no existe o forma un círculo; `zone` no está entre 1 y 42.
6. Quedan menos de 4 preguntas iniciales en algún personaje.
7. Dos voces de la misma zona se parecen: menos de 4 % de diferencia en tono y el mismo ritmo.
8. Aparece una palabra vetada, como «Avengers: Secret Wars», «UCM» o el nombre de un actor.
9. Falta una traducción o cambió el español después de traducir.
10. Un archivo pasa de 15 KB comprimidos.

**Solo avisa si** dos personajes comparten seis palabras seguidas.

La huella se guarda por personaje y no por frase: son 344 registros en lugar de casi 7 000. A cambio, una corrección en español marca para revisar todo el personaje.

`deploy.sh` ejecuta `npm run talk` antes de compilar. `public/_headers` agrega `/talk/*` con `X-Robots-Tag: noindex`, igual que `/details/*`.

## Detectar el clic
Nuevo `World.castAt(x, y, touch)`. Devuelve `{ home, n, i, name }` o nada.

1. Recorre los grupos visibles de zonas abiertas, no solo la zona elegida.
2. Proyecta en pantalla la cabeza y los pies de cada figura. Hoy `castTags()` solo da la cabeza.
3. Descarta las que miden menos de 34 píxeles en celular o 58 en PC, y las que están detrás del horizonte.
4. Mide la distancia del punto a la línea entre cabeza y pies. El margen mínimo es 22 píxeles a cada lado con el dedo y 12 con el mouse.
5. Gana la más cercana; si empatan, la que está más cerca de la cámara.

Usa posiciones ya calculadas, sin analizar la geometría. Se ejecuta al hacer clic y al mover el mouse, nunca en cada cuadro.

**Límite conocido:** una figura tapada por un monumento también puede responder.

## Pausar y mirar
Nuevo `Actors.hold(n, i)` y `Actors.release()`. Se aplica a un solo grupo.

| Momento | Qué pasa |
|---|---|
| Empieza | Se guarda la orientación del personaje. Quien esté atacando, herido o caído pasa a reposo y se borra su disparo |
| Durante | El reloj del grupo (`t.clock`) no avanza y `act()` no se ejecuta. Una función nueva, `attend()`, da la pose con un reloj propio. No se dibujan rayos ni se empujan las figuras |
| Personaje | Gira hacia la cámara con `face()` y usa los gestos de `speak()`, sin su sonido |
| Los demás | En peleas, guardia; en el resto, reposo mirando al que habla |
| Termina | Con el reloj aún detenido, vuelve a su orientación en 0.35 segundos; luego la escena sigue |

Como el reloj no avanzó, persecuciones, patrullas y turnos continúan en el mismo punto. Un ataque interrumpido se cancela y se vuelve a intentar.

**Casos que hay que cubrir:**
- **Moon Boy y Devil Dinosaur:** giran juntos y Moon Boy conserva la pose sentada.
- **Quien vuela** mantiene su altura. **Quien está arrodillado** se pone de pie.
- **Knowhere** gira con la cámara: la dirección se calcula con la inversa de `moonDeck`.
- **Mapa plano:** la dirección se obtiene con `place()`, que ya considera ese modo.
- **Movimiento reducido:** `update()` ya se salta los grupos quietos; no se fuerza ninguna pose.

## Panel
Nuevo `src/talk.ts`, que se descarga en el primer clic. `index.html` agrega `<section id="talk" role="dialog" hidden>`; no bloquea el resto de la página.

**Qué preguntas se ofrecen, hasta 4:**
1. Las que abre la última respuesta.
2. Las que faltan, alternando historia, relaciones, personalidad y guía.
3. Las ya hechas, marcadas.

**Estado:** preguntas hechas y frases sueltas usadas, por personaje, en memoria hasta recargar la página.

| Tema | Regla |
|---|---|
| PC | Al lado de la cabeza con más espacio libre, dentro de los márgenes de `insets()`. Sigue a la figura en `onFrame` |
| Celular | Abajo, con un máximo de 52 % del alto. `body.talking` oculta la ficha |
| Foco | Pasa al panel al abrir y vuelve a donde estaba al cerrar |
| Respuesta | Aparece completa dentro de un área `aria-live="polite"`; no se escribe letra por letra |
| Flechas | No viajan por el mapa mientras el foco está en el panel |
| Escape | Cierra primero la conversación y después la ficha |
| Clic fuera | Cierra solo la conversación |
| Cambio de idioma | Descarga los textos nuevos y conserva la conversación |
| Figura perdida | Si ya se vio y deja de estar en pantalla un segundo, se cierra |

**Botones «Hablar con»:** van en la sección de la escena de `sheet.ts`, uno por personaje con nombre y uno por tipo común. La cámara viaja con `sceneView()`, que debe aceptar también los puestos del Escudo. Sin 3D, el panel se abre igual, sin viajar.

**Textos nuevos de la interfaz:** en `ui.json`, grupo `talk`: título, cerrar, aviso de fans, hablar con, ir a la zona, ver cómics, pregunta ya hecha, sin conexión, reintentar.

## Murmullo
Nuevo `Sound.murmur(voice, seconds, gain, pan)`, sobre `Synth.voice()`, que ya produce sílabas.
- Duración: según el largo del texto, con un máximo de 2.4 segundos.
- No depende de la animación, así que funciona sin 3D y con movimiento reducido.
- Se corta al cerrar, al elegir otra pregunta y al apagar el sonido.
- Black Bolt no tiene murmullo. Devil Dinosaur, Zigzag, zombis e infectados usan el sonido `cry` que ya existe.

## Pruebas
| Archivo | Qué revisa |
|---|---|
| tests/talk-data.spec.ts | Las 10 reglas de armado, y que cada una falla con un dato dañado a propósito |
| tests/talk.spec.ts | Clic, teclado, dedo, cierre, cambio de idioma, sin conexión, sin 3D y movimiento reducido |
| tests/talk-scene.spec.ts | Las 212 figuras se pueden elegir; al cerrar, reloj y posición son los de antes |
| tests/capture-talk.mjs | Capturas en PC y celular de una zona o de todas |

Los clics se simulan sobre la posición real de cada figura.
