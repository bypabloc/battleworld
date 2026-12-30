# Cambios por fase

Rutas relativas a `src/web/`. Reglas para todas las fases: un commit por fase, la imagen en calidad 2 no cambia, y un cambio que no mejora lo medido **no se conserva**.

## Fase 1. Medir la tarjeta gráfica (T-056)

**Pasos**
1. Crear `tests/gpu.mjs`: recibe dos direcciones (antes y después), una lista de zonas, la calidad y el factor de tamaño. Mide cada etapa con `EXT_disjoint_timer_query_webgl2`.
2. Alternar versiones, A B A B, con 5 corridas de cada una. Mostrar mediana y rango.
3. Desactivar durante la prueba la bajada automática de calidad y el modo de reposo.
4. Agregar la comparación de imagen con el movimiento detenido: diferencia máxima y porcentaje de píxeles que cambian más de 2 niveles.
5. Guardar la base en calidades 0, 1 y 2: globo sellado, globo abierto y zonas 14 (mar), 19 (castillo), 37 (personajes) y 41 (muralla).

**Listo cuando**
- [ ] Dos copias idénticas dan medianas con menos de 3 % de diferencia. Si no se logra, se informa el margen real y se usa como umbral.
- [ ] Avisa si la extensión de medición no existe, en vez de mostrar ceros.

## Fase 2. No calcular lo que no se ve (T-057)

| # | Cambio | Archivo |
|---|---|---|
| 1 | Zona sellada: no leer suelo, roca ni detalle. Zona abierta: no leer porcelana. Durante la apertura se leen todos | `src/scene/planet.ts` |
| 2 | No leer el detalle fino cuando `uDetail` es 0 | `src/scene/planet.ts` |
| 3 | Mar: calcular espuma solo a menos de .026 de la costa, líneas doradas solo en su franja y oro fundido solo bajo tierra | `src/scene/planet.ts` |
| 4 | Mar: no consultar el reflejo cuando `uMirrorOn` es 0, ni las olas finas cuando `uDetail` es 0 | `src/scene/planet.ts` |
| 5 | Quitar el `discard` del reflejo en calidades 0 y 1, donde no hay reflejo | `glsl.ts` y los shaders que usan `uClip` |
| 6 | Calidad 0: salir directo del cuadro al resplandor, sin la copia intermedia | `src/scene/pipeline.ts` |

**Cuidado con el cambio 1.** Una lectura normal dentro de un `if` puede elegir mal el nivel de detalle de la textura, y Direct3D puede calcular ambas ramas igual. Las derivadas se calculan antes del `if` y se usa `textureGrad`, como en la prueba que dio la imagen casi idéntica.

**Alcance del cambio 5.** El suelo y la cáscara de la luna quedan sin ningún `discard`. Los edificios lo conservan para los huecos del follaje y el agua de las fuentes; los personajes, para los cristales.

**Listo cuando**
- [ ] En calidades 0, 1 y 2, la diferencia máxima es de 2 niveles sobre 255 en las seis vistas de la base.
- [ ] Una zona a mitad de su apertura también cumple ese límite.
- [ ] La zona 14 baja su tiempo más que el margen de la fase 1. Cada cambio se mide solo; el que no mejora se retira.
- [ ] Excepción: el cambio 5 puede quedar sin mejora en PC si tampoco empeora, porque su motivo son los celulares.
- [ ] La suite completa pasa.

## Fase 3. Shaders para celular (T-058)

Un `#define QUALITY` elige qué se compila; no se decide por píxel. Calidad 2 compila lo mismo que hoy.

| # | Cambio | Calidad 1 | Calidad 0 | Hoy |
|---|---|---|---|---|
| 1 | Ruido leído de una textura 3D de 64³ creada al abrir, repetible | Sí | Sí | Calculado |
| 2 | Muestras de sombra | 8 | 4 | 12 |
| 3 | Suavizado de bordes | 2 | 0 | 4 y 0 |
| 4 | Sombra de contacto: muestras y filtro | 8 y 3 × 3 | No hay | 14 y 5 × 5 |
| 5 | Olas por grupo en el mar | 7 | 5 | 7 |

**Orden:** primero el ruido, porque es el mayor costo medido. Después de cada cambio se mide; si se llega a la meta, los siguientes no se aplican. Así se pierde la menor calidad posible.

**Detalle del ruido**
1. Generar la tabla en JavaScript con una semilla fija; nunca con `Math.random`, para que todos vean el mismo planeta.
2. Usar un solo canal de 8 bits: 64 × 64 × 64 son 256 KB de memoria y nada de descarga.
3. Conservar la curva suave de `vnoise` ajustando la coordenada antes de leer, para mantener la forma de las manchas.
4. Revisar que la repetición no se note en el mar ni en la porcelana. Si se nota, girar cada octava, como ya hace `fbm3`.

**Listo cuando**
- [ ] En calidad 1, la zona 14 baja al menos 25 % respecto de la base. Es una meta exigente: el tope teórico del ruido solo es 26 %.
- [ ] En calidad 0, el tiempo baja en las seis vistas; la meta numérica se fija con la base de la fase 1.
- [ ] En calidad 2 no cambia ningún píxel respecto de la fase 2.
- [ ] La etapa «programas» de la carga no tarda más de 10 % adicional, en mediana de 5 cargas.
- [ ] Hay capturas de antes y después a 390 px del globo, un acercamiento al mar, una zona sellada, un castillo y un rostro.
- [ ] El usuario aprueba esas capturas. Sin aprobación, la fase no se une.

## Fase 4. Pasos de calidad más finos (T-059)

**Pasos**
1. Cambiar los tres saltos por una escalera para celulares:

| Paso | Shaders | Resolución máxima |
|---|---|---|
| 1 | Calidad 1 | 1.5 |
| 2 | Calidad 1 | 1.25 |
| 3 | Calidad 0 | 1.25 |
| 4 | Calidad 0 | 1 |

2. En PC, conservar la calidad 2 como inicio y seguir con los pasos de la tabla.
3. Antes de cambiar de shaders, compilar la versión nueva con `compileAsync` y activarla al terminar. Hasta entonces se sigue dibujando con la anterior.
4. Recordar el paso alcanzado en `localStorage` durante 7 días y empezar allí la visita siguiente. Al vencer, se vuelve a probar desde el inicio.
5. No subir de calidad durante una visita, para evitar vaivenes.
6. Mostrar cada cambio de paso en «Copiar logs».

**Listo cuando**
- [ ] Al simular cuadros lentos, la calidad recorre los pasos en orden y ningún cambio produce una pausa de más de 100 ms.
- [ ] La visita siguiente empieza en el paso guardado; pasados 7 días, desde el inicio.
- [ ] Sin `localStorage`, el mapa funciona como hoy.
- [ ] Un equipo rápido nunca baja de paso durante 60 segundos de movimiento.

## Comprobación final
- [ ] `tests/compare.mjs` sin diferencias visibles en PC.
- [ ] `tests/versus.mjs` no muestra menos cuadros por segundo.
- [ ] Registros de un celular real, antes y después, con más cuadros por segundo en la misma zona. Si no hay celular, se entrega como «sin comprobar en celulares».

**Cómo volver atrás:** revertir el commit de la fase. Las fases 2 y 3 no guardan datos; la 4 deja una clave en `localStorage` que se ignora sin su código.
