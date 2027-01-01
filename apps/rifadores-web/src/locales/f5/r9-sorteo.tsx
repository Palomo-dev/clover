'use client';

/**
 * R9 · Sorteo. Primero «¿Cómo se elige al ganador?»: con una lotería (hasta 10.000 boletos, `tiposPermitidos`) o con
 * número al azar en vivo (`reglas.sorteoAleatorio`; sin definir, la opción dice «Pronto» y deja pedir el aviso).
 * Con lotería, los días en que juega (`fechasDeLoteria`, con los festivos ya corridos); al azar, cualquier día a más de los días mínimos y una hora dentro
 * de la ventana de las reglas. «Hoy» sale del contexto (servidor con la API, `HOY_CREACION` con el ejemplo).
 * Los días mínimos se cuentan desde la solicitud (A-16): el calendario suma los días de revisión esperados. El cierre
 * de ventas lo da el borrador guardado (A-01), la app no lo calcula. El costo del sorteo al azar solo aparece si
 * `sorteoAleatorio.costo` trae un número. Estados: `aleatorio`, `aleatorio-no-disponible`.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  buscarTamano,
  capitalizar,
  fechasDeLoterias,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearHora,
  formatearPesos,
  HOY_CREACION,
  loteria as datosLoteria,
  LOTERIAS,
  nombreDia,
  nombreMes,
  primeraFechaPosible,
  sumarDias,
  tiposPermitidos,
  type BorradorRifa,
  type IdLoteria,
  type ReglasRifa,
  type TamanoRifa,
  type TipoSorteo,
} from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Etiqueta, Icono } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Cargando, Dialogo, Esqueleto, useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { AsistentePasos } from './asistente-pasos';
import { Calendario } from './calendario';
import { reglaCierre, sinCortar } from './comun';
import { useAsistente } from './contexto';
import { FechasLoteria } from './fechas-loteria';
import { BotonElegir, Enlace, ErrorTexto, ListaOpciones, Nota, useFija, VistaPrevia } from './piezas';

/** Hasta cuándo se ofrecen fechas de una lotería. */
const DIAS_DE_FECHAS = 365;

/** «Los viernes», «los sábados»: el día de siempre de esa lotería. */
function diasDe(id: IdLoteria): string {
  const dia = nombreDia(sumarDias('2026-11-01', datosLoteria(id).diaSemana));
  return dia.endsWith('s') ? dia : `${dia}s`;
}

/**
 * Días que el calendario deja entre hoy y el sorteo (A-16): los mínimos se cuentan desde la radicación de la
 * solicitud, así que se suman los días de revisión esperados.
 */
export function diasCalendario(reglas: ReglasRifa): number {
  return reglas.diasMinimosSorteo + (reglas.diasRevisionEsperados ?? 0);
}

/** «Al menos 30 días después de enviar la solicitud, más 7 de revisión.» */
export function textoDiasSolicitud(reglas: ReglasRifa): string {
  const extra = reglas.diasRevisionEsperados ?? 0;
  return `Al menos ${reglas.diasMinimosSorteo} días después de enviar la solicitud${extra > 0 ? `, más ${extra} días de revisión` : ''}.`;
}

function ultimoDiaDe(mes: string): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}

/** Con número aleatorio vale cualquier día desde la primera fecha posible hasta el último día de `hastaMes`. */
export function validasAleatorio(reglas: ReglasRifa, hastaMes: string, hoy: string = HOY_CREACION): string[] {
  const fin = ultimoDiaDe(hastaMes);
  const fechas: string[] = [];
  for (let f = primeraFechaPosible(hoy, diasCalendario(reglas)); f <= fin; f = sumarDias(f, 1)) fechas.push(f);
  return fechas;
}

/** Lleva el foco al día activo del calendario: el error queda a la vista. */
function irAlCalendario() {
  const dia = document.querySelector<HTMLElement>('.rw-c-dia, .rw-c-cal__dias [tabindex="0"]');
  dia?.focus({ preventScroll: true });
  // En celular la barra de abajo tapa el borde: se centra el calendario entero, con el error debajo.
  requestAnimationFrame(() => dia?.closest('.cl-campo')?.scrollIntoView?.({ block: window.innerWidth < 768 ? 'end' : 'nearest' }));
}

function minutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

/** Horas que se pueden elegir con número aleatorio, cada media hora dentro de la ventana de las reglas. */
export function horasPosibles(desde = '00:00', hasta = '23:30', paso = 30): string[] {
  const horas: string[] = [];
  for (let t = minutos(desde); t <= minutos(hasta); t += paso) horas.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
  return horas;
}

/** La hora que se escribe en celular, como en la app: «8:05» → «08:05»; `null` si no es una hora. */
export function leerHora(texto: string): string | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(texto);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1]?.padStart(2, '0')}:${m[2]}`;
}

/** «YouTube y Facebook»; «A, B y C». */
function unirLista(xs: readonly string[]): string {
  return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`;
}

type CampoSorteo = 'loteria' | 'fechaSorteo' | 'cierreVentas' | 'tipoSorteo' | 'horaSorteo';

function quitar(b: BorradorRifa, ...campos: CampoSorteo[]): BorradorRifa {
  return Object.fromEntries(Object.entries(b).filter(([k]) => !(campos as string[]).includes(k))) as unknown as BorradorRifa;
}

/** Copia solo los campos del sorteo que tienen valor (para volver a ellos al cambiar de tipo). */
function tomar(b: BorradorRifa, ...campos: CampoSorteo[]): Partial<BorradorRifa> {
  const r: Partial<Record<CampoSorteo, unknown>> = {};
  for (const k of campos) if (b[k] !== undefined) r[k] = b[k];
  return r as Partial<BorradorRifa>;
}

/** «15 ene 2027»: la fecha en grande. */
function fechaCorta(f: string): string {
  const [a, m, d] = f.split('-').map(Number) as [number, number, number];
  return `${d} ${nombreMes(m).slice(0, 3)} ${a}`;
}

/** Así sale el ganador: las cifras del premio mayor que cuentan y el boleto que gana («5 4 2 7 → 0427»). */
function AsiSale({ t, tipo }: { t: TamanoRifa; tipo: TipoSorteo }) {
  const n = t.regla.tipo === 'ultimas-cifras' ? t.regla.cifras : 0;
  const mayor = '5427';
  const celular = useCelular();
  const num = (x: number) => formatearBoleto(x, t.cifras).replace('N.º ', '');
  const cuenta = n && tipo === 'loteria' ? mayor.slice(-n) : '';
  return (
    <section className="rw-c-tarjeta rw-c-asi" aria-label="Así sale el ganador">
      <h2>Así sale el ganador</h2>
      {cuenta ? (
        <>
          <div className="rw-c-asi__cifras" role="img" aria-label={`Si el premio mayor es ${mayor}, gana el boleto ${num(Number(cuenta))}`}>
            {[...mayor].map((c, i) => (
              <span key={i} className={i >= mayor.length - n ? 'is-cuenta' : undefined}>
                {c}
              </span>
            ))}
            <i>→</i>
            <b>{num(Number(cuenta))}</b>
          </div>
          <p>{celular && n === mayor.length ? `Cuentan las ${n} cifras del premio mayor.` : `Cuentan las ${n} últimas cifras del premio mayor.`}</p>
        </>
      ) : (
        <p>Gana el boleto que coincide con las últimas cifras del número al azar que Clover pide a la hora del sorteo.</p>
      )}
      {celular ? null : (
        <p>
          Tus boletos van del {num(0)} al {num(t.boletos - 1)}.
        </p>
      )}
    </section>
  );
}

function EsqueletoFechas() {
  return (
    <Cargando etiqueta="Cargando las fechas">
      <div className="rw-c-dias">
        {[0, 1, 2, 3].map((n) => (
          <Esqueleto key={n} forma="bloque" alto={74} />
        ))}
      </div>
    </Cargando>
  );
}

interface PropsTipo {
  id: string;
  icono: NombreIcono;
  titulo: string;
  elegida: boolean;
  apagada: boolean;
  /** «Pronto» como texto, no solo color. */
  pronto?: boolean;
  puntos: string[];
  /** Por qué no se puede elegir. */
  motivo?: string;
  alElegir: () => void;
  alVer?: () => void;
  children?: ReactNode;
}

/** Una de las dos formas de elegir al ganador, como radio del grupo «¿Cómo se elige al ganador?». */
export function OpcionTipo({ id, icono, titulo, elegida, apagada, pronto, puntos, motivo, alElegir, alVer, children }: PropsTipo) {
  return (
    <div className={`rw-c-tarjeta rw-c-tipo${elegida ? ' is-elegida' : ''}${apagada && !pronto ? ' is-apagada' : ''}`}>
      <button type="button" role="radio" aria-checked={elegida} aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} {...(apagada ? { 'aria-disabled': true } : {})} onClick={alElegir}>
        <span className="cl-icono-caja">
          <Icono nombre={icono} />
        </span>
        <span id={`${id}-t`}>{titulo}</span>
        {pronto ? <Etiqueta tono="neutra">Pronto</Etiqueta> : <i aria-hidden="true" />}
      </button>
      <div id={`${id}-d`} className="rw-c-tipo__cuerpo">
        {motivo ? (
          <p>{motivo}</p>
        ) : elegida ? (
          <ul>
            {puntos.map((p) => (
              <li key={p}>
                <Icono nombre="check" tamano={20} />
                {p}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {!motivo && !elegida && alVer ? (
        <Enlace onClick={alVer} etiqueta={`Ver qué implica: ${titulo.toLowerCase()}`}>
          Ver qué implica
        </Enlace>
      ) : null}
      {children}
    </div>
  );
}

/** «Dos formas de sortear»: las dos, lado a lado, y lo que implica cada una. */
function DialogoFormas({ dias, maximoLoteria, maximo, redes, costo, alCerrar }: { dias: number; maximoLoteria: number; maximo: number; redes: readonly string[]; costo: number | null; alCerrar: () => void }) {
  const celular = useCelular();
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Dos formas de sortear" pie={<Boton onClick={alCerrar}>Entendido</Boton>}>
      <div className="rw-c-formas">
        <section>
          <Icono nombre="boleto" />
          <h3>Lotería</h3>
          <p>Hasta {formatearCantidad(maximoLoteria)} boletos</p>
          <p>Fechas de esa lotería</p>
          <p>Clover registra el resultado</p>
          <p>Sin costo extra</p>
        </section>
        <section>
          <Icono nombre="azar" />
          <h3>Al azar en vivo</h3>
          <p>Hasta {formatearCantidad(maximo)} boletos</p>
          <p>El día que quieras</p>
          <p>Clover lo conduce y publica</p>
          <p>La prueba queda pública</p>
          {costo !== null ? <p>{`${celular ? '' : 'Cuesta '}${sinCortar(formatearPesos(costo))} por sorteo`}</p> : null}
        </section>
      </div>
      {celular ? (
        <Nota>{`En las dos, el sorteo va a más de ${dias} días. Al azar, la transmisión en vivo es obligatoria, en Clover y en al menos dos redes. Cuando aprobemos tu rifa te damos el enlace para compartirla.`}</Nota>
      ) : (
        <p className="rw-c-pequeno">
          En las dos, el sorteo va a más de {dias} días. Al azar, la transmisión en vivo es obligatoria, en Clover y en al menos dos redes{redes.length ? `: ${unirLista(redes)}` : ''}. Cuando aprobemos la rifa recibes un enlace único para compartirlo.
        </p>
      )}
    </Dialogo>
  );
}

export function R9Sorteo() {
  const a = useAsistente();
  const repo = useRepositorio();
  const router = useRouter();
  const variante = useVariante();
  const celular = useCelular();
  const { borrador: b, reglas } = a;
  const hoy = a.hoy;
  const primera = primeraFechaPosible(hoy, reglas ? diasCalendario(reglas) : 0);
  const mesMinimo = primera.slice(0, 7);
  const lista = !!reglas;
  const fechas = useDatos(async (r) => (lista ? fechasDeLoterias(r, primera, sumarDias(hoy, DIAS_DE_FECHAS)) : null), [lista, primera, hoy]);
  const [mes, setMes] = useState<string | null>(null);
  const [cambio, setCambio] = useState(false);
  const [capa, setCapa] = useState<'loterias' | 'formas' | null>(null);
  const cerrarCapa = useFija(() => setCapa(null));
  const [error, setError] = useState<string | null>(null);
  /** Por qué el día que tocó no se puede elegir. */
  const [aviso, setAviso] = useState<string | null>(null);
  // Lo elegido con el otro tipo, para verlo como estaba al volver (no se borra hasta guardar otra cosa).
  const [conLoteria, setConLoteria] = useState<Partial<BorradorRifa> | null>(null);
  const [conAleatorio, setConAleatorio] = useState<Partial<BorradorRifa> | null>(null);
  /** Lo que se escribe en «Hora» en celular; `null`, lo del borrador. */
  const [horaEscrita, setHoraEscrita] = useState<string | null>(null);
  const [avisarme, setAvisarme] = useState<'enviando' | 'listo' | 'error' | null>(null);
  const aplicada = useRef(false);

  // Mesa TR1b: la rifa de 100.000 boletos a $ 2.000 con el sorteo el 05/02/2027 a las 20:00 (diseno/sorteo/ENTREGA.md).
  useEffect(() => {
    if (!['aleatorio', 'sin-loteria', 'sin-fecha'].includes(variante) || aplicada.current || a.estado !== 'listo') return;
    aplicada.current = true;
    if (variante !== 'aleatorio') {
      a.cambiar((x) => (variante === 'sin-fecha' ? quitar(x, 'fechaSorteo', 'cierreVentas') : quitar(x, 'loteria', 'fechaSorteo', 'cierreVentas')));
      return;
    }
    a.cambiar((x) => ({
      ...quitar(x, 'loteria', 'cierreVentas'),
      premio: { ...x.premio, nombre: 'Yamaha Tracer 9 GT 2027', valor: 82_000_000 },
      boletos: 100_000,
      precio: 2_000,
      tipoSorteo: 'aleatorio',
      fechaSorteo: '2027-02-05',
      horaSorteo: '20:00',
    }));
  }, [variante, a]);

  // Tipo de sorteo: la lotería solo hasta 10.000 boletos; el número aleatorio solo si las reglas lo ofrecen.
  const sa = variante === 'aleatorio-no-disponible' ? undefined : reglas?.sorteoAleatorio;
  const aleatorioDisponible = !!sa?.disponible;
  const loteriaPermitida = !b.boletos || tiposPermitidos(b.boletos).includes('loteria');
  const tipo: TipoSorteo | null = !loteriaPermitida ? (aleatorioDisponible ? 'aleatorio' : null) : b.tipoSorteo === 'aleatorio' && aleatorioDisponible ? 'aleatorio' : 'loteria';
  const costo = typeof sa?.costo === 'number' ? sa.costo : null;
  const desde = sa?.horaDesde ?? '00:00';
  const hasta = sa?.horaHasta ?? '23:30';
  const redes = sa?.redes ?? [];
  const tamanos = reglas?.tamanos ?? [];
  const maximoLoteria = Math.max(0, ...tamanos.filter((t) => tiposPermitidos(t.boletos).includes('loteria')).map((t) => t.boletos));
  const cifrasPremioMayor = Math.max(0, ...tamanos.map((t) => (t.regla.tipo === 'ultimas-cifras' ? t.regla.cifras : 0)));
  const dias = reglas?.diasMinimosSorteo ?? 0;
  const motivoLoteria = b.boletos ? `No disponible para ${formatearCantidad(b.boletos)} boletos: el premio mayor tiene ${cifrasPremioMayor} cifras.` : '';
  const motivoAleatorio = 'Lo activamos cuando el generador esté aprobado.';

  // Mes visible: el de la fecha elegida o el primero posible.
  const lot = tipo === 'loteria' ? b.loteria : undefined;
  const deLoteria = lot ? fechas.datos?.[lot] : undefined;
  /** La primera en que se puede sortear: con lotería, cuando ya se saben sus días. */
  const primeraPosible = lot ? deLoteria?.[0]?.fecha : primera;
  // Con número aleatorio, la fecha y la hora son las del borrador solo si ya se eligieron para ese tipo.
  const fechaA = tipo === 'aleatorio' && b.tipoSorteo === 'aleatorio' ? b.fechaSorteo : undefined;
  const horaA = tipo === 'aleatorio' && b.tipoSorteo === 'aleatorio' ? b.horaSorteo : undefined;
  const fecha = tipo === 'loteria' ? b.fechaSorteo : fechaA;
  const mesInicial = fecha && fecha.slice(0, 7) >= mesMinimo ? fecha.slice(0, 7) : mesMinimo;
  const mesVisible = mes ?? mesInicial;
  const validas = new Set(reglas && tipo === 'aleatorio' ? validasAleatorio(reglas, mesVisible, hoy) : []);
  const tamano = reglas && b.boletos ? buscarTamano(b.boletos, reglas.tamanos) : undefined;
  const hora = tipo === 'aleatorio' ? horaA : lot ? datosLoteria(lot).hora : '23:00';
  const opcionesHora = horasPosibles(desde, hasta);
  if (horaA && !opcionesHora.includes(horaA)) opcionesHora.push(horaA);

  const elegirTipo = (t: TipoSorteo) => {
    if (t === tipo) return;
    setHoraEscrita(null);
    // El motivo ya está escrito en la tarjeta apagada.
    if (t === 'aleatorio' ? !aleatorioDisponible : !loteriaPermitida) return;
    setError(null);
    setAviso(null);
    setCambio(false);
    setMes(null);
    if (t === 'aleatorio') {
      // La lotería elegida no se borra: queda en el borrador hasta que se guarde el sorteo con número aleatorio.
      setConLoteria(tomar(b, 'loteria', 'fechaSorteo', 'cierreVentas'));
      const vuelta = conAleatorio ?? {};
      a.cambiar((x) => ({ ...quitar(x, 'fechaSorteo', 'cierreVentas', 'horaSorteo'), ...vuelta, tipoSorteo: 'aleatorio' }));
    } else {
      if (b.tipoSorteo === 'aleatorio') setConAleatorio(tomar(b, 'fechaSorteo', 'horaSorteo'));
      const vuelta = conLoteria ?? {};
      a.cambiar((x) => ({ ...quitar(x, 'fechaSorteo', 'cierreVentas', 'horaSorteo', 'tipoSorteo'), ...vuelta }));
    }
  };

  const elegirLoteria = (id: IdLoteria) => {
    if (id === lot) return;
    setCambio(!!b.fechaSorteo);
    setAviso(null);
    setError(null);
    setMes(null);
    // Sin fecha no hay cierre: el de la fecha anterior ya no vale.
    a.cambiar((x) => ({ ...quitar(x, 'fechaSorteo', 'cierreVentas'), loteria: id }));
  };

  /**
   * Fecha u hora del sorteo con número aleatorio. Con las dos, se guarda el borrador con `tipoSorteo` y `horaSorteo`
   * (y ya sin la lotería): el cierre de ventas, si lo da el repositorio, llega con el guardado.
   */
  const fijarAleatorio = (cambios: Pick<BorradorRifa, 'fechaSorteo'> | Pick<BorradorRifa, 'horaSorteo'>) => {
    setError(null);
    let completo: boolean = false;
    a.cambiar((x) => {
      // Si el borrador aún era de lotería (p. ej. 100.000 boletos), su fecha no cuenta como la del sorteo aleatorio.
      const base = x.tipoSorteo === 'aleatorio' ? x : quitar(x, 'fechaSorteo', 'horaSorteo');
      const n: BorradorRifa = { ...quitar(base, 'cierreVentas'), ...cambios, tipoSorteo: 'aleatorio' };
      completo = !!n.fechaSorteo && !!n.horaSorteo;
      return completo ? quitar(n, 'loteria') : n;
    });
    if (completo) void a.guardar();
  };

  /** Elige la fecha y guarda el borrador: el cierre de ventas lo da el repositorio para esa fecha y lotería (A-01). */
  const elegirFecha = (f: string) => {
    setAviso(null);
    if (tipo === 'aleatorio') return fijarAleatorio({ fechaSorteo: f });
    setError(null);
    setCambio(false);
    a.cambiar((x) => ({ ...quitar(x, 'cierreVentas'), fechaSorteo: f }));
    void a.guardar();
  };

  const noValida = (f: string) => {
    if (f < primera) setAviso(`El ${formatearFecha(f)} está muy cerca. La primera fecha posible es el ${formatearFecha(primera)}.`);
  };

  /** En celular la hora se escribe: solo llega al borrador cuando es una hora. */
  const escribirHora = (texto: string) => {
    setHoraEscrita(texto);
    setError(null);
    const h = leerHora(texto);
    if (h) fijarAleatorio({ horaSorteo: h });
    else if (horaA) a.cambiar((x) => quitar(x, 'horaSorteo', 'cierreVentas'));
  };

  const validar = () => {
    if (!tipo) return false;
    if (tipo === 'aleatorio') {
      if (!fechaA) {
        setError('Elige la fecha del sorteo.');
        irAlCalendario();
        return false;
      }
      if (!horaA) {
        setError(!celular ? 'Elige la hora del sorteo.' : horaEscrita?.trim() ? 'Escribe la hora así: hh:mm.' : 'Escribe la hora.');
        document.getElementById('r9-hora')?.focus();
        return false;
      }
      if (minutos(horaA) < minutos(desde) || minutos(horaA) > minutos(hasta)) {
        setError(celular ? `Entre las ${desde} y las ${hasta}.` : `Elige una hora entre las ${desde} y las ${hasta}.`);
        return false;
      }
      a.cambiar((x) => ({ ...quitar(x, 'loteria'), tipoSorteo: 'aleatorio' }));
      return true;
    }
    if (!lot) {
      setError('Elige una lotería.');
      document.getElementById('r9-loteria')?.focus();
      return false;
    }
    // La que había guardada pudo quedar muy cerca, o la lotería ya no juega ese día.
    if (!deLoteria?.some((f) => f.fecha === b.fechaSorteo)) {
      setError('Elige la fecha del sorteo.');
      irAlCalendario();
      return false;
    }
    if (b.tipoSorteo === 'aleatorio' || b.horaSorteo) a.cambiar((x) => quitar(x, 'tipoSorteo', 'horaSorteo'));
    return true;
  };

  const pedirAviso = async () => {
    setAvisarme('enviando');
    try {
      await repo.avisarSorteoAleatorio();
      setAvisarme('listo');
    } catch {
      setAvisarme('error');
    }
  };

  const l = lot ? datosLoteria(lot) : null;
  // El cierre se lee del borrador (lo da el repositorio al guardar la fecha); mientras no llegue, se dice la regla.
  // Con número aleatorio solo vale el que llegó con el sorteo guardado (sin la lotería anterior).
  const cierreInstante = tipo === 'aleatorio' ? (fechaA && horaA && !b.loteria ? b.cierreVentas : undefined) : b.cierreVentas;
  const cierreConRegla = reglas?.cierreVentas?.regla === 'dia_habil_anterior' ? ', el día hábil anterior' : '';
  const textoVentas = fecha && cierreInstante ? `Las ventas cierran el ${formatearFecha(cierreInstante)} a las ${formatearHora(cierreInstante)}${cierreConRegla}.` : reglas ? reglaCierre(reglas).texto : '';
  const errorFecha = error === 'Elige la fecha del sorteo.' ? error : null;
  const errorHora = error && /hora|^Entre las/.test(error) ? error : null;
  const sinForma = tipo === null;
  const cantidad = b.boletos ? formatearCantidad(b.boletos) : '';

  const calendario = (
    <>
      <Calendario
        mes={mesVisible}
        mesMinimo={mesMinimo}
        alCambiarMes={(m) => {
          setMes(m);
          setAviso(null);
        }}
        validas={validas}
        elegida={fecha}
        descripcion="r9-explica"
        alElegir={elegirFecha}
        alNoValida={noValida}
      />
      <div role="status">
        {aviso ? (
          <p className="rw-c-tira">
            <Icono nombre="info" tamano={20} />
            {aviso}
          </p>
        ) : null}
      </div>
      <ErrorTexto>{errorFecha}</ErrorTexto>
    </>
  );
  const revision = reglas?.diasRevisionEsperados ?? 0;
  const explica = celular ? (
    // Como en la app: solo mientras falta la fecha.
    fecha || errorFecha || !primeraPosible ? null : (
      <p className="rw-c-pequeno rw-c-explica" id="r9-explica">
        {`Más de ${dias} días${revision ? ` después de la revisión, que toma unos ${revision}` : ' desde hoy'}. La primera posible es el ${formatearFecha(primeraPosible)}.`}
      </p>
    )
  ) : reglas ? (
    <p className="cl-campo__ayuda" id="r9-explica">
      {textoDiasSolicitud(reglas)} {primeraPosible ? `La primera posible es el ${formatearFecha(primeraPosible)}. ` : ''}Si la revisión se demora, la fecha puede tener que cambiar.
    </p>
  ) : null;

  return (
    <AsistentePasos
      paso={4}
      titulo="El sorteo"
      apoyo="Elige cómo y cuándo. El tipo no se puede cambiar después de aprobada."
      validar={validar}
      {...(sinForma ? { accion: { texto: 'Cambiar la cantidad', alPresionar: () => router.push('/crear/numeros') } } : {})}
      etiquetaLateral={sinForma || (tipo === 'loteria' && !lot) ? 'Vista previa' : 'Tu sorteo'}
      lateral={
        sinForma || (tipo === 'loteria' && !lot) ? (
          <VistaPrevia hasta="sorteo" borrador={b} />
        ) : (
          <div className="rw-c-pila">
            {fecha && hora ? (
              <section className="rw-c-menta rw-c-tu-sorteo" aria-label="Tu sorteo" aria-live="polite">
                <h2>Tu sorteo</h2>
                <p className="rw-c-tu-sorteo__fecha">{fechaCorta(fecha)}</p>
                <p>
                  {capitalizar(nombreDia(fecha))} · {hora} · {tipo === 'aleatorio' ? 'En vivo en Clover' : l?.nombre}
                </p>
                <p className="rw-c-tu-sorteo__cierre">{textoVentas}</p>
              </section>
            ) : null}
            {tamano && tipo && !(celular && tipo === 'aleatorio') ? <AsiSale t={tamano} tipo={tipo} /> : null}
          </div>
        )
      }
      capas={
        <>
          {capa === 'formas' ? <DialogoFormas dias={dias} maximoLoteria={maximoLoteria} maximo={Math.max(0, ...tamanos.map((t) => t.boletos))} redes={redes} costo={costo} alCerrar={cerrarCapa} /> : null}
          {capa === 'loterias' ? (
            <Dialogo abierto alCerrar={cerrarCapa} titulo="Elige la lotería">
              <ListaOpciones
                etiqueta="Lotería"
                elegida={lot ?? null}
                opciones={LOTERIAS.map((x) => {
                  const pf = fechas.datos?.[x.id][0]?.fecha;
                  return { clave: x.id, titulo: x.nombre, detalle: `${capitalizar(diasDe(x.id))} · ${x.hora}${pf ? ` · desde el ${formatearFecha(pf)}` : ''}` };
                })}
                alElegir={(id) => {
                  elegirLoteria(id as IdLoteria);
                  setCapa(null);
                }}
              />
            </Dialogo>
          ) : null}
        </>
      }
    >
      <div>
        <h2 className="rw-c-rotulo" id="r9-titulo">
          ¿Cómo se elige al ganador?
        </h2>
        <div className="rw-c-tipos" role="radiogroup" aria-labelledby="r9-titulo">
          <OpcionTipo
            id="r9-tipo-loteria"
            icono="boleto"
            titulo="Con una lotería"
            elegida={tipo === 'loteria'}
            apagada={!loteriaPermitida}
            {...(loteriaPermitida ? {} : { motivo: motivoLoteria })}
            puntos={['Gana el que coincide con las últimas cifras', 'La lotería lo juega y lo transmite', celular ? 'Clover registra el número desde dos fuentes' : 'Clover confirma el resultado en dos fuentes y lo publica']}
            alElegir={() => elegirTipo('loteria')}
            alVer={() => setCapa('formas')}
          />
          <OpcionTipo
            id="r9-tipo-aleatorio"
            icono="azar"
            titulo="Con número al azar en vivo"
            elegida={tipo === 'aleatorio'}
            apagada={!aleatorioDisponible}
            pronto={!aleatorioDisponible}
            {...(aleatorioDisponible ? {} : { motivo: motivoAleatorio })}
            puntos={[
              'Clover pide un número que cualquiera puede comprobar',
              'Se transmite en vivo a la hora que elegiste',
              'Sirve para cualquier cantidad de boletos',
              ...(costo !== null ? [`Tiene un costo por sorteo: ${sinCortar(formatearPesos(costo))}`] : []),
            ]}
            alElegir={() => elegirTipo('aleatorio')}
            alVer={() => setCapa('formas')}
          >
            {!aleatorioDisponible ? (
              <>
                <Boton variante="secundario" compacto deshabilitado={avisarme === 'listo'} cargando={avisarme === 'enviando'} onClick={() => void pedirAviso()}>
                  {avisarme === 'listo' ? 'Te avisamos cuando esté' : 'Avisarme cuando esté'}
                </Boton>
                <ErrorTexto>{avisarme === 'error' ? 'No pudimos guardar tu aviso. Intenta de nuevo.' : null}</ErrorTexto>
              </>
            ) : null}
          </OpcionTipo>
        </div>
        <p className="rw-c-pequeno">{`Si el número cae en un boleto sin vender, no hay ganador en ese intento: ${tipo === 'aleatorio' ? 'eliges una nueva fecha y Clover la aprueba.' : 'se sortea de nuevo entre los boletos vendidos, con el siguiente sorteo de la misma lotería.'}`}</p>
        <div role="status">
          {avisarme === 'listo' ? (
            <p className="rw-c-tira">
              <Icono nombre="check" tamano={20} />
              Listo. Te avisamos cuando esté.
            </p>
          ) : null}
        </div>
      </div>

      {sinForma ? (
        <section className="rw-c-tarjeta rw-c-aviso">
          <Icono nombre="alerta" />
          <h2>Por ahora no puedes crear rifas de {cantidad} boletos</h2>
          <p>Elige {formatearCantidad(maximoLoteria)} o menos para usar una lotería.</p>
        </section>
      ) : null}

      {tipo === 'loteria' ? (
        <>
          <div className={`cl-campo${error === 'Elige una lotería.' ? ' is-error' : ''}`}>
            <h2 className="rw-c-rotulo" id="r9-loteria-et">
              Lotería
            </h2>
            <BotonElegir
              id="r9-loteria"
              valor={l?.nombre}
              marcador="Elige una lotería"
              {...(l ? { detalle: `Juega los ${diasDe(l.id)} · ${l.hora}` } : {})}
              error={error === 'Elige una lotería.' ? error : null}
              alAbrir={() => setCapa('loterias')}
            />
            <ErrorTexto id="r9-loteria-error">{error === 'Elige una lotería.' ? error : null}</ErrorTexto>
          </div>
          <div role="status" className="rw-c-cambio">
            {cambio ? (
              <p className="rw-c-tarjeta">
                <Icono nombre="fecha" tamano={20} />
                Cambiaste de lotería. Elige la fecha otra vez.
              </p>
            ) : null}
          </div>
          {lot ? (
            <div className={`cl-campo${errorFecha ? ' is-error' : ''}`}>
              <h2 className={celular && cambio ? 'cl-solo-lector' : 'rw-c-rotulo'} id="r9-cuando">
                ¿Cuándo se sortea?
              </h2>
              {explica}
              {deLoteria ? (
                <FechasLoteria key={lot} fechas={deLoteria} elegida={b.fechaSorteo} alElegir={elegirFecha} />
              ) : fechas.estado === 'error' ? (
                <section className="rw-c-tarjeta rw-c-aviso" role="alert">
                  <Icono nombre="alerta" />
                  <h2>No pudimos traer las fechas</h2>
                  <Boton variante="secundario" compacto onClick={fechas.recargar}>
                    Intentar de nuevo
                  </Boton>
                </section>
              ) : (
                <EsqueletoFechas />
              )}
              <ErrorTexto>{errorFecha}</ErrorTexto>
            </div>
          ) : (
            <section className="rw-c-tarjeta rw-c-aviso rw-c-aviso--centro">
              <Icono nombre="fecha" />
              <h2>Primero elige una lotería</h2>
              <p>Así te mostramos las fechas en que juega.</p>
            </section>
          )}
        </>
      ) : null}

      {tipo === 'aleatorio' ? (
        <>
          <div className={`cl-campo${errorFecha ? ' is-error' : ''}`}>
            <h2 className="rw-c-rotulo">Fecha</h2>
            {explica}
            {calendario}
          </div>
          <div className="rw-c-dos">
            <div className={`cl-campo${errorHora ? ' is-error' : ''}`}>
              <label className="cl-campo__etiqueta" htmlFor="r9-hora">
                Hora
              </label>
              {celular ? (
                <span className="cl-entrada">
                  <input id="r9-hora" type="text" inputMode="text" autoComplete="off" maxLength={5} placeholder="20:00" value={horaEscrita ?? horaA ?? ''} aria-describedby={errorHora ? 'r9-hora-error' : 'r9-hora-ayuda'} {...(errorHora ? { 'aria-invalid': true } : {})} onChange={(e) => escribirHora(e.target.value)} />
                  <Icono nombre="reloj" tamano={20} />
                </span>
              ) : (
              <span className="cl-entrada">
                <select
                  id="r9-hora"
                  value={horaA ?? ''}
                  aria-describedby={errorHora ? 'r9-hora-error' : 'r9-hora-ayuda'}
                  {...(errorHora ? { 'aria-invalid': true } : {})}
                  onChange={(e) => {
                    if (e.target.value) fijarAleatorio({ horaSorteo: e.target.value });
                  }}
                >
                  <option value="" disabled>
                    Elige
                  </option>
                  {opcionesHora.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
                <Icono nombre="reloj" tamano={20} />
              </span>
              )}
              {errorHora ? (
                <ErrorTexto id="r9-hora-error">{errorHora}</ErrorTexto>
              ) : (
                <p className="cl-campo__ayuda" id="r9-hora-ayuda">
                  Entre las {desde} y las {hasta}
                </p>
              )}
            </div>
            <div className="cl-campo">
              <span className="cl-campo__etiqueta">Transmite</span>
              <span className="cl-entrada rw-c-transmite">
                <span className="rw-c-fijo">Clover</span>
                <Icono nombre="candado" tamano={celular ? 16 : 20} />
              </span>
              <p className="cl-campo__ayuda">Y al menos dos redes{redes.length && !celular ? `: ${unirLista(redes)}` : ''}</p>
            </div>
          </div>
          {costo !== null && !celular ? <Nota>{`Costo del sorteo: ${formatearPesos(costo)}. Se suma a lo que pagas al enviar la rifa.`}</Nota> : null}
        </>
      ) : null}
    </AsistentePasos>
  );
}
