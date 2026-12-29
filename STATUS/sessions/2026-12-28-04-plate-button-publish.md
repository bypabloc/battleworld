# Sesión 04 — 2026/12/28

**Objetivo:** dar al botón «Acerca de» el aspecto de un dominio sellado y publicar el sitio.

## Hecho
- Botón como placa de porcelana con borde de oro irregular.
- Prueba intermitente de movimiento reducido corregida: esperaba menos de un cuadro después del salto de cámara.
- Sitio publicado y comprobado en Chrome, con los cinco enlaces en línea.
- Hallazgo: `npm run deploy` falla si `bash` abre WSL, porque la credencial no llega al Node de Windows. Con Git Bash funciona.
- Verificación: 12 de 12 pruebas en local.

## Archivos tocados
- src/web/, DECISIONS/, STATUS/, TODO/

## Decisiones
- D-0013

## Quedó abierto
- T-001, T-003, T-004, T-006, T-007