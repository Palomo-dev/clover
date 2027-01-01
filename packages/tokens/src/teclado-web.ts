/**
 * El teclado del celular en las dos webs. Al abrirse no encoge la página: la tapa, con lo pegado abajo. Aquí se mide cuánto
 * tapa y se deja en `--cl-teclado` y `data-teclado` de la raíz. Con eso (`estilos/teclado.css`) la bandeja de abajo queda
 * escondida mientras se escribe, como si el teclado la tapara, y suben solo las hojas y las cajas de escribir.
 *
 * Desde la versión 26, Safari en iPhone pone encima del teclado una barra (flechas, ✓ y la dirección) que flota sobre la página
 * y no se descuenta de lo que dice que se ve. `--cl-barra-teclado` es lo que ocupa: ahí no se deja nada que haya que tocar.
 *
 * Para mostrar lo del final, el navegador corre la vista sobre el teclado sin que la página crezca. Por eso a la página no se le
 * suma el alto del teclado (quedaría un hueco), y que la vista esté corrida no quiere decir que el teclado se cerró.
 */
const VARIABLE = '--cl-teclado';
const BARRA = '--cl-barra-teclado';
const ALTO_BARRA = 96;
/** Menos que esto no es un teclado: son las barras del navegador al aparecer y esconderse. */
const MINIMO = 120;
/** Lo que se deja libre entre el campo y el teclado: la barra de Safari, con la ayuda o el error del campo encima. */
const AIRE = 150;
/** De un campo más alto que el espacio que queda, se muestra el comienzo. */
const RENGLONES = 110;
const SIN_TECLADO = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);

export function barraSobreElTeclado(agente: string): number {
  const version = /(?:iPhone|iPad|iPod).*Version\/(\d+)/.exec(agente);
  return version && Number(version[1]) >= 26 ? ALTO_BARRA : 0;
}

export const seEscribe = (e: Element | null): e is HTMLElement =>
  e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && !SIN_TECLADO.has(e.type)) || (e instanceof HTMLElement && e.isContentEditable);

interface Vista {
  offsetTop: number;
  height: number;
  scale: number;
}

/** `fondo`: dónde termina la página pegada abajo. `vista`: lo que de verdad se ve. */
export const tecladoAbierto = (fondo: number, vista: Vista): boolean =>
  // Con la página ampliada a dos dedos se ve menos, y no es por el teclado.
  Math.abs(vista.scale - 1) <= 0.05 && fondo - vista.height >= MINIMO;

/** Cuánto hay que subir lo pegado abajo para que se vea. Con la vista corrida hasta el final, nada. */
export const altoDelTeclado = (fondo: number, vista: Vista): number =>
  tecladoAbierto(fondo, vista) ? Math.max(0, Math.round(fondo - vista.offsetTop - vista.height)) : 0;

function capaFija(e: Element): Element | null {
  for (let x: Element | null = e; x && x !== document.body; x = x.parentElement) if (getComputedStyle(x).position === 'fixed') return x;
  return null;
}

/** Dónde termina lo que hay escrito en la página, sin contar lo que flota. */
function finDelContenido(): number {
  let fin = -Infinity;
  for (const e of document.body.querySelectorAll('input,textarea,button,a,p,span,b,small,label,h1,h2,h3,li,img,svg')) {
    const { bottom, width, height } = e.getBoundingClientRect();
    if (bottom <= fin || width < 2 || height < 2) continue;
    let flota = getComputedStyle(e).visibility === 'hidden';
    for (let x: Element | null = e; !flota && x && x !== document.body; x = x.parentElement) flota = /fixed|sticky/.test(getComputedStyle(x).position);
    if (!flota) fin = bottom;
  }
  return fin;
}

/** Empieza a mirar el teclado. Devuelve cómo dejar de hacerlo. */
export function vigilarTeclado(): () => void {
  const vista = typeof window === 'undefined' ? null : window.visualViewport;
  if (!vista) return () => undefined;
  const raiz = document.documentElement;
  // `innerHeight` no significa lo mismo en todos los navegadores: se mide dónde queda algo pegado abajo.
  const sonda = document.createElement('div');
  sonda.setAttribute('aria-hidden', 'true');
  sonda.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:0;visibility:hidden;pointer-events:none';
  document.body.append(sonda);
  const barra = barraSobreElTeclado(navigator.userAgent);
  if (barra) raiz.style.setProperty(BARRA, `${barra}px`);

  let abierto = false;
  let alto = 0;
  let cuadro = 0;
  /** Lo que se ve sin teclado, con el ancho de ese momento. */
  let completa = { ancho: 0, alto: 0 };
  let reloj: ReturnType<typeof setTimeout> | undefined;

  /** El navegador dejó la página corrida: moverla un punto y devolverla la acomoda. */
  const acomodar = () => {
    if (vista.offsetTop <= 0 || Math.abs(vista.scale - 1) > 0.05) return;
    const { scrollX: x, scrollY: y } = window;
    window.scrollTo({ left: x, top: y + 1, behavior: 'instant' });
    window.scrollTo({ left: x, top: y, behavior: 'instant' });
  };

  const mostrarCampo = () => {
    const campo = document.activeElement;
    if (!abierto || !seEscribe(campo)) return;
    if (capaFija(campo)) {
      campo.scrollIntoView({ block: 'nearest' });
      return;
    }
    const { top, bottom } = campo.getBoundingClientRect();
    // Safari corre la vista para centrar el campo y esconde la cabecera y el título. Si el campo se ve sin eso, se devuelve.
    if (vista.offsetTop > 0 && bottom <= vista.height - AIRE) {
      acomodar();
      return;
    }
    const fin = vista.offsetTop + vista.height;
    const sobra = Math.min(bottom, top + RENGLONES) - (fin - AIRE);
    if (sobra > 0) window.scrollBy({ top: sobra, behavior: 'instant' });
  };

  /**
   * Con el teclado abierto, Safari deja bajar la página el alto del teclado aunque ya se vea entera, y queda un hueco. En las
   * apps no se puede: aquí, si no falta nada por ver, el dedo tampoco baja.
   */
  let dedo: { x: number; y: number } | null = null;
  const alTocar = (e: TouchEvent) => {
    const t = e.touches[0];
    dedo = null;
    if (!abierto || !t || e.touches.length > 1 || !(e.target instanceof Element) || e.target instanceof HTMLTextAreaElement || capaFija(e.target)) return;
    if (finDelContenido() <= vista.offsetTop + vista.height - barra - 16) dedo = { x: t.clientX, y: t.clientY };
  };
  const alMover = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!dedo || !t || !e.cancelable) return;
    const baja = dedo.y - t.clientY;
    if (baja > 0 && baja > Math.abs(dedo.x - t.clientX)) e.preventDefault();
  };

  const medir = () => {
    cuadro = 0;
    const fondo = sonda.getBoundingClientRect().bottom;
    if (completa.ancho !== window.innerWidth) completa = { ancho: window.innerWidth, alto: 0 };
    completa.alto = Math.max(completa.alto, vista.height);
    // Con la página corrida, Safari no siempre dice igual dónde termina: también cuenta cuánto se encogió lo que se ve.
    const ahora = seEscribe(document.activeElement) && tecladoAbierto(Math.max(fondo, completa.alto), vista);
    const nuevo = ahora ? altoDelTeclado(fondo, vista) : 0;
    if (ahora === abierto && nuevo === alto) return;
    const antes = abierto;
    abierto = ahora;
    alto = nuevo;
    if (abierto) {
      raiz.style.setProperty(VARIABLE, `${alto}px`);
      raiz.dataset['teclado'] = '';
    } else {
      raiz.style.removeProperty(VARIABLE);
      delete raiz.dataset['teclado'];
    }
    if (abierto === antes) return;
    // Solo mientras se escribe: un oyente que puede frenar el dedo hace más lento el desplazamiento.
    if (abierto) document.addEventListener('touchmove', alMover, { passive: false });
    else document.removeEventListener('touchmove', alMover);
    clearTimeout(reloj);
    // Al cerrar, puede quedar corrida, con una franja vacía abajo.
    reloj = abierto ? setTimeout(mostrarCampo, 120) : setTimeout(acomodar, 350);
  };
  const pedir = () => {
    cuadro ||= requestAnimationFrame(medir);
  };
  /** De un campo al otro el teclado no se cierra: el alto no cambia, pero el nuevo puede estar tapado. */
  const enfocar = () => {
    pedir();
    if (!abierto) return;
    clearTimeout(reloj);
    reloj = setTimeout(mostrarCampo, 120);
  };

  medir();
  vista.addEventListener('resize', pedir);
  vista.addEventListener('scroll', pedir);
  document.addEventListener('focusin', enfocar);
  document.addEventListener('focusout', pedir);
  document.addEventListener('touchstart', alTocar, { passive: true });
  return () => {
    vista.removeEventListener('resize', pedir);
    vista.removeEventListener('scroll', pedir);
    document.removeEventListener('focusin', enfocar);
    document.removeEventListener('focusout', pedir);
    document.removeEventListener('touchstart', alTocar);
    document.removeEventListener('touchmove', alMover);
    cancelAnimationFrame(cuadro);
    clearTimeout(reloj);
    sonda.remove();
    raiz.style.removeProperty(VARIABLE);
    raiz.style.removeProperty(BARRA);
    delete raiz.dataset['teclado'];
  };
}
