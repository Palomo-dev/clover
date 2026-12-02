'use client';

/**
 * R13 · Estado de la revisión. Mesas: R13-1440 (con observaciones), R13-1440-autorizada,
 * R13-390, R13-390-autorizada. La línea de tiempo sale de `rifa.linea`; `?estado=autorizada` corta
 * en «Autorizada». Sin parámetro se ve el estado real o, si la rifa ya está en venta, «Con observaciones».
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  calcularAdelanto,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria as datosLoteria,
  type ReglasRifa,
  type Rifa,
} from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo, PanelDerecho } from '@/locales/dialogo';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { PanelAsistente } from '@/locales/panel-asistente';
import { useVariante } from '@/locales/variante';
import { Aviso, useAvisoBreve } from './asistente-pasos';
import { M, reglaCierre, textoCierre } from './comun';
import { construirLinea, corteDe, type PasoLinea } from './linea';
import { InsigniaVerificado } from '@clover/ui-web';

function Chip({ estado }: { estado: PasoLinea['estado'] }) {
  if (estado === 'Con observaciones')
    return (
      <span className="cl-etiqueta cl-etiqueta--alerta">
        <Icono nombre="alerta" tamano={16} />
        Con observaciones
      </span>
    );
  if (estado === 'Autorizada')
    return (
      <span className="cl-etiqueta cl-etiqueta--exito">
        <Icono nombre="verificado" tamano={16} />
        Autorizada
      </span>
    );
  return (
    <span className="cl-etiqueta cl-etiqueta--pendiente">
      <Icono nombre="reloj" tamano={16} />
      {estado}
    </span>
  );
}

function Linea({ pasos, detalle }: { pasos: PasoLinea[]; detalle?: ReactNode }) {
  return (
    <ol className="w5-tl" aria-label="Línea de tiempo de la revisión">
      {pasos.map((p, i) => {
        const sig = pasos[i + 1];
        const punteado = p.tipo === 'actual' || (sig && sig.tipo === 'pendiente');
        return (
          <li key={`${p.titulo}-${i}`} className={`w5-tl__paso is-${p.tipo}${punteado ? ' c-punteado' : ''}`} {...(p.tipo === 'actual' ? { 'aria-current': 'step' as const } : {})}>
            <span className="w5-tl__marca">
              <i>{p.tipo === 'hecho' ? <Icono nombre="check" /> : p.tipo === 'desvio' ? <Icono nombre="alerta" /> : null}</i>
            </span>
            <div>
              <p className="w5-tl__titulo">
                {p.titulo}
                {p.tipo === 'actual' ? <span className="w5-ahora">Ahora</span> : null}
                <span className="cl-oculto">{p.tipo === 'hecho' ? ' (hecho)' : p.tipo === 'pendiente' ? ' (pendiente)' : p.tipo === 'desvio' ? ' (resuelto)' : ' (paso actual)'}</span>
              </p>
              {p.nota ? <p className="w5-tl__nota">{p.nota}</p> : null}
            </div>
            {p.fecha ? <span className="w5-tl__fecha">{formatearFecha(p.fecha)}</span> : <span />}
            {p.tipo === 'actual' && detalle ? <div className="w5-tl__detalle">{detalle}</div> : null}
          </li>
        );
      })}
    </ol>
  );
}

function Sello({ rifa }: { rifa: Rifa }) {
  const filas: [ReactNode, string | undefined][] = [
    ['Rifador verificado', undefined],
    ['Premio verificado', undefined],
    [
      <>
        Autorizada · {(rifa.autorizacion ?? '').split(/(\d+)/).map((p, i) => (i % 2 === 1 ? <M key={i}>{p}</M> : p))}
      </>,
      undefined,
    ],
    ['Póliza vigente', rifa.poliza?.numero],
    ['Derechos pagados', rifa.comprobanteDerechos],
  ];
  return (
    <section className="w5-sello" aria-label="Así verán tu sello de garantías">
      <h3 className="w5-h4">Así verán tu sello de garantías</h3>
      {filas.map(([t, sub], i) => (
        <div key={i} className="w5-sello__fila">
          {t === 'Rifador verificado' ? <InsigniaVerificado tamano={20} decorativo /> : <Icono nombre="check-circulo" tamano={20} />}
          <div>
            <p>{t}</p>
            {sub ? <p className="w5-pie w5-mono w5-gris">{sub.replace('N.º ', 'N.º ')}</p> : null}
          </div>
        </div>
      ))}
    </section>
  );
}

function Pago({ rifa, total, alVer }: { rifa: Rifa; total: number | null; alVer: () => void }) {
  return (
    <>
      <div className="w5-pago">
        <span className="cl-icono-caja">
          <Icono nombre="boleto" />
        </span>
        <div className="w5-pila-1">
          <p className="w5-fuerte">Tu pago</p>
          <p>
            Pagaste <M>{total !== null ? formatearPesos(total) : '—'}</M> el <M>{rifa.enviada ? formatearFecha(rifa.enviada) : ''}</M>
          </p>
          {rifa.comprobanteDerechos ? <p className="w5-pie w5-mono w5-gris">{rifa.comprobanteDerechos.replace('N.º ', 'N.º ')}</p> : null}
          <p>
            <button type="button" className="w5-enlace r5-enlace-boton" onClick={alVer}>
              Ver comprobante
            </button>
          </p>
        </div>
      </div>
      <p>
        <Link className="w5-enlace" href="/mensajes">
          ¿Dudas? Escribir a soporte
        </Link>
      </p>
    </>
  );
}

/** Tarjeta de detalle del paso actual (sin la acción: en 390 va en la barra fija). */
function Detalle({ actual, rifa, accion, chico }: { actual: PasoLinea; rifa: Rifa; accion?: ReactNode; chico?: boolean }) {
  const clase = `w5-detalle${chico ? ' w5-detalle--16' : ''}`;
  if (actual.estado === 'Con observaciones')
    return (
      <div className={clase}>
        <h3 className="w5-h4">Qué corregir</h3>
        <div className="w5-fila" style={{ gap: 12 }}>
          <span className="cl-icono-caja">
            <Icono nombre="factura" />
          </span>
          <p className="w5-fuerte">Factura de compra</p>
        </div>
        <p>No se lee: no se distinguen el número ni la fecha. Sube el PDF original, completo y legible.</p>
        <p className="w5-pie w5-gris">Lo demás está bien. No tienes que pagar de nuevo.</p>
        {accion}
      </div>
    );
  if (actual.estado === 'Autorizada')
    return (
      <div className={clase}>
        <p className="w5-mono" style={{ fontSize: 20, lineHeight: '25px' }}>
          {rifa.autorizacion}
        </p>
        <p>El operador autorizó tu rifa. Ya puedes publicarla.</p>
        <p>
          <a className="w5-enlace" href="#resolucion" onClick={(e) => e.preventDefault()}>
            Ver la resolución
          </a>
        </p>
        {accion}
      </div>
    );
  if (actual.estado === 'Radicada')
    return (
      <div className={clase}>
        <p>Clover radicó tu rifa ante el operador. Esperamos su respuesta.</p>
      </div>
    );
  const corregida = actual.estado === 'En revisión' && rifa.linea.some((h, i) => i > 0 && h.estado === 'En revisión');
  return (
    <div className={clase}>
      <p>{corregida ? 'Revisamos tu corrección. Te avisamos aquí y por correo.' : 'Revisamos el premio, las evidencias, la póliza y tu pago. Si falta algo, te avisamos aquí y por correo.'}</p>
    </div>
  );
}

export function R13Revision({ id }: { id: string }) {
  const variante = useVariante();
  const repo = useRepositorio();
  const router = useRouter();
  const datos = useDatos(async (r) => {
    const [rifa, reglas] = await Promise.all([r.obtenerRifa(id), r.obtenerReglas()]);
    return { rifa, reglas };
  }, [id]);
  const [ia, setIa] = useState(false);
  const [dialogo, setDialogo] = useState<'publicar' | 'comprobante' | 'vista' | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [aviso, setAviso] = useAvisoBreve();

  const rifa = datos.estado === 'listo' ? datos.datos.rifa : null;
  const reglas: ReglasRifa | null = datos.estado === 'listo' ? datos.datos.reglas : null;

  const titulo = rifa?.titulo ?? '';
  // A-01: el cierre de ventas lo da la rifa; si la API aún no lo trae, se dice la regla en palabras.
  const cierre = rifa ? textoCierre(rifa.cierreVentas) : null;
  const regla = reglas ? reglaCierre(reglas) : null;
  const pasos = rifa ? construirLinea(rifa.linea, corteDe(rifa.linea, rifa.estado, variante), cierre ?? undefined) : [];
  const actual = pasos.find((p) => p.tipo === 'actual');
  const total =
    rifa && reglas
      ? calcularAdelanto({ boletos: rifa.boletos, precio: rifa.precio, valorPremio: rifa.premio.valor, polizaPropia: rifa.poliza?.modo === 'propia', porcentajes: reglas.porcentajes }).total
      : null;

  const corregir = () => router.push(`/crear/evidencias?estado=correccion&rifa=${encodeURIComponent(id)}`);
  const publicar = async () => {
    setPublicando(true);
    try {
      await repo.publicarRifa(id);
      setDialogo(null);
      setAviso('Tu rifa está en venta.');
      setTimeout(() => router.push(`/rifas/${encodeURIComponent(id)}`), 1200);
    } catch {
      setAviso('No pudimos publicar la rifa. Intenta de nuevo.');
    } finally {
      setPublicando(false);
    }
  };

  const accion =
    actual?.estado === 'Con observaciones' ? (
      <button className="cl-btn cl-btn--bloque" type="button" onClick={corregir}>
        Corregir
      </button>
    ) : actual?.estado === 'Autorizada' ? (
      <>
        <button className="cl-btn cl-btn--bloque" type="button" onClick={() => setDialogo('publicar')}>
          Publicar rifa
        </button>
        <p style={{ textAlign: 'center' }}>
          <button type="button" className="w5-enlace r5-enlace-boton" onClick={() => setDialogo('vista')}>
            Ver cómo la verán los compradores
          </button>
        </p>
      </>
    ) : null;

  const cabRifa = rifa ? (
    <>
      <span className="w5-mini w5-mini--56">
        <Icono nombre="premio" />
      </span>
      <div>
        <h2 className={undefined}>{rifa.titulo}</h2>
        <p className="w5-pie w5-mono w5-gris">
          {formatearCantidad(rifa.boletos)} boletos · {formatearPesos(rifa.precio)} · Sorteo {formatearFecha(rifa.fechaSorteo)}
        </p>
      </div>
    </>
  ) : null;

  const capas = (
    <>
      <Aviso texto={aviso} />
      {dialogo === 'publicar' && rifa ? (
        <Dialogo etiqueta="¿Publicar la rifa?" alCerrar={() => setDialogo(null)} ancho={480}>
          <h2 className="w5-h3">¿Publicar la rifa?</h2>
          <p>Saldrá en Descubrir y en Rifas, y se abren las ventas.</p>
          <dl className="w5-dl w5-dl--una">
            <div>
              <dt>Cierre de ventas</dt>
              {cierre ? <dd className="w5-dato">{cierre}</dd> : <dd>{regla?.texto ?? '—'}</dd>}
            </div>
            <div>
              <dt>Sorteo</dt>
              <dd>
                <M>
                  {formatearFecha(rifa.fechaSorteo)} · {rifa.horaSorteo}
                </M>
                , {datosLoteria(rifa.loteria).nombre}
              </dd>
            </div>
            <div>
              <dt>Boletos</dt>
              <dd>
                <M>{formatearCantidad(rifa.boletos)}</M> a <M>{formatearPesos(rifa.precio)}</M>
              </dd>
            </div>
          </dl>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setDialogo(null)}>
              Todavía no
            </button>
            <button className="cl-btn" type="button" data-foco-inicial disabled={publicando} onClick={() => void publicar()}>
              {publicando ? 'Publicando…' : 'Publicar ahora'}
            </button>
          </div>
        </Dialogo>
      ) : null}
      {dialogo === 'comprobante' && rifa ? (
        <Dialogo etiqueta="Comprobante" alCerrar={() => setDialogo(null)} ancho={480}>
          <section className="w5-pila-3" aria-label="Comprobante">
            <p className="w5-fila-sep">
              <span className="w5-h4">{rifa.comprobanteDerechos ?? 'Comprobante'}</span>
              <Icono nombre="derechos-pagados" tamano={20} />
            </p>
            <hr className="w5-linea" />
            <div className="w5-fila-sep">
              <span className="w5-gris">Valor</span>
              <span className="w5-dato">{total !== null ? formatearPesos(total) : '—'}</span>
            </div>
            <div className="w5-fila-sep">
              <span className="w5-gris">Fecha</span>
              <span className="w5-dato">{rifa.enviada ? formatearFecha(rifa.enviada) : ''}</span>
            </div>
          </section>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" data-foco-inicial onClick={() => setDialogo(null)}>
              Cerrar
            </button>
          </div>
        </Dialogo>
      ) : null}
      {dialogo === 'vista' && rifa ? (
        <PanelDerecho etiqueta="Así la verán los compradores" alCerrar={() => setDialogo(null)}>
          <div className="r5-panel__cuerpo">
            <div className="w5-fila-sep">
              <h2 className="w5-h3">{rifa.titulo}</h2>
              <button className="cl-btn-icono" type="button" aria-label="Cerrar" onClick={() => setDialogo(null)}>
                <Icono nombre="cerrar" tamano={20} />
              </button>
            </div>
            <div className="w5-pdf" aria-hidden="true">
              <Icono nombre="premio" tamano={48} />
            </div>
            <p className="w5-mono">
              {formatearCantidad(rifa.boletos)} boletos · {formatearPesos(rifa.precio)}
            </p>
            <Sello rifa={rifa} />
            <p className="w5-pie w5-gris">Juega con responsabilidad · {reglas?.edadMinima ? `+${reglas.edadMinima} · ` : ''}Aplican condiciones</p>
          </div>
        </PanelDerecho>
      ) : null}
      {ia ? <PanelAsistente alCerrar={() => setIa(false)} /> : null}
    </>
  );

  return (
    <div className="r5-con-ia r5-revision">
      <MarcoEscritorio
        activo="rifas"
        sinContenido
        sinCabeceraEnMovil
        migas={`Mis rifas / ${titulo}`}
        titulo="Revisión"
        acciones={
          <button className="w5-btn-ia" type="button" aria-expanded={ia} onClick={() => setIa((v) => !v)}>
            <Icono nombre="asistente" tamano={20} />
            Asistente de Clover<small>Inteligencia artificial</small>
          </button>
        }
        capas={capas}
      >
        {datos.estado === 'cargando' ? (
          <main className="w-contenido">
            <Cargando />
          </main>
        ) : datos.estado === 'error' || !rifa || !actual ? (
          <main className="w-contenido">
            <ErrorCarga reintentar={datos.recargar} />
          </main>
        ) : (
          <>
            <main className="w-contenido r5-escritorio-solo">
              <div className="w-reticula">
                <section className="w5-tarjeta w5-rifa-cab w-c12" aria-label="Rifa">
                  {cabRifa}
                  <Chip estado={actual.estado} />
                </section>
                <div className="w-c7 w5-pila-5">
                  <Linea pasos={pasos} />
                  <hr className="w5-linea" />
                  <Pago rifa={rifa} total={total} alVer={() => setDialogo('comprobante')} />
                </div>
                <div className="w-c5 w5-pila-4">
                  <Detalle actual={actual} rifa={rifa} accion={accion} />
                  {actual.estado === 'Autorizada' ? <Sello rifa={rifa} /> : null}
                </div>
              </div>
            </main>
            <main className="w-movil__contenido r5-movil-solo r5-movil">
              <div className="w5-pila-2">
                <Link className="w5-fila w5-pie" href="/rifas" style={{ gap: 4, textDecoration: 'none', color: 'inherit' }}>
                  <Icono nombre="atras" tamano={16} />
                  Mis rifas
                </Link>
                <h1 className="cl-h2">Revisión</h1>
              </div>
              <section className="w5-pila-3" aria-label="Rifa">
                <div className="w5-fila r5-rifa-movil" style={{ gap: 12, alignItems: 'center' }}>
                  {cabRifa}
                </div>
                <span>
                  <Chip estado={actual.estado} />
                </span>
              </section>
              <Linea pasos={pasos} detalle={<Detalle actual={actual} rifa={rifa} chico />} />
              {actual.estado === 'Autorizada' ? <Sello rifa={rifa} /> : null}
              <hr className="w5-linea" />
              <Pago rifa={rifa} total={total} alVer={() => setDialogo('comprobante')} />
            </main>
            {actual.estado === 'Con observaciones' || actual.estado === 'Autorizada' ? (
              <div className="w5-barra-movil r5-movil-solo r5-barra-movil">
                {actual.estado === 'Con observaciones' ? (
                  <>
                    <p className="w5-pie w5-gris" style={{ textAlign: 'center' }}>
                      Puedes corregirla aquí, en tu computador o en la app.
                    </p>
                    <button className="cl-btn" type="button" onClick={corregir}>
                      Corregir
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="w5-enlace r5-enlace-boton" style={{ textAlign: 'center' }} onClick={() => setDialogo('vista')}>
                      Ver cómo la verán los compradores
                    </button>
                    <button className="cl-btn" type="button" onClick={() => setDialogo('publicar')}>
                      Publicar rifa
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </>
        )}
      </MarcoEscritorio>
    </div>
  );
}
