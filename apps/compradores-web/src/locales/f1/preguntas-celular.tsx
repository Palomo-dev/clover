'use client';

/** C20 · Preguntas en celular (menos de 768), como en la app: cuántas hay, filtros, tarjetas y el botón abajo. */
import Link from 'next/link';
import { useState } from 'react';
import { fecha, type Pregunta, type Rifa, type Rifador } from '@clover/datos-compradores';
import { AreaTexto, Aviso, Avatar, BotonIcono, Campo, Chip, Etiqueta, Icono, InsigniaVerificado, useIdioma } from '@clover/ui-web';
import { Dialogo } from '@/locales/dialogo';
import { siglas } from '@/locales/f3/celular';
import { BarraCompra, EstadoCelular, Fila } from './celular-piezas';

export function PreguntasCelular<F extends string>({
  rifa,
  rifador,
  total,
  filtros,
  filtro,
  alFiltrar,
  lista,
  cargando,
  error,
  alReintentar,
  alReportar,
}: {
  rifa?: Rifa;
  rifador?: Rifador;
  total: number;
  filtros: { id: F; texto: string }[];
  filtro: F;
  alFiltrar: (f: F) => void;
  lista: Pregunta[];
  cargando: boolean;
  error: boolean;
  alReintentar: () => void;
  alReportar: (id: string) => void;
}) {
  const { t } = useIdioma();
  const [menu, setMenu] = useState<Pregunta | null>(null);
  if (error)
    return (
      <EstadoCelular error icono="alerta" titulo="No pudimos cargar esto" texto="Revisa tu conexión e inténtalo de nuevo.">
        <button type="button" className="cl-btn" onClick={alReintentar}>
          {t('Reintentar')}
        </button>
      </EstadoCelular>
    );
  return (
    <div className="ca-preguntas">
      <div>
        <h1>{t(rifa ? `${total} ${total === 1 ? 'pregunta' : 'preguntas'}` : 'Preguntas')}</h1>
        <p>{rifa ? t(rifa.nombre) : '\u00a0'}</p>
      </div>
      <div className="cl-chips ca-chips" role="group" aria-label={t('Filtrar preguntas')}>
        {filtros.map((f) => (
          <Chip key={f.id} seleccionado={filtro === f.id} alPresionar={() => alFiltrar(f.id)}>
            {t(f.texto)}
          </Chip>
        ))}
      </div>
      <p className="ca-nota">{t('Las ve todo el mundo. No escribas teléfonos, correos ni enlaces de pago: los ocultamos.')}</p>
      {cargando ? (
        <div className="ca-preguntas__lista" role="status" aria-label={t('Cargando preguntas')}>
          {[0, 1, 2].map((i) => (
            <span key={i} className="cl-esqueleto" style={{ height: 140 }} />
          ))}
        </div>
      ) : lista.length === 0 ? (
        filtro === 'sin_responder' ? (
          <EstadoCelular nivel={2} icono="check-circulo" titulo="Todo está respondido" texto="Si te queda una duda, pregunta." />
        ) : filtro === 'respondidas' ? (
          <EstadoCelular nivel={2} icono="preguntar" titulo="Todavía no hay respuestas" texto="Aquí verás lo que conteste el rifador." />
        ) : (
          <EstadoCelular nivel={2} icono="preguntar" titulo="Todavía no hay preguntas" texto="Pregunta lo que necesites saber del premio, la entrega o el sorteo. El rifador responde aquí, a la vista de todos." />
        )
      ) : (
        <div className="ca-preguntas__lista">
          {lista.map((p) =>
            p.oculta ? (
              <p key={p.id} className="ca-tarjeta ca-tarjeta--gris">
                {t('Ocultamos esta pregunta porque incumplía las reglas.')}
              </p>
            ) : (
              <article key={p.id} className="ca-tarjeta ca-duda" aria-label={t(`Pregunta de ${p.alias}`)}>
                <div className="ca-duda__cabeza">
                  <Link href={`/compradores/${encodeURIComponent(p.alias)}`}>
                    <Avatar nombre={p.alias} iniciales={siglas(p.alias)} {...(p.foto ? { imagen: p.foto } : {})} tamano={32} decorativo />
                    <span>
                      <b>{p.alias}</b> · <time dateTime={p.fecha}>{t(fecha(p.fecha))}</time>
                    </span>
                  </Link>
                  <BotonIcono icono="mas-opciones" etiqueta={t(`Más opciones de la pregunta de ${p.alias}`)} onClick={() => setMenu(p)} />
                </div>
                <h2>{p.texto}</h2>
                {p.respuesta ? (
                  <div className="ca-duda__respuesta">
                    <div>
                      <Avatar nombre={rifador?.nombre ?? ''} iniciales={rifador?.iniciales} {...((rifador?.foto ?? p.respuesta.foto) ? { imagen: rifador?.foto ?? p.respuesta.foto } : {})} tamano={32} rifador decorativo />
                      {rifador?.verificado && <InsigniaVerificado tamano={16} />}
                      <span>
                        {rifador && (
                          <Link href={`/rifadores/${rifador.id}`}>
                            <b>{t(rifador.nombre)}</b>
                          </Link>
                        )}{' '}
                        · <time dateTime={p.respuesta.fecha}>{t(fecha(p.respuesta.fecha))}</time>
                      </span>
                      {p.respuesta.automatica && <Etiqueta tono="neutra" icono="automatica">{t('Automática')}</Etiqueta>}
                    </div>
                    <p>{p.respuesta.texto}</p>
                    {p.respuesta.automatica && <p className="ca-nota">{t('La escribió el sistema con los datos de la rifa.')}</p>}
                  </div>
                ) : (
                  <p className="ca-nota">{t('Sin respuesta todavía')}</p>
                )}
              </article>
            ),
          )}
        </div>
      )}
      <Dialogo abierto={menu !== null} alCerrar={() => setMenu(null)} titulo={t('Pregunta')}>
        <ul className="ca-filas">
          <Fila
            icono="reportar"
            titulo="Reportar pregunta"
            alTocar={() => {
              const id = menu?.id;
              setMenu(null);
              if (id) alReportar(id);
            }}
          />
        </ul>
      </Dialogo>
    </div>
  );
}

/** La barra con «Hacer una pregunta» y la hoja para escribirla. Sin ventas, dice por qué ya no se puede. */
export function PreguntarCelular({
  cerrada,
  abierto,
  alAbrir,
  alCerrar,
  texto,
  alEscribir,
  maximo,
  alias,
  conDatos,
  listo,
  publicando,
  error,
  alPublicar,
}: {
  cerrada: boolean;
  abierto: boolean;
  alAbrir: () => void;
  alCerrar: () => void;
  texto: string;
  alEscribir: (texto: string) => void;
  maximo: number;
  alias: string;
  conDatos: boolean;
  listo: boolean;
  publicando: boolean;
  error: boolean;
  alPublicar: () => void;
}) {
  const { t } = useIdioma();
  if (cerrada) return <p className="ca-pie-fijo cl-vidrio cl-vidrio--claro">{t('Las preguntas se cerraron con las ventas.')}</p>;
  return (
    <>
      <BarraCompra etiqueta="Preguntar" className="ca-dock-uno">
        <button type="button" className="cl-btn cl-btn--bloque" onClick={alAbrir}>
          <Icono nombre="preguntar" tamano={20} />
          {t('Hacer una pregunta')}
        </button>
      </BarraCompra>
      <Dialogo
        abierto={abierto}
        alCerrar={() => {
          if (!publicando) alCerrar();
        }}
        titulo={t('Haz tu pregunta')}
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--texto" disabled={publicando} onClick={alCerrar}>
              {t('Cancelar')}
            </button>
            <button type="button" className="cl-btn" disabled={!listo} aria-busy={publicando || undefined} onClick={alPublicar}>
              {t(publicando ? 'Publicando…' : 'Preguntar')}
            </button>
          </>
        }
      >
        <div data-escribir className="ca-pregunta">
          <Campo etiqueta={t('Tu pregunta')} {...(conDatos ? { error: t('Quita el teléfono, correo o enlace para publicar. Aquí no se comparten datos de contacto ni de pago.') } : {})}>
            <AreaTexto filas={4} maxLength={maximo} valor={texto} alCambiar={alEscribir} placeholder={t('Sobre el premio, la entrega o el sorteo')} deshabilitado={publicando} />
          </Campo>
          <small className="ca-contador">
            {texto.length}/{maximo}
          </small>
        </div>
        <p className="ca-nota">{t(`Se publica con tu alias, ${alias}.`)}</p>
        {error && <Aviso tono="alerta">{t('No pudimos publicar tu pregunta. Intenta de nuevo.')}</Aviso>}
      </Dialogo>
    </>
  );
}
