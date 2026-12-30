# STATUS - Battleworld

**Actualizado:** 2026/12/30 (Lima)

## Objetivo ahora
Construir el spec aprobado de carga en celulares y páginas por zona (docs/specs/phone-loading-and-zone-pages/). El usuario pidió no iniciarlo todavía.

## Última sesión
2026/12/30: mediciones de carga y spec aprobado con cambios, sin cambios de código. [Sesión 21](sessions/2026-12-30-21-phone-loading-spec.md).

## En progreso
Los tres idiomas y su menú están publicados (sesión 20). El spec está en el repositorio, sin construir. No publicar cambios nuevos sin permiso.

## Siguiente paso
1. Cuando el usuario lo pida: registro con cookie (T-051), escenografía en segundo plano (T-053) y páginas por zona (T-054), en ese orden.
2. Vigilar la carga en línea (T-048): el retraso está en armar la escena (`createMonuments`), no en la descarga; queda sin explicar la variación entre cargas.
3. Detallar The Regency (8) y el resto de Bar Sinister (36) (T-013).
4. Rostros toscos de cerca (T-010) y dos usos de los anillos de Shang-Chi (T-017).

## Bloqueos
Ninguno por código. El usuario no tiene un celular de gama media (T-003).

## Publicación
- Repositorio: https://github.com/bypabloc/battleworld (público, rama main; D-0011).
- En línea: https://battleworld.the-full-stack.com/ (Worker `battleworld`, solo archivos estáticos), commit 2a17195.
- Para actualizar, primero commit y push (las fichas muestran el commit) y luego, en src/web/: `& "C:\Program Files\Git\bin\bash.exe" scripts/deploy.sh`; después, `node tests/live.mjs <url> <captura>`.
- No tocar otro recurso de Cloudflare (D-0008). El planeta no cambia (D-0019).

## Notas de trabajo
- Pruebas: `npx playwright test` en src/web/ con `CHROMIUM_PATH` definido en cada comando.
- Vista local: `npx vite preview --port 4173` en src/web/.
- Rendimiento: `node tests/versus.mjs <url a> <url b>` (cuadros por segundo), `tests/perf.mjs` (triángulos) y `tests/compare.mjs` (diferencias visibles). `tests/weigh.mjs <n>` dice qué pesa en una zona. Antes de comparar, revisar que el puerto no lo use un servidor viejo.
- Capturas: `node tests/capture-domains.mjs near <carpeta> [n,n]`, `node tests/capture-moon.mjs <carpeta>` y `node tests/lineup.mjs <carpeta> <n,n|all>`.
- Secuencias animadas: `node tests/reel.mjs <carpeta> <n>`.
- Vistas rápidas: `node tests/look.mjs <carpeta> <n>` (una zona) y `node tests/nav.mjs <carpeta>` (controles en PC, tableta y celular).
- Textos: src/web/locales/ (cómo cambiarlos o agregar un idioma: architecture/). Fichas y cómics: editar research/domains/, ejecutar `npm run research` en src/web/, traducir lo que pida y cerrar con `npm run i18n:lock`.
- Capturas por idioma: `node tests/languages.mjs <carpeta>`.
- El usuario pidió no recibir preguntas, revisar cada mejora con capturas y usar subagentes económicos.
