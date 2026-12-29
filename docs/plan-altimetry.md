# Plan: altimetría

Herramienta nueva para triangular un levantamiento respetando guarniciones y otros quiebres casi verticales, y sacar curvas de nivel que no brinquen de la banqueta al arroyo.

**Estado:** aprobado y en curso, en la rama `altimetry` con un commit por fase. Fase 1 terminada; faltan la 2 y la 3. Solo toca SHParro.

| Fase | Resultado | Tamaño |
|---|---|---|
| 1 | Abrir puntos, dibujar líneas de quiebre y triangular | Grande |
| 2 | Curvas de nivel y salida a DXF | Media |
| 3 | Sugerir las líneas | Media |

## El problema

- La triangulación de Delaunay solo ve la planta: une puntos cercanos sin saber que entre ellos hay una guarnición.
- Los puntos de arriba y abajo quedan muy juntos (a unos 5 cm) y muy separados de los siguientes a lo largo de la guarnición (de 25 a 75 m en el levantamiento de prueba). Los triángulos atraviesan la guarnición y las curvas salen en sierra.
- Por la posición del bastón, algunos puntos de abajo quedan en planta del lado contrario de la guarnición. Entonces las líneas de arriba y abajo se cruzan y no se pueden usar ambas como quiebre.

## Prueba con un levantamiento real

191 puntos en secciones y en zigzag, sin códigos de línea. Se probó fuera del repo, con un script desechable:

| Comprobación | Resultado |
|---|---|
| Pares arriba/abajo reconocidos (a 30 cm o menos, con 5 cm o más de desnivel) | 33 |
| Guarniciones formadas al unir las secciones | 4 continuas |
| Pares con el punto de abajo del lado contrario o casi encimado | 5; corregirlos los mueve de 2 a 10 cm en planta |
| Triángulos que atraviesan una guarnición, con Delaunay simple | 89 de 370 |
| Triángulos que atraviesan una guarnición, con líneas de quiebre | 0 de 370 |

El dueño confirmó que esas 4 líneas son guarniciones reales. No se han generado curvas ni se ha comparado con CivilCAD.

**No es la regla:** ir por secciones y en zigzag es solo la forma de ese levantamiento. El orden y el acomodo de los puntos cambian según el proyecto y quien levanta, así que nada debe depender de ellos. La fase 1 no los usa: los pares salen de la cercanía y el desnivel, y las líneas las dibuja el usuario.

## Decisiones

Propuestas; corrige las que no te sirvan.

| Tema | Propuesta |
|---|---|
| Dónde vive | Herramienta nueva, "Altimetría", en `tools/altimetry/`. Replanteo y el plan CAD son solo planimétricos |
| Líneas de quiebre | Las dibujas tú sobre los puntos de arriba; la de abajo se genera sola con los pares. Sin códigos de campo |
| Triangulación | Delaunay restringida, con Delaunator, Constrainautor y robust-predicates, incluidas en `vendor/` con sus licencias (ISC, ISC y Unlicense) |
| Puntos medidos | La tabla original nunca cambia. Si un punto se mueve para la superficie, se muestra cuál y cuánto |
| Planos para entregar | Siguen en CivilCAD |

## Fase 1: puntos, líneas y triángulos (lista)

`survey.js` lee puntos y reconoce pares y elevaciones raras, `surface.js` triangula, `scene.js` dibuja y `main.js` lleva la pantalla. El plano interactivo de Replanteo pasó a `core/plan.js` y lo usan las dos herramientas. Pruebas en `tests/altimetry.test.mjs`, con una calle sintética.

- **Punto de abajo del lado contrario:** se pone a 1 cm de la línea, del lado de la mayoría, y se informa cuánto se movió. La tabla original no cambia.
- **Punto sin par en una guarnición:** ahí se cierra a cero, y la ficha de la línea lo avisa. Para otra altura haría falta teclearla.
- **Límite dibujado:** cede ante las líneas de quiebre; si se cruzan, la orilla queda en los triángulos más cercanos.
- **Lado máximo:** solo recorta desde la orilla, nunca por dentro ni a través de una línea.
- **Elevación rara:** queda fuera de la de sus 8 vecinos por más de 1 m y más de lo que varían entre ellos.
- **Abrir otro archivo** reemplaza el trabajo, con aviso y deshacer. No junta dos archivos.

## Fase 2: curvas y DXF

- **Curvas:** intervalo a elegir y curvas maestras cada cinco, interpoladas triángulo por triángulo. En una guarnición quedan casi encimadas; es correcto.
- **Sin suavizar al inicio:** suavizar puede cruzar curvas entre sí o brincar una línea de quiebre.
- **Casos especiales:** una curva que pasa justo por un vértice o por un triángulo plano no se duplica ni se corta.
- **DXF:** puntos, líneas de quiebre, triángulos (`3DFACE`) y curvas con su elevación, en capas separadas.

**Lista cuando:** las curvas de un plano inclinado y de la calle sintética coinciden con las calculadas aparte, y el DXF abre en AutoCAD con las elevaciones correctas.

## Fase 3: sugerir líneas

- **Sin suponer cómo se levantó:** debe servir por secciones, siguiendo cada guarnición o en desorden. Usa la posición de los pares, su desnivel y hacia qué lado cae el de abajo; el orden de los puntos es, cuando mucho, una pista.
- **Siempre como sugerencia:** se dibujan punteadas y se aceptan o borran una por una. En cruces, retornos y puntas de camellón es donde más puede fallar.

**Lista cuando:** en el levantamiento real propone las líneas del tramo recto y no une a través de los cruces, y da lo mismo con los puntos en otro orden. Hace falta otro levantamiento real, tomado de otra forma.

## Fuera de este plan

- Volúmenes, perfiles, secciones y vista 3D.
- Muros exactamente verticales con dos elevaciones en la misma coordenada: se separan 1 cm.
- Códigos de campo.

## En cada fase

- Pruebas unitarias con datos sintéticos. El repo es público: los levantamientos reales se quedan en `docs/private/`.
- Revisión a 1280 y 390 px en claro y oscuro, y `docs/regression-checklist.md` al día.
- Al terminar, el texto de la fase se cambia por una nota corta de lo hecho.
