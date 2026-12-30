# STATUS - Battleworld

**Actualizado:** 2026/12/29 (Lima)

## Objetivo ahora
Probar el sitio publicado en un teléfono real (T-003).

## Última sesión
2026/12/29: publicados 2099 azul y rojo, Magneto rehecho y la versión ligera, que en línea no funcionaba. [Sesión 19](sessions/2026-12-29-19-blue-red-2099-magneto.md).

## En progreso
Nada pendiente de publicar. No publicar cambios nuevos sin permiso.

## Siguiente paso
1. Prueba en un teléfono real (T-003): el mayor riesgo; no se ha medido fuera de la computadora.
2. Vigilar la carga en línea (T-048): otra carga pasó de 30 segundos; causa sin identificar.
3. Detallar The Regency (8) y el resto de Bar Sinister (36) (T-013).
4. Rostros toscos de cerca (T-010) y dos usos de los anillos de Shang-Chi (T-017).

## Bloqueos
Ninguno por código. T-003 necesita un teléfono real.

## Publicación
- Repositorio: https://github.com/bypabloc/battleworld (público, rama main; D-0011).
- En línea: https://battleworld.the-full-stack.com/ (Worker `battleworld`, solo archivos estáticos), commit 1cba9b6.
- Para actualizar, primero commit y push (las fichas muestran el commit) y luego, en src/web/: `& "C:\Program Files\Git\bin\bash.exe" scripts/deploy.sh`; después, `node tests/live.mjs <url> <captura>`.
- No tocar otro recurso de Cloudflare (D-0008). El planeta no cambia (D-0019).

## Notas de trabajo
- Pruebas: `npx playwright test` en src/web/ con `CHROMIUM_PATH` definido en cada comando.
- Vista local: `npx vite preview --port 4173` en src/web/.
- Rendimiento: `node tests/versus.mjs <url a> <url b>` (cuadros por segundo), `tests/perf.mjs` (triángulos) y `tests/compare.mjs` (diferencias visibles). `tests/weigh.mjs <n>` dice qué pesa en una zona. Antes de comparar, revisar que el puerto no lo use un servidor viejo.
- Capturas: `node tests/capture-domains.mjs near <carpeta> [n,n]`, `node tests/capture-moon.mjs <carpeta>` y `node tests/lineup.mjs <carpeta> <n,n|all>`.
- Secuencias animadas: `node tests/reel.mjs <carpeta> <n>`.
- Vistas rápidas: `node tests/look.mjs <carpeta> <n>` (una zona) y `node tests/nav.mjs <carpeta>` (controles en PC, tableta y celular).
- Cómics: editar `comics.json` en research/domains/ y ejecutar `npm run research` en src/web/.
- El usuario pidió no recibir preguntas, revisar cada mejora con capturas y usar subagentes económicos.
