# STATUS - Battleworld

**Actualizado:** 2026/12/30 (Lima)

## Objetivo ahora
Construir los personajes que conversan, cuando el usuario lo ordene.

## Última sesión
2026/12/30: medición de visitas de Cloudflare lista en la rama web-analytics, sin publicar. [Sesión 25](sessions/2026-12-30-25-web-analytics.md).

## En progreso
Otra sesión construye los shaders más ligeros (D-0052). De los personajes que conversan solo existe el plan. No publicar cambios nuevos sin permiso.

## Siguiente paso
0. El usuario une web-analytics a main y publica; luego revisar el panel de Cloudflare (T-067).
1. Con la orden del usuario, construir docs/specs/talking-characters/ en una rama nueva, empezando por la fase 2 (T-063).
2. El usuario abre `?logs=1` en su celular y envía el texto de «Copiar logs»; también revisa un enlace en WhatsApp (T-061).
3. Publicar el 2027/01/01 para que los buscadores vean las zonas nuevas, y luego el día 1 de cada mes (T-055).
4. Terminar los shaders más ligeros (docs/specs/shader-performance/, T-056 a T-059).
5. Detallar The Regency (8) y el resto de Bar Sinister (36) (T-013).

## Bloqueos
Ninguno por código. El usuario no tiene un celular de gama media (T-003).

## Publicación
- Repositorio: https://github.com/bypabloc/battleworld (público, rama main; D-0011).
- En línea: https://battleworld.the-full-stack.com/ (Worker `battleworld`, solo archivos estáticos), commit 50723a8.
- Para actualizar, primero commit y push (las fichas muestran el commit) y luego, en src/web/: `& "C:\Program Files\Git\bin\bash.exe" scripts/deploy.sh`; después, `node tests/live.mjs <url> <captura>`.
- No tocar otro recurso de Cloudflare (D-0008). El planeta no cambia (D-0019).

## Notas de trabajo
- Pruebas: `npx playwright test` en src/web/ con `CHROMIUM_PATH` definido en cada comando.
- Vista local: `npx vite preview --port 4173` en src/web/.
- Rendimiento: `node tests/versus.mjs <url a> <url b>` (cuadros por segundo), `tests/perf.mjs` (triángulos) y `tests/compare.mjs` (diferencias visibles). `tests/weigh.mjs <n>` dice qué pesa en una zona. Antes de comparar, revisar que el puerto no lo use un servidor viejo.
- Capturas: `node tests/capture-domains.mjs near <carpeta> [n,n]`, `node tests/capture-moon.mjs <carpeta>` y `node tests/lineup.mjs <carpeta> <n,n|all>`.
- Secuencias animadas: `node tests/reel.mjs <carpeta> <n>`.
- Capturas por idioma: `node tests/languages.mjs <carpeta>`. Vistas rápidas: `node tests/look.mjs <carpeta> <n>` (una zona) y `node tests/nav.mjs <carpeta>` (controles en PC, tableta y celular).
- Textos: src/web/locales/ (cómo cambiarlos o agregar un idioma: architecture/). Fichas y cómics: editar research/domains/, ejecutar `npm run research` en src/web/, traducir lo que pida y cerrar con `npm run i18n:lock`.
- Páginas por zona: la variable `BW_FECHA=AAAA-MM-DD` hace que `npm run build` las genere como si fuera ese día. Registro de carga: abrir `?logs=1`.
- El usuario pidió no recibir preguntas, revisar cada mejora con capturas y usar subagentes económicos.
