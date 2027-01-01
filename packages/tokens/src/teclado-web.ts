/**
 * El teclado del celular en las dos webs. Al abrirse no encoge la página: la tapa, con lo pegado abajo. Aquí se mide cuánto
 * tapa y se deja en `--cl-teclado` y `data-teclado` de la raíz. Con eso (`estilos/teclado.css`) los botones de abajo dejan de
 * flotar y quedan al final del formulario, y las hojas y las cajas de escribir suben.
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
/** Lo que se deja libre bajo el campo para que la bandeja no lo tape. */
const AIRE = 150;
/** Lo que ocupa la cabecera pegada arriba, con el nombre del campo debajo. */
const CABECERA = 110;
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
  let reloj: ReturnType<typeof setTimeout> | undefined;

  /** En iPhone, al cerrar el teclado la página puede quedar corrida, con una franja vacía abajo: moverla la acomoda. */
  const acomodar = () => {
    if (abierto || vista.offsetTop <= 0 || Math.abs(vista.scale - 1) > 0.05) return;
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
    const fin = vista.offsetTop + vista.height;
    let sobra = Math.min(bottom, top + RENGLONES) - (fin - AIRE);
    // Si el botón de enviar cabe con el campo (un solo dato), se muestran los dos.
    const boton = campo.closest('form')?.querySelector('[type=submit]')?.getBoundingClientRect();
    if (boton && boton.bottom - top < vista.height - barra - CABECERA) sobra = Math.max(sobra, boton.bottom - (fin - barra - 16));
    if (sobra > 0) window.scrollBy({ top: sobra, behavior: 'instant' });
  };

  const medir = () => {
    cuadro = 0;
    const fondo = sonda.getBoundingClientRect().bottom;
    const ahora = seEscribe(document.activeElement) && tecladoAbierto(fondo, vista);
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
    clearTimeout(reloj);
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

  vista.addEventListener('resize', pedir);
  vista.addEventListener('scroll', pedir);
  document.addEventListener('focusin', enfocar);
  document.addEventListener('focusout', pedir);
  return () => {
    vista.removeEventListener('resize', pedir);
    vista.removeEventListener('scroll', pedir);
    document.removeEventListener('focusin', enfocar);
    document.removeEventListener('focusout', pedir);
    cancelAnimationFrame(cuadro);
    clearTimeout(reloj);
    sonda.remove();
    raiz.style.removeProperty(VARIABLE);
    raiz.style.removeProperty(BARRA);
    delete raiz.dataset['teclado'];
  };
}
