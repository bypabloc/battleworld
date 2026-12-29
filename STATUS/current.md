# STATUS - Battleworld

**Actualizado:** 2026/12/29 (Lima)

## Objetivo ahora
Probar el sitio publicado en un teléfono real (T-003).

## Última sesión
2026/12/29: publicados los objetos esculpidos, Knowhere y los cómics por zona. [Sesión 08](sessions/2026-12-29-08-publish-comics.md).

## En progreso
Nada a medias.

## Siguiente paso
1. Prueba en un teléfono real (T-003): ahora se dibujan hasta 3,4 millones de triángulos por cuadro.
2. Corregir el botón cortado de la barra (T-014).
3. Confirmar créditos de cómics (T-012) y detallar 8, 27 y 36 (T-013).

## Bloqueos
Ninguno por código. T-003 necesita un teléfono real.

## Publicación
- Repositorio: https://github.com/bypabloc/battleworld (público, rama main; D-0011).
- En línea: https://battleworld.the-full-stack.com/ (Worker `battleworld`, solo archivos estáticos), versión 3ebad2f2, commit 550f23b.
- Para actualizar, primero commit y push (las fichas muestran el commit) y luego, en src/web/: `& "C:\Program Files\Git\bin\bash.exe" scripts/deploy.sh`; después, `node tests/live.mjs <url> <captura>`.
- No tocar otro recurso de Cloudflare (D-0008). El planeta no cambia (D-0019).

## Notas de trabajo
- Pruebas: `npx playwright test` en src/web/ con `CHROMIUM_PATH` definido.
- Vista local: `npx vite preview --port 4173` en src/web/.
- Capturas: `node tests/capture-domains.mjs near <carpeta> [n,n]`, `node tests/capture-moon.mjs <carpeta>` y `node tests/lineup.mjs <carpeta> <n,n|all>`.
- Cómics: editar `comics.json` en research/domains/ y ejecutar `npm run research` en src/web/.
- El usuario pidió no recibir preguntas, revisar cada mejora con capturas y usar subagentes económicos.
