/**
 * Piezas de los cambios de Coljuegos que comparten A8 y A9:
 * A-05 datos del jugador, A-17 estado del premio, A-18 código del ganador,
 * A-19 plazo de la declaración jurada y A-07 canal del ingreso bloqueado.
 */
import { Datos } from "@clover/ui-web";
import {
  ETIQUETA_PREMIO, TEXTO_GENERO, TEXTO_TIPO_DOCUMENTO,
  type CodigoGanador, type DatosComprador, type EstadoPremio, type PlazoDeclaracion,
} from "@/datos/tipos/dinero";
import { fechaHora } from "@/locales/formato";
import { dia, Nota } from "../piezas";

/** El documento nunca muestra más de 4 dígitos, aunque llegue completo por error. */
export function documentoSeguro(documento: string): string {
  const digitos = documento.replace(/\D/g, "");
  if (digitos.length <= 4) return documento;
  return `•••• ${digitos.slice(-4)}`;
}

function juntar(...partes: (string | undefined)[]): string {
  return partes.filter(Boolean).join(" ");
}

/** A-05: registro del jugador. La dirección solo dice si está registrada. */
export function DatosJugador({ datos }: { datos: DatosComprador }) {
  const nacimiento = [datos.fechaNacimiento ? dia(datos.fechaNacimiento) : undefined, datos.lugarNacimiento].filter(Boolean).join(" · ");
  const expedicion = [datos.fechaExpedicion ? dia(datos.fechaExpedicion) : undefined, datos.lugarExpedicion].filter(Boolean).join(" · ");
  const residencia = viveEn(datos);
  return (
    <Datos
      columnas={2}
      filas={[
        { etiqueta: "Nombres", valor: juntar(datos.primerNombre, datos.segundoNombre) },
        { etiqueta: "Apellidos", valor: juntar(datos.primerApellido, datos.segundoApellido) },
        { etiqueta: "Tipo de documento", valor: TEXTO_TIPO_DOCUMENTO[datos.tipoDocumento] },
        { etiqueta: "Documento", valor: documentoSeguro(datos.documento) },
        ...(datos.genero ? [{ etiqueta: "Género", valor: TEXTO_GENERO[datos.genero] }] : []),
        ...(nacimiento ? [{ etiqueta: "Nacimiento", valor: nacimiento }] : []),
        ...(expedicion ? [{ etiqueta: "Expedición del documento", valor: expedicion }] : []),
        ...(residencia ? [{ etiqueta: "Residencia", valor: residencia }] : []),
        { etiqueta: "Dirección", valor: datos.direccionRegistrada ? "Registrada" : "Sin registrar" },
        ...(datos.datosActualizados ? [{ etiqueta: "Datos actualizados", valor: fechaHora(datos.datosActualizados) }] : []),
      ]}
    />
  );
}

/** «Manizales, Caldas». */
export const viveEn = (d: DatosComprador) => [d.municipio, d.departamento].filter(Boolean).join(", ");

const DOCUMENTO_CORTO: Record<DatosComprador["tipoDocumento"], string> = { cc: "C.C.", ce: "C.E.", ppt: "PPT", pep: "PEP", pasaporte: "Pasaporte" };

/** «C.C. •••• 9216». */
export const documentoCorto = (d: DatosComprador) => `${DOCUMENTO_CORTO[d.tipoDocumento]} ${documentoSeguro(d.documento)}`;

/** A-17: «Estado» y «Prescribe» del premio, como filas de `Datos`. */
export function filasEstadoPremio(estado: EstadoPremio, prescribe?: string): { etiqueta: string; valor: string }[] {
  return [
    { etiqueta: "Estado", valor: ETIQUETA_PREMIO[estado].texto },
    ...(prescribe && estado !== "entregado" ? [{ etiqueta: estado === "prescrito" ? "Prescribió" : "Prescribe", valor: dia(prescribe) }] : []),
  ];
}

/** A-18: vigencia y uso del código de entrega; enmascarado, dice quién lo ve completo. */
export function NotaCodigo({ codigo }: { codigo: CodigoGanador }) {
  return (
    <>
      <span className="pn-renglon">{codigo.vencido ? "Vencido" : `Vigente hasta ${dia(codigo.vigenteHasta)}`}</span>
      {codigo.usado && <span className="pn-renglon">{`Usado el ${fechaHora(codigo.usado)} al subir el acta`}</span>}
      {!codigo.completo && <span className="pn-renglon">Solo lo ve completo quien cierra entregas.</span>}
    </>
  );
}

/** A-19: «Plazo para la declaración jurada: 5 días hábiles desde el acta · vence 10/12/2026». */
export function textoPlazoDeclaracion(p: PlazoDeclaracion): string {
  const plazo = p.textoPlazo ?? `${p.dias} días hábiles`;
  const subida = p.subida ? ` · subida el ${fechaHora(p.subida)}` : "";
  return `Plazo para la declaración jurada: ${plazo} desde el acta · vence ${dia(p.vence)}${subida}`;
}

/** A-19: aviso cuando la declaración se venció sin subirse. */
export function AvisoDeclaracionVencida({ plazo }: { plazo: PlazoDeclaracion }) {
  if (!plazo.vencida) return null;
  return (
    <Nota>
      Venció el plazo de la declaración jurada.
      {plazo.rifaMarcada ? " La rifa queda marcada: el rifador no podrá tramitar rifas nuevas." : ""}
    </Nota>
  );
}

const CANAL: Record<"app" | "panel", string> = { app: "App", panel: "Panel" };

export function textoCanal(canal: "app" | "panel"): string {
  return CANAL[canal];
}
