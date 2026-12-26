"use client";
/** Los datos de quien se autoexcluyó: tapados hasta que alguien diga para qué los necesita, y solo por unos minutos. */
import { useActionState, useEffect, useState, startTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Datos, SeccionDetalle } from "@clover/ui-web";
import { verDatosPersona, type EstadoDatos } from "@/acciones/juego";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { DatosDePersona } from "@/datos/tipos/servidor";
import { CampoMotivo } from "@/locales/CampoMotivo";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { hora } from "@/locales/formato";
import { BotonEnlace } from "@/locales/marco";

export function DatosPersona({ codigo, tapados, puede, abierto, hrefVer, hrefCerrar, motivos }: { codigo: string; tapados: DatosDePersona; puede: boolean; abierto: boolean; hrefVer: string; hrefCerrar: string; motivos: OpcionMotivo[] }) {
  const router = useRouter();
  const [estado, enviar, enviando] = useActionState(verDatosPersona, {} as EstadoDatos);
  /** La respuesta que ya venció: esos datos no se vuelven a pintar. */
  const [vencida, setVencida] = useState<EstadoDatos | null>(null);
  const vistos = estado !== vencida ? estado.datos : undefined;

  useEffect(() => {
    if (!estado.datos) return;
    router.replace(hrefCerrar, { scroll: false });
    const falta = estado.datos.hasta ? new Date(estado.datos.hasta).getTime() - Date.now() : 0;
    // El reloj del servidor puede ir adelantado o atrasado: nunca más de 30 minutos ni menos de uno.
    const t = setTimeout(() => setVencida(estado), Math.min(Math.max(falta, 60_000), 1_800_000));
    return () => clearTimeout(t);
    // Solo cuando llega una respuesta nueva.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  const mandar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => enviar(fd));
  };
  const d = vistos ?? tapados;
  const error = estado.campos?.motivo_detalle;
  return (
    <SeccionDetalle
      titulo="Datos de la persona"
      accion={
        vistos ? (
          <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => setVencida(estado)}>
            Ocultar
          </button>
        ) : (
          puede && (
            <BotonEnlace compacto icono="ojo" href={hrefVer}>
              Ver datos
            </BotonEnlace>
          )
        )
      }
    >
      <Datos
        columnas={2}
        filas={[
          { etiqueta: "Nombre", valor: d.nombre ?? "Sin nombre todavía" },
          { etiqueta: "Documento", valor: d.documento ?? "Sin documento todavía" },
          { etiqueta: "Correo", valor: d.correo ?? "Sin correo" },
          { etiqueta: "Celular", valor: d.celular ?? "Sin celular" },
        ]}
      />
      {vistos && (
        <p className="pn-tenue pn-tras-lista" role="status">
          {vistos.hasta ? `Se ocultan a las ${hora(vistos.hasta)}. Quedó en la bitácora.` : "Quedó en la bitácora."}
        </p>
      )}
      <Dialogo titulo="¿Para qué necesitas los datos?" detalle="Los ves por unos minutos. Queda en la bitácora con tu nombre, y la persona puede pedir la lista de quién los vio." abierto={abierto && puede} hrefCerrar={hrefCerrar}>
        <form action={enviar} onSubmit={mandar} className="pn-dialogo__forma" noValidate>
          <input type="hidden" name="id" value={codigo} />
          <CampoMotivo id="ver-datos" opciones={motivos} minimo={20} ayuda="Qué vas a hacer con los datos." {...(error ? { error } : {})} />
          {estado.ok === false && !error && (
            <p className="cl-campo__error" role="alert">
              {estado.mensaje}
            </p>
          )}
          <PieDialogo hrefCerrar={hrefCerrar} texto="Ver los datos" enviando={enviando} />
        </form>
      </Dialogo>
    </SeccionDetalle>
  );
}
