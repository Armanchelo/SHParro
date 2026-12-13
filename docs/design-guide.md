# Guía de diseño de SHParro

Fuente canónica para diseñar, implementar y revisar cualquier pantalla de SHParro: la shell y todas las herramientas.

## Antes de cambiar la interfaz

1. Lee esta guía y abre el [catálogo de componentes](componentes.html) en claro y en oscuro.
2. Usa un componente `sp-*` existente. Si ninguno sirve, revisa la regla para crear componentes (sección 4).
3. Escribe sólo layout en la hoja de la herramienta (`tools/<id>/<id>.css`); nunca colores ni tamaños sueltos.
4. Valida la herramienta abierta directamente y dentro de la shell, a 1280 px y a 390 px, en tema claro y oscuro.
5. Repasa la [checklist de regresión](checklist-regresion.md) de la herramienta que tocaste.

## 1. Principios

SHParro es un **instrumento de precisión**: técnico, claro y tranquilo. Líneas de 1 px, esquinas rectas, rótulos en mayúsculas y un solo acento cian. Cada detalle de estilo HUD tiene una función (retícula para apuntar, escuadras en lo activo, escalas con marcas); nada de adornos ni datos decorativos. En claro, la identidad viene de la estructura, no del brillo.

- **Comprensión:** se entiende qué se ve, qué está activo y qué pasará después.
- **Continuidad:** las herramientas conservan su estado; la navegación no obliga a empezar de nuevo.
- **Eficiencia:** la acción principal está cerca del dato que la habilita.
- **Confianza:** estados y errores siempre con texto o icono, nunca sólo con color.
- **Calma:** movimiento sólo para orientar; contraste antes que decoración.

## 2. Arquitectura de estilos

Cada página carga, en este orden:

| Archivo | Contenido |
|---|---|
| `assets/js/boot.js` | Script bloqueante: aplica el tema guardado y marca `html[data-embedded]` si la página está en el iframe de la shell. |
| `assets/css/tokens.css` | Todos los valores: color (claro y oscuro), tipografía, espaciado, radios, sombras, capas y movimiento. |
| `assets/css/base.css` | Reset, tipografía base, foco visible, `[hidden]`, scrollbars y `prefers-reduced-motion`. |
| `assets/css/components.css` | Biblioteca `sp-*`. |
| `assets/css/shell.css` *o* `tools/<id>/<id>.css` | Layout propio de la shell o de la herramienta. |

Reglas:

- Ningún color, sombra o radio fuera de `tokens.css`. Las hojas de herramienta sólo usan `var(--…)`. Excepciones, en "Colores fijos a propósito" (sección 3).
- Las clases propias de una herramienta llevan un prefijo corto (`am-` ArMAPS, `cem-`, `te-`, `utm-`, `notes-`, `tran-`) para no chocar con otras.
- Dentro de la shell (`html[data-embedded]`), `.sp-page-header` se oculta: la barra superior de la shell ya nombra la herramienta y el espaciado superior es uniforme.

## 3. Lenguaje visual

### Color

El tema **oscuro es el predeterminado** (sin preferencia guardada). `auto` sigue al sistema.

| Token | Uso | Claro | Oscuro |
|---|---|---|---|
| `--bg`, `--bg-subtle` | Fondo de página, barra lateral | `#eef2f5`, `#e6ebef` | `#0a0e13`, `#0d1218` |
| `--surface`, `--surface-2`, `--surface-3` | Tarjetas, superficies secundarias, controles hundidos | `#fbfcfd`, `#f3f6f8`, `#e9eef2` | `#10161d`, `#151c24`, `#1b232d` |
| `--text`, `--text-2`, `--text-3` | Texto principal, secundario, terciario | `#0f1720`, `#38444f`, `#56626e` | `#e6edf3`, `#a9b4bf`, `#8a97a4` |
| `--paper` | Páginas PDF (papel blanco) | `#ffffff` | `#ffffff` |
| `--border`, `--hairline` | Separadores y rejillas (decorativos) | `#d6dde3`, negro 10 % | `#222b35`, blanco 10 % |
| `--border-strong` | Bordes de control (≥ 3:1) | `#7f8c98` | `#5d6a78` |
| `--accent`, `--accent-soft`, `--accent-text` | Cian: acción principal, selección, foco | `#0e7490`, `#e0f2f6`, `#0b6577` | `#22d3ee`, `#0c2a31`, `#5fe0f2` |
| `--success`, `--warning`, `--danger` (+ `-soft`) | Estados, siempre con icono + texto | `#0f7b57`, `#946000`, `#d1242f` | `#4fd48b`, `#f5c542`, `#ff6b6b` |
| `--good`, `--fair`, `--bad` | Estado en gráficas (mismos tonos) | igual que los estados | igual que los estados |

`tests/contrast.test.js` verifica AA en los dos temas: 4.5:1 para texto y 3:1 para bordes de control, acento y colores de gráfica. Si agregas o cambias un token de color, agrégalo ahí y corre `node --test tests/`. En claro, el cian brillante nunca lleva texto; para eso está `--accent-text`. En daltonismo, el rojo y el ámbar claros se confunden: por eso los estados siempre llevan icono y texto.

### Tipografía

- Interfaz: `--font-sans` (Segoe UI Variable, Inter, sistema).
- Títulos y valores fijos: `--font-display` = **Michroma** (`assets/fonts/`, OFL). Tiene un solo peso: úsala a 400 y con `letter-spacing` ≥ 0. `font-synthesis-weight: none` impide negritas falsas.
- Lecturas que cambian en vivo (cursor, deslizador, tracker): siempre `--font-mono`, nunca Michroma.
- Rótulos técnicos: mayúsculas con `--label-size`, `--label-tracking` y `--label-weight`.
- Coordenadas, números y claves: `--font-mono` con `font-variant-numeric: tabular-nums`.
- Escala: `--fs-2xs` 11 px · `--fs-xs` 12 · `--fs-sm` 13 · `--fs-md` 14 (base) · `--fs-lg` 16 · `--fs-xl` 20 · `--fs-2xl` 26 · `--fs-3xl` fluida.

### Espacio, forma y profundidad

- Espaciado en múltiplos de 4 px (`--sp-1` … `--sp-12`).
- Esquinas rectas: `--r-sm` 2 · `--r-md` 3 (controles) · `--r-lg` 4 (tarjetas) · `--r-xl` 4 (diálogos, paneles). `--r-full` solo para puntos y círculos.
- Profundidad con líneas de 1 px, no con sombras: `--shadow-sm` es invisible (`0 0 #0000`); `--shadow-md` en flotantes, `--shadow-lg` en diálogos y toasts.
- `--glow` (brillo cian tenue) para lo activo; `--focus-ring` (2 px cian + brillo) para el foco.
- Translucidez sólo sobre el mapa (`--glass` en ArMAPS) y sobre el globo de Cielo GNSS (`--glass` con desenfoque). También en la lectura y la leyenda del visor del CEM, y en el contador sobre las fotos de Notas.
- Mientras se traza sobre el mapa (Medir, Perfil), el cursor es una retícula cian con halo oscuro (`.am-drawing` en `armaps.css`).
- Lo activo en una lista (barra lateral, paleta) se marca con fondo `--accent-soft` y una barra cian de 2 px a la izquierda (`inset 2px 0 0 var(--accent)`).
- Colores fijos a propósito: la hoja del reporte de TRAN-ALL (`tools/tran-all/report.js`), siempre clara porque se imprime y vive en una página `blob:` (copia los valores del tema claro; si cambian, cámbialos ahí también); la rampa hipsométrica (`core/dem.js`, compartida por el CEM y ArMAPS); los sistemas GNSS (`systems.js`); el cian del globo (WebGL no lee variables CSS); el cian inicial del trazo en ArMAPS (`draw.js`); los halos blancos y las sombras de las marcas sobre el mapa; y el favicon.
- Color de una marca de Leaflet: con `className` y CSS (`.cem-pin { fill: var(--accent) }`), no con `fillColor`, para que siga el cambio de tema.
- Marca: brújula en SVG con `currentColor` (`index.html`) y `assets/favicon.svg` sobre fondo `#0a0e13`; "SHPARRO" en Michroma, mayúsculas, `letter-spacing: .14em`.

### Movimiento

- Transiciones cortas con `--ease`: `--dur-fast` 120 ms, `--dur` 180 ms, `--dur-slow` 280 ms (diálogos, paneles, avisos).
- Nada se anima en reposo. Solo se repiten los indicadores de carga y el pulso del observador en Cielo GNSS.
- `base.css` anula animaciones y transiciones con `prefers-reduced-motion`.

### Iconos

Sprite en `assets/icons.svg` (trazo de 2 px, cuadrícula de 24). En HTML: `<svg class="sp-icon" aria-hidden="true"><use href="../../assets/icons.svg#i-nombre"/></svg>`. En JS: `icon("nombre")` de `core/icons.js`. Un botón sólo con icono necesita `aria-label`.

### Gráficas

Reglas ya decididas (salieron de la skill `/dataviz` al hacer Cielo GNSS). Sigue esto sin volver a cargar la skill; cárgala solo para un tipo de gráfica o una paleta nueva, y anota aquí lo que decidas.

- **SVG hecho a mano** con `html```, sin librerías de gráficas. Referencia: `tools/gnss-sky/charts.js`.
- **Un eje por gráfica.** Dos magnitudes distintas (p. ej. PDOP y número de satélites) van en gráficas separadas, nunca con doble eje.
- Marcas delgadas, rejilla discreta (`--hairline`), texto con las tintas de texto, no con el color de la serie.
- **Bandas de estado siempre rotuladas** con texto (Buena/Aceptable/Mala; Tranquilo/Activo/Tormenta), no solo con color. Colores de estado: `--good`, `--fair`, `--bad` (globales en `tokens.css`; rellenos tenues con `color-mix(in srgb, var(--good) 16%, transparent)`).
- **Observado contra pronóstico:** sólido el observado, rayado (patrón a 45°) el pronóstico, con la etiqueta "Pronóstico →".
- **Categorías nunca solo por color:** color + forma + etiqueta. Sistemas GNSS (`tools/gnss-sky/systems.js`): GPS `#338ced` círculo G, GLONASS `#ef5a72` triángulo R, Galileo `#d28e05` rombo E, BeiDou `#00a888` cuadrado C. Revalidados en la fase 5 del rediseño sobre `--bg` oscuro `#0a0e13` (todos los pares): ΔE ≥ 17.2 con visión normal, 6.1 deuteranopia y 3.9 tritanopia, aceptable porque la forma también los distingue. No hace falta volver a validarlos mientras no cambie el fondo. El cian nunca es color de serie en Cielo GNSS (falla la banda de luminosidad como categórico); ahí va en la línea del PDOP, el anillo de la máscara, la atmósfera y lo seleccionado. El acento cian (`#22d3ee`) queda a 16.9 ΔE de BeiDou, el más cercano; una turquesa `#2dd4bf` se descartó por quedar a 13.4 (mínimo 15).
- **Escalas con marcas:** eje x con línea base, marca menor cada hora y mayor cada 6 h (las rotuladas); marcas cortas en el eje y en cada valor rotulado; bisel de azimut en la vista del cielo (cada 10°, mayor cada 30°). Barras con esquinas rectas. Rótulos de los ejes en `--font-mono`.
- **Interacción:** tooltip compartido al pasar el mouse o tocar (`role="status"`); un cursor vertical sigue al deslizador de tiempo.
- **Accesibilidad:** el `<svg>` lleva `role="img"` y un `aria-label` con la conclusión; los datos van además en una `<table class="visually-hidden">`.
- Ancho por `viewBox`, para que la gráfica se adapte a 390 px sin otro código.
- **Excepción, perfil de terreno** (`tools/armaps/profile-chart.js`): el `viewBox` usa los píxeles reales del contenedor y se redibuja con `ResizeObserver`, porque la exageración vertical tiene que ser verdadera. Línea de terreno en `--accent` con relleno tenue (14 %), rejilla mayor/menor (menor punteada), PI como líneas rayadas rotuladas, huecos donde no hay dato y rótulo `V n×` siempre visible. El cursor vertical del perfil y el punto en el mapa se mueven juntos (tracker en los dos sentidos).

## 4. Componentes

Ejemplos vivos en [componentes.html](componentes.html).

Estilo común: tarjetas con borde de 1 px y sin sombra, con título en rótulo técnico (mayúsculas); botón primario relleno en cian y secundarios con contorno, que se iluminan en cian al pasar el mouse; pestañas con relleno cian tenue y subrayado; encabezados de tabla, etiquetas de métricas y `.sp-eyebrow` en rótulo técnico (`--label-*`); avisos con una barra de 2 px a la izquierda en el color del estado; insignias y pasos con esquinas rectas.

| Componente | Clases | Uso |
|---|---|---|
| Página | `.sp-page` (`--wide`), `.sp-page-header`, `.sp-eyebrow`, `.sp-lead` | Contenedor y encabezado de cada herramienta. |
| Layout | `.sp-stack`, `.sp-cluster`, `.sp-grid` (`--sp-min`, `--sp-gap`), `.sp-spacer` | Pilas, filas que se ajustan y grillas fluidas. |
| Tarjeta | `.sp-card` (`--muted`, `--flush`), `__header`, `__heading`, `__title`, `__subtitle`, `__footer` | Agrupar contenido; el pie lleva el estado y la acción principal. |
| Botón | `.sp-btn` + `--primary`, `--ghost`, `--danger`, `--destructive`, `--sm`, `--lg`, `--icon`, `--block` | Una sola acción primaria por zona. `aria-pressed="true"` para alternar. |
| Campo | `.sp-field` con `.sp-input`, `.sp-select`, `.sp-textarea`; `__hint`, `__error`; `.sp-search` | Etiqueta visible siempre. Error con `aria-invalid` y texto. |
| Pestañas y segmentado | `.sp-tabs` (`--fill`) + `.sp-tab` | `role="tab"` + `aria-selected` con `initTabs()`; o `aria-pressed` como control segmentado. |
| Pasos | `.sp-steps` > `.sp-step[data-state="done\|current"]` | Flujos de varias etapas (TRAN-ALL). |
| Estado | `.sp-badge` (`--accent`, `--success`, `--warning`, `--danger`, `--dot`), `.sp-count`, `.sp-status[data-tone]`, `.sp-notice` (`--success`, `--warning`, `--danger`) | `setStatus()` y `notice()` de `core/ui.js` añaden el icono. |
| Vacío | `.sp-empty` | Explica por qué no hay contenido y cómo empezar. |
| Tabla | `.sp-table-wrap` (`--table-max-h`) > `.sp-table`; celdas `.is-num`, `.is-index`, `.is-action`, `.is-wrap` | Desplazamiento interno; encabezado fijo. |
| Hoja editable | `createSheet()` de `core/sheet.js` | Captura y pegado desde Excel. |
| Resultado | `.sp-result`, `.sp-result__grid`, `.sp-metric` (`--hero`), `.sp-kv` | Valores calculados o consultados. |
| Carga de archivos | `.sp-dropzone`, `.sp-file` | Zona de arrastre o botón con `input[type=file]`. |
| Despliegue | `.sp-disclosure` con `.sp-disclosure__chevron` | `<details>` con estilo. |
| Esquinas en escuadra | `.sp-corners` (`--corner`, `--corner-color`) | Cuatro escuadras cian en el elemento activo o seleccionado. Usa su `::after`. Nunca como adorno. |
| Diálogo | `confirmDialog()`, `promptDialog()` | `<dialog>` nativo con foco atrapado y `Escape`. |
| Aviso temporal | `toast()` | Confirmaciones breves; los errores también se anuncian. No lo uses para algo que el usuario deba leer con calma. |

Para crear un componente nuevo:

1. Confirma que no existe en el catálogo.
2. Debe repetirse en al menos dos herramientas, o resolver una necesidad real de accesibilidad o de estado.
3. Va en `components.css`, se documenta aquí y en `componentes.html`.
4. Una diferencia de contenido no justifica un componente ni un modificador.

Lo que sólo usa una herramienta (controles del mapa, miniaturas de PDF) vive en su hoja con su prefijo.

## 5. JavaScript compartido

| Módulo | Para qué |
|---|---|
| `dom.js` | `$`, `$$`, `html` (plantillas que escapan los datos), `render`, `on` (delegación), `createId`, `plural`. |
| `ui.js` | `toast`, `setStatus`, `notice`, `setBusy`, `flashLabel`, `confirmDialog`, `promptDialog`, `initTabs`. |
| `io.js` | `copyText`, `downloadBlob`, `downloadCsv`, `downloadJson`, `toTsv`, `toCsv`, `parsePastedTable`. |
| `format.js` | `parseNumber` (coma o punto decimal), `formatNumber`, `fixed`, `normalizeText`, `matchesQuery`. |
| `geodesy.js` | Elipsoides, UTM ⇄ geográficas, zonas, DMS y lectura de ángulos. |
| `sheet.js` | Hoja editable con pegado de Excel, navegación y columnas de resultado. |
| `theme.js` | Preferencia de tema compartida entre la shell y las herramientas. |
| `icons.js` | `icon(nombre)`. |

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
- [ ] Funciona directa y dentro de la shell, a 1280 px y 390 px, en claro y oscuro.
- [ ] Revisé estados vacío, cargando, éxito, error, foco y deshabilitado.
- [ ] Los estados se entienden sin color.
- [ ] Sin errores en la consola ni desbordamiento horizontal.
- [ ] Pasé la [checklist de regresión](checklist-regresion.md) de la herramienta.
- [ ] `git diff --check` sin errores.
