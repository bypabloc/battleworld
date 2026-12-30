# Fases 1 y 2: registro privado y carga más ligera

## Fase 1. Registro que solo ve el dueño (T-051)

**Cómo se usa**
1. Abrir el sitio una vez con `?logs=1`. Eso guarda la cookie `bw_logs` y quita el parámetro de la dirección.
2. Desde entonces, en ese navegador, cada carga se registra y aparece el botón «Copiar logs».
3. Tocar el botón copia todo como texto, listo para pegar en un chat.
4. `?logs=0` borra la cookie y los registros.

Sin la cookie no se registra nada, no se guarda nada y el botón no existe en la página.

**Límites**
- Quien conozca `?logs=1` puede activarlo en su propio navegador. Solo vería sus propios datos, así que no hace falta una clave.
- Safari borra a los 7 días las cookies creadas desde la página. En un iPhone habrá que volver a abrir `?logs=1`.
- La cookie es propia del sitio, dura un año en los demás navegadores y usa `Secure` y `SameSite=Lax`. No identifica a nadie.

**Qué se registra en cada carga**
| Dato | Para qué |
|---|---|
| Fecha, dirección, versión publicada y navegador | Saber qué se probó |
| Pantalla, núcleos, memoria declarada y tarjeta gráfica | Comparar equipos |
| Inicio y fin de cada etapa: materiales y mapa, escena, programas, listo | Ver dónde se va el tiempo |
| Pausa más larga de la pantalla | Medir el congelamiento |
| Tiempo y tamaño de `terrain.bin` y `relief.webp` | Separar conexión de procesador |
| Calidad inicial, cambios de calidad y cuadros por segundo | Ver si va lento después de abrir |
| Errores, fallas de workers y pérdida del contexto WebGL | Encontrar la causa de una falla |

Lo que el navegador no informe se escribe como «sin dato».

**Pasos**
1. Crear `src/web/src/logs.ts` con: lectura de la cookie, registro, botón y copia. Se carga con `import()` solo si la cookie existe, para que las demás personas no lo descarguen.
2. Activarlo al comienzo de `main.ts`, antes de crear `World`, para captar también las fallas de arranque.
3. En `World.load()`, avisar cada etapa mediante una función opcional. Hoy esos tiempos ya se calculan, pero solo van a la consola.
4. Guardar en `localStorage` (`bw:logs`) al **empezar** cada etapa, no solo al terminar. Si el navegador cierra la pestaña, la visita siguiente conserva hasta dónde llegó y marca esa carga como «no terminó».
5. Conservar las últimas 5 cargas y borrar las más viejas.
6. Colocar el botón fuera del mapa, para que funcione aunque el 3D no abra. Mientras la pantalla esté congelada no responderá; por eso también copia las cargas anteriores.
7. Copiar con `navigator.clipboard`. Si el navegador no lo permite, mostrar el texto seleccionado para copiarlo a mano.
8. No enviar nada a ningún servidor.

**Listo cuando**
- [ ] Sin la cookie: no hay botón, no se descarga `logs.ts` y no existe `bw:logs`.
- [ ] `?logs=1` lo activa, sigue activo al recargar y `?logs=0` lo borra todo.
- [ ] El texto copiado contiene las etapas y los datos del equipo.
- [ ] Al cerrar la pestaña a mitad de carga, la visita siguiente muestra esa carga como «no terminó» y su última etapa.
- [ ] Con WebGL desactivado y con `terrain.bin` en 404, el botón funciona y el error aparece.
- [ ] El botón cabe en 360 px sin tapar otros controles; hay capturas en 390 px y 1440 px.

## Fase 2. Escenografía en segundo plano (T-053)

**Pasos**
1. Partir `createMonuments` en dos: `buildScenery(field, density, clearings)`, que solo devuelve datos, y la parte que crea materiales y mallas. Comprobar que la primera no toque `document`, `window` ni la tarjeta gráfica.
2. Crear `scenery.worker.ts`, que recibe una copia del terreno y ejecuta `buildScenery` **en el orden actual**.
3. Dentro del worker, compactar cada zona al terminarla y vaciar las listas de `Kit`, sin reiniciar `parts` ni el conteo de modelos. Así baja el pico de memoria y el resultado es el mismo.
4. Enviar cada zona con `postMessage` transferible (se entrega la memoria sin copiarla).
5. Permitir que `Tiles` y `LandmarkStage` reciban zonas de a una. `Tiles.join()` debe esperar a que hayan llegado y se hayan aligerado todas.
6. Mostrar el planeta sin esperar la escenografía. Si una zona abierta aún no la tiene, crece al llegar, con la animación que ya existe.
7. Asegurar que el material de la escenografía se compile durante la carga, aunque todavía no haya zonas, para evitar un tirón al llegar la primera.
8. Si el worker falla, construir en el hilo principal como hoy.
9. Ajustar `World.sculpting` para que las capturas automáticas esperen a la escenografía.
10. Agregar al registro de la fase 1 cuándo llega la primera zona y cuándo la última.
11. Volver a medir. Si no se cumple la meta, seguir en este orden y midiendo cada uno: `createPlanet` al mismo worker, luego `planStages`, luego `paintMaterials`.

**Metas,** con el celular simulado a 4 veces, mediana de 5 cargas antes y 5 después en la misma sesión:
- [ ] «Listo» baja al menos 40 %. Quitar los 20.4 s de `createMonuments` daría un máximo de 46 % en la carga perfilada, así que la meta es exigente y puede requerir el paso 11.
- [ ] Ninguna pausa de más de 3 segundos.
- [ ] En el celular del usuario, los registros de antes y después muestran la mejora.

**Sin retrocesos**
- [ ] `tests/compare.mjs` no muestra diferencias visibles en la vista general ni en las zonas 2, 8, 12, 14, 19, 27, 37 y 41.
- [ ] `tests/versus.mjs` no muestra menos cuadros por segundo una vez cargado todo.
- [ ] Romper un sello antes de que llegue la escenografía no produce errores.
- [ ] La suite completa pasa, incluida la prueba de política de seguridad.

**Cómo volver atrás:** es un solo commit; al revertirlo vuelve la construcción en el hilo principal.

## Solo si los registros lo piden
- **Versión ligera automática.** Si una carga anterior no terminó, empezar en calidad 0 y ofrecer volver a la normal.
- **Zonas abiertas primero.** Requiere una tabla con el valor de `parts` y de `models.length` al inicio de cada zona, para cada densidad.
