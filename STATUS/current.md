# STATUS - Battleworld

**Actualizado:** 2026/12/30 (Lima)

## Objetivo ahora
Publicar la carga más rápida en celulares y las páginas por zona, cuando el usuario lo apruebe.

## Última sesión
2026/12/30: construidas y probadas las tres fases del spec, y escrito el spec de shaders. [Sesión 22](sessions/2026-12-30-22-phone-loading-and-zone-pages.md).

## En progreso
Todo está en la rama local `phone-loading-and-zone-pages`, sin subir ni publicar. En línea sigue la versión de tres idiomas (commit 2a17195).

## Siguiente paso
1. Con permiso del usuario: unir la rama a main, subirla y publicar (T-060).
2. Después de publicar: revisar un enlace en WhatsApp, los encabezados y la página 404, y publicar el día 1 de cada mes (T-055).
3. Aprobar o rechazar el spec de shaders (docs/specs/shader-performance/, T-056 a T-059).
4. Detallar The Regency (8) y el resto de Bar Sinister (36) (T-013).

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
- Páginas por zona: la variable `BW_FECHA=AAAA-MM-DD` hace que `npm run build` las genere como si fuera ese día. Registro de carga: abrir `?logs=1`.
- El usuario pidió no recibir preguntas, revisar cada mejora con capturas y usar subagentes económicos.
