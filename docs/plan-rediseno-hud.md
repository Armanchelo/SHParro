# Plan: rediseño "instrumento de precisión"

Estado: **aprobado, en curso** (10-dic-2026).

Rama: `rediseno-hud`, con un commit por fase. Al terminar cada fase, su texto se cambia por una nota corta de lo hecho.

## Progreso (para retomar)

Se actualiza tras cada paso. Lo marcado `[x]` ya está en disco; lo que no tiene commit se ve con `git status`.

- [ ] Fase 1: tokens y tipografía
  - [ ] Script de contraste (`tests/contrast.test.js`)
  - [ ] Opciones de cian validadas en los dos temas
  - [ ] Comparación de fuentes en el catálogo
  - [ ] **Alto: el dueño elige fuente y cian**
  - [ ] `tokens.css` reescrito, tokens de estado globales, oscuro por defecto
  - [ ] Commit de la fase 1
- [ ] Fase 2 · [ ] Fase 3 · [ ] Fase 4 · [ ] Fase 5 · [ ] Fase 6 · [ ] Fase 7

Siguiente paso: script de contraste.

## Objetivo

Darle a SHParro una identidad visual propia, técnica y futurista, sin perder legibilidad en campo. Toma la estructura de las referencias editoriales (Landpage 1 y 2: celdas con líneas de 1 px, esquinas rectas, letra ancha) y los detalles HUD de las de transmisión (UI 1 y 3: retículas, escalas con marcas, rótulos técnicos). Las referencias están en `../References/`.

El cambio es visual: no se toca la lógica de ninguna herramienta.

## Decisiones tomadas

| Tema | Decisión |
|---|---|
| Acento | **Cian**, único. Los colores de estado (éxito, advertencia, peligro) se conservan con su significado. |
| Temas | **Oscuro por defecto** para quien no haya elegido tema. Claro con estética de plano técnico. "Auto" sigue disponible y sigue al sistema. |
| Intensidad HUD | **Estructura + detalles útiles**: líneas finas, esquinas rectas y rótulos en mayúsculas; retícula en el mapa, esquinas en escuadra en lo activo y escalas con marcas. Ningún adorno sin función ni datos decorativos. |
| Tipografía | **Letra ancha geométrica** (Michroma u Orbitron, licencia OFL), en woff2 incluido en el repo, solo para títulos y valores fijos. El texto y las tablas siguen con `--font-sans`. Las lecturas que cambian en vivo (coordenadas bajo el cursor, elevación al pasar el mouse, tracker del perfil) siguen en `--font-mono` con `tabular-nums`, para que no bailen. |
| Esquinas | **Rectas, con radio de 2 a 4 px.** |
| Movimiento | **Sutil**: transiciones cortas, brillo cian tenue en el foco y en lo activo, sin animaciones en reposo. Se respeta `prefers-reduced-motion`. |
| Fondo oscuro | **Carbón azulado liso** (del orden de `#0a0e13`), sin cuadrícula de fondo. |
| Mapa base de ArMAPS | **Según el tema**: Esri gris oscuro o gris claro mientras el usuario no haya elegido uno. Si lo eligió (`shparro.armaps.basemap`), se respeta. |
| Marca | **Logotipo nuevo**: "SHPARRO" con la letra ancha y un símbolo sencillo (retícula o brújula). El favicon va a juego. |
| Cielo GNSS | Pasa a **"centro de control"** (referencias Sky GNSS): globo protagonista, paneles alrededor y el mismo sistema de tokens. |
| Alcance | Todo SHParro, por fases. **JARVIS no entra**; si el resultado gusta, se anota en `../PENDING.md`. |

## Reglas que no cambian

- **Contraste AA** (4.5:1 para texto, 3:1 para bordes de controles y foco) en los dos temas. En claro, el cian como texto necesita un tono oscuro (del orden de `#0b6e80`); el cian brillante solo va en rellenos y en el tema oscuro.
- **Categorías nunca solo por color.** Hay que verificar que el cian no se confunda con el azul de GPS (`#338ced`) en Cielo GNSS. Si se parecen, se ajusta el acento o el color de GPS y se anota en la guía.
- **Legible a 390 px** y bajo el sol (tema claro).
- **Sin dependencias nuevas** salvo los archivos de la fuente.

## Puntos de decisión del dueño

Aprobar el plan no aprueba estas elecciones de gusto. En cada una me detengo y tú eliges:

1. **Fuente** (fin de la fase 1): Michroma contra Orbitron en el catálogo, con títulos, cifras de `.sp-metric--hero` y "SHPARRO", a 1280 y 390 px.
2. **Tono de cian** (fin de la fase 1): dos o tres opciones aplicadas al catálogo en los dos temas, todas ya validadas en contraste.
3. **Logotipo** (fase 3): dos o tres propuestas del símbolo antes de reemplazar la marca y el favicon.

## Fases

### Fase 1: tokens y tipografía

- Preparar en el catálogo la comparación de Michroma y Orbitron (punto de decisión 1). Con la elegida, descargar el woff2 a `assets/fonts/` con su licencia OFL y declararla con `@font-face` y `font-display: swap`.
- Validar con `/dataviz` las opciones de cian y los colores de estado sobre los fondos nuevos de los dos temas (punto de decisión 2), porque es una paleta nueva.
- Reescribir `tokens.css`:
  - Paletas oscura (por defecto) y clara con el acento cian.
  - Radios de 2 a 4 px.
  - Sombras mínimas y un token de brillo (`--glow`) para foco y activo.
  - Tokens de línea fina (`--hairline`).
  - Rótulos técnicos: mayúsculas, `letter-spacing` y tamaño.
  - `--font-display` apunta a la fuente nueva.
- Pasar `--good`, `--fair`, `--bad` y `--hairline` de `gnss-sky.css` a `tokens.css`, para que las gráficas de todas las herramientas usen los mismos.
- Cambiar el tema por defecto a oscuro en `boot.js` y `core/theme.js`, sin pisar una preferencia guardada.
- Verificar el contraste AA de cada par texto-fondo con un script, y anotar los valores en la guía.

### Fase 2: componentes compartidos

- `components.css` y `base.css`:
  - Tarjetas con borde de 1 px y sin sombra; encabezado con rótulo técnico.
  - Botones: el primario relleno en cian; los secundarios con contorno, como "Discover" de Landpage 2.
  - Pestañas y controles segmentados con subrayado o relleno cian.
  - Campos con borde fino y foco con brillo.
  - Tablas con líneas finas y encabezado en rótulo técnico.
  - Avisos, insignias y estados con los colores de estado nuevos.
- Componente nuevo: **esquinas en escuadra** (`.sp-corners`, con pseudoelementos) para el elemento activo o seleccionado. Se documenta en la guía y en el catálogo.
- Actualizar `docs/componentes.html` y revisar cada sección en los dos temas.

### Fase 3: shell, portada y marca

- Logotipo nuevo en SVG (símbolo + "SHPARRO") y favicon a juego.
- Barra lateral y barra superior con líneas finas y rótulos técnicos.
- Portada en cuadrícula de celdas, como Landpage 2: cada herramienta en una celda con icono, nombre en letra ancha, descripción y estado. Las celdas se separan con bordes de 1 px.
- Paleta `Ctrl K` y cajón móvil con el mismo estilo.

### Fase 4: ArMAPS

- Mapa base según el tema, sin pisar la elección guardada.
- Revisar las capas principales de INEGI (curvas, toponimia, cuadrículas) sobre el gris oscuro de Esri. Si no se leen, te lo planteo antes de tocar la decisión del mapa base según el tema.
- Panel de capas, tarjetas de Medir y Perfil, ficha RGNA y leyenda con el nuevo estilo. `--glass` se mantiene solo sobre el mapa, más oscuro y con borde fino.
- **Retícula** como cursor del mapa mientras se mide o se traza el perfil.
- Lectura de coordenadas abajo a la derecha con estilo de instrumento: rótulo técnico y cifras mono.
- Perfil de terreno: rejilla y escalas con marcas, terreno en cian y los PI con el estilo nuevo. Se respetan las reglas de "Gráficas" de la guía.

### Fase 5: Cielo GNSS "centro de control"

- Usar los tokens globales en lugar de los propios de `gnss-sky.css`. Sigue siempre oscura.
- Globo protagonista y paneles alrededor (resumen, DOP, sistemas, clima espacial), como las referencias Sky GNSS. En móvil se apilan debajo del globo.
- Gráficas de DOP y de satélites con escalas con marcas y bandas rotuladas.
- Revalidar con `/dataviz` los colores de los sistemas GNSS sobre el fondo nuevo y contra el cian. La validación actual era sobre `#0b1020`, así que en la sección "Gráficas" de la guía hay que actualizar la línea "No hace falta volver a validarlos".

### Fase 6: resto de herramientas

- CEM, TRAN-ALL, Conversor UTM, Notas de campo, Extractor de tablas y RPP: quitar los colores fijos que queden en su CSS y ajustar sus radios y detalles propios al sistema nuevo.
- Visor del CEM: rampa hipsométrica, leyenda y lectura de elevación con el estilo de instrumento.

### Fase 7: documentación y revisión final

- `docs/design-guide.md`: lenguaje visual nuevo, tokens, tipografía, esquinas en escuadra, retícula, movimiento y contraste verificado. En "Gráficas", anotar las paletas validadas en las fases 1 y 5.
- `CLAUDE.md` (decisiones de interfaz y zonas de ArMAPS), `README.md` y `docs/checklist-regresion.md`.
- Recorrer todas las herramientas, directo y desde la shell, a 1280 y 390 px, en claro y oscuro: sin desbordamiento ni errores de consola.
- Lo que solo se puede probar en el teléfono va a `../PENDING.md` como prueba manual del dueño.

## Riesgos

- **El tema claro puede perder identidad**, porque las referencias son oscuras. Mitigación: en claro, la identidad viene de la estructura (líneas, rótulos, letra ancha), no del brillo.
- **La letra ancha ocupa mucho espacio horizontal.** Solo se usa en títulos cortos y cifras; los nombres largos de herramientas se revisan a 390 px.
- **Las herramientas con CSS propio grande** (ArMAPS con 639 líneas, Cielo GNSS con 418) son las que más tiempo toman. Por eso tienen fase propia.
