# Sesión 13 - 2026/12/29

**Objetivo:** detallar la cabeza de Limbo, agregar flechas entre dominios, poner vigilancia en The Shield y liberar el movimiento del mapa.

## Hecho (commit b76be35, publicado)
- Limbo (37): cabeza de demonio esculpida, con cuernos, ojos de brasa y dientes; gira y ruge. La cámara llega más baja para que se vea la cara.
- Navegación: flechas del teclado y botones en pantalla para pasar al dominio vecino. Desde la búsqueda, las flechas no mueven el mapa.
- Mapa: gira en cualquier eje y pasa por encima de los polos. Se inclina con Q y E, clic derecho o Shift y arrastrar, los botones de giro o dos dedos; la brújula devuelve el norte arriba.
- The Shield (41): los cañones giran, apuntan y se detienen a vigilar. Hay 18 puestos de dos guardias a lo largo de la muralla, con personajes tomados de research/domains/the-shield/ más guardias genéricos.
- 23 de 23 pruebas pasan, dos de ellas nuevas (flechas y giro). Revisado con capturas y en el sitio publicado.
- Rendimiento en computadora: entre 11 y 18 ms por cuadro en casi todas las mediciones, parecido a la versión anterior; hubo un pico aislado de 30 ms en la zona 22 que no se repitió.

## Archivos tocados
- src/web/, TODO/, STATUS/

## Decisiones
- Ninguna nueva.

## Quedó abierto
- T-003 (incluye probar en teléfono el giro con dos dedos y la muralla con guardias), T-006, T-007, T-010, T-013, T-017.
- En celular no se muestran los botones de giro: se gira con dos dedos y la brújula sí aparece.
