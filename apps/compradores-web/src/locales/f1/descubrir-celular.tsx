'use client';

/**
 * Descubrir en el celular (menos de 768 px), igual que en la app: la información a la izquierda, seguir, guardar,
 * compartir y preguntar a la derecha, la compra a lo ancho y «Más» como hoja. Los datos, los gestos y la reproducción
 * son los de `./descubrir`.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { diaMes, miles, nivelDe, pesos, ventasAbiertas } from '@clover/datos-compradores';
import type { ElementoDescubrir, PremioRifa, PropuestaGusto, RespuestaPropuesta, Rifa } from '@clover/datos-compradores';
import { Avatar, BotonIcono, Icono, InsigniaVerificado, TEXTO_NIVEL } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Dialogo } from '@/locales/dialogo';
import { ChipsVideo } from '@/locales/compra2026/descubrir-extra';
import { esCombo } from '@/locales/compra2026/combo';
import { minimoDe } from '@/locales/compra2026/minimo';
import { disponibles } from './comun';

const abierta = (rifa: Rifa): boolean => rifa.estado === 'en_venta' && ventasAbiertas(rifa.cierreVentas, new Date());

/** «Elegir número $ 50.000» o «Elegir 5 números $ 10.000». */
export function compraDe(rifa: Rifa): { texto: string; precio: string } {
  const n = minimoDe(rifa, disponibles(rifa));
  if (n > 1) return { texto: `Elegir ${n} números`, precio: pesos(rifa.pagoMinimo ?? n * rifa.precioBoleto, rifa.moneda) };
  return { texto: esCombo(rifa) && rifa.cantidadBoletos > 1000 ? 'Elegir número' : 'Elegir números', precio: pesos(rifa.precioBoleto, rifa.moneda) };
}

interface PropsEncima {
  elemento: ElementoDescubrir;
  avance?: number;
  oculta?: boolean;
  premios: { cual: number; alCambiar: (i: number) => void; sePulsa?: (p: PremioRifa) => boolean };
  /** Con las ventas en pausa se dice en vez de vender. */
  pausa?: { motivo?: string | null } | null;
  propuesta?: ReactNode;
  hrefPreguntar?: string;
  alSeguir?: () => void;
  alGuardar?: () => void;
  alCompartir?: () => void;
  /** El video de al lado mientras se desliza: se ve, pero no es la página en la que está. */
  vecina?: boolean;
}

/** Todo lo que va sobre el video, de abajo hacia arriba: el avance, la franja legal, la compra y la información. */
export function EncimaCelular({ elemento, avance = 0, oculta = false, premios, pausa, propuesta, hrefPreguntar = '#', alSeguir, alGuardar, alCompartir, vecina = false }: PropsEncima) {
  const { rifa, rifador, siguiendo, guardada, video } = elemento;
  const enVenta = abierta(rifa);
  const compra = compraDe(rifa);
  const desde = encodeURIComponent(`/descubrir?v=${video.id}`);
  const Titulo = vecina ? 'p' : 'h1';
  return (
    <div className="cw-des__encima">
      <div className="cw-des__fila">
        <div className="cw-des__izq">
          {propuesta}
          <div className="cw-des__info" inert={oculta}>
            <Link className="cw-des__rifador" href={`/rifadores/${rifador.id}?desde=descubrir`}>
              <span>{rifador.nombre}</span>
              {rifador.verificado && <InsigniaVerificado tamano={16} />}
            </Link>
            <Titulo className="cw-des__nombre">
              <Link href={`/rifas/${rifa.id}`}>{rifa.nombre}</Link>
            </Titulo>
            <p className="cw-des__cuando">
              {enVenta ? `Sortea el ${diaMes(rifa.fechaSorteo)} · ${miles(disponibles(rifa))} disponibles` : `Ventas cerradas · Sortea el ${diaMes(rifa.fechaSorteo)}`}
            </p>
            {enVenta && <ChipsVideo rifa={rifa} {...premios} />}
          </div>
        </div>
        <div className="cw-des__acciones" inert={oculta}>
          <button className="cw-des__seguir" type="button" aria-pressed={siguiendo} aria-label={siguiendo ? `Dejar de seguir a ${rifador.nombre}` : `Seguir a ${rifador.nombre}`} onClick={alSeguir}>
            <Avatar nombre={rifador.nombre} iniciales={rifador.iniciales} {...(rifador.foto ? { imagen: rifador.foto } : {})} rifador tamano={40} decorativo />
            <i>
              <Icono nombre={siguiendo ? 'check' : 'mas'} tamano={16} />
            </i>
          </button>
          <button className="cw-des__accion" type="button" aria-pressed={guardada} onClick={alGuardar}>
            <Icono nombre="guardar" />
            {guardada ? 'Guardada' : 'Guardar'}
          </button>
          <button className="cw-des__accion" type="button" onClick={alCompartir}>
            <Icono nombre="compartir" />
            Compartir
          </button>
          <Link className="cw-des__accion" href={hrefPreguntar}>
            <Icono nombre="preguntar" />
            Preguntar
          </Link>
        </div>
      </div>

      {pausa ? (
        <div className="cw-des__compra">
          <button className="cl-btn cl-btn--grande cl-btn--bloque" type="button" disabled aria-describedby={vecina ? undefined : 'c17-pausa'}>
            Ventas en pausa
          </button>
          <p id={vecina ? undefined : 'c17-pausa'} className="cw-des__motivo">
            {pausa.motivo ?? 'Por ahora no se puede reservar ni pagar.'}
          </p>
        </div>
      ) : (
        enVenta && (
          <div className="cw-des__compra">
            <Link className="cl-btn cl-btn--compra cl-btn--grande cl-btn--bloque" href={`/rifas/${rifa.id}/numeros?desde=${desde}`}>
              {compra.texto}
              <span className="cw-des__monto">{compra.precio}</span>
            </Link>
          </div>
        )
      )}

      <div className="cw-des__fijo">
        <p className="cw-des__legal">{`${TEXTO_NIVEL[nivelDe(rifa)]} · +18 · Juega con responsabilidad`}</p>
        <div className="cw-des__avance" aria-hidden="true">
          <span style={{ width: `${Math.round(avance * 1000) / 10}%` }} />
        </div>
      </div>
    </div>
  );
}

/** «Has visto varias motos, ¿quieres ver más?», encima del rifador. */
export function PropuestaCelular({ propuesta, ocupado, alContestar }: { propuesta: PropuestaGusto; ocupado: boolean; alContestar: (r: RespuestaPropuesta) => void }) {
  return (
    <div className="cw-des__pregunta" role="group" aria-label="Propuesta">
      <p role="status">{propuesta.texto}</p>
      <BotonIcono icono="cerrar" etiqueta="Cerrar la pregunta" onClick={() => alContestar('ignorada')} />
      <div>
        <button type="button" className="cl-btn cl-btn--compacto cl-btn--suave" aria-disabled={ocupado} onClick={() => alContestar('si')}>
          Sí, más
        </button>
        <button type="button" className="cl-btn cl-btn--compacto cl-btn--secundario" aria-disabled={ocupado} onClick={() => alContestar('no')}>
          No, gracias
        </button>
      </div>
    </div>
  );
}

/** Los dos primeros videos dicen cómo pasar al siguiente. */
export const PistaDeslizar = () => (
  <p className="cw-des__pista" role="status">
    <Icono nombre="arriba" tamano={16} />
    Desliza hacia arriba para ver la siguiente rifa
  </p>
);

/** Mientras llegan los videos: el símbolo de Clover girando despacio sobre el negro. */
export const CargandoCelular = ({ etiqueta }: { etiqueta: string }) => (
  <div className="cw-des__cargando" role="progressbar" aria-label={etiqueta}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/marca/clover_simbolo_mono_negro.svg" alt="" width={48} height={48} />
  </div>
);

export interface AccionEstado {
  texto: string;
  href?: string;
  alPresionar?: () => void;
}

/** Sin videos que mostrar: Pino a sangre, un título grande y qué hacer. */
export function EstadoCelular({ icono, titulo, texto, alerta, principal, otras = [] }: { icono: NombreIcono; titulo: string; texto: string; alerta?: boolean; principal: AccionEstado; otras?: AccionEstado[] }) {
  const pintar = (a: AccionEstado, clase: string) =>
    a.href ? (
      <Link key={a.texto} className={clase} href={a.href}>
        {a.texto}
      </Link>
    ) : (
      <button key={a.texto} type="button" className={clase} onClick={a.alPresionar}>
        {a.texto}
      </button>
    );
  return (
    <div className="cw-des__vacio" role={alerta ? 'alert' : 'status'}>
      <span className="cl-icono-caja cl-icono-caja--l">
        <Icono nombre={icono} tamano={32} />
      </span>
      <div>
        <h1>{titulo}</h1>
        <p>{texto}</p>
      </div>
      <div className="cw-des__salidas">
        {pintar(principal, 'cl-btn cl-btn--bloque')}
        {otras.map((a) => pintar(a, 'cw-des__enlace'))}
      </div>
    </div>
  );
}

function FilaMas({ icono, titulo, detalle, derecha, flecha = true, etiqueta, href, alPresionar }: { icono: NombreIcono; titulo: string; detalle?: string; derecha?: string; flecha?: boolean; etiqueta?: string; href?: string; alPresionar?: () => void }) {
  const dentro = (
    <>
      <span className="cl-icono-caja">
        <Icono nombre={icono} />
      </span>
      <span className="cw-filac__texto">
        <b>{titulo}</b>
        {detalle && <small>{detalle}</small>}
      </span>
      {derecha && <span className="cl-dato">{derecha}</span>}
      {flecha && <Icono nombre="adelante" tamano={20} className="cw-filac__flecha" />}
    </>
  );
  return href ? (
    <Link className="cw-filac" href={href} onClick={alPresionar}>
      {dentro}
    </Link>
  ) : (
    <button type="button" className="cw-filac" aria-label={etiqueta} onClick={alPresionar}>
      {dentro}
    </button>
  );
}

/** «Más»: lo que se hace con el video. La velocidad no cierra la hoja, para verla cambiar. */
export function HojaMas({
  elemento,
  pausado,
  velocidad,
  conCuenta,
  alCerrar,
  alPausar,
  alCambiarVelocidad,
  alPorQue,
  alNoInteresa,
}: {
  elemento: ElementoDescubrir;
  pausado: boolean;
  velocidad: 1 | 2;
  conCuenta: boolean;
  alCerrar: () => void;
  alPausar: () => void;
  alCambiarVelocidad: () => void;
  alPorQue: () => void;
  alNoInteresa: () => void;
}) {
  const y = (hacer: () => void) => () => {
    alCerrar();
    hacer();
  };
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Más">
      <div className="cw-grupoc">
        <FilaMas icono="rifas" titulo="Ver la rifa" href={`/rifas/${elemento.rifa.id}`} alPresionar={alCerrar} />
        <FilaMas icono={pausado ? 'reproducir' : 'pausa'} titulo={pausado ? 'Reproducir' : 'Pausar'} detalle="También manteniendo el centro" flecha={false} alPresionar={y(alPausar)} />
        <FilaMas
          icono="reloj"
          titulo="Velocidad"
          detalle="También manteniendo un costado"
          derecha={`${velocidad}×`}
          etiqueta={velocidad === 2 ? 'Velocidad 2×. Volver a velocidad normal' : 'Velocidad normal. Reproducir a 2×'}
          alPresionar={alCambiarVelocidad}
        />
        <FilaMas icono="info" titulo="Por qué veo esto" alPresionar={y(alPorQue)} />
        <FilaMas icono="ojo-tachado" titulo="No me interesa" {...(conCuenta ? {} : { detalle: 'Quita este video' })} flecha={false} alPresionar={y(alNoInteresa)} />
        <FilaMas icono="reportar" titulo="Reportar video" href={`/descubrir?v=${elemento.video.id}&reportar=video:${elemento.video.id}`} alPresionar={alCerrar} />
      </div>
    </Dialogo>
  );
}
