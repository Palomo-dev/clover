import type { Traducir } from "./traductor";

/**
 * Traduce una página ya pintada, sin tocar cada pieza: lee los textos en español, los busca en el catálogo y escribe la
 * traducción en el mismo nodo. Sigue los cambios de React (avisos, diálogos, contadores) antes de que se vean.
 * Lo que escribió una persona no se toca: va en un campo, o dentro de `translate="no"`.
 */
const ATRIBUTOS = ["placeholder", "aria-label", "title", "alt", "aria-valuetext", "aria-description"] as const;
const FUERA = "script,style,textarea,noscript,[translate='no'],[contenteditable='true']";
const TEXTO = 3;
const COMENTARIO = 8;

/** Los espacios de los extremos se conservan: el catálogo solo tiene la frase. */
function pasar(texto: string, t: Traducir): string {
  const [, antes = "", frase = "", despues = ""] = /^(\s*(?:· )?)([\s\S]*?)((?: ·)?\s*)$/.exec(texto) ?? [];
  if (!frase) return texto;
  const limpia = frase.replace(/[ \t\r\n]+/g, " ");
  const nueva = t(limpia);
  return nueva === limpia ? texto : antes + nueva + despues;
}

/** Una etiqueta junta varias frases («Medio de pago: PSE. Cambiar»): si entera no está, se traduce por partes, de la más grande a la más chica. */
function pasarEtiqueta(texto: string, t: Traducir, separadores = [". ", ": ", ", "]): string {
  const entera = pasar(texto, t);
  if (entera !== texto) return entera;
  if (texto.endsWith(".")) return `${pasarEtiqueta(texto.slice(0, -1), t, separadores)}.`;
  const [separador, ...mas] = separadores;
  return separador ? texto.split(separador).map((p) => pasarEtiqueta(p, t, mas)).join(separador) : texto;
}

export function traducirPagina(raiz: HTMLElement, t: Traducir): () => void {
  const textos = new Map<Text, string>();
  const atributos = new Map<Element, Map<string, string>>();
  const fuera = (n: Node) => Boolean((n.nodeType === 1 ? (n as Element) : n.parentElement)?.closest(FUERA));

  /** Los pedazos seguidos de una misma línea («Te faltan », «3», « fotos») son una sola frase. */
  function linea(uno: Text) {
    let n: Node = uno;
    while (n.previousSibling && (n.previousSibling.nodeType === TEXTO || n.previousSibling.nodeType === COMENTARIO)) n = n.previousSibling;
    const pedazos: Text[] = [];
    for (let x: Node | null = n; x && (x.nodeType === TEXTO || x.nodeType === COMENTARIO); x = x.nextSibling) if (x.nodeType === TEXTO) pedazos.push(x as Text);
    const original = pedazos.map((p) => {
      if (!textos.has(p)) textos.set(p, p.data);
      return textos.get(p) ?? "";
    });
    const junto = original.join("");
    // Una cuenta regresiva o lo que dura un video («09:53») no es una hora del día: sin letras, se queda como está.
    const quieto = !/\p{L}/u.test(junto) && n.parentElement?.closest("[role='timer'],[data-duracion]");
    const nuevo = /\p{L}|\d/u.test(junto) && !quieto ? pasar(junto, t) : junto;
    pedazos.forEach((p, i) => {
      const va = nuevo === junto ? (original[i] ?? "") : i === 0 ? nuevo : "";
      if (p.data !== va) p.data = va;
    });
  }
  function atributo(e: Element, nombre: string) {
    let suyos = atributos.get(e);
    if (!suyos) atributos.set(e, (suyos = new Map()));
    const original = suyos.get(nombre) ?? e.getAttribute(nombre);
    if (original === null) return;
    suyos.set(nombre, original);
    const nuevo = pasarEtiqueta(original, t);
    if (e.getAttribute(nombre) !== nuevo) e.setAttribute(nombre, nuevo);
  }
  function todo(n: Node) {
    if (fuera(n)) return;
    if (n.nodeType === TEXTO) return linea(n as Text);
    if (n.nodeType !== 1) return;
    const paseo = document.createTreeWalker(n, 5, (x) => (x.nodeType === 1 && (x as Element).matches(FUERA) ? 2 : 1));
    for (let x: Node | null = n; x; x = paseo.nextNode()) {
      if (x.nodeType === TEXTO) {
        if (!x.previousSibling || x.previousSibling.nodeType === 1 || x === n) linea(x as Text);
      } else if (x.nodeType === 1) for (const a of ATRIBUTOS) if ((x as Element).hasAttribute(a)) atributo(x as Element, a);
    }
  }

  const vigia = new MutationObserver((cambios) => {
    const tocar = new Set<Node>();
    for (const c of cambios) {
      if (c.type === "characterData") {
        textos.set(c.target as Text, (c.target as Text).data);
        tocar.add(c.target);
      } else if (c.type === "attributes" && c.attributeName) {
        atributos.get(c.target as Element)?.delete(c.attributeName);
        if (!fuera(c.target)) atributo(c.target as Element, c.attributeName);
      } else {
        c.addedNodes.forEach((n) => tocar.add(n));
        // Al quitar un pedazo, la línea que queda se arma otra vez.
        if (c.removedNodes.length) for (const v of [c.previousSibling, c.nextSibling]) if (v?.nodeType === TEXTO) tocar.add(v);
      }
    }
    tocar.forEach((n) => n.isConnected && todo(n));
    // Lo que se fue de la página no se guarda.
    if (textos.size > 4000) for (const n of textos.keys()) if (!n.isConnected) textos.delete(n);
    if (atributos.size > 2000) for (const e of atributos.keys()) if (!e.isConnected) atributos.delete(e);
    vigia.takeRecords(); // lo que acaba de escribir el traductor no es un cambio
  });
  const mirar = () => vigia.observe(raiz, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATRIBUTOS] });
  todo(raiz);
  mirar();

  return () => {
    vigia.disconnect();
    textos.forEach((original, n) => {
      if (n.data !== original) n.data = original;
    });
    atributos.forEach((suyos, e) => suyos.forEach((original, a) => e.getAttribute(a) !== original && e.setAttribute(a, original)));
  };
}
