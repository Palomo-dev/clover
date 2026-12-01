"use client";
/**
 * A11 · piezas con interacción. Los cambios sin guardar viven en la URL (`cat=`, `rol=`),
 * así que estos controles solo navegan: el servidor recalcula la barra y el resumen.
 * Los cambios con doble aprobación abren el diálogo «¿Guardar y pedir la segunda aprobación?».
 */
import { useEffect, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import type { Rol } from "@/datos/tipos/comun";

/** Interruptor que navega al cambiar (categorías: cambio sin guardar; loterías: abre el diálogo de proponer). */
export function InterruptorUrl({
  marcado,
  href,
  etiqueta,
  deshabilitado = false,
  reemplazar = true,
  descrito,
}: {
  marcado: boolean;
  /** URL a la que ir al cambiar. */
  href: string;
  etiqueta: string;
  deshabilitado?: boolean;
  /** `replace` (cambios sin guardar) o `push` (abrir un diálogo). */
  reemplazar?: boolean;
  descrito?: string;
}) {
  const router = useRouter();
  const [valor, setValor] = useState(marcado);
  const [previo, setPrevio] = useState(marcado);
  if (previo !== marcado) {
    setPrevio(marcado);
    setValor(marcado);
  }
  return (
    <input
      className="cl-interruptor"
      type="checkbox"
      role="switch"
      checked={valor}
      disabled={deshabilitado}
      aria-label={etiqueta}
      aria-describedby={descrito}
      onChange={() => {
        if (reemplazar) {
          setValor((v) => !v);
          router.replace(href, { scroll: false });
        } else router.push(href, { scroll: false });
      }}
    />
  );
}

/**
 * Campo «Nuevo valor» de «Porcentajes y límites». Al escribir un valor distinto del
 * actual aparece «Proponer cambio»; Enter hace lo mismo. Lleva el valor y la vigencia
 * (campo `#vigente-ajustes` de la sección) al diálogo de proponer.
 */
export function CampoAjuste({
  id,
  actual,
  nombre,
  sufijo,
  prefijo,
  hrefBase,
  deshabilitado = false,
  descrito,
}: {
  id: string;
  /** Valor actual como se escribe («2,9», «20.000.000»). */
  actual: string;
  nombre: string;
  sufijo?: string;
  prefijo?: string;
  /** URL del diálogo sin `nuevo` ni `vigente`. */
  hrefBase: string;
  deshabilitado?: boolean;
  descrito?: string;
}) {
  const router = useRouter();
  // El padre lo monta con `key={actual}`: si el valor guardado cambia, el campo empieza de nuevo.
  const [valor, setValor] = useState(actual);
  const cambiado = valor.trim() !== "" && valor.trim() !== actual;
  const proponer = () => {
    if (!cambiado) return;
    const vigente = (document.getElementById("vigente-ajustes") as HTMLInputElement | null)?.value ?? "";
    const sp = new URLSearchParams({ nuevo: valor.trim().replace(/\./g, ""), vigente });
    router.push(`${hrefBase}${hrefBase.includes("?") ? "&" : "?"}${sp.toString()}`, { scroll: false });
  };
  return (
    <div className="px-g2-campo-ajuste">
      <label className="cl-entrada cl-entrada--mono" htmlFor={id}>
        {prefijo && <span className="cl-entrada__prefijo">{prefijo}</span>}
        <span className="cl-oculto">Nuevo valor de {nombre}</span>
        <input
          id={id}
          value={valor}
          inputMode="decimal"
          disabled={deshabilitado}
          aria-describedby={descrito}
          onChange={(e) => setValor(e.target.value)}
          onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
            if (e.key === "Enter") {
              e.preventDefault();
              proponer();
            }
          }}
        />
        {sufijo && <span className="cl-entrada__sufijo">{sufijo}</span>}
      </label>
      {cambiado && (
        <button type="button" className="px-g2-enlace px-g2-boton-enlace" onClick={proponer}>
          Proponer cambio
        </button>
      )}
    </div>
  );
}

/** «Cambiar rol» de una persona del equipo: un selector que deja el cambio sin guardar. */
export function CambiarRol({
  nombre,
  actual,
  roles,
  hrefs,
}: {
  nombre: string;
  actual: Rol;
  roles: { rol: Rol; texto: string }[];
  /** URL con el cambio sin guardar para cada rol. */
  hrefs: Partial<Record<Rol, string>>;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  if (!abierto) {
    return (
      <button type="button" className="px-g2-enlace px-g2-enlace--16 px-g2-boton-enlace" onClick={() => setAbierto(true)} aria-label={`Cambiar el rol de ${nombre}`}>
        Cambiar rol
      </button>
    );
  }
  return (
    <span className="cl-entrada px-g2-selector-rol">
      <select
        aria-label={`Rol de ${nombre}`}
        value={actual}
        autoFocus
        onBlur={() => setAbierto(false)}
        onChange={(e) => {
          const href = hrefs[e.target.value as Rol];
          setAbierto(false);
          if (href) router.replace(href, { scroll: false });
        }}
      >
        {roles.map((r) => (
          <option key={r.rol} value={r.rol}>
            {r.texto}
          </option>
        ))}
      </select>
    </span>
  );
}

/** Índice de la página en pestañas ancla (fijo al desplazar); marca la sección visible. */
/**
 * Lleva una sección a la vista desplazando solo el área de secciones: el ancla nativa
 * también movería los contenedores con `overflow: hidden` y dejaría la página corrida.
 */
function irA(id: string, suave: boolean) {
  const cont = document.querySelector<HTMLElement>(".px-g2-desplaza");
  const el = document.getElementById(id);
  if (!cont || !el) return;
  for (let a = cont.parentElement; a; a = a.parentElement) if (a.scrollTop) a.scrollTop = 0;
  const indice = cont.querySelector<HTMLElement>(".px-g2-pestanas-ancla")?.offsetHeight ?? 0;
  const top = el.getBoundingClientRect().top - cont.getBoundingClientRect().top + cont.scrollTop - indice - 8;
  cont.scrollTo({ top, behavior: suave ? "smooth" : "auto" });
  el.focus({ preventScroll: true });
}

export function IndiceAncla({ secciones }: { secciones: { id: string; texto: string }[] }) {
  const [activa, setActiva] = useState(secciones[0]?.id);
  useEffect(() => {
    const inicial = window.location.hash.slice(1);
    if (!inicial || !secciones.some((s) => s.id === inicial)) return;
    const cuadro = window.requestAnimationFrame(() => {
      setActiva(inicial);
      irA(inicial, false);
    });
    return () => window.cancelAnimationFrame(cuadro);
  }, [secciones]);
  useEffect(() => {
    const raiz = document.querySelector(".px-g2-desplaza");
    const obs = new IntersectionObserver(
      (entradas) => {
        const visible = entradas.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActiva(visible.target.id);
      },
      { root: raiz, rootMargin: "-80px 0px -60% 0px" },
    );
    for (const s of secciones) {
      const el = document.getElementById(s.id);
      if (el) obs.observe(el);
    }
    return () => obs.disconnect();
  }, [secciones]);
  return (
    <nav className="cl-pestanas px-g2-pestanas-ancla" aria-label="Secciones de la configuración">
      {secciones.map((s) => (
        <a key={s.id} href={`#${s.id}`} aria-current={activa === s.id ? "true" : undefined} onClick={(e) => {
            e.preventDefault();
            setActiva(s.id);
            window.history.replaceState(window.history.state, "", `#${s.id}`);
            irA(s.id, true);
          }}
        >
          {s.texto}
        </a>
      ))}
    </nav>
  );
}
