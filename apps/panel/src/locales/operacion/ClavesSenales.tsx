"use client";
/** Servidor y clave de cada señal, para pegarlos en el programa que transmite (OBS, vMix). Se piden cada vez. */
import { useActionState, useState } from "react";
import type { EstadoClaves } from "@/acciones/estado";
import { conservar } from "@/locales/envio";
import { Icono } from "@/locales/Icono";

const NOMBRE = { principal: "Señal principal", alterna: "Señal alterna" } as const;

function Dato({ etiqueta, valor, secreto = false }: { etiqueta: string; valor: string; secreto?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div>
      <dt>{etiqueta}</dt>
      <dd className="cl-tecnico pn-clave">
        <span>{secreto ? "••••••••••••" : valor}</span>
        <button type="button" className="cl-btn cl-btn--texto" aria-label={`Copiar: ${etiqueta}`} onClick={() => void navigator.clipboard.writeText(valor).then(() => setCopiado(true), () => setCopiado(false))}>
          <Icono nombre={copiado ? "check" : "copiar"} tam={16} />
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </dd>
    </div>
  );
}

export function ClavesSenales({ accion, id }: { accion: (previo: EstadoClaves, fd: FormData) => Promise<EstadoClaves>; id: string }) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  if (estado.claves) {
    const claves = estado.claves;
    return (
      <div aria-live="polite">
        {(["principal", "alterna"] as const).map((senal) => (
          <section key={senal} aria-label={NOMBRE[senal]}>
            <p className="pn-clave__titulo">{NOMBRE[senal]}</p>
            <dl className="pn-filas">
              <Dato etiqueta="Servidor" valor={claves[senal].servidor} />
              <Dato etiqueta="Clave" valor={claves[senal].clave} secreto />
            </dl>
          </section>
        ))}
        <p className="pn-tenue pn-pieza__nota">Quien tenga la clave puede salir en esta transmisión. No la compartas.</p>
      </div>
    );
  }
  return (
    <form action={enviar} onSubmit={conservar(enviar)} className="pn-forma">
      <input type="hidden" name="id" value={id} />
      {estado.ok === false && (
        <p className="cl-campo__error" role="alert">
          {estado.mensaje}
        </p>
      )}
      <button type="submit" className="cl-btn" disabled={enviando} aria-busy={enviando}>
        Ver servidor y claves
      </button>
      <p className="pn-tenue pn-pieza__nota">Queda en la bitácora quién las vio.</p>
    </form>
  );
}
