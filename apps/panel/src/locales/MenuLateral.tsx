"use client";
/**
 * Menú del panel: el menú lateral compartido con las secciones, los pendientes y la persona.
 * La elección de contraerlo se guarda en la cookie `clover_panel_menu` para que el servidor lo
 * pinte igual en la próxima visita. Sin elección («auto»): abierto desde 1440 px y contraído por debajo.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { MenuLateral as MenuBase, type SeccionMenu } from "@clover/ui-web";
import type { Pendientes, Permiso, Persona } from "@/datos/tipos/comun";
import { COOKIE_MENU, type PreferenciaMenu } from "./constantes";
import { MENU, MENU_FISCAL, type ElementoMenu } from "./menu";

/** Ancho desde el que el menú va abierto cuando la persona no ha elegido. */
export const ANCHO_MENU_ABIERTO = 1440;

const ID_MENU = "menu-panel";
/** Cuánto se separa la sección activa del borde que se difumina. */
const MARGEN_ACTIVA = 40;

/** En el menú de la autoridad cada sección es exacta; en el del equipo,
 *  «Fiscalización» queda activa en cualquier /fiscalizacion/*. */
function activo(ruta: string, actual: string, exacta: boolean): boolean {
  if (exacta) return actual === ruta;
  if (ruta.startsWith("/fiscalizacion/")) return actual.startsWith("/fiscalizacion/");
  return actual === ruta || actual.startsWith(`${ruta}/`);
}

export function MenuLateral({
  persona,
  pendientes,
  salir,
  preferencia,
  permisos = [],
}: {
  persona: Persona;
  pendientes: Pendientes;
  salir: () => Promise<void>;
  /** Lo que la persona eligió la última vez (cookie); «auto» si nunca eligió. */
  preferencia: PreferenciaMenu;
  /** Los de la sesión: algunas secciones solo existen con el servidor. */
  permisos?: Permiso[];
}) {
  const actual = usePathname();
  const fiscal = persona.rol === "fiscalizacion";
  const [, empezar] = useTransition();
  // null = «auto» todavía sin medir (en el servidor no se conoce el ancho de la ventana).
  const [contraido, setContraido] = useState<boolean | null>(preferencia === "auto" ? null : preferencia === "contraido");
  const [eligio, setEligio] = useState(preferencia !== "auto");

  // En «auto» el estado sigue al ancho de la ventana hasta que la persona elige.
  useEffect(() => {
    if (eligio) return;
    const mq = window.matchMedia(`(min-width: ${ANCHO_MENU_ABIERTO}px)`);
    const medir = () => setContraido(!mq.matches);
    medir();
    mq.addEventListener("change", medir);
    return () => mq.removeEventListener("change", medir);
  }, [eligio]);

  // Con la ventana baja no caben todas: la activa queda a la vista y el borde se difumina donde hay más.
  const [sigue, setSigue] = useState<"arriba" | "abajo" | "ambos" | undefined>(undefined);
  useEffect(() => {
    const caja = document.getElementById(ID_MENU)?.querySelector<HTMLElement>(".cl-menu-lateral__secciones");
    if (!caja) return;
    const medir = () => {
      const arriba = caja.scrollTop > 4;
      const abajo = caja.scrollHeight - caja.clientHeight - caja.scrollTop > 4;
      setSigue(arriba && abajo ? "ambos" : arriba ? "arriba" : abajo ? "abajo" : undefined);
    };
    const activaEn = caja.querySelector<HTMLElement>('[aria-current="page"]');
    if (activaEn) {
      const c = caja.getBoundingClientRect();
      const e = activaEn.getBoundingClientRect();
      if (e.top < c.top + MARGEN_ACTIVA) caja.scrollTop -= c.top + MARGEN_ACTIVA - e.top;
      else if (e.bottom > c.bottom - MARGEN_ACTIVA) caja.scrollTop += e.bottom - (c.bottom - MARGEN_ACTIVA);
    }
    medir();
    caja.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => {
      caja.removeEventListener("scroll", medir);
      window.removeEventListener("resize", medir);
    };
  }, [actual, contraido]);

  const alContraer = (siguiente: boolean) => {
    setContraido(siguiente);
    setEligio(true);
    const valor: PreferenciaMenu = siguiente ? "contraido" : "abierto";
    document.cookie = `${COOKIE_MENU}=${valor}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  };

  const elementos: ElementoMenu[] = (fiscal ? MENU_FISCAL : MENU).filter((x) => !x.permiso || permisos.includes(x.permiso));
  // Una sola activa: la de la ruta más específica (en /sorteos/transmision, «Transmisión» y no «Sorteos»).
  const activa =
    elementos
      .map((x) => x.ruta)
      .filter((r) => activo(r, actual, fiscal))
      .sort((a, b) => b.length - a.length)[0] ?? "";

  const secciones: SeccionMenu[] = elementos.map((e) => ({
    clave: e.ruta,
    etiqueta: e.texto,
    icono: e.icono,
    href: e.ruta,
    ...(e.grupo ? { grupo: e.grupo } : {}),
    ...(e.cola && pendientes[e.cola] > 0 ? { cuenta: pendientes[e.cola] } : {}),
  }));

  return (
    <MenuBase
      id={ID_MENU}
      etiqueta="Panel"
      data-sigue={sigue}
      className={contraido === null ? "pn-menu-auto" : undefined}
      // «medido» = el estado ya refleja el ancho real.
      data-medido={contraido === null ? undefined : "si"}
      apariencia={fiscal ? "autoridad" : "panel"}
      secciones={secciones}
      activa={activa}
      comoEnlace={Link}
      contraido={contraido ?? false}
      alContraer={alContraer}
      usuario={{ nombre: persona.nombre, rol: persona.rolTexto, iniciales: persona.iniciales }}
      alSalir={() => empezar(() => salir())}
    />
  );
}
