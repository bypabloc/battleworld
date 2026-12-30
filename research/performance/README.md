# Rendimiento 3D en celulares

**Fecha de corte:** 2026/12/29 · **Preparado para:** Pablo Contreras · **Estado:** done, falta teléfono real

## Pregunta y decisión que alimenta
¿Qué técnicas hacen más ligero el mapa sin perder detalle? Alimenta D-0027.

## Metodología y límites
- Un subagente ordenó técnicas conocidas; no halló cifras de ganancia verificables, así que solo cuentan las medidas en este proyecto.
- No se guardaron enlaces de esa búsqueda: el orden de técnicas es orientación, no un dato verificado.
- El celular es simulado: frena el procesador 4 veces, pero usa la tarjeta gráfica de la PC.

## Resumen ejecutivo
| Técnica | Estado | Resultado |
|---|---|---|
| Versiones ligeras según distancia y omitir lo oculto | aplicada | 4 a 6 veces menos triángulos en celular simulado; en línea recién desde el commit 1cba9b6, porque la política de seguridad la bloqueaba |
| Copias más livianas en las zonas vecinas a la elegida, y 2099 con menos piezas | aplicada | 2099: de 0.85 a 0.70 millones de triángulos en celular simulado, sin cambio claro en cuadros por segundo |
| Unir teselas en una llamada | aplicada | de 56–88 a 38–59 llamadas por cuadro |
| Sombras y reflejos por turnos | aplicada | sin medir por separado |
| 30 cuadros por segundo en reposo | aplicada | ahorro de batería por confirmar |
| Filtro previo a gzip en el terreno | aplicada | de 839 a 519 KB, sin pérdida |
| Bajar resolución o suavizado de bordes | descartada por ahora | se notaría |
| Carga diferida de partes | no aplicada | por medir |

## Qué habilita o bloquea
La meta se cumple en simulación. El riesgo que queda es la tarjeta gráfica de un teléfono real (T-003).

## Pendientes por confirmar
- Cuadros por segundo, temperatura y batería en un teléfono real (por confirmar).

## Fuentes
- Mediciones propias, 2026/12/29. Detalle técnico y tabla completa en architecture/.
