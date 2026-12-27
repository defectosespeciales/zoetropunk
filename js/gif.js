/*
 * Lector de GIF animado, sin dependencias.
 * leerGif(bytes, maximo, alFotograma) descodifica hasta `maximo` fotogramas ya
 * compuestos (equivale a "convert -coalesce") y devuelve cuántos ha leído.
 * alFotograma(rgba, ancho, alto, indice) puede ser asíncrona. El búfer rgba se
 * reutiliza entre fotogramas: hay que copiar lo que se quiera conservar.
 */
(function (global) {
  'use strict';

  async function leerGif(bytes, maximo, alFotograma) {
    const firma = String.fromCharCode(...bytes.subarray(0, 6));
    if (firma !== 'GIF87a' && firma !== 'GIF89a') {
      throw new Error('El archivo no es un GIF válido.');
    }

    let pos = 6;
    const u16 = () => { const v = bytes[pos] | (bytes[pos + 1] << 8); pos += 2; return v; };
    const saltarBloques = () => {
      while (pos < bytes.length) {
        const n = bytes[pos++];
        if (!n) return;
        pos += n;
      }
    };
    const leerPaleta = (indicadores) => {
      const largo = 3 * (2 << (indicadores & 7));
      const paleta = bytes.subarray(pos, pos + largo);
      pos += largo;
      return paleta;
    };

    const ancho = u16();
    const alto = u16();
    const indicadores = bytes[pos];
    pos += 3; // indicadores, color de fondo y proporción de píxel
    if (!ancho || !alto) throw new Error('El GIF no tiene dimensiones válidas.');
    const paletaGlobal = indicadores & 0x80 ? leerPaleta(indicadores) : null;

    const lienzo = new Uint8ClampedArray(ancho * alto * 4);
    let transparente = -1;
    let desecho = 0;
    let leidos = 0;

    while (pos < bytes.length && leidos < maximo) {
      const bloque = bytes[pos++];

      if (bloque === 0x21) { // extensión
        const tipo = bytes[pos++];
        if (tipo === 0xf9) { // control gráfico
          const ind = bytes[pos + 1];
          desecho = (ind >> 2) & 7;
          transparente = ind & 1 ? bytes[pos + 4] : -1;
        }
        saltarBloques();
        continue;
      }
      if (bloque !== 0x2c) break; // fin del GIF, o datos dañados

      const x0 = u16();
      const y0 = u16();
      const w = u16();
      const h = u16();
      const ind = bytes[pos++];
      const paleta = ind & 0x80 ? leerPaleta(ind) : paletaGlobal;
      const bitsMinimos = bytes[pos++];
      if (!paleta || !(bitsMinimos >= 1 && bitsMinimos <= 11)) break;

      const inicio = pos;
      saltarBloques();
      const indices = descomprimir(bytes, inicio, bitsMinimos, w * h);

      const previo = desecho === 3 ? lienzo.slice() : null;
      const filas = ind & 0x40 ? filasEntrelazadas(h) : null;
      const recorrer = (fn) => {
        for (let f = 0; f < h; f++) {
          const y = y0 + (filas ? filas[f] : f);
          if (y >= alto) continue;
          for (let c = 0; c < w && x0 + c < ancho; c++) {
            fn((y * ancho + x0 + c) * 4, f * w + c);
          }
        }
      };

      recorrer((destino, origen) => {
        const color = indices[origen];
        if (color === transparente || color === 0xffff) return;
        lienzo[destino] = paleta[color * 3];
        lienzo[destino + 1] = paleta[color * 3 + 1];
        lienzo[destino + 2] = paleta[color * 3 + 2];
        lienzo[destino + 3] = 255;
      });

      await alFotograma(lienzo, ancho, alto, leidos);
      leidos++;

      if (desecho === 2) recorrer((destino) => lienzo.fill(0, destino, destino + 4));
      else if (previo) lienzo.set(previo);
      transparente = -1;
      desecho = 0;
    }

    if (!leidos) throw new Error('No se ha podido leer ningún fotograma del GIF.');
    return leidos;
  }

  function filasEntrelazadas(h) {
    const filas = [];
    for (const [desde, paso] of [[0, 8], [4, 8], [2, 4], [1, 2]]) {
      for (let y = desde; y < h; y += paso) filas.push(y);
    }
    return filas;
  }

  // LZW. Los píxeles que falten en un GIF truncado quedan a 0xffff (sin pintar).
  function descomprimir(bytes, pos, bitsMinimos, total) {
    const salida = new Uint16Array(total).fill(0xffff);
    const prefijo = new Uint16Array(4096);
    const sufijo = new Uint16Array(4096);
    const pila = new Uint16Array(4097);
    const limpiar = 1 << bitsMinimos;
    const fin = limpiar + 1;
    for (let i = 0; i < limpiar; i++) sufijo[i] = i;

    let bits = bitsMinimos + 1;
    let siguiente = fin + 1;
    let anterior = -1;
    let primero = 0;
    let acumulado = 0;
    let disponibles = 0;
    let restante = 0;
    let n = 0;

    while (n < total) {
      while (disponibles < bits) {
        if (!restante) {
          restante = bytes[pos++];
          if (!restante) return salida;
        }
        if (pos >= bytes.length) return salida;
        acumulado |= bytes[pos++] << disponibles;
        disponibles += 8;
        restante--;
      }
      const codigo = acumulado & ((1 << bits) - 1);
      acumulado >>>= bits;
      disponibles -= bits;

      if (codigo === fin) break;
      if (codigo === limpiar) {
        bits = bitsMinimos + 1;
        siguiente = fin + 1;
        anterior = -1;
        continue;
      }
      if (codigo > siguiente || (anterior < 0 && codigo >= limpiar)) break; // dañado

      let actual = codigo;
      let alturaPila = 0;
      if (codigo === siguiente) {
        pila[alturaPila++] = primero;
        actual = anterior;
      }
      while (actual >= limpiar) {
        pila[alturaPila++] = sufijo[actual];
        actual = prefijo[actual];
      }
      primero = sufijo[actual];
      pila[alturaPila++] = primero;
      while (alturaPila && n < total) salida[n++] = pila[--alturaPila];

      if (anterior >= 0 && siguiente < 4096) {
        prefijo[siguiente] = anterior;
        sufijo[siguiente] = primero;
        siguiente++;
        if (siguiente === 1 << bits && bits < 12) bits++;
      }
      anterior = codigo;
    }
    return salida;
  }

  global.leerGif = leerGif;
})(window);
