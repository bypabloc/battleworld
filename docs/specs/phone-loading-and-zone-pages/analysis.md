# Análisis

## Cómo se midió
- Fecha: 2026/12/30. Equipo: PC del usuario (Core i7-14650HX) con Chromium automático.
- El celular se simuló con pantalla de 390 × 800 y el procesador frenado 4 o 6 veces. **No es un celular real:** la tarjeta gráfica sigue siendo la de la PC y la memoria no tiene límite.
- La PC tenía otros programas abiertos. Las cifras sirven para ver en qué se va el tiempo, no para prometer segundos.
- «Listo» es el momento en que el planeta aparece (`body.ready`).

## Sitio en línea
| Situación | Segundos hasta «listo» |
|---|---|
| Computadora | 18.8 a 21.9 |
| Celular simulado, procesador 4 veces más lento, 9 Mbps | 14.5, 56.6 y 57.9 |
| Celular simulado, procesador 6 veces más lento, 1.6 Mbps | 48.0, 64.5 y 63.5 |
| Quien vuelve con su respuesta guardada, 6 veces, 1.6 Mbps | 62.2 |

| Falla provocada | Qué pasa hoy |
|---|---|
| `terrain.bin` responde 404 | Aviso en 2.8 s y queda el índice. Bien |
| `terrain.bin` no termina de llegar (45 s) | Nunca abre y no hay ningún aviso |
| Se pierde el contexto WebGL (el acceso del navegador a la tarjeta gráfica) | Se recupera solo. Bien |

La descarga total es de 1.16 MB: a 1.6 Mbps son unos 6 segundos. **El problema principal no es la conexión.**

## En qué se va el tiempo
Compilación local sin minificar, celular simulado, copia local del 2026/12/30.

| Etapa (tiempo acumulado) | Sin freno | Freno 4 veces, 1.ª carga | Freno 4 veces, 2.ª carga |
|---|---|---|---|
| Materiales y mapa | 1.1 s | 4.6 s | 1.4 s |
| Escena armada | 6.8 s | 33.6 s | 22.8 s |
| Programas de la tarjeta gráfica | 11.1 s | 37.9 s | 26.8 s |
| Listo | 14.2 s | 44.3 s | 31.9 s |

Funciones más pesadas en la primera carga con freno. Unas contienen a otras, así que no se suman.

| Función | Tiempo | Qué hace |
|---|---|---|
| `createMonuments` | 20.4 s | Construye edificios, árboles y rocas de las 42 zonas |
| `createPlanet` | 5.5 s | Construye el terreno |
| `render` | 4.9 s | Primeros cuadros |
| `paintMaterials` | 4.0 s | Pinta las texturas |
| `planStages` | 2.2 s | Ubica a los personajes |

## Hallazgos
1. **`createMonuments` es casi la mitad de la carga** y corre en el hilo principal. Mientras trabaja, la pantalla no responde ni se actualiza.
2. **Se construye mucho que no se ve.** Hoy hay 4 zonas abiertas y la escenografía de las selladas tiene tamaño cero, pero se construyen todas antes de mostrar el planeta.
3. **Probable pico de memoria.** `Kit` guarda cada vértice en listas comunes de JavaScript: 21 números por vértice. Con los 858,293 vértices de la versión para celular son unos 144 MB, solo en esas listas (cálculo, no medición). Puede explicar que un celular cierre la pestaña. Por confirmar con los registros de la fase 1.
4. **El orden de construcción importa.** El azar de cada zona es independiente (`begin` reinicia la semilla), pero `Kit.parts` y `models.length` se acumulan entre zonas y deciden variantes de árboles y fases de movimiento. Construir las zonas en otro orden cambiaría el mapa.
5. **La calidad inicial solo distingue celular de computadora.** Un celular débil empieza igual que uno potente, y la calidad baja solo después de abrir.
6. **Quien vuelve ve menos que quien llega por primera vez:** al haber contestado ya la pregunta de entrada, solo tiene un fondo vacío mientras carga.
7. **`#/weirdworld` no sirve para buscadores.** Lo que va después de `#` no llega al servidor, y Google no lo usa para distinguir contenido.
8. **La ficha arrastra el 3D.** `sheet.ts` importa `neighborsOf` desde `scene/world.ts`, que trae three.js. Hay que separarlo antes de usar la ficha en una página ligera.
9. **`base: './'` rompería páginas en subcarpetas,** porque buscarían sus archivos en la carpeta equivocada.

## Opciones para la escenografía
| Opción | A favor | En contra | Resultado |
|---|---|---|---|
| Worker, mismo orden | La pantalla no se congela; el mapa no cambia | El celular hace el mismo trabajo total | **Propuesta** |
| Worker, zonas abiertas primero | Lo visible llega antes | Hay que guardar los contadores de cada zona (hallazgo 4) | Solo si la anterior no alcanza |
| Archivo ya calculado | Casi sin trabajo para el celular | 16 MB comprimidos en celular y 39 MB en computadora; a 9 Mbps son 14 s de descarga | Descartada |
| Menos detalle para todos | Simple | Cambia el aspecto aprobado | Descartada |

## Opciones para las páginas
| Opción | A favor | En contra | Resultado |
|---|---|---|---|
| Páginas ligeras y un botón al mapa | Rápidas, legibles sin 3D, no tocan la navegación | Un toque más para ver el mapa | **Propuesta** |
| El mapa completo en cada dirección | Una sola experiencia | Cada enlace compartido sufre la carga lenta; obliga a rehacer rutas y archivos relativos | Descartada |
| Astro | Hecho para sitios de contenido | Otra herramienta para páginas de una sola plantilla | Descartada por el usuario (D-0041) |

## Fuentes
- Google, direcciones y JavaScript: https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics
- Google, versiones por idioma: https://developers.google.com/search/docs/specialty/international/localized-versions
- Google, `noindex`: https://developers.google.com/search/docs/crawling-indexing/block-indexing
- Cloudflare, archivos estáticos: https://developers.cloudflare.com/workers/static-assets/
- Código revisado: src/web/ (copia local del 2026/12/30)
