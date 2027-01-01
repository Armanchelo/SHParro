# Plan: variables entre herramientas

**Estado:** aprobado el 1 de enero de 2027. Va antes que `plan-projects.md` y usa su mismo formato: una variable y un elemento de proyecto son lo mismo por dentro. Toca SHParro y JARVIS, con una rama `variables` en cada uno y un commit por fase.

El resultado de una herramienta se guarda con nombre y se usa en otra sin copiarlo a mano. Hoy solo hay dos pases: el relieve del CEM a ArMAPS y la clave de una carta de ArMAPS al CEM.

| Fase | Resultado | Tamaño |
|---|---|---|
| 1 | Guardado, panel y Recientes, con TRAN-ALL y UTM → Replanteo | Grande |
| 2 | CEM → Replanteo y Altimetría, y cambio de datum automático | Media |
| 3 | Cualquiera → ArMAPS, y medidas de ArMAPS como variables | Media |
| 4 | La plática las consulta, las crea y abre herramientas con ellas | Media |

## Decisiones del dueño

| Tema | Decisión |
|---|---|
| Qué guarda | Puntos y listas, números con unidad, líneas y figuras, datos y documentos |
| Dónde viven | Sueltas o en un proyecto. Con un proyecto activo quedan en él, y se pueden mover |
| Cómo nacen | Cada resultado entra solo a Recientes, que dura 7 días. Con un toque se guarda con nombre |
| Nombre | La herramienta propone uno y se puede cambiar. Si ya existe ahí, pregunta: actualizar o crear otra |
| Cómo se usan | Botón junto al campo y panel. Solo se ofrecen las que sirven; las demás, en gris y con el motivo |
| Listas | Se pueden usar completas o eligiendo puntos |
| Si ya hay datos | Pregunta agregar o reemplazar, y se puede deshacer. Si está vacía, entran directo |
| Si la variable cambia | Lo ya hecho conserva su valor y avisa «1,432.50 → 1,433.10», con un botón para actualizar |
| Editar el valor | Sí: queda «corregida a mano», con el original a un toque |
| Otra forma, mismo datum | Se convierte sola y lo dice |
| Otro datum | Se transforma sola con INEGI y lo dice |
| Z sin tipo | Pregunta una vez y lo guarda en la variable |
| INEGI no contesta | No entra, explica por qué y ofrece «Reintentar». Si ya se había transformado, usa ese resultado |
| Equipos | Viven en JARVIS y se ven en todos, también las Recientes, con el equipo de donde salieron |
| Sin JARVIS | Se ve la última copia, solo para usarla. Crear o cambiar espera a que vuelva |
| Detalles a la vista | De dónde salió: herramienta, fecha y datos con que se calculó |
| Borrar | Papelera. Lo que ya la usó conserva su valor |
| Panel | En la PC, a la derecha, se abre y cierra. En el teléfono, hoja que sube desde abajo |
| ArMAPS | Grupo «Variables» en Capas, cada una con su interruptor |
| Lo pesado | Se guarda cómo rehacerlo: la clave de la carta, o los puntos y quiebres de la superficie |
| Plática | Consulta, crea con Deshacer y abre herramientas con ellas. Cambiar un valor muestra antes y después, y espera un toque |

**Fuera por ahora:** cuentas entre variables; escribirlas a mano o pegarlas de Excel en el panel; copiarlas o bajarlas desde ahí; sugerencias sin pedirlas; Notas de campo, Cielo GNSS, escrituras del RPP y Extractor de tablas.

## Qué da y qué recibe cada herramienta

| Herramienta | Da | Recibe |
|---|---|---|
| TRAN-ALL | Puntos transformados | Puntos |
| UTM | Puntos convertidos; factor de escala y convergencia de un punto | Puntos |
| CEM | Elevación, ondulación y altura elipsoidal; puntos con elevación; clave de carta | Un punto, una lista o una altura GNSS |
| Replanteo | Puntos del trabajo | Puntos y altura media |
| Altimetría | Puntos medidos y cómo rehacer la superficie | Puntos con elevación |
| ArMAPS | Distancia, área, polígono, eje de perfil y estación RGNA | Todo lo que tenga coordenadas |

## Reglas que cuidan el resultado

Son las del formato de `plan-projects.md`. Las que más pesan aquí:

1. **Sin datum o zona conocidos, no entra** a un trabajo que sí los tiene. Las coordenadas locales solo van a trabajos locales.
2. **Transformar crea un resultado ligado al original**, que nunca cambia. Solo se usan las rutas que TRAN-ALL ya tiene (NAD27, ITRF92 e ITRF2008). WGS84 e ITRF2014 no tienen ruta: quedan en gris si el trabajo usa otro marco.
3. **Transformar manda las coordenadas a INEGI,** como ya hace TRAN-ALL. El aviso lo dice.
4. **Una altura sin tipo no se usa para calcular.** Elipsoidal y sobre el nivel del mar nunca se intercambian solas.
5. **Corregida a mano se nota** en el panel y en cada lugar donde se usa.

## Lo que propongo sin haberlo preguntado

- Repetir el mismo cálculo con los mismos datos no agrega otra Reciente: renueva la que había.
- Entra a Recientes lo que se calcula con un botón. Lo que cambia mientras se mueve el mouse o se edita (relieve bajo el cursor, trabajos de Replanteo y Altimetría) solo se guarda con «Guardar como variable».
- Hasta 5,000 puntos por variable; una lista mayor avisa y no se recorta.
- Una Reciente que ya se usó en un trabajo no se borra a los 7 días: pasa a guardada con su nombre propuesto.
- Dos equipos que cambian la misma variable no se pisan: el segundo ve el cambio y decide.
- En la plática, las variables son un tema nuevo en Permisos. Leer una manda su valor a Meta; una lista va resumida (cuántos puntos, sistema y extensión), no punto por punto, salvo que se pida.
- El texto que venga de un archivo, como el nombre de un punto, se trata como texto ajeno: no da instrucciones a JARVIS.

## Fase 1: guardado y panel

- **JARVIS:** tabla `variables` con el formato de elemento (`id`, `project`, `type`, `schema`, `name`, `revision`, `system`, `geometry`, `data`) y su origen, equipo, vencimiento y fecha de borrado. Rutas en `/api/variables`. Las versiones anteriores se conservan.
- **SHParro:** `core/variables.js` lee, guarda, conserva la copia y decide qué sirve para cada campo. Las herramientas solo declaran qué dan y qué reciben.
- **Panel** en la shell, igual en todas: Recientes, Guardadas del proyecto y Generales, con buscador y Papelera.
- **Primer pase completo:** TRAN-ALL y UTM → Replanteo, y de vuelta.
- La especificación queda en `docs/project-format.md`, que Proyectos usará después.

**Lista cuando:** 40 puntos salen de TRAN-ALL y entran a Replanteo idénticos al milímetro, eligiendo solo algunos; aparecen en otro navegador; sin JARVIS se pueden usar pero no cambiar; y deshacer deja el trabajo como estaba.

## Fase 2: elevaciones y datum

- CEM puntual y masivo → altura media de Replanteo y puntos de Altimetría. Cada altura lleva su tipo y de dónde salió.
- Cambio de datum al usar una variable, con avance, tipo de Z y reintento.
- Aviso de «cambió» en Replanteo y Altimetría, con su botón.

**Lista cuando:** puntos NAD27 entran a un trabajo ITRF2008 con las mismas coordenadas que da TRAN-ALL; con INEGI caído no entra nada; y una altura elipsoidal no se ofrece donde se pide elevación.

## Fase 3: ArMAPS

- Grupo «Variables» en Capas, con interruptor, acercar y ficha con sistema y origen.
- Medidas, polígonos, ejes y estaciones RGNA se guardan como variables. Una carta de 5 m guarda solo su clave.

**Lista cuando:** un punto UTM cae donde lo pone un cálculo aparte, y lo encendido sigue encendido al volver.

## Fase 4: plática

- Herramientas para consultar, crear y proponer un cambio, y para abrir Replanteo, CEM o ArMAPS con una variable. Abrir espera el botón, como hoy con ArMAPS.
- Con un archivo o el calendario leído, solo consulta.

**Lista cuando:** «¿cuál es la altura media?» contesta el valor con su unidad y origen, y ningún valor guardado cambia sin un toque.

## Riesgos

- **Un dato equivocado viaja más fácil.** Por eso el sistema, el tipo de altura y el origen van siempre con el valor.
- **Depende de JARVIS.** En campo sin señal solo se usa la última copia de ese equipo.
- **El cambio de datum depende de INEGI,** que a veces no contesta.
