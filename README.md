# La Gioconda en ASCII (pantalla completa)

Conversión **real** del cuadro de Leonardo da Vinci: se descarga la fotografía
de la obra (960×1440 px, Wikimedia Commons, foto C2RMF retocada), se decodifica
el JPEG, se reescala a la rejilla de caracteres promediando los píxeles y se
mapea la luminancia a una rampa de 67 niveles. No está dibujada a mano: cada
carácter es un trozo auténtico del cuadro.

## Su propia mano se despega del cuadro

`gioconda_anim.html` reproduce una animación de **72 fotogramas** (24 fps, ~3 s):
la Gioconda se queda quieta y **la mano que tiene en el regazo se despega del
lienzo** — sale de la carne pintada, sin costuras — se inclina hacia el
espectador y **levanta el dedo de en medio** hasta casi tocarnos; después se
recoge y vuelve a fundirse con la mano del cuadro.

El movimiento se apoya en la posición real de las manos en la obra (columnas
45-100, filas 93-115 de la rejilla): la mano 3D arranca justo encima, comparte
la misma línea de nudillos y el mismo tono, así que parece la misma mano y no un
objeto añadido. Al volver, se funde con la mano pintada y el bucle queda limpio
(los fotogramas 0-3 y 71 son el cuadro intacto).

Hay dos versiones, con el mismo modelo y el mismo movimiento:

| Archivo | Cómo se ve |
|---------|------------|
| `gioconda_anim.html` | en ámbar sobre negro, como `gioconda.html` |
| `gioconda_color_anim.html` | **a color**, cada carácter con el color real del cuadro, como `gioconda_color.html` |

| Tecla | Acción |
|-------|--------|
| `ESPACIO` | pausa / sigue |
| `←` `→` | fotograma anterior / siguiente (pausa) |
| `F` | pantalla completa |
| `C` | cubrir todo / ver entero |

Cómo está hecha:

* La mano no es una imagen: es un **campo de altura** (elipse de la palma, cuatro
  dedos en abanico, pulgar y antebrazo) del que se saca la silueta y, con su
  gradiente, la normal de cada celda. Por eso el sombreado es continuo.
* La luz viene de **arriba a la izquierda**, como en el cuadro, más un relleno
  frío por la derecha para que la mano se despegue del vestido oscuro. Hay
  brillo especular, sombra arrojada sobre la tela y la manga toma el color real
  del vestido que hay debajo.
* El **color de la piel se muestrea del propio cuadro** (`piel=227,173,89`, el
  80 % de la mano pintada y el 20 % de la cara), y el mapeo a caracteres usa la
  misma rampa de 67 niveles y los mismos percentiles 2/98 que la versión
  estática, así que la mano "pertenece" al mismo dibujo.
* El dedo que se levanta es el **corazón** (índice 1 de `G0.fingers`): crece,
  engorda en la punta y se endereza, mientras los otros tres se recogen y el
  pulgar se cruza sobre el puño.
* La animación se **precalcula**: el HTML sólo guarda los fotogramas ya
  convertidos a texto y los pasa a 24 fps, sin coste en el navegador.
* La versión **a color** funciona en dos capas: el cuadro entero se pinta una
  sola vez (un `<span>` por tramo de color) y encima hay un `<pre>` transparente
  con **sólo las celdas que la mano cambia**, guardadas como tramos con su color
  en base64. Así el archivo pesa 1 MB en lugar de decenas, y cada fotograma
  sólo reescribe esa ventana (50 KB como mucho, en el clímax). Los colores van
  cuantizados a 5 bits por canal (invisible a este tamaño) para que los tramos
  sean más largos.
* La mano **entra y sale con un fundido** sobre la mano pintada (fotogramas
  5-10 y 69-71): la carne 3D aparece mezclada con la del cuadro, así que no hay
  ningún salto ni al empezar ni al cerrar el bucle.

## La mano pintada respira (`gioconda_mano.html`)

La tercera animación va por el camino contrario a las otras dos: aquí **no se
dibuja ninguna mano**. `gen_mano.js` coge las celdas del propio cuadro y las
**deforma** con un campo de desplazamiento suave, así que la textura, el color y
la luz son exactamente los que pintó Leonardo: la mano se mueve porque sus
celdas se desplazan un poco, no porque se pinte nada nuevo.

Cada fotograma muestrea el ASCII original con una transformación pequeña
(≤ 1.2 celdas): balanceo de la mano sobre la muñeca (~0.4°), una deriva mínima
del dorso (respiración) y un golpecito por vuelta en cada dedo, que gira sobre su
nudillo y un poco más sobre la segunda falange. Son **120 fotogramas a 20 fps**
(~6 s) y el bucle cierra solo, porque todo el movimiento es periódico.

| Tecla | Acción |
|-------|--------|
| `ESPACIO` | pausa / sigue |
| `←` `→` | fotograma anterior / siguiente (pausa) |
| `F` | pantalla completa |
| `C` | cubrir todo / ver entero |
| `ESC` | salir de pantalla completa |

Cómo está hecha:

* La **máscara de piel** es la pieza que hace que funcione: el desplazamiento
  sólo agarra las celdas claras que caen dentro de la geometría de la mano
  (dorso, pulgar y cuatro dedos) según la luminancia, con un suavizado de tres
  pasadas de caja 3×3. Sin ella el campo arrastraba el fondo oscuro que asoma
  entre los dedos y la mano parecía de goma.
* Sólo se redibuja la **ventana** de la mano: 54×27 celdas en las columnas
  42-96 y las filas 91-118, es decir 1.458 de las 21.590 del cuadro. El resto se
  pinta una sola vez, como en `gioconda_color_anim.html`.
* De esa ventana sólo se guardan las celdas que **cambian** respecto al cuadro
  (unas 350 de media) como tramos `(y, x, n)` + su color en base64: al
  navegador le llega el fotograma ya resuelto, no tiene que calcular ningún
  warp, y el HTML pesa 916 KB.
* La máscara se aplica al **desplazamiento**, no al color: el muestreo es
  bilineal sobre las celdas del cuadro, así que las arrugas y el brillo siguen
  viniendo de la pintura. Un sombreado mínimo (la piel comprimida se oscurece y
  la estirada se aclara) marca el pliegue del dedo.
* La cuantización a 5 bits se hace **truncando**, igual que en la capa estática,
  así que lo que pinta el navegador y lo que vuelca el modelo coinciden byte a
  byte; por eso la comprobación automática exige `color_mal=0`.
* El movimiento se nota pero no rompe nada: a mitad del ciclo cambian unos 430
  caracteres respecto al fotograma 0 — el 29 % de la ventana y **ni una sola
  celda fuera de ella** —, con una diferencia media de color de 8-12 niveles y
  un máximo de 56 en el brillo de las puntas.

## Abrir a pantalla completa

Doble clic en **`abrir_gioconda.cmd`** para abrir la animación **a color**;
`abrir_gioconda.cmd ambar` abre la misma animación en ámbar y
`abrir_gioconda.cmd mano` abre **la mano pintada que respira**
(`gioconda_mano.html`). También puedes abrir `gioconda.html` para el visor ASCII
original.

| Tecla | Acción |
|-------|--------|
| `F`   | entrar / salir de pantalla completa |
| `C`   | alternar "cubrir todo" (recorta) / "ver entero" |
| `ESC` | salir de pantalla completa |

El texto se escala solo para encajar en la ventana, sin deformar la proporción
del cuadro (2:3).

## Archivos

| Archivo | Qué es |
|---------|--------|
| `gioconda_anim.html` | **Animación: su mano se despega del cuadro** (72 fotogramas, 170×127) |
| `gioconda_color_anim.html` | **La misma animación a color**: la mano con la carne del cuadro sobre el lienzo real |
| `gioconda_mano.html` | **La mano pintada se mueve**: no se dibuja nada, se deforman las celdas del cuadro (120 fotogramas) |
| `gioconda.html` | **Visor mono 220×164** en ámbar sobre negro, pantalla completa |
| `gioconda_color.html` | **Visor a color 170×127** (cada carácter con el color real del píxel) — el más parecido al original |
| `gioconda_color.ans` | Misma versión a color en ANSI 24 bits, para la terminal (`cat gioconda_color.ans`) |
| `gioconda_220.txt` | ASCII 220 columnas (fondo oscuro) |
| `gioconda_110.txt` | ASCII 110 columnas (fondo oscuro) |
| `gioconda_80.txt` | ASCII 80 columnas (fondo oscuro) |
| `gioconda_90_poster.txt` | Versión "póster" de 9 niveles, 90 columnas (la más legible) |
| `gioconda_64_poster.txt` | Versión "póster" de 64 columnas (vista rápida) |
| `gioconda_papel_110.txt` | Invertida, para fondo **blanco** (Bloc de notas, imprimir) |
| `mona.jpg` | La obra original descargada |
| `convert.ps1` | Conversor monocromo (luminancia → ASCII) |
| `convert-color.ps1` | Conversor a color (ANSI/HTML) |
| `gen_anim.js` | Generador de las animaciones (modelo 3D + los dos reproductores HTML) |
| `gen_mano.js` | Generador de `gioconda_mano.html` (deformación de las celdas pintadas) |
| `test_mano.js` / `run_mano_test.cmd` | Comprobar `gioconda_mano.html` sin navegador: `run_mano_test.cmd 45` |
| `run_mano.cmd` | Regenerar `gioconda_mano.html` con la autocomprobación |
| `run_gen.cmd` / `launch_gen.vbs` | Regenerar las animaciones sin bloquear la terminal |
| `run_pose.cmd` | Revisar un solo fotograma: `run_pose.cmd --at 44` |
| `frame2png.ps1` / `run_png2.cmd` | Volcar el fotograma a PNG para revisarlo |
| `frame2png_rgb.ps1` / `run_pngc.cmd` | Lo mismo en color (`probe_pose_color.txt` → PNG) |
| `test_color.js` / `run_test.cmd` | Comprobar la versión a color sin navegador: `run_test.cmd 52` |
| `run_smoke.cmd` | Pasada de comprobación por 18 fotogramas de la animación a color |

## Regenerar con otro tamaño

```powershell
# 300 columnas, fondo oscuro
powershell -ExecutionPolicy Bypass -File .\convert.ps1 -Cols 300 -OutTxt .\grande.txt

# para imprimir en papel blanco
powershell -ExecutionPolicy Bypass -File .\convert.ps1 -Cols 150 -Invert -NoHtml -OutTxt .\papel.txt

# a color, más detalle
powershell -ExecutionPolicy Bypass -File .\convert-color.ps1 -Cols 240
```

Parámetros útiles de `convert.ps1`: `-Cols`, `-Gamma` (0.7 más claro / 1.2 más
contrastado), `-Ramp` (rampa de caracteres), `-Invert`, `-CellAspect` (0.5 =
carácter de consola 1:2).

## Regenerar la animación

La generación tarda menos de un segundo, pero el terminal que se use puede
interrumpir Node; por eso se lanza en segundo plano:

```bat
cscript //nologo launch_gen.vbs run_gen.cmd
```

Escribe `gioconda_anim.html` y `gioconda_color_anim.html`, y deja el resumen en
`gen_log.txt` (`OK ... frames=72 en 200 ms mono=1.53 MB color=0.99 MB`).

Para retocar la mano sin regenerar los 72 fotogramas:

```bat
cscript //nologo launch_gen.vbs run_pose.cmd --at 44
cscript //nologo launch_gen.vbs run_png2.cmd      :: dibuja probe_pose.png
cscript //nologo launch_gen.vbs run_pngc.cmd      :: y probe_pose_color.png
```

`probe_pose.txt` guarda el fotograma en texto, `probe_pose_color.txt` el mismo
fotograma con el color de cada celda y los dos PNG son su versión en imagen
(4×8 px por carácter), que es como se ajustó la forma y el tono.

`run_test.cmd 52` comprueba la versión a color sin abrir el navegador: ejecuta
el JavaScript del propio HTML con un DOM mínimo, pinta ese fotograma y lo
compara celda a celda con `probe_pose_color.txt` (color y glifo). Además deja
`probe_html_color.txt`, que es lo que dibujaría el navegador; con
`run_pngc.cmd -In ...\probe_html_color.txt -Out ...\probe_html_color.png` se
mira en imagen. `run_smoke.cmd` repite eso en 18 fotogramas repartidos por toda
la animación (regenera antes el volcado de cada uno), y la última pasada dio
`color_mal=0  dif_max=7` en todos, con los fotogramas 0, 3 y 71 sin mano.

`node gen_anim.js --debug` escribe `probe_debug.txt` con la caja de la mano y el
alto del dedo corazón fotograma a fotograma, en unidades del cuadro: sirve para
ajustar proporciones sin mirar la imagen.

Parámetros de `gen_anim.js`: `--frames N`, `--fps N`, `--pose` (sólo un
fotograma), `--at N` (qué fotograma) y `--debug` (medidas de la mano). Las
proporciones están en `G0` (`longIdx` marca el dedo que se levanta) y la línea
de tiempo en `params()`: despegue desde la mano pintada (`hy` de 1.245 a
1.155), fundidos de entrada y salida (`fin`/`fout`), extensión del corazón
(`ext`), acercamiento a la cámara (`push`) y recogida.

## Regenerar la mano que respira

```bat
cscript //nologo launch_gen.vbs run_mano.cmd
```

Escribe `gioconda_mano.html`, `probe_mano.txt` (el fotograma de referencia en
texto) y `probe_mano_color.txt` (el mismo con el color de cada celda), y deja el
resumen y la autocomprobación en `mano_log.txt`:

```
OK  mano  170x127  ventana=42,91,54,27  frames=120 a 20 fps  916 KB  en 434 ms
  ok   capa estatica identica al cuadro (0 celdas distintas)
  ok   RLE de los 120 fotogramas reconstruye la ventana (0 bytes distintos, 363 celdas movidas/fotograma)
  ok   bucle cerrado: salto de vuelta 0.02 grados / 0.09 grados en los dedos
  ok   desplazamiento maximo 1.09 celdas (f20)
  ...
COMPROBADO: todo en orden
```

`--check` no se fía del generador: **vuelve a leer el HTML escrito** y lo
deshace (cuenta los glifos de la capa estática, decodifica el base64 de los 120
fotogramas y reconstruye la ventana), comprueba que el bucle cierra y que el
movimiento no se queda corto ni se va de madre.

Para mirar el movimiento sin abrir el navegador:

```bat
node gen_mano.js --sheet probe_mano_sheet.png --scale 6 --sheetn 8   :: 8 poses
node gen_mano.js --png probe_mano.png --at 20 --scale 10             :: un fotograma
node gen_mano.js --diff probe_mano_diff.png --scale 8                :: movimiento
```

`--diff` pinta la ventana entintada de rojo según cuánto se mueve cada celda (lo
blanco, 1.2 celdas o más): sirve para afinar la geometría sin mirar la
animación, y con él se vio que el pulgar se quedaba quieto y que el fondo entre
los dedos se arrastraba.

| Opción | Qué hace |
|--------|----------|
| `--frames N` / `--fps N` | nº de fotogramas (120) y velocidad (20 fps) |
| `--at N` | fotograma del que se escriben `probe_mano.txt` y `probe_mano_color.txt` |
| `--png file` `--scale S` | un fotograma a PNG (1 celda = S px) |
| `--sheet file --sheetn N` | hoja de contactos con N poses |
| `--diff file` | mapa de desplazamiento de la ventana |
| `--debug` | caja de la ventana, celdas y desplazamiento de cada fotograma |
| `--check` | autocomprobación del HTML ya escrito |

`node test_mano.js` (o `run_mano_test.cmd 45`) hace la comprobación contraria:
ejecuta el JavaScript **del propio HTML** con un DOM mínimo, pinta ese fotograma
y lo compara celda a celda con los volcados del modelo. La última pasada dio
`color_mal=0  glifo_mal=0  dif_max=0` en los fotogramas 0, 20, 45, 60, 90 y 119,
y con `--todos` en los 120; deja `probe_html_mano.txt` con lo que dibujaría el
navegador, que con `run_pngc.cmd -In ...\probe_html_mano.txt` se mira en imagen.

## Nota de fidelidad

El ASCII no puede ser idéntico píxel a píxel a una pintura al óleo: es una
reducción a ~36.000 celdas de un carácter. La forma, el encuadre, la luz y el
color (en `gioconda_color.html` y en `gioconda_color_anim.html`) sí provienen
del cuadro real: la mano toma su tono de carne de la mano pintada.
