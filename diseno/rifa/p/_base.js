// Solo para ver las pantallas en local: pega el sprite de íconos y define revisar().
// No forma parte del lienzo (armar.py incrusta los íconos de cada mesa).
(async function () {
  for (const url of ['../../clover/iconos.svg', '../i4.svg', '../i5.svg', '../i6.svg', '../i7.svg']) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      const d = document.createElement('div');
      d.innerHTML = await r.text();
      document.body.prepend(d.firstElementChild);
    } catch (e) {}
  }
})();

// revisar(): por cada mesa, % de verde Trébol, desbordes y textos cortados.
window.revisar = function () {
  const VERDE = 'rgb(0, 184, 107)';
  const out = [];
  document.querySelectorAll('.cl-mesa-movil').forEach((mesa) => {
    const m = mesa.getBoundingClientRect();
    const area = m.width * m.height;
    // verde: área de los elementos con fondo, borde o relleno Verde Trébol, recortada a la mesa
    let verdes = 0;
    const total = area / 100;
    mesa.querySelectorAll('*').forEach((el) => {
      const cs = getComputedStyle(el);
      const esVerde = cs.backgroundColor === VERDE || cs.fill === VERDE || (el.tagName === 'path' && cs.color === VERDE);
      if (!esVerde || cs.visibility === 'hidden' || cs.display === 'none') return;
      const r = el.getBoundingClientRect();
      const w = Math.max(0, Math.min(r.right, m.right) - Math.max(r.left, m.left));
      const h = Math.max(0, Math.min(r.bottom, m.bottom) - Math.max(r.top, m.top));
      verdes += w * h;
    });
    const problemas = [];
    mesa.querySelectorAll('*').forEach((el) => {
      if (el.closest('svg')) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if (r.right > m.right + 0.5 || r.left < m.left - 0.5) problemas.push('se sale por el lado: ' + desc(el));
      const cs = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll' && el.clientWidth > 0 && el.children.length === 0)
        problemas.push('texto cortado: ' + desc(el));
    });
    out.push({ mesa: mesa.dataset.mesa, verde: (verdes / total).toFixed(1) + ' %', problemas: [...new Set(problemas)].slice(0, 15) });
  });
  return out;
  function desc(el) { return el.tagName.toLowerCase() + '.' + [...el.classList].join('.') + ' «' + (el.textContent || '').trim().slice(0, 40) + '»'; }
};
