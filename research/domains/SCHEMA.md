# Formato de cada dominio

Cada carpeta `research/domains/<slug>/` contiene:

- `README.md`: informe en español (qué es, universo de origen, geografía y lugares, gobierno, personajes, trama de 2015 paso a paso, cómics, qué pasó después, relación con el UCM, aspecto visual, dudas, fuentes).
- `domain.json`: los mismos datos para la aplicación.
- `images/`: imágenes y capturas de referencia. `images/README.md` indica por archivo: qué muestra, URL de origen, autor o editorial y fecha de descarga.

Las imágenes son de Marvel y sus autores: sirven solo como referencia de investigación local y no se publican con la aplicación.

```json
{
  "n": 1, "slug": "greenland", "name": "Greenland",
  "origin": { "universe": "Tierra-71612 | null", "work": "Planet Hulk", "year": "2006-2007", "text": "2-3 frases sobre la saga original y qué cambió en 2015" },
  "places": [{ "name": "", "text": "1 frase" }],
  "people": [{ "name": "", "role": "qué papel cumple aquí, 1 frase corta" }],
  "timeline": [{ "title": "3-6 palabras", "text": "1-2 frases" }],
  "comics": [{ "title": "", "issues": "#1-5", "writer": "", "artist": "", "date": "2015-05", "url": "" }],
  "links": [{ "to": 19, "text": "cómo se relaciona con ese dominio" }],
  "aftermath": "qué queda del dominio tras Secret Wars, o null",
  "visual": ["rasgo visual concreto: arquitectura, paisaje, colores, criaturas"],
  "claims": [{ "text": "", "status": "verificado | tercero | por confirmar", "url": "" }],
  "sources": [{ "title": "", "url": "" }]
}
```
