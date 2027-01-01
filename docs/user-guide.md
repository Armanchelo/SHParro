# Guía de uso de las herramientas

La lee el chat de JARVIS para contestar qué hace cada herramienta y dónde está cada cosa. Una sección por herramienta, con el `id` de `tools.json` como título. Escribe solo lo que ya funciona, con los nombres que se ven en pantalla.

**Variables:** resultados que se guardan en una herramienta para usarlos en otra. El botón «Variables», arriba a la derecha, abre el panel con las Recientes (duran 7 días), las del proyecto activo, las Generales y la Papelera. Ahí se ven sus valores y de dónde salieron, se corrigen, se renombran y se mandan a la herramienta abierta. Se ven en todos los equipos; sin JARVIS solo se puede usar la última copia. Desde la plática de JARVIS se pueden consultar, guardar, corregir con confirmación y abrir en una herramienta; borrarlas se hace en el panel.

## tran-all

- Transforma coordenadas UTM entre NAD27, ITRF92 e ITRF2008 con los servicios oficiales de INEGI (TRANINV y TRANITRF). Zonas UTM 11 a 16. Necesita internet.
- Se elige marco de origen, marco de destino, zona y tipo de Z, y se llena una tabla con ID, Este, Norte y Z. Se puede pegar desde Excel e intercambiar Este y Norte.
- Entre ITRF92 e ITRF2008, y entre NAD27 e ITRF2008, la Z debe ser altura elipsoidal.
- Los resultados se copian para Excel o salen en un reporte para imprimir o guardar como PDF.
- Muestra cuánto se movió cada punto (ΔE, ΔN y desplazamiento, con mínimo, promedio y máximo del lote), la latitud y longitud de destino, los elipsoides de los dos marcos y, en la computadora, un mapa. El reporte impreso no lleva esas columnas.
- No recibe coordenadas geográficas: para eso está el Conversor UTM.
- Variables: el resultado queda solo en Recientes, y «Guardar como variable» le pone nombre. «Usar variable» llena la tabla con puntos guardados.

## utm-converter

- Convierte de UTM a geográficas y de geográficas a UTM, un punto a la vez o una hoja completa pegada desde Excel.
- Datums: WGS84, NAD27, ITRF92, ITRF2008 e ITRF2014. Formatos: grados decimales, grados-minutos-segundos y grados-minutos.
- Los resultados se copian o se descargan en CSV. Funciona sin internet.
- De cada punto da también los tres formatos de ángulo, UTM, factor de escala k, convergencia, claves de las cartas 1:250,000, 1:50,000 y 1:10,000 y ondulación del geoide. Cerca del borde de la zona agrega las coordenadas en la zona vecina. En la hoja, al entrar a una fila convertida se ven sus datos.
- Convergencia: azimut geodésico = azimut de cuadrícula + convergencia.
- En la computadora, un mapa muestra la zona UTM y los puntos; sin internet quedan los puntos y los límites de zona, sin fondo. Con NAD27 las cartas del punto son aproximadas, la hoja no las lleva y no se da la ondulación.
- No cambia de un datum a otro: para eso está TRAN-ALL.
- Variables: lo convertido queda solo en Recientes, y «Guardar como variable» le pone nombre. «Usar variable» llena la hoja con puntos guardados.

## gnss-sky

- Satélites GPS, GLONASS, Galileo y BeiDou en un globo 3D y en la vista del cielo, con DOP y pronóstico de 24 horas para la ubicación del dispositivo o un punto tocado en el globo.
- El cono del globo abarca el cielo sobre la máscara desde tu punto. Las órbitas se dibujan al 40 % de su altura real para que la Tierra se vea más grande; la ficha del satélite da la altura verdadera.
- Filtros por sistema y máscara de elevación de 10°, 15° o 20°. Un deslizador cambia la hora y «Ahora» vuelve al tiempo real.
- Al tocar un satélite salen su ficha y su órbita.
- Avisos GPS con los satélites fuera de servicio, y clima espacial con el índice Kp y el riesgo para RTK.

## armaps

- Visor de mapas. El botón «Capas» abre el catálogo, que tiene buscador; el botón de mapa base cambia entre Calles, Claro, Oscuro, Satélite, Topográfico y Relieve.
- Desde la plática de JARVIS se puede abrir en el lugar que se pida y con las capas que se pidan ya encendidas.
- Cuadrículas de cartas de INEGI (Capas, Divisiones, Cuadrículas cartográficas): 1:50,000 (se ve desde zoom 8) y 1:10,000 (desde zoom 11), con la clave en cada carta. Más lejos dicen «Acércate». Al tocar una carta sale su clave, si INEGI tiene relieve de 5 m, y los botones «Ver relieve 5 m» y «Descargas en CEM».
- La 1:250,000 en ArMAPS es el mosaico de mapas de CONABIO, no una cuadrícula con claves; esa está en CEM.
- Divisiones: estados, municipios (desde zoom 8) y sus nombres, y ejidos y comunidades certificados del RAN, 2021 (desde zoom 8).
- INEGI: catálogo del Mapa Digital v6.1, cuerpos de agua, hidrografía, carreteras, vialidades, caminos, ferrocarril, localidades urbanas y bosques.
- Imágenes de NASA (MODIS, VIIRS, incendios) y relieve sombreado de terrestris (SRTM).
- Estaciones de la RGNA de INEGI, vigentes e históricas, en ITRF2008 época 2010.0. Cada una abre una ficha con coordenadas, equipo, fotos, avisos y los días con RINEX. Se buscan por código o lugar.
- Mis archivos: abre KMZ y KML con puntos, líneas y polígonos. Duran hasta recargar la página. No dibuja imágenes superpuestas ni enlaces de red, y no abre DXF ni SHP.
- Medir: distancias por tramo y total, o área y perímetro, geodésicas. Se pueden copiar.
- Perfil de terreno: se traza un eje de tramos rectos y da cadenamientos, elevaciones, desnivel y pendiente máxima. Usa una carta de 5 m si cubre todo el eje; si no, el CEM. Exporta CSV. No tiene curvas horizontales, secciones transversales ni volúmenes.
- Muestra el relieve que se manda desde CEM, busca lugares y ubica al usuario en el mapa.
- Variables: en «Capas», el grupo «Variables» dibuja los puntos, trazos y cartas guardados; lo encendido sigue al volver, y al tocar un punto sale su ficha. NAD27 se transforma antes con INEGI; las coordenadas locales no se pueden ubicar. Una medida, un polígono, un eje de perfil o una estación RGNA se guardan con «Guardar como variable»; sus vértices sirven como puntos en otras herramientas.
- No exporta lo dibujado o medido a KML ni a DXF.

## cem-elevation

- Elevación del terreno con el Continuo de Elevaciones Mexicano (CEM) de INEGI. Tiene cuatro pestañas.
- Visor de relieve: mapa de color con la elevación bajo el cursor. Resolución de 15 a 120 m, división política (los municipios salen desde zoom 8) y cuadrículas 1:250,000, 1:50,000 y 1:10,000 con sus claves.
- En el visor, al tocar un punto o usar «Mi ubicación» sale la clave de su carta 1:10,000, con «Ver relieve 5 m» y «Descargas». «Mandar a ArMAPS» pasa el relieve al otro mapa.
- «Carta 5 m» abre un archivo BIL de INEGI (el ZIP que termina en `_b.zip`). Las cartas ya descargadas se guardan en el dispositivo.
- Cartas 1:10,000: busca una carta por su clave de 8 caracteres y descarga el modelo de superficie (MDS) o de terreno (MDT) en BIL, ASCII o GRID.
  Con la clave da también sus límites, las cartas 1:50,000 y 1:250,000 que la contienen y sus ocho vecinas, aunque no haya conexión con JARVIS.
  Una carta encontrada se puede guardar como variable (solo su clave) para abrirla después aquí o en ArMAPS.
- Consulta puntual: elevación de una coordenada en grados decimales, ondulación del geoide GGM10 y altura elipsoidal del terreno. Con una altura GNSS da la elevación de ese punto y su diferencia con el terreno.
  Agrega el mínimo, el máximo y el desnivel del terreno alrededor, UTM, factor de escala, convergencia y claves de carta.
- Consulta masiva: lo mismo para una lista pegada desde Excel; se copia o se descarga en CSV.
- En una pantalla grande el visor queda siempre al lado de las otras pestañas: un clic en el mapa llena la coordenada y las consultas se marcan en él.
- «Usar variable» consulta un punto o una lista guardados, también en NAD27 o UTM; «Guardar como variable» guarda los puntos con su elevación para Replanteo o Altimetría.
- El geoide tiene un error estimado de unos 20 cm y pide la altura en ITRF2008 época 2010.0. Para nivelación hay que ligarse a un banco de nivel; la herramienta no hace ese ajuste.

## stakeout

- Prepara puntos para marcarlos con estación total: ángulos y distancias desde una o varias bases, con referencia en 0° o en su azimut.
- Los puntos se abren de CSV, TXT, Excel pegado o el reporte de CivilCAD, se dibujan en el plano o se teclean (también por ángulo y distancia).
- El plano tiene punto, línea, medir, mover y ángulo recto, con deshacer y rehacer.
- «Corregir a terreno» convierte las distancias de cuadrícula UTM a terreno; necesita coordenadas UTM y altura. «Tomar del CEM» pone la altura media de todos los puntos del trabajo; necesita internet y a INEGI solo se le pide el recuadro que los contiene. Junto a la casilla dice qué falta o cuánto cambia la referencia, y la tabla agrega la corrección de cada punto. Suele ser de centímetros: a 1,420 m de altura, unos 5 cm por cada 100 m.
- Un punto medido en campo se agrega con su ángulo y distancia.
- «Hoja de campo» imprime el croquis y la tabla de una base, y «Todas las bases» las imprime juntas. Funciona sin internet y conserva el trabajo al recargar.
- La tabla de radiación da ángulo, distancia, cinta y azimut de cada punto; sus coordenadas están en «Puntos» y en la hoja de campo.
- «Usar variable» trae puntos de otras herramientas, todos o algunos; «Guardar como variable» guarda los del trabajo para usarlos en otra. Si están en otro datum se transforman con INEGI. La altura media también puede venir de una variable.
- Si cambia una variable que el trabajo usó, avisa; «Actualizar» trae el valor nuevo y «Dejar como está» conserva el anterior.
- Solo trabaja en planta. No abre ni exporta DXF, no genera archivos para la estación y no guía al usuario caminando hacia el punto.

## altimetry

- Triangula un levantamiento con elevaciones sin que los triángulos brinquen guarniciones u otros quiebres casi verticales.
- «Abrir puntos» lee TXT, CSV o texto pegado con punto, este, norte y elevación; las columnas se pueden corregir. No necesita códigos de campo.
- «Usar» trae puntos con elevación o una superficie guardada, y «Guardar» guarda los puntos o la superficie como variable. No acepta alturas elipsoidales. Avisa si cambia una variable que usó.
- Reconoce solo los pares arriba/abajo (a 30 cm o menos, con 5 cm o más de desnivel). Se pueden separar o formar desde la ficha del punto.
- «Línea»: clic en los puntos de arriba de cada guarnición, y la de abajo se hace sola. «Terminar» o Esc terminan la línea; clic en el primer punto la cierra.
- Sugiere guarniciones con líneas punteadas, que no cambian la superficie. Al tocar una se elige «Aceptar» o «Descartar»; también están en «Datos». Puede fallar en cruces y retornos, y solo usa pares arriba/abajo.
- «Invertir lado» cambia hacia dónde queda la parte baja. Si dos líneas se cruzan, marca dónde y no triangula hasta corregirlo.
- «Límite» y «Lado máximo en la orilla» quitan triángulos de terreno que no se midió.
- Señala elevaciones que se apartan mucho de sus vecinas y deja sacarlas de la superficie. Nunca cambia los puntos medidos.
- «Mapa» pone una imagen satelital u otro mapa detrás del plano. Pide la zona UTM la primera vez; la imagen, la zona y la opacidad se cambian en «Datos». Necesita internet y coordenadas en ITRF o WGS84, no NAD27 ni locales. Es solo referencia: puede estar corrido varios metros y no va en el DXF.
- «3D» muestra la superficie como un sólido que se gira arrastrando. Se mueve con dos dedos, el botón derecho o Mayús, y se acerca con la rueda o pellizcando. Tiene vista desde arriba, exageración vertical rotulada e interruptores de triángulos, curvas y quiebres. Las líneas se dibujan en planta, no en 3D.
- «Datos» abre y cierra el panel con las líneas, el intervalo de curvas, la orilla y la tabla de puntos; cerrado, el plano ocupa toda la ventana.
- Funciona sin internet y conserva un trabajo al recargar.
- «Curvas de nivel»: se elige el intervalo y sale una maestra cada cinco. Los botones «Curvas» y «Triángulos» las muestran u ocultan. No se suavizan.
- «DXF» descarga puntos, nombres, líneas de quiebre, triángulos (3DFACE) y curvas con su elevación, en capas separadas. Triángulos, puntos y curvas usan las capas de fábrica de CivilCAD (CVL_TRI, CVL_PUNTO, CVL_CURV_D y CVL_CURV_G), así que CivilCAD puede usar la triangulación directamente; si se cambió su variable CAPTRIT, hay que mover los triángulos a esa capa. Los puntos excluidos no van.
- En CAD conviene usar los triángulos o las curvas del DXF: volver a triangular solo con los puntos repite el problema de la guarnición.
- No calcula volúmenes ni perfiles y no rotula las curvas en el DXF.

## field-notes

- Notas de campo por proyecto, cada una con título, categoría, descripción y al menos una foto con la ubicación del dispositivo.
- Cada nota guardada muestra la latitud, longitud, precisión y UTM de su primera foto con ubicación.
- Dentro de JARVIS se guardan en el servidor y se ven desde cualquier dispositivo. Sin señal la herramienta abre con los proyectos conocidos y solo muestra las notas pendientes; las nuevas se suben solas al volver.
- Se pueden editar y borrar notas, ordenar fotos y crear, renombrar o eliminar proyectos.

## table-extract

- Abre PDFs o carpetas, muestra sus páginas y permite asignar una plantilla JSON a cada página. Los PDFs no salen del navegador.
- De cada página dice el tamaño, cuántas palabras trae o si parece escaneada; del archivo, su título, autor, programa y fecha.
- Todavía no extrae datos, no exporta a Excel y no lee PDFs escaneados: solo está hecha la primera fase.

## rpp

- Consulta un predio del Registro Público de la Propiedad de Chihuahua por folio real, uno a la vez, y ve o descarga su agregado y su inscripción en PDF.
- Pide iniciar sesión con la cuenta del RPP; las credenciales no se guardan. Solo funciona dentro de JARVIS.
