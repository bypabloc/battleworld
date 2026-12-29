# STATUS - Battleworld

**Actualizado:** 2026/12/29 (Lima)

## Pedido vigente del usuario (2026/12/29) - releer tras cada compactación
No hacer preguntas: el agente decide. Publicar solo cuando esté seguro del resultado.
1. **Caras:** detallar y mejorar las caras de todos los personajes, uno a uno. La mayoría con casco la tiene tapada (ejemplos: figura de New Xandar con casco dorado sin rostro; Thor con casco gris que le cubre la cara).
2. **Capturas:** cada mejora va con una captura, revisada por un subagente Haiku en esfuerzo high (para abaratar).
3. **Sonidos:** cada interacción, cada ataque y cada poder con su propio efecto.
4. **Consistencia:** lo que dice el texto de cada dominio debe verse en la escena. Ejemplo: Arachnia dice que persiguen a Osborn en su planeador, pero no hay planeador. Revisar los 42.
5. Ver el resultado antes de publicar; después publicar.
6. Mantener este traspaso al día con lo pedido, lo que está en curso y lo pendiente. Trabajar siempre desde este traspaso.
7. **Tarea final, objetos del mapa:** revisar uno a uno los elementos del mapa (telaraña, edificios, castillos, montañas, árboles, etc.), tomar capturas, verlas y mejorarlos aplicando cada una de las técnicas de los PDF del usuario. Capturar de nuevo, corroborar y publicar. Esto reemplaza la parte de D-0015 que dejaba los monumentos sin cambios.
   Orden: primero personajes, sonidos y consistencia (1 a 5) con su publicación; después los objetos (7) con la suya.

## Notas de trabajo
- Capturas de personajes de frente: `node tests/lineup.mjs <carpeta> <n,n|all>` en src/web/ (servidor en :4173). Base "antes" en tmp/base/.
- Revisor de capturas: subagente `general` con modelo `anthropic/claude-haiku-5-5#high`.
- Causa de las caras tapadas (figures.ts, `head`): borde del casco muy bajo, cámara desde arriba, máscara metálica cerrada en `armor()`.

## Avance
- [x] Sonidos v1 y botón (apagado por defecto): publicados, commit c4ef39e, versión a404978d.
- [ ] Inventario de los 42 elencos: texto contra objetos, cascos
- [ ] Caras y cascos
- [ ] Objetos que faltan (planeador y otros)
- [ ] Sonido propio por ataque y poder
- [ ] Capturas de los 42 y revisión con Haiku
- [ ] Pruebas, publicación y comprobación en línea (entrega 1)
- [ ] Objetos del mapa: técnicas de los PDF, capturas antes y después, revisión, publicación (entrega 2)
- [ ] Cierre: sesiones, DECISIONS (D-0016 en adelante), TODO

## Publicación
- Repositorio: https://github.com/bypabloc/battleworld (público, rama main; D-0011).
- En línea: https://battleworld.the-full-stack.com/ (Worker `battleworld`, solo archivos estáticos).
- Para actualizar: `& "C:\Program Files\Git\bin\bash.exe" scripts/deploy.sh` en src/web/; después, `node tests/live.mjs <url> <captura>`.
- Pruebas: `npx playwright test` en src/web/ con `CHROMIUM_PATH` definido.
- No tocar board.the-full-stack.com ni otro recurso de Cloudflare (D-0008). Planeta y monumentos no cambian (D-0015).

## Pendiente aparte
- T-001, T-003 (celulares reales), T-004, T-006, T-007, T-009 (la cubre este pedido).
