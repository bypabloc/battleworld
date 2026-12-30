# Fase 3: páginas por zona (T-054)

## Direcciones
| Dirección | Contenido |
|---|---|
| `/` | El mapa, como hoy. `#/weirdworld` sigue abriendo la zona dentro del mapa |
| `/es/` | Lista de las 42 zonas por mes |
| `/es/weirdworld/` | Página de la zona |

El generador repite la lista y las 42 páginas por cada idioma que el sitio tenga al construirse; el primer tramo de la dirección es el idioma. Este spec no agrega ni cambia idiomas. El plan gratuito de Cloudflare admite 20,000 archivos y servirlos no tiene costo.

## Qué muestra cada página
| | Sellada | Abierta |
|---|---|---|
| Nombre | Sí | Sí |
| Fecha de apertura | Sí | Sí |
| Origen, resumen, historia, personajes, lugares, qué leer, dudas y fuentes | No | Sí |
| Zonas vecinas | No | Sí |
| Texto sobre la película | No | No; un aviso dice que está en el mapa, donde la persona elige si quiere spoilers |
| Botones | «Romper el sello» y «Ver en el mapa» | «Ver en el mapa» |
| Buscadores | `noindex` y fuera del sitemap | Indexable |

Todas llevan un enlace a la lista, enlaces a los otros idiomas si los hay, y el aviso de que es un proyecto de fans sin relación con Marvel ni Disney.

## Cuándo se abre
1. **Al publicar:** si la fecha ya llegó, el texto va dentro del HTML.
2. **En el navegador:** si la página se publicó sellada, un script pequeño abre el contenido cuando la fecha ya llegó, cuando la zona está en `bw:broken` o cuando `bw:all` está activo.
3. **Al romper el sello en la página:** se guarda en `bw:broken`, la misma clave del mapa. La zona aparece abierta en ambos lados.

El texto sellado se guarda en `/zone-text/<idioma>/<zona>.txt` y se pide solo al abrir. Eso evita mostrarlo sin querer; no lo hace secreto. Los buscadores solo ven abierta una zona después de volver a publicar, por eso hay que publicar el día 1 de cada mes (T-055).

## Pasos
1. **3.1 Separar la ficha del 3D.** Mover `neighborsOf` a `src/data/`. Sacar de `sheet.ts` y `reading.ts` las funciones que arman el texto a un módulo que no use `document` ni three.js. El mapa y las páginas usan las mismas. Los textos salen de la misma fuente que usa el mapa; no se copian.
2. **3.2 Plantilla.** Crear `zone.html` como segunda entrada de Vite, con su hoja de estilos y su script. En `vite.config.ts`, cambiar `base` a `'/'`.
3. **3.3 Generador.** Crear `src/pages.ts`, compilado con `vite build --ssr`. Lee los textos, la plantilla ya compilada y el calendario, y escribe en `dist/` las páginas, las listas y los `.txt`. Después borra la plantilla. `npm run build` queda así: tipos, sitio, páginas.
4. **3.4 Fecha de publicación.** El generador usa la fecha del día y acepta otra para pruebas, igual que `?fecha=` en el mapa.
5. **3.5 Script de apertura.** Aplica las reglas de «Cuándo se abre». Sin three.js.
6. **3.6 Datos para compartir y buscar, en cada página:**
   - título y descripción propios; en las selladas, solo nombre y fecha;
   - `og:title`, `og:description`, `og:url`, `og:image` y `og:locale`;
   - `canonical` hacia sí misma;
   - si hay más de un idioma, `hreflang` hacia cada versión, incluida ella misma, y `x-default` hacia el español.
7. **3.7 Imagen para compartir.** Una captura propia del planeta de 1200 × 630, sin arte de Marvel (D-0006).
8. **3.8 `sitemap.xml` y `robots.txt`.** El sitemap incluye la portada, las listas y solo las zonas abiertas. `robots.txt` no bloquea las selladas, porque Google necesita leerlas para ver su `noindex`.
9. **3.9 Cloudflare.** En `_headers`, `X-Robots-Tag: noindex` para `/zone-text/*` y `/details/*`. En `wrangler.jsonc`, `not_found_handling: "404-page"` y una `404.html` con enlaces al mapa y a las listas. `html_handling` queda en su valor normal, que ya sirve `/es/weirdworld/`.
10. **3.10 Enlaces desde el mapa.** Agregar «Página de esta zona» en la ficha y la lista de zonas en «Acerca de».
11. **3.11 Portada.** No cambia, salvo por los enlaces nuevos y los datos para compartir. No agregarle un `canonical` fijo.

## Listo cuando
- [ ] `npm run build` genera 42 páginas y una lista por idioma, y se detiene si falta un texto.
- [ ] Ninguna página sellada contiene texto de su ficha. Una prueba compara el HTML con los textos de la ficha.
- [ ] Con fecha 2026/12/30 están abiertas solo las zonas 19, 15, 1 y 5; con 2027/01/01, también 22, 29 y 30.
- [ ] Una página publicada sellada se abre sola cuando llega la fecha.
- [ ] Romper el sello en la página lo abre en el mapa, y al revés.
- [ ] Sin JavaScript, las zonas abiertas se leen completas.
- [ ] La página pesa menos de 150 KB sin contar la imagen para compartir y no descarga three.js.
- [ ] Los enlaces `#/zona` existentes siguen funcionando.
- [ ] No hay errores de la política de seguridad en la vista previa.
- [ ] Hay capturas de una sellada y una abierta en 390 px y 1440 px.

## Después de publicar, con permiso
- Revisar la vista previa de un enlace en WhatsApp.
- Decidir si se registra el sitio en Google Search Console; lo hace el usuario.
- Cada día 1: publicar y comprobar que las zonas nuevas entraron en el sitemap.

## Notas técnicas por comprobar al construir
- Que `vite build --ssr` compile los módulos compartidos sin arrastrar `scene/`.
- Que `deploy.sh`, que conserva archivos de la versión anterior, siga funcionando con las carpetas nuevas.
