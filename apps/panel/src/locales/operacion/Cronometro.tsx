"use client";
/** Cifra grande que corre sola: lo que falta, lo que ha pasado o el tiempo al aire. */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** «09:18:00». */
export function enReloj(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

export function Cronometro({ segundos, sentido, refrescar }: {
  segundos: number;
  sentido: "sube" | "baja";
  /** Cada cuántos segundos se vuelve a pedir la pantalla, para que lo nuevo aparezca solo. */
  refrescar?: number;
}) {
  const router = useRouter();
  // Se cuenta desde la última cifra que llegó: con una nueva, lo que había corrido ya no sirve.
  const desde = `${sentido} ${segundos}`;
  const [corrido, setCorrido] = useState({ desde, segundos: 0 });
  const pasados = corrido.desde === desde ? corrido.segundos : 0;
  useEffect(() => {
    const inicio = Date.now();
    const t = setInterval(() => setCorrido({ desde, segundos: Math.floor((Date.now() - inicio) / 1000) }), 1000);
    return () => clearInterval(t);
  }, [desde]);
  const valor = sentido === "baja" ? segundos - pasados : segundos + pasados;
  const llego = sentido === "baja" && segundos > 0 && valor <= 0;
  const vuelta = llego ? -1 : refrescar && pasados > 0 ? Math.floor(pasados / refrescar) : 0;
  useEffect(() => {
    if (vuelta) router.refresh();
  }, [vuelta, router]);
  return (
    <span role="timer" className="pn-escena__cifra">
      {enReloj(valor)}
    </span>
  );
}
