'use client';

/**
 * C1 · Rifas (tableros Main, RifasBajar, RifasBuscar, RifasFiltradas, RifasOrden, RifasVacio y los de tableta).
 * Desde 1024: filtros fijos a la izquierda y tarjetas a la derecha. Tableta: una fila con Filtros, categorías y orden.
 * Celular: buscador, categorías que se deslizan y orden, como en la app.
 * Las categorías son los grupos de la lista única (`catalogoCategorias`): «Tecnología» = Celulares + Computadores y
 * tecnología. El servidor filtra y ordena todo (grupo, precio, fecha, tramo, lotería y orden); la tarjeta ya trae el
 * rifador, así que no se pide nada por tarjeta.
 * Lugar (tableros LugarCali, LugarVacio y LugarSin): el servidor deja solo las que se pueden comprar desde la ciudad que se
 * mira; con «Cerca de ti» salen por secciones. «Combos» (tablero RifasCombos) es una categoría más: `?grupo=combos`.
 * URL: `?grupo=<código>` (o `?categoria=<nombre del grupo>`, el enlace viejo), `q`, `precio`, `fecha`, `boletos`, `loteria`, `lugar`, `minimo`, `orden`.
 */
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { cantidad, conSeguido, type FiltroRifas, type Rifa } from '@clover/datos-compradores';
import { ConRifas } from '@/locales/control/en-compra';
import { Aviso, Logo, useIdioma } from '@clover/ui-web';
import { Icono, Marco } from '@/locales';
import { BuscadorVivo, Corregido, esSinConexion, FalloBuscar, leerRifas, PreguntarAsistente, ResultadosSinConexion, SeccionRifadores, useHrefAsistente, type ResultadoRifas } from '@/locales/busqueda';
import { FilaRifa, Lista } from '@/locales/busqueda/piezas';
import {
  AvisoFlotante,
  Cargando,
  Columnas,
  Dialogo,
  Encabezado,
  Esqueleto,
  EsqueletoTarjetas,
  EstadoCentrado,
  EstadoErrorCarga,
  EstadoSinConexion,
  MenuEmergente,
  OpcionMenu,
  TarjetaDeRifa,
} from '@/locales/kit';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useInvitado } from '@/datos/invitado';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { chipsDeGrupos, useSinRed } from '@/locales/f1/comun';
import { useLugar, type Ciudad } from '@/locales/compra2026/ciudad';
import { AvisoCiudad, AvisoViaje, BotonCiudad, DialogoLugar } from '@/locales/compra2026/lugar';
import { IconoLugar } from '@/locales/compra2026/iconos';
import { porCercania } from '@/locales/compra2026/lugar-texto';
import { EnVivoEnRifas } from '@/locales/vivo/lista';

type Orden = 'para-ti' | 'cerca' | 'cercano' | 'precio' | 'vendidas' | 'recientes';
const ORDENES: { id: Orden; texto: string; apoyo?: string }[] = [
  { id: 'para-ti', texto: 'Para ti', apoyo: 'Según tus intereses' },
  { id: 'cerca', texto: 'Cerca de ti' },
  { id: 'cercano', texto: 'Sorteo más próximo' },
  { id: 'precio', texto: 'Precio más bajo' },
  { id: 'vendidas', texto: 'Más vendidas' },
  { id: 'recientes', texto: 'Nuevas' },
];
const ORDEN_REPO: Record<Orden, NonNullable<FiltroRifas['orden']>> = {
  'para-ti': 'recomendadas',
  // La página parte la lista en secciones con el lugar de cada rifa; el orden ya viene del servidor.
  cerca: 'cercania',
  cercano: 'sorteo_cercano',
  precio: 'precio_menor',
  vendidas: 'mas_vendidas',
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

/** El tamaño de la rifa ya no es fijo: se elige por tramos (`cantidadMin` y `cantidadMax`, extremos incluidos). */
const CANTIDADES = [
  { id: 'hasta-100', texto: 'Hasta 100', min: undefined, max: 100 },
  { id: 'hasta-1000', texto: 'Hasta 1.000', min: 101, max: 1000 },
  { id: 'hasta-10000', texto: 'Hasta 10.000', min: 1001, max: 10000 },
  { id: 'mas-10000', texto: 'Más de 10.000', min: 10001, max: undefined },
] as const;

/** «Combos» va con las categorías, pero no es un grupo de la lista única. */
const COMBOS = 'combos';
/** Para revisar el diseño de «¿Estás en Cali?» con `?estado=viaje`. */
const CALI: Ciudad = { municipio: '76001', nombre: 'Cali', departamento: 'Valle del Cauca', origen: 'dispositivo' };
const MINIMO = [{ id: 'no', texto: 'Sin mínimo' }] as const;
type Alcance = 'municipio' | 'departamento' | 'pais';

const LOTERIAS = ['Medellín', 'Manizales', 'Bogotá', 'Boyacá', 'Tolima', 'Huila'] as const;

interface Filtros {
  /** Código del grupo (o su nombre, si llegó por el enlace viejo `?categoria=`); `null` = «Todas». */
  grupo: string | null;
  precio: string | null;
  fecha: string | null;
  boletos: string | null;
  loteria: string | null;
  /** Dónde se vende: `municipio`, `departamento` o `pais`. */
  lugar: string | null;
  /** `no`: solo las que se compran de a un boleto. */
  minimo: string | null;
}

function leerFiltros(p: URLSearchParams): Filtros {
  const categoria = p.get('categoria');
  return {
    grupo: p.get('grupo') || (categoria && categoria !== 'Todas' ? categoria : null),
    precio: p.get('precio'),
    fecha: p.get('fecha'),
    boletos: p.get('boletos'),
    loteria: p.get('loteria'),
    lugar: p.get('lugar'),
    minimo: p.get('minimo'),
  };
}

/** Lo que se le pide al servidor: él filtra y ordena; la app no vuelve a filtrar. */
function filtroRepo(f: Filtros, busqueda: string, orden: Orden, ahora: number, desde: Ciudad | null): FiltroRifas {
  const precio = PRECIOS.find((x) => x.id === f.precio);
  const fechaF = FECHAS.find((x) => x.id === f.fecha);
  const cant = CANTIDADES.find((x) => x.id === f.boletos);
  const loteria = LOTERIAS.find((l) => l === f.loteria);
  const dia = (n: number) => new Date(ahora + n * DIA).toISOString();
  return {
    ...(f.grupo === COMBOS ? { combos: true } : f.grupo ? { grupo: f.grupo } : {}),
    ...(f.minimo === 'no' ? { sinMinimo: true } : {}),
    // La ciudad del registro la sabe el servidor: solo se manda la elegida para mirar o la que se encontró sola.
    ...(desde ? { municipio: desde.municipio } : {}),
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

/** Un grupo de filtros: se elige uno, y al volver a tocarlo se quita. En celular se ven como pastillas. */
function Grupo({
  titulo,
  opciones,
  elegida,
  alElegir,
  ayuda,
}: {
  titulo: string;
  opciones: readonly { id: string; texto: string }[];
  elegida: string | null;
  alElegir: (id: string | null) => void;
  ayuda?: string;
}) {
  const { t } = useIdioma();
  return (
    <fieldset className="cw-filtro">
      <legend>{t(titulo)}</legend>
      <div className="cw-filtro__opciones">
        {opciones.map((o) => (
          <label key={o.id} className="cw-filtro__opcion">
            <input type="checkbox" checked={elegida === o.id} onChange={() => alElegir(elegida === o.id ? null : o.id)} />
            <span>{t(o.texto)}</span>
          </label>
        ))}
      </div>
      {ayuda && <p>{t(ayuda)}</p>}
    </fieldset>
  );
}

/** El buscador del celular: en tableta y escritorio va en la barra superior. */
function BuscadorCelular({ q, filtros, alBuscar, alFiltrar }: { q: string; filtros: number; alBuscar: (q: string) => void; alFiltrar?: () => void }) {
  return <BuscadorVivo celular className="cw-solo-celular" q={q} alBuscar={alBuscar} alBorrar={() => alBuscar('')} filtros={filtros} {...(alFiltrar ? { alFiltrar } : {})} />;
}

/** El Asistente, al final de la lista. `cartas` dice cuántas tarjetas normales van antes, para llenar justo la última fila. */
function InvitacionAsistente({ href, cartas }: { href: string; cartas: number }) {
  const { t } = useIdioma();
  // Sin cuenta, el botón Trébol de la página es «Ingresar o crear cuenta».
  const { comprador } = useSesion();
  return (
    <li className="cw-asistente cl-bloque--negro cw-solo-escritorio" data-resto={cartas % 12}>
      <Logo variante="simbolo_negativo_sinfondo" alto={40} alt="" />
      <h2>{t('¿Qué premio estás buscando?')}</h2>
      <p>{t('Cuéntale al Asistente y te muestra las rifas que se parecen.')}</p>
      <div className="cw-asistente__pie">
        <Link className={`cl-btn ${comprador ? 'cl-btn--compra' : 'cl-btn--secundario'}`} href={href}>
          {t('Preguntarle')}
          <Icono nombre="adelante" />
        </Link>
        <span>{t('Es una inteligencia artificial')}</span>
      </div>
    </li>
  );
}

/** Al final de los combos, en vez del Asistente: qué es un combo. */
function QueEsUnCombo({ cartas }: { cartas: number }) {
  const { t } = useIdioma();
  return (
    <li className="cw-asistente cw-combo-que cl-bloque--pino" data-resto={cartas % 12}>
      <span className="cl-icono-caja cl-icono-caja--l">
        <IconoLugar nombre="corona" />
      </span>
      <h2>{t('Un boleto, todos los premios')}</h2>
      <p>{t('En un combo gana una sola persona y se lleva todo. Cada premio lo revisamos por aparte, y cada uno tiene su fecha de entrega.')}</p>
    </li>
  );
}

/** «Solo en Cali 1»: una sección de las rifas por cercanía. */
function SeccionLugar({ titulo, cuantas, enlace, children }: { titulo: string; cuantas: number; enlace?: ReactNode; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <section className="cw-c1__lugar">
      <div className="cw-c1__lugar-cabeza">
        <h2>
          {t(titulo)} <span>{cuantas}</span>
        </h2>
        {enlace}
      </div>
      <ul className="cw-rejilla cw-c1__lista">{children}</ul>
    </section>
  );
}

function CargandoLista() {
  const { t } = useIdioma();
  return (
    <Cargando etiqueta={t('Cargando rifas')}>
      <span className="cw-c1__esq-destacada">
        <span className="cl-esqueleto" />
        <span>
          <Esqueleto ancho="50%" alto={28} />
          <Esqueleto ancho="80%" alto={28} />
          <Esqueleto ancho="60%" alto={48} />
          <Esqueleto alto={48} />
        </span>
      </span>
      <EsqueletoTarjetas cuantas={3} className="cw-rejilla cw-c1__lista" />
    </Cargando>
  );
}

export default function PaginaRifas() {
  return (
    <ConRifas seccion="rifas">
      <Catalogo />
    </ConRifas>
  );
}

function Catalogo() {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const demo = useDemo();
  const sinRed = useSinRed() || params.get('red') === 'no';
  const { comprador } = useSesion();
  const filtros = leerFiltros(params);
  const busqueda = params.get('q')?.trim() ?? '';
  /** «Buscar «labadora» tal como está»: sin arreglar la letra. */
  const tal = params.get('tal') === '1';
  const orden = (ORDENES.find((o) => o.id === params.get('orden'))?.id ?? 'para-ti') as Orden;
  const { intereses: sinCuenta } = useInvitado();
  const suyas = useConsulta((r) => r.rifasGuardadas().catch((): string[] => []), [comprador?.id]);
  const [cambios, setCambios] = useState<Record<string, boolean>>({});
  const guardada = (id: string) => cambios[id] ?? suyas.datos?.includes(id) ?? false;
  const [hoja, setHoja] = useState<'filtros' | 'orden' | null>(null);
  const cerrarHoja = useCallback(() => setHoja(null), [setHoja]);
  const [fallo, setFallo] = useState(false);
  const [ultimo, setUltimo] = useState<ResultadoRifas | null>(null);
  const [ahora] = useState(() => Date.now());

  const { ciudad, paraBuscar, listo: lugarListo } = useLugar();
  const [eligiendo, setEligiendo] = useState(false);
  const filtro = filtroRepo(filtros, busqueda, orden, ahora, paraBuscar);
  const consulta = useConsulta((r) => leerRifas(r, filtro, tal), [filtro, tal]);
  // Los grupos de la lista única; si no cargan, queda solo «Todas» y los filtros siguen sirviendo.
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
    // Lo nuevo que se busca se vuelve a corregir si hace falta.
    if ('q' in cambios) p.delete('tal');
    const q = p.toString();
    router.replace(q ? `${ruta}?${q}` : ruta, { scroll: false });
  };

  const opcionesLugar = ciudad
    ? [
        { id: 'municipio', texto: `Solo ${ciudad.nombre}` },
        { id: 'departamento', texto: ciudad.departamento },
        { id: 'pais', texto: 'Todo el país' },
      ]
    : [];
  const limpiar = () => poner({ grupo: null, precio: null, fecha: null, boletos: null, loteria: null, lugar: null, minimo: null });
  const puestos = [
    { clave: 'lugar', texto: opcionesLugar.find((x) => x.id === filtros.lugar)?.texto },
    { clave: 'precio', texto: PRECIOS.find((x) => x.id === filtros.precio)?.texto },
    { clave: 'minimo', texto: MINIMO.find((x) => x.id === filtros.minimo)?.texto },
    { clave: 'fecha', texto: FECHAS.find((x) => x.id === filtros.fecha)?.texto },
    { clave: 'boletos', texto: CANTIDADES.find((x) => x.id === filtros.boletos)?.texto, sufijo: ' boletos' },
    { clave: 'loteria', texto: LOTERIAS.find((l) => l === filtros.loteria) },
  ].filter((x) => x.texto);
  const activos = puestos.length + (filtros.grupo ? 1 : 0);

  const grupos = catalogo.estado === 'listo' ? catalogo.datos.grupos : null;
  const intereses = comprador?.intereses ?? sinCuenta;
  const categorias = useMemo(() => {
    const [todas, ...resto] = chipsDeGrupos(grupos ?? [], intereses);
    return [...(todas ? [todas] : []), { id: COMBOS, texto: 'Combos' }, ...resto];
  }, [grupos, intereses]);
  // La categoría activa: por código, o por nombre si llegó por `?categoria=`.
  const grupoActivo = filtros.grupo ? (categorias.find((c) => c.id === filtros.grupo || c.texto === filtros.grupo)?.id ?? filtros.grupo) : 'Todas';

  const errorConLista = consulta.estado === 'error' && ultimo !== null;
  const cargando = consulta.estado === 'cargando' && !ultimo;
  const actualizando = consulta.estado === 'cargando' && ultimo !== null;
  const datos = consulta.estado === 'listo' ? consulta.datos : ultimo;
  const deLugar = filtros.lugar as Alcance | null;
  const lista = datos && demo !== 'vacio' ? (deLugar ? datos.rifas.filter((r) => (r.lugar?.tipo ?? 'pais') === deLugar) : datos.rifas) : [];
  const asistente = useHrefAsistente();
  // Los rifadores y las parecidas son de lo buscado, sin filtros de por medio.
  const hallazgo = busqueda && activos === 0 && demo !== 'vacio' ? datos?.hallazgo : undefined;
  const buscado = hallazgo?.corregido ?? busqueda;
  const rifadores = hallazgo?.rifadores;
  const similares = datos?.parecidas ?? [];
  const rifadoresParecidos = hallazgo?.parecidas?.rifadores ?? [];
  const deVerdad = hallazgo?.parecidas?.son === 'parecidas';
  // Por su código también sale una que ya no está en venta.
  const cerradas = hallazgo?.rifas.items.filter((r) => r.estado !== 'en_venta') ?? [];
  const algoHallado = lista.length + cerradas.length + (rifadores?.total ?? 0) > 0;
  const algoParecido = similares.length + rifadoresParecidos.length > 0;
  const alSeguir = (id: string, si: boolean) => {
    if (datos?.hallazgo) consulta.poner({ ...datos, hallazgo: conSeguido(datos.hallazgo, id, si) });
  };

  const guardar = async (id: string) => {
    const nueva = !guardada(id);
    const poner = (si: boolean) => setCambios((c) => ({ ...c, [id]: si }));
    poner(nueva);
    try {
      await repo.guardarRifa(id, nueva);
    } catch {
      poner(!nueva);
      setFallo(true);
    }
  };

  // Falló una búsqueda: lo último que cargó, si es la conexión; si no, se dice y se puede repetir.
  if (consulta.estado === 'error' && busqueda) {
    return (
      <Marco activa="rifas" pie>
        <div className="cw-pagina cw-contenedor cw-c1">
          <Encabezado titulo={`«${busqueda}»`} />
          <BuscadorCelular q={busqueda} filtros={0} alBuscar={(q) => poner({ q: q.trim() || null })} />
          {sinRed || esSinConexion(consulta.error) ? (
            <ResultadosSinConexion q={busqueda} alReintentar={consulta.recargar} />
          ) : (
            <FalloBuscar alReintentar={consulta.recargar} alVerTodas={() => router.push('/rifas')} />
          )}
        </div>
      </Marco>
    );
  }

  // Falló y no hay nada que mostrar: el estado ocupa toda la página.
  if (consulta.estado === 'error' && !ultimo) {
    return (
      <Marco activa="rifas" pie>
        <div className="cw-pagina cw-contenedor cw-c1 cw-c1--estado">
          {sinRed ? <EstadoSinConexion alReintentar={consulta.recargar} /> : <EstadoErrorCarga alReintentar={consulta.recargar} />}
        </div>
      </Marco>
    );
  }

  // Se buscó algo que no hay, sin filtros de por medio: también ocupa toda la página. En celular el buscador sigue ahí.
  if (busqueda && activos === 0 && consulta.estado === 'listo' && !algoHallado && !algoParecido) {
    return (
      <Marco activa="rifas" pie>
        <div className="cw-pagina cw-contenedor cw-c1 cw-c1--estado">
          <BuscadorCelular q={busqueda} filtros={0} alBuscar={(q) => poner({ q: q.trim() || null })} />
          <EstadoCentrado
            icono="buscar"
            titulo={t('Nada con ese nombre')}
            texto={t('Prueba con otra palabra o quita algún filtro.')}
            acciones={
              <>
                <button type="button" className="cl-btn" onClick={() => router.push('/rifas')}>
                  {t('Ver todas las rifas')}
                </button>
                <Link className="cl-btn cl-btn--secundario" href={asistente}>
                  {t('Preguntarle al Asistente')}
                </Link>
              </>
            }
          />
        </div>
      </Marco>
    );
  }

  const chipsCategoria = (cuales: typeof categorias) =>
    cuales.map((c) => (
      <button key={c.id} type="button" className="cl-chip" aria-pressed={grupoActivo === c.id} onClick={() => poner({ grupo: grupoActivo === c.id ? 'Todas' : c.id })}>
        {t(c.texto)}
      </button>
    ));

  const panelFiltros = (
    <>
      <div className="cw-c1__categorias" role="group" aria-label={t('Categoría')}>
        {chipsCategoria(categorias)}
      </div>
      <div className="cw-c1__grupos">
        {opcionesLugar.length > 0 && <Grupo titulo={t('Dónde se vende')} opciones={opcionesLugar} elegida={filtros.lugar} alElegir={(id) => poner({ lugar: id })} />}
        <Grupo titulo={t('Precio del boleto')} opciones={PRECIOS} elegida={filtros.precio} alElegir={(id) => poner({ precio: id })} />
        <Grupo titulo={t('Compra mínima')} opciones={MINIMO} elegida={filtros.minimo} alElegir={(id) => poner({ minimo: id })} />
        <Grupo titulo={t('Fecha del sorteo')} opciones={FECHAS} elegida={filtros.fecha} alElegir={(id) => poner({ fecha: id })} />
        <Grupo
          titulo={t('Cantidad de boletos')}
          opciones={CANTIDADES}
          elegida={filtros.boletos}
          alElegir={(id) => poner({ boletos: id })}
          ayuda={t('Menos boletos, más probabilidad de que salga el tuyo.')}
        />
        <Grupo titulo={t('Lotería')} opciones={LOTERIAS.map((l) => ({ id: l, texto: l }))} elegida={filtros.loteria} alElegir={(id) => poner({ loteria: id })} />
      </div>
    </>
  );

  const nombreOrden = ORDENES.find((o) => o.id === orden)?.texto;
  const apoyoOrden = (o: (typeof ORDENES)[number]) => (o.id === 'cerca' && ciudad ? `Primero las de ${ciudad.nombre} y ${ciudad.departamento}` : o.apoyo);
  const opcionesOrden = (nombre: string) =>
    ORDENES.map((o) => (
      <OpcionMenu key={o.id} nombre={nombre} apoyo={apoyoOrden(o)} elegida={orden === o.id} alElegir={() => poner({ orden: o.id })}>
        {t(o.texto)}
      </OpcionMenu>
    ));

  const paraTi = Boolean(comprador) && !busqueda && activos === 0 && orden === 'para-ti';
  const enCombos = filtros.grupo === COMBOS;
  // Por cercanía: secciones. Sin nada de la ciudad ni del departamento, la lista normal con su aviso.
  const cerca = orden === 'cerca' && ciudad && !busqueda && !deLugar ? porCercania(lista) : null;
  const sinLocales = cerca !== null && !cargando && lista.length > 0 && cerca.municipio.length === 0 && cerca.departamento.length === 0;
  const porSecciones = cerca !== null && !sinLocales;
  const sinCiudad = lugarListo && !ciudad && !busqueda;
  const conDestacada = (orden === 'para-ti' || sinLocales) && lista.length > 0;
  const enCiudad = ciudad ? ` en ${ciudad.nombre}` : '';
  // «2 rifadores y 2 rifas en venta», cada parte en su idioma.
  const apoyoBuscar = () => {
    if (!algoHallado) return `${t('No encontramos ese premio.')} ${t(deVerdad || !similares.length ? 'Esto es lo más parecido.' : 'Mientras tanto, mira lo que se está rifando.')}`;
    const quienes = rifadores?.total ? t(cantidad(rifadores.total, 'rifador', 'rifadores')) : '';
    if (!lista.length && !cerradas.length) return `${quienes}. ${t('Hoy no hay rifas en venta con eso')}.`;
    return [quienes, lista.length ? t(`${cantidad(lista.length, 'rifa')} en venta`) : ''].filter(Boolean).join(` ${t('y')} `);
  };
  const apoyo = enCombos
    ? cantidad(lista.length, 'rifa con varios premios', 'rifas con varios premios')
    : sinLocales
      ? `${cantidad(lista.length, 'rifa')} que puedes comprar en ${ciudad?.nombre}`
      : porSecciones
        ? `${cantidad(lista.length, 'rifa')} que puedes ver en ${ciudad?.nombre}`
        : sinCiudad && activos === 0
          ? `${cantidad(lista.length, 'rifa')} de todo el país`
          : `${cantidad(lista.length, 'rifa')} ${paraTi ? `para ti${enCiudad}` : activos === 0 && !busqueda && ciudad ? enCiudad.trim() : 'en venta'}`;
  const tarjeta = (r: Rifa, destacada = false) => (
    <li key={r.id} className={destacada ? 'cw-c1__destacada' : undefined}>
      <TarjetaDeRifa rifa={r} destacada={destacada} guardada={guardada(r.id)} alGuardar={() => guardar(r.id)} />
    </li>
  );

  return (
    <Marco activa="rifas" pie>
      <div className="cw-pagina cw-contenedor cw-c1">
        <Encabezado
          titulo={busqueda ? `«${buscado}»` : t(enCombos ? 'Combos' : 'Rifas')}
          apoyo={
            <span aria-live="polite">
              {cargando ? <Esqueleto ancho={140} alto={16} /> : hallazgo ? apoyoBuscar() : t(apoyo)}
            </span>
          }
          acciones={
            <>
            {/* En celular lo buscado necesita el ancho. */}
            {!busqueda && <BotonCiudad className="cw-solo-celular" />}
            <MenuEmergente
              className="cw-desde-1024"
              etiqueta={t('Ordenar las rifas')}
              ancho={336}
              boton={(p) => (
                <button type="button" className="cw-c1__orden" {...p}>
                  {t('Ordenar por')} <b>{t(nombreOrden ?? '')}</b>
                  <Icono nombre="abajo" tam={16} />
                </button>
              )}
            >
              {opcionesOrden('orden')}
            </MenuEmergente>
            </>
          }
        />

        <div className="cw-c1__celular cw-solo-celular">
          <BuscadorCelular q={busqueda} filtros={puestos.length} alBuscar={(q) => poner({ q: q.trim() || null })} alFiltrar={() => setHoja('filtros')} />
        </div>

        {!busqueda && activos === 0 && <EnVivoEnRifas />}

        <div className="cw-c1__celular cw-solo-celular">
          <div className="cl-chips" role="group" aria-label={t('Categoría')}>
            {chipsCategoria(categorias)}
          </div>
          <div className="cw-c1__fila-orden">
            <h2>{t(nombreOrden ?? '')}</h2>
            <button type="button" className="cl-enlace" aria-haspopup="dialog" onClick={() => setHoja('orden')}>
              {t('Ordenar')}
            </button>
          </div>
        </div>

        <div className="cw-c1__tableta">
          <button type="button" className="cl-btn cl-btn--compacto" aria-haspopup="dialog" onClick={() => setHoja('filtros')}>
            <Icono nombre="filtro" />
            {t('Filtros')}{puestos.length > 0 && t(` · ${puestos.length}`)}
          </button>
          <div className="cw-c1__tableta-chips" role="group" aria-label={t('Categoría')}>
            {chipsCategoria(categorias)}
          </div>
          <MenuEmergente
            etiqueta={t('Ordenar las rifas')}
            ancho={336}
            boton={(p) => (
              <button type="button" className="cl-btn-icono cl-btn-icono--relleno" aria-label={t(`Ordenar por ${nombreOrden}`)} {...p}>
                <Icono nombre="abajo" tam={20} />
              </button>
            )}
          >
            {opcionesOrden('orden-t')}
          </MenuEmergente>
        </div>

        <Columnas
          ancho={232}
          lado="izquierda"
          etiquetaLateral="Filtros"
          className="cw-c1__columnas"
          lateral={
            <>
              <div className="cw-c1__filtros-cabeza">
                <h2>{t('Filtros')}</h2>
                {activos > 0 && (
                  <button type="button" className="cl-enlace" onClick={limpiar}>
                    {t('Limpiar')}
                  </button>
                )}
              </div>
              {panelFiltros}
            </>
          }
        >
          <section className="cw-c1__resultados" aria-label={t('Resultados')} aria-busy={actualizando || undefined}>
            {!comprador && !cargando && !busqueda && (
              <div className="cw-c1__visitante cl-bloque--pino cw-solo-escritorio">
                <div>
                  <h2>{t('Mira todo sin cuenta')}</h2>
                  <p>{t('Solo te pedimos un código cuando vayas a reservar.')}</p>
                </div>
                <Link className="cl-btn cl-btn--compra" href="/ingresar?volver=%2Frifas">
                  {t('Ingresar o crear cuenta')}
                </Link>
              </div>
            )}
            {sinCiudad && !cargando && (
              <div className={`cw-c1__sin-ciudad${comprador ? '' : ' cw-solo-celular'}`}>
                <div>
                  <h2>{t('Solo ves las rifas de todo el país')}</h2>
                  <p>{t('Con tu ciudad te mostramos también las locales.')}</p>
                </div>
                <button type="button" className="cl-btn cl-btn--compra" aria-haspopup="dialog" onClick={() => setEligiendo(true)}>
                  <Icono nombre="ubicacion" />
                  {t('Elegir mi ciudad')}
                </button>
              </div>
            )}
            {sinLocales && (
              <div className="cw-c1__sin-locales">
                <span className="cl-icono-caja">
                  <Icono nombre="ubicacion" />
                </span>
                <div>
                  <h2>{t(`Hoy no hay rifas solo de ${ciudad?.nombre}`)}</h2>
                  <p>{t(lista.length === 1 ? 'Esta se vende en todo el país y la puedes comprar desde ahí.' : `Estas ${lista.length} se venden en todo el país y las puedes comprar desde ahí.`)}</p>
                </div>
              </div>
            )}
            {puestos.length > 0 && (
              <div className="cw-c1__puestos">
                {puestos.map((x) => (
                  <button key={x.clave} type="button" className="cw-c1__puesto" aria-label={t(`Quitar ${x.texto}${x.sufijo ?? ''}`)} onClick={() => poner({ [x.clave]: null })}>
                    {x.texto}
                    {x.sufijo}
                    <Icono nombre="cerrar" tam={16} />
                  </button>
                ))}
                <button type="button" className="cl-enlace" onClick={limpiar}>
                  {t('Quitar filtros')}
                </button>
              </div>
            )}
            {errorConLista && (
              <Aviso tono="alerta" className="cw-c1__aviso">
                {t('No pudimos actualizar. Mostramos lo último que cargó.')}
              </Aviso>
            )}
            {!cargando && hallazgo?.corregido && <Corregido corregido={hallazgo.corregido} q={busqueda} />}
            {!cargando && rifadores && rifadores.items.length > 0 && <SeccionRifadores titulo={t('Rifadores')} rifadores={rifadores.items} total={rifadores.total} q={buscado} alSeguir={alSeguir} />}
            {!cargando && rifadoresParecidos.length > 0 && <SeccionRifadores titulo={t(deVerdad ? 'Rifadores parecidos' : 'Otros rifadores')} rifadores={rifadoresParecidos} total={rifadoresParecidos.length} q={buscado} alSeguir={alSeguir} />}
            {cargando ? (
              <CargandoLista />
            ) : hallazgo && lista.length === 0 ? (
              <>
                {cerradas.length > 0 && (
                  <Lista>
                    {cerradas.map((r) => (
                      <FilaRifa key={r.id} r={r} palabras={[]} />
                    ))}
                  </Lista>
                )}
                {similares.length > 0 && (
                  <>
                    <h2 className="cw-bq-h2">{t(deVerdad ? 'Rifas parecidas' : 'Otras rifas')}</h2>
                    <ul className="cw-rejilla cw-c1__lista">{similares.map((r) => tarjeta(r))}</ul>
                  </>
                )}
                <PreguntarAsistente href={asistente} />
              </>
            ) : lista.length === 0 ? (
              <EstadoCentrado
                nivel={2}
                icono="buscar"
                titulo={activos > 0 ? t('No hay rifas con estos filtros') : t('No hay rifas en venta por ahora')}
                texto={activos > 0 ? t('Prueba con otro precio u otra fecha de sorteo.') : t('Vuelve pronto o cambia de ciudad para ver otras.')}
                acciones={
                  <>
                    {activos > 0 && (
                      <button type="button" className="cl-btn" onClick={limpiar}>
                        {t('Quitar filtros')}
                      </button>
                    )}
                    <Link className="cl-btn cl-btn--secundario" href={asistente}>
                      {t('Preguntarle al Asistente')}
                    </Link>
                  </>
                }
              />
            ) : porSecciones ? (
              <>
                {cerca.municipio.length > 0 && (
                  <SeccionLugar titulo={t(`Solo en ${ciudad?.nombre}`)} cuantas={cerca.municipio.length}>
                    {cerca.municipio.map((r) => tarjeta(r))}
                    <InvitacionAsistente href={asistente} cartas={cerca.municipio.length} />
                  </SeccionLugar>
                )}
                {cerca.departamento.length > 0 && (
                  <SeccionLugar titulo={t(`En ${ciudad?.departamento}`)} cuantas={cerca.departamento.length}>
                    {cerca.departamento.map((r) => tarjeta(r))}
                  </SeccionLugar>
                )}
                {cerca.pais.length > 0 && (
                  <SeccionLugar
                    titulo={t('En todo el país')}
                    cuantas={cerca.pais.length}
                    enlace={
                      cerca.pais.length > 3 && (
                        <button type="button" className="cl-enlace" onClick={() => poner({ lugar: 'pais', orden: null })}>
                          {t(`Ver las ${cerca.pais.length}`)}
                        </button>
                      )
                    }
                  >
                    {cerca.pais.slice(0, 3).map((r) => tarjeta(r))}
                  </SeccionLugar>
                )}
              </>
            ) : (
              <>
                {rifadores && rifadores.items.length > 0 && <h2 className="cw-bq-h2">{t('Rifas')}</h2>}
                <ul className="cw-rejilla cw-c1__lista">
                  {lista.map((r, i) => tarjeta(r, conDestacada && i === 0))}
                  {enCombos ? <QueEsUnCombo cartas={lista.length - (conDestacada ? 1 : 0)} /> : !busqueda && <InvitacionAsistente href={asistente} cartas={lista.length - (conDestacada ? 1 : 0)} />}
                </ul>
                {busqueda && <PreguntarAsistente href={asistente} />}
              </>
            )}
          </section>
        </Columnas>
      </div>

      <Dialogo
        abierto={hoja === 'filtros'}
        alCerrar={cerrarHoja}
        titulo={t('Filtros')}
        ancho
        className="cw-c1__dialogo"
        pie={
          <>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={limpiar}>
              {t('Limpiar')}
            </button>
            <button className="cl-btn" type="button" onClick={cerrarHoja}>
              {t(`Ver ${cantidad(lista.length, 'rifa')}`)}
            </button>
          </>
        }
      >
        {panelFiltros}
      </Dialogo>
      <Dialogo abierto={hoja === 'orden'} alCerrar={cerrarHoja} titulo={t('Ordenar')}>
        <div role="radiogroup" aria-label={t('Ordenar las rifas')}>
          {opcionesOrden('orden-c')}
        </div>
      </Dialogo>
      <DialogoLugar abierto={eligiendo} alCerrar={() => setEligiendo(false)} />
      <AvisoViaje forzar={params.get('estado') === 'viaje' ? CALI : undefined} />
      <AvisoCiudad />
      {fallo && <AvisoFlotante icono="alerta" texto={t('No pudimos guardar el cambio. Inténtalo de nuevo.')} alCerrar={() => setFallo(false)} />}
    </Marco>
  );
}
