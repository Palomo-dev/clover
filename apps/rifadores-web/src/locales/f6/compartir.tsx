'use client';

/**
 * R14 · «Comparte tu rifa»: miniaturas de las piezas (tarjeta del tablero) y panel lateral con la
 * vista previa de la historia, la publicación y el mensaje de texto (rweb/f6.md, mesa «Compartir»).
 * En escritorio no hay hoja nativa de compartir: el panel descarga o copia.
 */
import { useState, type CSSProperties } from 'react';
import { cifrasEnPalabras, formatearCantidad, formatearFecha, formatearPesos, loteria, textoAyudaSorteo, type Rifa, type Rifador, type TamanoRifa } from '@clover/datos-rifadores';
import { PanelDerecho } from '@/locales/dialogo';
import { Icono } from '@/locales/icono';
import { InsigniaVerificado } from '@clover/ui-web';

export type Pieza = 'historia' | 'publicacion' | 'mensaje';

const RESPONSABLE = 'Juega con responsabilidad · +18 · Aplican condiciones';

/** «Motos del Valle S.A.S.» → «Motos del Valle» (para el mensaje de texto). */
function nombreCorto(nombre: string): string {
  return nombre.replace(/\s+S\.A\.S\.?$/i, '').trim();
}

/** Texto exacto del mensaje (rifa/f6.md, R14 · «Mensaje de texto»), armado con los datos de la rifa. */
export function mensajeDeTexto(rifa: Rifa, rifador: Rifador): string {
  return (
    `En ${nombreCorto(rifador.nombre)} rifamos una ${rifa.titulo}. ${formatearCantidad(rifa.boletos)} boletos a ${formatearPesos(rifa.precio)}. ` +
    `Sorteo el ${formatearFecha(rifa.fechaSorteo)} a las ${rifa.horaSorteo} con la ${loteria(rifa.loteria).nombre}. ` +
    `Rifa autorizada: ${rifa.autorizacion ?? ''}. Compra tu boleto aquí: ${rifa.enlace} · ${RESPONSABLE}`
  );
}

/** Campo de enlace de solo lectura con «Copiar». */
export function CampoEnlace({ enlace, alCopiar }: { enlace: string; alCopiar: () => void }) {
  return (
    <div className="w6-enlace">
      <span aria-label={`Enlace de la rifa: ${enlace}`}>{enlace}</span>
      <button className="cl-btn cl-btn--texto" type="button" onClick={alCopiar}>
        Copiar
      </button>
    </div>
  );
}

/** Botón de texto «Descargar el código QR de la rifa» (descarga el marcador del QR). */
export function DescargarQr({ estilo }: { estilo?: CSSProperties }) {
  return (
    <a className="cl-btn cl-btn--texto" href="/marca/qr-marcador.svg" download="codigo-qr-de-la-rifa.svg" style={{ alignSelf: 'flex-start', marginLeft: -12, ...estilo }}>
      <Icono nombre="qr" tamano={20} />
      Descargar el código QR de la rifa
    </a>
  );
}

/** Las tres miniaturas de las piezas. Clic → panel con esa pieza elegida. */
export function Miniaturas({ alElegir, carrusel }: { alElegir: (p: Pieza) => void; carrusel?: boolean }) {
  return (
    <div className={carrusel ? 'w6-m-carrusel' : 'w6-piezas'}>
      <button className="w6-pieza r6-boton" type="button" aria-label="Historia, 1080 × 1920" onClick={() => alElegir('historia')}>
        <span className="w6-mini w6-mini--historia" aria-hidden="true">
          <span className="w6-mini__marca">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/marca/clover_horizontal_negativo_sinfondo.svg" alt="" />
          </span>
          <span className="w6-mini__foto">
            <Icono nombre="premio" tamano={16} />
          </span>
          <span className="w6-mini__linea w6-mini__linea--negra" />
          <span className="w6-mini__linea" style={{ width: '50%' }} />
          <span className="w6-mini__linea" style={{ width: '70%' }} />
          <span className="w6-mini__linea" style={{ width: '62%' }} />
          <span className="w6-mini__chip" />
          <span className="w6-mini__pie" />
        </span>
        <span className="w6-pieza__nombre">
          Historia<span className="w6-mono">1080 × 1920</span>
        </span>
      </button>
      <button className="w6-pieza r6-boton" type="button" aria-label="Publicación, 1080 × 1350" onClick={() => alElegir('publicacion')}>
        <span className="w6-mini w6-mini--post" aria-hidden="true">
          <span className="w6-mini__marca">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/marca/clover_horizontal_negativo_sinfondo.svg" alt="" />
          </span>
          <span className="w6-mini__cuerpo">
            <span className="w6-mini__foto">
              <Icono nombre="premio" tamano={16} />
            </span>
            <span>
              <span className="w6-mini__linea w6-mini__linea--negra" style={{ width: '100%' }} />
              <span className="w6-mini__linea" />
              <span className="w6-mini__linea" style={{ width: '80%' }} />
              <span className="w6-mini__chip" style={{ width: '100%' }} />
            </span>
          </span>
          <span className="w6-mini__pie" />
        </span>
        <span className="w6-pieza__nombre">
          Publicación<span className="w6-mono">1080 × 1350</span>
        </span>
      </button>
      <button className="w6-pieza r6-boton" type="button" aria-label="Mensaje de texto" onClick={() => alElegir('mensaje')}>
        <span className="w6-mini w6-mini--msj" aria-hidden="true">
          <span className="w6-mini__burbuja">
            <span className="w6-mini__linea" />
            <span className="w6-mini__linea" style={{ width: '85%' }} />
            <span className="w6-mini__linea" style={{ width: '90%' }} />
            <span className="w6-mini__linea" style={{ width: '60%' }} />
            <span className="w6-mini__linea" style={{ width: '75%' }} />
          </span>
        </span>
        <span className="w6-pieza__nombre">Mensaje de texto</span>
      </button>
    </div>
  );
}

/** Contenido común de la historia y la publicación. */
/** «Ganan las últimas tres cifras del premio mayor.» según la regla del tamaño de la rifa. */
function comoGana(rifa: Rifa, tamano: TamanoRifa): string {
  const r = tamano.regla;
  if (r.tipo === 'ultimas-cifras') return `Ganan las últimas ${cifrasEnPalabras(r.cifras)} cifras del premio mayor.`;
  return textoAyudaSorteo(tamano, rifa.loteria, formatearFecha(rifa.fechaSorteo));
}

function Pieza({ rifa, rifador, tamano, formato }: { rifa: Rifa; rifador: Rifador; tamano: TamanoRifa; formato: 'historia' | 'publicacion' }) {
  const lot = loteria(rifa.loteria).nombre;
  const datos = (
    <>
      <p className="w6-historia__nombre">{rifa.titulo}</p>
      <p className="w6-historia__premio">Premio avaluado en {formatearPesos(rifa.premio.valor)}</p>
      <dl className="w6-historia__datos">
        <dt>BOLETO</dt>
        <dd>{formatearPesos(rifa.precio)}</dd>
        <dt>BOLETOS</dt>
        <dd>{formatearCantidad(rifa.boletos)}</dd>
        <dt>SORTEO</dt>
        <dd>
          {formatearFecha(rifa.fechaSorteo)} · {rifa.horaSorteo}
        </dd>
      </dl>
      <p className="w6-historia__texto">
        {lot} · {comoGana(rifa, tamano)}
      </p>
      <span className="w6-historia__sello">
        {rifador.verificado ? <InsigniaVerificado tamano={16} decorativo /> : <Icono nombre="autorizacion" tamano={16} />}
        {rifador.verificado ? 'Rifador verificado · ' : ''}Autorizada · {rifa.autorizacion}
      </span>
      <p className="w6-historia__texto" style={{ color: '#000' }}>
        Rifa de {rifador.nombre}
      </p>
    </>
  );
  const compra = (
    <div className="w6-historia__compra">
      <div>
        <span className="w6-historia__chip">Compra tu boleto en Clover</span>
        <p className="w6-historia__url">{rifa.enlace}</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/marca/qr-marcador.svg" alt="Código QR de la rifa (marcador)" />
    </div>
  );
  const foto = (
    <div className="w6-historia__foto">
      <Icono nombre="premio" tamano={48} />
    </div>
  );
  return (
    <div className={formato === 'historia' ? 'w6-historia-caja' : 'w6-historia-caja r6-publicacion-caja'}>
      <div className={formato === 'historia' ? 'w6-historia' : 'w6-historia r6-publicacion'}>
        <div className="w6-historia__marca">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/clover_horizontal_negativo_sinfondo.svg" alt="Clover" />
        </div>
        {formato === 'historia' ? (
          <div className="w6-historia__cuerpo">
            {foto}
            {datos}
            {compra}
          </div>
        ) : (
          <div className="w6-historia__cuerpo r6-publicacion__cuerpo">
            {foto}
            <div className="r6-publicacion__datos">{datos}</div>
            <div className="r6-publicacion__compra">{compra}</div>
          </div>
        )}
        <p className="w6-historia__legal">{RESPONSABLE}</p>
      </div>
    </div>
  );
}

const NOMBRES: Record<Pieza, string> = { historia: 'Historia', publicacion: 'Publicación', mensaje: 'Mensaje de texto' };

/** Panel lateral «Comparte tu rifa». */
export function PanelCompartir({
  rifa,
  rifador,
  tamano,
  inicial,
  alCerrar,
  alCopiarEnlace,
  alCopiarMensaje,
}: {
  rifa: Rifa;
  rifador: Rifador;
  tamano: TamanoRifa;
  inicial: Pieza;
  alCerrar: () => void;
  alCopiarEnlace: () => void;
  alCopiarMensaje: (texto: string) => void;
}) {
  const [pieza, setPieza] = useState<Pieza>(inicial);
  const mensaje = mensajeDeTexto(rifa, rifador);
  return (
    <PanelDerecho etiqueta="Comparte tu rifa" alCerrar={alCerrar} className="w6-panel r6-panel">
      <div className="w6-panel__cabeza">
        <h2 className="w6-h3 r6-foco-titulo" tabIndex={-1} data-foco-inicial>
          Comparte tu rifa
        </h2>
        <button className="cl-btn-icono" type="button" aria-label="Cerrar" onClick={alCerrar}>
          <Icono nombre="cerrar" />
        </button>
      </div>
      <div className="w6-panel__cuerpo r6-panel__cuerpo">
        <div className="cl-segmentado" role="tablist" aria-label="Pieza para compartir">
          {(Object.keys(NOMBRES) as Pieza[]).map((p) => (
            <button key={p} role="tab" type="button" aria-selected={pieza === p} onClick={() => setPieza(p)}>
              {NOMBRES[p]}
            </button>
          ))}
        </div>
        {pieza === 'mensaje' ? (
          <div className="r6-mensaje" role="tabpanel" aria-label="Mensaje de texto">
            <p>{mensaje}</p>
          </div>
        ) : (
          <div className="w6-vista" role="tabpanel" aria-label={pieza === 'historia' ? 'Vista previa de la historia, 1080 × 1920' : 'Vista previa de la publicación, 1080 × 1350'}>
            <Pieza rifa={rifa} rifador={rifador} tamano={tamano} formato={pieza} />
          </div>
        )}
        <CampoEnlace enlace={rifa.enlace} alCopiar={alCopiarEnlace} />
        <DescargarQr estilo={{ margin: '-8px 0 0 -12px' }} />
      </div>
      <div className="w6-panel__pie">
        {pieza === 'mensaje' ? (
          <button className="cl-btn" type="button" onClick={() => alCopiarMensaje(mensaje)}>
            <Icono nombre="copiar" tamano={20} />
            Copiar el mensaje
          </button>
        ) : (
          <button className="cl-btn" type="button">
            <Icono nombre="descargar" tamano={20} />
            Descargar
          </button>
        )}
      </div>
    </PanelDerecho>
  );
}
