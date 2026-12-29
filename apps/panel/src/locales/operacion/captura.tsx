"use client";
/**
 * Campos y diálogos de una captura de A6: el premio mayor en cuatro casillas que solo aceptan
 * cifras, la evidencia que se sube y la nota. Lo escrito no se pierde si el servidor devuelve un error.
 */
import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import type { EstadoAccion } from "@/acciones/comun";
import { capturarFuente, pedirCorreccionResultado } from "@/acciones/operacion";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import { Rotulo } from "@/locales/CampoMotivo";
import { Icono } from "@/locales/Icono";
import { DialogoAccion } from "./DialogoAccion";

/** Cuatro casillas, una por cifra (0 a 9). Envía el número completo en `nombre`. */
export function CasillasCifras({ nombre, etiqueta, cifras = 4 }: { nombre: string; etiqueta: string; cifras?: number }) {
  const [valores, setValores] = useState<string[]>(() => Array.from({ length: cifras }, () => ""));
  const cajas = useRef<(HTMLInputElement | null)[]>([]);
  const ir = (i: number) => {
    const caja = cajas.current[Math.max(0, Math.min(cifras - 1, i))];
    caja?.focus();
    caja?.select();
  };
  /** Pone una o varias cifras desde la casilla `i` y pasa a la siguiente vacía. */
  const poner = (i: number, texto: string) => {
    const nuevas = texto.replace(/\D/g, "").slice(0, cifras - i);
    if (!nuevas) return;
    setValores((v) => v.map((x, k) => nuevas[k - i] ?? x));
    ir(i + nuevas.length);
  };
  const tecla = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      ir(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      ir(i + 1);
    } else if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      const vacia = !valores[i];
      const cual = vacia && e.key === "Backspace" ? Math.max(0, i - 1) : i;
      setValores((v) => v.map((x, k) => (k === cual ? "" : x)));
      if (cual !== i) ir(cual);
    }
  };
  const pegar = (i: number, e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    poner(i, e.clipboardData.getData("text"));
  };
  return (
    <fieldset className="pn-cada-cifra">
      <legend className="cl-campo__etiqueta">
        <Rotulo texto={etiqueta} />
      </legend>
      <div>
        {valores.map((v, i) => (
          <input
            key={i}
            ref={(e) => {
              cajas.current[i] = e;
            }}
            inputMode="numeric"
            autoComplete="off"
            aria-label={`Cifra ${i + 1} de ${cifras}`}
            value={v}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const c = e.target.value.replace(/\D/g, "");
              // Al escribir sobre una casilla llena llegan las dos cifras: cuenta la nueva.
              poner(i, c.length > 1 && c.startsWith(v) && v ? c.slice(1) : c);
            }}
            onKeyDown={(e) => tecla(i, e)}
            onPaste={(e) => pegar(i, e)}
          />
        ))}
      </div>
      <input type="hidden" name={nombre} value={valores.join("")} />
    </fieldset>
  );
}

function Campo({
  nombre,
  etiqueta,
  inicial = "",
  cifras,
  tipo,
  placeholder,
}: {
  nombre: string;
  etiqueta: string;
  inicial?: string;
  /** Solo cifras, y máximo tantas. */
  cifras?: number;
  tipo?: "date";
  placeholder?: string;
}) {
  const id = useId();
  const [valor, setValor] = useState(inicial);
  return (
    <div className="cl-campo">
      <label className="cl-campo__etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <span className="cl-entrada">
        <input
          id={id}
          name={nombre}
          value={valor}
          onChange={(e) => setValor(cifras ? e.target.value.replace(/\D/g, "").slice(0, cifras) : e.target.value)}
          autoComplete="off"
          {...(tipo ? { type: tipo } : {})}
          {...(cifras ? { inputMode: "numeric" as const } : {})}
          {...(placeholder ? { placeholder } : {})}
        />
      </span>
    </div>
  );
}

/** Texto obligatorio que va a la bitácora. */
export function CampoNota({ etiqueta, ayuda = "Queda en la bitácora.", nombre = "motivo_detalle" }: { etiqueta: string; ayuda?: string; nombre?: string }) {
  const id = useId();
  const [valor, setValor] = useState("");
  return (
    <div className="cl-campo">
      <label className="cl-campo__etiqueta" htmlFor={id}>
        <Rotulo texto={etiqueta} />
      </label>
      <span className="cl-entrada">
        <textarea id={id} name={nombre} rows={3} value={valor} onChange={(e) => setValor(e.target.value)} aria-describedby={`${id}-ayuda`} />
      </span>
      <p className="cl-campo__ayuda" id={`${id}-ayuda`}>
        {ayuda}
      </p>
    </div>
  );
}

const MAXIMO = 10 * 1024 * 1024;
const pesoDe = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** La evidencia, en PDF o imagen. Envía el archivo, su nombre y su peso. */
function CampoEvidencia({ nombre, rotulo, detalle }: { nombre: string; rotulo: string; detalle: string }) {
  const [archivo, setArchivo] = useState<{ nombre: string; peso: string }>();
  const [pesado, setPesado] = useState(false);
  const icono = !archivo ? "subir" : /\.(mp4|mov|webm)$/i.test(archivo.nombre) ? "video" : /\.pdf$/i.test(archivo.nombre) ? "documento" : "imagen";
  return (
    <ul role="list" className="cl-documentos pn-evidencia">
      <li>
        <Icono nombre={icono} />
        <span className="cl-documentos__nombre">
          {archivo?.nombre ?? rotulo}
          <span> · {pesado ? "Pesa más de 10 MB. Elige otro." : (archivo?.peso ?? detalle)}</span>
        </span>
        <label className="cl-btn cl-btn--secundario cl-btn--compacto pn-subir">
          <input
            type="file"
            name={`${nombre}_archivo`}
            className="cl-oculto"
            accept="application/pdf,image/jpeg,image/png"
            aria-label={`${archivo ? "Cambiar" : "Subir"}: ${rotulo.toLowerCase()}`}
            onChange={(e) => {
              const f = e.target.files?.[0];
              const pesado = !!f && f.size > MAXIMO;
              setPesado(pesado);
              if (pesado) e.target.value = "";
              else if (f) setArchivo({ nombre: f.name, peso: pesoDe(f.size) });
            }}
          />
          {archivo ? "Cambiar" : "Subir"}
        </label>
        <input type="hidden" name={nombre} value={archivo?.nombre ?? ""} />
        <input type="hidden" name={`${nombre}_peso`} value={archivo?.peso ?? ""} />
      </li>
    </ul>
  );
}

export interface DatosDelSorteo {
  id: string;
  numeroSorteo?: string;
  /** AAAA-MM-DD */
  fecha: string;
  /** De dónde sale cada fuente: «Publicación oficial de la Lotería de Bogotá». */
  tipos: [string, string];
}

/** Lo que falta en una captura, dicho en una frase; vacío si está completa. */
export function faltaEnCaptura(fd: FormData, pre = ""): string | undefined {
  const v = (k: string) => String(fd.get(`${pre}${k}`) ?? "").trim();
  const de = pre ? ` de la nueva fuente ${pre === "f1_" ? 1 : 2}` : "";
  if (!/^\d{4}$/.test(v("numero"))) return `Escribe las 4 cifras del premio mayor${de}.`;
  if (!/^\d{3}$/.test(v("serie"))) return `Escribe las 3 cifras de la serie${de}.`;
  if (!v("sorteo")) return `Escribe el número del sorteo${de}.`;
  if (!v("fecha")) return `Elige la fecha del sorteo${de}.`;
  if (!v("tipo")) return `Escribe de dónde sale el resultado${de}.`;
  if (pre && fd.has(`${pre}quien`) && !v("quien")) return `Elige quién capturó la nueva fuente ${pre === "f1_" ? 1 : 2}.`;
  if (!v("evidencia")) return `Sube la evidencia${de}.`;
  return undefined;
}

const falta = (mensaje: string): EstadoAccion => ({ ok: false, mensaje });

/** «Captura la fuente 1»: el premio mayor, tal como aparece en la publicación. */
export function DialogoCapturar({ fuente, abierto, hrefCerrar, sorteo }: { fuente: 1 | 2; abierto: boolean; hrefCerrar: string; sorteo: DatosDelSorteo }) {
  return (
    <DialogoAccion
      titulo={`Captura la fuente ${fuente}`}
      detalle="Escribe el premio mayor tal como aparece en la publicación oficial. Una captura no se edita después: se reemplaza."
      ancho={580}
      abierto={abierto}
      hrefCerrar={hrefCerrar}
      accion={async (previo, fd) => {
        const m = faltaEnCaptura(fd);
        return m ? falta(m) : capturarFuente(previo, fd);
      }}
      ocultos={{ id: sorteo.id, fuente: String(fuente) }}
      textoBoton="Guardar la captura"
      tono="aprobar"
    >
      <CasillasCifras nombre="numero" etiqueta="Premio mayor (4 cifras)" />
      <div className="pn-trio">
        <Campo nombre="serie" etiqueta="Serie" cifras={3} />
        <Campo nombre="sorteo" etiqueta="Sorteo N.º" cifras={6} {...(sorteo.numeroSorteo ? { inicial: sorteo.numeroSorteo } : {})} />
        <Campo nombre="fecha" etiqueta="Fecha" tipo="date" inicial={sorteo.fecha} />
      </div>
      <Campo nombre="tipo" etiqueta="De dónde sale" inicial={sorteo.tipos[fuente - 1] ?? ""} />
      <CampoEvidencia nombre="evidencia" rotulo="Evidencia" detalle="PDF, JPG o PNG" />
    </DialogoAccion>
  );
}

/** «¿Pedir una corrección del resultado?»: dos fuentes nuevas, cada una capturada por una persona distinta. */
export function DialogoPedirCorreccion({
  abierto,
  hrefCerrar,
  sorteo,
  quienes,
  motivos,
}: {
  abierto: boolean;
  hrefCerrar: string;
  sorteo: DatosDelSorteo;
  quienes: { clave: string; nombre: string }[];
  motivos: OpcionMotivo[];
}) {
  return (
    <DialogoAccion
      titulo="¿Pedir una corrección del resultado?"
      detalle="Necesita dos aprobaciones de personas distintas que no aprobaron la rifa. Mientras tanto la entrega queda en pausa y nadie recibe avisos."
      ancho={580}
      abierto={abierto}
      hrefCerrar={hrefCerrar}
      accion={async (previo, fd) => {
        const m = faltaEnCaptura(fd, "f1_") ?? faltaEnCaptura(fd, "f2_");
        return m ? falta(m) : pedirCorreccionResultado(previo, fd);
      }}
      ocultos={{ id: sorteo.id }}
      textoBoton="Pedir la corrección"
      motivo={{ opciones: motivos, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Explícalo (obligatorio)" }}
    >
      {([1, 2] as const).map((n) => (
        <fieldset key={n} className="pn-fuente-nueva">
          <legend>Nueva fuente {n}</legend>
          <div className="pn-par">
            <Campo nombre={`f${n}_numero`} etiqueta="Premio mayor corregido" cifras={4} placeholder="4 cifras" />
            <Campo nombre={`f${n}_serie`} etiqueta="Serie" cifras={3} placeholder="3 cifras" />
            <Campo nombre={`f${n}_sorteo`} etiqueta="Sorteo N.º" cifras={6} {...(sorteo.numeroSorteo ? { inicial: sorteo.numeroSorteo } : {})} />
            <Campo nombre={`f${n}_fecha`} etiqueta="Fecha" tipo="date" inicial={sorteo.fecha} />
            <Campo nombre={`f${n}_tipo`} etiqueta="De dónde sale" inicial={sorteo.tipos[n - 1] ?? ""} />
            {quienes.length > 0 && <CampoQuien nombre={`f${n}_quien`} quienes={quienes} />}
          </div>
          <CampoEvidencia nombre={`f${n}_evidencia`} rotulo={`Evidencia ${n}`} detalle={n === 1 ? "publicación oficial" : "transmisión"} />
        </fieldset>
      ))}
    </DialogoAccion>
  );
}

function CampoQuien({ nombre, quienes }: { nombre: string; quienes: { clave: string; nombre: string }[] }) {
  const id = useId();
  const [valor, setValor] = useState("");
  return (
    <div className="cl-campo">
      <label className="cl-campo__etiqueta" htmlFor={id}>
        Quién la capturó
      </label>
      <span className="cl-entrada">
        <select id={id} name={nombre} value={valor} onChange={(e) => setValor(e.target.value)}>
          <option value="" disabled>
            Elige una persona
          </option>
          {quienes.map((q) => (
            <option key={q.clave} value={q.clave}>
              {q.nombre}
            </option>
          ))}
        </select>
        <Icono nombre="abajo" tam={16} />
      </span>
    </div>
  );
}
