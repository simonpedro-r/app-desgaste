# Desgaste por foto

App que mide el desgaste de piezas mecánicas de minería a partir de una foto y avisa cuando una pieza se acerca a su límite de uso. El catálogo se basa en equipos Caterpillar usados en minería.

![La app mide un diente de balde y muestra una alerta crítica](captura.png)

*Ejemplo con imagen y valores simulados.*

## Cómo se usa

1. **Equipo:** elige el equipo, el modelo y la pieza.
2. **Foto:** fotografía la pieza con una hoja A4 o carta al lado, a la misma altura que la cara que vas a medir.
3. **Medir:** la app busca la hoja y la pieza y propone los extremos. Revísalos, confírmalos y escribe la medida nueva y el límite de cambio.
4. **Resultado:** verás los milímetros con su margen de error, el porcentaje de vida consumida y el estado de la pieza.

Por defecto, la app avisa desde el 75 % de vida consumida y da alerta crítica desde el 90 %. Son valores de partida, no de una norma, y se pueden cambiar.

La app no trae límites de desgaste: dependen del número de parte. Búscalos en el manual de servicio, en tu pauta de mantenimiento o con tu distribuidor.

## Detección automática

La app propone los extremos en puntas, adaptadores, protectores de labio, bujes, barras, brocas y polines. En las demás piezas la medida parte de un perno, un pasador o el fondo de una ranura, y se marca a mano.

La propuesta se ve con línea punteada y hay que confirmarla antes de guardar. Si la app toma otro objeto, toca la pieza correcta en la foto. La detección corre en el equipo de cada persona: la foto no se envía.

En 84 fotos públicas de herramientas y objetos, varias con más de un objeto, acertó la pieza sola en 45 y al tocarla en 48. Cuando acertó, el error típico de cada extremo fue de 0,7 % del largo. No eran piezas de minería, así que falta comprobarla con piezas reales.

## Cómo abrirla

Descarga el proyecto con **Code > Download ZIP**, descomprímelo y abre `index.html` en el navegador. No hay que instalar nada. Abierta así no detecta la pieza, porque el navegador bloquea el modelo en archivos locales: marca los extremos a mano, o abre la app desde una dirección web para usar la detección.

## Qué cambia fuera de Claude

La app se creó como página dentro de Claude y usa algunos servicios de esa plataforma.

| Función | En Claude | Con estos archivos |
|---|---|---|
| Medir, alertas, guía y normas | Sí | Sí |
| Historial y tendencia | En línea | Solo en el navegador donde se guardó |
| Foto guardada en el historial | Sí | No |
| Descargar la foto con cotas y el CSV | Sí | No |
| Revisión visual con Claude | Sí | No |

Para tener estas funciones fuera de Claude hay que adaptar el código.

## Límites de la medición

- Solo se ha probado con una foto simulada. Antes de decidir cambios con ella, compárala con un calibre en piezas reales.
- Mide lo que se ve de perfil. El espesor de un revestimiento instalado no se ve en una foto.
- El margen de error no incluye la deformación de la lente ni una hoja mal puesta.
- No sustituye una inspección ni certifica el cumplimiento de normas.

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html` | Pantallas, guía y normas |
| `app.css` | Diseño |
| `app.js` | Pasos, marcas sobre la foto, historial y alertas |
| `geo.js` | Cálculo de medidas, desgaste y margen de error |
| `catalogo.js` | Equipos, modelos, piezas y señales de cambio |
| `demo.js` | Foto simulada del ejemplo |
| `detector.js` | Detección de la hoja, la pieza y sus extremos |
| `modelo/` | MediaPipe 0.10.21 y el modelo MagicTouch, de Google, con licencia Apache 2.0 |

Proyecto independiente, sin relación con Caterpillar.
