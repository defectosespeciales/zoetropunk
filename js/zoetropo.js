/*
 * Generador del disco: GIF -> PNG a 300 ppp y PDF A4.
 * Todo ocurre en memoria; no se envía ni se guarda nada.
 */
(function (global) {
  'use strict';

  const PPP = 300;
  const cmAPx = (cm) => Math.round((cm / 2.54) * PPP);

  const FORMATOS = {
    33: { fotogramas: 54, diametroCm: 10.32, anchoExteriorCm: 0.6, anchoInteriorCm: 0.54, altoCm: 1, agujeroCm: 0.7, segundosVuelta: 1.8 },
    45: { fotogramas: 40, diametroCm: 10.2, anchoExteriorCm: 0.8, anchoInteriorCm: 0.7, altoCm: 1, agujeroCm: 3.8, segundosVuelta: 1.333 },
  };

  const respiro = () => new Promise((r) => setTimeout(r, 0));

  async function generarZoetropo(archivo, rpm) {
    const f = FORMATOS[rpm];
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    const anchoExt = cmAPx(f.anchoExteriorCm);
    const alto = cmAPx(f.altoCm);

    // Cada fotograma se recorta a un cuadrado centrado y se reduce a su casilla.
    const casillas = [];
    await global.leerGif(bytes, f.fotogramas, async (rgba, w, h) => {
      casillas.push(recortarYEscalar(rgba, w, h, anchoExt, alto));
      await respiro();
    });

    const lado = cmAPx(f.diametroCm);
    const disco = new Float32Array(lado * lado * 3).fill(255);
    for (let i = 0; i < f.fotogramas; i++) {
      // Si el GIF tiene menos fotogramas de los necesarios, se repite desde el inicio.
      colocar(disco, lado, casillas[i % casillas.length], {
        anchoExt, anchoInt: cmAPx(f.anchoInteriorCm), alto,
        angulo: (-2 * Math.PI * i) / f.fotogramas,
      });
    }

    const lienzo = pintarDisco(disco, lado, cmAPx(f.agujeroCm));
    const png = await aPng(lienzo);
    const pdf = await aPdf(lienzo);
    return { png, pdf, leidos: casillas.length };
  }

  // Lanczos al reducir imágenes opacas; Mitchell al ampliar o con transparencia
  // (el mismo criterio que aplica ImageMagick por defecto).
  const lanczos = (x) => {
    x = Math.abs(x);
    if (x < 1e-8) return 1;
    if (x >= 3) return 0;
    const p = Math.PI * x;
    return (3 * Math.sin(p) * Math.sin(p / 3)) / (p * p);
  };
  const mitchell = (x) => {
    x = Math.abs(x);
    if (x < 1) return (7 * x * x * x - 12 * x * x + 16 / 3) / 6;
    if (x < 2) return ((-7 / 3) * x * x * x + 12 * x * x - 20 * x + 32 / 3) / 6;
    return 0;
  };

  function pesos(origen, destino, filtro, radio) {
    const escala = Math.max(1, origen / destino);
    const lista = [];
    for (let i = 0; i < destino; i++) {
      const centro = ((i + 0.5) * origen) / destino - 0.5;
      const desde = Math.max(0, Math.ceil(centro - radio * escala));
      const hasta = Math.min(origen - 1, Math.floor(centro + radio * escala));
      const valores = [];
      let suma = 0;
      for (let j = desde; j <= hasta; j++) {
        const p = filtro((j - centro) / escala);
        valores.push(p);
        suma += p;
      }
      lista.push({ desde, valores: valores.map((p) => p / suma) });
    }
    return lista;
  }

  // Devuelve RGBA en coma flotante con alfa premultiplicado (alfa de 0 a 1).
  function recortarYEscalar(rgba, w, h, w2, h2) {
    const lado = Math.min(w, h);
    const x0 = Math.floor((w - lado) / 2);
    const y0 = Math.floor((h - lado) / 2);

    let opaco = true;
    for (let i = 3; i < rgba.length && opaco; i += 4) opaco = rgba[i] === 255;
    const reduce = lado >= w2 && lado >= h2;
    const [filtro, radio] = opaco && reduce ? [lanczos, 3] : [mitchell, 2];
    const horizontal = pesos(lado, w2, filtro, radio);
    const vertical = pesos(lado, h2, filtro, radio);

    const medio = new Float32Array(w2 * lado * 4);
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < w2; x++) {
        const { desde, valores } = horizontal[x];
        const d = (y * w2 + x) * 4;
        for (let k = 0; k < valores.length; k++) {
          const o = ((y0 + y) * w + x0 + desde + k) * 4;
          const p = (valores[k] * rgba[o + 3]) / 255;
          medio[d] += p * rgba[o];
          medio[d + 1] += p * rgba[o + 1];
          medio[d + 2] += p * rgba[o + 2];
          medio[d + 3] += p;
        }
      }
    }

    const salida = new Float32Array(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) {
      const { desde, valores } = vertical[y];
      for (let x = 0; x < w2; x++) {
        const d = (y * w2 + x) * 4;
        for (let k = 0; k < valores.length; k++) {
          const o = ((desde + k) * w2 + x) * 4;
          for (let c = 0; c < 4; c++) salida[d + c] += valores[k] * medio[o + c];
        }
        const alfa = Math.min(1, Math.max(0, salida[d + 3]));
        salida[d + 3] = alfa;
        for (let c = 0; c < 3; c++) salida[d + c] = Math.min(255 * alfa, Math.max(0, salida[d + c]));
      }
    }
    return salida;
  }

  /*
   * Deforma la casilla en trapecio (base ancha hacia fuera), la gira alrededor
   * del centro y la mezcla sobre el disco. Va de píxel de destino a origen, así
   * que la imagen solo se remuestrea una vez.
   */
  function colocar(disco, lado, casilla, { anchoExt, anchoInt, alto, angulo }) {
    const c = lado / 2;
    const cos = Math.cos(angulo);
    const sen = Math.sin(angulo);

    const esquinas = [
      [-anchoExt / 2, -c], [anchoExt / 2, -c],
      [anchoInt / 2, alto - c], [-anchoInt / 2, alto - c],
    ].map(([x, y]) => [c + x * cos - y * sen, c + x * sen + y * cos]);
    const xs = esquinas.map((p) => p[0]);
    const ys = esquinas.map((p) => p[1]);
    const xMin = Math.max(0, Math.floor(Math.min(...xs)) - 1);
    const xMax = Math.min(lado - 1, Math.ceil(Math.max(...xs)) + 1);
    const yMin = Math.max(0, Math.floor(Math.min(...ys)) - 1);
    const yMax = Math.min(lado - 1, Math.ceil(Math.max(...ys)) + 1);

    const muestra = [0, 0, 0, 0];
    for (let py = yMin; py <= yMax; py++) {
      for (let px = xMin; px <= xMax; px++) {
        const dx = px + 0.5 - c;
        const dy = py + 0.5 - c;
        const x = dx * cos + dy * sen; // desde el eje de la casilla
        const y = -dx * sen + dy * cos + c; // desde el borde exterior
        if (y < -1 || y > alto + 1) continue;

        // Perspectiva: el inverso del ancho varía linealmente con la fila de origen.
        const ancho = anchoExt - ((anchoExt - anchoInt) * y) / alto;
        const v = ((1 / ancho - 1 / anchoExt) / (1 / anchoInt - 1 / anchoExt)) * alto;
        const u = (x / ancho + 0.5) * anchoExt;
        if (u < -0.5 || u > anchoExt + 0.5 || v < -0.5 || v > alto + 0.5) continue;

        bilineal(casilla, anchoExt, alto, u - 0.5, v - 0.5, muestra);
        const d = (py * lado + px) * 3;
        const resto = 1 - muestra[3];
        disco[d] = muestra[0] + disco[d] * resto;
        disco[d + 1] = muestra[1] + disco[d + 1] * resto;
        disco[d + 2] = muestra[2] + disco[d + 2] * resto;
      }
    }
  }

  // Fuera de la casilla todo es transparente, lo que suaviza los bordes.
  function bilineal(img, w, h, x, y, salida) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    salida.fill(0);
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const sx = xi + i;
        const sy = yi + j;
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        const p = (i ? fx : 1 - fx) * (j ? fy : 1 - fy);
        const o = (sy * w + sx) * 4;
        for (let k = 0; k < 4; k++) salida[k] += p * img[o + k];
      }
    }
  }

  function pintarDisco(disco, lado, agujero) {
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = lado;
    const ctx = lienzo.getContext('2d');
    const datos = ctx.createImageData(lado, lado);
    for (let i = 0; i < lado * lado; i++) {
      datos.data[i * 4] = disco[i * 3];
      datos.data[i * 4 + 1] = disco[i * 3 + 1];
      datos.data[i * 4 + 2] = disco[i * 3 + 2];
      datos.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(datos, 0, 0);

    const c = lado / 2;
    ctx.globalCompositeOperation = 'destination-in'; // transparente fuera del disco
    ctx.beginPath();
    ctx.arc(c, c, c, 0, 2 * Math.PI);
    ctx.fill();

    ctx.globalCompositeOperation = 'source-over'; // círculo punteado del agujero
    const radio = agujero / 2;
    const trazos = Math.round((2 * Math.PI * radio) / 20);
    ctx.setLineDash([(Math.PI * radio) / trazos]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#000';
    ctx.beginPath();
    ctx.arc(c, c, radio, 0, 2 * Math.PI);
    ctx.stroke();
    return lienzo;
  }

  async function aPng(lienzo) {
    const blob = await new Promise((r) => lienzo.toBlob(r, 'image/png'));
    if (!blob) throw new Error('El navegador no ha podido crear el PNG.');
    // Se añade la resolución (bloque pHYs) para que se imprima a tamaño real.
    const trozo = new Uint8Array(21);
    const vista = new DataView(trozo.buffer);
    const porMetro = Math.round(PPP / 0.0254);
    vista.setUint32(0, 9);
    trozo.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
    vista.setUint32(8, porMetro);
    vista.setUint32(12, porMetro);
    trozo[16] = 1; // píxeles por metro
    vista.setUint32(17, crc32(trozo.subarray(4, 17)));
    const finCabecera = 33; // firma (8) + IHDR (25)
    return new Blob([blob.slice(0, finCabecera), trozo, blob.slice(finCabecera)], { type: 'image/png' });
  }

  function crc32(datos) {
    let crc = -1;
    for (const b of datos) {
      crc ^= b;
      for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return ~crc >>> 0;
  }

  // A4 con el disco en la mitad superior y un círculo gris como guía de corte.
  async function aPdf(lienzo) {
    const lado = lienzo.width;
    const rgba = lienzo.getContext('2d').getImageData(0, 0, lado, lado).data;
    let imagen = new Uint8Array(lado * lado * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4) {
      const a = rgba[i + 3] / 255;
      for (let k = 0; k < 3; k++) imagen[j++] = Math.round(rgba[i + k] * a + 255 * (1 - a));
    }
    let filtro = '';
    if ('CompressionStream' in global) {
      const flujo = new Blob([imagen]).stream().pipeThrough(new CompressionStream('deflate'));
      imagen = new Uint8Array(await new Response(flujo).arrayBuffer());
      filtro = '/Filter /FlateDecode ';
    }

    const pt = 72 / PPP;
    const [anchoPag, altoPag] = [2480 * pt, 3508 * pt];
    const r = (lado * pt) / 2;
    const cx = anchoPag / 2;
    const cy = altoPag * 0.75; // el eje Y del PDF empieza abajo
    const n = (v) => v.toFixed(3);
    const k = r * 0.5522848; // círculo con cuatro curvas de Bézier
    const contenido = [
      `q ${n(2 * r)} 0 0 ${n(2 * r)} ${n(cx - r)} ${n(cy - r)} cm /Disco Do Q`,
      '0.5 G 0.25 w',
      `${n(cx + r)} ${n(cy)} m`,
      `${n(cx + r)} ${n(cy + k)} ${n(cx + k)} ${n(cy + r)} ${n(cx)} ${n(cy + r)} c`,
      `${n(cx - k)} ${n(cy + r)} ${n(cx - r)} ${n(cy + k)} ${n(cx - r)} ${n(cy)} c`,
      `${n(cx - r)} ${n(cy - k)} ${n(cx - k)} ${n(cy - r)} ${n(cx)} ${n(cy - r)} c`,
      `${n(cx + k)} ${n(cy - r)} ${n(cx + r)} ${n(cy - k)} ${n(cx + r)} ${n(cy)} c s`,
    ].join('\n');

    const partes = [];
    const posiciones = [];
    let largo = 0;
    const escribir = (p) => {
      if (typeof p === 'string') p = new TextEncoder().encode(p);
      partes.push(p);
      largo += p.length;
    };
    const objeto = (cabecera, flujo) => {
      posiciones.push(largo);
      escribir(`${posiciones.length} 0 obj\n${cabecera}\n`);
      if (flujo) {
        escribir('stream\n');
        escribir(flujo);
        escribir('\nendstream\n');
      }
      escribir('endobj\n');
    };
    escribir('%PDF-1.4\n');
    objeto('<< /Type /Catalog /Pages 2 0 R >>');
    objeto('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    objeto(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(anchoPag)} ${n(altoPag)}] /Contents 4 0 R /Resources << /XObject << /Disco 5 0 R >> >> >>`);
    objeto(`<< /Length ${contenido.length} >>`, contenido);
    objeto(`<< /Type /XObject /Subtype /Image /Width ${lado} /Height ${lado} /ColorSpace /DeviceRGB /BitsPerComponent 8 ${filtro}/Length ${imagen.length} >>`, imagen);
    const inicioXref = largo;
    escribir(`xref\n0 ${posiciones.length + 1}\n0000000000 65535 f \n`);
    for (const p of posiciones) escribir(`${String(p).padStart(10, '0')} 00000 n \n`);
    escribir(`trailer\n<< /Size ${posiciones.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`);
    return new Blob(partes, { type: 'application/pdf' });
  }

  global.FORMATOS = FORMATOS;
  global.generarZoetropo = generarZoetropo;
})(window);
