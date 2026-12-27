# Zoetropunk

Crea un zoótropo imprimible para tocadiscos a partir de un GIF animado: 54 fotogramas para 33 rpm o 40 para 45 rpm. El resultado se descarga en PNG (300 ppp) o en PDF A4 con guía de corte.

Es una web estática en JavaScript, sin dependencias. El GIF se procesa en el navegador: no se sube a ningún servidor ni se almacena.

- `index.html`: portada
- `zoetropunk33/`, `zoetropunk45/`: páginas de cada formato
- `js/gif.js`: lector de GIF
- `js/zoetropo.js`: medidas, montaje del disco, PNG y PDF
- `js/pagina.js`: formulario y vista del resultado

Para imprimir, usa el PDF a tamaño real (100 %, sin ajustar a la página).
