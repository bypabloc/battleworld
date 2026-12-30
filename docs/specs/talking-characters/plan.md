# Plan de construcción

Cada paso indica qué se toca y cómo se sabe que terminó. El detalle técnico está en [technical-design.md](technical-design.md) y los lotes en [roster.md](roster.md).

## Orden
```text
Fase 1  Perfiles ───────────────┐
Fase 2  Código (independiente) ─┼─> Fase 3  Español ─> Fase 4  Inglés y portugués ─> Fase 5  Revisión
```
Las fases 1 y 2 no dependen entre sí. Conviene empezar por la 2: así cada guion se comprueba con el armado automático apenas se escribe.

## Reglas para todas las fases
- Trabajar en la rama `talking-characters`, creada desde main. Unir y publicar requiere permiso del usuario.
- Un lote por commit. Si un chat termina a mitad de fase, el siguiente retoma en el primer lote sin marcar de este archivo.
- Marcar aquí cada paso terminado, en el mismo commit.
- Si algo contradice el spec, detenerse y anotarlo en vez de improvisar.

## Fase 1 · Perfiles (T-062)
- [ ] **1.1** Agregar `cast.json` al formato de research/domains/ (SCHEMA.md).
- [ ] **1.2** Investigar los 14 lotes. Por cada zona:
  1. Leer su ficha y extraer lo que ya dice de cada personaje.
  2. Buscar solo lo que falta: personalidad, humor, forma de hablar y relaciones.
  3. Guardar el perfil con enlace por dato. Lo dudoso queda «por confirmar».
  4. Abrir de nuevo uno de cada cinco enlaces y comprobar que respalda el dato.
- [ ] **1.3** Comparar los perfiles de una misma persona en zonas distintas y dejar escrito en qué se diferencian.
- [ ] **1.4** Actualizar research/LEDGER.md y, si hay términos nuevos, research/GLOSSARY.md.

**Terminada cuando:** los 165 personajes y los 7 tipos tienen perfil y al menos una fuente.

| Lote | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Perfiles | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |

## Fase 2 · Código (T-063)
Un commit por paso.

- [ ] **2.1 Datos.** `src/data/talk.ts` (tipos, `talkKey()`, cantidades) y `scripts/build-talk.ts`. Guion de prueba para Doomstadt con la muestra aprobada, completado con textos marcados como provisionales.
  *Listo si* `npm run talk -- --partial` pasa y tests/talk-data.spec.ts detecta cada dato dañado.
- [ ] **2.2 Detectar.** `Actors.tags()` con grupo, índice y pies; `World.castAt()`; cursor y nombre resaltado.
  *Listo si* las 212 figuras se pueden elegir y arrastrar no abre nada.
- [ ] **2.3 Pausar.** `Actors.hold()`, `release()` y `attend()`.
  *Listo si* se probó en los ocho tipos de escena, con Moon Boy, un volador, Knowhere y mapa plano, y la escena continúa sin saltos. Revisar con capturas en secuencia.
- [ ] **2.4 Conversar.** `src/talk.ts`, panel, estilos y textos de interfaz en tres idiomas.
  *Listo si* una conversación completa funciona en PC y a 360 píxeles de ancho.
- [ ] **2.5 Accesos.** Botones «Hablar con», teclado, foco, lector de pantalla y uso sin 3D.
  *Listo si* se conversa de principio a fin sin mouse.
- [ ] **2.6 Murmullo.** `Sound.murmur()`.
  *Listo si* no suena nada con el sonido apagado y se corta al cerrar.
- [ ] **2.7 Peso y fluidez.** Medir con `tests/versus.mjs` contra main.
  *Listo si* la carga inicial crece 5 KB o menos y los cuadros por segundo bajan menos de 3 %.
- [ ] **2.8 Registro.** ADR sobre el formato de los guiones en architecture/ y prueba completa.

**Terminada cuando:** pasan las pruebas nuevas y las anteriores. Los textos provisionales no pueden llegar a main; la comprobación completa los rechaza.

## Fase 3 · Guiones en español (T-064)
Por cada lote:
1. Escribir protagonistas y luego el resto, siempre con el perfil a la vista.
2. Elegir voz, orden de preguntas y zonas recomendadas.
3. Ejecutar `npm run talk -- --partial` y corregir.
4. Revisar con esta lista:
   - Tapando el nombre, se reconoce quién habla.
   - Cada dato está en el perfil y no dice «por confirmar».
   - No revela el final de su historia ni detalles de zonas que abren después.
   - No copia frases de los cómics ni usa estereotipos.
   - Las relaciones coinciden en ambos sentidos: si A dice que B lo traicionó, B no lo contradice sin motivo.
5. Commit del lote.

| Lote | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Español | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |

**Terminada cuando:** hay 3 480 interacciones en español y la comprobación solo reclama las traducciones.

## Fase 4 · Inglés y portugués (T-065)
Por cada lote: adaptar ambos idiomas, buscar un equivalente para cada broma que no funcione, comprobar que los nombres coincidan con los de las fichas, ejecutar `npm run talk -- --partial --lock` y hacer commit.

| Lote | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Inglés | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |
| Portugués | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ | ☐ |

**Terminada cuando:** `npm run talk` pasa sin `--partial`. La revisión nativa sigue en T-049.

## Fase 5 · Revisión (T-066)
- [ ] **5.1** Ejecutar todas las pruebas, nuevas y anteriores.
- [ ] **5.2** Capturas de las 42 zonas en PC y celular; mirar una por una que el panel no tape el rostro.
- [ ] **5.3** Leer una muestra de 5 interacciones por personaje en busca de tono plano o repetido, y corregir.
- [ ] **5.4** Revisión independiente contra los criterios del [spec](README.md), hecha por un subagente que no participó.
- [ ] **5.5** Entregar al usuario la vista local, las capturas y la lista de dudas. Esperar permiso para unir y publicar.
- [ ] **5.6** Tras publicar, comprobar una conversación por idioma en el sitio real.

## Tiempo de escritura del agente
| Fase | Tokens | Tiempo |
|---|---|---|
| 1 · Perfiles | 77 000 | 10 minutos |
| 2 · Código y pruebas | 20 000 | 3 minutos |
| 3 · Español | 244 000 | 30 minutos |
| 4 · Inglés y portugués | 487 000 | 1 hora |

Solo cuenta escribir. Buscar fuentes, ejecutar pruebas, corregir y revisar capturas se suma aparte y no tiene estimación, porque no hay base para darla.

## Si hay que recortar
De menor a mayor pérdida:
1. Publicar español primero y mostrar la conversación en los otros idiomas cuando estén listos.
2. Bajar los protagonistas de 30 a 20.
3. Publicar por lotes, según el calendario.

Las tres opciones cambian decisiones del usuario (D-0040, D-0048 y D-0051): se consultan antes.

## Cómo deshacerlo
La función vive en archivos propios. Para retirarla basta con quitar la detección del clic en `main.ts` y los botones en `sheet.ts`; el mapa queda como hoy. Para retirar a un solo personaje se borra su guion y se agrega a una lista de excluidos en `src/data/talk.ts`.
