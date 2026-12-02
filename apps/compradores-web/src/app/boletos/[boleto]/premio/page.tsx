'use client';

/**
 * C12 · Ganaste (`/boletos/[boleto]/premio`). Proceso del ganador: columna de 4 con los pasos y panel de 7
 * con el plazo, el aviso antifraude y la acción del paso en curso. `?reclamo=` fuerza una variante para revisar.
 */
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { ErrorDatos, fecha, pesos, type BoletoConRifa, type Reclamo } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Marco, Migas, Pagina } from '@/locales';
import {
  Aviso,
  ColumnaProceso,
  ErrorZona,
  EsqueletoProceso,
  SinPremio,
  esSinPremio,
  Verificado,
  diasHasta,
  reclamoDemo,
  useAhora,
  useRequiereSesion,
  variantePremio,
} from '@/locales/f2';

export default function PaginaPremio() {
  const conSesion = useRequiereSesion();
  const { boleto: id } = useParams<{ boleto: string }>();
  const consulta = useConsulta<{ actual: BoletoConRifa; reclamo: Reclamo }>(
    async (repo) => {
      // Sin premio (el boleto no ganó) no se pregunta por él: la API respondería 404 (C12–C14 sin premio).
      const actual = await repo.boleto(id);
      if (actual.boleto.estado !== 'ganador') throw new ErrorDatos('no_encontrado', 'Este boleto no tiene premio.');
      return { actual, reclamo: await repo.reclamo(id) };
    },
    [id, conSesion],
  );
  return (
    <Marco activa="boletos" celular={{ titulo: 'Tu premio', atras: `/boletos/${id}` }}>
      <Pagina className="cw-f2-pagina--migas cw-f2-c12">
        {consulta.estado === 'listo' ? (
          <Premio actual={consulta.datos.actual} reclamoReal={consulta.datos.reclamo} />
        ) : (
          <>
            <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: 'Tu premio' }]} />
            {consulta.estado === 'error' && esSinPremio(consulta.error) ? (
              <div className="cw-f2-zona-error">
                <SinPremio boletoId={id} />
              </div>
            ) : consulta.estado === 'error' ? (
              <div className="cw-f2-zona-error">
                <ErrorZona titulo="No pudimos cargar tu premio" texto="Intenta de nuevo en un momento." alReintentar={consulta.recargar} />
              </div>
            ) : (
              <EsqueletoProceso />
            )}
          </>
        )}
      </Pagina>
    </Marco>
  );
}

function Premio({ actual, reclamoReal }: { actual: BoletoConRifa; reclamoReal: Reclamo }) {
  const params = useSearchParams();
  const ahora = useAhora();
  const reclamo = reclamoDemo(reclamoReal, params.get('reclamo'));
  const { boleto, rifa, rifador } = actual;
  const base = `/boletos/${boleto.id}/premio`;
  const variante = ahora ? variantePremio(reclamo, ahora) : null;
  const dias = ahora ? diasHasta(reclamo.plazo, ahora) : null;
  const reclamoHref = `/perfil/cuenta/reclamo?tipo=entrega&boleto=${boleto.id}`;

  const accion = (() => {
    switch (variante) {
      case 'inicial':
        return { texto: 'Empezar', href: `${base}/identidad` };
      case 'revision':
        return { texto: 'Ver el estado', href: `${base}/identidad` };
      case 'rechazado':
        return { texto: 'Corregir mi verificación', href: `${base}/identidad` };
      case 'propuesta':
        return { texto: 'Revisar la propuesta', href: `${base}/entrega` };
      case 'coordinar':
        return { texto: 'Coordinar la entrega', href: `${base}/entrega` };
      case 'declaracion':
        return { texto: 'Ver la entrega', href: `${base}/entrega` };
      case 'completo':
        return { texto: 'Ver el acta de entrega', href: `${base}/entrega` };
      case 'vencido':
        return { texto: 'Abrir un reclamo', href: reclamoHref };
      default:
        return null;
    }
  })();

  const plazoVisible = variante === 'inicial' || variante === 'revision' || variante === 'rechazado';

  return (
    <>
      <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: rifa.nombre, href: `/boletos/${boleto.id}` }, { texto: 'Tu premio' }]} />
      <div className="cw-reticula cw-f2-proceso-reticula">
        <ColumnaProceso
          rifa={rifa}
          rifador={rifador}
          reclamo={reclamo}
          pantalla="premio"
          ayuda={
            <>
              <Link className="cl-btn cl-btn--texto" href={`/mensajes/asistente?pregunta=${encodeURIComponent('¿Cómo reclamo mi premio?')}`}>
                Preguntas sobre tu premio
              </Link>
              <Link className="cl-btn cl-btn--texto" href={reclamoHref}>
                Abrir un reclamo
              </Link>
            </>
          }
        />
        <section className="cw-f2-panel" aria-label="Tu premio">
          <h1 className="cl-h1" style={{ maxWidth: 588 }}>
            Ganaste. Ahora reclama tu premio.
          </h1>
          <dl className="cl-datos cw-f2-datos-2" style={{ marginTop: 24 }}>
            <div>
              <dt>Valor del premio</dt>
              <dd className="cl-dato">{pesos(rifa.valorPremio)}</dd>
            </div>
            <div>
              <dt>Tu boleto</dt>
              <dd className="cl-dato">{boleto.numero}</dd>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <dt>Rifador</dt>
              <dd className="cw-f2-dd-fila">
                {rifador.nombre} {rifador.verificado && <Verificado />}
              </dd>
            </div>
          </dl>

          {variante === 'completo' && reclamo.entrega && (
            <Aviso tipo="exito" className="cw-f2-aviso-690" style={{ marginTop: 32 }}>
              <p>
                Premio entregado el <span className="cl-mono">{fecha(reclamo.entrega.fecha)}</span>. Guardamos el acta y tu declaración en tu cuenta.
              </p>
            </Aviso>
          )}
          {variante === 'vencido' && (
            <Aviso className="cw-f2-aviso-690" style={{ marginTop: 32 }}>
              <p>
                El plazo para reclamar venció el <span className="cl-mono">{fecha(reclamo.plazo)}</span>.
              </p>
              <p>Si crees que es un error o tuviste un problema para reclamar, abre un reclamo y lo revisamos.</p>
            </Aviso>
          )}
          {plazoVisible && dias !== null && (
            <Aviso icono="reloj" className="cw-f2-aviso-690" style={{ marginTop: 32 }}>
              {dias <= 5 ? (
                <p>
                  Te quedan <span className="cl-mono">{dias}</span> días para verificar tu identidad: hasta el <span className="cl-mono">{fecha(reclamo.plazo)}</span>.
                </p>
              ) : (
                <p>
                  Tienes hasta el <span className="cl-mono">{fecha(reclamo.plazo)}</span> para verificar tu identidad. Te quedan{' '}
                  <span className="cl-mono">{dias}</span> días.
                </p>
              )}
            </Aviso>
          )}
          <Aviso icono="candado" className="cw-f2-aviso-690" style={{ marginTop: plazoVisible || variante === 'completo' || variante === 'vencido' ? 16 : 32 }}>
            <p>Reclamar tu premio no tiene costo. Nadie de Clover ni del rifador te va a pedir dinero, claves ni códigos para entregártelo.</p>
          </Aviso>
          {accion && (
            <div style={{ marginTop: 32 }}>
              <Link className="cl-btn cw-f2-btn-200" href={accion.href}>
                {accion.texto}
              </Link>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
