# Plan: replanteo

Herramienta nueva para preparar el marcaje de puntos por radiación: subes o dibujas puntos, eliges una línea base y obtienes ángulos y distancias. Después, el teléfono te guía caminando hacia cada punto.

**Estado:** aprobado y en curso. Rama `replanteo` y un commit por fase; la fase 1 va en tres pasos. Las fases 1, 3 y 4 también tocan JARVIS. Es independiente de `plan-parcels.md`: ninguno necesita al otro. Al terminar sigue `plan-cad.md` (cuadro de construcción, división por superficie y comandos de edición).

| Fase | Resultado | Tamaño |
|---|---|---|
| 1 | Puntos, línea base y radiación, en hoja impresa y en el teléfono | Grande |
| 2 | Abrir DXF | Media |
| 3 | En campo: minimapa con brújula y distancia | Chica |
| 4 | Dos teléfonos y código de trabajo | Grande |
| 5 | Lotes, revisión de lo marcado y puntos calculados | Grande |

## Decisiones

Propuestas; corrige las que no te sirvan.

| Tema | Propuesta |
|---|---|
| Dónde vive | Herramienta nueva, "Replanteo", con un plano propio |
| Alcance | Dibujo básico de puntos y líneas. No es un CAD completo: sin cotas, bloques, capas propias ni exportar a DXF |
| Equipos | Solo estación total. Con RTK no se usa: la colectora ya trae su propia guía |
| Alturas | Solo planimétrico |
| Pasar datos a la estación | A mano, como hoy con el reporte de CivilCAD. No se generan archivos para la estación |
| Teléfono | Guía rápida para orientarse más o menos; el marcaje siempre lo guía la estación total |
| Pantalla (pendiente) | Pasar a una distribución como la de Altimetría, con la mayor vista posible: el plano llena la ventana, los controles flotan encima y los datos van en un panel que se abre y cierra. Patrón «Plano a ventana completa» en `docs/design-guide.md` |

## Fase 1: puntos y radiación

Herramienta nueva `tools/stakeout/`: subes o dibujas puntos, eliges una línea base y obtienes ángulos y distancias para la estación total.

**Avance:**

1. **Cálculo y lectores: listo.** `radiation.js` (radiación, estación auxiliar, factores, comprobar base), `points.js` (CSV, columnas y avisos), `civilcad.js` (reporte) y `tests/stakeout.test.mjs`.
2. **Plano, dibujo y hoja impresa: listo.** La herramienta ya aparece en el menú. El trabajo en curso se guarda solo en el navegador como borrador (`shparro.replanteo.draft`), uno a la vez; el paso 3 debe pasarlo al guardado nuevo.
3. Guardado en JARVIS, vista de teléfono y apertura sin señal.

- **Subir puntos:** por CSV o pegados desde Excel, con vista previa para decir qué columna es norte y cuál este. Pregunta si son UTM (con zona y datum) o locales, y avisa de nombres repetidos y puntos encimados.
- **Abrir un reporte de CivilCAD:** el TXT de "Estacado de puntos por radiación" ya trae puntos, estación y referencia, así que el trabajo queda listo sin teclear. El archivo no viene en UTF-8 y norte y este pueden venir pegados, sin espacio. Al abrirlo recalcula y avisa si algún ángulo o distancia no coincide con el reporte. Pregunta zona y datum, como con el CSV.
- **Dibujar puntos:** con un clic, tecleando coordenadas, o por ángulo y distancia desde otro punto. El cursor se pega a los puntos y líneas que ya existen, y se puede forzar ángulo recto. Se numeran solos y se pueden mover, renombrar y borrar, con deshacer.
- **Exactitud al dibujar:** un clic libre queda donde cayó el cursor. Por eso cada punto muestra sus coordenadas y se pueden corregir tecleando.
- **Plano:** acercar, mover, seleccionar puntos, unirlos con líneas y medir entre ellos. Se puede empezar en blanco, con coordenadas locales.
- **Línea base:** punto ocupado y punto de referencia, con la referencia en 0°00'00" o en su azimut. Da el ángulo a la derecha y la distancia horizontal a cada punto.
- **Varias estaciones:** un trabajo admite varias bases, cada una con sus puntos, porque rara vez se ve todo desde un solo lugar.
- **Recalcular en campo:** si no puedes plantarte donde pensabas, eliges en el teléfono otro punto ocupado u otra referencia y tienes los ángulos nuevos al momento.
- **Estación auxiliar:** tecleas el ángulo y la distancia medidos a un punto nuevo, se calculan sus coordenadas y ya sirve como estación. Queda señalado como medido en campo, para no confundirlo con los del diseño.
- **Distancias:** los puntos suelen salir de escrituras o cartografía, que muchas veces no dicen si las distancias son de terreno o de UTM. Por defecto se usa la distancia de las coordenadas, igual que CivilCAD. Un interruptor "Corregir a terreno", apagado al inicio y guardado en cada trabajo, cambia todas las distancias a la vez. Solo se puede encender con coordenadas UTM y pide la altura aproximada de la obra.
- **Cálculo de la corrección:** `x = (E − 500000) / 0.9996`, `k = 0.9996 (1 + x² / 2R²)`, `F = R / (R + h)`, `C = k F`; terreno = UTM / C. Un solo C por estación, con el este del punto ocupado, para poder comprobar a mano (a 1 km, la simplificación cuesta unos 1.5 mm). Los ángulos no se corrigen. Con el interruptor encendido, una distancia medida en campo (estación auxiliar) se multiplica por C antes de calcular coordenadas.
- **Factores a la vista:** k, F, C, altura y radio usados se consultan en pantalla y salen en el reporte, esté o no encendido el interruptor. El reporte y la vista de un punto dicen siempre "Distancias de terreno" o "Distancias de coordenadas". Al encenderlo avisa que la estación total no debe tener también un factor de escala.
- **Comprobar la base:** tecleas la distancia medida entre los dos puntos y dice a cuál se parece: a la de las coordenadas, a la de terreno o a ninguna (punto equivocado o movido). Es una pista, no una prueba: si la base es corta para distinguirlas, lo dice y sugiere comprobar con un tercer punto conocido. Nunca cambia las distancias por su cuenta.
- **Mezcla de fuentes:** cada trabajo tiene una sola zona y un solo datum. Si agregas puntos de otro, avisa y no los combina: entre NAD27 e ITRF hay unos 200 m en norte.
- **Avisos:** puntos más lejanos que la referencia, donde crece el error de orientación.
- **Hoja de campo:** tabla y croquis para imprimir, en orden de ángulo o de número, con casilla de marcado y la distancia entre puntos seguidos para comprobar con cinta.
- **Un punto a la vez:** en el teléfono, ángulo y distancia en números grandes, con "Marcado" y "Siguiente". Siempre se ve qué estación y qué referencia se están usando.
- **Guardado:** en JARVIS, para preparar en la computadora y abrir en el teléfono. Sin JARVIS, en el navegador. Cada punto marcado se guarda por separado, con hora, para que dos equipos no se borren marcas. Si el diseño cambió en otro equipo, pregunta antes de sobrescribirlo.
- **Abrir sin señal:** el teléfono guarda una copia de la herramienta y de los trabajos que ya abriste en él, así que puede reabrirse aunque el teléfono cierre la página o se reinicie. Calcular y marcar funciona sin señal y se sube después. Con señal usa siempre la versión más nueva. Cada trabajo indica si ya está disponible sin señal. No cubre trabajos que nunca se abrieron en ese teléfono, y el teléfono puede borrar la copia si pasa mucho tiempo sin usarse. La copia es solo de Replanteo: no debe afectar a las demás herramientas.

**Pendiente de decidir:** que la hoja cierre con "volver a ver la referencia: debe dar 0°00'00"".

**Comparación con CivilCAD:** un reporte real de 11 puntos ya se comprobó con la fórmula prevista (ángulo a la derecha desde la referencia, distancia de plano): coincide a 1" y 0.5 mm, que es su redondeo. CivilCAD no corrige las distancias a terreno. El reporte real está en `docs/private/`, fuera de git; como el repo es público, la prueba usa `tests/fixtures/civilcad-radiation-example.txt`, con las coordenadas trasladadas y sin el nombre de la obra.

**Lista cuando:** la herramienta abre y reproduce ese reporte, un trabajo ya abierto se reabre y se marca sin conexión, los cuatro cuadrantes coinciden con un cálculo aparte, un punto dibujado por ángulo y distancia cae donde debe, y la hoja impresa se lee completa.

## Fase 2: abrir DXF

El dibujo entra como fondo, y de él tomas los puntos que vas a marcar.

- **Qué lee:** puntos, líneas, polilíneas, arcos, círculos, textos y el punto de inserción de los bloques. Lo que no entiende lo dice, con el nombre y la cantidad.
- **Zona UTM:** al abrir siempre la pregunta, junto con el datum, porque el DXF normalmente no la trae. Propone la del trabajo o la última usada, pero hay que confirmarla; también se puede elegir "coordenadas locales". Si los valores no parecen UTM, o la zona no es la del trabajo, avisa antes de cargar.
- **Capas:** al abrir eliges cuáles cargar, para no traer cotas, achurados ni el cuadro del plano.
- **Pasar a puntos:** con un clic en un vértice, en una polilínea completa o en toda una capa. Los vértices repetidos se unen en un solo punto.
- **Unidades:** muestra el tamaño del dibujo y una distancia de ejemplo para confirmar que está en metros.
- **Límites:** solo DXF de texto. El DWG hay que guardarlo como DXF.

**Por responder:** hace falta un DXF real tuyo para probar.

**Lista cuando:** las coordenadas tomadas de un DXF real coinciden con las del CAD.

## Fase 3: en campo

Guía rápida en el teléfono para saber hacia dónde caminar. Es una orientación aproximada: el punto lo da la estación total.

- **Minimapa:** puntos, líneas, estación ocupada y tu posición con su círculo de precisión.
- **Imagen de fondo:** satélite opcional, con un interruptor que recuerda tu elección; empieza apagado para no gastar datos. Usa Leaflet y el mismo satélite de ArMAPS. Sin señal, o si la imagen no carga, los puntos siguen sobre fondo liso. La imagen puede estar corrida unos metros o ser anterior a la obra: es contexto, no referencia.
- **Guía:** tocas un punto y una flecha indica hacia dónde caminar, con la distancia aproximada, p. ej. "≈ 45 m". Si la distancia es menor que la precisión del GPS, dice "Ya estás en la zona".
- **Radiación a la mano:** ahí mismo se ven el ángulo y la distancia desde la estación, y el botón para darlo por marcado.
- **Brújula:** la del teléfono, corregida de norte magnético a norte del plano. Sin sensor o sin permiso, queda el minimapa con el norte arriba y el rumbo en texto.
- **Coordenadas:** solo trabajos en UTM con ITRF o WGS84. Con coordenadas locales o NAD27 no hay guía, y lo dice.
- **Sin señal:** funciona igual que el resto de la herramienta (fase 1), sin la imagen de fondo.
- **Batería:** la pantalla se mantiene encendida mientras la guía está abierta; al cerrarla se apagan GPS y brújula.

**Fuera:** corregir el GPS con puntos conocidos, guiar por estacas vecinas y ubicar planos en coordenadas locales.

**Lista cuando:** con ubicación y brújula simuladas, la flecha y la distancia coinciden con el cálculo, y un punto marcado sin conexión sube al volver. La prueba con sensores reales la hace el dueño.

## Fase 4: dos teléfonos y código de trabajo

Una persona en la estación y otra con el prisma, cada una con su teléfono. Quien ayuda entra con un enlace, sin instalar Tailscale.

### Trabajar entre dos

- **Papeles:** al abrir, cada teléfono elige Estación (ángulo y distancia en grande) o Prisma (minimapa y flecha). No hay cuentas.
- **Punto activo compartido:** si cualquiera toca un punto o "Siguiente", el otro cambia en unos segundos.
- **Estación y referencia:** solo las cambia el papel de Estación, con confirmación, y al otro le sale un aviso, porque cambian todos los ángulos.
- **Posición del prisma:** la estación la ve en el plano, si quien lleva el prisma acepta compartirla. Solo se conserva la última y se borra al terminar.
- **Sin señal:** los teléfonos se comunican por internet. Si uno se queda sin señal, muestra "Sin conexión con el otro teléfono", sigue solo y sube sus marcas al volver.

### Código de trabajo

- **Compartir:** un botón crea un enlace con un código largo al azar, para mandarlo por WhatsApp. Caduca a los 7 días, o antes si lo cancelas. Un código corto para teclear no es seguro en una página pública.
- **Qué permite:** ver ese trabajo, elegir estación, agregar estaciones auxiliares y marcar puntos. No permite editar el diseño, borrar ni ver otros trabajos.
- **Dónde entra:** por Tailscale Funnel en un puerto aparte, hacia un sitio de Caddy separado que solo contesta los archivos de Replanteo y las rutas del código. Todo lo demás de JARVIS responde 404 ahí y sigue solo por Tailscale.
- **Protección:** JARVIS guarda el código cifrado de un solo sentido, el enlace no lo deja en los registros, y hay límite de intentos, de tamaño y de cambios por minuto.
- **Instalación:** el dueño activa Funnel con los comandos que se le entreguen. Cambia la regla de "solo por Tailscale" de `JARVIS/CLAUDE.md`, que se actualiza en esta fase. Apagar Funnel cierra la entrada completa.

**Lista cuando:** dos navegadores siguen el mismo punto y marcan a la vez sin perder nada; un código caducado, cancelado o inventado no entra; y por la entrada pública ninguna otra ruta de JARVIS contesta, comprobado con la lista completa de rutas.

## Fase 5: segunda etapa

- **Lotes:** cada polilínea cerrada puede ser un lote, con su número, superficie y medidas. Avisa de huecos y traslapes.
- **Revisión de lo marcado:** con el ángulo y la distancia medidos, dice cuánto mover la estaca adelante o atrás, y a la izquierda o derecha. Con tolerancia y reporte para imprimir.
- **Puntos calculados:** intersecciones y estacas testigo. Dividir líneas o curvas y trazar paralelas quedan en `plan-cad.md`.
- **Ajuste a puntos conocidos:** mueve y gira el diseño sin deformarlo y muestra cuánto falla cada punto antes de aceptar.

**Lista cuando:** los lotes de un DXF real dan las mismas superficies que en CAD, y el movimiento de la estaca coincide con un cálculo aparte.

## En cada fase

- Pruebas unitarias, revisión a 1280 y 390 px en claro y oscuro, y `docs/regression-checklist.md` al día.
- Al terminar, el texto de la fase se cambia por una nota corta de lo hecho.
