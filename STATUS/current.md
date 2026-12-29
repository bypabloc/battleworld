# STATUS - Battleworld

**Actualizado:** 2026/12/29 (Lima)

## Objetivo ahora
Que el usuario pruebe en local la versión ligera del mapa y decida si se publica (T-045).

## Última sesión
2026/12/29: mapa más ligero, 4 veces menos triángulos y 60 cuadros por segundo en celular simulado. [Sesión 14](sessions/2026-12-29-14-lighter-map.md).

## En progreso
Cambios de src/web/ terminados y probados, **sin commit ni publicar** (D-0027). No publicar sin permiso.

## Siguiente paso
1. Publicar la versión ligera cuando el usuario apruebe (T-045).
2. Prueba en un teléfono real (T-003): el mayor riesgo; no se ha medido fuera de la computadora. Incluir el giro con dos dedos y The Shield (41).
3. Detallar The Regency (8), 2099 (27) y el resto de Bar Sinister (36) (T-013).
4. Rostros toscos de cerca (T-010) y dos usos de los anillos de Shang-Chi (T-017).

## Bloqueos
Ninguno por código. T-003 necesita un teléfono real.

## Publicación
- Repositorio: https://github.com/bypabloc/battleworld (público, rama main; D-0011).
- En línea: https://battleworld.the-full-stack.com/ (Worker `battleworld`, solo archivos estáticos), commit b76be35.
- Para actualizar, primero commit y push (las fichas muestran el commit) y luego, en src/web/: `& "C:\Program Files\Git\bin\bash.exe" scripts/deploy.sh`; después, `node tests/live.mjs <url> <captura>`.
- No tocar otro recurso de Cloudflare (D-0008). El planeta no cambia (D-0019).

## Notas de trabajo
- Pruebas: `npx playwright test` en src/web/ con `CHROMIUM_PATH` definido en cada comando.
- Vista local: `npx vite preview --port 4173` en src/web/.
- Rendimiento: `node tests/versus.mjs <url a> <url b>` (cuadros por segundo), `tests/perf.mjs` (triángulos) y `tests/compare.mjs` (diferencias visibles).
- Capturas: `node tests/capture-domains.mjs near <carpeta> [n,n]`, `node tests/capture-moon.mjs <carpeta>` y `node tests/lineup.mjs <carpeta> <n,n|all>`.
- Cómics: editar `comics.json` en research/domains/ y ejecutar `npm run research` en src/web/.
- El usuario pidió no recibir preguntas, revisar cada mejora con capturas y usar subagentes económicos.
