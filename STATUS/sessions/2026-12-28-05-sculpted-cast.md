# Sesión 05 - 2026/12/28

**Objetivo:** que los personajes dejen de parecer juguetes, con las técnicas de la guía de 13 puntos, sin tocar el planeta ni los monumentos. Primero en local y, con el visto bueno del usuario, publicado.

## Hecho
- Figuras nuevas esculpidas por código (anatomía, rostro, manos, pliegues, armaduras por placas) en lugar de piezas simples unidas.
- Sombreador propio de personajes: piel con dispersión de luz, ojos, cabello con brillo por hebra, tela, cuero, metal con desgaste y oclusión en pliegues.
- El esculpido corre en segundo plano (workers) al acercarse la cámara: versión ligera y, en calidad alta, versión fina del dominio enfocado.
- No aplican a personajes: olas, cáusticas, reflexión planar y niebla volumétrica.
- Medido en la PC del usuario: elenco completo en 0,9 a 2,0 s y versión fina en 2,1 a 3,9 s (dominios 19, 22 y 30). Modo celular emulado: 1,4 a 2,0 s, con 91 000 a 111 000 triángulos por elenco. No equivale a un celular real.
- Revisión visual de cerca en 12 dominios; no se revisaron los 42.
- Verificación: 11 de 12 pruebas pasaron; la de movimiento reducido no esperaba a que llegaran las figuras, se corrigió y pasó al repetir las 3 del elenco.
- Tras la aprobación del usuario: 12 de 12 pruebas, commit, push a main y publicación; el elenco de Doomstadt carga en el sitio en línea.

## Archivos tocados
- src/web/, DECISIONS/, STATUS/, TODO/

## Decisiones
- D-0014, D-0015

## Quedó abierto
- T-001, T-003, T-004, T-006, T-007, T-009
- Los celulares reales siguen sin probarse con los personajes ya publicados.
