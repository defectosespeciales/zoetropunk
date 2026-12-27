# Zoetropunk

Crea un zoótropo imprimible para tocadiscos a partir de un GIF animado: 54 fotogramas para 33 rpm o 40 para 45 rpm. El resultado se descarga en PNG (300 ppp) o en PDF A4 con guía de corte.

Es una web estática en JavaScript, sin dependencias. El GIF se procesa en el navegador: no se sube a ningún servidor ni se almacena.

- `index.html`: portada
- `zoetropunk33/`, `zoetropunk45/`: páginas de cada formato
- `js/gif.js`: lector de GIF
- `js/zoetropo.js`: medidas, montaje del disco, PNG y PDF
- `js/pagina.js`: formulario y vista del resultado

Para imprimir, usa el PDF a tamaño real (100 %, sin ajustar a la página).

La web está en español e inglés: usa el idioma del navegador y se puede fijar con `?lang=es` o `?lang=en`.

## English

Make a printable zoetrope for your turntable from an animated GIF: 54 frames for 33 rpm or 40 for 45 rpm, as a PNG (300 dpi) or an A4 PDF with a cutting line. It is a static JavaScript site with no dependencies. The GIF is processed in the browser: it is not uploaded or stored. Print the PDF at actual size (100%).

---

© DFX 2026. Todos los derechos reservados. All rights reserved. Consulta / See [LICENSE](LICENSE).
