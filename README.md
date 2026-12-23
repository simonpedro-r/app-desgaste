# Desgaste

Saca **una foto** de la pieza y la app dice si está nueva o cuánto se ha gastado, y cuánta vida útil le queda.

![Resultado, revisiones guardadas y detalle](captura.png)

*Ejemplo con imagen simulada.*

**Abrir la app:** https://simonpedro-r.github.io/app-desgaste/

## Cómo se usa

1. Toca **Sacar foto** y fotografía la pieza de lado, bien de frente y entera.
2. La primera vez, escribe cómo es la pieza nueva: el largo, el ancho de atrás y cuándo hay que cambiarla (al gastarse un % o al medir menos de cierta medida).
3. Mira el color: verde sigue, naranja prepara el cambio (desde 75 %), rojo está en su límite (desde 90 %).

Cada revisión se guarda sola en el teléfono con su foto. Puedes anotar dónde está la pieza, ver cuántas hay por cambiar, compartir el resultado y crear un **informe en PDF**, con lo más urgente primero.

Con **Enviar**, en la lista de piezas, las medidas llegan a otro teléfono por mensaje. Funciona sin internet después de abrirla una vez con conexión (descarga unos 16 MB). La foto no sale del teléfono, salvo que la compartas. Si borras los datos del navegador, se pierden las revisiones.

## Cómo mide

En un diente montado, la app corta la silueta en la junta con el adaptador, donde el ancho cae de golpe.

La parte de atrás de la pieza casi no se gasta, así que la app la usa como regla: compara el largo que se ve con ese ancho y, con las medidas de la pieza nueva, calcula cuánto mide hoy. El 100 % desgastada es el límite que escribiste: si nueva mide 320 mm y se cambia al gastarse un 30 %, el cambio es a los 224 mm.

## Límites

- Es una medida aproximada. Una foto inclinada cambia el resultado, y si la parte de atrás está gastada o tapada, también.
- Sirve para piezas que se gastan a lo largo, como dientes y puntas. No mide las que se gastan en el ancho o el espesor.
- Con 6 fotos reales encontró sola la pieza en 5: un diente suelto y cuatro montados en el balde. La sexta, una cantonera sobre otras del mismo color, necesita los puntos a mano. Una sombra pegada a la pieza puede ensancharla en la medida.
- El porcentaje todavía no se ha comprobado con medidas reales. Compárala con un calibre en piezas reales antes de decidir cambios con ella.

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html`, `estilo.css` | Pantallas y diseño |
| `app.js` | Foto, resultado y datos de la pieza |
| `historial.js` | Revisiones guardadas e informe en PDF |
| `medir.js` | Cálculo del desgaste |
| `detector.js`, `modelo/` | Encuentra la pieza en la foto (MediaPipe y MagicTouch, de Google, Apache 2.0) |
| `sw.js`, `manifest.webmanifest`, `iconos/` | Uso sin internet e instalación |
| `lib/`, `fuentes/` | jsPDF (licencia MIT) y letra Archivo (licencia OFL) |
