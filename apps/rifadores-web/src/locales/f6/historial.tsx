'use client';

/**
 * R18 · Historial y cuenta (rweb/f6.md, plantilla Tabla con detalle). Mesas: R18-1440 (pestaña
 * «Rifas» con el detalle abierto), `?seccion=documentos` y `?seccion=soporte` (también `?estado=`).
 * Datos: `listarHistorial`, `obtenerRifador`, `listarDocumentos`, `listarCasosSoporte` y `listarRifas`.
 * Con la API: `boletoGanador` es −1 si no hubo ganador vendido (se muestra `ganadorTexto`, nunca «N.º -1»),
 * `entregado` vacío si aún no se entrega, y cada documento trae su grupo, estado, detalle y vencimiento.
 */
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  buscarTamano,
  diasEntre,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria,
  type CasoSoporte,
  type Documento,
  type ReglasRifa,
  type Rifa,
  type RifaPasada,
  type Rifador,
} from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Cargando, ErrorCarga, Vacio } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEscritorio } from '@/locales/marcos';
import { EtiquetaContorno, formatearMesAnio } from './comunes';
import { CERTIFICADO_POR_VENCER, REPUTACION_ESCENA } from './datos-locales';
import { InsigniaVerificado } from '@clover/ui-web';

interface DatosHistorial {
  historial: RifaPasada[];
  rifador: Rifador;
  documentos: Documento[];
  casos: CasoSoporte[];
  rifas: Rifa[];
  reglas: ReglasRifa;
}

type Seccion = 'rifas' | 'documentos' | 'soporte';
const SECCIONES: { id: Seccion; texto: string }[] = [
  { id: 'rifas', texto: 'Rifas' },
  { id: 'documentos', texto: 'Documentos' },
  { id: 'soporte', texto: 'Soporte' },
];

export function HistorialCuenta() {
  const params = useSearchParams();
  const router = useRouter();
  const ruta = usePathname();
  const pedido = params.get('seccion') ?? params.get('estado') ?? '';
  const seccion: Seccion = pedido === 'documentos' || pedido === 'soporte' ? pedido : 'rifas';
  const datos = useDatos<DatosHistorial>(async (r) => {
    const [historial, rifador, documentos, casos, rifas, reglas] = await Promise.all([r.listarHistorial(), r.obtenerRifador(), r.listarDocumentos(), r.listarCasosSoporte(), r.listarRifas(), r.obtenerReglas()]);
    return { historial, rifador, documentos, casos, rifas, reglas };
  }, []);

  const ir = (s: Seccion) => router.replace(s === 'rifas' ? ruta : `${ruta}?seccion=${s}`, { scroll: false });

  let cuerpo;
  if (pedido === 'error' || datos.estado === 'error') {
    cuerpo = <ErrorCarga titulo="No pudimos cargar tu historial. Revisa tu conexión." texto="" reintentar={datos.recargar} />;
  } else if (pedido === 'cargando' || datos.estado === 'cargando') {
    cuerpo = <Cargando texto="Cargando tu historial…" />;
  } else {
    const d = datos.datos;
    cuerpo = (
      <>
        <Identidad rifador={d.rifador} />
        <Reputacion rifador={d.rifador} />
        <nav className="cl-pestanas" role="tablist" aria-label="Secciones" style={{ marginTop: 24 }}>
          {SECCIONES.map((s) => (
            <button key={s.id} role="tab" type="button" id={`r6-tab-${s.id}`} aria-selected={seccion === s.id} aria-controls="r6-seccion" onClick={() => ir(s.id)}>
              {s.texto}
            </button>
          ))}
        </nav>
        <div id="r6-seccion" role="tabpanel" aria-labelledby={`r6-tab-${seccion}`}>
          {seccion === 'rifas' ? <Rifas d={d} /> : seccion === 'documentos' ? <Documentos d={d} /> : <Soporte d={d} />}
        </div>
      </>
    );
  }

  return (
    <MarcoEscritorio activo="historial" titulo="Historial y cuenta" sinContenido>
      <main className="w6-contenido r6-contenido">{cuerpo}</main>
    </MarcoEscritorio>
  );
}

function Identidad({ rifador }: { rifador: Rifador }) {
  const iniciales = rifador.nombre
    .split(/\s+/)
    .filter((p) => /^[A-ZÁÉÍÓÚÑ]/.test(p))
    .slice(0, 2)
    .map((p) => p[0])
    .join('');
  return (
    <div className="w6-identidad">
      <span className="cl-avatar" aria-hidden="true">
        {iniciales}
      </span>
      <div className="w-pila-2" style={{ gap: 2 }}>
        <div className="w6-fila">
          <p className="w6-h3">{rifador.nombre}</p>
          {rifador.verificado ? (
            <span className="cl-verificado">
              <InsigniaVerificado tamano={16} decorativo />
              Rifador verificado
            </span>
          ) : null}
        </div>
        <p className="w6-pie">
          {rifador.nit ? (
            <>
              NIT <span className="w6-mono">{rifador.nit}</span> ·{' '}
            </>
          ) : null}
          En Clover desde <span className="w6-mono">{formatearMesAnio(rifador.enCloverDesde)}</span>
        </p>
      </div>
      <Link className="cl-btn cl-btn--texto w6-empuje" href="/perfil">
        Ver mi perfil público
      </Link>
    </div>
  );
}

function Reputacion({ rifador }: { rifador: Rifador }) {
  // Entregas a tiempo y reclamos: el repositorio aún no los calcula. Fuera de la escena se muestran «—».
  const escena = useRepositorio().origen === 'ejemplo';
  const cifras = [
    { valor: formatearCantidad(rifador.rifasRealizadas), nombre: 'Rifas realizadas' },
    { valor: formatearCantidad(rifador.premiosEntregados), nombre: 'Premios entregados' },
    { valor: escena ? `${formatearCantidad(REPUTACION_ESCENA.aTiempo)} de ${formatearCantidad(rifador.premiosEntregados)}` : null, nombre: 'Premios entregados a tiempo' },
    { valor: escena ? `${REPUTACION_ESCENA.reclamosResueltos} de ${REPUTACION_ESCENA.reclamos}` : null, nombre: 'Reclamos resueltos' },
  ];
  return (
    <>
      <h2 className="w6-h3" style={{ margin: '24px 0 16px' }}>
        Tu reputación
      </h2>
      <div className="w6-rep">
        {cifras.map((c) => (
          <div className="w6-cifra" key={c.nombre}>
            {c.valor === null ? (
              <span className="w6-cifra__valor" role="img" aria-label={`${c.nombre}: sin dato`}>
                —
              </span>
            ) : (
              <span className="w6-cifra__valor">{c.valor}</span>
            )}
            <span className="w6-cifra__nombre" style={{ fontSize: 16, lineHeight: '24px' }}>
              {c.nombre}
            </span>
          </div>
        ))}
      </div>
      <p className="w6-pie" style={{ marginTop: 12 }}>
        Así te ven los compradores en tu perfil: solo hechos que Clover verifica. Una entrega es a tiempo si ocurre en los <span className="w6-mono">30</span> días siguientes al sorteo. No hay calificaciones con estrellas.
      </p>
    </>
  );
}

// ---------------------------------------------------------------- Rifas

function cifrasDe(r: RifaPasada, reglas: ReglasRifa): number {
  return r.cifras ?? buscarTamano(r.boletos, reglas.tamanos)?.cifras ?? 4;
}

/** Fecha `dd/mm/aaaa`, o el texto de respaldo si viene vacía. */
function fechaO(fecha: string, respaldo: string): string {
  return fecha ? formatearFecha(fecha) : respaldo;
}

function porcentajeVendido(vendidos: number, boletos: number): number {
  return boletos > 0 ? Math.round((vendidos * 100) / boletos) : 0;
}

/** «1.000 boletos a $ 80.000»; si el repositorio no da cantidad o precio, el texto de la API. */
function textoBoletos(r: RifaPasada): string {
  if (r.boletos > 0 && r.precio > 0) return `${formatearCantidad(r.boletos)} boletos a ${formatearPesos(r.precio)}`;
  return r.boletosTexto ?? `${formatearCantidad(r.boletos)} boletos`;
}

/** «N.º 0427» con las cifras de la rifa; sin ganador vendido (−1), el texto de la API. */
function textoGanador(r: RifaPasada, cifras: number): string {
  if (r.boletoGanador >= 0) return formatearBoleto(r.boletoGanador, cifras);
  return r.ganadorTexto || 'Sin ganador vendido';
}

function Rifas({ d }: { d: DatosHistorial }) {
  const { historial, rifas, reglas } = d;
  const [abierta, setAbierta] = useState<string | null>(historial[0]?.id ?? null);
  const [texto, setTexto] = useState('');
  const [anio, setAnio] = useState<string>('Todas');
  const anios = useMemo(() => Array.from(new Set(historial.map((r) => r.fechaSorteo.slice(0, 4)).filter(Boolean))).sort().reverse(), [historial]);
  const lista = historial.filter((r) => (anio === 'Todas' || r.fechaSorteo.startsWith(anio)) && r.titulo.toLowerCase().includes(texto.trim().toLowerCase()));
  const enVenta = rifas.filter((r) => r.estado === 'En venta');
  const detalle = historial.find((r) => r.id === abierta) ?? null;

  if (historial.length === 0 && enVenta.length === 0) {
    return <Vacio icono="historial" titulo="Aún no tienes rifas terminadas" texto="Aquí verás cada rifa cuando entregues el premio." />;
  }

  return (
    <div className="w6-historial" style={{ marginTop: 16 }}>
      <div>
        <div className="w6-fila">
          <div className="cl-campo" style={{ width: 280 }}>
            <label className="cl-oculto" htmlFor="r6-buscar-rifa">
              Buscar una rifa
            </label>
            <span className="cl-entrada">
              <Icono nombre="buscar" tamano={20} />
              <input id="r6-buscar-rifa" placeholder="Buscar una rifa" value={texto} onChange={(e) => setTexto(e.target.value)} />
            </span>
          </div>
          <div className="cl-chips" style={{ padding: 0 }} role="group" aria-label="Filtrar por año">
            {['Todas', ...anios].map((a) => (
              <button key={a} className="cl-chip" type="button" aria-pressed={anio === a} onClick={() => setAnio(a)}>
                {a === 'Todas' ? a : <span className="w6-mono">{a}</span>}
              </button>
            ))}
          </div>
        </div>

        {enVenta.length ? (
          <>
            <p className="w6-subtitulo">En venta</p>
            {enVenta.map((r) => {
              const pct = Math.round((r.vendidos * 100) / r.boletos);
              return (
                <Link className="w6-envivo" href={`/rifas/${r.id}`} key={r.id} aria-label={`Abrir ${r.titulo}, en venta`}>
                  <span className="cl-foto" aria-hidden="true">
                    <Icono nombre="premio" />
                  </span>
                  <span className="w-pila-2" style={{ gap: 4, minWidth: 0 }}>
                    <span className="w6-fila" style={{ gap: 8 }}>
                      <span style={{ fontWeight: 600 }}>{r.titulo}</span>
                      <EtiquetaContorno>{r.estado}</EtiquetaContorno>
                    </span>
                    <span className="w6-pie">
                      Sorteo <span className="w6-mono">{formatearFecha(r.fechaSorteo)}</span> · {loteria(r.loteria).nombre}
                    </span>
                  </span>
                  <span className="w-pila-2" style={{ gap: 6 }}>
                    <span className="w6-dato">
                      {formatearCantidad(r.vendidos)} de {formatearCantidad(r.boletos)} vendidos
                    </span>
                    <span className="cl-progreso cl-progreso--fina" role="img" aria-label={`${pct} % vendido`}>
                      <span className="cl-progreso__barra" style={{ height: 6, display: 'block' }}>
                        <span style={{ '--valor': `${pct}%` } as CSSProperties} />
                      </span>
                    </span>
                  </span>
                </Link>
              );
            })}
          </>
        ) : null}

        <p className="w6-subtitulo">
          Anteriores <span className="w6-mono">{formatearCantidad(historial.length)}</span>
        </p>
        <table className="cl-tabla w6-rifas">
          <colgroup>
            <col />
            <col style={{ width: 138 }} />
            <col style={{ width: 128 }} />
            <col style={{ width: 92 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Rifa</th>
              <th>Sorteo</th>
              <th className="cl-tabla__num">Vendidos</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((r) => (
              <tr key={r.id} aria-selected={r.id === abierta}>
                <td>
                  <button className="r6-boton r6-fila-boton" type="button" onClick={() => setAbierta(r.id)} aria-label={`Ver el detalle de ${r.titulo}`}>
                    <span className="cl-tabla__principal">{r.titulo}</span>
                    <span className="cl-tabla__sub w6-mono">{textoBoletos(r)}</span>
                  </button>
                </td>
                <td>
                  <span className="cl-tabla__dato">{fechaO(r.fechaSorteo, 'Sin fecha')}</span>
                  <span className="cl-tabla__sub">{loteria(r.loteria).nombre}</span>
                </td>
                <td className="cl-tabla__dato cl-tabla__num">
                  {formatearCantidad(r.vendidos)} de {formatearCantidad(r.boletos)}
                </td>
                <td>
                  <EtiquetaContorno>{r.estado}</EtiquetaContorno>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="w6-pie" style={{ marginTop: 12 }}>
          Haz clic en una rifa para ver sus ventas, su sorteo, la entrega y la liquidación.
        </p>
      </div>

      {detalle ? <Detalle r={detalle} cifras={cifrasDe(detalle, reglas)} alCerrar={() => setAbierta(null)} /> : <div />}
    </div>
  );
}

function Detalle({ r, cifras, alCerrar }: { r: RifaPasada; cifras: number; alCerrar: () => void }) {
  const pct = porcentajeVendido(r.vendidos, r.boletos);
  return (
    <aside className="w6-detalle" aria-label={`Detalle de ${r.titulo}`}>
      <div className="w6-detalle__cabeza">
        <div className="w6-tarjeta__cabeza">
          <h2 className="w6-h3">{r.titulo}</h2>
          <button className="cl-btn-icono" type="button" aria-label="Cerrar el detalle" style={{ margin: '-12px -12px 0 0' }} onClick={alCerrar}>
            <Icono nombre="cerrar" />
          </button>
        </div>
        <span style={{ alignSelf: 'flex-start' }}>
          <EtiquetaContorno>{r.estado}</EtiquetaContorno>
        </span>
      </div>
      <div className="w6-detalle__cuerpo">
        <div className="w6-datos">
          <div className="w6-datos__fila">
            <span>Boletos</span>
            <span>{textoBoletos(r)}</span>
          </div>
          <div className="w6-datos__fila" style={{ flexWrap: 'wrap', rowGap: 8, paddingBottom: 12 }}>
            <span>Vendidos</span>
            <span className="w6-dato">
              {formatearCantidad(r.vendidos)} de {formatearCantidad(r.boletos)}
            </span>
            <span className="cl-progreso__barra" role="img" aria-label={`${pct} % vendido`} style={{ flexBasis: '100%', height: 6 }}>
              <span style={{ '--valor': `${pct}%` } as CSSProperties} />
            </span>
          </div>
          <div className="w6-datos__fila">
            <span>Sorteo</span>
            {r.fechaSorteo ? (
              <span>
                <span className="w6-dato">{formatearFecha(r.fechaSorteo)}</span> <span className="w6-texto">· {loteria(r.loteria).nombre}</span>
              </span>
            ) : (
              <span className="w6-texto">{r.sorteoTexto ?? 'Sin fecha'}</span>
            )}
          </div>
          <div className="w6-datos__fila">
            <span>Ganó</span>
            <span className={r.boletoGanador >= 0 ? undefined : 'w6-texto'}>{textoGanador(r, cifras)}</span>
          </div>
          <div className="w6-datos__fila">
            <span>Premio entregado</span>
            <span className={r.entregado ? undefined : 'w6-texto'}>{fechaO(r.entregado, 'Pendiente')}</span>
          </div>
        </div>
        <p style={{ fontWeight: 600, marginTop: 8 }}>Documentos</p>
        <div className="w6-datos">
          {['Acta de entrega', 'Liquidaciones'].map((t) => (
            <div className="w6-datos__fila" key={t}>
              <span className="w6-fila" style={{ gap: 8, color: 'var(--cl-texto)' }}>
                <Icono nombre="documento" tamano={20} />
                {t}
              </span>
              <button className="cl-btn cl-btn--texto" type="button" style={{ minHeight: 40, fontFamily: 'var(--cl-tipografia-familia-sans)', fontSize: 16 }} aria-label={`Descargar ${t.toLowerCase()} de ${r.titulo}`}>
                Descargar
              </button>
            </div>
          ))}
        </div>
      </div>
      <div className="w6-detalle__pie">
        <Link className="cl-btn cl-btn--bloque" href={`/rifas/${r.id}?estado=lectura`}>
          Abrir la rifa
        </Link>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------- Documentos

/** Hoy en ISO (`AAAA-MM-DD`), con el reloj del navegador. */
function hoyIso(): string {
  const h = new Date();
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
}

/** Días antes del vencimiento en que se avisa que el certificado está por vencer (supuesto de la app). */
const DIAS_AVISO_VENCE = 30;

function FilaDocumento({ doc, alSubir }: { doc: Documento; alSubir: () => void }) {
  return (
    <div className="w6-doc" role="listitem">
      <span className="cl-icono-caja">
        <Icono nombre="documento" tamano={20} />
      </span>
      <span className="w6-doc__texto">
        <span className="w6-doc__nombre">
          <b>{doc.nombre}</b>
          {doc.estado ? <EtiquetaContorno>{doc.estado}</EtiquetaContorno> : null}
        </span>
        {doc.detalle ? <small>{doc.detalle}</small> : null}
        <small>
          {doc.fecha ? (
            <>
              Actualizado <span className="w6-mono">{formatearFecha(doc.fecha)}</span>
            </>
          ) : null}
          {doc.fecha && doc.vence ? ' · ' : null}
          {doc.vence ? (
            <>
              Vence <span className="w6-mono">{formatearFecha(doc.vence)}</span>
            </>
          ) : null}
        </small>
      </span>
      <span className="w6-doc__botones">
        <button className="cl-btn cl-btn--texto" type="button" aria-label={`Descargar ${doc.nombre}`}>
          Descargar
        </button>
        <button className="cl-btn cl-btn--texto" type="button" aria-label={`Subir una versión nueva de ${doc.nombre}`} onClick={alSubir}>
          Subir una versión nueva
        </button>
      </span>
    </div>
  );
}

function Documentos({ d }: { d: DatosHistorial }) {
  const { documentos, rifador, rifas } = d;
  const escena = useRepositorio().origen === 'ejemplo';
  const entrada = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const [elegido, setElegido] = useState<string | null>(null);
  const activa = rifas.find((r) => r.poliza?.numero || r.autorizacion);
  const total = rifador.rifasRealizadas + rifas.filter((r) => r.autorizacion).length;
  const elegir = (f: File | undefined) => f && setElegido(f.name);
  const subir = () => entrada.current?.click();
  // Agrupados por `grupo` (API); sin grupo (fuente de ejemplo) van con la empresa.
  const deEmpresa = documentos.filter((doc) => doc.grupo !== 'rifas');
  const deRifas = documentos.filter((doc) => doc.grupo === 'rifas');
  // Vencimiento del certificado de cámara: el de la API si lo trae; en la escena, el marcador.
  const certificado = documentos.find((doc) => doc.tipo === 'certificado_camara');
  const vence = escena ? CERTIFICADO_POR_VENCER : certificado?.vence && diasEntre(hoyIso(), certificado.vence) <= DIAS_AVISO_VENCE ? certificado.vence : null;
  return (
    <div className="w-reticula" style={{ marginTop: 16 }}>
      <div className="w-c8">
        <p className="w6-subtitulo" style={{ marginTop: 0 }}>
          De tu empresa
        </p>
        <div className="w6-docs r6-docs" role="list" aria-label="Documentos de tu empresa">
          {deEmpresa.map((doc) => (
            <FilaDocumento key={doc.id} doc={doc} alSubir={subir} />
          ))}
        </div>
        <p className="w6-subtitulo" style={{ marginTop: 16 }}>
          De tus rifas
        </p>
        {deRifas.length ? (
          <div className="w6-docs r6-docs" role="list" aria-label="Documentos de tus rifas" style={{ marginBottom: 16 }}>
            {deRifas.map((doc) => (
              <FilaDocumento key={doc.id} doc={doc} alSubir={subir} />
            ))}
          </div>
        ) : null}
        <div className="w6-rejilla-2">
          <div className="w6-enlace-fila">
            <span>
              <b>Pólizas</b>
              <small>
                <span className="w6-mono">{formatearCantidad(total)}</span> pólizas
                {activa?.poliza?.numero ? (
                  <>
                    {' '}
                    · Vigente: <span className="w6-mono">{activa.poliza.numero}</span>
                  </>
                ) : null}
              </small>
            </span>
            <Icono nombre="adelante" tamano={20} />
          </div>
          <div className="w6-enlace-fila">
            <span>
              <b>Resoluciones de autorización</b>
              <small>
                <span className="w6-mono">{formatearCantidad(total)}</span> resoluciones
                {activa?.autorizacion ? (
                  <>
                    {' '}
                    · Última: <span className="w6-mono">{activa.autorizacion}</span>
                  </>
                ) : null}
              </small>
            </span>
            <Icono nombre="adelante" tamano={20} />
          </div>
          <div className="w6-enlace-fila">
            <span>
              <b>Actas de entrega</b>
              <small>
                <span className="w6-mono">{formatearCantidad(rifador.premiosEntregados)}</span> actas
              </small>
            </span>
            <Icono nombre="adelante" tamano={20} />
          </div>
          <div className="w6-enlace-fila">
            <span>
              <b>Liquidaciones</b>
              <small>
                <span className="w6-mono">{formatearCantidad(rifador.premiosEntregados)}</span> liquidaciones
              </small>
            </span>
            <Icono nombre="adelante" tamano={20} />
          </div>
        </div>
      </div>
      <div className="w-c4 w-pila-4">
        {vence ? (
          <div className="cl-aviso cl-aviso--alerta">
            <Icono nombre="alerta" tamano={20} />
            <div>
              <p>
                Tu certificado de cámara de comercio vence el <span className="w6-mono">{formatearFecha(vence)}</span>. Súbelo de nuevo antes de crear tu próxima rifa.
              </p>
              <button className="cl-btn cl-btn--texto" type="button" style={{ margin: '4px 0 -8px -12px', minHeight: 40 }} onClick={subir}>
                Subir el certificado
              </button>
            </div>
          </div>
        ) : null}
        <div
          className={`w-carga w6-carga${encima ? ' is-encima' : ''}`}
          aria-label="Subir el certificado de cámara de comercio"
          role="group"
          onDragOver={(e) => {
            e.preventDefault();
            setEncima(true);
          }}
          onDragLeave={() => setEncima(false)}
          onDrop={(e) => {
            e.preventDefault();
            setEncima(false);
            elegir(e.dataTransfer.files[0]);
          }}
        >
          <Icono nombre="subir" tamano={32} />
          <strong style={{ color: 'var(--cl-texto)', fontWeight: 600 }}>Arrastra el archivo aquí</strong>
          <input ref={entrada} id="r6-certificado" type="file" accept="application/pdf,image/jpeg,image/png" hidden onChange={(e) => elegir(e.target.files?.[0])} />
          <button className="cl-btn cl-btn--secundario" type="button" onClick={() => entrada.current?.click()}>
            Elegir archivo
          </button>
          <span className="w6-pie">
            PDF, JPG o PNG hasta <span className="w6-mono">10</span> MB
          </span>
          <span className="w6-dato" aria-live="polite">
            {elegido ?? ''}
          </span>
        </div>
        <p className="w6-pie">Clover revisa cada documento nuevo antes de aceptarlo.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Soporte

function Soporte({ d }: { d: DatosHistorial }) {
  const router = useRouter();
  const [salir, setSalir] = useState(false);
  const cuenta = d.rifador.cuentaBancaria;
  return (
    <div className="w-reticula" style={{ marginTop: 16 }}>
      <div className="w-c8">
        <p className="w6-subtitulo" style={{ marginTop: 0 }}>
          Tus casos
        </p>
        {d.casos.length ? (
          <table className="cl-tabla w6-rifas w6-casos">
            <colgroup>
              <col />
              <col style={{ width: 112 }} />
              <col style={{ width: 124 }} />
            </colgroup>
            <thead>
              <tr>
                <th>Caso</th>
                <th>Estado</th>
                <th className="cl-tabla__num">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {d.casos.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="cl-tabla__principal">{c.asunto}</span>
                    <span className="cl-tabla__sub w6-mono">Caso N.º {c.id}</span>
                  </td>
                  <td>
                    <EtiquetaContorno>{c.estado}</EtiquetaContorno>
                  </td>
                  <td className="cl-tabla__dato cl-tabla__num">{formatearFecha(c.fecha)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="w6-pie">No tienes casos abiertos ni cerrados.</p>
        )}
        <button className="cl-btn cl-btn--texto" type="button" style={{ margin: '8px 0 0 -12px' }}>
          Ver todos los casos
        </button>
        <p className="w6-subtitulo" style={{ marginTop: 16 }}>
          Ayuda
        </p>
        <div className="w6-lista-enlaces w6-lista-enlaces--compacta">
          {['Preguntas frecuentes del rifador', 'Reglas de las rifas', 'Cómo se calcula tu liquidación'].map((t) => (
            <Link className="w6-enlace-fila" href="/asistente" key={t}>
              <span>
                <b>{t}</b>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </Link>
          ))}
        </div>
      </div>
      <div className="w-c4 w-pila-3">
        <section className="w-pila-2" aria-label="Soporte de Clover">
          <button className="cl-btn cl-btn--bloque" type="button">
            <Icono nombre="mensajes" tamano={20} />
            Escribir a Soporte de Clover
          </button>
          <p className="w6-pie">
            Te respondemos de lunes a sábado, de <span className="w6-mono">08:00</span> a <span className="w6-mono">18:00</span>.
          </p>
        </section>
        <Link className="w6-asistente" href="/asistente">
          <span>
            <span className="w6-fila" style={{ gap: 8 }}>
              <b>Asistente de Clover</b>
              <span className="cl-etiqueta cl-etiqueta--neutra">Inteligencia artificial</span>
            </span>
            <small>Responde dudas sobre reglas, pagos y entregas a cualquier hora.</small>
          </span>
          <Icono nombre="adelante" tamano={20} />
        </Link>
        <div>
          <p className="w6-subtitulo" style={{ marginTop: 0, marginBottom: 4 }}>
            Cuenta
          </p>
          <div className="w6-lista-enlaces w6-lista-enlaces--compacta w6-lista-enlaces--mini">
            <Link className="w6-enlace-fila" href="/perfil">
              <span>
                <b>Datos de la empresa</b>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </Link>
            <Link className="w6-enlace-fila" href="/cuenta/banco">
              <span>
                <b>Datos bancarios</b>
              </span>
              {cuenta ? (
                <span className="w6-pie">
                  Cuenta terminada en <span className="w6-mono">{cuenta.terminaEn}</span>
                </span>
              ) : null}
              <Icono nombre="adelante" tamano={20} />
            </Link>
            {['Notificaciones', 'Términos y condiciones', 'Tratamiento de datos personales'].map((t) => (
              <button className="w6-enlace-fila r6-boton" type="button" key={t}>
                <span>
                  <b>{t}</b>
                </span>
                <Icono nombre="adelante" tamano={20} />
              </button>
            ))}
          </div>
          <button className="cl-btn cl-btn--texto" type="button" style={{ margin: '4px 0 0 -12px', minHeight: 40 }} onClick={() => setSalir(true)}>
            <Icono nombre="salir" tamano={20} />
            Cerrar sesión
          </button>
        </div>
      </div>
      {salir ? (
        <Dialogo etiqueta="¿Cerrar sesión?" alCerrar={() => setSalir(false)} ancho={480}>
          <h2 className="w6-h3">¿Cerrar sesión?</h2>
          <p>Tendrás que ingresar de nuevo con tu correo o celular.</p>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setSalir(false)}>
              Cancelar
            </button>
            <button className="cl-btn" type="button" onClick={() => router.push('/bienvenida')}>
              Cerrar sesión
            </button>
          </div>
        </Dialogo>
      ) : null}
    </div>
  );
}
