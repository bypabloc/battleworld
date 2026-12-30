# Sesión 22 - 2026/12/30

**Objetivo:** construir las tres fases del spec de carga en celulares y páginas por zona, y escribir el spec de shaders.

## Hecho (rama `phone-loading-and-zone-pages`, sin publicar)
- Fase 1 (commit 40f1a29): registro de carga con botón «Copiar logs», solo con la cookie `bw_logs` (`?logs=1` la activa, `?logs=0` la quita).
- Fase 2 (commit 6884b78): la escenografía se construye en segundo plano. Con celular simulado (procesador 4 veces más lento, mediana de 5), el mapa queda listo en 15.0 s en lugar de 31.3 s y la pausa inicial más larga baja de 21.2 a 2.4 s.
- Fase 3 (commit 75a5441): 126 páginas de zona, 3 listas, 404, sitemap y datos para compartir. La página abierta más pesada ocupa 113.5 KB.
- Spec de shaders escrito, por aprobar (commit fc5c0cd en main local).
- 61 de 61 pruebas pasan; capturas revisadas en 390 y 1440 px.

## Archivos tocados
- src/web/, docs/specs/, TODO/, STATUS/

## Decisiones
- Ninguna nueva.

## Quedó abierto
- T-060: publicar, con permiso del usuario.
- Al terminar los edificios queda una pausa de unos 1.9 s en el celular simulado, y una de 5 cargas tuvo una pausa inicial de 3.2 s.
- El botón «Copiar logs» tapa parte del título a 1440 px y del globo a 360 px; solo lo ve quien activa la cookie.
- Sin comprobar: un celular real (T-003), y los encabezados y la página 404 en Cloudflare.