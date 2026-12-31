# Sesión 25 - 2026/12/30

**Objetivo:** poder ver en Cloudflare las visitas al sitio.

## Hecho (sin publicar)
- La política de seguridad del sitio bloqueaba el script de medición que Cloudflare ya inserta. Ahora lo permite.
- Comprobado con las páginas en línea y la política nueva simulada en el navegador: el script carga y envía el dato a battleworld.the-full-stack.com, sin errores. Con la política actual no carga.
- El mismo identificador de medición aparece en the-full-stack.com, board y battleworld; el cambio solo toca battleworld.
- Pruebas de páginas: 15 de 16. Falla a ratos «#/slug links still open the zone on the map»: 2 de 3 veces, igual con el cambio que sin él.

## Archivos tocados
- src/web/, DECISIONS/, TODO/, STATUS/

## Decisiones
- D-0056

## Quedó abierto
- T-067: el usuario une la rama web-analytics a main y publica.
