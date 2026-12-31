# Checklist de regresión funcional

Inventario de lo que cada herramienta debe seguir haciendo después de cualquier cambio de interfaz. Prueba cada punto abriendo la herramienta directamente (`/tools/<id>/`) y desde la shell (`/#tool=<id>`). Prueba también dentro de JARVIS (`/shparro/`), donde las herramientas usan su API.

## Shell

- [ ] Carga el registro desde `tools.json`; si falla, usa el respaldo interno y avisa.
- [ ] `#tool=<id>` abre la herramienta al cargar la página; un id inexistente muestra un error.
- [ ] Búsqueda de herramientas con `Ctrl+K` / `⌘K` y cierre con `Escape`.
- [ ] Indicador de conexión online/offline que cambia en vivo.
- [ ] Abrir la herramienta en una pestaña nueva.
- [ ] Sin conexión (teléfono en modo avión, tras haber abierto SHParro una vez): la portada y las cinco herramientas marcadas «Funciona sin conexión» abren y trabajan; al volver la red, un cambio publicado se ve al recargar.
- [ ] Dentro de JARVIS aparece "Volver a JARVIS" en la barra lateral; fuera de JARVIS, no.
- [ ] La sección SHParro de la portada de JARVIS lista todas las herramientas disponibles.

## Casillas y deslizadores

- [ ] En Firefox y en Chrome o Edge: la casilla activa es azul con palomita, la inactiva se distingue del fondo, y la deshabilitada se ve apagada.
- [ ] El deslizador se arrastra y responde a las flechas; ambos muestran el anillo de foco con `Tab`.

## Uso de la pantalla (todas menos ArMAPS, Altimetría y Cielo GNSS)

- [ ] A 1920 × 1080 dentro de la shell la herramienta llena la ventana y la página no se desplaza; con 200 filas se desplaza la tabla.
- [ ] A 1280 × 720 y a 390 px vuelve al orden vertical, sin desbordamiento horizontal. A 390 px no aparece el mapa de puntos ni se piden sus teselas.
- [ ] Conversor UTM sin internet: el mapa muestra zonas y puntos sin fondo.
- [ ] Al copiar o bajar CSV, las columnas nuevas van al final (Conversor UTM, TRAN-ALL, CEM); el reporte de TRAN-ALL conserva sus nueve columnas.
- [ ] CEM: al pasar la ventana de grande a chica y al revés, las pestañas y el visor siguen funcionando.

## Transformación INEGI (`tran-all`)

- [ ] Configuración obligatoria: marco origen, marco destino, zona UTM (11–16) y tipo de Z.
- [ ] Tabla editable ID / Este / Norte / Z: agregar fila, eliminar fila, limpiar, intercambiar Este/Norte.
- [ ] Pegar desde Excel varias filas y columnas a partir de la celda activa; detecta y omite encabezados.
- [ ] Números con coma o punto decimal y separadores de miles (`2,345,678.12`, `2.345.678,12`).
- [ ] El botón Transformar se habilita sólo con configuración completa y al menos un punto válido.
- [ ] Rutas: marcos iguales (sin consulta); NAD27↔ITRF92 (TRANINV por punto); ITRF92↔ITRF2008 (TRANITRF por lote + ZIP); NAD27↔ITRF2008 (encadenado).
- [ ] Dentro de JARVIS, el ZIP de TRANITRF se descarga por `/api/inegi/tranitrf/descarga`.
- [ ] TRANITRF exige altura elipsoidal; con otro tipo de Z muestra el error.
- [ ] Reintento único de TRANINV y tiempo máximo de 30 s por solicitud.
- [ ] Resultados con estado y advertencia por punto; mensajes del proceso.
- [ ] Copiar resultados para Excel (con encabezados) y generar reporte HTML en una pestaña nueva (al imprimir o guardar como PDF: hoja horizontal, sin botón, con las 9 columnas completas y los encabezados en cada página).

## Conversor UTM (`utm-converter`)

- [ ] Modos UTM → geográficas y geográficas → UTM.
- [ ] Datum de origen WGS84, NAD27 (Clarke 1866), ITRF92, ITRF2008, ITRF2014 con ficha descriptiva.
- [ ] Conversión individual con 6 decimales y salida DMS; zona y hemisferio.
- [ ] Formatos geográficos DD, DMS y DMM.
- [ ] Validaciones: zona 1–60, latitud −80°–84°, longitud dentro de la zona.
- [ ] Hoja de coordenadas: pegar desde Excel, intercambiar columnas, limpiar, convertir hoja.
- [ ] Copiar resultados (TSV) y descargar CSV con BOM.

## Consulta CEM (`cem-elevation`)

- [ ] **Visor de relieve** (pestaña por defecto): mapa de color del CEM; al pasar el mouse (o tocar, en móvil) muestra elevación y coordenadas; leyenda con min/max de la vista y la resolución usada. En CDMX el valor bajo el cursor coincide con la consulta puntual (**2229 m**).
- [ ] El relieve calza con el mapa base a zoom amplio (p. ej. la costa del Golfo), no solo en CDMX; el agua queda transparente (sin dato).
- [ ] Dentro de JARVIS, el relieve llega por `/api/inegi/cem/relieve` con `Content-Encoding: gzip`, y reabrir la misma vista no lo descarga. Si esa ruta falla, se pide directo a INEGI y el mapa se ve igual. Aplica también a ArMAPS (relieve recibido y perfil).
- [ ] Selector de resolución (Auto/15…120) y opacidad; al mover/zoom se recarga (con "cargando" y cancelando la petición anterior).
- [ ] **Visor quieto**: sin mover el mapa, el relieve se pide una sola vez (pestaña Red), a pantalla completa y en ventana chica.
- [ ] **Carta 5 m**: en Cartas, "Ver esta carta de 5 m en el visor" (dentro de JARVIS) la pinta remapeada (envolvente con esquinas transparentes por el giro UTM); también se puede cargar un `_b.zip` local (solo BIL `_b`, no `_as`/`_gr`; sin JARVIS). "Volver al CEM nacional" regresa al WCS. Reabrir la misma carta no la vuelve a descargar. El modelo de terreno (MDT) también funciona. En iOS, el selector permite elegir el `.zip` (MIME en `accept`; probar en el iPhone).
- [ ] **Mandar a ArMAPS** manda la vista WCS (bbox) o la carta (clave) al visor de ArMAPS.
- [ ] **Mi ubicación**: pide permiso, centra el visor, deja el pin con elevación, coordenadas, UTM y "Mi ubicación · ±N m", y dibuja el círculo de precisión. Debajo del mapa sale la clave de la carta 1:10,000 (también al hacer clic en el mapa), con "Ver relieve 5 m" y "Descargas". Si hay una carta abierta y la ubicación cae fuera, vuelve al CEM nacional. Permiso denegado: mensaje legible.
- [ ] **División política y cuadrícula**: los estados se ven siempre y los municipios desde zoom 8, sobre el relieve. Cuadrícula 1:250,000, 1:50,000 o 1:10,000 con sus claves (Chihuahua: `H13-10`); al elegirla acerca el mapa si hace falta, y al alejarse avisa.
- [ ] **Caché de cartas** (IndexedDB `SHParroCartas`): una carta ya descargada se abre sin pedirla a JARVIS, también tras recargar y en ArMAPS (aun sin JARVIS). "Borrar caché (N · X MB)" aparece solo si hay cartas y las borra.
- [ ] Cartas 1:10,000 (dentro de JARVIS): clave de 8 caracteres (`E14A39F2`), modelo (MDS/MDT), resolución (5 m / 1.5 m); lista de productos con un botón por formato (BIL, ASCII, GRID) que descarga el ZIP. Fuera de JARVIS: error legible y enlace al catálogo oficial.
- [ ] Consulta puntual WCS con resolución 15–120 m; valida cobertura de México; muestra elevación y enlace al raster. Un punto sobre el mar (nodata = 32767) dice "sin elevación válida", no reporta 32767 m.
- [ ] **Geoide y altura GNSS**: en 28.64, -106.08 (CEM 15 m) da terreno 1,416.00, N −24.28 y elipsoidal 1,391.72; con altura GNSS 1393 da elevación 1,417.28 y diferencia 1.28. Si el CEM no responde, la elevación GNSS sale igual. Altura no numérica: mensaje legible.
- [ ] Consulta masiva: pegar latitud, longitud y altura GNSS opcional desde Excel, consultar (CEM 15 m), copiar resultados y descargar CSV con las columnas del geoide.

## ArMAPS (`armaps`)

- [ ] Mapa Leaflet centrado en México (centro distinto en móvil) con escala métrica.
- [ ] Mapas base: calles, claro, oscuro, satélite, topográfico, relieve.
- [ ] Capas WMS de INEGI, CONABIO, NASA GIBS (WMS con fecha de ayer) y terrestris; capa WMTS de GIBS.
- [ ] **Ejidos y comunidades** (Divisiones): por debajo de zoom 8 dice "Acércate" y no pide imágenes; desde zoom 8 se ve el contorno naranja y desde zoom 12 el nombre del núcleo.
- [ ] **Cuadrículas de cartas** (Divisiones): 1:50,000 desde zoom 8 y 1:10,000 desde zoom 11, con la clave en cada carta; más lejos dicen "Acércate". Clic en una carta abre su ficha con la clave (copiar), si INEGI tiene relieve de 5 m, "Ver relieve 5 m" (cae dentro de la carta marcada) y "Descargas en CEM" (abre CEM con la búsqueda hecha). Con Medir o Perfil abiertos, el clic es de la herramienta.
- [ ] Catálogo dinámico de Mapa Digital v6.1 desde GetCapabilities (por `/api/inegi/mdm61/capacidades` dentro de JARVIS), con estado del servicio. Reabrir ArMAPS antes de 6 h no lo descarga otra vez.
- [ ] Estado por capa: cargando / visible / sin respuesta (reintento a los 15 s).
- [ ] Búsqueda de capas por nombre, fuente, grupo, tipo de servicio y palabras clave (sin acentos).
- [ ] Búsqueda de lugares con Nominatim (México) y vuelo al resultado.
- [ ] Zoom, ubicación GPS con círculo de precisión y mensajes de error de permisos.
- [ ] Coordenadas del cursor (lat/lon) en EPSG:4326.
- [ ] Geodesia → RGNA · INEGI: 31 estaciones vigentes (28 INEGI + 3 cooperativas: IIEG, IMIP, IMIE) y 2 históricas (ICMX, CULC), con forma distinta para cada tipo y código visible desde el zoom 7.
- [ ] La leyenda dice **ITRF2008 · época 2010.0** y si los datos vienen de INEGI en vivo o de la copia local (`rgna-snapshot.json`, se usa si INEGI no responde).
- [ ] Buscar "COL2" o "colima" en el buscador de capas lista la estación; al elegirla enciende la capa, vuela a ella y abre la ficha.
- [ ] Ficha: marco y época en el bloque de coordenadas, copia con marco y época, avisos (COL2 y MEXI: sismo; IGDL: reubicación de ICMX), equipo, dos fotos, log IGS con historial y XYZ aproximada rotulada como no oficial, fuentes.
- [ ] Dentro de JARVIS la ficha muestra la ventana de días RINEX del portal y sus avisos (UQRO); fuera de JARVIS explica que hace falta JARVIS y deja el enlace al portal.
- [ ] La estación seleccionada no queda tapada por la ficha (derecha en escritorio, hoja inferior en móvil); `Escape` la cierra.
- [ ] Mis archivos: cargar KMZ o KML (arrastrar o elegir) dibuja puntos/líneas/polígonos con sus colores, sobre los WMS (p. ej. encima de MODIS), y encuadra el mapa al dato.
- [ ] Un KML con un punto en las coordenadas de COL2 cae sobre el marcador RGNA COL2 (sin invertir lon/lat).
- [ ] El archivo aparece en "Activas" con "ir a" (vuela a sus límites) y quitar; al quitarlo desaparece del mapa.
- [ ] Popup con nombre, descripción (solo texto, sin HTML) y ExtendedData; un KMZ con `<description>` que traiga `<script>`/`onerror` **no** ejecuta nada.
- [ ] El popup se lee bien y no queda bajo la barra de búsqueda.
- [ ] KMZ con GroundOverlay o NetworkLink: aviso de que no se dibuja, sin romper el resto.
- [ ] En iOS, el selector permite elegir KMZ (requiere los MIME en `accept`; probar en el iPhone).
- [ ] **Relieve del CEM** mandado desde la herramienta CEM: aparece como capa "Relieve/Carta CEM" en pane propio (bajo los WMS y los archivos), con elevación bajo el cursor en la barra de coordenadas; "ir a", quitar y opacidad funcionan aun mientras carga (no rompe).
- [ ] **Medir** (regla), modo Distancia: clic/toque pone vértices, doble clic sobre el último o «Terminar» cierra; rótulo por tramo y total geodésico GRS80 (m o km); Deshacer, Continuar, Copiar (TSV por tramo), borrar. `Escape` termina y luego cierra; la línea queda en el mapa. Medir y Perfil se excluyen entre sí.
- [ ] **Medir**, modo Área: con 3 o más vértices da el área geodésica GRS80 (m² bajo 1 ha, ha hasta 10,000 ha, luego km²), los m² completos y el perímetro. Se cierra con clic en el primer vértice, doble clic o «Terminar»; con 2 vértices el doble clic no borra nada. Cambiar entre Distancia y Área conserva los vértices. Si el contorno se cruza, avisa y no da área. Copiar da lados, perímetro y área en m² y ha.
- [ ] **Perfil de terreno**: el alineamiento (solo tangentes, cuadrícula UTM de la zona del primer PI) muestra cadenamientos `0+000` perpendiculares al eje, nunca de cabeza, con intervalo automático por zoom (10, 20, 50, 100, 200, 500, 1000 m) o fijo; el final lleva su cadenamiento exacto (`2+617.37`). Aviso si sale de la zona UTM.
- [ ] Al terminar el trazo aparece el panel inferior con la fuente ("Carta LiDAR 5 m" si una carta cargada cubre toda la línea; si no, "CEM 15 m (WCS INEGI)", o 30/60 m con aviso en líneas muy largas), estadísticas (longitud, mín./máx., desnivel, ascenso/descenso, pendiente máx.), rejilla, cadenamientos del eje X (el intervalo fijo de la planta, o en Auto uno según la longitud), PI rayados y `V n×`.
- [ ] Exageración Auto (ajusta el relieve) o 1/2/5/10/20× (si no cabe, la gráfica crece y se desplaza en vertical). CSV con cadenamiento, distancia, E/N, zona, lat/lon y elevación. Plegar el panel baja coordenadas, leyenda y escala con él.
- [ ] Station tracker: cerca del eje en planta (≤ 24 px) muestra `Est. · Desv. Der./Izq. · Elev.` y mueve el cursor del perfil; sobre el perfil mueve el punto en planta. En táctil, tocar o arrastrar en horizontal sobre el perfil lo mueve.
- [ ] Arrastrar un PI recalcula longitud, cadenamientos y perfil al soltar; cargar o quitar una carta 5 m vuelve a pedir el perfil. Sin datos (fuera del CEM) muestra huecos y el aviso.

## Notas de campo (`field-notes`)

- [ ] Datos en IndexedDB `SHParroFieldNotes` v1 (stores `projects` y `notes`) y proyecto activo en `localStorage["shparro.activeFieldProject"]`. **No cambiar estos nombres**: conservan los datos existentes.
- [ ] Proyecto por defecto "Proyecto de campo"; crear, renombrar (2–80 caracteres) y eliminar proyecto con sus notas.
- [ ] Sin IndexedDB: modo de sesión con aviso de error.
- [ ] Nota: título obligatorio, categoría, descripción, al menos una imagen.
- [ ] Al adjuntar imágenes se pide la ubicación una vez por sesión; si falla, permite continuar sin coordenadas o cancelar.
- [ ] Imágenes: vista previa, coordenadas y precisión, reordenar (botones y arrastre) y eliminar.
- [ ] Dentro de JARVIS la lista descarga miniaturas (`/miniatura`), no las fotos; tocar una abre la original en otra pestaña. Una foto anterior sin miniatura la genera la primera vez.
- [ ] Editar, cancelar edición y eliminar nota con confirmación.
- [ ] Dentro de JARVIS: el estado dice "Guardado en JARVIS" y las notas aparecen en otro dispositivo.
- [ ] Sin conexión: la nota se guarda como "Pendiente de subir a JARVIS" y se sube sola al volver la señal.
- [ ] Abierta desde cero sin conexión: aparecen los proyectos de JARVIS y el aviso «Sin conexión con JARVIS»; al volver, la nota queda en su proyecto y no se borra lo que se estaba escribiendo.
- [ ] Notas creadas antes en el dispositivo: aparece el aviso "Subir a JARVIS" y, al usarlo, pasan con su proyecto y fotos.

## Replanteo (`stakeout`)

- [ ] "Abrir puntos" acepta CSV, TXT, pegado de Excel y el reporte de CivilCAD; exige zona (o locales) y datum, muestra vista previa y señala las filas que no se pudieron leer.
- [ ] El reporte de CivilCAD deja lista la base. Puntos de otra zona o datum no se combinan; los repetidos no se duplican.
- [ ] Plano: elegir, punto, línea encadenada, medir, mover, ángulo recto, acercar y encuadrar; con el mouse y con dos dedos.
- [ ] Puntos tecleados, por ángulo y distancia, editados y borrados; deshacer y rehacer recuperan cada paso.
- [ ] Varias bases, cada una con sus puntos; referencia en 0° o en su azimut.
- [ ] «Tomar del CEM» pone la altura media y dice de cuántos puntos y el rango; se desactiva sin UTM o sin puntos; Deshacer la quita; sin internet o con la zona equivocada avisa y no cambia la altura.
- [ ] "Corregir a terreno" solo con UTM y altura (si falta algo, lo dice junto a la casilla): cambia todas las distancias, muestra cuánto cambió la referencia, la columna «Corrección», k, F y C, y avisa del factor de la estación.
- [ ] Punto medido en campo: al radiarlo desde la misma base devuelve el ángulo y la distancia tecleados.
- [ ] "Hoja de campo" y "Todas las bases": fondo blanco, croquis y tabla completos, una base por hoja (más si no caben los puntos). También desde la shell.
- [ ] Recargar conserva el trabajo.

## Altimetría (`altimetry`)

- [ ] "Abrir puntos" acepta TXT, CSV y pegado con punto, este, norte y elevación; propone las columnas, muestra vista previa y señala las filas ilegibles.
- [ ] Con un trabajo abierto, avisa antes de reemplazarlo; Deshacer lo recupera.
- [ ] Reconoce los pares arriba/abajo; se pueden separar y formar desde la ficha del punto.
- [ ] Elevaciones raras: se pueden sacar de la superficie o dar por buenas.
- [ ] Línea: encadenar, terminar con «Terminar» o Esc, cerrar en el primer punto, continuar, invertir lado y borrar; deshacer y rehacer recuperan cada paso.
- [ ] Líneas sugeridas: punteadas, sin efecto en la superficie ni el DXF; aceptar, alargar una ya dibujada, descartar (no regresa al recargar) y deshacer.
- [ ] «Mapa»: apagado no hace peticiones; pide la zona la primera vez; los puntos caen en su lugar al acercar y mover; muestra la atribución; avisa sin internet y con coordenadas locales. Abrir otro levantamiento lo apaga.
- [ ] «3D»: se desactiva sin superficie; girar, mover y acercar con mouse, dedos y teclado (el giro vertical va al revés con el dedo que con el mouse); desde arriba y «Ver todo»; la exageración siempre rotulada y el norte gira; al volver, el plano conserva su encuadre.
- [ ] Dos líneas cruzadas se marcan en el plano y no hay triángulos hasta corregirlas.
- [ ] Informa los puntos de abajo que acomodó y cuánto; la tabla conserva lo medido.
- [ ] Límite y lado máximo recortan la orilla.
- [ ] El plano llena la ventana; «Datos» abre y cierra el panel sin taparlo ni cortar la línea en curso, y en computadora recuerda cómo quedó.
- [ ] Con el panel cerrado, los cruces y las elevaciones raras se avisan sobre el plano.
- [ ] Al elegir un punto, en el plano o en «Datos», la ficha no lo tapa. En el teléfono la ficha sale abajo y el panel se cierra.
- [ ] Curvas: cambiar el intervalo las recalcula; una maestra rotulada cada cinco; avisa si el intervalo es inválido, demasiado chico o no da curvas.
- [ ] «Triángulos» y «Curvas» se muestran y ocultan por separado.
- [ ] «DXF» se desactiva sin superficie; el archivo abre en AutoCAD con sus capas (`CVL_` de CivilCAD, y `ALT_NOMBRES` y `ALT_QUIEBRES`) y elevaciones.
- [ ] Recargar conserva el trabajo.

## Extractor de tablas (`table-extract`)

- [ ] Añadir PDFs y carpetas; omite duplicados (nombre + tamaño + fecha) y marca los PDFs ilegibles.
- [ ] Lista de documentos y miniaturas de páginas; seleccionar documento y página.
- [ ] Visor con página anterior/siguiente y zoom 50 %–250 %.
- [ ] Plantillas: carga inicial de `templates.json`, importar JSON (arreglo o `{plantillas: []}`), descargar JSON, asignar plantilla a la página activa.
- [ ] Estado de página: sin plantilla / plantilla asignada.

## Cielo GNSS (`gnss-sky`)

- [ ] Pide la ubicación del dispositivo; con permiso muestra "Mi ubicación (±N m)". Sin permiso usa Chihuahua, Chihuahua y lo indica con el borde ámbar y el texto de "Sistemas".
- [ ] El menú de ubicación cambia a "JARVIS (servidor)" (solo dentro de JARVIS) o a un punto tocado en el globo.
- [ ] Los 4 sistemas se distinguen por forma, color y prefijo (● G, ▲ R, ◆ E, ■ C) en el globo, el cielo, los chips y las gráficas.
- [ ] Dentro de JARVIS, las imágenes de la Tierra llegan por `/api/espacio/tierra/...` y no se descargan al reabrir; fuera de JARVIS llegan directo de la NASA.
- [ ] Los filtros de sistema cambian el globo, el cielo, el DOP y el pronóstico.
- [ ] El cono sale al abrir, cambia con la máscara y la ubicación, los satélites con etiqueta quedan dentro, y no estorba para elegir un punto del globo.
- [ ] La máscara (10°, 15° o 20°) cambia los visibles, el DOP y el pronóstico.
- [ ] El deslizador mueve el globo, el cielo, el DOP y el cursor de las gráficas; "Ahora" vuelve al tiempo real.
- [ ] Tocar un satélite abre su ficha y dibuja su órbita; Esc la cierra.
- [ ] Avisos GPS: muestra los PRN fuera de servicio y los excluye del DOP.
- [ ] Clima espacial: riesgo RTK, gráfica de Kp con el pronóstico rayado.
- [ ] "Desde JARVIS" compara el PDOP del servidor con el tuyo.
- [ ] Fuera de JARVIS: carga las órbitas de CelesTrak y el Kp de NOAA directo, y explica que no hay avisos.
- [ ] **Pendiente:** el PDOP y los visibles coinciden con Trimble GNSS Planning Online para el mismo punto y fecha.
- [ ] **Pendiente:** en el iPhone, el globo se mueve con fluidez y el permiso de ubicación funciona en Safari dentro de la shell.

## Visor de escrituras RPP (`rpp`)

- [ ] Fuera de JARVIS: muestra el aviso "necesita JARVIS" y oculta el login.
- [ ] Dentro de JARVIS: login con usuario y contraseña; error del RPP legible y permanece en la pantalla de acceso; "Sesión iniciada" al entrar.
- [ ] Búsqueda por folio real (solo numérico); 404 → "No se encontró el folio real N".
- [ ] Ficha del inmueble: campos destacados (domicilio, superficie con unidad, inscripción, libro, sección, partida, vigente/vendido/tiene agregado) y "Ver todos los campos". `M²` se ve bien (no mojibake).
- [ ] "Ver agregado" se desactiva si el predio no tiene agregado (`TIENE_AGREGADO != "S"`).
- [ ] Visor pdf.js: agregado e inscripción con páginas (anterior/siguiente), zoom, descargar y cerrar.
- [ ] Si la sesión del RPP caduca (401), vuelve al login con aviso.
- [ ] Solo un predio a la vez: no hay descarga en lote (no se replica `main.py`).
