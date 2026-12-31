"use client";
/**
 * Diálogo con campos descritos como datos: lo usan las pantallas que solo tienen sentido con el servidor
 * (respaldos, regalos, revisión automática, pagos solos, videollamadas, entregas por premio). Es el mismo
 * diálogo del panel: motivo con `CampoMotivo`, el error junto a su campo y un solo botón que confirma.
 */
import { useActionState, useId, useState, type FormEvent, type ReactNode } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import { CampoMotivo, Rotulo } from "@/locales/CampoMotivo";
import { Dialogo, PieDialogo, type TonoBoton } from "@/locales/Dialogo";
import { conservar } from "@/locales/envio";
import { Icono } from "@/locales/Icono";

/** `si`: el campo solo sale (y solo se envía) cuando otro, de tipo «opciones», tiene ese valor. */
export type CampoServidor = { nombre: string; etiqueta: string; ayuda?: string; opcional?: boolean; si?: { campo: string; valor: string } } & (
  | { tipo: "texto"; valor?: string; maximo?: number }
  | { tipo: "numero"; valor?: string; unidad?: string }
  | { tipo: "area"; minimo?: number; maximo?: number; filas?: number }
  | { tipo: "fecha" | "hora" | "fechaHora"; valor?: string; min?: string; max?: string }
  | { tipo: "archivo"; acepta: string }
  /** `sinVacia`: ya tiene un valor y no se puede dejar en blanco. */
  | { tipo: "lista"; opciones: { valor: string; texto: string }[]; valor?: string; sinVacia?: boolean }
  | { tipo: "opciones"; opciones: { valor: string; texto: string }[]; valor?: string }
  | { tipo: "casilla"; marcada?: boolean }
);

const TIPO = { fecha: "date", hora: "time", fechaHora: "datetime-local" } as const;

/** El archivo que se va a subir: el mismo renglón de Autorizaciones, con «Subir» o «Cambiar». */
function CampoArchivo({ c, comun }: { c: CampoServidor & { tipo: "archivo" }; comun: { id: string; name: string } }) {
  const [nombre, setNombre] = useState("");
  return (
    <ul role="list" className="cl-documentos">
      <li>
        <Icono nombre={nombre ? "documento" : "subir"} />
        <span className="cl-documentos__nombre" aria-live="polite">
          {nombre || "Sin archivo"}
        </span>
        <span className="cl-btn cl-btn--secundario cl-btn--compacto pn-subir">
          <input {...comun} type="file" className="pn-subir__campo" accept={c.acepta} required={!c.opcional} onChange={(e) => setNombre(e.target.files?.[0]?.name ?? "")} />
          {nombre ? "Cambiar" : "Subir"}
        </span>
      </li>
    </ul>
  );
}

function Campo({ c, error, elegido, alElegir }: { c: CampoServidor; error?: string; elegido?: string; alElegir?: (valor: string) => void }) {
  const id = useId();
  const pie = error ? `${id}-error` : c.ayuda ? `${id}-ayuda` : undefined;
  const comun = { id, name: c.nombre, ...(error ? { "aria-invalid": true as const } : {}), ...(pie ? { "aria-describedby": pie } : {}) };
  const debajo = error ? (
    <p className="cl-campo__error" id={`${id}-error`} role="alert">
      {error}
    </p>
  ) : (
    c.ayuda && (
      <p className="cl-campo__ayuda" id={`${id}-ayuda`}>
        {c.ayuda}
      </p>
    )
  );
  const clase = `cl-campo${error ? " is-error" : ""}`;
  if (c.tipo === "casilla") {
    return (
      <div className={clase}>
        <label className="cl-casilla" htmlFor={id}>
          <input {...comun} type="checkbox" defaultChecked={c.marcada ?? false} />
          <span className="cl-casilla__texto">{c.etiqueta}</span>
        </label>
        {debajo}
      </div>
    );
  }
  if (c.tipo === "opciones") {
    return (
      <fieldset className="pn-lista-casillas" {...(pie ? { "aria-describedby": pie } : {})}>
        <legend className="cl-campo__etiqueta">
          <Rotulo texto={c.etiqueta} />
        </legend>
        {c.opciones.map((o) => (
          <label key={o.valor} className="cl-casilla">
            <input type="radio" name={c.nombre} value={o.valor} {...(alElegir ? { checked: o.valor === elegido, onChange: () => alElegir(o.valor) } : { defaultChecked: o.valor === c.valor })} />
            <span className="cl-casilla__texto">{o.texto}</span>
          </label>
        ))}
        {debajo}
      </fieldset>
    );
  }
  const requerido = !c.opcional;
  const rotulo = (
    <label className="cl-campo__etiqueta" htmlFor={id}>
      <Rotulo texto={`${c.etiqueta} (${c.opcional ? "opcional" : "obligatorio"})`} />
    </label>
  );
  if (c.tipo === "archivo") {
    return (
      <div className={clase}>
        {rotulo}
        <CampoArchivo c={c} comun={comun} />
        {debajo}
      </div>
    );
  }
  return (
    <div className={clase}>
      {rotulo}
      <span className="cl-entrada">
        {c.tipo === "area" ? (
          <textarea {...comun} rows={c.filas ?? 3} required={requerido} minLength={c.minimo} maxLength={c.maximo ?? 500} />
        ) : c.tipo === "lista" ? (
          <>
            <select {...comun} defaultValue={c.valor ?? ""} required={requerido}>
              {!c.sinVacia && (
                <option value="" disabled={requerido}>
                  Elige una opción
                </option>
              )}
              {c.opciones.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.texto}
                </option>
              ))}
            </select>
            <Icono nombre="abajo" tam={16} />
          </>
        ) : c.tipo === "numero" ? (
          <>
            <input {...comun} type="text" inputMode="decimal" autoComplete="off" defaultValue={c.valor} required={requerido} />
            {c.unidad && <span className="pn-tenue">{c.unidad}</span>}
          </>
        ) : c.tipo === "texto" ? (
          <input {...comun} type="text" autoComplete="off" defaultValue={c.valor} maxLength={c.maximo ?? 200} required={requerido} />
        ) : (
          <input {...comun} type={TIPO[c.tipo]} defaultValue={c.valor} min={c.min} max={c.max} required={requerido} />
        )}
      </span>
      {debajo}
    </div>
  );
}

export interface PropsDialogoServidor {
  titulo: string;
  abierto: boolean;
  hrefCerrar: string;
  accion: (previo: EstadoAccion, fd: FormData) => Promise<EstadoAccion>;
  ocultos: Record<string, string>;
  textoBoton: string;
  tono?: TonoBoton;
  detalle?: ReactNode;
  campos?: CampoServidor[];
  /** Lista de motivos del servidor; `minimo` es cuántas letras pide la explicación. */
  motivo?: { opciones: OpcionMotivo[]; minimo?: number; etiquetaDetalle?: string; ayuda?: string; detalleOpcional?: boolean; valorCodigo?: string };
  ancho?: number;
  children?: ReactNode;
}

export function DialogoServidor({ titulo, abierto, hrefCerrar, accion, ocultos, textoBoton, tono = "negro", detalle, campos = [], motivo, ancho, children }: PropsDialogoServidor) {
  const [estado, enviar, enviando] = useActionState(accion, {} as EstadoAccion);
  const [elegidos, setElegidos] = useState<Record<string, string>>({});
  const valorDe = (nombre: string) => elegidos[nombre] ?? campos.flatMap((c) => (c.tipo === "opciones" && c.nombre === nombre ? [c.valor ?? ""] : []))[0];
  const visibles = campos.filter((c) => !c.si || valorDe(c.si.campo) === c.si.valor);
  const mandan = new Set(campos.flatMap((c) => (c.si ? [c.si.campo] : [])));
  // Al corregir un campo se va su error: si no, sigue en rojo aunque ya esté bien.
  const [corregidos, setCorregidos] = useState<{ de: EstadoAccion; campos: string[] }>({ de: estado, campos: [] });
  const vigentes = corregidos.de === estado ? corregidos.campos : [];
  const errores = estado.campos ?? {};
  const errorDe = (nombre: string) => (vigentes.includes(nombre) ? undefined : errores[nombre]);
  const corregir = (e: FormEvent<HTMLFormElement>) => {
    const { name } = e.target as HTMLInputElement;
    if (errorDe(name)) setCorregidos({ de: estado, campos: [...vigentes, name] });
  };
  const conocido = visibles.some((c) => errores[c.nombre]) || (motivo && errores.motivo_detalle);
  return (
    <Dialogo titulo={titulo} abierto={abierto} hrefCerrar={hrefCerrar} {...(detalle ? { detalle } : {})} {...(ancho ? { ancho } : {})}>
      <form action={enviar} onSubmit={conservar(enviar)} onChange={corregir} className="pn-dialogo__forma" noValidate>
        <input type="hidden" name="volver" value={hrefCerrar} />
        {Object.entries(ocultos).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {children}
        {visibles.map((c) => (
          <Campo
            key={c.nombre}
            c={c}
            {...(errorDe(c.nombre) ? { error: errorDe(c.nombre) as string } : {})}
            {...(mandan.has(c.nombre) ? { elegido: valorDe(c.nombre) ?? "", alElegir: (valor: string) => setElegidos((e) => ({ ...e, [c.nombre]: valor })) } : {})}
          />
        ))}
        {motivo && (
          <CampoMotivo
            id={`sv-${ocultos.id ?? ocultos.rifa ?? "motivo"}`}
            opciones={motivo.opciones}
            detalleOpcional={motivo.detalleOpcional ?? false}
            {...(motivo.minimo ? { minimo: motivo.minimo } : {})}
            {...(motivo.etiquetaDetalle ? { etiquetaDetalle: motivo.etiquetaDetalle } : {})}
            {...(motivo.ayuda ? { ayuda: motivo.ayuda } : {})}
            {...(motivo.valorCodigo ? { valorCodigo: motivo.valorCodigo } : {})}
            {...(errorDe("motivo_detalle") ? { error: errorDe("motivo_detalle") as string } : {})}
          />
        )}
        {estado.ok === false && !conocido && (
          <p className="cl-campo__error" role="alert">
            {estado.mensaje}
          </p>
        )}
        <PieDialogo hrefCerrar={hrefCerrar} texto={textoBoton} tono={tono} enviando={enviando} />
      </form>
    </Dialogo>
  );
}
