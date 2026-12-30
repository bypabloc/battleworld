# Experiencia

## Recorrido
1. La persona se acerca a una zona abierta. Al pasar el mouse sobre un personaje, el cursor cambia y su nombre se resalta.
2. Hace clic. El personaje se detiene, gira hacia la cámara y saluda.
3. Aparece un panel con su nombre, el saludo y hasta 4 preguntas.
4. Elige una. El personaje responde con gestos y murmullo, y se ofrecen otras preguntas.
5. Las preguntas ya hechas quedan marcadas y pasan al final.
6. Un nuevo clic sobre el personaje provoca una reacción corta. Si se insiste, se impacienta a su manera.
7. Al cerrar, se despide y la escena continúa.

## Reglas de comportamiento
| Caso | Qué pasa |
|---|---|
| Figura muy pequeña en pantalla | El clic elige la zona, como hoy. El límite es el mismo que muestra los nombres: 34 píxeles en celular y 58 en PC |
| Dos figuras juntas | Responde la más cercana al punto tocado |
| Dedo en celular | Área mínima de 44 píxeles por figura |
| Arrastrar el mapa | No abre una conversación |
| Pelea en curso | Toda la escena de esa zona espera; el rival queda en guardia |
| Quien vuela, monta o corre | Se queda en su sitio y mira a la cámara |
| Zona sellada | Nadie habla hasta que llega la fecha o se rompe el sello |
| Elegir otra zona, alejarse o abrir el modo solo mapa | La conversación se cierra |
| Movimiento reducido | Sin giro ni gestos; el texto y el murmullo funcionan igual |
| Sonido apagado | Solo texto. El botón actual manda (D-0016) |
| Guion sin descargar por falta de conexión | Mensaje breve y botón para reintentar |

## Panel
- **PC:** globo cerca del personaje, sin taparle el rostro ni salir de la pantalla.
- **Celular:** panel en la parte baja; la ficha de la zona se oculta mientras se conversa y vuelve al cerrar.
- **Teclado:** la ficha de cada zona agrega «Hablar con», con un botón por personaje. Tab recorre las preguntas, Enter elige y Escape cierra.
- **Lector de pantalla:** la respuesta se anuncia al aparecer.
- **Sin 3D:** la conversación funciona desde esos mismos botones.
- **Aviso fijo:** «Diálogo inventado por fans. No es oficial».

Las respuestas de guía llevan un botón a la zona recomendada o a la lista de cómics.

## Sonido
Ya existe un murmullo generado por código para las escenas de charla, con tono según el tipo de cuerpo. Se amplía para que cada personaje tenga tono, ritmo y timbre propios.

## Cómo se construye
Los archivos que cambian, el formato de los guiones y las pruebas están en [technical-design.md](technical-design.md). El planeta, los monumentos y el aspecto de los personajes no cambian (D-0019).
