# Plan: CAD

Un CAD ultraligero para topografía dentro de la herramienta Replanteo: revisar polígonos, dividirlos y editarlos con los comandos de siempre, y mandar los puntos directo a la radiación sin abrir CivilCAD.

**Estado:** propuesto y en espera. Empieza cuando `plan-replanteo.md` esté terminado y el dueño lo apruebe. Solo toca SHParro, en una rama `cad` con un commit por fase.

| Fase | Resultado | Tamaño |
|---|---|---|
| 1 | Cuadro de construcción | Media |
| 2 | Dividir por superficie | Media |
| 3 | Comandos de edición y consulta | Grande |

## Decisiones

Propuestas; corrige las que no te sirvan.

| Tema | Propuesta |
|---|---|
| Dónde vive | En Replanteo. No es una herramienta nueva: usa su plano, sus puntos y su guardado |
| Cálculo | Se comparte con `plan-predios.md` (fase 1, `core/traverse.js`). El plan que llegue primero crea el módulo y el otro lo usa |
| Planos para entregar | Siguen en CivilCAD. Aquí no hay láminas, escalas ni cotas |
| Alturas | Solo planimétrico |
| Comandos | Botón o teclado, con los atajos de AutoCAD (`M`, `O`, `F`…). Primero se elige el objeto y luego se teclea la medida o se marca en el plano |
| Teléfono | Se consulta y se marca; editar es para la computadora |

## Fase 1: cuadro de construcción

- **Elegir el polígono:** tocando los puntos en orden, o un polígono cerrado que ya esté en el plano o venga de un DXF.
- **Cuadro:** lado, rumbo, distancia, vértice, coordenadas Y y X, y superficie en m² y hectáreas. Eliges vértice inicial y sentido del recorrido.
- **Curvas:** los lados curvos llevan delta, radio, longitud de curva, subtangente y cuerda, y la superficie los toma en cuenta.
- **Terreno o coordenadas:** sigue el interruptor "Corregir a terreno". Con él encendido, la distancia es UTM / C y la superficie UTM / C². Las coordenadas no cambian, así que el cuadro dice qué distancias muestra y con qué factor.
- **Revisión:** avisa si los lados se cruzan o hay vértices repetidos, y compara con la superficie de la escritura si la tecleas.
- **Salidas:** copiar a Excel, CSV e imprimir con croquis.

**Por responder:** hace falta un cuadro de CivilCAD ya hecho, para comparar resultados y seguir su formato.

**Lista cuando:** rumbos, distancias y superficie coinciden con ese cuadro dentro de su redondeo, y también en un polígono con una curva calculado aparte.

## Fase 2: dividir por superficie

Eliges un polígono, la superficie que quieres separar y cómo va la línea de corte.

- **Línea paralela a un lado:** se recorre desde ese lado hasta juntar la superficie pedida.
- **Línea desde un punto fijo:** gira alrededor de un vértice, o de un punto sobre un lado, hasta juntarla.
- **Partes iguales:** divide todo el polígono en el número de partes que pidas, con líneas paralelas a un lado.
- **Terreno o coordenadas:** la superficie que tecleas se toma según el interruptor, y la pantalla lo dice junto al dato.
- **Vista previa:** muestra la línea, las dos superficies y las medidas de cada parte antes de aceptar. El polígono original se conserva y se puede deshacer.
- **Puntos nuevos:** se numeran solos, quedan disponibles para la radiación y sirven para el cuadro de cada parte. Si el corte cae sobre un lindero compartido, el vecino usa el mismo punto.
- **Exactitud:** muestra la superficie que dan las coordenadas ya redondeadas, no solo la pedida, y comprueba que las partes sumen el total.
- **Límites:** si la forma hace que el corte deje más de dos partes, o la superficie pedida no cabe, lo dice y no divide. Al inicio solo corta polígonos de lados rectos; con curvas lo avisa.

**Por responder:** ¿cómo divides normalmente: paralela a un lado, desde un punto, o por frente fijo?

**Lista cuando:** las partes dan la superficie pedida con menos de 0.01 m² de diferencia y suman el total, en un rectángulo, un predio irregular y uno con esquina hacia adentro; y un caso real coincide con CivilCAD.

## Fase 3: comandos de edición

- **Move (`M`):** mueve lo seleccionado de un punto base a otro, o por distancia y dirección tecleadas.
- **Offset (`O`):** paralela a la distancia tecleada, del lado que indiques. Funciona con líneas, arcos y polilíneas. En una polilínea cerrada une las esquinas; si la distancia es tan grande que la forma se cruza, lo dice y no la crea.
- **Fillet (`F`):** redondea la esquina entre dos líneas rectas, o de una polilínea, con el radio tecleado. Con radio 0 las une en esquina. Al inicio no redondea contra arcos. Si el radio no cabe, lo dice.
- **Copy (`CO`), Rotate (`RO`), Mirror (`MI`) y Erase (`E`):** con punto base, ángulo o eje marcados en el plano o tecleados. Los puntos copiados reciben número nuevo.
- **Chamfer (`CHA`):** ochavo entre dos líneas rectas, con la distancia sobre cada lado. Mismas reglas que Fillet.
- **Array (`AR`):** repite lo seleccionado en filas y columnas, con separación y ángulo, para trazar lotes tipo. Los vértices que coinciden quedan como un solo punto.
- **Divide (`DIV`) y Measure (`ME`):** puntos a partes iguales o cada cierta distancia sobre una línea, arco o polilínea.
- **Join (`J`) y Explode (`X`):** une líneas y arcos que se tocan en una polilínea, cerrada si se puede, o la separa. Si hay un hueco entre extremos, dice de cuánto es y no lo une.
- **Dist (`DI`), Area (`AA`) e ID:** distancia y rumbo entre dos puntos, superficie y perímetro, y coordenadas de un punto. Las distancias y superficies siguen el interruptor "Corregir a terreno" y dicen cuál muestran.
- **Deshacer y rehacer** cada comando completo.
- **Puntos ya marcados:** si un cambio mueve o borra puntos que ya se marcaron en campo, o la estación o la referencia, avisa antes de aplicarlo. Si lo aceptas, los puntos movidos vuelven a "por marcar", porque la estaca quedó en el lugar anterior.
- **Con la división:** como dividir solo acepta lados rectos, conviene dividir primero y redondear esquinas después.

**Lista cuando:** cada comando da las coordenadas de un cálculo aparte, deshacer deja el dibujo idéntico, y mover un punto marcado muestra el aviso.

## Fuera de este plan

- Reporte de lotes por manzana y memoria descriptiva.
- Cotas, achurados, bloques, láminas y escalas.
- Trim, Extend y Stretch.
- Pegar el cursor a intersecciones y perpendiculares.
- DWG.

## En cada fase

- Pruebas unitarias, revisión a 1280 y 390 px en claro y oscuro, y `docs/checklist-regresion.md` al día.
- Al terminar, el texto de la fase se cambia por una nota corta de lo hecho.
