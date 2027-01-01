'use client';

/**
 * Dónde está la persona al comprar (tableros LugarConfirma, LugarNoEs, LugarBorde, UbicacionPermiso, UbicacionFuera y
 * UbicacionNo). La ubicación se pide solo al pagar; quien decide es el servidor.
 */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ErrorDatos, type LugarVenta, type Municipio, type TuLugar } from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';
import { Dialogo, EstadoCentrado } from '@/locales/kit';
import { ciudadDe, useLugar } from './ciudad';
import { nombreCorto, nombreLugar, seCompraDesde } from './lugar-texto';

export interface LugaresDeError {
  lugar?: LugarVenta;
  tuLugar?: TuLugar;
}

/** Los lugares de un `fuera_de_lugar`; `null` si el error es otro. */
export function lugaresDeError(e: unknown): LugaresDeError | null {
  if (!(e instanceof ErrorDatos) || e.codigo !== 'fuera_de_lugar') return null;
  const d = (e.detalle ?? {}) as LugaresDeError;
  return { ...(d.lugar ? { lugar: d.lugar } : {}), ...(d.tuLugar ? { tuLugar: d.tuLugar } : {}) };
}

/** Hace falta la ubicación para seguir: la rifa es local y no se sabe dónde está la persona, o la norma la exige. */
export const pideUbicacion = (e: unknown): boolean => e instanceof ErrorDatos && (e.codigo === 'lugar_desconocido' || e.codigo === 'ubicacion_requerida');

/** Con más de un kilómetro de error, cerca de un límite no se sabe en qué municipio está. */
const POCO_EXACTA = 1000;

export type VeredictoLugar = 'aqui' | 'fuera' | 'fuera-del-pais' | 'borde';

/** Lo que dice la ubicación del dispositivo antes de abrir la pasarela, para no cobrar y devolver. */
export function veredicto(lugar: LugarVenta | undefined, municipio: Pick<Municipio, 'codigoDane'> | null, precision?: number): VeredictoLugar {
  if (!municipio) return 'fuera-del-pais';
  if (seCompraDesde(lugar, municipio.codigoDane) !== false) return 'aqui';
  return (precision ?? 0) > POCO_EXACTA ? 'borde' : 'fuera';
}

/** Solo se habla del límite entre dos lugares si son del mismo departamento; si no, basta con que llegó poco exacta. */
export const esVecino = (lugar: LugarVenta | undefined, codigo: string): boolean => (lugar?.codigos ?? []).some((c) => c.length === 5 && c.slice(0, 2) === codigo.slice(0, 2));

export type PasoUbicacion = { tipo: 'confirma' } | { tipo: 'no' } | { tipo: 'borde'; municipio?: string } | { tipo: 'fuera'; lugares: LugaresDeError };

export const y = (a: string, b: string) => `${a} ${/^h?i(?![aeo])/i.test(b) ? 'e' : 'y'} ${b}`;

export const minutos = (seg: number | null | undefined) => {
  if (typeof seg !== 'number' || seg <= 0) return '';
  const m = Math.max(1, Math.floor(seg / 60));
  return ` Tus números siguen reservados ${m} ${m === 1 ? 'minuto' : 'minutos'}.`;
};

export function DialogoActivar({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Activa tu ubicación"
      className="cw-que"
      pie={
        <button type="button" className="cl-btn cl-btn--bloque" onClick={alCerrar}>
          Entendido
        </button>
      }
    >
      <ol className="cw-pasos-ubicacion">
        <li>Toca el ícono que está al lado de la dirección, en la barra del navegador.</li>
        <li>Busca «Ubicación» y permítela para Clover.</li>
        <li>Si la pide, elige la ubicación exacta. En el celular, revisa que esté prendida en los ajustes.</li>
        <li>Vuelve aquí y toca «Reintentar».</li>
      </ol>
    </Dialogo>
  );
}

/** La rifa no se vende donde está la persona. Los números ya se soltaron y no hubo cobro. */
export function NoSeVendeAqui({ lugares, rifaId }: { lugares: LugaresDeError; rifaId: string }) {
  const { lugar, tuLugar } = lugares;
  const { elegir } = useLugar();
  const volver = (
    <Link className="cl-btn cl-btn--secundario" href={`/rifas/${rifaId}`}>
      Volver a la rifa
    </Link>
  );
  const aca = tuLugar?.municipioNombre ? nombreCorto(tuLugar.municipioNombre) : tuLugar?.departamentoNombre;
  if (!aca)
    return (
      <EstadoCentrado
        tono="error"
        icono="ubicacion"
        titulo={lugar && lugar.tipo !== 'pais' ? `Esta rifa solo se vende en ${nombreLugar(lugar)}` : 'Estás fuera de Colombia'}
        texto="Esta rifa solo se puede pagar desde Colombia. Los boletos que ya compraste siguen siendo tuyos y participan igual."
        acciones={
          <>
            <Link className="cl-btn" href="/boletos">
              Ver mis boletos
            </Link>
            {volver}
          </>
        }
      />
    );
  return (
    <EstadoCentrado
      tono="error"
      icono="ubicacion"
      titulo={`${tuLugar?.origen === 'registro' ? 'Vives' : 'Estás'} en ${aca}`}
      texto={`Esta rifa solo se vende en ${lugar ? nombreLugar(lugar) : 'otro lugar'}. Soltamos tus números y no te cobramos nada.`}
      acciones={
        <>
          <Link
            className="cl-btn"
            href="/rifas?orden=cerca"
            onClick={() => {
              if (tuLugar?.municipio && tuLugar.municipioNombre)
                elegir(ciudadDe({ codigoDane: tuLugar.municipio, nombre: tuLugar.municipioNombre, departamento: tuLugar.departamentoNombre ?? '' }, 'dispositivo'));
            }}
          >
            Ver rifas para {aca}
          </Link>
          {volver}
        </>
      }
    />
  );
}

/** Pedir la ubicación, con lo que se hace con ella, y los dos fallos: no se pudo ver o no es exacta. */
export function PedirUbicacion({
  paso,
  lugar,
  seg,
  pidiendo,
  alUsar,
  alDejar,
}: {
  paso: Exclude<PasoUbicacion, { tipo: 'fuera' }>;
  lugar: LugarVenta | undefined;
  seg?: number | null;
  pidiendo?: boolean;
  alUsar: () => void;
  alDejar: () => void;
}) {
  const [como, setComo] = useState(false);
  const donde = lugar ? nombreLugar(lugar) : 'Colombia';
  const local = lugar && lugar.tipo !== 'pais';
  const dejar = (texto: ReactNode) => (
    <button type="button" className="cl-btn cl-btn--secundario" onClick={alDejar}>
      {texto}
    </button>
  );
  if (paso.tipo === 'confirma')
    return (
      <EstadoCentrado
        icono="ubicacion"
        titulo={`Confirma que estás en ${donde}`}
        texto={local ? 'Esta rifa solo se vende ahí. Miramos tu ubicación al pagar y el rifador no la ve.' : 'Usamos tu ubicación una sola vez, al pagar. El rifador no la ve.'}
        acciones={
          <>
            <button type="button" className="cl-btn" aria-busy={pidiendo} onClick={alUsar}>
              {pidiendo ? 'Mirando…' : 'Usar mi ubicación'}
            </button>
            {dejar('Ahora no')}
          </>
        }
      />
    );
  const borde = paso.tipo === 'borde';
  return (
    <EstadoCentrado
      tono="aviso"
      icono="alerta"
      titulo={borde ? 'No sabemos en qué municipio estás' : 'No pudimos ver tu ubicación'}
      texto={`${
        borde
          ? `${paso.municipio ? `Estás cerca del límite entre ${y(donde, paso.municipio)}` : 'Tu ubicación llega con poca exactitud'}. Activa la ubicación exacta en el navegador.`
          : 'Actívala en los ajustes del navegador y vuelve a intentarlo.'
      }${minutos(seg)}`}
      acciones={
        <>
          <button type="button" className="cl-btn" aria-haspopup="dialog" onClick={() => setComo(true)}>
            Cómo activarla
          </button>
          <button type="button" className="cl-btn cl-btn--secundario" aria-busy={pidiendo} onClick={alUsar}>
            {pidiendo ? 'Mirando…' : 'Reintentar'}
          </button>
        </>
      }
    >
      <DialogoActivar abierto={como} alCerrar={() => setComo(false)} />
    </EstadoCentrado>
  );
}

/** «Estás en Antioquia · Esta rifa se vende solo ahí», o el permiso por dar, en el resumen del pago. */
export function TarjetaUbicacion({
  permiso,
  lugar,
  municipio,
  alUsar,
}: {
  permiso: 'concedido' | 'negado' | 'preguntar';
  lugar: LugarVenta | undefined;
  /** El del dispositivo; sin él, solo se dice que la ubicación está lista. */
  municipio: Pick<Municipio, 'codigoDane' | 'nombre'> | null;
  alUsar: () => void;
}) {
  const donde = lugar ? nombreLugar(lugar) : 'Colombia';
  const local = lugar && lugar.tipo !== 'pais';
  const sirve = municipio && seCompraDesde(lugar, municipio.codigoDane) !== false;
  // Con varios municipios en la lista se nombra el de la persona, no «5 municipios».
  const aqui = local && lugar.lugares.length > 1 && municipio ? nombreCorto(municipio.nombre) : donde;
  return (
    <div className={`cw-tarjeta cw-pago__dato${permiso === 'negado' ? ' is-aviso' : ''}`} role="status">
      <span className="cl-icono-caja">
        <Icono nombre={permiso === 'negado' ? 'alerta' : 'ubicacion'} />
      </span>
      <span>
        <b>
          {permiso === 'concedido'
            ? sirve
              ? `Estás en ${aqui}`
              : municipio
                ? `Estás en ${nombreCorto(municipio.nombre)}`
                : 'Tu ubicación está lista'
            : permiso === 'negado'
              ? 'No pudimos ver tu ubicación'
              : `Confirma que estás en ${donde}`}
        </b>
        <small>
          {permiso === 'concedido'
            ? municipio && !sirve
              ? `Esta rifa solo se vende en ${donde}`
              : local
                ? 'Esta rifa se vende solo ahí'
                : 'Esta rifa se vende en todo el país'
            : permiso === 'negado'
              ? 'Actívala en los ajustes del navegador y vuelve a intentarlo.'
              : local
                ? 'Esta rifa se vende solo ahí. Miramos tu ubicación al pagar.'
                : 'Miramos tu ubicación una sola vez, al pagar.'}
        </small>
      </span>
      {permiso === 'concedido' ? (
        <Icono nombre={municipio && !sirve ? 'alerta' : 'check'} />
      ) : (
        <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={alUsar}>
          {permiso === 'negado' ? 'Reintentar' : 'Usar mi ubicación'}
        </button>
      )}
    </div>
  );
}
