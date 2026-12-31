# SHParro

Portal personal de herramientas web geoespaciales y de campo. Es un sitio estático (HTML, CSS y JavaScript sin paso de compilación) que reúne varias herramientas independientes en una misma interfaz.

## Herramientas

| Herramienta | Qué hace | Sin conexión |
|---|---|---|
| Transformación de coordenadas INEGI (`tran-all`) | UTM entre NAD27, ITRF92 e ITRF2008 con TRANINV y TRANITRF; reporte imprimible | No |
| Conversor UTM (`utm-converter`) | UTM ⇄ geográficas por punto o por lote, cinco datums | Sí |
| Cielo GNSS (`gnss-sky`) | Satélites GPS, GLONASS, Galileo y BeiDou en un globo 3D, vista del cielo, DOP y pronóstico de 24 h para la ubicación del dispositivo, avisos GPS y clima espacial | No |
| ArMAPS (`armaps`) | Visor Leaflet con mapas base, capas WMS/WMTS de INEGI, CONABIO, NASA y terrestris, los núcleos agrarios certificados del RAN, las estaciones de la RGNA de INEGI (ITRF2008, época 2010.0) con su ficha, carga de archivos KMZ/KML propios, medición de distancias y áreas, y perfil de terreno con cadenamientos sobre el CEM | No |
| Consulta de elevaciones CEM (`cem-elevation`) | Visor de relieve (mapa de color + elevación al pasar el mouse), elevación por punto o lote (WCS), con la ondulación del geoide GGM10 y la elevación de una altura GNSS, división política, cuadrículas de cartas, carta LiDAR 5 m y descarga de MDE por carta | Parcial (catálogo y carta 5 m vía JARVIS) |
| Replanteo (`stakeout`) | Puntos desde CSV, Excel, un reporte de CivilCAD o dibujados; ángulos y distancias para la estación total desde una o varias bases, corrección opcional a terreno y hoja de campo con croquis | Sí |
| Altimetría (`altimetry`) | Triangula un levantamiento con elevaciones respetando guarniciones y otros quiebres, con líneas dibujadas de punto a punto o sugeridas; mapa base de fondo, vista 3D, curvas de nivel y salida a DXF | Sí |
| Notas de campo (`field-notes`) | Notas con fotos geolocalizadas, por proyecto, guardadas en el navegador | Sí |
| Extractor de tablas (`table-extract`) | Visor local de PDFs y asignación de plantillas JSON | Sí |
| Visor de escrituras RPP (`rpp`) | Consulta un predio del RPP de Chihuahua por folio real y ve/descarga su agregado e inscripción | No (requiere JARVIS) |

## Ejecución local

Desde la raíz del proyecto:

```powershell
python -m http.server 8080
```

Abre <http://localhost:8080/>. Se necesita un servidor HTTP: los módulos JavaScript no funcionan con `file://`.

## Publicación

SHParro se publica a través de **JARVIS**, el servidor personal: Caddy lo sirve en `https://jarvis.<tailnet>.ts.net/shparro/`, accesible solo desde los dispositivos de la tailnet. Para actualizarlo basta con `git pull` en `~/Projects/SHParro` del servidor (ver `DEVELOPMENT.md` de JARVIS). No se usa GitHub Pages.

Cuando corre dentro de JARVIS, SHParro detecta la API (`/api`) y la usa para:

- consultar servicios de INEGI que bloquean CORS (descarga de TRANITRF, cartas de CEM, catálogo del Mapa Digital);
- guardar las Notas de campo en el servidor, para verlas desde cualquier dispositivo.

Abierto por separado (`python -m http.server`), todo funciona en el navegador y las notas se guardan en el dispositivo.

## Sin conexión

Las herramientas marcadas con «Sí» abren y funcionan sin internet y sin JARVIS. Cada dispositivo necesita abrir SHParro y Notas de campo una vez con conexión, para guardar la copia y la lista de proyectos (unos 3 MB); después se actualiza sola. Los mapas de fondo y la altura del CEM sí piden internet.

## Datos incluidos

- `assets/data/ggm10.bin.gz`: geoide GGM10 de INEGI (Avalos Naranjo, 2010), convertido del [archivo del ISG](https://isgeoid.polimi.it/Geoid/America/Mexico/mexico10_g.html). Licencia CC BY 4.0.

## Estructura

```text
SHParro/
├── index.html              Shell: barra lateral, catálogo, paleta Ctrl+K, iframe por herramienta
├── tools.json              Registro de herramientas
├── sw.js                   Copia para abrir sin conexión
├── assets/
│   ├── icons.svg           Sprite de iconos
│   ├── css/                tokens.css · base.css · components.css · shell.css
│   └── js/
│       ├── boot.js         Indicador de iframe antes del primer pintado
│       ├── shell.js        Lógica de la shell
│       └── core/           Módulos compartidos (dom, ui, io, format, geodesy, sheet, icons)
├── tools/<id>/             Una carpeta por herramienta: index.html, <id>.css, main.js y módulos propios
└── docs/                   Guía de diseño, contexto técnico, integración y catálogo de componentes
```

## Shell

- Barra lateral agrupada por categoría, contraíble en escritorio y como cajón en móvil.
- Portada con catálogo, herramientas recientes y disponibilidad sin conexión.
- Búsqueda con `Ctrl K` / `⌘K`, incluso con el foco dentro de una herramienta.
- Enlaces directos con `#tool=<id>`; cada herramienta conserva su estado al cambiar entre ellas.

## Documentación

- [Guía de diseño](docs/design-guide.md) — tokens, componentes y reglas de interfaz.
- [Catálogo de componentes](docs/components.html) — ejemplos vivos de cada widget.
- [CLAUDE.md](CLAUDE.md) — contexto técnico, decisiones y cómo probar.
- [Checklist de regresión](docs/regression-checklist.md) — qué probar tras cada cambio.
