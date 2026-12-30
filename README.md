# Battleworld

Mapa interactivo en 3D de Battleworld (*Secret Wars*, 2015): los 41 dominios numerados más Knowhere. Cada mes de 2027 se abre un lote nuevo, hasta el estreno de *Avengers: Secret Wars*.

- **Sitio:** https://battleworld.the-full-stack.com/
- **Repositorio:** https://github.com/bypabloc/battleworld

Proyecto de fans, sin relación con Marvel ni Disney. Los nombres y personajes pertenecen a sus dueños. La geometría, las texturas y los monumentos son originales y se generan por código.

## Usarlo en local

```bash
cd src/web
npm install
npm run dev
```

| Comando | Qué hace |
|---|---|
| `npm run build` | Revisa los tipos y genera `dist/`, con las páginas por zona |
| `npm run preview` | Sirve `dist/` en http://localhost:4173 |
| `npm run test:e2e` | Pruebas con Playwright (requiere un `build` previo) |
| `npm run research` | Lleva las fichas de `research/domains/` al sitio en cada idioma; se detiene si falta una traducción o quedó vieja |
| `npm run i18n:lock` | Acepta las traducciones actuales como revisadas |

Con `?fecha=2027-06-15` en la URL se ve el mapa como estará ese día, y con `?lang=en`, en ese idioma (`es`, `en` o `pt`). Los textos están en [src/web/locales/](src/web/locales/).

## Carpetas

| Carpeta | Contenido |
|---|---|
| [src/web/](src/web/) | La aplicación: Vite, TypeScript y three.js |
| [research/](research/README.md) | Investigación por dominio, geografía y cine, con fuentes |
| [product/](product/README.md) | Alcance y especificaciones |
| [architecture/](architecture/README.md) | Diseño técnico |
| [STATUS/](STATUS/README.md), [TODO/](TODO/README.md), [DECISIONS/](DECISIONS/README.md) | Estado, tareas y decisiones |

Las imágenes de referencia de los cómics no se incluyen en el repositorio porque no son nuestras.

## Apoyar y seguir

- [Ko-fi](https://ko-fi.com/bypabloc)
- [Buy Me a Coffee](https://buymeacoffee.com/bypablo)
- [Instagram](https://www.instagram.com/bypabloc/)
- [GitHub](https://github.com/bypabloc)

Hecho por Pablo Contreras.
