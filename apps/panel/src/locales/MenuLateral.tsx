"use client";
/**
 * Menú lateral común (A2–A16). Se contrae a una franja de íconos con un botón de verdad
 * («Cerrar menú» / «Abrir menú», con aria-expanded). La elección se guarda en la cookie
 * `clover_panel_menu` para que el servidor pinte el menú igual en la próxima visita.
 * Sin elección guardada («auto»): abierto desde 1440 px y contraído por debajo (CSS).
 * Contraído, cada enlace conserva su nombre accesible (texto oculto a la vista), lo
 * muestra en una burbuja al pasar el cursor o al enfocarlo, y los contadores siguen visibles.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState, type FocusEvent, type MouseEvent } from "react";
import type { Pendientes, Persona } from "@/datos/tipos/comun";
import { COOKIE_MENU, type PreferenciaMenu } from "./constantes";
import { Icono } from "./Icono";
import { MENU, MENU_FISCAL, type ElementoMenu } from "./menu";

/** Ancho desde el que el menú va abierto cuando la persona no ha elegido. */
export const ANCHO_MENU_ABIERTO = 1440;

/** En el menú del rol de fiscalización cada pestaña es exacta; en el del equipo,
 *  «Fiscalización» queda activa en cualquier /fiscalizacion/*. */
function activo(ruta: string, actual: string, exacta: boolean): boolean {
  if (exacta) return actual === ruta;
  if (ruta.startsWith("/fiscalizacion/")) return actual.startsWith("/fiscalizacion/");
  return actual === ruta || actual.startsWith(`${ruta}/`);
}

interface Burbuja {
  texto: string;
  top: number;
  left: number;
}

export function MenuLateral({
  persona,
  pendientes,
  salir,
  preferencia,
}: {
  persona: Persona;
  pendientes: Pendientes;
  salir: () => Promise<void>;
  /** Lo que la persona eligió la última vez (cookie); «auto» si nunca eligió. */
  preferencia: PreferenciaMenu;
}) {
  const actual = usePathname();
  const fiscal = persona.rol === "fiscalizacion";
  const idLista = useId();
  // null = «auto» todavía sin medir (en el servidor no se conoce el ancho de la ventana).
  const [contraido, setContraido] = useState<boolean | null>(
    preferencia === "auto" ? null : preferencia === "contraido",
  );
  const [eligio, setEligio] = useState(preferencia !== "auto");
  const [burbuja, setBurbuja] = useState<Burbuja | null>(null);

  // En «auto» el estado sigue al ancho de la ventana hasta que la persona elige.
  useEffect(() => {
    if (eligio) return;
    const mq = window.matchMedia(`(min-width: ${ANCHO_MENU_ABIERTO}px)`);
    const medir = () => setContraido(!mq.matches);
    medir();
    mq.addEventListener("change", medir);
    return () => mq.removeEventListener("change", medir);
  }, [eligio]);

  const estaContraido = contraido ?? false;

  const alternar = () => {
    const siguiente = !estaContraido;
    setContraido(siguiente);
    setEligio(true);
    setBurbuja(null);
    const valor: PreferenciaMenu = siguiente ? "contraido" : "abierto";
    document.cookie = `${COOKIE_MENU}=${valor}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  };

  const mostrar = (texto: string) => (ev: MouseEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    if (!estaContraido) return;
    const r = ev.currentTarget.getBoundingClientRect();
    setBurbuja({ texto, top: r.top + r.height / 2, left: r.right + 8 });
  };
  const ocultar = () => setBurbuja(null);

  // Solo un elemento activo: el de la ruta más específica que coincide
  // (en /sorteos/transmision, «Transmisión» y no «Sorteos»).
  const rutaActiva = (fiscal ? MENU_FISCAL : MENU.filter((x): x is ElementoMenu => "ruta" in x))
    .map((x) => x.ruta)
    .filter((r) => activo(r, actual, fiscal))
    .sort((a, b) => b.length - a.length)[0];

  const enlace = (e: ElementoMenu) => {
    const n = e.cola ? pendientes[e.cola] : 0;
    const es = e.ruta === rutaActiva;
    const textoBurbuja = n > 0 ? `${e.texto} · ${n} pendientes` : e.texto;
    return (
      <Link
        key={e.ruta}
        href={e.ruta}
        aria-current={es ? "page" : undefined}
        onMouseEnter={mostrar(textoBurbuja)}
        onMouseLeave={ocultar}
        onFocus={mostrar(textoBurbuja)}
        onBlur={ocultar}
      >
        <Icono nombre={e.icono} />
        <span className="px-menu-texto">{e.texto}</span>
        {n > 0 && (
          <span className="cl-menu-lateral__cuenta">
            {n}
            <span className="cl-oculto"> pendientes</span>
          </span>
        )}
      </Link>
    );
  };

  const estado = contraido === null ? "auto" : estaContraido ? "contraido" : "abierto";

  return (
    <nav
      className={`cl-menu-lateral px-menu-denso px-menu px-menu--${estado}`}
      aria-label="Panel"
      // «medido» = el estado ya refleja el ancho real (en «auto», tras medir en el navegador).
      data-medido={contraido === null ? undefined : "si"}
    >
      <div className="px-menu-cabeza">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="cl-menu-lateral__logo px-menu-logo-largo" src="/marca/clover_horizontal_positivo_sinfondo.svg" alt="Clover" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="px-menu-logo-corto" src="/marca/clover_simbolo_positivo_sinfondo.svg" alt="Clover" />
        <button
          type="button"
          className="cl-btn-icono px-menu-boton"
          aria-expanded={!estaContraido}
          aria-controls={idLista}
          aria-label={estaContraido ? "Abrir menú" : "Cerrar menú"}
          onClick={alternar}
          onMouseEnter={mostrar("Abrir menú")}
          onMouseLeave={ocultar}
          onFocus={mostrar("Abrir menú")}
          onBlur={ocultar}
        >
          <Icono nombre={estaContraido ? "adelante" : "atras"} />
        </button>
      </div>
      <div className="px-menu-lista" id={idLista}>
        {fiscal ? (
          <>
            <span className="cl-solo-lectura px-menu-solo-lectura" style={{ margin: "0 12px 8px" }} title="Solo lectura">
              <Icono nombre="ojo" tam={16} />
              <span className="px-menu-texto">Solo lectura</span>
            </span>
            <span className="cl-menu-lateral__grupo cl-rotulo" style={{ marginTop: 4 }}>
              <span className="px-menu-texto">Fiscalización</span>
            </span>
            {MENU_FISCAL.map(enlace)}
          </>
        ) : (
          MENU.map((e) =>
            "grupo" in e ? (
              <span key={e.grupo} className="cl-menu-lateral__grupo cl-rotulo">
                <span className="px-menu-texto">{e.grupo}</span>
              </span>
            ) : (
              enlace(e)
            ),
          )
        )}
      </div>
      <div className="cl-menu-lateral__usuario">
        <span className="cl-avatar cl-avatar--s" aria-hidden="true" title={`${persona.nombre} · ${persona.rolTexto}`}>
          {persona.iniciales}
        </span>
        <div className="px-menu-texto px-menu-persona" style={{ minWidth: 0, flex: 1 }}>
          <p className="cl-cuerpo-fuerte px-una-linea">{persona.nombre}</p>
          <p className="cl-pie cl-texto-2">{persona.rolTexto}</p>
        </div>
        <form action={salir}>
          <button
            type="submit"
            className="cl-btn-icono"
            aria-label="Salir del panel"
            onMouseEnter={mostrar("Salir del panel")}
            onMouseLeave={ocultar}
            onFocus={mostrar("Salir del panel")}
            onBlur={ocultar}
          >
            <Icono nombre="salir" />
          </button>
        </form>
      </div>
      {burbuja && estaContraido && (
        <div className="px-menu-burbuja" aria-hidden="true" style={{ top: burbuja.top, left: burbuja.left }}>
          {burbuja.texto}
        </div>
      )}
    </nav>
  );
}
