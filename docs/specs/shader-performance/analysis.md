# Análisis: qué cuestan los shaders

## Cómo se midió
- **Fecha:** 2026/12/30. **Equipo:** PC con RTX 4060 Laptop y Chromium con Direct3D 11. No es un celular.
- **Código:** la rama de carga en celulares, con el registro de la fase 1; los shaders son los publicados.
- **Medida:** tiempo real de la tarjeta gráfica por etapa (`EXT_disjoint_timer_query_webgl2`), mediana de 2.5 segundos por variante, en calidad 1 (la de celulares).
- **Variantes:** los shaders se modificaron en vivo desde la página, sin tocar el código.
- **Tamaño:** a 585 × 1266 píxeles, el de un celular en calidad 1, la escena tarda unos 2 ms y ningún cambio se distingue del ruido. Por eso se midió a 2340 × 5064, 16 veces más píxeles.

## Qué se calcula hoy
Cuentas hechas leyendo el código. Una «lectura» es una consulta a una textura; un «ruido» es una llamada a `vnoise`, que hace 8 cálculos de azar.

| Shader | Por píxel | Lo que sobra |
|---|---|---|
| Suelo (`planet.ts`) | 43 lecturas: 24 de materiales, 12 de sombra, 7 de relieve y mapa; 12 ruidos | Zona sellada: 18 lecturas de suelo, roca y detalle. Zona abierta: 6 de porcelana, y 6 más si se ve de lejos |
| Mar (`planet.ts`) | 32 ruidos (256 cálculos de azar) y 3 grupos de 7 olas | Mar abierto: 15 ruidos de espuma, líneas doradas y oro fundido, que solo aparecen junto a la costa |
| Edificios (`monuments.ts`) | 12 lecturas de sombra y al menos 5 ruidos | Nada seguro sin cambiar la imagen |
| Sombra de contacto (`pipeline.ts`) | 14 muestras y un filtro de 25 | Demasiado para una pantalla pequeña |

## Hallazgos
1. **La calidad no llega a los shaders.** `setQuality` cambia el tamaño de la sombra, el suavizado y la sombra de contacto; `resize`, la resolución. `uDetail` depende del acercamiento, no del equipo.
2. **Los celulares pagan por el reflejo sin tenerlo.** El suelo, los edificios y los personajes incluyen un `discard` (descartar un píxel) que solo sirve al dibujar el reflejo, y el reflejo existe solo en calidad 2. Arm, Apple y Qualcomm advierten que `discard` puede impedir que la tarjeta omita lo que está tapado. En la PC no se notó diferencia.
3. **El nivel más bajo hace un paso de más.** En calidad 0 no hay sombra de contacto, pero igual se copia la imagen completa para mezclarla.
4. **La calidad baja en escalones grandes y nunca se recuerda.** De 1 a 0 se pierden a la vez resolución, suavizado y sombra de contacto. La visita siguiente vuelve a empezar lenta.
5. **three.js no libera la profundidad en celulares.** La versión 0.188 solo usa `invalidateFramebuffer` en el navegador de Oculus. MDN lo recomienda en celulares, pero aplicarlo exige modificar la biblioteca: queda anotado, fuera del plan.

## Mediciones
Milisegundos de tarjeta gráfica por cuadro, a 2340 × 5064.

| Variante | Globo, zonas abiertas hasta julio y resto roto | Zona 14 con mar |
|---|---|---|
| Actual (rango de 4 corridas) | 12.9 – 13.1 | 19.9 – 20.1 |
| Sin `discard` del reflejo | 14.1 | 19.9 |
| Sombra de 4 muestras | 14.1 | 19.2 |
| Suelo sin lo que no se ve | 12.8 | 19.5 |
| Mar sin lo que no se ve | 12.9 | 18.6 |
| Los tres cambios sin efecto visual (2 corridas) | 12.4 y 13.8 | 18.3 y 19.5 |
| Lo anterior y sombra de 4 | 13.1 | 17.5 |
| Ruido casi gratis (tope teórico) | 11.6 | 14.8 |
| Suavizado de 2 muestras | 12.3 | 18.9 |
| Sin suavizado | 9.7 | 16.8 |

Con las zonas selladas, como hoy, el globo dio 12.0 y 10.8 ms sin cambiar nada. Esa variación supera el efecto buscado, así que **el ahorro en zonas selladas sigue sin demostrarse**.

En la zona 14, la sombra de contacto toma 3.2 de 20 ms (16 %). El resplandor y la salida suman cerca de 1.4 ms (7 %).

### Qué se concluye
- El mayor costo reducible es el **ruido calculado**, y pesa más cuando hay mar a la vista.
- Omitir lo que no se ve ayuda poco pero no cambia la imagen. En el globo no se distingue de la variación normal.
- Quitar `discard` se justifica solo por la documentación de los fabricantes, no por esta medición.

## Imagen comparada
Capturas de 1170 × 2532 con el movimiento detenido, contra la versión actual:

| Variante | Vista | Diferencia máxima (0 a 255) | Píxeles que cambian más de 2 niveles |
|---|---|---|---|
| Tres cambios sin efecto visual | Globo | 1 | 0 % |
| Tres cambios sin efecto visual | Zona 14 | 2 | 0 % |
| Sombra de 4 muestras | Globo | 56 | 5.4 % |
| Sombra de 4 muestras | Zona 14 | 32 | 1.7 % |

La sombra de 4 muestras agrega grano en los bordes de las sombras.

## Límites
- La PC no tiene gráfica integrada con la cual acercarse a un celular.
- Los celulares dibujan por bloques: `discard`, el suavizado y las copias de pantalla completa pueden pesar allí de otra manera.
- No se midió la calidad 0, ni el costo real del ruido leído desde una textura.
- Son una o pocas corridas por variante. La fase 1 debe repetirlas alternando versiones.

## Fuentes
Consultadas el 2026/12/30 a través de un buscador; son documentación oficial de cada fabricante o proyecto.
- [Arm: contenido limitado por fragmentos](https://support.arm.com/documentation/102643/0100/Improving-fragment-bound-content)
- [Apple: rendimiento en OpenGL ES](https://developer.apple.com/library/archive/documentation/3DDrawing/Conceptual/OpenGLES_ProgrammingGuide/Performance/Performance.html)
- [Qualcomm: buenas prácticas para Adreno](https://docs.qualcomm.com/bundle/publicresource/topics/80-78185-2/mobile_best_practices.html)
- [MDN: buenas prácticas de WebGL](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)
