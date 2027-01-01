# Guía de diseño de SHParro

Fuente canónica para diseñar, implementar y revisar cualquier pantalla de SHParro: la shell y todas las herramientas.

## Antes de cambiar la interfaz

1. Lee esta guía y abre el [catálogo de componentes](components.html).
2. Usa un componente `sp-*` existente. Si ninguno sirve, revisa la regla para crear componentes (sección 4).
3. Escribe sólo layout en la hoja de la herramienta (`tools/<id>/<id>.css`); nunca colores ni tamaños sueltos.
4. Valida la herramienta abierta directamente y dentro de la shell, a 1280 px y a 390 px.
5. Repasa la [checklist de regresión](regression-checklist.md) de la herramienta que tocaste.

## 1. Principios

SHParro es una herramienta técnica, clara y tranquila: precisa sin parecer industrial.

- **Comprensión:** se entiende qué se ve, qué está activo y qué pasará después.
- **Continuidad:** las herramientas conservan su estado; la navegación no obliga a empezar de nuevo.
- **Eficiencia:** la acción principal está cerca del dato que la habilita.
- **Confianza:** estados y errores siempre con texto o icono, nunca sólo con color.
- **Calma:** movimiento sólo para orientar; contraste antes que decoración.

Comparte aspecto con JARVIS y Mary: cian sobre casi negro, líneas finas y aire de instrumento de medición. Hay un solo tema, oscuro. El contenido se separa con espacio y una línea fina, no con cajas; el marco es para lo que flota o tiene fondo propio (mapas, planos, tablas). Los rótulos van en minúscula normal, sin versalitas ni letras espaciadas. Las figuras decorativas son sólo de la portada.

## 2. Arquitectura de estilos

Cada página carga, en este orden:

| Archivo | Contenido |
|---|---|
| `assets/js/boot.js` | Script bloqueante: marca `html[data-embedded]` si la página está en el iframe de la shell. |
| `assets/css/tokens.css` | Todos los valores: color, tipografía, espaciado, radios, sombras, capas y movimiento. |
| `assets/css/base.css` | Reset, tipografía base, foco visible, `[hidden]`, scrollbars y `prefers-reduced-motion`. |
| `assets/css/components.css` | Biblioteca `sp-*`. |
| `assets/css/shell.css` *o* `tools/<id>/<id>.css` | Layout propio de la shell o de la herramienta. |

Reglas:

- Ningún color, sombra o radio fuera de `tokens.css`. Las hojas de herramienta sólo usan `var(--…)`.
- Las clases propias de una herramienta llevan un prefijo corto (`alt-` Altimetría, `am-` ArMAPS, `cem-`, `gs-` Cielo GNSS, `notes-`, `rep-` Replanteo, `rpp-`, `te-` Extractor, `tran-`, `utm-`) para no chocar con otras.
- Dentro de la shell (`html[data-embedded]`), `.sp-page-header` se oculta: la barra superior de la shell ya nombra la herramienta y el espaciado superior es uniforme.

## 3. Lenguaje visual

### Color

| Token | Uso | Valor |
|---|---|---|
| `--bg`, `--bg-subtle` | Fondo de página, barra lateral | `#050a10`, `#070e16` |
| `--surface`, `--surface-2`, `--surface-3` | Superficies que flotan, secundarias, controles hundidos | `#0b141d`, `#101c27`, `#162431` |
| `--text`, `--text-2`, `--text-3` | Texto principal, secundario, terciario | `#eaf3fa`, `#b0c3d1`, `#8fa6b6` |
| `--border`, `--border-strong` | Separadores, bordes de control | `#1a2c3a`, `#4f6f86` |
| `--accent`, `--accent-soft`, `--accent-text` | Acción principal, selección | `#4dbdff`, `#0d2a3f`, `#7dcfff` |
| `--focus` | Anillo de foco | `#ffbe5c` |
| `--success`, `--warning`, `--danger` (+ `-soft`) | Estados | `#6fd3a2`, `#ffbe5c`, `#ff9489` |
| `--contour`, `--terrain` | Curvas de nivel, sólido 3D | `#d2a679`, `#4a5b68` |

Todas las combinaciones de texto sobre fondo usadas por los componentes superan 4.5:1 (WCAG AA); lo comprueba `tests/contrast.test.mjs`. Si agregas un token, agrégalo a esa prueba.

### Tipografía

- Interfaz: `--font-sans` (Atkinson Hyperlegible Next, en `assets/fonts/`). Títulos: `--font-display`.
- Coordenadas, números y claves: `--font-mono` con `font-variant-numeric: tabular-nums`.
- Escala: `--fs-2xs` 11 px · `--fs-xs` 12 · `--fs-sm` 13 · `--fs-md` 14 (base) · `--fs-lg` 16 · `--fs-xl` 20 · `--fs-2xl` 26 · `--fs-3xl` fluida.

### Espacio, forma y profundidad

- Espaciado en múltiplos de 4 px (`--sp-1` … `--sp-12`).
- Radios: `--r-sm` 5 (casillas) · `--r-md` 8 (campos) · `--r-lg` 10 (marcos) · `--r-xl` 14 (diálogos, paneles) · `--r-full` (botones).
- Sombras sólo en lo que flota: `--shadow-sm` en marcas sobre un mapa, `--shadow-md` en elementos flotantes, `--shadow-lg` en diálogos y toasts.
- Translucidez sólo en lo que flota sobre un mapa o sobre el globo (`--glass` en ArMAPS, `--glass-bg` en Cielo GNSS, casi opaco para que el texto conserve 4.5:1).
- En papel blanco (hoja de Replanteo, reporte de TRAN-ALL) el acento es `#0b5c8a`: el cian no se lee sobre blanco.

### Iconos

Sprite en `assets/icons.svg` (trazo de 2 px, cuadrícula de 24). En HTML: `<svg class="sp-icon" aria-hidden="true"><use href="../../assets/icons.svg#i-nombre"/></svg>`. En JS: `icon("nombre")` de `core/icons.js`. Un botón sólo con icono necesita `aria-label`.

### Gráficas

Reglas ya decididas (salieron de la skill `/dataviz` al hacer Cielo GNSS). Sigue esto sin volver a cargar la skill; cárgala solo para un tipo de gráfica o una paleta nueva, y anota aquí lo que decidas.

- **SVG hecho a mano** con `html```, sin librerías de gráficas. Referencia: `tools/gnss-sky/charts.js`.
- **Un eje por gráfica.** Dos magnitudes distintas (p. ej. PDOP y número de satélites) van en gráficas separadas, nunca con doble eje.
- Marcas delgadas, rejilla discreta (`--border`), texto con las tintas de texto, no con el color de la serie.
- **Bandas de estado siempre rotuladas** con texto (Buena/Aceptable/Mala; Tranquilo/Activo/Tormenta), no solo con color. Colores de estado: `--success`, `--warning`, `--danger`.
- **Observado contra pronóstico:** sólido el observado, rayado (patrón a 45°) el pronóstico, con la etiqueta "Pronóstico →".
- **Categorías nunca solo por color:** color + forma + etiqueta. Sistemas GNSS (`tools/gnss-sky/systems.js`): GPS `#338ced` círculo G, GLONASS `#ef5a72` triángulo R, Galileo `#d28e05` rombo E, BeiDou `#00a888` cuadrado C. Validados sobre `#0b1020`, el fondo anterior; el actual (`--bg`) es más oscuro: ΔE ≥ 17 con visión normal y 6.1 con daltonismo, aceptable porque la forma también los distingue. No hace falta volver a validarlos.
- **Interacción:** tooltip compartido al pasar el mouse o tocar (`role="status"`); un cursor vertical sigue al deslizador de tiempo.
- **Accesibilidad:** el `<svg>` lleva `role="img"` y un `aria-label` con la conclusión; los datos van además en una `<table class="visually-hidden">`.
- Ancho por `viewBox`, para que la gráfica se adapte a 390 px sin otro código.
- **Excepción, perfil de terreno** (`tools/armaps/profile-chart.js`): el `viewBox` usa los píxeles reales del contenedor y se redibuja con `ResizeObserver`, porque la exageración vertical tiene que ser verdadera. Línea de terreno en `--accent` con relleno tenue (14 %), rejilla mayor/menor (menor punteada), PI como líneas rayadas rotuladas, huecos donde no hay dato y rótulo `V n×` siempre visible. El cursor vertical del perfil y el punto en el mapa se mueven juntos (tracker en los dos sentidos).
- **Plano de puntos** (`tools/stakeout/scene.js`): la misma función dibuja la pantalla y el croquis impreso, en píxeles reales y con una sola escala para norte y este. La forma dice el papel del punto: triángulo la estación, doble círculo la referencia, círculo el punto a marcar, cuadrado el medido en campo, hueco el que no va en la base. Siempre con escala gráfica y norte; los nombres buscan un lado libre.
- **Superficie** (`tools/altimetry/scene.js`): sobre el mismo plano. Triángulos en trazo fino neutro, líneas de quiebre gruesas en `--accent` con la de abajo delgada, sugeridas punteadas en `--accent`, límite rayado y cruces con una X en `--danger`. Con mapa de fondo se quita la cuadrícula, los triángulos pasan a `--text-2`, el norte y la escala llevan halo de `--surface`, y la atribución queda siempre visible. Curvas de nivel en `--contour`, que es solo para ellas: delgadas, y las maestras más gruesas y rotuladas a lo largo de la línea. Punto relleno arriba, hueco abajo; el de abajo aparece cuando se separa 12 px del de arriba, y un nombre sin lugar se omite hasta acercarse.
- **Sólido 3D** (`tools/altimetry/solid.js`): WebGL 2 sin librerías. Terreno en `--terrain` con luz del noroeste y costados más oscuros; las líneas usan los mismos colores que en planta (`--contour`, `--accent`) y deben dar 3:1 sobre `--terrain`. La exageración `V n×` y el norte van siempre a la vista. Esos tokens deben ser hexadecimales de seis cifras, porque el sombreador los lee.
- **Impresión:** el contenedor de la hoja redefine los tokens con colores de papel dentro de `@media print`. También pone `color-scheme: light`; si no, Chromium imprime la hoja en negro.

## 4. Componentes

Ejemplos vivos en [components.html](components.html).

| Componente | Clases | Uso |
|---|---|---|
| Página | `.sp-page` (`--wide`, `--fill`), `.sp-page-header`, `.sp-eyebrow`, `.sp-lead` | Contenedor y encabezado de cada herramienta. |
| Pantalla completa | `.sp-page--fill`, `.sp-fill`, `.sp-fill--scroll` | Desde 1200 × 760 px la herramienta ocupa la ventana y se desplaza cada panel. El espacio se llena con columnas y datos útiles, no estirando campos. |
| Mapa de puntos | `.sp-map` | Contenedor de `core/points-map.js`; oculto hasta 960 px. |
| Layout | `.sp-stack`, `.sp-cluster`, `.sp-grid` (`--sp-min`, `--sp-gap`), `.sp-spacer` | Pilas, filas que se ajustan y grillas fluidas. |
| Sección | `.sp-card` (`--muted`, `--flush`), `__header`, `__heading`, `__title`, `__subtitle`, `__footer` | Agrupar contenido, sin caja: una línea arriba y espacio. `--muted` y `--flush` sí llevan marco y fondo. El pie lleva el estado y la acción principal. |
| Botón | `.sp-btn` + `--primary`, `--ghost`, `--danger`, `--destructive`, `--sm`, `--lg`, `--icon`, `--block` | Una sola acción primaria por zona. `aria-pressed="true"` para alternar. |
| Campo | `.sp-field` con `.sp-input`, `.sp-select`, `.sp-textarea`; `__hint`, `__error`; `.sp-search` | Etiqueta visible siempre. Error con `aria-invalid` y texto. |
| Casilla y deslizador | `input[type=checkbox]`, `input[type=range]` | Sin clase: el estilo es global. La herramienta sólo cambia el tamaño. |
| Pestañas y segmentado | `.sp-tabs` (`--fill`) + `.sp-tab` | `role="tab"` + `aria-selected` con `initTabs()`; o `aria-pressed` como control segmentado. |
| Pasos | `.sp-steps` > `.sp-step[data-state="done\|current"]` | Flujos de varias etapas (TRAN-ALL). |
| Estado | `.sp-badge` (`--accent`, `--success`, `--warning`, `--danger`, `--dot`), `.sp-count`, `.sp-status[data-tone]`, `.sp-notice` (`--success`, `--warning`, `--danger`) | `setStatus()` y `notice()` de `core/ui.js` añaden el icono. |
| Vacío | `.sp-empty` | Explica por qué no hay contenido y cómo empezar. |
| Tabla | `.sp-table-wrap` (`--table-max-h`) > `.sp-table`; celdas `.is-num`, `.is-index`, `.is-action`, `.is-wrap` | Desplazamiento interno; encabezado fijo. |
| Hoja editable | `createSheet()` de `core/sheet.js` | Captura y pegado desde Excel. |
| Resultado | `.sp-result`, `.sp-result__grid`, `.sp-metric` (`--hero`), `.sp-kv` (`--lines` respeta los saltos de línea) | Valores calculados o consultados. |
| Carga de archivos | `.sp-dropzone`, `.sp-file` | Zona de arrastre o botón con `input[type=file]`. |
| Despliegue | `.sp-disclosure` con `.sp-disclosure__chevron` | `<details>` con estilo. |
| Plano de puntos | `createPlan()` de `core/plan.js`; `.sp-plan-layout`, `.sp-plan` con `__bar`, `__tools`, `__view`, `__canvas`, `__empty`, `__status` | SVG con acercar, mover y pegar el cursor (Replanteo; Altimetría usa solo `__canvas` y `__empty`). |
| Plano a ventana completa | `.alt-shell` de `tools/altimetry/altimetry.css` | Para herramientas donde el dibujo es lo principal. El plano llena la ventana y los controles flotan en zonas fijas: herramientas arriba, vista abajo a la derecha, escala y norte abajo a la izquierda. Lo ocasional va en un panel acoplado que se abre y cierra (derecha; media pantalla abajo en teléfono) y nunca tapa el plano. Dentro de un marco flotante (`.alt-float`), lo activo se marca con relleno y sin borde, como las pestañas. Los mensajes breves salen a la izquierda de los botones de vista. Lo que impide seguir se avisa sobre el plano aunque el panel esté cerrado. |
| Diálogo | `confirmDialog()`, `promptDialog()` | `<dialog>` nativo con foco atrapado y `Escape`. |
| Diálogo propio | `openDialog()`, `.sp-dialog--wide` | Cuando hace falta elegir o llenar más de un campo. |
| Variable | `.sp-var`, `.sp-vars` | Renglón de una variable. Si no sirve ahí va en gris, con el motivo debajo. |
| Aviso temporal | `toast()` | Confirmaciones breves, con una acción si se puede deshacer; los errores también se anuncian. No lo uses para algo que el usuario deba leer con calma. |

Para crear un componente nuevo:

1. Confirma que no existe en el catálogo.
2. Debe repetirse en al menos dos herramientas, o resolver una necesidad real de accesibilidad o de estado.
3. Va en `components.css`, se documenta aquí y en `components.html`.
4. Una diferencia de contenido no justifica un componente ni un modificador.

Lo que sólo usa una herramienta (controles del mapa, miniaturas de PDF) vive en su hoja con su prefijo.

## 5. JavaScript compartido

| Módulo | Para qué |
|---|---|
| `dom.js` | `$`, `$$`, `html` (plantillas que escapan los datos), `render`, `on` (delegación), `createId`, `plural`. |
| `ui.js` | `toast`, `setStatus`, `notice`, `setBusy`, `flashLabel`, `confirmDialog`, `promptDialog`, `initTabs`. |
| `io.js` | `copyText`, `downloadBlob`, `downloadCsv`, `downloadJson`, `toTsv`, `toCsv`, `parsePastedTable`, `splitTable`, `findColumns`, `decodeText`. |
| `format.js` | `parseNumber` (coma o punto decimal), `formatNumber`, `fixed`, `normalizeText`, `matchesQuery`. |
| `geodesy.js` | Elipsoides, UTM ⇄ geográficas, zonas, DMS y lectura de ángulos. |
| `sheet.js` | Hoja editable con pegado de Excel, navegación y columnas de resultado. |
| `plan.js` | Plano de puntos interactivo: `createPlan`, `fitView`, `toScreen`, `drawFrame`, `placeLabels`. |
| `point-info.js` | Datos de una posición: formatos, zona, k, convergencia y cartas. |
| `points-map.js` | Mapa de puntos con las zonas UTM; se crea solo en pantallas anchas. |
| `icons.js` | `icon(nombre)`. |
| `dem.js` | Relieve CEM: descarga (`fetchDem`), lectura (`sampleDem`), colores y altura media de unos puntos (`meanElevation`). |
| `bil.js`, `zip.js`, `kml.js` | Leer cartas de elevación, ZIP y KML/KMZ. |
| `geoid.js` | Ondulación del geoide. |
| `alignment.js` | Distancias, áreas, cadenamientos y datos de un perfil. |
| `basemaps.js` | Mapas base compartidos. |
| `map-sheets.js`, `sheet-grid.js`, `map-sheet-cache.js` | Claves de cartas INEGI, su cuadrícula en el mapa y las ya descargadas. |
| `variables.js` | Variables: qué sirve en cada campo (`fits`), conversiones (`pointsFor`), y guardado en JARVIS con copia en el equipo. |
| `inegi.js`, `datum-change.js` | TRANINV y TRANITRF de INEGI, y el cambio de datum de una lista completa (`transformList`). |
| `variables-ui.js` | `variableInput()` (botón que usa una variable en un campo), `saveButton()`, `watchVariables()` (aviso de «cambió») y la lista que comparten con el panel. |
| `hub.js` | Llamadas a la API de JARVIS y aviso de si está disponible. |

Reglas:

- Todo texto que provenga del usuario o de un servicio se inserta con `html```.
- El JS selecciona elementos por `id` o `data-*`, no por clases de estilo.
- La lógica de servicios (INEGI, Nominatim, IndexedDB) va en un módulo aparte de la vista.

## 6. Interacción y accesibilidad

- Toda acción tiene un nombre visible o `aria-label`. El foco siempre es visible.
- Los resultados que aparecen solos usan `role="status"` o `aria-live`.
- Las acciones lentas muestran progreso (`setBusy`, `setStatus(…, "busy")`) y no bloquean la lectura.
- Los errores dicen qué pasó y qué hacer; en un lote, el error afecta a su fila, no a todo el lote.
- Las acciones destructivas piden confirmación con `confirmDialog({ tone: "danger" })`.
- No se depende del hover; las zonas táctiles miden al menos 40 px en móvil.
- Se respeta `prefers-reduced-motion`; el movimiento usa `transform` y `opacity`.
- No limites datos válidos (`maxlength`) para resolver un problema de ancho.

## 7. Responsive

- Punto de corte principal: `max-width: 760px`. Intermedios: 960 px (columnas laterales) y 1180 px (Extractor).
- En móvil: una columna, controles de 40 px (`--control-h`), la barra lateral de la shell como cajón y el panel de ArMAPS como bottom sheet.
- Nunca hay desbordamiento horizontal del documento; las tablas se desplazan dentro de `.sp-table-wrap`.

## 8. Checklist antes de terminar

- [ ] Usé componentes y tokens existentes; la hoja de la herramienta sólo tiene layout.
- [ ] Funciona directa y dentro de la shell, a 1280 px y 390 px.
- [ ] Revisé estados vacío, cargando, éxito, error, foco y deshabilitado.
- [ ] Los estados se entienden sin color.
- [ ] Sin errores en la consola ni desbordamiento horizontal.
- [ ] Pasé la [checklist de regresión](regression-checklist.md) de la herramienta.
- [ ] `git diff --check` sin errores.
