# STATUS - Battleworld

**Actualizado:** 2026/12/29 (Lima)

## Objetivo ahora
Que el usuario revise en local los objetos esculpidos, Knowhere y los cómics por zona, y decida si se publica (T-011).

## Última sesión
2026/12/29: objetos principales esculpidos, Knowhere, destellos de 2 s y cómics por zona. [Sesión 07](sessions/2026-12-29-07-carved-landmarks-comics.md).

## En progreso
Nada a medias. Todo lo de la sesión 07 está sin commit y sin publicar.

## Siguiente paso
1. Commit y publicación cuando el usuario lo pida (T-011). Guardar primero y compilar después, para que las fichas muestren el commit.
2. Prueba en un teléfono real (T-003): ahora se dibujan hasta 3,4 millones de triángulos por cuadro.
3. Confirmar créditos de cómics (T-012) y detallar 8, 27 y 36 (T-013).

## Bloqueos
Ninguno por código. T-003 necesita un teléfono real.

## Publicación
- Repositorio: https://github.com/bypabloc/battleworld (público, rama main; D-0011).
- En línea: https://battleworld.the-full-stack.com/ (Worker `battleworld`, solo archivos estáticos), versión aec1c0e8, commit 0bb1891.
- Para actualizar, en src/web/: `& "C:\Program Files\Git\bin\bash.exe" scripts/deploy.sh`; después, `node tests/live.mjs <url> <captura>`.
- No tocar otro recurso de Cloudflare (D-0008). El planeta no cambia (D-0019).

## Notas de trabajo
- Pruebas: `npx playwright test` en src/web/ con `CHROMIUM_PATH` definido.
- Vista local: `npx vite preview --port 4173` en src/web/.
- Capturas: `node tests/capture-domains.mjs near <carpeta> [n,n]`, `node tests/capture-moon.mjs <carpeta>` y `node tests/lineup.mjs <carpeta> <n,n|all>`.
- Cómics: editar `comics.json` en research/domains/ y ejecutar `npm run research` en src/web/.
- El usuario pidió no recibir preguntas, revisar cada mejora con capturas y usar subagentes económicos.
