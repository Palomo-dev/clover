/**
 * El teclado del celular en las dos webs. Al abrirse no encoge la página: la tapa. Lo pegado abajo («Continuar», la caja de
 * escribir) queda detrás. Aquí se mide cuánto tapa y se deja en `--cl-teclado` y `data-teclado` de la raíz; cada web sube
 * con eso sus bandejas (`estilos/teclado.css`), como hacen las apps.
 */
const VARIABLE = '--cl-teclado';
/** Menos que esto no es un teclado: son las barras del navegador al aparecer y esconderse. */
const MINIMO = 120;
/** Lo que se deja libre bajo el campo para que la bandeja no lo tape. */
const AIRE = 150;
/** De un campo más alto que el espacio que queda, se muestra el comienzo. */
const RENGLONES = 110;
const SIN_TECLADO = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);

export const seEscribe = (e: Element | null): e is HTMLElement =>
  e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && !SIN_TECLADO.has(e.type)) || (e instanceof HTMLElement && e.isContentEditable);

/** `fondo`: dónde termina la página pegada abajo. `vista`: lo que de verdad se ve. */
export function altoDelTeclado(fondo: number, vista: { offsetTop: number; height: number; scale: number }): number {
  // Con la página ampliada a dos dedos se ve menos, y no es por el teclado.
  if (Math.abs(vista.scale - 1) > 0.05) return 0;
  const tapado = Math.round(fondo - vista.offsetTop - vista.height);
  return tapado >= MINIMO ? tapado : 0;
}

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

  let alto = 0;
  let cuadro = 0;
  let reloj: ReturnType<typeof setTimeout> | undefined;

  /** En iPhone, al cerrar el teclado la página puede quedar corrida, con una franja vacía abajo: moverla la acomoda. */
  const acomodar = () => {
    if (alto || vista.offsetTop <= 0 || Math.abs(vista.scale - 1) > 0.05) return;
    const { scrollX: x, scrollY: y } = window;
    window.scrollTo({ left: x, top: y + 1, behavior: 'instant' });
    window.scrollTo({ left: x, top: y, behavior: 'instant' });
  };

  const mostrarCampo = () => {
    const campo = document.activeElement;
    if (!alto || !seEscribe(campo)) return;
    if (capaFija(campo)) {
      campo.scrollIntoView({ block: 'nearest' });
      return;
    }
    const { top, bottom } = campo.getBoundingClientRect();
    const sobra = Math.min(bottom, top + RENGLONES) - (vista.offsetTop + vista.height - AIRE);
    if (sobra > 0) window.scrollBy({ top: sobra, behavior: 'instant' });
  };

  const medir = () => {
    cuadro = 0;
    const nuevo = seEscribe(document.activeElement) ? altoDelTeclado(sonda.getBoundingClientRect().bottom, vista) : 0;
    if (nuevo === alto) return;
    const antes = alto;
    alto = nuevo;
    if (alto) {
      raiz.style.setProperty(VARIABLE, `${alto}px`);
      raiz.dataset['teclado'] = '';
    } else {
      raiz.style.removeProperty(VARIABLE);
      delete raiz.dataset['teclado'];
    }
    clearTimeout(reloj);
    if (!antes) reloj = setTimeout(mostrarCampo, 120);
    else if (!alto) reloj = setTimeout(acomodar, 350);
  };
  const pedir = () => {
    cuadro ||= requestAnimationFrame(medir);
  };
  /** De un campo al otro el teclado no se cierra: el alto no cambia, pero el nuevo puede estar tapado. */
  const enfocar = () => {
    pedir();
    if (!alto) return;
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
    delete raiz.dataset['teclado'];
  };
}
