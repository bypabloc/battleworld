# Spec: shaders más ligeros en celulares

**Estado:** propuesto, falta la aprobación del usuario · **Fecha:** 2026/12/30 · **Autor:** Pablo Contreras

## Problema
Un shader es un programa que corre en la tarjeta gráfica y calcula el color de cada píxel. El mapa tiene tres niveles de calidad, pero solo cambian la resolución, el tamaño de las sombras y algunos efectos: **un celular ejecuta los mismos shaders completos que una PC**. Además, parte de ese cálculo se descarta. Por ejemplo, en una zona sellada se preparan el suelo, la roca y el detalle de la zona abierta, que no se ven.

## Resultado buscado
- Cada cuadro cuesta menos en celulares, sin cambiar el aspecto en PC.
- Lo que no se ve no se calcula.
- Cada nivel de calidad tiene shaders a su medida.

Este spec mejora la **fluidez al mover el mapa**. No acorta la espera al abrir: de eso se ocupa la fase 2 de [phone-loading-and-zone-pages](../phone-loading-and-zone-pages/README.md).

## Archivos
| Archivo | Contenido |
|---|---|
| [analysis.md](analysis.md) | Qué hace hoy cada shader, mediciones, imagen comparada y límites de los datos |
| [changes.md](changes.md) | Cambios por fase, con archivos, pasos y criterios de aceptación |

## Fases
| Fase | Tarea | Qué entrega | ¿Cambia la imagen? |
|---|---|---|---|
| 1 | T-056 | Herramienta que mide la tarjeta gráfica por etapa y compara imágenes | No |
| 2 | T-057 | Dejar de calcular lo que no se ve | No: diferencia máxima medida de 2 niveles sobre 255 |
| 3 | T-058 | Shaders propios para los niveles de celular | Un poco, solo en celulares; requiere ver capturas |
| 4 | T-059 | Bajar la calidad en pasos más finos y recordar el nivel | Solo en equipos lentos |

Cada fase va en su propio commit y se puede publicar por separado. Se empieza después de la fase 2 del spec de carga (T-053), porque ambos tocan `world.ts` y `monuments.ts`.

## Qué se puede esperar
| Cambio | Tiempo de tarjeta gráfica por cuadro, zona 14 |
|---|---|
| Omitir lo que no se ve | Entre 2 % y 8 % menos |
| Quitar todo el ruido calculado (tope teórico, no la meta) | 26 % menos |
| Sombras de 4 muestras en vez de 12 | 4 % menos |
| Suavizado de bordes de 4 a 2 muestras | 5 % menos |

Medido en una PC, en un tamaño 16 veces mayor que el de un celular. En un celular los porcentajes serán otros: sirven para ordenar el trabajo, no para prometer cuadros por segundo.

## Fuera de alcance
- Cambiar el aspecto en PC (D-0019).
- WebGPU: exigiría reescribir todos los shaders y mantener también los actuales para los equipos sin soporte.
- Pasar los colores a precisión media: puede dañar la imagen en celulares sin que se note en PC. Espera a tener un celular para comprobarlo (T-003).
- Repetir modelos de árboles y casas en la tarjeta gráfica (instancing): se evalúa solo si T-053 no alcanza su meta de carga.
- Publicar sin permiso (D-0008).

## Riesgos
| Riesgo | Efecto | Cómo se controla |
|---|---|---|
| No hay un celular de gama media | Se optimiza algo que allí no pesa | Los cambios sin efecto visual van primero; se comparan los cuadros por segundo del registro «Copiar logs» |
| Tener más versiones de shaders alarga la carga | Se pierde lo ganado en el otro spec | Se compila solo la versión del nivel inicial; hay un tope en los criterios |
| Un cambio de nivel compila en plena marcha | Tirón visible | La versión nueva se compila aparte y se activa cuando está lista |
| El ruido desde una textura cambia vetas y manchas | El planeta se ve distinto en celulares | Solo en niveles de celular y con aprobación sobre capturas |

## Tiempo del agente
- Escribir el código de las cuatro fases: unos 25,000 tokens, cerca de 3 minutos.
- Sin estimar, porque no hay base: mediciones repetidas, suite de pruebas, correcciones y revisión de capturas.

## Pendiente de decidir
- Aprobar el spec. La única elección de aspecto llega en la fase 3, con capturas de antes y después.
