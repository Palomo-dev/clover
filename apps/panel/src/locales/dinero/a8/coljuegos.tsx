/**
 * Piezas de los cambios de Coljuegos que comparten A8 y A9:
 * A-05 datos del jugador, A-17 estado del premio, A-18 código del ganador,
 * A-19 plazo de la declaración jurada y A-07 ingreso bloqueado.
 */
import {
  ETIQUETA_PREMIO, TEXTO_GENERO, TEXTO_TIPO_DOCUMENTO,
  type CodigoGanador, type DatosComprador, type EstadoPremio, type PlazoDeclaracion,
} from "@/datos/tipos/dinero";
import { fechaHora } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { EtiquetaG2, fechaDia } from "./piezas";

/** El documento nunca muestra más de 4 dígitos, aunque llegue completo por error. */
export function documentoSeguro(documento: string): string {
  const digitos = documento.replace(/\D/g, "");
  if (digitos.length <= 4) return documento;
  return `•••• ${digitos.slice(-4)}`;
}

function juntar(...partes: (string | undefined)[]): string {
  return partes.filter(Boolean).join(" ");
}

/** A-05: registro del jugador en `cl-datos`. La dirección solo dice si está registrada. */
export function DatosJugador({ datos }: { datos: DatosComprador }) {
  const nacimiento = [datos.fechaNacimiento ? fechaDia(datos.fechaNacimiento) : undefined, datos.lugarNacimiento].filter(Boolean);
  const expedicion = [datos.fechaExpedicion ? fechaDia(datos.fechaExpedicion) : undefined, datos.lugarExpedicion].filter(Boolean);
  const residencia = [datos.municipio, datos.departamento].filter(Boolean).join(", ");
  return (
    <dl className="cl-datos">
      <div>
        <dt>Nombres</dt>
        <dd>{juntar(datos.primerNombre, datos.segundoNombre)}</dd>
      </div>
      <div>
        <dt>Apellidos</dt>
        <dd>{juntar(datos.primerApellido, datos.segundoApellido)}</dd>
      </div>
      <div>
        <dt>Tipo de documento</dt>
        <dd>{TEXTO_TIPO_DOCUMENTO[datos.tipoDocumento]}</dd>
      </div>
      <div>
        <dt>Documento</dt>
        <dd className="cl-dato">{documentoSeguro(datos.documento)}</dd>
      </div>
      {datos.genero && (
        <div>
          <dt>Género</dt>
          <dd>{TEXTO_GENERO[datos.genero]}</dd>
        </div>
      )}
      {nacimiento.length > 0 && (
        <div>
          <dt>Nacimiento</dt>
          <dd>{nacimiento.join(" · ")}</dd>
        </div>
      )}
      {expedicion.length > 0 && (
        <div>
          <dt>Expedición del documento</dt>
          <dd>{expedicion.join(" · ")}</dd>
        </div>
      )}
      {residencia && (
        <div>
          <dt>Residencia</dt>
          <dd>{residencia}</dd>
        </div>
      )}
      <div>
        <dt>Dirección</dt>
        <dd>{datos.direccionRegistrada ? "Registrada" : "Sin registrar"}</dd>
      </div>
      {datos.datosActualizados && (
        <div>
          <dt>Datos actualizados</dt>
          <dd className="cl-dato">{fechaHora(datos.datosActualizados)}</dd>
        </div>
      )}
    </dl>
  );
}

/** A-17: «Pendiente por reclamar · Prescribe el 19/11/2027». */
export function EstadoPremioDato({ estado, prescribe }: { estado: EstadoPremio; prescribe?: string }) {
  return (
    <>
      <EtiquetaG2 etiqueta={ETIQUETA_PREMIO[estado]} />
      {prescribe && estado !== "entregado" && (
        <span style={{ display: "block", marginTop: 4 }}>
          {estado === "prescrito" ? "Prescribió el " : "Prescribe el "}
          <span className="cl-dato">{fechaDia(prescribe)}</span>
        </span>
      )}
    </>
  );
}

/** A-18: código del ganador, enmascarado salvo para quien cierra entregas. */
export function CodigoVerificacion({ codigo }: { codigo: CodigoGanador }) {
  return (
    <>
      <span className="cl-dato">{codigo.visible}</span>
      {!codigo.completo && <small className="cl-campo__ayuda" style={{ display: "block" }}>Solo lo ve completo quien cierra entregas.</small>}
      <span style={{ display: "block" }}>
        {codigo.vencido ? (
          "Vencido"
        ) : (
          <>
            Vigente hasta <span className="cl-dato">{fechaDia(codigo.vigenteHasta)}</span>
          </>
        )}
      </span>
      {codigo.usado && (
        <span style={{ display: "block" }}>
          Usado el <span className="cl-dato">{fechaHora(codigo.usado)}</span> al subir el acta
        </span>
      )}
    </>
  );
}

/** A-19: «Plazo para la declaración jurada: 5 días hábiles desde el acta · vence 10/12/2026». */
export function textoPlazoDeclaracion(p: PlazoDeclaracion): string {
  const plazo = p.textoPlazo ?? `${p.dias} días hábiles`;
  return `Plazo para la declaración jurada: ${plazo} desde el acta · vence ${fechaDia(p.vence)}`;
}

export function PlazoDeclaracionLinea({ plazo }: { plazo: PlazoDeclaracion }) {
  return (
    <p className="cl-cuerpo">
      {textoPlazoDeclaracion(plazo)}
      {plazo.subida ? (
        <>
          {" "}
          · subida el <span className="cl-dato">{fechaHora(plazo.subida)}</span>
        </>
      ) : null}
    </p>
  );
}

/** A-19: aviso con borde negro cuando la declaración se venció sin subirse. */
export function AvisoDeclaracionVencida({ plazo }: { plazo: PlazoDeclaracion }) {
  if (!plazo.vencida) return null;
  return (
    <div className="cl-aviso cl-aviso--alerta" role="note">
      <Icono nombre="alerta" />
      <p>
        Venció el plazo de la declaración jurada.
        {plazo.rifaMarcada ? " La rifa queda marcada: el rifador no podrá tramitar rifas nuevas." : ""}
      </p>
    </div>
  );
}

const CANAL: Record<"app" | "panel", string> = { app: "App", panel: "Panel" };

export function textoCanal(canal: "app" | "panel"): string {
  return CANAL[canal];
}

/** A-07: bloque «Ingreso bloqueado» del detalle de la alerta. */
export function IngresoBloqueado({ ingreso }: { ingreso: { canal: "app" | "panel"; motivo: string; intentos?: number; cuando: string } }) {
  return (
    <section className="px-g2-seccion" aria-label="Ingreso bloqueado">
      <h3 className="cl-cuerpo-fuerte">Ingreso bloqueado</h3>
      <dl className="cl-datos">
        <div>
          <dt>Canal</dt>
          <dd>{CANAL[ingreso.canal]}</dd>
        </div>
        <div>
          <dt>Motivo</dt>
          <dd>{ingreso.motivo}</dd>
        </div>
        {ingreso.intentos !== undefined && (
          <div>
            <dt>Intentos</dt>
            <dd className="cl-dato">{ingreso.intentos}</dd>
          </div>
        )}
        <div>
          <dt>Hora</dt>
          <dd className="cl-dato">{fechaHora(ingreso.cuando)}</dd>
        </div>
      </dl>
    </section>
  );
}
