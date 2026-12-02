'use client';

/**
 * R9 · Sorteo. Mesas: R9-1440 y TR1a, TR1b, TR1c (diseno/sorteo: tipo de sorteo al crear la rifa).
 * Primero «¿Cómo se elige al ganador?»: con una lotería tradicional (hasta 10.000 boletos, `tiposPermitidos`) o con
 * número aleatorio en vivo (`reglas.sorteoAleatorio`; sin definir, como hoy con la API, la opción se ve apagada).
 * Con lotería, fechas con `fechasSorteoValidas`; con número aleatorio, cualquier día a más de los días mínimos y una hora
 * dentro de la ventana de las reglas. «Hoy» sale del contexto (servidor con la API, `HOY_CREACION` con el ejemplo).
 * Coljuegos 2025: los días mínimos se cuentan desde la radicación de la solicitud (A-16), así que el calendario suma
 * los días de revisión esperados; el cierre de ventas lo da el borrador guardado (A-01), la app no lo calcula.
 * El costo del sorteo con número aleatorio no está decidido: su fila solo aparece si `sorteoAleatorio.costo` trae un número.
 * Variantes para revisar: `?estado=aleatorio` (TR1b) y `?estado=aleatorio-no-disponible` (TR1c).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  buscarTamano,
  capitalizar,
  fechasSorteoValidas,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  HOY_CREACION,
  loteria as datosLoteria,
  LOTERIAS,
  nombreDia,
  primeraFechaPosible,
  sumarDias,
  textoAyudaSorteo,
  tiposPermitidos,
  type BorradorRifa,
  type IdLoteria,
  type ReglasRifa,
  type TamanoRifa,
  type TipoSorteo,
} from '@clover/datos-rifadores';
import { useRepositorio } from '@/datos/proveedor';
import { Icono } from '@/locales/icono';
import { useVariante } from '@/locales/variante';
import { AsistentePasos, Aviso, useAvisoBreve } from './asistente-pasos';
import { Calendario } from './calendario';
import { ChipOrigen, conMono, M, monoNumeros, reglaCierre, textoCierre } from './comun';
import { useAsistente } from './contexto';
import { SimuladorConCalculo } from './simulador';

/** «viernes» → «viernes»; «sábado» → «sábados». */
function plural(dia: string): string {
  return dia.endsWith('s') ? dia : `${dia}s`;
}

/**
 * Días que el calendario deja entre hoy y el sorteo (A-16): los mínimos se cuentan desde la radicación de la
 * solicitud, así que se suman los días de revisión esperados antes de llamar a `fechasSorteoValidas`.
 */
export function diasCalendario(reglas: ReglasRifa): number {
  return reglas.diasMinimosSorteo + (reglas.diasRevisionEsperados ?? 0);
}

/** «El sorteo debe quedar al menos 30 días después de radicar la solicitud de autorización.» */
export function textoDiasSolicitud(reglas: ReglasRifa): string {
  return `El sorteo debe quedar al menos ${reglas.diasMinimosSorteo} días después de radicar la solicitud de autorización.`;
}

function ultimoDiaDe(mes: string): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
}

/** Fechas válidas de una lotería hasta el último día de `hastaMes` (`AAAA-MM`). */
export function validasHasta(id: IdLoteria, reglas: ReglasRifa, hastaMes: string, hoy: string = HOY_CREACION): string[] {
  return fechasSorteoValidas(id, hoy, diasCalendario(reglas), ultimoDiaDe(hastaMes));
}

/** Con número aleatorio vale cualquier día desde la primera fecha posible hasta el último día de `hastaMes`. */
export function validasAleatorio(reglas: ReglasRifa, hastaMes: string, hoy: string = HOY_CREACION): string[] {
  const fin = ultimoDiaDe(hastaMes);
  const fechas: string[] = [];
  for (let f = primeraFechaPosible(hoy, diasCalendario(reglas)); f <= fin; f = sumarDias(f, 1)) fechas.push(f);
  return fechas;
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

/** «YouTube y Facebook»; «A, B y C». */
function unirLista(xs: readonly string[]): string {
  return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`;
}

/** «100, 1.000 o 10.000». */
function unirCantidades(xs: readonly number[]): string {
  const t = xs.map(formatearCantidad);
  return t.length <= 1 ? (t[0] ?? '') : `${t.slice(0, -1).join(', ')} o ${t.at(-1)}`;
}

function mesMas(mes: string, n: number): string {
  const [a, m] = mes.split('-').map(Number) as [number, number];
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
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

/** Ejemplo del ganador con las cifras que cuentan subrayadas («5427» → «N.º 0427»). */
function EjemploGanador({ t }: { t: TamanoRifa }) {
  if (t.regla.tipo !== 'ultimas-cifras') return null;
  const n = t.regla.cifras;
  const mayor = '5427';
  const cuenta = mayor.slice(-n);
  const boleto = formatearBoleto(Number(cuenta), t.cifras).replace('N.º ', '');
  return (
    <p>
      Si el premio mayor es{' '}
      <span className="w5-mono">
        {mayor.slice(0, mayor.length - n)}
        <span className="w5-sub">{cuenta}</span>
      </span>
      , gana el boleto N.º&nbsp;
      <span className="w5-mono">
        {boleto.slice(0, boleto.length - n)}
        <span className="w5-sub">{boleto.slice(-n)}</span>
      </span>
      .
    </p>
  );
}

function RangoBoletos({ t }: { t: TamanoRifa }) {
  return (
    <p>
      Tus boletos van del N.º&nbsp;<M>{formatearBoleto(0, t.cifras).replace('N.º ', '')}</M> al N.º&nbsp;<M>{formatearBoleto(t.boletos - 1, t.cifras).replace('N.º ', '')}</M>.
    </p>
  );
}

function Punto({ icono, children }: { icono: string; children: ReactNode }) {
  return (
    <li>
      <Icono nombre={icono} tamano={16} />
      <span>{children}</span>
    </li>
  );
}

interface PropsTipo {
  id: string;
  icono: string;
  titulo: string;
  elegida: boolean;
  apagada: boolean;
  /** «Pronto» como texto, no solo color. */
  pronto?: boolean;
  alElegir: () => void;
  children: ReactNode;
}

/** Una de las dos formas de elegir al ganador, como radio del grupo «¿Cómo se elige al ganador?». */
function OpcionTipo({ id, icono, titulo, elegida, apagada, pronto, alElegir, children }: PropsTipo) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegida}
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-d`}
      {...(apagada ? { 'aria-disabled': true } : {})}
      className={`r5-tipo${elegida ? ' is-elegida' : ''}${apagada ? ' is-apagada' : ''}`}
      onClick={alElegir}
    >
      <span className="r5-tipo__cab">
        <span className="cl-icono-caja">
          <Icono nombre={icono} />
        </span>
        <span className="w5-h4" id={`${id}-t`}>
          {titulo}
        </span>
        {pronto ? <span className="r5-pronto">Pronto</span> : <span className="w5-radio" aria-hidden="true" />}
      </span>
      <span className="r5-tipo__cuerpo" id={`${id}-d`}>
        {children}
      </span>
    </button>
  );
}

export function R9Sorteo() {
  const a = useAsistente();
  const repo = useRepositorio();
  const variante = useVariante();
  const { borrador: b, reglas } = a;
  const hoy = a.hoy;
  const primera = primeraFechaPosible(hoy, reglas ? diasCalendario(reglas) : 0);
  const extraRevision = reglas?.diasRevisionEsperados ?? 0;
  const mesMinimo = primera.slice(0, 7);
  const [mes, setMes] = useState<string | null>(null);
  const [cambio, setCambio] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useAvisoBreve();
  // Lo elegido con el otro tipo, para verlo como estaba al volver (no se borra hasta guardar otra cosa).
  const [conLoteria, setConLoteria] = useState<Partial<BorradorRifa> | null>(null);
  const [conAleatorio, setConAleatorio] = useState<Partial<BorradorRifa> | null>(null);
  const [avisarme, setAvisarme] = useState<'enviando' | 'listo' | 'error' | null>(null);
  const aplicada = useRef(false);

  // Mesa TR1b: la rifa de 100.000 boletos a $ 2.000 con el sorteo el 05/02/2027 a las 20:00 (diseno/sorteo/ENTREGA.md).
  useEffect(() => {
    if (variante !== 'aleatorio' || aplicada.current || a.estado !== 'listo') return;
    aplicada.current = true;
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
  const tamanosLoteria = tamanos.filter((t) => tiposPermitidos(t.boletos).includes('loteria')).map((t) => t.boletos);
  const tamanosSoloAleatorio = tamanos.filter((t) => !tiposPermitidos(t.boletos).includes('loteria')).map((t) => t.boletos);
  const cifrasPremioMayor = Math.max(0, ...tamanos.map((t) => (t.regla.tipo === 'ultimas-cifras' ? t.regla.cifras : 0)));
  const dias = reglas?.diasMinimosSorteo ?? 0;
  const motivoLoteria = b.boletos ? `No disponible para ${formatearCantidad(b.boletos)} boletos: el premio mayor tiene ${cifrasPremioMayor} cifras.` : '';
  const motivoAleatorio = 'Todavía no está disponible. Lo activamos cuando el operador y la autoridad aprueben el generador.';

  // Mes visible: el de la fecha elegida (con el anterior si cabe) o el primero posible.
  const lot = tipo === 'loteria' ? b.loteria : undefined;
  // Con número aleatorio, la fecha y la hora son las del borrador solo si ya se eligieron para ese tipo.
  const fechaA = tipo === 'aleatorio' && b.tipoSorteo === 'aleatorio' ? b.fechaSorteo : undefined;
  const horaA = tipo === 'aleatorio' && b.tipoSorteo === 'aleatorio' ? b.horaSorteo : undefined;
  const fecha = tipo === 'loteria' ? b.fechaSorteo : fechaA;
  const mesInicial = fecha ? (mesMas(fecha.slice(0, 7), -1) >= mesMinimo ? mesMas(fecha.slice(0, 7), -1) : mesMinimo) : mesMinimo;
  const mesVisible = mes ?? mesInicial;
  const validas = new Set(
    !reglas ? [] : tipo === 'aleatorio' ? validasAleatorio(reglas, mesMas(mesVisible, 1), hoy) : lot ? validasHasta(lot, reglas, mesMas(mesVisible, 1), hoy) : [],
  );
  const tamano = reglas && b.boletos ? buscarTamano(b.boletos, reglas.tamanos) : undefined;
  const hora = tipo === 'aleatorio' ? horaA : lot ? datosLoteria(lot).hora : '23:00';
  const horas = new Set(LOTERIAS.map((l) => l.hora));
  const opcionesHora = horasPosibles(desde, hasta);
  if (horaA && !opcionesHora.includes(horaA)) opcionesHora.push(horaA);

  const elegirTipo = (t: TipoSorteo) => {
    if (t === tipo) return;
    if (t === 'aleatorio' && !aleatorioDisponible) return setAviso(motivoAleatorio);
    if (t === 'loteria' && !loteriaPermitida) return setAviso(motivoLoteria);
    setError(null);
    setCambio(null);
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
    const l = datosLoteria(id);
    if (b.fechaSorteo) setCambio(`Cambiaste a la ${l.nombre}. Juega los ${plural(nombreDia(primeraValida(id)))}: elige una fecha de nuevo.`);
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
    if (tipo === 'aleatorio') return fijarAleatorio({ fechaSorteo: f });
    setError(null);
    setCambio(null);
    a.cambiar((x) => ({ ...quitar(x, 'cierreVentas'), fechaSorteo: f }));
    void a.guardar();
  };

  const primeraValida = (id: IdLoteria): string => (reglas ? (validasHasta(id, reglas, mesMas(mesMinimo, 1), hoy)[0] ?? primera) : primera);

  const noValida = (f: string) => {
    if (!reglas) return;
    if (tipo === 'aleatorio') {
      setAviso(`El ${formatearFecha(f)} queda muy pronto. ${textoDiasSolicitud(reglas)} La primera fecha posible es el ${formatearFecha(primera)}.`);
      return;
    }
    if (!lot) return;
    const l = datosLoteria(lot);
    const dia = nombreDia(primeraValida(lot));
    if (f < primera) {
      setAviso(`El ${formatearFecha(f)} queda muy pronto. ${textoDiasSolicitud(reglas)} La primera fecha posible es el ${formatearFecha(primeraValida(lot))}.`);
    } else {
      setAviso(`El ${formatearFecha(f)} no juega la ${l.nombre}. Elige un ${dia}.`);
    }
  };

  const validar = () => {
    if (!tipo) {
      setError('Sin tipo');
      return false;
    }
    if (tipo === 'aleatorio') {
      if (!fechaA) {
        setError('Elige la fecha del sorteo.');
        return false;
      }
      if (!horaA) {
        setError('Elige la hora del sorteo.');
        document.getElementById('r9-hora')?.focus();
        return false;
      }
      if (minutos(horaA) < minutos(desde) || minutos(horaA) > minutos(hasta)) {
        setError(`Elige una hora entre las ${desde} y las ${hasta}.`);
        return false;
      }
      a.cambiar((x) => ({ ...quitar(x, 'loteria'), tipoSorteo: 'aleatorio' }));
      return true;
    }
    if (!lot) {
      setError('Elige una lotería.');
      return false;
    }
    if (!b.fechaSorteo) {
      setError('Elige la fecha del sorteo.');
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
  const cierre = fecha ? textoCierre(cierreInstante) : null;
  const regla = reglas ? reglaCierre(reglas) : null;
  const errorFecha = error === 'Elige la fecha del sorteo.';
  const errorHora = error === 'Elige la hora del sorteo.' || (!!error && error.startsWith('Elige una hora'));

  const subtitulo = !loteriaPermitida
    ? b.boletos
      ? aleatorioDisponible
        ? `Tu rifa tiene ${formatearCantidad(b.boletos)} boletos: solo se puede con número aleatorio.`
        : `Tu rifa tiene ${formatearCantidad(b.boletos)} boletos: solo se puede con número aleatorio, que todavía no está disponible. Vuelve al paso 2 y elige menos boletos.`
      : ''
    : 'Elige una forma. No la puedes cambiar después de que la autoridad apruebe la rifa.';

  const errorCampo = (texto: string | null) =>
    texto ? (
      <span className="cl-campo__error" role="alert">
        <Icono nombre="alerta" tamano={16} />
        <span>{texto}</span>
      </span>
    ) : null;

  const leyenda = (
    <div className="w5-leyenda" style={{ marginTop: 12 }} aria-hidden="true">
      <span>
        <i className="l-disp" />
        Disponible
      </span>
      <span>
        <i className="l-eleg" />
        Elegida
      </span>
      <span>
        <i className="l-no" />
        No disponible
      </span>
    </div>
  );

  const explicaDias = reglas ? (
    <>
      {monoNumeros(textoDiasSolicitud(reglas))} Contamos desde hoy (<M>{formatearFecha(hoy)}</M>)
      {extraRevision > 0 ? (
        <>
          {' '}
          más <M>{extraRevision}</M> días de revisión
        </>
      ) : null}
      . Si la radicación se demora, la fecha puede tener que cambiar.
    </>
  ) : null;

  const cierreDes = (
    <div className="w5-des" aria-live="polite">
      <span className="w5-des__et">Cierre de ventas</span>
      {cierre ? <span className="w5-des__cifra">{cierre}</span> : <span className="w5-des__cifra" />}
      {regla ? (
        <span className="w5-des__base">
          <ChipOrigen origen={regla.origen} />
          {regla.texto}
        </span>
      ) : null}
    </div>
  );

  return (
    <AsistentePasos
      paso={3}
      validar={validar}
      simulador={reglas ? <SimuladorConCalculo borrador={b} reglas={reglas} /> : null}
      capas={<Aviso texto={aviso} />}
    >
      <div className="w5-form">
        <div className="w5-encabezado">
          <h2 id="r9-titulo">¿Cómo se elige al ganador?</h2>
          {subtitulo ? <p>{monoNumeros(subtitulo)}</p> : null}
        </div>
        <div className="w5-pila-4">
          <div className="r5-tipos" role="radiogroup" aria-labelledby="r9-titulo">
            <OpcionTipo id="r9-tipo-loteria" icono="sorteo" titulo="Con una lotería tradicional" elegida={tipo === 'loteria'} apagada={!loteriaPermitida} alElegir={() => elegirTipo('loteria')}>
              {!loteriaPermitida ? (
                <span className="w5-pie w5-gris">{motivoLoteria}</span>
              ) : !aleatorioDisponible ? (
                <span className="w5-pie w5-gris">Rifas de {unirCantidades(tamanosLoteria)} boletos.</span>
              ) : (
                <>
                  <span>Gana el boleto que coincide con las últimas cifras del premio mayor de la lotería que elijas.</span>
                  <ul className="r5-tipo__lista">
                    <Punto icono="check">Rifas de {unirCantidades(tamanosLoteria)} boletos.</Punto>
                    <Punto icono="check">El sorteo lo hace y lo transmite la lotería. No necesitas transmitir.</Punto>
                    <Punto icono="fecha">La fecha es la de un sorteo de esa lotería, a más de {dias} días.</Punto>
                    <Punto icono="editar">Apenas sale el resultado, registras el número ganador y el enlace oficial.</Punto>
                  </ul>
                </>
              )}
            </OpcionTipo>
            <OpcionTipo
              id="r9-tipo-aleatorio"
              icono="azar"
              titulo="Con número aleatorio en vivo"
              elegida={tipo === 'aleatorio'}
              apagada={!aleatorioDisponible}
              pronto={!aleatorioDisponible}
              alElegir={() => elegirTipo('aleatorio')}
            >
              {!aleatorioDisponible ? (
                <span className="w5-pie">{motivoAleatorio}</span>
              ) : (
                <>
                  <span>Clover pide un número al azar que cualquiera puede comprobar, a la hora autorizada, y lo transmite en vivo.</span>
                  {tipo !== 'aleatorio' ? (
                    <ul className="r5-tipo__lista">
                      <Punto icono="check">
                        Cualquier tamaño del catálogo{tamanosSoloAleatorio.length ? `, también ${unirCantidades(tamanosSoloAleatorio)} boletos` : ''}.
                      </Punto>
                      <Punto icono="video">La transmisión en vivo es obligatoria, en la fecha y hora de la autorización.</Punto>
                      <Punto icono="fecha">Tú eliges el día y la hora, a más de {dias} días.</Punto>
                      {costo !== null ? <Punto icono="finanzas">Tiene un costo por sorteo: {formatearPesos(costo)}.</Punto> : null}
                    </ul>
                  ) : null}
                </>
              )}
            </OpcionTipo>
          </div>
          {error === 'Sin tipo' ? errorCampo(subtitulo) : null}
          {!aleatorioDisponible ? (
            <div className="w5-pila-2">
              <p>
                <button type="button" className="r5-enlace-boton r5-avisarme" onClick={() => void pedirAviso()} disabled={avisarme === 'enviando' || avisarme === 'listo'}>
                  <Icono nombre="notificaciones" tamano={20} />
                  <span>Avisarme cuando esté</span>
                </button>
              </p>
              <p className="w5-pie" role="status">
                {avisarme === 'listo' ? 'Te avisamos cuando esté disponible.' : avisarme === 'error' ? 'No pudimos guardar tu aviso. Inténtalo de nuevo.' : null}
              </p>
              {tamanosSoloAleatorio.length ? <p className="w5-pie w5-gris">Mientras tanto, las rifas de {unirCantidades(tamanosSoloAleatorio)} boletos no se pueden crear.</p> : null}
            </div>
          ) : null}
          <div className="cl-aviso">
            <Icono nombre="info" />
            <div>
              <p className="w5-fuerte">En los dos, si el número cae en un boleto sin vender</p>
              <p className="w5-pie">No hay ganador en ese intento y debes pedir a la autoridad una nueva fecha. Clover te guía.</p>
            </div>
          </div>
        </div>

        {tipo === 'loteria' ? (
          <>
            <h3 className="w5-h3">Lotería y fecha</h3>
            <div className="cl-campo">
              <span className="cl-campo__etiqueta" id="r9-loteria">
                Lotería
              </span>
              <div className="w5-opciones" role="radiogroup" aria-labelledby="r9-loteria" style={{ gap: '16px 24px' }}>
                {LOTERIAS.map((x) => {
                  const es = x.id === lot;
                  const pf = primeraValida(x.id);
                  return (
                    <button key={x.id} type="button" role="radio" aria-checked={es} className={`w5-opcion${es ? ' is-elegida' : ''}`} onClick={() => elegirLoteria(x.id)}>
                      <span className="w5-radio" />
                      <div>
                        <p className="w5-opcion__t">{x.nombre}</p>
                        <p className="w5-opcion__d">
                          Juega los {plural(nombreDia(pf))} · Primera fecha posible: <M>{formatearFecha(pf)}</M>
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
              {error === 'Elige una lotería.' ? errorCampo(error) : null}
              <span className="cl-campo__ayuda">
                {horas.size === 1 ? (
                  <>
                    Todas sortean a las <M>{[...horas][0]}</M>.{' '}
                  </>
                ) : null}
                {reglas ? monoNumeros(textoDiasSolicitud(reglas)) : null}
              </span>
            </div>
            <div className="cl-campo">
              <span className="cl-campo__etiqueta">Fecha del sorteo</span>
              {cambio ? (
                <p className="r5-aviso-gris" role="status">
                  {cambio}
                </p>
              ) : !lot ? (
                <p className="r5-aviso-gris">Elige primero una lotería para ver las fechas disponibles.</p>
              ) : null}
              <Calendario
                mes={mesVisible}
                mesMinimo={mesMinimo}
                alCambiarMes={setMes}
                validas={validas}
                elegida={fecha}
                descripcion="r9-explica"
                alElegir={elegirFecha}
                alNoValida={noValida}
              />
              {leyenda}
              {errorFecha ? errorCampo(error) : null}
              {l && reglas ? (
                <p className="w5-gris" id="r9-explica" style={{ marginTop: 8 }}>
                  Solo puedes elegir {plural(nombreDia(primeraValida(l.id)))}, cuando juega la {l.nombre}, desde el <M>{formatearFecha(primeraValida(l.id))}</M>. Por eso las demás fechas están apagadas.{' '}
                  {explicaDias}
                </p>
              ) : null}
            </div>
          </>
        ) : null}

        {tipo === 'aleatorio' ? (
          <>
            <h3 className="w5-h3">Día y hora del sorteo</h3>
            <div className="cl-campo">
              <span className="cl-campo__etiqueta">Fecha</span>
              <Calendario
                mes={mesVisible}
                mesMinimo={mesMinimo}
                alCambiarMes={setMes}
                validas={validas}
                elegida={fechaA}
                descripcion="r9-explica"
                alElegir={elegirFecha}
                alNoValida={noValida}
              />
              {leyenda}
              {errorFecha ? errorCampo(error) : null}
            </div>
            <div className={`cl-campo r5-campo-hora${errorHora ? ' is-error' : ''}`}>
              <label className="cl-campo__etiqueta" htmlFor="r9-hora">
                Hora
              </label>
              <div className={`cl-entrada cl-entrada--mono${errorHora ? ' w5-entrada-error' : ''}`}>
                <select
                  id="r9-hora"
                  value={horaA ?? ''}
                  aria-describedby="r9-explica"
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
                <Icono nombre="abajo" tamano={20} />
              </div>
              {errorHora ? errorCampo(error) : null}
            </div>
            <p className="w5-gris" id="r9-explica">
              Entre las <M>{desde}</M> y las <M>{hasta}</M>, a más de <M>{dias}</M> días.{' '}
              {cierre ? (
                <>
                  Las ventas cierran el <M>{cierre}</M>.
                </>
              ) : regla ? (
                regla.texto
              ) : null}{' '}
              {explicaDias}
            </p>
            <section className="w5-pila-3" aria-labelledby="r9-implica">
              <h3 className="w5-h3" id="r9-implica">
                Lo que implica
              </h3>
              <ul className="r5-implica">
                <li>
                  <span className="r5-implica__ico">
                    <Icono nombre="video" tamano={16} />
                  </span>
                  <div>
                    <p>Transmisión en vivo, obligatoria</p>
                    <p className="w5-pie w5-gris">
                      El sorteo debe verse en vivo en la fecha y hora de la autorización, en Clover y en al menos dos redes al mismo tiempo
                      {redes.length ? `: ${unirLista(redes)}` : ''}.
                    </p>
                  </div>
                </li>
                <li>
                  <span className="r5-implica__ico">
                    <Icono nombre="enlace" tamano={16} />
                  </span>
                  <div>
                    <p>Un enlace único para tu sorteo</p>
                    <p className="w5-pie w5-gris">Lo recibes cuando aprueben la rifa, para compartirlo.</p>
                  </div>
                </li>
                {costo !== null ? (
                  <li>
                    <span className="r5-implica__ico">
                      <Icono nombre="finanzas" tamano={16} />
                    </span>
                    <div>
                      <p>Costo del sorteo</p>
                      <p className="w5-pie w5-gris">
                        <M>{formatearPesos(costo)}</M> · se suma a los pagos previos del resumen.
                      </p>
                    </div>
                  </li>
                ) : null}
                <li>
                  <span className="r5-implica__ico">
                    <Icono nombre="fecha" tamano={16} />
                  </span>
                  <div>
                    <p>Si cae en un boleto sin vender</p>
                    <p className="w5-pie w5-gris">Pides una nueva fecha a la autoridad y se sortea otra vez, en vivo.</p>
                  </div>
                </li>
              </ul>
            </section>
          </>
        ) : null}

        {tipo && (tipo === 'aleatorio' || l) ? (
          <section className="w5-tarjeta w5-tarjeta--tinta r5-tu-sorteo" aria-label="Tu sorteo">
            <div className="w5-pila-3">
              <div className="w5-fila" style={{ gap: 12 }}>
                <span className="cl-icono-caja">
                  <Icono nombre={tipo === 'aleatorio' ? 'azar' : 'sorteo'} />
                </span>
                <h3 className="w5-h4">Tu sorteo</h3>
              </div>
              {fecha && hora ? (
                <div aria-live="polite">
                  <p>{tipo === 'aleatorio' ? 'Número aleatorio en vivo' : l?.nombre}</p>
                  <p className="w5-mono" style={{ fontSize: 20, lineHeight: '25px' }}>
                    {capitalizar(nombreDia(fecha))}
                    <br />
                    {formatearFecha(fecha)} · {hora}
                  </p>
                </div>
              ) : (
                <p className="w5-gris">{tipo === 'aleatorio' ? 'Elige el día y la hora.' : 'Elige una fecha en el calendario.'}</p>
              )}
            </div>
            {fecha && hora ? (
              <div className="w5-pila-3">
                <div className="w5-des">
                  <span className="w5-des__et">Hora del sorteo</span>
                  <span className="w5-des__cifra">{hora}</span>
                  {tipo === 'aleatorio' ? (
                    <span className="w5-des__base">
                      La eliges tú, entre las <M>{desde}</M> y las <M>{hasta}</M>.
                    </span>
                  ) : (
                    <span className="w5-des__base w5-fila" style={{ gap: 4 }}>
                      <Icono nombre="candado" tamano={16} />
                      La fija la lotería.
                    </span>
                  )}
                </div>
                {cierreDes}
                <div className="w5-des">
                  <span className="w5-des__et">Ventas</span>
                  <span className="w5-des__cifra" />
                  <span className="w5-des__base">Desde que publiques la rifa autorizada hasta el cierre.</span>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        {tipo ? (
          <section className="w5-tarjeta w5-tarjeta--gris w5-pila-3" aria-labelledby="r9-numero-ganador">
            <div className="w5-fila" style={{ gap: 12 }}>
              <span className="cl-icono-caja" style={{ background: '#fff' }}>
                <Icono nombre="balota" />
              </span>
              <h3 className="w5-h4" id="r9-numero-ganador">
                Cómo sale el número ganador
              </h3>
            </div>
            {tipo === 'aleatorio' ? (
              <p>
                Gana el boleto que coincide con las últimas cifras del número al azar que Clover pide
                {fechaA && horaA ? (
                  <>
                    {' '}
                    el <M>{formatearFecha(fechaA)}</M> a las <M>{horaA}</M>
                  </>
                ) : (
                  ' a la hora autorizada'
                )}
                .
              </p>
            ) : tamano && l && fecha ? (
              <p>{conMono(textoAyudaSorteo(tamano, l.id, formatearFecha(fecha)))}</p>
            ) : (
              <p>
                El ganador es el boleto cuyas cifras coinciden con las del premio mayor de la {l ? `${l.nombre} en la fecha que elijas` : 'lotería que elijas'}.
              </p>
            )}
            {tamano && tipo === 'loteria' ? <EjemploGanador t={tamano} /> : null}
            {tamano ? <RangoBoletos t={tamano} /> : null}
          </section>
        ) : null}
      </div>
    </AsistentePasos>
  );
}
