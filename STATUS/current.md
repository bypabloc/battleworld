# STATUS - Battleworld

**Actualizado:** 2026/12/29 (Lima)

## Objetivo ahora
Sitio publicado con sonido, rostros visibles y objetos del mapa rehechos. El pedido del 2026/12/29 está completo; falta comprobarlo en celulares reales.

## Última sesión
2026/12/29 · sonido, rostros, coherencia de escenas y objetos del mapa · [sesión 06](sessions/2026-12-29-06-sound-faces-map-objects.md)

## En progreso
Nada.

## Siguiente paso
T-003: probar en un celular de gama media. Esta versión dibuja 66 % más triángulos en los objetos del mapa que la anterior. Si va lenta, bajar primero el nivel ligero. Después, T-010 (rostros toscos de cerca).

## Bloqueos
Ninguno por código. T-003 necesita un teléfono real.

## Publicación
- Repositorio: https://github.com/bypabloc/battleworld (público, rama main; D-0011).
- En línea: https://battleworld.the-full-stack.com/ (Worker `battleworld`, solo archivos estáticos), versión aec1c0e8, commit 0bb1891.
- Para actualizar, en src/web/: `& "C:\Program Files\Git\bin\bash.exe" scripts/deploy.sh`; después, `node tests/live.mjs <url> <captura>`.
- No tocar otro recurso de Cloudflare (D-0008). El planeta no cambia (D-0019).

## Notas de trabajo
- Pruebas: `npx playwright test` en src/web/ con `CHROMIUM_PATH` definido.
- Capturas (servidor en :4173): personajes con `node tests/lineup.mjs <carpeta> <n,n|all>`; dominios con `node tests/capture-domains.mjs stills <carpeta> [n,n]`.
- El usuario pidió no recibir preguntas, revisar cada mejora con capturas y delegar esa revisión a un subagente económico.
