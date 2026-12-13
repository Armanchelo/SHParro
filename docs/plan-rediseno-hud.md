# Plan: rediseño "instrumento de precisión"

Estado: **terminado** (12-dic-2026; aprobado el 10-dic-2026).

Rama: `rediseno-hud`, con un commit por fase. Al terminar cada fase, su texto se cambia por una nota corta de lo hecho.

## Progreso (para retomar)

Se actualiza tras cada paso. Lo marcado `[x]` ya está en disco; lo que no tiene commit se ve con `git status`.

- [x] Fase 1: tokens y tipografía (ver nota en Fases)
- [x] Fase 2 · [x] Fase 3 · [x] Fase 4 · [x] Fase 5 · [x] Fase 6 · [x] Fase 7

Las 7 fases están hechas. Quedan solo las pruebas manuales de `../PENDING.md`.

## Objetivo

Darle a SHParro una identidad visual propia, técnica y futurista, sin perder legibilidad en campo. Toma la estructura de las referencias editoriales (Landpage 1 y 2: celdas con líneas de 1 px, esquinas rectas, letra ancha) y los detalles HUD de las de transmisión (UI 1 y 3: retículas, escalas con marcas, rótulos técnicos). Las referencias están en `../References/`.

El cambio es visual: no se toca la lógica de ninguna herramienta.

## Decisiones tomadas

| Tema | Decisión |
|---|---|
| Acento | **Cian puro** (oscuro `#22d3ee`, claro `#0e7490`; elegido sobre el cian hielo), único. Los colores de estado (éxito, advertencia, peligro) se conservan con su significado. |
| Temas | **Oscuro por defecto** para quien no haya elegido tema. Claro con estética de plano técnico. "Auto" sigue disponible y sigue al sistema. |
| Intensidad HUD | **Estructura + detalles útiles**: líneas finas, esquinas rectas y rótulos en mayúsculas; retícula en el mapa, esquinas en escuadra en lo activo y escalas con marcas. Ningún adorno sin función ni datos decorativos. |
| Tipografía | **Michroma** (letra ancha geométrica, licencia OFL; elegida sobre Orbitron), en woff2 incluido en el repo, solo para títulos y valores fijos. El texto y las tablas siguen con `--font-sans`. Las lecturas que cambian en vivo (coordenadas bajo el cursor, elevación al pasar el mouse, tracker del perfil) siguen en `--font-mono` con `tabular-nums`, para que no bailen. |
| Esquinas | **Rectas, con radio de 2 a 4 px.** |
| Movimiento | **Sutil**: transiciones cortas, brillo cian tenue en el foco y en lo activo, sin animaciones en reposo. Se respeta `prefers-reduced-motion`. |
| Fondo oscuro | **Carbón azulado liso** (del orden de `#0a0e13`), sin cuadrícula de fondo. |
| Mapa base de ArMAPS | **Según el tema**: Esri gris oscuro o gris claro mientras el usuario no haya elegido uno. Si lo eligió (`shparro.armaps.basemap`), se respeta. |
| Marca | **Logotipo nuevo**: "SHPARRO" en Michroma con una **brújula** (aguja norte llena, sur hueca y marcas este-oeste), elegida sobre la retícula y el vértice geodésico. El favicon va a juego. |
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

### Fase 1: tokens y tipografía ✔

Hecha. `tokens.css` reescrito: paletas oscura (predeterminada) y clara con cian puro, radios de 2 a 4 px, sombras mínimas, `--glow`, `--hairline`, rótulos técnicos (`--label-*`) y `--good`/`--fair`/`--bad` globales (Cielo GNSS ya no los define y sus rellenos usan `color-mix`). Michroma en `assets/fonts/` con su OFL; títulos y marca a peso 400, sin tracking negativo ni negritas falsas. `boot.js` y `core/theme.js` usan oscuro cuando no hay preferencia guardada. `tests/contrast.test.js` verifica AA en los dos temas. Valores en la guía. La cifra grande del DOP de Cielo GNSS pasó a `--font-mono` por cambiar con el deslizador.

### Fase 2: componentes compartidos ✔

Hecha, en `components.css`. Tarjetas con línea de 1 px, sin sombra y con título en rótulo técnico. Primario cian (con `--glow` al pasar el mouse) y secundarios con contorno. Pestañas con relleno cian y subrayado. Tablas, métricas, barra de herramientas y `.sp-eyebrow` con los tokens `--label-*`. Avisos con barra de estado y resultado con borde cian. Insignias, conteos y pasos con esquinas rectas. Componente nuevo `.sp-corners`, documentado en la guía y el catálogo. `base.css` no necesitó cambios: el foco ya sale de `--focus-ring`. Revisado en las 7 herramientas con `sp-*`, en los dos temas, a 1280 y 390 px, sin desbordes.

### Fase 3: shell, portada y marca

Hecha, en `shell.css` e `index.html`. Brújula en línea (SVG inline con `currentColor`) en la barra lateral y en `assets/favicon.svg` sobre fondo carbón. "SHPARRO" en mayúsculas espaciadas. Rótulos de grupo y de sección con `--label-*`. Elemento activo de la barra lateral y de la paleta con barra cian de 2 px. Icono de la barra superior y de las tarjetas con borde cian tenue. Portada en celdas con filete de 1 px (cada celda lleva `box-shadow: 0 0 0 1px` y la cuadrícula `gap: 1px`, así las sombras vecinas forman una sola línea y los huecos de la última fila quedan limpios); nombre en Michroma; al pasar el mouse, fondo `surface-2` y raya cian arriba. Título de portada en Michroma 400. El cajón móvil hereda el estilo de la barra lateral. Revisado en los dos temas a 1280 y 390 px, con paleta y cajón abiertos, sin desbordes.

### Fase 4: ArMAPS

Hecha, en `main.js`, `draw.js` y `armaps.css`. Sin `shparro.armaps.basemap` guardado, el mapa base es el gris oscuro o claro de Esri según el tema, sigue los cambios de tema en vivo y no se guarda; elegir uno en el menú lo guarda y deja de seguir al tema. Trazo y archivos por omisión en cian (`#22d3ee`) en lugar del índigo viejo. Rótulos de grupo, leyenda, tarjetas de Medir y Perfil y estadísticas del perfil con rótulo técnico; distancia y estadísticas en mono tabular. Coordenadas con el CRS como rótulo a la izquierda y esquinas rectas. Cursor de retícula cian con halo oscuro al medir o trazar. El perfil ya tenía rejilla mayor/menor, terreno en `--accent` y PI rayados: solo cambió la tipografía. Sobre el gris oscuro se leen carreteras, localidades y agua de INEGI; las curvas del Mapa Digital v6.1 solo cargan en JARVIS (prueba manual en `../PENDING.md`). Revisado a 1280 y 390 px en los dos temas, con Medir, Perfil (CEM 15 m) y la ficha RGNA, sin desbordes.

### Fase 5: Cielo GNSS "centro de control" ✔

Hecha, en `gnss-sky.css`, `charts.js`, `globe.js`, `systems.js` e `index.html`. Sin tokens propios: paneles y barras de mando con `--glass`, borde de 1 px, `--r-*` y esquinas en escuadra cian; títulos en rótulo técnico (sans, para que quepan en 330 px), "CIELO GNSS" en Michroma; seleccionados en cian con `--text-on-accent`; ficha del satélite con `--glow`. Fondo `--bg` liso: se quitaron el degradado y las estrellas. El DOM no cambió: ya era globo al centro con columnas a los lados y, en móvil, apilado bajo el globo. Gráficas con eje x marcado (hora y 6 h), marcas en y, bisel de azimut con rótulos 30° y 60°, barras rectas y línea del PDOP en cian. Atmósfera, observador y su pulso en cian. Colores GNSS revalidados sobre `#0a0e13` sin cambios (guía, "Gráficas"). `data-theme` sigue fijo en oscuro: verificado con la shell en claro y al cambiar el tema. Bordes de control en `--border-strong` (3:1). Revisado a 1280 y 390 px con menú, ficha y tooltip, sin desbordes. Avisos, Kp pronosticado y "Desde JARVIS" solo aparecen dentro de JARVIS: prueba manual en `../PENDING.md`.

### Fase 6: resto de herramientas ✔

Hecha. Visor del CEM: lectura y leyenda con `--glass`, rótulo técnico, elevación en mono, barra con marcas en el máximo y el mínimo; el pin y el círculo de precisión toman `--accent`. Los colores de la rampa no cambiaron: son de `core/dem.js` y los comparte ArMAPS. Reporte de TRAN-ALL: hoja clara de plano técnico, con brújula, Michroma y encabezados numéricos alineados a la derecha; sus colores van fijos porque vive fuera de la app. Token nuevo `--paper` (blanco en ambos temas) para las páginas PDF del Extractor y el RPP. Notas: el contador de fotos extra usa `--glass`. `tran-all.css` y `utm-converter.css` ya no tenían colores fijos. Revisadas las seis herramientas, directo y desde la shell, a 1280 y 390 px, en claro y oscuro: sin desbordes ni errores. El visor PDF del RPP solo abre dentro de JARVIS: prueba manual en `../PENDING.md`.

### Fase 7: documentación y revisión final ✔

Hecha. Guía: principios con el lenguaje "instrumento de precisión", sección de movimiento y lista de colores fijos permitidos (tokens, tipografía, escuadras, contraste y paletas ya estaban anotados por fase). `CLAUDE.md`, `README.md` y checklist al día; las zonas de ArMAPS no cambiaron. Recorrido de portada, catálogo y las 8 herramientas (directo y desde la shell, 1280 y 390 px, claro y oscuro): sin desbordes; los únicos errores de consola son los conocidos de INEGI en ArMAPS. De ahí salieron dos arreglos: el reporte de TRAN-ALL recortaba Estado y Observaciones al imprimir (ahora hoja horizontal, completo), y el punto de ubicación del CEM y de ArMAPS sigue el cambio de tema. Lo que falta probar dentro de JARVIS y en el teléfono está en `../PENDING.md`.

## Riesgos

- **El tema claro puede perder identidad**, porque las referencias son oscuras. Mitigación: en claro, la identidad viene de la estructura (líneas, rótulos, letra ancha), no del brillo.
- **La letra ancha ocupa mucho espacio horizontal.** Solo se usa en títulos cortos y cifras; los nombres largos de herramientas se revisan a 390 px.
- **Las herramientas con CSS propio grande** (ArMAPS con 639 líneas, Cielo GNSS con 418) son las que más tiempo toman. Por eso tienen fase propia.
