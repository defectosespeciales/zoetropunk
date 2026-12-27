/* Comportamiento de las páginas de 33 y 45 rpm (<body data-rpm="33|45">). */
(function () {
  'use strict';

  const rpm = document.body.dataset.rpm;
  const formato = window.FORMATOS[rpm];
  const $ = (id) => document.getElementById(id);
  const disco = $('zoetrope');
  let urls = [];

  disco.style.width = `${formato.diametroCm}cm`;
  disco.style.animationDuration = `${formato.segundosVuelta}s`;

  function mostrar(resultado) {
    $('crear').hidden = resultado;
    $('vista').hidden = !resultado;
    window.scrollTo(0, 0);
  }

  function limpiar() {
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
    disco.classList.remove('rotating');
    disco.style.backgroundImage = '';
  }

  $('formulario').addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = $('generar');
    const texto = boton.value;
    boton.disabled = true;
    boton.value = 'Procesando...';
    $('error').textContent = '';
    $('loading-overlay').style.display = 'flex';
    try {
      const { png, pdf } = await window.generarZoetropo($('gif').files[0], rpm);
      limpiar();
      urls = [URL.createObjectURL(png), URL.createObjectURL(pdf)];
      disco.style.backgroundImage = `url("${urls[0]}")`;
      const nombre = `zoetropo-${rpm}-${Date.now()}`;
      $('descargar-png').href = urls[0];
      $('descargar-png').download = `${nombre}.png`;
      $('descargar-pdf').href = urls[1];
      $('descargar-pdf').download = `${nombre}.pdf`;
      mostrar(true);
    } catch (error) {
      console.error(error);
      $('error').textContent = `❌ ${error.message}`;
    } finally {
      $('loading-overlay').style.display = 'none';
      boton.disabled = false;
      boton.value = texto;
    }
  });

  $('girar').addEventListener('click', () => disco.classList.toggle('rotating'));
  $('otro').addEventListener('click', () => {
    limpiar();
    $('formulario').reset();
    mostrar(false);
  });
})();
