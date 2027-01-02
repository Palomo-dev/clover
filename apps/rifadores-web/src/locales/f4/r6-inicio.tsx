'use client';

/**
 * R6 · Inicio: cuánto vendiste hoy, el siguiente paso, las rifas activas, los pendientes y el cupo del mes.
 * Los datos y el orden de lo que hay por hacer están en `inicio-datos.ts`.
 *
 * Para verla: `?estado=` nuevo · sin-cupo · sin-ventas · varias · verificar · verificacion-en-revision ·
 * verificacion-rechazada · avisos (el permiso de notificaciones, en celular) · sin-red · error (fallaron las ventas) · error-total · cargando.
 */
import Link from 'next/link';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { diasEntre, disponiblesDe, formatearCantidad, formatearFecha, formatearPesos, loteria, type Cupo, type Rifa } from '@clover/datos-rifadores';
import { anchoAvance, Avatar, Bloque, Boton, ElementoLista, Etiqueta, Icono, Lista, porcentaje, SelloGarantias, TextoApp, textoPorcentaje, useIdioma } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { AvisoSinRed, Cargando, Esqueleto, EstadoErrorCarga, letrasDe, MiniaturaPremio, useCelular, useUltimos } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { fechaConDia } from './comun';
import { EnlaceAlta, PedirAvisos } from './piezas-alta';
import { inicioEnCelular, leerInicio, type Paso, type RifaEnVenta, type Tarea, type VistaInicio } from './inicio-datos';
import { rutaDeRifa } from './rutas';
import { PortadaPremio } from '@/locales/kit/miniatura';

export { nombreCorto } from './inicio-datos';

const boletos = (n: number) => `${formatearCantidad(n)} ${n === 1 ? 'boleto' : 'boletos'}`;

function Seccion({ titulo, accion, className, children }: { titulo: string; accion?: ReactNode; className?: string; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <section aria-label={t(titulo)} className={className}>
      <div className="rw-ini-cabeza">
        <h2>{t(titulo)}</h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

function Tareas({ titulo, tareas }: { titulo?: string; tareas: Tarea[] }) {
  const lista = (
    <Lista sinLineaFinal className="rw-ini-lista">
      {tareas.map((t) => (
        <ElementoLista key={t.titulo + (t.detalle ?? '')} icono={t.icono} titulo={t.titulo} {...(t.detalle ? { detalle: t.detalle } : {})} href={t.ruta} comoEnlace={Link} />
      ))}
    </Lista>
  );
  return titulo ? (
    <Seccion titulo={titulo}>{lista}</Seccion>
  ) : (
    <section aria-label="Mientras tanto">{lista}</section>
  );
}

function VentasHoy({ d }: { d: VistaInicio & { ventasHoy: { boletos: number; recaudo: number } } }) {
  const v = d.ventasHoy;
  const mayor = Math.max(1, ...d.dias.map((x) => x.boletos));
  const conDias = d.dias.length > 1;
  const { t } = useIdioma();
  return (
    <Bloque tono="pino" className="rw-hoy" aria-label="Ventas de hoy">
      <div className="rw-hoy__cifra">
        <p className="rw-hoy__rotulo">
          {t('Hoy vendiste')} <span>
            <i aria-hidden>· </i>
            <span className="cl-solo-lector">Datos de las </span>
            {t(d.hora)}
          </span>
        </p>
        <p className="rw-hoy__valor" style={letrasDe(t(formatearPesos(v.recaudo)))}>{t(formatearPesos(v.recaudo))}</p>
        <p className="rw-hoy__apoyo">{v.boletos === 0 ? t('Hoy aún no hay ventas') : <><span>{t(boletos(v.boletos))}</span> {t('en todas tus rifas en venta')}</>}</p>
      </div>
      {conDias && (
        <div className="rw-hoy__dias" role="img" aria-label={`Boletos vendidos por día: ${d.dias.map((x) => `${x.dia} ${x.boletos}`).join(', ')}`}>
          {d.dias.map((x) => (
            <span key={x.dia} className={x.dia === 'Hoy' ? 'is-hoy' : undefined}>
              <b>{formatearCantidad(x.boletos)}</b>
              <i style={{ '--alto': x.boletos / mayor } as CSSProperties} />
              <small>{t(x.dia)}</small>
            </span>
          ))}
        </div>
      )}
    </Bloque>
  );
}

function SiguientePaso({ paso }: { paso: Paso }) {
  const { t } = useIdioma();
  return (
    <section className="rw-paso" aria-label={t('Tu siguiente paso')}>
      <p className="rw-paso__rotulo">{t('Tu siguiente paso')}</p>
      <div className="rw-paso__que">
        <span className="rw-paso__icono">
          <Icono nombre={paso.icono} tamano={24} />
        </span>
        <div>
          <h2>{t(paso.titulo)}</h2>
          {paso.detalle && <p>{t(paso.detalle)}</p>}
        </div>
      </div>
      <Boton bloque variante={paso.avanza ? 'compra' : 'principal'} href={paso.ruta} comoEnlace={Link}>
        {paso.boton}
      </Boton>
    </section>
  );
}

function TarjetaCupo({ titulo, texto, boton, ruta }: { titulo: string; texto: string; boton: string; ruta: string }) {
  return (
    <div className="rw-cupo">
      <div>
        <h3><TextoApp>{titulo}</TextoApp></h3>
        <p><TextoApp>{texto}</TextoApp></p>
      </div>
      <Boton variante="secundario" href={ruta} comoEnlace={Link}>
        {boton}
      </Boton>
    </div>
  );
}

function textosCupo(cupo: Cupo, mes: string): { titulo: string; texto: string } {
  if (cupo.restantes === 0) {
    return {
      titulo: `Ya creaste ${cupo.usadas} ${cupo.usadas === 1 ? 'rifa' : 'rifas'} en ${mes}`,
      texto: cupo.proximaFecha ? `Podrás crear otra desde el ${formatearFecha(cupo.proximaFecha)}.` : 'Podrás crear otra el mes que viene.',
    };
  }
  const n = cupo.restantes;
  return {
    titulo: cupo.usadas === 0 ? `Puedes crear ${n} ${n === 1 ? 'rifa' : 'rifas'} en ${mes}` : n === 1 ? `Te queda 1 rifa en ${mes}` : `Te quedan ${n} rifas en ${mes}`,
    texto: 'Cuentan por el mes en que las envías a revisión.',
  };
}

const comoSortea = (rifa: Rifa) => (rifa.tipoSorteo === 'aleatorio' ? 'Número al azar en vivo' : loteria(rifa.loteria).nombre);

/** La portada en la app mide esto: así las hojas del fondo quedan del mismo tamaño. */
const AREA_APP = { ancho: 350, alto: 168 };

/** «Faltan 46 días · 23:00». */
function faltan(rifa: Rifa, hoy: string): string {
  const n = diasEntre(hoy, rifa.fechaSorteo);
  return n > 1 ? `Faltan ${n} días` : n === 1 ? 'Falta 1 día' : 'Se sortea hoy';
}

function TarjetaViva({ dato, hoy, varias, celular = false }: { dato: RifaEnVenta; hoy: string; varias: boolean; celular?: boolean }) {
  const { rifa } = dato;
  const { t } = useIdioma();
  return (
    <Link className="rw-viva" href={rutaDeRifa(rifa)}>
      <PortadaPremio className="rw-viva__foto" premio={rifa.premio} {...(celular ? { areaPatron: AREA_APP } : {})} />
      <div className="rw-viva__cuerpo">
        <p className="rw-viva__sellos">
          <Etiqueta tono="activa">{rifa.estado}</Etiqueta>
          <SelloGarantias nivel={rifa.autorizacion ? 'cinco' : 'verificada'} {...(rifa.autorizacion ? { resolucion: rifa.autorizacion } : {})} />
        </p>
        <h3>{rifa.titulo}</h3>
        <p className="rw-viva__sorteo">
          {t(`Sortea el ${formatearFecha(rifa.fechaSorteo)} · ${celular && rifa.tipoSorteo === 'aleatorio' ? `En vivo, ${rifa.horaSorteo}` : comoSortea(rifa)}`)}
          {celular ? null : (
            <>
              <br />
              {t(`${faltan(rifa, hoy)} · ${rifa.horaSorteo}`)}
            </>
          )}
        </p>
        <p className="rw-viva__plata">
          <b>{t(formatearPesos(rifa.vendidos * rifa.precio))}</b>
          <span>{t(textoPorcentaje(rifa.vendidos, rifa.boletos))}</span>
        </p>
        <div className="cl-progreso">
          <div className="cl-progreso__barra" role="progressbar" aria-valuenow={porcentaje(rifa.vendidos, rifa.boletos)} aria-valuemin={0} aria-valuemax={100} aria-label={`Boletos vendidos de ${rifa.titulo}`}>
            <span style={{ '--valor': `${anchoAvance(rifa.vendidos, rifa.boletos)}%` } as CSSProperties} />
          </div>
        </div>
        <p className="rw-viva__boletos">
          <span>
            {t(`${formatearCantidad(rifa.vendidos)} de ${formatearCantidad(rifa.boletos)} vendidos`)}
          </span>
          <span>{t(`${formatearCantidad(disponiblesDe(rifa))} disponibles`)}</span>
        </p>
        {varias && <p className="rw-viva__hoy">{t(`Hoy: ${dato.hoy ? `${boletos(dato.hoy.boletos)} · ${formatearPesos(dato.hoy.recaudo)}` : '—'}`)}</p>}
      </div>
    </Link>
  );
}

const DETALLE_CURSO: Partial<Record<Rifa['estado'], (r: Rifa) => string>> = {
  'Ventas cerradas': (r) => `Ventas cerradas, sortea el ${formatearFecha(r.fechaSorteo)} a las ${r.horaSorteo}`,
  Sorteada: () => 'Sorteada, coordina la entrega',
  'Ganador no vendido': () => 'Nadie tenía ese boleto, se sortea de nuevo',
  'Premio entregado': () => 'Premio entregado, sigue tu liquidación',
  Autorizada: () => 'Aprobada, ya la puedes publicar',
  Aprobada: () => 'Aprobada, ya la puedes publicar',
};

function FilaEnCurso({ rifa }: { rifa: Rifa }) {
  const detalle = DETALLE_CURSO[rifa.estado]?.(rifa) ?? `${rifa.estado}, enviada el ${formatearFecha(rifa.enviada ?? rifa.creada)}`;
  return (
    <Link className="cl-lista__fila rw-ini-rifa" href={rutaDeRifa(rifa)}>
      <MiniaturaPremio premio={rifa.premio} tono={rifa.estado === 'Sorteada' ? 'tinta' : rifa.estado === 'Con observaciones' || rifa.estado === 'Autorizada' || rifa.estado === 'Aprobada' ? 'menta' : rifa.estado === 'Premio entregado' ? 'trebol' : 'pino'} />
      <span className="cl-lista__texto">
        {rifa.titulo} <small><TextoApp>{detalle}</TextoApp></small>
      </span>
      <Icono nombre="adelante" tamano={20} />
    </Link>
  );
}

function VentasFallaron({ recargar }: { recargar: () => void }) {
  const { t } = useIdioma();
  return (
    <section className="rw-tarjeta rw-ini-fallo" aria-label="Ventas de hoy">
      <Icono nombre="alerta" tamano={24} />
      <div role="alert">
        <h2>{t('No pudimos cargar tus ventas de hoy')}</h2>
        <p>{t('Lo demás sí está al día.')}</p>
      </div>
      <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={recargar}>
        {t('Reintentar')}
      </button>
    </section>
  );
}

const YA_OFRECIDOS = 'clover-avisos-inicio';

/** Se ofrece una vez, y solo si el navegador aún no ha preguntado. Sin almacenamiento se vuelve a ofrecer. */
function faltaOfrecerAvisos(): boolean {
  if (typeof Notification === 'undefined' || Notification.permission !== 'default') return false;
  try {
    return window.localStorage.getItem(YA_OFRECIDOS) === null;
  } catch {
    return true;
  }
}

/** «Entérate de cada venta»: activa los avisos del navegador. */
function OfrecerAvisos({ variante }: { variante: string | null }) {
  const { t } = useIdioma();
  const [ofrecer, setOfrecer] = useState(() => !variante && faltaOfrecerAvisos());
  const [pidiendo, setPidiendo] = useState(variante === 'avisos');
  const cerrar = () => {
    setPidiendo(false);
    setOfrecer(false);
    try {
      window.localStorage.setItem(YA_OFRECIDOS, '1');
    } catch {
      // Sin almacenamiento no se recuerda; se vuelve a ofrecer en la próxima visita.
    }
  };
  const seguir = async () => {
    try {
      await Notification.requestPermission();
    } catch {
      // El navegador no deja preguntar: se puede activar después en Notificaciones.
    }
    cerrar();
  };
  return (
    <>
      {ofrecer ? (
        <Lista sinLineaFinal className="rw-ini-lista rw-ini-avisos">
          <ElementoLista
            icono="notificaciones"
            titulo="Entérate de cada venta"
            detalle="Ventas, preguntas y sorteos"
            final={
              <span className="rw-ini-avisos__acciones">
                <EnlaceAlta alPresionar={() => setPidiendo(true)} etiqueta={t('Activar las notificaciones')}>
                  {t('Activar')}
                </EnlaceAlta>
                <button type="button" className="cl-btn-icono" onClick={cerrar} aria-label={t('Ahora no')}>
                  <Icono nombre="cerrar" tamano={24} />
                </button>
              </span>
            }
          />
        </Lista>
      ) : null}
      <PedirAvisos abierto={pidiendo} alSeguir={() => void seguir()} alCerrar={cerrar} />
    </>
  );
}

/** Inicio en celular: el orden, los textos y los grupos de la app. */
function ContenidoCelular({ d, viejo, variante, recargar }: { d: VistaInicio; viejo: boolean; variante: string | null; recargar: () => void }) {
  const { t } = useIdioma();
  const { paso, pendientes } = inicioEnCelular(d);
  const lleno = d.cupo.restantes === 0;
  const cupo = <TarjetaCupo {...textosCupo(d.cupo, d.mes)} boton={d.sinRifas ? 'Ver reglas' : lleno ? 'Preparar borrador' : 'Crear rifa'} ruta={d.sinRifas ? '/reglas' : '/crear/premio'} />;
  return (
    <div className="rw-ini-app">
      <div className="rw-ini-app__grupo">
        {viejo ? <AvisoSinRed hora={d.hora} alReintentar={recargar} texto="Son los datos de las" /> : null}
        {d.sinRifas ? null : !d.ventasHoy ? (
          <VentasFallaron recargar={recargar} />
        ) : d.enVenta.length > 0 || d.ventasHoy.boletos > 0 ? (
          <VentasHoy d={{ ...d, ventasHoy: d.ventasHoy }} />
        ) : null}
        {paso ? <SiguientePaso paso={paso} /> : null}
        {d.verif === 'pendiente' || d.verif === 'en-revision' ? (
          d.sinRifas ? (
            <Bloque tono="menta" className="rw-ini-nota">
              <h2>{t(d.verif === 'pendiente' ? 'Sin verificar no puedes enviar rifas' : 'Mientras tanto, adelanta tu rifa')}</h2>
              <p>{t(d.verif === 'pendiente' ? 'Sí puedes preparar el borrador y completar tu perfil.' : 'La envías a revisión cuando aprobemos tu identidad.')}</p>
            </Bloque>
          ) : null
        ) : d.sinRifas && !d.verif ? (
          <Bloque tono="menta" className="rw-primera" aria-label="Aún no tienes rifas">
            <div>
              <h2>{t('Todo listo para tu primera rifa')}</h2>
              <p>{t('Ten a mano la factura, el serial y buenas fotos del premio.')}</p>
              <Boton variante="compra" href="/crear/premio" comoEnlace={Link}>
                Crear mi primera rifa
              </Boton>
            </div>
          </Bloque>
        ) : null}
        <OfrecerAvisos variante={variante} />
        {lleno && !d.sinRifas ? cupo : null}
      </div>
      {d.sinRifas ? (
        <div className="rw-ini-app__grupo">
          <Tareas titulo={d.verif ? 'Avanza en esto' : 'Mientras tanto'} tareas={pendientes} />
          {d.verif ? null : cupo}
        </div>
      ) : (
        <>
          <Seccion
            titulo="Rifas activas"
            accion={
              <Link className="cl-enlace" href="/rifas" aria-label={t('Ver todas mis rifas')}>
                {t('Ver todas')}
              </Link>
            }
          >
            <div className="rw-ini-app__grupo">
              {d.enVenta.map((x) => (
                <TarjetaViva key={x.rifa.id} dato={x} hoy={d.hoy} varias={false} celular />
              ))}
              {d.enCurso.length > 0 && (
                <Lista sinLineaFinal className="rw-ini-lista">
                  {d.enCurso.map((r) => (
                    <FilaEnCurso key={r.id} rifa={r} />
                  ))}
                </Lista>
              )}
              {d.enVenta.length + d.enCurso.length === 0 && <p className="rw-ini-vacio">{t('Ahora no tienes rifas en venta.')}</p>}
            </div>
          </Seccion>
          {pendientes.length > 0 || !lleno ? (
            <div className="rw-ini-app__grupo">
              {pendientes.length > 0 ? <Tareas titulo="Pendientes" tareas={pendientes} /> : null}
              {lleno ? null : cupo}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function Contenido({ d, viejo, recargar }: { d: VistaInicio; viejo: boolean; recargar: () => void }) {
  const { t } = useIdioma();
  const lleno = d.cupo.restantes === 0;
  const textos = textosCupo(d.cupo, d.mes);
  const red = viejo && <AvisoSinRed hora={d.hora} alReintentar={recargar} />;

  if (d.sinRifas && d.verif && d.paso) {
    return (
      <>
        {red}
        <div className="rw-ini-dos rw-ini-dos--verif">
          <div className="rw-ini-pila">
            <SiguientePaso paso={d.paso} />
            {d.verif !== 'rechazada' && (
              <Bloque tono="menta" className="rw-ini-nota">
                <h2>{t(d.verif === 'pendiente' ? 'Sin verificar no puedes enviar rifas' : 'Mientras tanto, adelanta tu rifa')}</h2>
                <p>{t(d.verif === 'pendiente' ? 'Sí puedes preparar el borrador y completar tu perfil.' : 'La envías a revisión cuando aprobemos tu identidad.')}</p>
              </Bloque>
            )}
          </div>
          <Tareas titulo="Avanza en esto" tareas={d.pendientes} />
        </div>
      </>
    );
  }

  if (d.sinRifas) {
    return (
      <>
        {red}
        <div className="rw-ini-dos rw-ini-dos--alto">
          <Bloque tono="menta" className="rw-primera" aria-label="Aún no tienes rifas">
            <div>
              <h2>{t('Todo listo para tu primera rifa')}</h2>
              <p>{t('Ten a mano la factura, el serial y buenas fotos del premio.')}</p>
              <Boton variante="compra" href="/crear/premio" comoEnlace={Link}>
                Crear mi primera rifa
              </Boton>
            </div>
            <span className="rw-primera__icono" aria-hidden>
              <Icono nombre="premio" tamano={48} />
            </span>
          </Bloque>
          <Tareas tareas={d.pendientes} />
        </div>
        <section aria-label="Tu cupo" className="rw-ini-suelto">
          <TarjetaCupo {...textos} boton="Ver reglas" ruta="/reglas" />
        </section>
      </>
    );
  }

  const cupo = (
    <Seccion titulo="Tu cupo" className={lleno ? 'rw-ini-solo-grande' : undefined}>
      {lleno ? (
        <TarjetaCupo titulo={`Sin cupo en ${d.mes}`} texto={d.cupo.proximaFecha ? `Se renueva el ${formatearFecha(d.cupo.proximaFecha)}.` : 'Se renueva el mes que viene.'} boton="Ver reglas" ruta="/reglas" />
      ) : (
        <TarjetaCupo {...textos} boton="Crear rifa" ruta="/crear/premio" />
      )}
    </Seccion>
  );
  const conPendientes = d.pendientes.length > 0;
  const varias = d.enVenta.length > 1;
  const ultima = d.compras[0];
  return (
    <>
      {red}
      <div className="rw-ini-tope">
        {lleno && (
          <section aria-label="Cupo del mes" className="rw-ini-lleno">
            <TarjetaCupo {...textos} boton="Preparar borrador" ruta="/crear/premio" />
          </section>
        )}
        <div className="rw-ini-dos rw-ini-dos--alto">
          {d.ventasHoy ? (
            <VentasHoy d={{ ...d, ventasHoy: d.ventasHoy }} />
          ) : (
            <VentasFallaron recargar={recargar} />
          )}
          {d.paso && <SiguientePaso paso={d.paso} />}
        </div>
      </div>
      <div className="rw-ini-dos">
        <Seccion
          titulo="Rifas activas"
          accion={
            <Link className="cl-enlace" href="/rifas" aria-label={t('Ver todas mis rifas')}>
              {t('Ver todas')}
            </Link>
          }
        >
          <div className="rw-ini-pila">
            {d.enVenta.map((x) => (
              <TarjetaViva key={x.rifa.id} dato={x} hoy={d.hoy} varias={varias} />
            ))}
            {d.enCurso.length > 0 && (
              <Lista sinLineaFinal className="rw-ini-lista">
                {d.enCurso.map((r) => (
                  <FilaEnCurso key={r.id} rifa={r} />
                ))}
              </Lista>
            )}
            {d.enVenta.length === 0 && <p className="rw-ini-vacio">{t('Ahora no tienes rifas en venta.')}</p>}
          </div>
        </Seccion>
        {conPendientes ? <Tareas titulo="Pendientes" tareas={d.pendientes} /> : cupo}
      </div>
      {(ultima || conPendientes) && (
        <div className="rw-ini-dos">
          {ultima ? (
            <Seccion
              titulo="Últimas compras"
              className="rw-ini-solo-grande"
              accion={
                <Link className="cl-enlace" href={`/rifas/${ultima.rifa.id}`}>
                  {t('Ver compradores')}
                </Link>
              }
            >
              <Lista sinLineaFinal className="rw-ini-lista">
                {d.compras.map(({ venta, rifa, cuando }) => (
                  <div className="cl-lista__fila" key={venta.id}>
                    <Avatar nombre={venta.comprador.alias} {...(venta.comprador.foto ? { imagen: venta.comprador.foto } : {})} decorativo iniciales={venta.comprador.alias.charAt(0).toUpperCase()} />
                    <span className="cl-lista__texto">
                      {venta.comprador.alias} <small>{t(varias ? `${cuando} · ${rifa.titulo}` : cuando)}</small>
                    </span>
                    <span className="cl-lista__dato">{t(boletos(venta.boletos.length))}</span>
                  </div>
                ))}
              </Lista>
            </Seccion>
          ) : (
            cupo
          )}
          {ultima && conPendientes && cupo}
        </div>
      )}
    </>
  );
}

function Esqueletos({ celular }: { celular: boolean }) {
  if (celular)
    return (
      <Cargando etiqueta="Cargando tu inicio">
        <div className="rw-ini-app-esq">
          <Esqueleto forma="bloque" ancho="80%" alto={30} />
          <Esqueleto forma="bloque" ancho="40%" alto={14} />
          <span className="cl-esqueleto rw-ini-esq__caja" />
          <Esqueleto forma="bloque" ancho="45%" alto={24} />
          {[0, 1].map((i) => (
            <div key={i}>
              <span className="cl-esqueleto" />
              <p>
                <Esqueleto forma="bloque" ancho="80%" alto={16} />
                <Esqueleto forma="bloque" ancho="50%" alto={12} />
              </p>
            </div>
          ))}
        </div>
      </Cargando>
    );
  return (
    <Cargando etiqueta="Cargando tu inicio">
      <div className="rw-ini-esq">
        <Esqueleto forma="bloque" ancho="46%" alto={46} />
        <Esqueleto forma="bloque" ancho="22%" alto={18} />
      </div>
      <div className="rw-ini-dos rw-ini-dos--alto">
        <span className="cl-esqueleto rw-ini-esq__caja" />
        <span className="cl-esqueleto rw-ini-esq__caja" />
      </div>
      <div className="rw-ini-dos">
        <div className="rw-ini-esq">
          <Esqueleto forma="bloque" ancho="30%" alto={26} />
          <span className="cl-esqueleto rw-ini-esq__caja rw-ini-esq__caja--alta" />
        </div>
        <div className="rw-ini-esq">
          <Esqueleto forma="bloque" ancho="50%" alto={26} />
          <span className="cl-esqueleto rw-ini-esq__caja rw-ini-esq__caja--alta" />
        </div>
      </div>
    </Cargando>
  );
}

export function Inicio() {
  const variante = useVariante();
  const celular = useCelular();
  const { idioma, t } = useIdioma();
  /** «Miércoles 23/12/2026»; en otros idiomas, «Wednesday, Dec 23, 2026». */
  const conDia = (f: string) => (idioma === 'es' ? fechaConDia(f) : fechaConDia(f).split(' ').map(t).join(', '));
  const carga = useDatos((r) => (variante === 'error-total' ? Promise.reject(new Error('Sin respuesta')) : leerInicio(r, variante)), [variante]);
  const { datos, viejo } = useUltimos(carga);
  const d = variante === 'cargando' ? null : datos;
  const deVariante = d && (d.verif || variante === 'nuevo' || variante === 'sin-cupo');
  return (
    <Marco
      activo="inicio"
      {...(d ? { titulo: `Hola, ${d.nombre}`, apoyo: conDia(d.hoy) } : {})}
      claseContenido="rw-inicio"
      avisos
      {...(d && deVariante
        ? {
            menu: {
              ...(variante !== 'sin-cupo' ? { mensajes: 0, preguntas: 0 } : {}),
              cupo: { mes: d.mes, usadas: d.cupo.usadas, maximo: d.cupo.maximo, ...(d.cupo.proximaFecha ? { proximaFecha: d.cupo.proximaFecha } : {}) },
            },
          }
        : {})}
    >
      {d && celular ? <ContenidoCelular key={variante ?? ''} d={d} variante={variante} viejo={viejo || variante === 'sin-red'} recargar={carga.recargar} /> : d ? <Contenido d={d} viejo={viejo || variante === 'sin-red'} recargar={carga.recargar} /> : carga.estado === 'error' ? <EstadoErrorCarga titulo="No pudimos cargar tu inicio" alReintentar={carga.recargar} /> : <Esqueletos celular={celular} />}
    </Marco>
  );
}
