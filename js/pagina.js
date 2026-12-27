/* Comportamiento de las páginas de 33 y 45 rpm (<body data-rpm="33|45">). */
(function () {
  'use strict';

  const ERRORES = {
    'gif-no-valido': ['El archivo no es un GIF válido.', 'The file is not a valid GIF.'],
    'gif-sin-fotogramas': ['No se ha podido leer ningún fotograma del GIF.', 'No frames could be read from the GIF.'],
    otro: ['No se ha podido generar el zoótropo.', 'The zoetrope could not be made.'],
  };

  const rpm = document.body.dataset.rpm;
  const formato = window.FORMATOS[rpm];
  const $ = (id) => document.getElementById(id);
  const disco = $('zoetrope');
  const previa = $('previa');
  let urls = [];
  let urlPrevia = '';

  disco.style.width = `${formato.diametroCm}cm`;
  disco.style.animationDuration = `${formato.segundosVuelta}s`;

  function mostrar(resultado) {
    $('crear').hidden = resultado;
    $('vista').hidden = !resultado;
    window.scrollTo(0, 0);
  }

  // Se escriben los dos idiomas; el CSS muestra el activo.
  function mostrarError(codigo) {
    const textos = ERRORES[codigo] || ERRORES.otro;
    $('error').replaceChildren(...['es', 'en'].map((idioma, i) => {
      const span = document.createElement('span');
      span.lang = idioma;
      span.textContent = `❌ ${textos[i]}`;
      return span;
    }));
  }

  function limpiar() {
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
    disco.classList.remove('rotating');
    disco.style.backgroundImage = '';
  }

  // Enseña el GIF elegido junto al formulario, antes de generar nada.
  function previsualizar() {
    const archivo = $('gif').files[0];
    URL.revokeObjectURL(urlPrevia);
    urlPrevia = archivo ? URL.createObjectURL(archivo) : '';
    previa.hidden = true;
    $('error').textContent = '';
    if (archivo) previa.src = urlPrevia;
    else previa.removeAttribute('src');
  }
  previa.addEventListener('load', () => { previa.hidden = false; });
  previa.addEventListener('error', () => {
    if (urlPrevia && previa.src === urlPrevia) mostrarError('gif-no-valido');
  });
  $('gif').addEventListener('change', previsualizar);
  previsualizar(); // algunos navegadores conservan el archivo al recargar

  $('formulario').addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = $('generar');
    boton.disabled = true;
    $('error').textContent = '';
    $('loading-overlay').style.display = 'flex';
    try {
      const { png, pdf } = await window.generarZoetropo($('gif').files[0], rpm);
      limpiar();
      urls = [URL.createObjectURL(png), URL.createObjectURL(pdf)];
      disco.style.backgroundImage = `url("${urls[0]}")`;
      const nombre = `${document.documentElement.lang === 'en' ? 'zoetrope' : 'zoetropo'}-${rpm}-${Date.now()}`;
      $('descargar-png').href = urls[0];
      $('descargar-png').download = `${nombre}.png`;
      $('descargar-pdf').href = urls[1];
      $('descargar-pdf').download = `${nombre}.pdf`;
      mostrar(true);
    } catch (error) {
      console.error(error);
      mostrarError(error.message);
    } finally {
      $('loading-overlay').style.display = 'none';
      boton.disabled = false;
    }
  });

  $('girar').addEventListener('click', () => disco.classList.toggle('rotating'));
  $('otro').addEventListener('click', () => {
    limpiar();
    $('formulario').reset();
    previsualizar();
    mostrar(false);
  });
})();
