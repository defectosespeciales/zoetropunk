/*
 * Español / inglés. Se carga en <head> para elegir el idioma antes de pintar.
 * Orden: ?lang=es|en en la dirección y, si no, el idioma del navegador.
 * No se guarda nada: la elección viaja en los enlaces.
 * En el HTML, cada texto va dos veces, con lang="es" y lang="en"; el CSS oculta el otro.
 */
(function () {
  'use strict';

  const raiz = document.documentElement;
  const pedido = new URLSearchParams(location.search).get('lang');
  const preferido = (navigator.language || 'es').toLowerCase().startsWith('es') ? 'es' : 'en';
  raiz.lang = pedido === 'es' || pedido === 'en' ? pedido : preferido;

  function aplicar(idioma) {
    raiz.lang = idioma;
    // Título y textos alternativos: el original está en español y data-en lleva el inglés.
    document.querySelectorAll('title, img[data-en]').forEach((el) => {
      const prop = el.tagName === 'IMG' ? 'alt' : 'textContent';
      el.dataset.es ??= el[prop];
      el[prop] = idioma === 'en' && el.dataset.en ? el.dataset.en : el.dataset.es;
    });
    document.querySelectorAll('a[data-conservar-idioma]').forEach((a) => {
      a.href = `${a.getAttribute('href').split('?')[0]}?lang=${idioma}`;
    });
    document.querySelectorAll('[data-idioma]').forEach((a) => {
      if (a.dataset.idioma === idioma) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    aplicar(raiz.lang);
    document.querySelectorAll('[data-idioma]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault(); // sin recargar, para no perder un disco ya generado
        aplicar(a.dataset.idioma);
        try { history.replaceState(null, '', `?lang=${a.dataset.idioma}`); } catch { /* file:// */ }
      });
    });
  });
})();
