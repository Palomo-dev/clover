'use client';

/**
 * Reclamar un premio (C12, C13 y C14): la carga común con sus estados, la tarjeta del premio y los tres pasos.
 * Estilos en `src/estilos/premio.css`.
 */
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { ErrorDatos, fecha, identidadEnPersona, pesos, type BoletoConRifa, type Reclamo, type Rifa, type Rifador } from '@clover/datos-compradores';
import { Etiqueta, InsigniaVerificado } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { Icono, Marco, Migas, Pagina } from '@/locales';
import { Cargando, Esqueleto, EstadoCentrado, EstadoErrorCarga, EstadoSinConexion, FotoRifa, Tarjeta } from '@/locales/kit';
import { useSinRed } from '@/locales/f1/comun';
import { useCelular } from './celular';
import { Cuadro, Filas } from './comunes';
import { conPunto, minuscula, premioCorto } from './formato';
import { esSinPremio, useRequiereSesion } from './piezas';
import type { VariantePremio } from './premio';
import { PremioCelularEnEspera } from './premio-celular';
import { InvitaCelular, useInvitar } from './sin-sesion';

export interface DatosPremio {
  actual: BoletoConRifa;
  reclamo: Reclamo;
}

/** Marco de las tres pantallas: pide el boleto y su reclamo, y resuelve carga, error, sin conexión y sin premio. */
export function PantallaPremio({
  titulo,
  hoja,
  volverAlPremio,
  enCelular,
  invita = 'Ingresa para ver tu premio.',
  children,
}: {
  /** Título de la cabecera del celular. */
  titulo: string | ((d: DatosPremio) => string);
  /** Último paso de las migas mientras carga. */
  hoja: string;
  volverAlPremio?: boolean;
  /** Lo que cambia en la cabecera del celular: el título de la app y sus botones. */
  enCelular?: (d: DatosPremio | null) => { titulo?: string; atras?: string; acciones?: ReactNode };
  /** Para qué ingresar, si no hay cuenta. En celular. */
  invita?: string;
  children: (datos: DatosPremio, poner: (d: DatosPremio) => void) => ReactNode;
}) {
  const celular = useCelular();
  const conSesion = useRequiereSesion(celular);
  const invitar = useInvitar();
  const sinRed = useSinRed();
  const { boleto: id } = useParams<{ boleto: string }>();
  // En un combo, de cuál de los premios se habla. Sin él, el primero que falte.
  const premioId = useSearchParams().get('premio') ?? undefined;
  const consulta = useConsulta<DatosPremio>(
    async (repo) => {
      // Sin premio (el boleto no ganó) no se pregunta por él: la API respondería 404 (C12–C14 sin premio).
      const actual = await repo.boleto(id);
      if (actual.boleto.estado !== 'ganador') throw new ErrorDatos('no_encontrado', 'Este boleto no tiene premio.');
      return { actual, reclamo: await repo.reclamo(id, premioId ? { premioId } : undefined) };
    },
    [id, conSesion, premioId],
  );
  const atras = volverAlPremio ? `/boletos/${id}/premio` : `/boletos/${id}`;
  if (invitar) return <InvitaCelular texto={invita} />;
  if (celular) {
    const d = consulta.estado === 'listo' ? consulta.datos : null;
    return (
      <Marco activa="boletos" pie sinPestanas celular={{ titulo: typeof titulo === 'string' ? titulo : d ? titulo(d) : hoja, atras, ...enCelular?.(d) }}>
        {d ? children(d, consulta.poner) : <PremioCelularEnEspera estado={consulta.estado === 'error' ? (esSinPremio(consulta.error) ? 'sin-premio' : 'error') : 'cargando'} boletoId={id} alReintentar={consulta.recargar} />}
      </Marco>
    );
  }
  return (
    <Marco activa="boletos" pie celular={{ titulo: typeof titulo === 'string' ? titulo : consulta.estado === 'listo' ? titulo(consulta.datos) : hoja, atras: volverAlPremio ? `/boletos/${id}/premio` : `/boletos/${id}` }}>
      {consulta.estado === 'listo' ? (
        children(consulta.datos, consulta.poner)
      ) : consulta.estado === 'error' ? (
        <Pagina className="cw-llena">
          {esSinPremio(consulta.error) ? (
            <SinPremio boletoId={id} />
          ) : sinRed ? (
            <EstadoSinConexion alReintentar={consulta.recargar} />
          ) : (
            <EstadoErrorCarga titulo="No pudimos cargar tu premio" alReintentar={consulta.recargar} />
          )}
        </Pagina>
      ) : (
        <Pagina>
          <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: hoja }]} />
          <Cargando etiqueta="Cargando tu premio">
            <div className="cw-premio__esqueleto" aria-hidden="true">
              <div>
                <Esqueleto alto={172} />
                <Esqueleto alto={96} />
                <Esqueleto alto={96} />
                <Esqueleto alto={96} />
              </div>
              <Esqueleto alto={450} />
            </div>
          </Cargando>
        </Pagina>
      )}
    </Marco>
  );
}

function SinPremio({ boletoId }: { boletoId: string }) {
  return (
    <EstadoCentrado
      icono="regalo"
      titulo="No tienes premios por reclamar"
      texto="Si uno de tus boletos gana, aquí empiezas a reclamarlo. También te avisamos."
      acciones={
        <>
          <Link className="cl-btn" href="/boletos">
            Ver mis boletos
          </Link>
          <Link className="cl-btn cl-btn--secundario" href="/rifas">
            Ver rifas
          </Link>
        </>
      }
    >
      <Link className="cw-enlace cw-premio__este" href={`/boletos/${boletoId}`}>
        Ver este boleto
      </Link>
    </EstadoCentrado>
  );
}

/** Foto, valor, rifador y fecha del sorteo. */
export function TarjetaPremio({ rifa, rifador }: { rifa: Rifa; rifador: Rifador }) {
  return (
    <Tarjeta className="cw-premio__tarjeta">
      <div className="cw-foto">
        <FotoRifa rifa={rifa} />
      </div>
      <h2>{rifa.nombre}</h2>
      <Filas datos={[['Valor', pesos(rifa.valorPremio, rifa.moneda)], ['Rifador', <span key="r" className="cw-premio__rifador">{rifador.nombre}{rifador.verificado && <InsigniaVerificado tamano={16} />}</span>], ['Se sorteó', fecha(rifa.fechaSorteo)]]} />
    </Tarjeta>
  );
}

export const enlaceReclamoPremio = (boletoId: string) => `/perfil/cuenta/reclamo?tipo=entrega&boleto=${boletoId}`;

export function EnlacesPremio({ boletoId, conRespaldo = false }: { boletoId: string; /** La rifa tiene respaldo de Clover. */ conRespaldo?: boolean }) {
  return (
    <div className="cw-enlaces">
      <Link className="cw-enlace" href={`/mensajes/asistente?pregunta=${encodeURIComponent('¿Cómo reclamo mi premio?')}`}>
        Preguntas sobre tu premio
      </Link>
      <Link className="cw-enlace" href={enlaceReclamoPremio(boletoId)}>
        Abrir un reclamo
      </Link>
      {conRespaldo && (
        <Link className="cw-enlace" href={`/boletos/${boletoId}/premio/respaldo`}>
          Respaldo de entrega
        </Link>
      )}
    </div>
  );
}

const TITULOS_PASO = ['Verifica tu identidad', 'Coordina la entrega', 'Firma la declaración'] as const;
const APOYO_PASO = ['Tu cédula y una selfie', 'Fecha, hora y lugar', 'El día de la entrega'] as const;

/** Los tres pasos: los hechos con su fecha y el que toca en negro, con su botón. */
export function PasosPremio({ reclamo, rifa, rifador, variante, accion }: { reclamo: Reclamo; rifa: Rifa; rifador: Rifador; variante: VariantePremio; accion: { texto: string; href: string } | null }) {
  const e = reclamo.entrega;
  const enPersona = identidadEnPersona(reclamo);
  const hechos = [reclamo.pasos.identidad === 'hecho', reclamo.pasos.entrega === 'hecho', reclamo.pasos.declaracion === 'hecho'];
  const actual = hechos.indexOf(false);
  const cuando = [reclamo.fechas?.identidad, reclamo.fechas?.entrega ?? e?.confirmadaEn, reclamo.fechas?.declaracion];
  const apoyoActual =
    variante === 'revision'
      ? 'Recibimos tus fotos. Te avisamos en menos de 24 horas.'
      : variante === 'rechazado'
        ? (reclamo.rechazo?.motivo ?? 'El respaldo de tu cédula salió borroso y no se leen los datos.')
        : variante === 'propuesta' && e
          ? conPunto(`${rifador.nombre} propuso entregarte ${premioCorto(rifa)} el ${fecha(e.fecha)}, ${minuscula(e.franja)}`)
          : variante === 'declaracion' && e
            ? reclamo.pasos.declaracion === 'en_revision'
              ? 'Recibimos tu declaración y la estamos revisando.'
              : `La entrega es el ${fecha(e.fecha)}, ${minuscula(e.franja)}.`
            : null;
  return (
    <ol className="cw-pasos-premio" aria-label="Pasos para reclamar tu premio">
      {TITULOS_PASO.map((titulo, i) => {
        const hecho = hechos[i];
        const toca = i === actual;
        const dia = cuando[i];
        return (
          <li key={titulo} className={toca ? 'is-actual' : hecho ? 'is-hecho' : undefined} aria-current={toca ? 'step' : undefined}>
            <Cuadro tono={toca || hecho ? 'trebol' : 'gris'}>{hecho && !(i === 0 && enPersona) ? <Icono nombre="check" /> : i + 1}</Cuadro>
            <div className="cw-pasos-premio__texto">
              <h2>{titulo}</h2>
              <p>{i === 0 && enPersona ? `${enPersona.texto}.` : toca && apoyoActual ? apoyoActual : hecho && dia ? `${APOYO_PASO[i]} · ${fecha(dia)}` : APOYO_PASO[i]}</p>
            </div>
            {i === 0 && enPersona ? (
              enPersona.enlace && (
                <Link className="cw-enlace" href={`/boletos/${reclamo.boletoId}/premio/identidad?cambiar=1`}>
                  {enPersona.enlace}
                </Link>
              )
            ) : (
              hecho && (
                <Etiqueta tono="exito" icono="check">
                  Listo
                </Etiqueta>
              )
            )}
            {toca && accion && (
              <Link className="cl-btn cl-btn--compra" href={accion.href}>
                {accion.texto}
                <Icono nombre="adelante" />
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
