# Spec: carga en celulares y páginas por zona

**Estado:** aprobado por el usuario con cambios; construido, sin publicar · **Fecha:** 2026/12/30 · **Autor:** Pablo Contreras

## Problema
1. El mapa tarda demasiado en abrir en celulares. En las pruebas con un celular simulado tardó entre 14 y 65 segundos, y no hay forma de saber qué pasó en un equipo real.
2. Las 42 zonas comparten una sola dirección web. Un enlace a Weirdworld muestra en WhatsApp o Google el título general, no el de la zona.

## Resultado buscado
- El mapa abre antes y la pantalla no se congela mientras se prepara.
- El dueño del sitio puede copiar un registro de lo que pasó en su propio equipo. Nadie más lo ve.
- Cada zona tiene su propia página ligera, que abre sin cargar el 3D y se puede compartir y buscar.

## Archivos de este spec
| Archivo | Contenido |
|---|---|
| [analysis.md](analysis.md) | Mediciones, hallazgos, opciones comparadas y límites de los datos |
| [phone-loading.md](phone-loading.md) | Fase 1, registro privado; fase 2, escenografía en segundo plano |
| [zone-pages.md](zone-pages.md) | Fase 3, páginas por zona |

## Fases
| Fase | Tarea | Qué entrega |
|---|---|---|
| 1 | T-051 | Registro de carga y botón para copiarlo, solo con una cookie |
| 2 | T-053 | Edificios y árboles construidos en segundo plano, sin cambiar el mapa |
| 3 | T-054 | Una página por zona |

Cada fase se puede construir y publicar por separado. La fase 1 va primero porque deja el registro con el que se compara la fase 2.

## Decisiones del usuario
| ID | Decisión |
|---|---|
| D-0041 | No se usa Astro; el sitio sigue con Vite, TypeScript y three.js |
| D-0042 | Cada zona tiene una página propia. Si está sellada, muestra solo el nombre y la fecha; el contenido aparece al llegar la fecha o si la persona rompe el sello |
| D-0044 | Los specs viven en docs/specs/ |
| D-0045 | Sin fase de pruebas previa ni avisos de carga nuevos; en su lugar, un registro que solo se activa con una cookie. Reemplaza D-0043 |
| D-0046 | Spec aprobado con esos cambios |

## Diseño aprobado
| Elección | Motivo |
|---|---|
| Construir la escenografía en un worker (un hilo aparte que no congela la pantalla) | Es el mayor bloqueo medido: 20.4 de 44.3 segundos |
| Páginas de zona con texto ligero y un botón al mapa, sin cargar el 3D | Abren rápido incluso donde el mapa falla |
| Conservar los enlaces actuales `#/weirdworld` dentro del mapa | Nada se rompe y no hace falta reescribir la navegación |
| Texto de cada zona sellada en un archivo aparte | Google y las vistas previas no muestran spoilers |
| Una sola imagen propia para compartir | Evita 42 imágenes que mantener |

## Tiempo del agente
- Escribir el código de las tres fases: unos 35,000 tokens, cerca de 4 minutos.
- Mediciones de carga: unas 20 cargas de hasta 45 segundos, cerca de 15 minutos.
- Sin estimar, porque no hay base: la suite de pruebas completa, las correcciones que surjan y la revisión de capturas.

## Fuera de alcance
- Avisos de progreso, de espera larga y botón «Reintentar» (D-0045). Queda sin resolver que, si `terrain.bin` no termina de llegar, el mapa no abre y no lo dice.
- Astro, React Three Fiber, Svelte y Preact: no atacan el bloqueo medido.
- WebGPU: se reconsidera solo si los registros muestran que el límite es dibujar y no preparar.
- Cambiar el aspecto del planeta (D-0019), agregar servidor o cuentas, o publicar sin permiso (D-0008).

## Riesgos
| Riesgo | Efecto | Cómo se controla |
|---|---|---|
| No hay un Android de gama media para probar | La mejora puede ser distinta en los equipos que más la necesitan | Medir con el celular disponible y con el simulado; no prometer segundos para gama media |
| La escenografía cambia al construirse en otro orden | Se rompe D-0019 | El worker conserva el orden actual; se compara con `tests/compare.mjs` |
| Una página publicada queda vieja al abrirse un lote | Google sigue viendo la zona sellada | El navegador revisa la fecha; además, publicar el día 1 de cada mes (T-055) |
| El texto sellado se puede encontrar a propósito | Spoiler para quien lo busque | Se acepta: el repositorio ya es público y el sitio ya sirve esas fichas |

## Pendientes por confirmar
- Qué celulares y navegadores fallaron a las personas que lo reportaron.
- La causa de que dos cargas con la misma configuración tarden 14 y 57 segundos.
