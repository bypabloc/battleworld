# Sesión 20 - 2026/12/30

**Objetivo:** ofrecer el sitio en español, inglés y portugués, con los textos centralizados.

## Hecho (publicado, commit 2a17195, versión e6f77e59)
- i18next con todos los textos en src/web/locales/, una carpeta por idioma. El código solo guarda claves y códigos internos.
- Traducidas la interfaz, los resúmenes de los 42 lugares y las 42 fichas largas, en inglés y portugués de Brasil.
- Selector de idioma en la entrada y siempre visible en la barra de botones, con un menú propio que también se maneja con teclado. El primer idioma sale del navegador; también sirve `?lang=en`. Cambiarlo no recarga el mapa.
- `npm run research` se detiene si falta una traducción o si el español cambió después de traducir; `npm run i18n:lock` acepta las traducciones.
- En los textos de cine se quitaron las comillas en inglés y portugués: son traducciones nuestras, no frases literales de la película.
- Pruebas: 30 de 31 en la pasada completa. La restante («la respuesta antes de entrar se recuerda») pasó 2 de 2 al repetirla sola; causa del fallo sin identificar.
- Revisadas capturas de los tres idiomas en PC y celular simulado.

## Archivos tocados
- src/web/, architecture/, README.md, DECISIONS/, TODO/, STATUS/

## Decisiones
- D-0039 y D-0040

## Quedó abierto
- Cloudflare agrega un script de estadísticas (static.cloudflareinsights.com) que la política de seguridad del sitio bloquea; el mapa funciona igual.
- T-049: ninguna persona nativa ha revisado las traducciones.
- AGENTS.md aún dice «Spanish-language website»; cambiarlo solo si el usuario lo pide.
