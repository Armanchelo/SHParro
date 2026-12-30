# Plan: SHParro con la estética de JARVIS y Mary

**Estado:** aprobado el 30 dic 2026. Todas las fases hechas en la rama `visual-identity`.

JARVIS y Mary ya comparten estilo: cian sobre casi negro, líneas finas y aire de instrumento de medición. SHParro sigue con morado, tarjetas redondeadas y tema claro. La meta es que se sienta de la misma familia sin perder comodidad para trabajar horas con tablas y mapas.

## Decidido con el dueño

- Letra de JARVIS (Atkinson Hyperlegible Next) también en los títulos. Sin Michroma.
- Solo tema oscuro: se quita el claro.
- La rama `rediseno-hud` (12 dic 2026) no lo convenció: no se une. Solo se toma de ella lo que sirva, como la prueba de contraste.

## Dirección visual

| | Hoy | Propuesta |
|---|---|---|
| Fondo | `#141519` | `#050a10` |
| Texto, secundario | `#edece8`, `#c2c1bb` | `#eaf3fa`, `#9bb1c1` |
| Líneas | `#32333b` | `#1a2c3a` |
| Acento | `#8e98ea` | `#4dbdff`; texto sobre él, `#021523` |
| Aviso y foco | morado en el foco | Ámbar `#ffbe5c`; el foco, como en JARVIS |
| Agrupar contenido | Tarjetas con sombra | Líneas finas y espacio; superficie solo en lo que flota (diálogos, paneles sobre mapa) |
| Coordenadas y claves | Cascadia Mono | Igual: alinea columnas y distingue dígitos |

- **Portada:** curvas de nivel tenues de fondo y herramientas en lista por categoría, no en tarjetas. Al señalar una, se ve su figura de puntos, como en JARVIS.
- **Herramientas:** sin círculos ni animaciones decorativas. El trabajo manda.
- **Colores con significado** (constelaciones, capas de mapa, estados): no se cambian por estética.
- **Papel blanco:** la impresión de Replanteo, el reporte de TRAN-ALL y los PDF siguen en blanco.

## Fases

Rama nueva, un commit por fase.

1. **Muestra (hecha).** Tokens oscuros, letra, componentes sin tarjeta, portada con curvas y figuras (`assets/js/home-cloud.js`), Conversor UTM y ArMAPS. El oscuro ya es el predeterminado; el claro sigue disponible con su paleta vieja. Las líneas de medición llevan borde oscuro para verse sobre mapas claros. Contraste en `tests/contrast.test.mjs`. **Aquí se detiene para que el dueño la vea y decida.**
2. **Quitar el tema claro (hecha).** Una sola paleta en `:root` de `tokens.css`; se borraron `core/theme.js`, los botones y lo que observaba `data-theme`.
   **2b. Aprovechar la pantalla (hecha).** Pedida por el dueño el 30 dic 2026; adelanta parte de las fases 3 y 4. Conversor UTM, TRAN-ALL, CEM, Replanteo, Extractor, RPP y Notas ocupan toda la ventana desde 1200 × 760 px y muestran datos que antes no daban (`core/point-info.js`, `core/points-map.js`). ArMAPS, Altimetría y Cielo GNSS no cambian. RPP solo se probó con datos inventados.
3. **Topografía (hecha).** Altimetría: lo activo en las barras flotantes va con relleno y sin borde, el terreno 3D pasó a gris azulado (`--terrain`, con contraste probado para curvas y quiebres), el control de exageración recuperó sus márgenes y los mensajes breves ya no tapan los botones de vista. Replanteo ya encajaba desde la 2b; solo se quitó la línea que duplicaba la de la shell y se separó «Radiación» del plano.
4. **Resto (hecha).** Cielo GNSS dejó el vidrio esmerilado, los blancos y la letra del sistema: usa los tokens, y conserva su distribución, el globo y los colores de cada constelación. En el CEM, los marcadores y los controles del mapa pasaron a la paleta, y se corrigió que el visor pidiera el relieve sin parar (falla de la 2b). El reporte de TRAN-ALL y la hoja de Replanteo cambiaron el morado viejo por azul oscuro sobre blanco. Extractor, RPP y Notas ya encajaban desde la 2b.
5. **Cierre (hecha).** Casillas y deslizadores dejaron el gris del navegador y usan los tokens. La guía, el catálogo y la checklist describen lo que hay ahora. Portada, catálogo y las diez herramientas se revisaron a 1280 y 390 px en Edge, sin errores ni desbordamiento. En Firefox se vio el catálogo; falta arrastrar y usar el teclado (`../PENDING.md`).

## Comprobación

- Contraste AA con una prueba automática: 4.5:1 en texto y 3:1 en controles y gráficas. El gris `#4b6a80` de JARVIS se revisa antes de usarlo en texto.
- Paletas de gráficas y mapas: se vuelven a validar solo si el fondo nuevo las afecta.
- Cada pantalla a 1280 y 390 px, sola y dentro de la shell; más la checklist de regresión de la herramienta.
- SHParro debe seguir funcionando sin JARVIS: la letra se copia a `assets/fonts/`, no se enlaza.

## Riesgo

Sin tema claro, SHParro puede leerse peor bajo el sol directo, sobre todo Notas de campo en el teléfono. Conviene probarlo afuera con la muestra, antes de la fase 2.
