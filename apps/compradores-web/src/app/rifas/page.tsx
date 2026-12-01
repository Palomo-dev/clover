'use client';

/**
 * C1 · Rifas (diseno/cweb/f1/C1-1440*.html): filtros fijos a la izquierda y tarjetas en 9 columnas.
 * Los chips de categoría son los grupos de la lista única (`catalogoCategorias`): «Tecnología» = Celulares +
 * Computadores y tecnología. El servidor filtra y ordena todo (grupo, precio, fecha, tramo, lotería y orden);
 * la tarjeta ya trae el rifador, así que no se pide nada por tarjeta.
 * URL: `?grupo=<código>` (o `?categoria=<nombre del grupo>`, el enlace viejo), `q`, `precio`, `fecha`, `boletos`, `loteria`, `orden`.
 */
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { fecha, miles, pesos, porcentaje, type FiltroRifas, type Rifa } from '@clover/datos-compradores';
import { Dialogo, Icono, Marco } from '@/locales';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Aviso, DatosClave, ProgresoFino, RifadorPie, SelloCompacto, chipsDeGrupos } from '@/locales/f1/comun';
import { MenuContextual } from '@/locales/f1/capas';

type Orden = 'para-ti' | 'cercano' | 'precio' | 'recientes';
const ORDENES: { id: Orden; texto: string }[] = [
  { id: 'para-ti', texto: 'Para ti' },
  { id: 'cercano', texto: 'Sorteo más cercano' },
  { id: 'precio', texto: 'Precio más bajo' },
  { id: 'recientes', texto: 'Más recientes' },
];
const ORDEN_REPO: Record<Orden, NonNullable<FiltroRifas['orden']>> = {
  'para-ti': 'recomendadas',
  cercano: 'sorteo_cercano',
  precio: 'precio_menor',
  recientes: 'recientes',
};

const PRECIOS = [
  { id: 'hasta-20', texto: 'Hasta $ 20.000', min: undefined, max: 20000 },
  { id: '20-50', texto: '$ 20.000 a $ 50.000', min: 20000, max: 50000 },
  { id: '50-100', texto: '$ 50.000 a $ 100.000', min: 50000, max: 100000 },
  { id: 'mas-100', texto: 'Más de $ 100.000', min: 100000, max: undefined },
] as const;

const DIA = 24 * 60 * 60 * 1000;
/** Días desde hoy: `hasta` va como `sorteoAntesDe` y `desde` como `sorteoDespuesDe`. */
const FECHAS = [
  { id: 'semana', texto: 'Esta semana', desde: undefined, hasta: 7 },
  { id: 'mes', texto: 'Este mes', desde: undefined, hasta: 31 },
  { id: '3-meses', texto: 'Próximos 3 meses', desde: undefined, hasta: 92 },
  { id: 'adelante', texto: 'Más adelante', desde: 92, hasta: undefined },
] as const;

/** El tamaño de la rifa ya no es fijo: los chips son tramos (`cantidadMin` y `cantidadMax`, extremos incluidos). */
const CANTIDADES = [
  { id: 'hasta-100', texto: 'Hasta 100', min: undefined, max: 100 },
  { id: 'hasta-1000', texto: 'Hasta 1.000', min: 101, max: 1000 },
  { id: 'hasta-10000', texto: 'Hasta 10.000', min: 1001, max: 10000 },
  { id: 'mas-10000', texto: 'Más de 10.000', min: 10001, max: undefined },
] as const;

const LOTERIAS = ['Medellín', 'Manizales', 'Bogotá', 'Boyacá'] as const;

interface Filtros {
  /** Código del grupo (o su nombre, si llegó por el enlace viejo `?categoria=`); `null` = «Todas». */
  grupo: string | null;
  precio: string | null;
  fecha: string | null;
  boletos: string | null;
  loteria: string | null;
}

function leerFiltros(p: URLSearchParams): Filtros {
  const categoria = p.get('categoria');
  return {
    grupo: p.get('grupo') || (categoria && categoria !== 'Todas' ? categoria : null),
    precio: p.get('precio'),
    fecha: p.get('fecha'),
    boletos: p.get('boletos'),
    loteria: p.get('loteria'),
  };
}

/** Lo que se le pide al servidor: él filtra y ordena; la app no vuelve a filtrar. */
function filtroRepo(f: Filtros, busqueda: string, orden: Orden, ahora: number): FiltroRifas {
  const precio = PRECIOS.find((x) => x.id === f.precio);
  const fechaF = FECHAS.find((x) => x.id === f.fecha);
  const cant = CANTIDADES.find((x) => x.id === f.boletos);
  const loteria = LOTERIAS.find((l) => l === f.loteria);
  const dia = (n: number) => new Date(ahora + n * DIA).toISOString();
  return {
    ...(f.grupo ? { grupo: f.grupo } : {}),
    ...(busqueda ? { busqueda } : {}),
    ...(precio?.min !== undefined ? { precioMinimo: precio.min } : {}),
    ...(precio?.max !== undefined ? { precioMaximo: precio.max } : {}),
    ...(fechaF?.hasta !== undefined ? { sorteoAntesDe: dia(fechaF.hasta) } : {}),
    ...(fechaF?.desde !== undefined ? { sorteoDespuesDe: dia(fechaF.desde) } : {}),
    ...(cant?.min !== undefined ? { cantidadMin: cant.min } : {}),
    ...(cant?.max !== undefined ? { cantidadMax: cant.max } : {}),
    ...(loteria ? { loteria } : {}),
    orden: ORDEN_REPO[orden],
  };
}


function nombreTarjeta(r: Rifa): string {
  return `${r.nombre}, ${pesos(r.precioBoleto)} por boleto, sorteo ${fecha(r.fechaSorteo)}, ${porcentaje(r.vendidos, r.cantidadBoletos)} % vendido`;
}

function Chips({
  titulo,
  opciones,
  elegida,
  alElegir,
  ayuda,
}: {
  titulo: string;
  opciones: { id: string; texto: string }[];
  elegida: string | null;
  alElegir: (id: string | null) => void;
  ayuda?: string;
}) {
  return (
    <div className="cw-f1-grupo" role="group" aria-label={titulo}>
      <h3 className="cl-cuerpo-fuerte">{titulo}</h3>
      <div className="cw-f1-chips">
        {opciones.map((o) => (
          <button key={o.id} className="cl-chip" type="button" aria-pressed={elegida === o.id} onClick={() => alElegir(elegida === o.id ? null : o.id)}>
            {o.texto}
          </button>
        ))}
      </div>
      {ayuda && <p className="cl-pie cl-texto-2">{ayuda}</p>}
    </div>
  );
}

function Tarjeta({ rifa, guardada, alGuardar }: { rifa: Rifa; guardada: boolean; alGuardar: () => void }) {
  return (
    <li className="cw-f1-tarjeta-li">
      <Link className="cw-f1-tarjeta" href={`/rifas/${rifa.id}`} aria-label={nombreTarjeta(rifa)}>
        <div className="cl-foto cw-f1-tarjeta__foto">
          <Icono nombre="premio" tam={48} />
        </div>
        <div className="cw-f1-tarjeta__cuerpo">
          <h3 className="cl-h3">{rifa.nombre}</h3>
          {rifa.rifadorNombre && <RifadorPie rifador={{ nombre: rifa.rifadorNombre, verificado: rifa.rifadorVerificado ?? false }} />}
          <DatosClave rifa={rifa} angosto />
          <ProgresoFino rifa={rifa} />
          <SelloCompacto rifa={rifa} />
        </div>
      </Link>
      <button
        type="button"
        className={`cl-btn-icono cw-f1-tarjeta__guardar${guardada ? ' is-guardada' : ''}`}
        aria-label={`Guardar ${rifa.nombre}`}
        aria-pressed={guardada}
        onClick={alGuardar}
      >
        <Icono nombre="guardar" />
      </button>
    </li>
  );
}

function Esqueletos() {
  return (
    <ul className="cw-f1-resultados" aria-busy="true">
      <li className="cl-oculto" role="status">
        Cargando
      </li>
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="cw-f1-esq-tarjeta" aria-hidden="true">
          <span className="cl-esqueleto" />
          <div className="cl-pila" style={{ padding: 16 }}>
            <span className="cl-esqueleto cl-esqueleto--titulo" />
            <span className="cl-esqueleto cl-esqueleto--texto" style={{ width: '55%' }} />
            <span className="cl-esqueleto cl-esqueleto--texto" style={{ width: '85%', height: 32 }} />
            <span className="cl-esqueleto" style={{ height: 4 }} />
            <span className="cl-esqueleto cl-esqueleto--texto" style={{ width: '65%' }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function PaginaRifas() {
  const repo = useRepositorio();
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const demo = useDemo();
  const { comprador } = useSesion();
  const filtros = leerFiltros(params);
  const busqueda = params.get('q')?.trim() ?? '';
  const orden = (ORDENES.find((o) => o.id === params.get('orden'))?.id ?? 'para-ti') as Orden;
  const [guardadas, setGuardadas] = useState<string[]>([]);
  const [hoja, setHoja] = useState(false);
  const [ultimo, setUltimo] = useState<Rifa[] | null>(null);
  const [ahora] = useState(() => Date.now());

  const filtro = filtroRepo(filtros, busqueda, orden, ahora);
  const consulta = useConsulta((r) => r.rifas(filtro), [filtro]);
  // Los grupos de la lista única (chips); si no cargan, queda solo «Todas» y los filtros siguen sirviendo.
  const catalogo = useConsulta((r) => r.catalogoCategorias(), []);
  // Lo último que cargó, para no vaciar la lista si falla una actualización (estado de render anterior).
  if (consulta.estado === 'listo' && consulta.datos !== ultimo) setUltimo(consulta.datos);

  const poner = (cambios: Record<string, string | null>) => {
    const p = new URLSearchParams(params.toString());
    // El grupo va siempre por código: el enlace viejo `?categoria=` se cambia al elegir otro.
    if ('grupo' in cambios) p.delete('categoria');
    for (const [k, v] of Object.entries(cambios)) {
      if (v === null || v === '' || (k === 'grupo' && v === 'Todas') || (k === 'orden' && v === 'para-ti')) p.delete(k);
      else p.set(k, v);
    }
    const q = p.toString();
    router.replace(q ? `${ruta}?${q}` : ruta, { scroll: false });
  };

  const activos = [filtros.grupo, filtros.precio, filtros.fecha, filtros.boletos, filtros.loteria].filter(Boolean).length;
  const limpiar = () => poner({ grupo: null, precio: null, fecha: null, boletos: null, loteria: null });

  const grupos = catalogo.estado === 'listo' ? catalogo.datos.grupos : null;
  const intereses = comprador?.intereses;
  const categorias = useMemo(() => chipsDeGrupos(grupos ?? [], intereses ?? []), [grupos, intereses]);
  // El chip activo: por código, o por nombre si llegó por `?categoria=`.
  const grupoActivo = filtros.grupo ? (categorias.find((c) => c.id === filtros.grupo || c.texto === filtros.grupo)?.id ?? filtros.grupo) : 'Todas';

  const datos = consulta.estado === 'listo' ? consulta.datos : consulta.estado === 'error' ? ultimo : null;
  const lista = datos && demo !== 'vacio' ? datos : [];
  const errorConLista = consulta.estado === 'error' && ultimo !== null;

  const guardar = async (id: string) => {
    if (!comprador) return router.push(`/ingresar?volver=${encodeURIComponent('/rifas')}`);
    const nueva = !guardadas.includes(id);
    setGuardadas((g) => (nueva ? [...g, id] : g.filter((x) => x !== id)));
    try {
      await repo.guardarRifa(id, nueva);
    } catch {
      setGuardadas((g) => (nueva ? g.filter((x) => x !== id) : [...g, id]));
    }
  };

  const panelFiltros = (
    <>
      <Chips titulo="Categoría" opciones={categorias} elegida={grupoActivo} alElegir={(id) => poner({ grupo: id ?? 'Todas' })} />
      <Chips titulo="Precio del boleto" opciones={[...PRECIOS]} elegida={filtros.precio} alElegir={(id) => poner({ precio: id })} />
      <Chips titulo="Fecha del sorteo" opciones={[...FECHAS]} elegida={filtros.fecha} alElegir={(id) => poner({ fecha: id })} />
      <Chips
        titulo="Cantidad de boletos"
        opciones={[...CANTIDADES]}
        elegida={filtros.boletos}
        alElegir={(id) => poner({ boletos: id })}
        ayuda="Menos boletos, más probabilidad de que salga el tuyo."
      />
      <Chips titulo="Lotería" opciones={LOTERIAS.map((l) => ({ id: l, texto: l }))} elegida={filtros.loteria} alElegir={(id) => poner({ loteria: id })} />
    </>
  );

  return (
    <Marco activa="rifas" pie>
      <div className="cw-pagina cw-f1-c1">
        <div className="cw-contenedor">
          <div className="cw-f1-encabezado">
            <div>
              <h1 className="cl-h1">Rifas</h1>
              {consulta.estado === 'cargando' ? (
                <span className="cl-esqueleto" style={{ width: 120, height: 18 }} aria-label="Cargando" />
              ) : consulta.estado === 'error' && !errorConLista ? null : (
                <span className="cl-dato cl-texto-2" aria-live="polite">
                  {lista.length === 1 ? '1 rifa en venta' : `${miles(lista.length)} rifas en venta`}
                </span>
              )}
            </div>
            <MenuContextual
              etiqueta="Ordenar"
              derecha
              boton={
                <>
                  Ordenar: {ORDENES.find((o) => o.id === orden)?.texto}
                  <Icono nombre="abajo" />
                </>
              }
              opciones={ORDENES}
              elegida={orden}
              alElegir={(id) => poner({ orden: id })}
            />
          </div>
          <p className="cl-responsable cw-f1-responsable-izq cw-f1-m8">Juega con responsabilidad · +18 · Aplican condiciones</p>

          <div className="cw-f1-filtros-fila cw-f1-m16">
            <button type="button" className="cl-chip" aria-haspopup="dialog" onClick={() => setHoja(true)}>
              <Icono nombre="filtro" tam={20} />
              {activos > 0 ? `Filtros · ${activos}` : 'Filtros'}
            </button>
            {categorias.slice(0, 5).map((c) => (
              <button key={c.id} type="button" className="cl-chip" aria-pressed={grupoActivo === c.id} onClick={() => poner({ grupo: c.id })}>
                {c.texto}
              </button>
            ))}
          </div>

          <div className="cw-reticula cw-f1-m24">
            <aside className="cw-c3 cw-f1-filtros" aria-label="Filtros">
              <div className="cw-f1-entre">
                <h2 className="cl-h3">Filtros</h2>
                <button className="cl-btn cl-btn--texto cw-f1-btn-corto" type="button" disabled={activos === 0} onClick={limpiar}>
                  Limpiar
                </button>
              </div>
              {panelFiltros}
            </aside>
            <section className="cw-c9" aria-label="Resultados">
              {errorConLista && (
                <Aviso tipo="error" className="cw-f1-aviso-lista">
                  No pudimos actualizar. Mostramos lo último que cargó.
                </Aviso>
              )}
              {consulta.estado === 'cargando' && !ultimo ? (
                <Esqueletos />
              ) : consulta.estado === 'error' && !errorConLista ? (
                <div className="cw-f1-estado-zona" role="alert">
                  <span className="cl-icono-caja">
                    <Icono nombre="alerta" />
                  </span>
                  <h2 className="cl-h3">No pudimos cargar las rifas</h2>
                  <p className="cl-cuerpo cl-texto-2">Revisa tu conexión e inténtalo de nuevo.</p>
                  <button className="cl-btn cl-btn--secundario" type="button" onClick={consulta.recargar}>
                    Reintentar
                  </button>
                </div>
              ) : lista.length === 0 ? (
                <div className="cw-f1-estado-zona">
                  <span className="cl-icono-caja">
                    <Icono nombre="buscar" />
                  </span>
                  {busqueda && activos === 0 ? (
                    <>
                      <h2 className="cl-h3">No encontramos rifas para &quot;{busqueda}&quot;</h2>
                      <p className="cl-cuerpo cl-texto-2">Revisa cómo lo escribiste o busca por categoría.</p>
                    </>
                  ) : (
                    <>
                      <h2 className="cl-h3">No hay rifas con estos filtros</h2>
                      <p className="cl-cuerpo cl-texto-2">Prueba con otro precio u otra fecha de sorteo.</p>
                      <button className="cl-btn cl-btn--secundario" type="button" onClick={limpiar}>
                        Quitar filtros
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <ul className="cw-f1-resultados">
                  {lista.map((r) => (
                    <Tarjeta key={r.id} rifa={r} guardada={guardadas.includes(r.id)} alGuardar={() => guardar(r.id)} />
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
      <Dialogo
        abierto={hoja}
        alCerrar={() => setHoja(false)}
        titulo="Filtros"
        pie={
          <>
            <button className="cl-btn cl-btn--texto" type="button" disabled={activos === 0} onClick={limpiar}>
              Limpiar
            </button>
            <button className="cl-btn cl-btn--principal" type="button" onClick={() => setHoja(false)}>
              {lista.length === 1 ? 'Ver 1 rifa' : `Ver ${miles(lista.length)} rifas`}
            </button>
          </>
        }
      >
        <div className="cw-f1-filtros cw-f1-filtros--hoja">{panelFiltros}</div>
      </Dialogo>
    </Marco>
  );
}
