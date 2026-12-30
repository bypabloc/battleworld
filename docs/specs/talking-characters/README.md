# Spec: personajes que conversan

**Estado:** tono y protagonistas aprobados, plan listo, construcción sin empezar · **Fecha:** 2026/12/30 · **Autor:** Pablo Contreras

## Resumen
Al hacer clic en un personaje, este se detiene, te mira y conversa contigo. Tú eliges entre preguntas ya escritas y él responde según su historia, su carácter y su humor.

## Por qué importa
Hoy los personajes se miran, pero no se tocan. Conversar con ellos da un motivo para volver cada mes y explica cada zona sin obligar a leer la ficha completa.

## Lo que decidió el usuario
| Tema | Elección | Decisión |
|---|---|---|
| Tipo | Conversación con opciones ya escritas; sin IA ni servidor | D-0047 |
| Cantidad | 30 interacciones para los protagonistas y 15 para el resto | D-0048 |
| Quiénes | Todas las figuras; las genéricas usan una lista común por tipo | D-0048 |
| Temas | Historia y zona, relaciones, humor, guía del sitio; se investiga a cada personaje antes de escribir | D-0049 |
| Sonido y gesto | Murmullo propio; se detiene y te mira | D-0050 |
| Avance | Las 42 zonas de una vez, sin zona de prueba | D-0051 |

## Archivos
| Archivo | Contenido |
|---|---|
| [plan.md](plan.md) | Pasos por fase, con avance por lote. **Empezar por aquí al construir** |
| [experience.md](experience.md) | Qué pasa al hacer clic, en PC, celular y teclado |
| [content.md](content.md) | Investigación, reglas de los guiones, protagonistas y muestra de tono |
| [technical-design.md](technical-design.md) | Formato de los datos, cambios en el código y pruebas |
| [roster.md](roster.md) | Los 165 personajes y 7 tipos, repartidos en 14 lotes |

## Tamaño
Una interacción es una pregunta con su respuesta, o una frase suelta (saludo, reacción o despedida).

| Grupo | Cuántos | Interacciones | Total |
|---|---|---|---|
| Protagonistas | 60 | 30 | 1 800 |
| Resto con nombre | 105 (100 en zonas y 5 en los puestos del Escudo) | 15 | 1 575 |
| Tipos genéricos | 7 tipos para 47 figuras | 15 | 105 |
| **Por idioma** | | | **3 480** |
| **En tres idiomas** | | | **10 440** |

## Fases
El detalle está en [plan.md](plan.md). Nada se une a main ni se publica sin permiso.

| Fase | Tarea | Qué entrega |
|---|---|---|
| 1 | T-062 | Perfil investigado de cada personaje, con fuentes |
| 2 | T-063 | Clic, conversación, gesto y murmullo en el mapa |
| 3 | T-064 | Guiones en español de las 42 zonas |
| 4 | T-065 | Guiones en inglés y portugués |
| 5 | T-066 | Revisión completa con pruebas y capturas |

## Criterios de aceptación
- [ ] Las 212 figuras responden al clic cuando se ven a tamaño suficiente.
- [ ] Una prueba automática cuenta las interacciones: 30, 15 o 15 según el grupo, en los tres idiomas.
- [ ] La prueba falla si hay dos respuestas iguales, una pregunta sin respuesta o un personaje sin guion.
- [ ] Las frases sueltas no se repiten hasta que se agotan las de su clase.
- [ ] Cada personaje tiene un perfil con al menos una fuente; lo dudoso dice «por confirmar» y no se usa como dato en el guion.
- [ ] Se puede conversar con el dedo, con el mouse y solo con el teclado, y un lector de pantalla lee la respuesta.
- [ ] Al cerrar, la escena sigue donde estaba.
- [ ] Los guiones se descargan solo al hablar con alguien de esa zona, con un máximo de 15 KB comprimidos por archivo; los puestos del Escudo van en uno aparte.
- [ ] La carga inicial del sitio no crece más de 5 KB comprimidos.
- [ ] El panel dice que el diálogo fue inventado por fans y no es oficial.
- [ ] Las pruebas que ya existen siguen pasando.

## Fuera de alcance
- Chat libre con IA, cuentas o servidor (D-0007).
- Voz grabada o sintética que lea las frases.
- Guardar las conversaciones entre visitas.
- Conversaciones en las páginas por zona: solo en el mapa.
- Hablar de la película: los personajes solo conocen los cómics, así no hay spoilers ni teorías presentadas como hechos.

## Riesgos
| Riesgo | Efecto | Cómo se controla |
|---|---|---|
| Sin zona de prueba, el tono no gusta al final | Reescribir hasta 10 440 textos | La muestra de [content.md](content.md) ya está aprobada y sirve de referencia |
| Tantos textos suenan iguales | Los personajes pierden gracia | Cada perfil fija forma de hablar y palabras propias; se comparan las respuestas entre personajes |
| Una frase se toma por cita de Marvel | Se confunde ficción de fans con dato | Aviso en el panel; no se copian diálogos ni lemas de los cómics |
| Hay poca información de personajes menores | Perfiles inventados | Lo que falta queda «por confirmar» y el guion se apoya en la escena y la zona |
| Los personajes son de Marvel | Ponerles voz aumenta la exposición a un reclamo de derechos; no es una opinión legal | Textos originales, sitio no oficial y guiones en archivos aparte, fáciles de retirar |
| Inglés y portugués sin revisión nativa | Bromas que no funcionan | Se adaptan, no se traducen palabra por palabra; se suma a T-049 |

## Tiempo del agente
| Trabajo | Tokens | Tiempo de escritura |
|---|---|---|
| Guiones en tres idiomas (unos 70 tokens por interacción) | 730 000 | 1 hora y media |
| Perfiles | 77 000 | 10 minutos |
| Código y pruebas | 20 000 | 3 minutos |

Un token es un trozo de palabra; una respuesta corta ocupa unos 45. Sin estimar, porque no hay base: buscar y leer fuentes, ejecutar pruebas, corregir y revisar capturas. Por su tamaño, el trabajo ocupará varias sesiones.

## Aprobación
- **2026/12/30:** el usuario aprobó el tono y los protagonistas, y pidió dejar el plan detallado y subirlo (D-0053).
- **Falta:** su orden para empezar a construir.
