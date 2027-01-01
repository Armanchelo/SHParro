# Plan: proyectos

Un proyecto reúne todo el trabajo de una obra o un predio: ficha, coordenadas, replanteo, mapa, cálculos, notas, fotos y archivos. Vive en JARVIS, lo comparten todas las herramientas y se puede sacar completo en un ZIP.

**Estado:** aprobado completo el 31 dic 2026; va después de las alarmas de JARVIS. Sin empezar. Toca SHParro y JARVIS, con una rama `projects` en cada uno y un commit por fase.

| Fase | Resultado | Tamaño |
|---|---|---|
| 0 | Respaldo del servidor en otro equipo | Chica |
| 1 | Formato, guardado y herramienta Proyectos, con las notas actuales | Grande |
| 2 | Replanteo dentro del proyecto y registro de lo marcado | Grande |
| 3 | ArMAPS: archivos, mediciones, perfiles y vista del mapa | Media |
| 4 | Cálculos y folios del RPP | Media |
| 5 | ZIP: exportar e importar | Media |
| 6 | El chat contesta sobre los proyectos | Chica |

Cada fase sirve sola. La 0 va primero porque hoy la copia diaria de la base queda en el mismo disco y no incluye las fotos.

## Decisiones

| Tema | Decisión |
|---|---|
| Alcance | Lo técnico, más cliente y contacto. Sin contratos, pagos ni gastos |
| Guardado | Lo que ya es del proyecto se guarda solo. Lo suelto entra con el botón "Guardar en el proyecto" |
| PDF del RPP | Cada PDF tiene su casilla "Guardar PDF en el proyecto", apagada al inicio. Sin ella se guardan los datos de la consulta |
| ZIP | Solo para el dueño, con todo. No hay versión para clientes |
| Proyectos actuales | Se amplían los de Notas de campo, con sus mismos ids, notas y fotos |
| Sin señal | Las herramientas ya abren sin internet (`sw.js`), pero no se cubre abrir ni preparar proyectos. Si la conexión se corta un momento, el cambio queda en el dispositivo y sube después |
| Sin JARVIS | Las herramientas funcionan como hoy, sin proyectos |

## Qué contiene

| Parte | Datos | Desde |
|---|---|---|
| Ficha | Nombre, clave, cliente, contacto, lugar, descripción, estado (activo, en pausa, terminado) y fechas | Proyectos |
| Sistema de coordenadas | Zona UTM o coordenadas locales, datum y época, tipo de altura, geoide y altura media de la obra | Proyectos |
| Listas de puntos | Vértices, mojoneras, bancos y estaciones, con nombre, coordenadas, altura opcional y procedencia | Proyectos, CSV, ArMAPS |
| Replanteo | Puntos, líneas, bases, exclusiones y corrección a terreno. Aparte, el registro de lo marcado | Replanteo |
| Archivos de mapa | KMZ y KML originales | ArMAPS |
| Mediciones | Vértices, modo, tramos, área y perímetro | ArMAPS |
| Perfiles | Eje, intervalo, fuente del relieve y elevaciones obtenidas | ArMAPS |
| Vista del mapa | Mapa base, capas encendidas, opacidad y encuadre | ArMAPS |
| Cálculos | TRAN-ALL, UTM, elevaciones, geoide y DOP previsto | TRAN-ALL, UTM, CEM, Cielo GNSS |
| Predios | Folio real y datos devueltos por el RPP. El cuadro de la escritura se agrega con `plan-parcels.md` | Escrituras |
| Notas y fotos | Como hoy. Una nota se puede ligar a un punto | Notas de campo |
| Documentos | Cualquier original: CSV, reporte de CivilCAD, DXF, PDF, RINEX, Excel | Proyectos |
| Historial | Qué elemento cambió y cuándo | Automático |

**No se guarda:** contraseñas ni sesión del RPP; imágenes de capas en línea; cartas de 5 m, de las que solo queda la clave. El Extractor de tablas se conecta cuando ya extraiga datos.

## Reglas del formato

1. **El original manda.** Las coordenadas se guardan como llegaron, con su sistema. La versión en latitud y longitud es solo para dibujar y se vuelve a calcular.
2. **No se mezclan sistemas.** El sistema del proyecto es el que se propone al crear algo; cada elemento conserva el suyo. Cambiar el del proyecto no convierte nada. ITRF92, ITRF2008, ITRF2014 y WGS84 se dibujan juntos porque difieren decímetros, pero no se combinan en un cálculo. NAD27 no se dibuja hasta transformarlo con TRAN-ALL, y las coordenadas locales no van al mapa. Dos sistemas locales nunca se toman por el mismo.
3. **Cada punto dice su procedencia:** proyecto (diseño), escritura, GNSS, estación total, calculado, leído de un modelo, marcado en el mapa o desconocida. Si es medido, puede llevar fecha, equipo, base usada y precisión. "Desconocida" es válida; suponer una no.
4. **Las alturas dicen su tipo y referencia:** elipsoidal o sobre el nivel del mar, y de dónde sale (NAVD88, GNSS menos GGM10, CEM). Un punto puede tener varias, como los bancos de INEGI. Sin tipo no se usan para calcular.
5. **Un cálculo guarda entrada, parámetros, resultado, servicio usado, fecha y avisos.** No se recalcula solo: el resultado guardado es el que se usó.
6. **Copiar conserva el origen.** Un punto llevado de un predio a Replanteo es una copia que recuerda elemento, punto y las coordenadas que tenía. Si las del original cambian, se avisa y el usuario decide si actualiza.
7. **Lo marcado se agrega, no se reescribe.** Cada marca lleva hora, dispositivo, las coordenadas del punto, la estación y la referencia usadas, el ángulo, la distancia y el factor. Desmarcar es otro registro, y reenviar una marca no la duplica. Las mojoneras usarán este mismo registro. Si el punto se mueve después, aparece "la estaca quedó en el lugar anterior".
8. **Los archivos se guardan intactos,** con su nombre y huella SHA-256.
9. **Nada se borra al momento.** Notas, fotos quitadas, elementos y proyectos van a una papelera; se vacía a mano y dice cuánto se pierde.
10. **Compatible a futuro.** Formato y elementos llevan versión. Una versión más nueva se abre solo para consulta, y los campos que una herramienta no conoce se conservan al guardar.

## Cómo se ve un elemento

Todos comparten el mismo encabezado, y `data` cambia según el tipo:

```json
{
  "id": "…", "project": "…", "type": "stakeout", "schema": 1, "name": "Lotes manzana 4", "revision": 12,
  "system": { "kind": "utm", "zone": 13, "datum": "itrf2008", "epoch": null },
  "created": "…", "updated": "…",
  "geometry": { "type": "FeatureCollection", "features": [] },
  "data": {}
}
```

- **Tipos:** `points`, `stakeout`, `map-file`, `measurement`, `profile`, `map-view`, `calculation`, `parcel` y `document`. Notas, archivos y registros de campo tienen su propia tabla.
- **`system.kind`:** `utm`, `geographic` o `local`. Uno local lleva su propio id y nombre. `epoch: null` es "desconocida"; no se supone. Un cálculo lleva sistema de entrada y de salida; un documento o una vista del mapa, ninguno.
- **`geometry`:** GeoJSON en longitud y latitud, solo para dibujar. Es `null` si no se puede ubicar.

Un punto es igual en todos los tipos:

```json
{
  "id": "…", "name": "V-3", "kind": "vertex", "n": 3000100.25, "e": 400200.50,
  "heights": [{ "value": 1500.75, "type": "orthometric", "reference": "GNSS-GGM10" }],
  "source": { "method": "gnss", "date": "…", "equipment": "…", "base": "…", "accuracy": 0.02 },
  "from": { "element": "…", "point": "…", "n": 3000100.25, "e": 400200.50 }
}
```

- En un sistema geográfico lleva `lat` y `lon` en vez de `n` y `e`. `heights`, `source` y `from` son opcionales.
- **Ids únicos:** hoy Replanteo numera sus puntos 1, 2, 3… y al deshacer puede reutilizar un número, así que un punto nuevo heredaría la marca de otro. Los puntos, líneas y bases pasan a ids únicos, y el borrador actual se convierte una sola vez.
- **Sin datos dobles:** en un elemento, nombre y sistema mandan en el encabezado y no se repiten en `data`.
- **Lo de pantalla no se comparte:** qué base estás viendo y el orden de la tabla quedan en cada dispositivo.
- La especificación completa queda en `docs/project-format.md`, con un proyecto de ejemplo **inventado** en `tests/fixtures/`, porque el repo es público.

## Dónde se guarda

- **Base de JARVIS:** `campo_proyectos` gana la ficha, el sistema, la revisión y la fecha de borrado. Tablas nuevas: `proyecto_elementos`, `proyecto_versiones`, `proyecto_registros` (marcas de campo) y `proyecto_archivos`. Las notas ganan un punto ligado, revisión y fecha de borrado.
- **Archivos:** en `data/proyectos/<id>`, igual que las fotos en `data/campo/`. Hasta 100 MB cada uno.
- **API:** rutas en `/api/proyectos/...`. Las de `/api/campo/...` siguen funcionando; borrar pasa a mandar a la papelera. Los archivos se entregan siempre como descarga, salvo PDF e imágenes comunes, para que un HTML o SVG adjunto no se ejecute dentro de JARVIS.
- **Dos equipos a la vez:** cada guardado dice sobre qué revisión se hizo. Si otro equipo guardó antes, no se sobrescribe: se elige entre ver lo nuevo o guardar lo propio como copia.
- **Cada cosa a su proyecto:** lo abierto se guarda en el proyecto al que pertenece, aunque después cambies el proyecto activo.
- **Notas pendientes de subir:** si su proyecto está en la papelera, no se suben a escondidas: el dispositivo las conserva y avisa para restaurarlo.
- **Actualizaciones por separado:** si SHParro y JARVIS tienen versiones distintas, los campos nuevos que uno no mande se conservan.
- **Versiones:** los guardados automáticos seguidos cuentan como una sola versión cada 30 minutos. Se conservan las últimas 50 por elemento y restaurar una crea otra nueva.
- **Migración:** solo agrega tablas y columnas, y antes copia la base completa.

## Fase 0: respaldo

Es la propuesta que ya está en `../PENDING.md`: la PC con Windows baja cada día, por Tailscale, la base y los archivos nuevos.

- Incluye `data/campo/` y `data/proyectos/`. `api/.env` no se copia.
- Si la PC estuvo apagada, se pone al corriente al encender.
- JARVIS muestra la fecha de la última copia y avisa si tiene más de 3 días.

**Lista cuando:** una copia restaurada en otra carpeta abre con sus notas y fotos.

## Fase 1: formato y herramienta Proyectos

- **Herramienta nueva** `tools/projects/`: lista con buscador y estado; dentro de cada uno, Resumen, Elementos, Archivos, Historial y Papelera.
- **Proyecto activo:** se elige una vez y se ve en la barra superior de SHParro en todas las herramientas, o "Sin proyecto". Usa la misma clave del navegador que Notas de campo (`shparro.activeFieldProject`), así se conserva la elección actual.
- **Archivos:** adjuntar varios, con descripción, y descargar.
- **Listas de puntos:** desde CSV o pegadas de Excel, con el lector de Replanteo, que hoy solo toma nombre, norte y este: se amplía para leer alturas. Pide sistema y procedencia.
- **Notas de campo:** sigue igual y ya no administra proyectos por su cuenta: crear, renombrar y borrar se hacen en Proyectos. Sin JARVIS conserva esos botones. No elige ni crea un proyecto activo sin que lo pidas.
- **Módulo común** `core/project.js`: proyecto activo, guardado automático, aviso de conflicto y "Guardar en el proyecto". Las demás fases solo lo usan.
- El estado siempre a la vista: "Guardado", "Guardando…" o "Pendiente de subir".

**Lista cuando:** los proyectos, notas y fotos actuales siguen completos; un proyecto inventado con un elemento de cada tipo entra y sale de JARVIS idéntico; dos navegadores que editan lo mismo no se pisan; y un proyecto borrado se recupera entero.

## Fase 2: Replanteo

- Varios trabajos por proyecto, en vez de un solo borrador. El borrador actual se ofrece para guardarlo y no se borra hasta que JARVIS confirma.
- El original (CSV o reporte de CivilCAD) queda adjunto, con el trabajo que salió de él.
- **Vista de teléfono:** un punto a la vez, con ángulo y distancia en grande, "Marcado" y "Siguiente", como dice `plan-stakeout.md`.
- **Registro de marcado** según la regla 7, con observación y foto opcionales.
- Traer puntos de otras listas del proyecto, con la regla 6.

**Lista cuando:** un trabajo preparado en la computadora se marca en el teléfono; dos teléfonos marcan a la vez sin perder nada; y mover un punto marcado muestra el aviso.

## Fase 3: ArMAPS

- Grupo "Mi proyecto" en el panel de capas, con un interruptor por elemento: puntos, replanteo, KMZ, mediciones, perfiles y notas con ubicación.
- "Guardar en el proyecto" en cada archivo, medición y perfil. Una medición guardada se puede volver a editar.
- "Guardar esta vista" conserva mapa base, capas y encuadre. Puede haber varias.
- Tocar un elemento muestra su sistema y procedencia, y lo abre en su herramienta.

**Lista cuando:** lo guardado en la computadora aparece igual en otro navegador, y un punto UTM cae donde lo pone un cálculo aparte.

## Fase 4: cálculos y escrituras

- "Guardar en el proyecto" en los resultados de TRAN-ALL, UTM, CEM (puntual y masiva) y Cielo GNSS.
- Un resultado con coordenadas se puede convertir en lista de puntos, ligada al cálculo.
- Cada cálculo se abre en modo consulta, se copia y se baja en CSV. "Repetir" lo abre en su herramienta con la misma entrada.
- **RPP:** "Guardar en el proyecto" conserva siempre folio, partida, inscripción, fecha de consulta y datos devueltos. Junto a cada PDF está la casilla **"Guardar PDF en el proyecto"**, y se puede adjuntar después.

**Lista cuando:** cada resultado reabierto es idéntico al que se vio, y sin la casilla no queda ningún PDF en el servidor.

## Fase 5: ZIP

```text
<clave>-<fecha>.zip
├── README.txt        Qué contiene y cómo leerlo sin JARVIS
├── project.json      El proyecto completo; es lo que se importa
├── manifest.json     Huella SHA-256 de cada archivo
├── exports/          points.csv, stakeout.csv, notes.csv, map.geojson y map.kml
├── files/            Originales, con su nombre
└── photos/           Fotos en tamaño completo
```

- `project.json` incluye historial de marcas y procedencias. Se puede elegir si lleva también las versiones anteriores.
- `exports/` es una comodidad: al importar se ignora.
- **Importar crea siempre un proyecto nuevo;** nunca sobrescribe. Revisa huellas, rutas y tamaños, y si algo falla no deja nada a medias.
- El ZIP lleva datos personales sin cifrar, y la pantalla lo dice.

**Lista cuando:** exportar, importar y volver a exportar da los mismos datos y archivos, y los CSV y KML abren en Excel y Google Earth.

## Fase 6: chat

- Consulta la lista de proyectos, el resumen de uno y el detalle de un elemento: "¿qué falta por marcar en…?", "¿qué altura usé?".
- Solo lee. Contesta con el sistema y la procedencia de cada dato.
- El modelo es un servicio externo: solo recibe una lista fija de campos permitidos. Cliente, contacto, propietarios y contenido de archivos no están en ella. Los nombres de proyectos y elementos y el texto de las notas sí, así que ahí no conviene escribir datos personales.
- Con la búsqueda en internet encendida no puede leer proyectos, como ya pasa con el resto.

**Lista cuando:** contesta bien con un proyecto de prueba y el pedido que sale al modelo solo lleva los campos permitidos.

## Cambios a otros planes

Al aprobar este plan:

- **`plan-stakeout.md`:** el guardado y la vista de teléfono de la fase 1 pasan aquí. La apertura sin señal ya está hecha (`sw.js`). Las demás fases siguen.
- **`plan-parcels.md`:** las fases 3 (respaldo) y 5 (proyecto común) pasan aquí. El cuadro del predio y las mojoneras siguen allá y se guardan con este formato.

## Fuera de este plan

- Contratos, cotizaciones, pagos y gastos.
- Ligar pendientes y recordatorios de JARVIS a un proyecto.
- Entrega a clientes, varios usuarios y permisos.
- Exportar a DXF.

## En cada fase

- Pruebas unitarias en ambos repos con datos inventados, revisión a 1280 y 390 px en claro y oscuro, y `docs/regression-checklist.md` y `docs/user-guide.md` al día.
- Al terminar, el texto de la fase se cambia por una nota corta de lo hecho.
