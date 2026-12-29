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
| `npm run build` | Revisa los tipos y genera `dist/` |
| `npm run preview` | Sirve `dist/` en http://localhost:4173 |
| `npm run test:e2e` | Pruebas con Playwright (requiere un `build` previo) |
| `npm run research` | Copia las fichas de `research/domains/` al sitio |

Con `?fecha=2027-06-15` en la URL se ve el mapa como estará ese día.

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
