# STATUS — Battleworld

**Actualizado:** 2026/12/28 (Lima)

## Objetivo actual
Mapa interactivo 3D de Battleworld: 41 dominios más Knowhere, con aperturas mensuales hasta el 17 de diciembre de 2027.

## Última sesión
2026/12/28, 05: personajes esculpidos de nuevo y publicados (D-0015) — ver STATUS/sessions/2026-12-28-05-sculpted-cast.md

## Publicación
- Repositorio: https://github.com/bypabloc/battleworld (público, cuenta bypabloc, rama main; D-0011).
- En línea: https://battleworld.the-full-stack.com/ (Worker `battleworld`, solo archivos estáticos). Incluye los personajes esculpidos.
- Para actualizar: `& "C:\Program Files\Git\bin\bash.exe" scripts/deploy.sh` en src/web/ (`npm run deploy` falla si `bash` abre WSL, T-006); después, `node tests/live.mjs <url> <captura>`.
- No tocar board.the-full-stack.com ni otro recurso de Cloudflare (D-0008).

## En progreso
- (nada)

## Siguiente paso
1. Probar en celulares reales: los personajes nuevos ya están en línea (T-003).
2. Revisar de cerca los 30 elencos que faltan (T-009).

## Bloqueos
- Ninguno.
