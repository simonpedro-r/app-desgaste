# Desgaste por foto

App que mide el desgaste de piezas mecánicas de minería a partir de una foto y avisa cuando una pieza se acerca a su límite de uso. El catálogo se basa en equipos Caterpillar usados en minería.

![La app mide un diente de balde y muestra una alerta crítica](captura.png)

*Ejemplo con imagen y valores simulados.*

## Cómo se usa

1. **Equipo:** elige el equipo, el modelo y la pieza.
2. **Foto:** fotografía la pieza con una hoja A4 o carta al lado, a la misma altura que la cara que vas a medir.
3. **Medir:** toca la hoja para detectarla, marca los extremos de la pieza y escribe la medida nueva y el límite de cambio.
4. **Resultado:** verás los milímetros con su margen de error, el porcentaje de vida consumida y el estado de la pieza.

Por defecto, la app avisa desde el 75 % de vida consumida y da alerta crítica desde el 90 %. Son valores de partida, no de una norma, y se pueden cambiar.

La app no trae límites de desgaste: dependen del número de parte. Búscalos en el manual de servicio, en tu pauta de mantenimiento o con tu distribuidor.

## Cómo abrirla

Descarga el proyecto con **Code > Download ZIP**, descomprímelo y abre `index.html` en el navegador. No hay que instalar nada.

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

Proyecto independiente, sin relación con Caterpillar.
