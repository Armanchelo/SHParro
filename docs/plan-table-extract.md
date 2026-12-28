### Extractor de tablas (`tools/table-extract/`)

Extractor general de datos de PDFs a Excel mediante plantillas JSON. Solo está hecha la fase 1: visor, carga de carpeta o PDF, lista de páginas, biblioteca de plantillas y asignación manual de plantilla por página.

Reglas de diseño ya decididas:

- Corre solo en el navegador, con HTML, CSS y JS. No usa Python, Node ni backend, y los PDFs no salen del navegador. Las bibliotecas son pdf.js (ya en `vendor/`), Tesseract.js para OCR y SheetJS para XLSX.
- Es general: no está atada a formatos ni páginas específicas. Debe poder agregar formatos nuevos sin cambiar el motor.
- Cada página recibe su propia plantilla, y las páginas sin plantilla no se procesan.
- Las plantillas se guardan, importan y exportan como JSON. Llevan `version`, `id`, `nombre`, `descripcion`, `pagina_base {ancho, alto}`, `campos[]`, `tablas[]`, `layout_excel {hojas[]}` y `opciones {usar_buffer, buffer_default {x, y}, usar_ocr_como_respaldo}`.
- Las coordenadas son relativas al tamaño de la página, para tolerar cambios de resolución o escala.
- Las tablas tienen nombre definido por el usuario y celdas con nombres automáticos. La primera versión no usa encabezados de tabla automáticos.
- Genera un Excel por PDF. Cada página y cada tabla pueden ir en su propia hoja.
- Los bounding boxes tienen buffer.
- El soporte inicial es para PDFs digitales.
- El error de una página no cancela el lote. Las operaciones pesadas usan Web Workers y no modifican los archivos originales.

Fases pendientes:

- **Fase 2, editor de campos:** crear, mover, redimensionar y eliminar bounding boxes. Cada uno lleva nombre de atributo y buffer configurable. Guarda y carga la plantilla en JSON y extrae el texto digital de cada campo.
- **Fase 3, editor de tablas:** área total, número de filas y columnas, y divisiones que se ajustan con el mouse. Genera las celdas automáticamente con nombres `TablaXX_FilaXX_ColumnaXX` y conserva las coordenadas de cada celda.
- **Fase 4, diseñador de Excel:** cuadrícula de salida, asignación de atributos a celdas, configuración de hojas, combinación de celdas, vista previa y exportación a XLSX.
- **Fase 5, procesamiento y revisión:**
  - Procesa un PDF o una carpeta, con barra de progreso.
  - Muestra un resumen de páginas procesadas, omitidas y advertencias.
  - Infiere tipos de datos y marca baja confianza.
  - Tiene una pantalla de revisión con la página de origen, la caja resaltada, el texto detectado y el valor corregido, y exporta el resultado corregido.
- **Fase 6, a futuro:**
  - OCR (Tesseract.js) para PDFs escaneados.
  - Detección automática de tablas y sugerencia de plantilla.
  - Campos detectados por etiqueta.
  - Encabezados de tabla configurables.
  - Reglas de validación por formato.

La herramienta queda completa cuando se puede:

1. Cargar una carpeta.
2. Asignar plantillas por página.
3. Crear campos y tablas visualmente.
4. Guardar la plantilla en JSON.
5. Diseñar el Excel.
6. Procesar un PDF y una carpeta.
7. Generar un Excel por PDF.
8. Marcar problemas para revisión.
9. Hacerlo todo localmente en el navegador.
