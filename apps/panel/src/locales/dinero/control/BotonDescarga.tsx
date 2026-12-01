"use client";
/**
 * Botón que baja un archivo de un route handler GET («Exportar ficha (PDF)»,
 * «Descargar PDF»). Al terminar refresca para mostrar el aviso que deja el handler;
 * si falla, muestra el mensaje debajo. Sin JavaScript es un enlace normal.
 */
import { useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Icono } from "@/locales/Icono";
import { descargar } from "./descargar";

export function BotonDescarga({ href, children, clase = "cl-btn cl-btn--secundario" }: { href: string; children: ReactNode; clase?: string }) {
  const router = useRouter();
  const id = useId();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <a
        className={clase}
        href={href}
        aria-busy={enviando}
        aria-describedby={error ? id : undefined}
        onClick={async (e) => {
          e.preventDefault();
          if (enviando) return;
          setEnviando(true);
          setError(null);
          const r = await descargar(href);
          setEnviando(false);
          if (r.ok) router.refresh();
          else setError(r.mensaje);
        }}
      >
        <Icono nombre="descargar" />
        {enviando ? "Preparando…" : children}
      </a>
      {error && (
        <p className="cl-campo__error" id={id} role="alert">
          {error}
        </p>
      )}
    </>
  );
}
