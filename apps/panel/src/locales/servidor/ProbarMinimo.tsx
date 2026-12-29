"use client";
/** «Qué habría pasado» con otro mínimo: lee el número escrito en el mismo formulario y pregunta al servidor. */
import { useRef, useState, useTransition } from "react";
import { probarMinimo } from "@/acciones/servidor";

export function ProbarMinimo({ area, clave }: { area: string; clave: string }) {
  const caja = useRef<HTMLDivElement>(null);
  const [dice, setDice] = useState("");
  const [probando, empezar] = useTransition();
  const probar = () => {
    const campo = caja.current?.closest("form")?.elements.namedItem("valor");
    const valor = campo instanceof HTMLInputElement ? campo.value : "";
    empezar(async () => setDice(await probarMinimo(area, clave, valor)));
  };
  return (
    <div className="pn-franja-area" ref={caja}>
      <p className="pn-tenue" role="status">
        {dice || "Prueba qué habría pasado con el número nuevo."}
      </p>
      <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={probar} disabled={probando}>
        {probando ? "Probando…" : "Probar"}
      </button>
    </div>
  );
}
