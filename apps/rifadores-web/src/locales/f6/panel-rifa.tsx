'use client';

/**
 * R14 · Panel de la rifa. Cuatro pestañas en la misma ruta (`?pestana=numeros|compradores|compartir`): resumen, números,
 * compradores y compartir. Un solo árbol se acomoda a los tres anchos.
 * Previas (`?estado=`): `compartir`, `comprador`, `bloque`, `numeros-error`, `sin-ventas`, `cerradas`, `lectura`, `sin-conexion`, `cargando` y `error`.
 * Todo sale del repositorio: el cierre de ventas lo da la rifa, y los minutos de la reserva, las reglas.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { cadaTanto } from '@clover/tokens/red';
import {
  diasEntre,
  formatearFecha,
  formatearHora,
  formatearPesos,
  tamanoDe,
  type BloqueNumeros,
  type CompraMinima,
  type Conversacion,
  type Entrega,
  type Liquidacion,
  type Pregunta,
  type ReglasRifa,
  type ResultadoSorteo,
  type ResumenVentas,
  type Rifa,
  type Rifador,
  type SelloBoletos,
  type TamanoRifa,
  type Venta,
  type VivoDeRifa,
} from '@clover/datos-rifadores';
import { Boton, BotonIcono, Icono, TextoApp } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante, BarraAccion, CabeceraRifa, Cargando, EsqueletoRifa, EstadoCentrado, etapaDeRifa, FilaMenu, horaAhora, MenuEmergente, MiniaturaPremio, rutasDeRifa, textoCerrada, useCelular, useUltimos, type EtapaRifa } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { garantiasApp, PanelCelular } from './celular/panel';
import { ErrorApp, EstadoApp, SiluetaApp } from './celular/piezas';
import { copiarTexto, rutaConversacion, useRifaId } from './comunes';
import { PestanaCompartir } from './compartir';
import { HORA_ESCENA } from './datos-locales';
import { ventasYaCerradas } from './mapa';
import { DialogoNumero, PestanaNumeros, useMapa } from './mapa-numeros';
import { PestanaCompradores } from './panel-compradores';
import { DialogoComprobantes, DialogoReporte, garantiasDelPanel } from './panel-dialogos';
import { PestanaDonde } from './panel-partes';
import { PestanaResumen, type CifrasPanel } from './panel-resumen';
import { MosaicoCombo } from '../f5/combo-piezas';
import { estaEnVivo, vivoManda } from '../vivo/bloque';

export { formatearCuenta } from './panel-resumen';

/** Compras que se piden de una vez: el tope por página del servidor. */
const COMPRAS = 100;

interface DatosPanel {
  rifa: Rifa;
  ventas: ResumenVentas;
  recientes: Venta[];
  bloques: BloqueNumeros[];
  tamano: TamanoRifa;
  reglas: ReglasRifa;
  hoy: string;
  rifador: Rifador;
  conversaciones: Conversacion[];
  preguntas: Pregunta[];
  resultado: ResultadoSorteo | null;
  entrega: Entrega | null;
  liquidacion: Liquidacion | null;
  /** Sello público de los boletos; `null` si todavía no hay datos. */
  sello: SelloBoletos | null;
  /** El en vivo de la rifa; solo mientras está en venta. */
  vivo: VivoDeRifa | null;
  leido: string;
}

type Pestana = 'resumen' | 'numeros' | 'compradores' | 'compartir' | 'donde';
const PESTANAS: readonly Exclude<Pestana, 'donde'>[] = ['resumen', 'numeros', 'compradores', 'compartir'];
const NOMBRES: Record<Pestana, string> = { resumen: 'Resumen', numeros: 'Números', compradores: 'Compradores', compartir: 'Compartir', donde: 'Dónde se vende' };
const PESTANA_DE_ESTADO: Record<string, Pestana> = { compartir: 'compartir', comprador: 'numeros', bloque: 'numeros', 'numeros-error': 'numeros' };

export function PanelRifa() {
  const id = useRifaId();
  const variante = useVariante();
  const repo = useRepositorio();
  const celular = useCelular();
  const carga = useDatos<DatosPanel>(async (r) => {
    const [rifa, ventas, recientes, bloques, reglas, sesion, rifador, conversaciones, preguntas, resultado, sello, vivo] = await Promise.all([
      r.obtenerRifa(id),
      r.obtenerVentas(id),
      r.listarVentasRecientes(id, COMPRAS),
      r.obtenerBloques(id),
      r.obtenerReglas(),
      r.obtenerSesion(),
      r.obtenerRifador(),
      r.listarConversaciones(),
      r.listarPreguntas().catch(() => []),
      r.obtenerResultado(id),
      // El sello no debe tumbar el panel: si no se puede leer, la fila dice que aún no hay datos.
      r.obtenerSello(id).catch(() => null),
      r.obtenerVivo(id).catch(() => null),
    ]);
    const fin = variante === 'lectura' || etapaDeRifa(rifa.estado) === 'terminada';
    const [entrega, liquidacion] = fin ? await Promise.all([r.obtenerEntrega(id).catch(() => null), r.obtenerLiquidacion(id).catch(() => null)]) : [null, null];
    return {
      rifa, ventas, recientes, bloques, reglas, rifador, conversaciones, preguntas, resultado, sello, entrega, liquidacion, vivo,
      tamano: tamanoDe(rifa.boletos, reglas.tamanos),
      hoy: sesion?.hoy ?? '',
      // La hora de la escena solo vale con la fuente de ejemplo; con la API, la hora real de la consulta.
      leido: r.origen === 'ejemplo' ? HORA_ESCENA : horaAhora(),
    };
  }, [id, variante === 'lectura']);
  const { datos, viejo } = useUltimos(carga);

  const noExiste = carga.estado === 'error' && !datos && carga.codigo === 'no-encontrado';
  const fallo = variante === 'error' || (carga.estado === 'error' && !datos);
  if (celular && (noExiste || fallo || variante === 'cargando' || !datos)) {
    return (
      <Marco activo="rifas" sinBarra="celular" celular={{ atras: '/rifas' }} claseContenido="rwa rwa--14">
        {noExiste ? (
          <EstadoApp nivel={1} icono="buscar" titulo="No encontramos esta rifa" texto="Revisa el enlace, o búscala en tus rifas." acciones={<Boton href="/rifas" comoEnlace={Link}><TextoApp>Ver mis rifas</TextoApp></Boton>} />
        ) : fallo ? (
          <ErrorApp nivel={1} titulo="No pudimos abrir tu rifa" texto="La venta sigue andando. Revisa tu conexión e intenta de nuevo." alReintentar={carga.recargar} />
        ) : (
          <SiluetaApp etiqueta="Cargando tu rifa" />
        )}
      </Marco>
    );
  }

  // La rifa no existe o es de otra cuenta: reintentar no sirve.
  if (noExiste) {
    return (
      <Marco activo="rifas" celular={{ atras: '/rifas' }}>
        <EstadoCentrado icono="buscar" titulo="No encontramos esta rifa" texto="Revisa el enlace, o búscala en tus rifas." acciones={<Boton href="/rifas" comoEnlace={Link}>Ver mis rifas</Boton>} />
      </Marco>
    );
  }
  if (fallo) {
    return (
      <Marco activo="rifas" celular={{ atras: '/rifas' }}>
        <EstadoCentrado tono="error" icono="sin-red" titulo="No pudimos abrir tu rifa" texto="La venta sigue andando. Revisa tu conexión e intenta de nuevo." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
      </Marco>
    );
  }
  if (variante === 'cargando' || !datos) {
    return (
      <Marco activo="rifas" celular={{ atras: '/rifas' }}>
        <Cargando etiqueta="Cargando tu rifa">
          <EsqueletoRifa />
          <div className="rw-p-esq">
            <div>
              <span className="cl-esqueleto rw-p-esq__bloque" />
              <span className="cl-esqueleto rw-p-esq__fila" />
              <span className="cl-esqueleto rw-p-esq__lista" />
            </div>
            <span className="cl-esqueleto rw-p-esq__lateral" />
          </div>
        </Cargando>
      </Marco>
    );
  }
  return <Panel key={`${repo.origen}-${datos.rifa.id}`} d={datos} viejo={viejo || variante === 'sin-conexion'} variante={variante} recargar={carga.recargar} />;
}

// ---------------------------------------------------------------- cierre de ventas

function hoyNavegador(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function segundosEntre(desdeFecha: string, desdeHora: string, hastaFecha: string, hastaHora: string): number {
  const s = (h: string) => {
    const [a, b] = h.split(':').map(Number) as [number, number];
    return a * 3600 + b * 60;
  };
  return Math.max(0, diasEntre(desdeFecha, hastaFecha) * 86_400 + s(hastaHora) - s(desdeHora));
}

// ---------------------------------------------------------------- panel

function Panel({ d, viejo, variante, recargar }: { d: DatosPanel; viejo: boolean; variante: string; recargar: () => void }) {
  // El mínimo que se acaba de bajar, sin volver a leer todo el panel.
  const [minima, setMinima] = useState<{ valor: CompraMinima | undefined } | null>(null);
  const rifa = useMemo<Rifa>(() => {
    if (!minima) return d.rifa;
    const { compraMinima: _antes, ...resto } = d.rifa;
    return minima.valor ? { ...resto, compraMinima: minima.valor } : resto;
  }, [d.rifa, minima]);
  const { recientes, reglas, hoy, rifador, conversaciones, resultado, tamano } = d;
  const repo = useRepositorio();
  const enCelular = useCelular();
  const escena = repo.origen === 'ejemplo';
  const pedida = useSearchParams().get('pestana');
  const [vivas, setVivas] = useState<{ de: DatosPanel; ventas: ResumenVentas; hora: string; fallo: boolean } | null>(null);
  const actuales = vivas && vivas.de === d ? vivas : { ventas: d.ventas, hora: d.leido, fallo: false };
  const { ventas } = actuales;
  const [aviso, setAviso] = useState<string | null>(null);
  const [capa, setCapa] = useState<'comprobantes' | 'reporte' | null>(null);

  // Manda el estado de la rifa; `?estado=` solo lo adelanta para ver el ejemplo.
  const real = etapaDeRifa(rifa.estado);
  const etapa: EtapaRifa = variante === 'lectura' ? 'terminada' : variante === 'cerradas' ? 'cerrada' : real;
  const cerrada = etapa === 'cerrada' || etapa === 'terminada' || ventasYaCerradas(rifa.estado);
  const enVenta = etapa === 'venta';

  // Se actualiza solo cada 30 segundos, sin mover la pantalla. Si la rifa cambió de estado (cerró, se sorteó), se lee todo de nuevo.
  const sigue = enVenta || (!escena && etapa === 'cerrada');
  useEffect(() => {
    if (!sigue) return;
    return cadaTanto(() => {
      repo.obtenerVentas(rifa.id).then(
        (v) => {
          if (v.estado && v.estado !== d.rifa.estado) return recargar();
          setVivas({ de: d, ventas: v, hora: escena ? HORA_ESCENA : horaAhora(), fallo: false });
        },
        () => setVivas((a) => ({ ...(a && a.de === d ? a : { de: d, ventas: d.ventas, hora: d.leido }), fallo: true })),
      );
    }, 30_000);
  }, [repo, rifa.id, escena, sigue, d, recargar]);

  const ventasPorNumero = useMemo(() => {
    const m = new Map<number, Venta>();
    for (const v of recientes) for (const n of v.boletos) m.set(n, v);
    return m;
  }, [recientes]);
  const numeroInicial = recientes[0]?.boletos[0] ?? null;
  const ganador = cerrada && resultado?.vendido ? resultado.boletoGanador : null;
  const m = useMapa({
    rifa,
    cifras: tamano.cifras,
    bloques: d.bloques,
    ventasPorNumero,
    numeroInicial: ganador ?? numeroInicial,
    abierto: variante === 'bloque' || variante === 'numeros-error',
    sinCarga: variante === 'numeros-error',
    detalleInicial: variante === 'comprador' ? numeroInicial : null,
    cierre: { cerrada, ganador },
  });

  const sinVentas = variante === 'sin-ventas';
  const vendidos = sinVentas ? 0 : variante === 'minimo-ultimos' ? rifa.boletos - 3 : cerrada ? (resultado?.vendidosAlCierre ?? ventas.vendidos) : ventas.vendidos;
  const reservados = sinVentas || cerrada || variante === 'minimo-ultimos' ? 0 : ventas.reservados;
  const cifras: CifrasPanel = {
    vendidos,
    reservados,
    disponibles: sinVentas || cerrada || variante === 'minimo-ultimos' ? rifa.boletos - vendidos : ventas.disponibles,
    recaudo: cerrada || sinVentas || variante === 'minimo-ultimos' ? vendidos * rifa.precio : ventas.recaudo,
    hoy: ventas.hoy,
  };
  const compradores = sinVentas ? 0 : ventas.compradoresDistintos;

  const cierre = (cerrada ? resultado?.ventasCerradas : undefined) || rifa.cierreVentas || undefined;
  const [segundosCierre] = useState(() => {
    if (!rifa.cierreVentas) return null;
    if (escena) return segundosEntre(hoy || hoyNavegador(), HORA_ESCENA, rifa.cierreVentas.slice(0, 10), formatearHora(rifa.cierreVentas));
    return Math.max(0, Math.floor((Date.parse(rifa.cierreVentas) - Date.now()) / 1000));
  });

  const canal = rutaConversacion(conversaciones, (c) => c.tipo === 'canal' && c.rifaId === rifa.id);
  const rutas = rutasDeRifa(rifa, canal);
  const visibles = PESTANAS.filter((p) => p !== 'compartir' || enVenta);
  const elegida = (PESTANAS as readonly string[]).includes(pedida ?? '') ? (pedida as Pestana) : (PESTANA_DE_ESTADO[variante] ?? 'resumen');
  const pestana: Pestana = pedida === 'donde' && enVenta ? 'donde' : (visibles as readonly Pestana[]).includes(elegida) ? elegida : 'resumen';
  const garantias = (enCelular ? garantiasApp : garantiasDelPanel)(rifa, rifador, reglas);
  const sinResponder = d.preguntas.filter((p) => p.rifaId === rifa.id && !p.respuesta).length;
  const rutaSorteo = `${rutas.sorteo}${variante === 'cerradas' ? '?estado=cerradas' : ''}`;
  const vivo = enVenta ? d.vivo : null;
  // Un solo botón Trébol por vista: con el del en vivo a la vista, «Compartir» baja de tono.
  const compartirClase = `cl-btn ${pestana === 'resumen' && vivoManda(vivo) ? 'cl-btn--secundario' : 'cl-btn--compra'}`;
  const router = useRouter();
  const cerrarCapa = useCallback(() => setCapa(null), [setCapa]);
  const { setDetalle } = m;
  const cerrarNumero = useCallback(() => setDetalle(null), [setDetalle]);
  const compartirNumero = () => {
    setDetalle(null);
    router.push(rutas.compartir, { scroll: false });
  };
  const copiarEnlace = async () => setAviso((await copiarTexto(rifa.enlace)) ? 'Enlace copiado' : 'No pudimos copiar el enlace');

  const flecha = <Icono nombre="adelante" tamano={20} />;
  const menu = (
    <>
      <FilaMenu derecha={flecha} icono="ojo" href={`${rutas.resumen}/revision?estado=previa`} apoyo="Como la ven tus compradores">
        Ver la ficha pública
      </FilaMenu>
      <FilaMenu derecha={flecha} icono="canal" href={canal}>
        Canal de la rifa
      </FilaMenu>
      {rifa.nivelGarantias === 'verificada' && etapa !== 'antes' ? (
        <FilaMenu derecha={flecha} icono="poliza" href={`${rutas.resumen}/respaldo`}>
          Respaldo de entrega
        </FilaMenu>
      ) : null}
      <FilaMenu derecha={flecha} icono="preguntar" href="/preguntas" {...(sinResponder > 0 ? { apoyo: `${sinResponder} sin responder` } : {})}>
        Preguntas
      </FilaMenu>
      <FilaMenu derecha={flecha} icono="automatica" href="/respuestas-automaticas">
        Respuestas automáticas
      </FilaMenu>
      {vivo && (vivo.puede || estaEnVivo(vivo) || vivo.ultimo) ? (
        <FilaMenu derecha={flecha} icono="camara" href={`${rutas.resumen}/en-vivo${vivo.puede || estaEnVivo(vivo) ? '' : '?ver=ultimo'}`}>
          {estaEnVivo(vivo) ? 'Volver a tu en vivo' : vivo.puede ? 'Salir en vivo' : 'Tu último en vivo'}
        </FilaMenu>
      ) : null}
      <FilaMenu derecha={flecha} icono="video" href="/videos/nuevo">
        Subir video
      </FilaMenu>
      <FilaMenu derecha={flecha} icono="descargar" alElegir={() => setCapa('reporte')}>
        Reporte de ventas
      </FilaMenu>
      <FilaMenu derecha={flecha} icono="info" href="/asistente">
        Ayuda con esta rifa
      </FilaMenu>
    </>
  );
  const corte = cerrada && cierre ? `${formatearFecha(cierre)} · ${formatearHora(cierre)}` : `${formatearFecha(hoy || hoyNavegador())} · ${actuales.hora}`;
  const estadoTexto = etapa === 'terminada' ? 'Terminada' : etapa === 'cerrada' ? textoCerrada(rifa.estado) : rifa.estado;

  const capas = (
    <>
      {capa === 'comprobantes' ? <DialogoComprobantes rifa={rifa} garantias={garantias} alCerrar={cerrarCapa} alAvisar={setAviso} /> : null}
      {capa === 'reporte' ? <DialogoReporte rifa={rifa} reporte={{ vendidos, recaudo: cifras.recaudo, corte, cifras: tamano.cifras, ventas: sinVentas ? [] : recientes }} alCerrar={cerrarCapa} alAvisar={setAviso} /> : null}
      {aviso ? <AvisoFlotante texto={aviso} icono={aviso.startsWith('No pudimos') ? 'alerta' : 'check'} alCerrar={() => setAviso(null)} /> : null}
    </>
  );

  const celular = {
    // Con un bloque abierto, atrás vuelve a los bloques.
    atras: pestana === 'numeros' && m.volver ? m.volver : pestana === 'donde' ? rutas.resumen : '/rifas',
    acciones: (
      <MenuEmergente etiqueta="Más opciones" ancho={336} boton={(p) => <BotonIcono icono="mas-opciones" etiqueta="Más opciones" variante="relleno" {...p} />}>
        {menu}
      </MenuEmergente>
    ),
  };

  if (enCelular)
    return (
      <PanelCelular
        rifa={rifa}
        rifador={rifador}
        reglas={reglas}
        tamano={tamano}
        ventas={ventas}
        cifras={cifras}
        compradores={compradores}
        compras={variante === 'minimo-ultimos' ? 13_420 : ventas.compras}
        sinVentas={enVenta && cifras.vendidos === 0 && cifras.reservados === 0}
        etapa={etapa}
        hoy={hoy}
        hora={actuales.hora}
        viejo={viejo || actuales.fallo}
        cierre={cierre}
        resultado={resultado}
        entrega={d.entrega}
        liquidacion={d.liquidacion}
        sello={d.sello}
        vivo={vivo}
        garantias={garantias}
        conversaciones={conversaciones}
        canal={canal}
        rutas={rutas}
        rutaSorteo={rutaSorteo}
        pestana={pestana}
        variante={variante}
        m={m}
        capas={capas}
        alAvisar={setAviso}
        alCopiar={() => void copiarEnlace()}
        alActualizar={recargar}
        alCambiarMinima={(valor) => setMinima({ valor })}
        alVerComprobantes={() => setCapa('comprobantes')}
        alVerReporte={() => setCapa('reporte')}
      />
    );

  const cabecera = (
    <>
      <div className="rw-p-celular rw-solo-celular">
        {rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} className="rw-p-celular__foto" /> : <MiniaturaPremio premio={rifa.premio} tono={etapa === 'terminada' ? 'trebol' : 'pino'} className="rw-p-celular__foto" />}
        <div>
          <h1>{rifa.titulo}</h1>
          <p>
            <TextoApp>{`${cerrada ? 'Sorteo el' : 'Sortea el'} ${formatearFecha(rifa.fechaSorteo)} · ${formatearPesos(rifa.precio)}`}</TextoApp>
          </p>
          <p>
            <b><TextoApp>{estadoTexto}</TextoApp></b>
          </p>
        </div>
      </div>
      <CabeceraRifa
        rifa={rifa}
        activa={pestana === 'donde' ? 'resumen' : pestana}
        etapa={etapa}
        vendidos={vendidos}
        canal={canal}
        menu={menu}
        {...(enVenta && pestana !== 'compartir'
          ? {
              acciones: (
                <Link className={compartirClase} href={rutas.compartir} scroll={false}>
                  <Icono nombre="compartir" tamano={20} />
                  <TextoApp>Compartir</TextoApp>
                </Link>
              ),
            }
          : {})}
      />
    </>
  );

  if (etapa === 'antes') {
    return (
      <Marco activo="rifas" celular={celular}>
        {cabecera}
        <EstadoCentrado
          nivel={2}
          icono="reloj"
          titulo="Tu rifa aún no está en venta"
          texto="Cuando la publiques, aquí ves lo que vendes, tus números y tus compradores."
          acciones={
            <Link className="cl-btn" href={`${rutas.resumen}/revision`}>
              Ver en qué va
            </Link>
          }
        />
      </Marco>
    );
  }

  const conBarra = pestana !== 'compartir' && (enVenta || etapa === 'cerrada');
  return (
    <Marco
      activo="rifas"
      celular={celular}
      claseContenido={`rw-p${pestana === 'numeros' && m.volver ? ' rw-p--tramo' : ''}`}
      capas={
        <>
          {capas}
          <DialogoNumero m={m} reglas={reglas} conversaciones={conversaciones} alCerrar={cerrarNumero} alCompartir={compartirNumero} />
        </>
      }
    >
      {cabecera}
      {viejo || actuales.fallo ? (
        <div className="rw-sin-red rw-p-sin-red" role="status">
          <Icono nombre="sin-red" tamano={24} />
          <p>No pudimos actualizar. Estos son los datos de las {actuales.hora}.</p>
          <button type="button" className="cl-enlace" onClick={recargar}>
            Reintentar
          </button>
        </div>
      ) : null}
      <nav className="rw-p-tabs rw-solo-celular" aria-label="Partes de la rifa">
        {visibles.map((p) => (
          <Link key={p} href={rutas[p]} scroll={false} {...(p === pestana || (pestana === 'donde' && p === 'resumen') ? { 'aria-current': 'page' as const } : {})}>
            <TextoApp>{NOMBRES[p]}</TextoApp>
          </Link>
        ))}
        <Link href={rutas.regalos}><TextoApp>Regalos</TextoApp></Link>
      </nav>
      {pestana === 'donde' ? (
        <PestanaDonde rifa={rifa} ventas={ventas} resumen={rutas.resumen} />
      ) : pestana === 'resumen' ? (
        <PestanaResumen
          rifa={rifa}
          reglas={reglas}
          cifras={cifras}
          compradores={compradores}
          etapa={etapa}
          actualizado={actuales.hora}
          hoy={hoy}
          ultimosDias={ventas.ultimosDias}
          cierre={cierre}
          segundosCierre={segundosCierre}
          resultado={resultado}
          entrega={d.entrega}
          liquidacion={d.liquidacion}
          sello={d.sello}
          garantias={garantias}
          rutaSorteo={rutaSorteo}
          rutas={rutas}
          cifrasBoleto={tamano.cifras}
          compras={variante === 'minimo-ultimos' ? 13_420 : ventas.compras}
          porPremio={sinVentas ? undefined : ventas.porPremio}
          vivo={vivo}
          variante={variante}
          alCambiarMinima={(valor) => setMinima({ valor })}
          alVerComprobantes={() => setCapa('comprobantes')}
          alAvisar={setAviso}
        />
      ) : pestana === 'numeros' ? (
        <PestanaNumeros m={m} totales={cifras} />
      ) : pestana === 'compradores' ? (
        <PestanaCompradores
          ventas={sinVentas ? [] : recientes}
          total={compradores}
          vendidos={vendidos}
          hoy={hoy}
          cifras={tamano.cifras}
          conversaciones={conversaciones}
          alAbrir={m.setDetalle}
          {...(enVenta ? { alCopiar: () => void copiarEnlace() } : {})}
        />
      ) : (
        <PestanaCompartir rifa={rifa} rifador={rifador} tamano={tamano} alAvisar={setAviso} />
      )}
      {conBarra ? (
        <div className="rw-p-solo-barra">
          <BarraAccion
            accion={
              enVenta ? (
                <Link className={compartirClase} href={rutas.compartir} scroll={false}>
                  <Icono nombre="compartir" tamano={20} />
                  <TextoApp>Compartir</TextoApp>
                </Link>
              ) : (
                <Link className="cl-btn" href={rutaSorteo}>
                  Ver el sorteo
                </Link>
              )
            }
          />
        </div>
      ) : null}
    </Marco>
  );
}
