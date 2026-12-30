/**
 * «Tu control» en el repositorio de ejemplo. Suma los boletos y las reservas de verdad de la sesión. `escena` arranca en un
 * estado concreto para mirar cada pantalla; sin ella, la cuenta empieza libre y sin límites, como todas.
 */
import type { Autoexclusion, LimiteGasto, MetodosControl, PeriodoLimite, PlazoAutoexclusion, TuControl } from '../control';
import { cantidad, partesColombia, pesos } from '../logica/formato';
import { diaLargo, diaYHora, PERIODO, PERIODOS } from '../logica/control';
import { ErrorDatos } from '../repositorio';
import type { Boleto, FechaISO, Rifa } from '../tipos';

export type EscenaControl =
  | 'gasto' | 'limites' | 'espera' | 'confirmar' | 'tope' | 'pregunta' | 'otra_moneda' | 'pausa' | 'excluido' | 'sin_fecha' | 'cumplida' | 'volviendo' | 'volver'
  | 'mx' | 'us' | 'br';
export const ESCENAS_CONTROL: readonly EscenaControl[] = ['gasto', 'limites', 'espera', 'confirmar', 'tope', 'pregunta', 'otra_moneda', 'pausa', 'excluido', 'sin_fecha', 'cumplida', 'volviendo', 'volver', 'mx', 'us', 'br'];

interface Dependencias {
  ahora: () => Date;
  pausa: () => Promise<void>;
  exigirSesion: () => void;
  haySesion: () => boolean;
  boletos: () => Boleto[];
  rifa: (id: string) => Rifa | undefined;
  /** Lo apartado sin pagar, menos la reserva que se está pagando. */
  enReserva: (menos?: string) => number;
  /** Al pausar o autoexcluirse, los números apartados quedan libres. */
  soltarReservas: () => void;
  correo: () => string;
  escena?: EscenaControl;
}

const DIA = 86_400_000;
const PAISES: Record<'co' | 'mx' | 'us' | 'br', { moneda: string; linea: string; dia: number[]; semana: number[]; mes: number[]; volver: number[]; aviso: number }> = {
  co: { moneda: 'COP', linea: '106', dia: [50_000, 100_000, 200_000, 500_000], semana: [100_000, 300_000, 500_000, 1_000_000], mes: [300_000, 500_000, 1_000_000, 2_000_000], volver: [30_000, 50_000, 100_000], aviso: 1_000_000 },
  mx: { moneda: 'MXN', linea: '800 911 2000', dia: [250, 500, 1000, 2500], semana: [500, 1500, 2500, 5000], mes: [1500, 2500, 5000, 10_000], volver: [150, 250, 500], aviso: 5000 },
  us: { moneda: 'USD', linea: '988', dia: [25, 50, 100, 250], semana: [50, 150, 250, 500], mes: [150, 250, 500, 1000], volver: [25, 50, 100], aviso: 500 },
  br: { moneda: 'BRL', linea: '188', dia: [50, 100, 200, 500], semana: [100, 300, 500, 1000], mes: [300, 500, 1000, 2000], volver: [30, 50, 100], aviso: 1000 },
};
const ESPERA_SUBIR = 7;
const CONFIRMAR = 7;
const ESPERA_VOLVER = 7;
const MESES_CON_LIMITE = 3;
const PAUSA_MAXIMA = 30;
/** El código de ejemplo de toda la app. */
const CODIGO = '482190';

/** Medianoche de Colombia del día `f`, corrido `mas` días. */
const medianoche = (anio: number, mes: number, dia: number): Date => new Date(Date.UTC(anio, mes - 1, dia, 5));
const iso = (d: Date): FechaISO => d.toISOString();

function inicioDe(p: PeriodoLimite, f: Date): Date {
  const x = partesColombia(f);
  if (p === 'mes') return medianoche(x.anio, x.mes, 1);
  const atras = p === 'semana' ? (new Date(Date.UTC(x.anio, x.mes - 1, x.dia)).getUTCDay() + 6) % 7 : 0;
  return medianoche(x.anio, x.mes, x.dia - atras);
}
function finDe(p: PeriodoLimite, f: Date): Date {
  const i = inicioDe(p, f);
  if (p !== 'mes') return new Date(i.getTime() + (p === 'dia' ? 1 : 7) * DIA);
  const x = partesColombia(i);
  return medianoche(x.anio, x.mes + 1, 1);
}
function masMeses(f: Date, meses: number): Date {
  const x = partesColombia(f);
  const ultimo = new Date(Date.UTC(x.anio, x.mes - 1 + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(x.anio, x.mes - 1 + meses, Math.min(x.dia, ultimo), x.hora + 5, x.minuto, x.segundo));
}

interface Limite {
  valor: number;
  desde: Date;
  obligatorioHasta?: Date;
  cambio?: { valor?: number; desde: Date; hasta: Date };
}
interface Exclusion {
  codigo: string;
  plazo: PlazoAutoexclusion;
  desde: Date;
  hasta?: Date;
  minimo: Date;
  regreso?: { desde: Date; hasta: Date; periodo: PeriodoLimite; limite: number };
}
interface Compra {
  id: string;
  rifaId: string;
  rifa: string;
  numero: string;
  en: string;
  valor: number;
}

export function crearControlEjemplo(d: Dependencias): MetodosControl & {
  exigirPuedeComprar(): void;
  exigirLimite(precio: number, cuantos: number, minimo: number, reserva?: string): void;
  /** No se le muestra nada en venta. */
  bloqueado(): boolean;
  exigirVerRifa(id: string): void;
} {
  const pais = PAISES[d.escena === 'mx' || d.escena === 'us' || d.escena === 'br' ? d.escena : 'co'];
  const plata = (v: number) => pesos(v, pais.moneda);
  const limites = new Map<PeriodoLimite, Limite>();
  const extras: Compra[] = [];
  let pausa: { desde: Date; hasta: Date } | undefined;
  let exclusion: Exclusion | undefined;
  let preguntado = '';
  let codigoPara = '';
  let enOtraMoneda = d.escena === 'otra_moneda';

  // ---- La escena -----------------------------------------------------------------------------------
  if (d.escena) {
    const hoy = d.ahora();
    const escala = (pais.mes[2] ?? 1_000_000) / 1_000_000;
    const compra = (rifaId: string, rifa: string, numero: string, hace: number, valor: number) => extras.push({ id: `x-${rifaId}-${numero}`, rifaId, rifa, numero, en: iso(new Date(hoy.getTime() - hace)), valor: Math.max(1, Math.round(valor * escala)) });
    const cara = d.escena === 'pregunta' ? 6.5 : 1;
    compra('moto-yamaha-mt03', 'Moto Yamaha MT-03 2027', '0427', 60_000, 80_000 * cara);
    compra('moto-yamaha-mt03', 'Moto Yamaha MT-03 2027', '0433', 60_000, 80_000 * cara);
    if (inicioDe('mes', hoy).getTime() < inicioDe('semana', hoy).getTime()) compra('iphone-17-pro', 'iPhone 17 Pro', '0037', hoy.getTime() - inicioDe('semana', hoy).getTime() + 3_600_000, 50_000);
    const ayer = new Date(hoy.getTime() - 3 * DIA);
    if (['limites', 'espera', 'confirmar', 'mx', 'us', 'br'].includes(d.escena)) {
      limites.set('semana', { valor: 200_000 * escala, desde: ayer });
      limites.set('mes', { valor: 300_000 * escala, desde: ayer });
    }
    if (d.escena === 'tope') limites.set('semana', { valor: 160_000, desde: ayer });
    const semana = limites.get('semana');
    if (semana && d.escena === 'espera') semana.cambio = { valor: 300_000, desde: new Date(hoy.getTime() + 4 * DIA), hasta: new Date(hoy.getTime() + 11 * DIA) };
    if (semana && d.escena === 'confirmar') semana.cambio = { valor: 300_000, desde: new Date(hoy.getTime() - 3_600_000), hasta: new Date(hoy.getTime() + 7 * DIA) };
    if (d.escena === 'pausa') pausa = { desde: new Date(hoy.getTime() - 20 * 3_600_000), hasta: new Date(hoy.getTime() + 6 * DIA + 4 * 3_600_000) };
    const activar = (plazo: PlazoAutoexclusion, hace: number) => {
      const desde = new Date(hoy.getTime() - hace * DIA);
      const fin = plazo === 'sin_fecha' ? undefined : masMeses(desde, plazo === '1_ano' ? 12 : 6);
      exclusion = { codigo: 'CLV-AE-00031', plazo, desde, ...(fin ? { hasta: fin } : {}), minimo: fin ?? masMeses(desde, 12) };
    };
    if (d.escena === 'excluido') activar('6_meses', 0);
    if (d.escena === 'sin_fecha') activar('sin_fecha', 3);
    if (d.escena === 'cumplida' || d.escena === 'volviendo' || d.escena === 'volver') activar('6_meses', 190);
    if (exclusion && d.escena === 'volviendo') exclusion.regreso = { desde: new Date(hoy.getTime() + 5 * DIA), hasta: new Date(hoy.getTime() + 12 * DIA), periodo: 'mes', limite: 50_000 };
    if (exclusion && d.escena === 'volver') exclusion.regreso = { desde: new Date(hoy.getTime() - DIA), hasta: new Date(hoy.getTime() + 6 * DIA), periodo: 'mes', limite: 50_000 };
  }

  // ---- Cuentas ---------------------------------------------------------------------------------------
  const compras = (): Compra[] => [
    ...extras,
    ...d
      .boletos()
      .filter((b) => !extras.some((x) => x.rifaId === b.rifaId && x.numero === b.numero))
      .map((b) => ({ id: b.id, rifaId: b.rifaId, rifa: d.rifa(b.rifaId)?.nombre ?? '', numero: b.numero, en: b.compradoEn, valor: Math.round((b.valor * pais.aviso) / PAISES.co.aviso) })),
  ];
  const pagado = (desde: Date, hasta?: Date) =>
    compras()
      .filter((c) => Date.parse(c.en) >= desde.getTime() && (!hasta || Date.parse(c.en) < hasta.getTime()))
      .reduce((s, c) => s + c.valor, 0);
  const enPausa = () => (pausa && pausa.hasta.getTime() > d.ahora().getTime() ? pausa : undefined);

  const medir = (menos?: string): LimiteGasto[] => {
    const ahora = d.ahora();
    return PERIODOS.flatMap((periodo) => {
      const l = limites.get(periodo);
      if (!l) return [];
      if (l.cambio && l.cambio.hasta.getTime() <= ahora.getTime()) delete l.cambio;
      const enReserva = d.enReserva(menos);
      const lleva = pagado(inicioDe(periodo, ahora)) + enReserva;
      return [
        {
          periodo,
          moneda: pais.moneda,
          valor: l.valor,
          lleva,
          enReserva,
          queda: Math.max(0, l.valor - lleva),
          porcentaje: Math.min(100, Math.floor((lleva * 100) / l.valor)),
          renuevaEn: iso(finDe(periodo, ahora)),
          desde: iso(l.desde),
          ...(l.obligatorioHasta && l.obligatorioHasta.getTime() > ahora.getTime() ? { obligatorioHasta: iso(l.obligatorioHasta) } : {}),
          ...(l.cambio
            ? { cambio: { quitar: l.cambio.valor === undefined, ...(l.cambio.valor === undefined ? {} : { valor: l.cambio.valor }), confirmarDesde: iso(l.cambio.desde), confirmarHasta: iso(l.cambio.hasta), sePuedeConfirmar: ahora.getTime() >= l.cambio.desde.getTime() } }
            : {}),
        },
      ];
    });
  };

  const verExclusion = (x: Exclusion): Autoexclusion => {
    const ahora = d.ahora().getTime();
    const r = x.regreso && x.regreso.hasta.getTime() > ahora ? x.regreso : undefined;
    const cumplida = ahora >= x.minimo.getTime();
    const dia = (f: Date) => inicioDe('dia', f).getTime();
    return {
      codigo: x.codigo,
      plazo: x.plazo,
      desde: iso(x.desde),
      ...(x.hasta ? { hasta: iso(x.hasta), diasRestantes: Math.max(0, Math.round((dia(x.hasta) - dia(d.ahora())) / DIA)) } : {}),
      cumplida,
      puedePedirVolver: cumplida && !r,
      volverDesde: iso(x.minimo),
      ...(r ? { regreso: { confirmarDesde: iso(r.desde), confirmarHasta: iso(r.hasta), sePuedeConfirmar: ahora >= r.desde.getTime(), periodo: r.periodo, limite: r.limite, moneda: pais.moneda } } : {}),
    };
  };

  const plazos = () => {
    const ahora = d.ahora();
    return (['6_meses', '1_ano', 'sin_fecha'] as const).map((plazo) => {
      const hasta = plazo === 'sin_fecha' ? undefined : masMeses(ahora, plazo === '1_ano' ? 12 : 6);
      return { plazo, nombre: plazo === '6_meses' ? '6 meses' : plazo === '1_ano' ? '1 año' : 'Sin fecha', ...(hasta ? { hasta: iso(hasta) } : {}), minimoHasta: iso(hasta ?? masMeses(ahora, 12)), texto: hasta ? `Hasta el ${diaLargo(hasta)}` : 'Dura al menos 1 año. Después decides tú' };
    });
  };

  function ver(): TuControl {
    const ahora = d.ahora();
    const p = exclusion ? undefined : enPausa();
    const mes = inicioDe('mes', ahora);
    const delMes = compras().filter((c) => Date.parse(c.en) >= mes.getTime());
    const gastado = { dia: pagado(inicioDe('dia', ahora)), semana: pagado(inicioDe('semana', ahora)), mes: pagado(mes) };
    const medidas = enOtraMoneda ? [] : medir();
    const preguntar = !exclusion && !p && medidas.length === 0 && gastado.mes >= pais.aviso && preguntado !== iso(mes);
    return structuredClone({
      estado: exclusion ? 'autoexclusion' : p ? 'pausa' : 'libre',
      moneda: pais.moneda,
      gastado,
      ultimoMes: pagado(new Date(ahora.getTime() - 30 * DIA)),
      enReserva: d.enReserva(),
      mes: { boletos: delMes.length, rifas: new Set(delMes.map((c) => c.rifaId)).size },
      limites: medidas,
      faltaEnEstaMoneda: enOtraMoneda,
      ...(p ? { pausa: { desde: iso(p.desde), hasta: iso(p.hasta) } } : {}),
      ...(exclusion ? { autoexclusion: verExclusion(exclusion) } : {}),
      opciones: {
        botones: { dia: pais.dia, semana: pais.semana, mes: pais.mes },
        botonesVolver: pais.volver,
        pausas: [24, 168, 720]
          .map((horas) => ({ horas, nombre: horas < 48 ? `${horas} horas` : `${horas / 24} días`, hasta: iso(new Date((p?.hasta ?? ahora).getTime() + horas * 3_600_000)) }))
          .filter((o) => Date.parse(o.hasta) <= ahora.getTime() + PAUSA_MAXIMA * DIA),
        plazos: plazos(),
        esperaSubirDias: ESPERA_SUBIR,
        confirmarDias: CONFIRMAR,
        esperaVolverDias: ESPERA_VOLVER,
        limiteVolverMeses: MESES_CON_LIMITE,
      },
      ...(preguntar ? { preguntarLimite: { gastado: gastado.mes } } : {}),
      lineaAyuda: pais.linea,
      porSortear: d.boletos().filter((b) => b.estado === 'en_venta' || b.estado === 'sorteo_pendiente').length,
    } satisfies TuControl);
  }

  const mal = (codigoApi: string, mensaje: string, codigo: 'paso_no_disponible' | 'datos_invalidos' | 'no_encontrado' | 'codigo_invalido' = 'paso_no_disponible') => new ErrorDatos(codigo, mensaje, { codigoApi });
  const exigirCodigo = (para: string, codigo: string) => {
    if (codigoPara !== para) throw mal('CODIGO_INEXISTENTE', 'Pide un código nuevo para seguir.', 'codigo_invalido');
    if (codigo.replace(/\D/g, '') !== CODIGO) throw new ErrorDatos('codigo_invalido', 'Ese código no es. Te quedan 4 intentos.', { codigoApi: 'CODIGO_INCORRECTO', detalles: { intentos_restantes: 4 } });
    codigoPara = '';
  };
  const enviar = (para: string) => {
    codigoPara = para;
    const [nombre = '', dominio = ''] = d.correo().split('@');
    return { destino: `${nombre.slice(0, 2)}***@${dominio}`, cifras: 6, venceEn: iso(new Date(d.ahora().getTime() + 10 * 60_000)), reenviarEnSegundos: 60 };
  };
  const puesto = (p: PeriodoLimite): Limite => {
    const l = limites.get(p);
    if (!l) throw mal('LIMITE_NO_ENCONTRADO', `No tienes un límite por ${PERIODO[p].nombre}.`, 'no_encontrado');
    return l;
  };
  const vigente = (): Exclusion => {
    if (!exclusion) throw mal('AUTOEXCLUSION_NO_ENCONTRADA', 'No tienes una autoexclusión activa.', 'no_encontrado');
    return exclusion;
  };
  const cumplida = (): Exclusion => {
    const x = vigente();
    if (d.ahora().getTime() < x.minimo.getTime()) throw mal('AUTOEXCLUSION_VIGENTE', `Puedes pedir volver desde el ${diaLargo(x.minimo)}. Nadie la puede acortar.`);
    return x;
  };
  const listo = async <T>(f: () => T): Promise<T> => {
    await d.pausa();
    d.exigirSesion();
    return f();
  };

  return {
    control: () => listo(ver),
    actividadGasto: (mes) =>
      listo(() => {
        const hoy = inicioDe('mes', d.ahora());
        const p = partesColombia(hoy);
        const clave = (a: number, m: number) => {
          const x = partesColombia(medianoche(a, m, 1));
          return `${x.anio}-${String(x.mes).padStart(2, '0')}`;
        };
        const elegido = mes ?? clave(p.anio, p.mes);
        const tramo = (k: string) => {
          const [a = 0, m = 0] = k.split('-').map(Number);
          return [medianoche(a, m, 1), medianoche(a, m + 1, 1)] as const;
        };
        const meses = [5, 4, 3, 2, 1, 0].map((n) => clave(p.anio, p.mes - n)).map((k) => ({ mes: k, gastado: pagado(...tramo(k)) }));
        const [desde, hasta] = tramo(elegido);
        const juntas = new Map<string, ReturnType<typeof nueva>>();
        const nueva = (c: Compra) => ({ rifaId: c.rifaId, rifa: c.rifa, compradaEn: c.en, numeros: [] as string[], boletoId: c.id, valor: 0, devuelto: 0 });
        for (const c of compras().sort((a, b) => b.en.localeCompare(a.en))) {
          if (Date.parse(c.en) < desde.getTime() || Date.parse(c.en) >= hasta.getTime()) continue;
          const k = `${c.rifaId}|${c.en}`;
          const x = juntas.get(k) ?? nueva(c);
          x.numeros.push(c.numero);
          x.valor += c.valor;
          juntas.set(k, x);
        }
        return {
          mes: elegido,
          moneda: pais.moneda,
          gastado: pagado(desde, hasta),
          meses,
          compras: [...juntas.values()],
          siempre: { gastado: compras().reduce((s, c) => s + c.valor, 0), devuelto: 0, premios: d.boletos().filter((b) => b.estado === 'ganador').length, boletos: compras().length },
        };
      }),
    ponerLimite: (periodo, valor) =>
      listo(() => {
        if (!Number.isInteger(valor) || valor <= 0) throw mal('VALOR_INVALIDO', 'Escribe un valor mayor que cero.', 'datos_invalidos');
        const i = PERIODOS.indexOf(periodo);
        const mayor = PERIODOS.slice(i + 1).find((p) => (limites.get(p)?.valor ?? Infinity) < valor);
        if (mayor) throw mal('LIMITES_NO_CUADRAN', `Es más que tu límite ${mayor === 'semana' ? 'de la semana' : 'del mes'}: ${plata(limites.get(mayor)?.valor ?? 0)}.`, 'datos_invalidos');
        const ahora = d.ahora();
        const antes = limites.get(periodo);
        if (antes?.valor === valor && !antes.cambio) throw mal('SIN_CAMBIOS', 'Ese ya es tu límite.', 'datos_invalidos');
        if (antes && valor > antes.valor) {
          if (antes.obligatorioHasta && antes.obligatorioHasta.getTime() > ahora.getTime()) throw mal('LIMITE_OBLIGATORIO', `Este límite es obligatorio hasta el ${diaLargo(antes.obligatorioHasta)}. Bajarlo sí se puede.`);
          const desde = new Date(ahora.getTime() + ESPERA_SUBIR * DIA);
          antes.cambio = { valor, desde, hasta: new Date(desde.getTime() + CONFIRMAR * DIA) };
          return { ...ver(), resultado: 'en_espera' as const, tambienBajaron: [] };
        }
        enOtraMoneda = false;
        limites.set(periodo, { valor, desde: ahora, ...(antes?.obligatorioHasta ? { obligatorioHasta: antes.obligatorioHasta } : {}) });
        const tambienBajaron = PERIODOS.slice(0, i).filter((p) => (limites.get(p)?.valor ?? 0) > valor);
        for (const p of tambienBajaron) {
          const antes = limites.get(p);
          if (antes) limites.set(p, { ...antes, valor, desde: ahora });
        }
        return { ...ver(), resultado: antes ? ('bajado' as const) : ('puesto' as const), tambienBajaron };
      }),
    quitarLimite: (periodo) =>
      listo(() => {
        const l = puesto(periodo);
        const ahora = d.ahora();
        if (l.obligatorioHasta && l.obligatorioHasta.getTime() > ahora.getTime()) throw mal('LIMITE_OBLIGATORIO', `Este límite es obligatorio hasta el ${diaLargo(l.obligatorioHasta)}. Bajarlo sí se puede.`);
        const desde = new Date(ahora.getTime() + ESPERA_SUBIR * DIA);
        l.cambio = { desde, hasta: new Date(desde.getTime() + CONFIRMAR * DIA) };
        return ver();
      }),
    confirmarCambioLimite: (periodo) =>
      listo(() => {
        const l = puesto(periodo);
        if (!l.cambio) throw mal('SIN_CAMBIO_EN_ESPERA', 'Ya no hay un cambio en espera. Tu límite queda como estaba.');
        if (d.ahora().getTime() < l.cambio.desde.getTime()) throw mal('TODAVIA_EN_ESPERA', `Puedes confirmarlo desde el ${diaLargo(l.cambio.desde)}.`);
        if (l.cambio.valor === undefined) limites.delete(periodo);
        else limites.set(periodo, { valor: l.cambio.valor, desde: d.ahora() });
        return ver();
      }),
    cancelarCambioLimite: (periodo) =>
      listo(() => {
        const l = puesto(periodo);
        if (!l.cambio) throw mal('SIN_CAMBIO_EN_ESPERA', 'Ya no hay un cambio en espera. Tu límite queda como estaba.');
        delete l.cambio;
        return ver();
      }),
    preguntaLimiteVista: () =>
      listo(() => {
        preguntado = iso(inicioDe('mes', d.ahora()));
      }),
    tomarPausa: (horas) =>
      listo(() => {
        if (exclusion) throw new ErrorDatos('cuenta_autoexcluida', 'Tienes la autoexclusión activa: ya no puedes comprar.');
        const ahora = d.ahora();
        const antes = enPausa();
        const hasta = new Date((antes?.hasta ?? ahora).getTime() + horas * 3_600_000);
        if (hasta.getTime() > ahora.getTime() + PAUSA_MAXIMA * DIA + 1000) throw mal('PAUSA_MAXIMA', `Una pausa llega hasta ${PAUSA_MAXIMA} días. Si necesitas más tiempo, mira la autoexclusión.`);
        pausa = { desde: antes?.desde ?? ahora, hasta };
        d.soltarReservas();
        return ver();
      }),
    pedirCodigoAutoexclusion: (plazo) => listo(() => enviar(plazo)),
    autoexcluirse: (plazo, codigo) =>
      listo(() => {
        const ahora = d.ahora();
        const hasta = plazo === 'sin_fecha' ? undefined : masMeses(ahora, plazo === '1_ano' ? 12 : 6);
        if (exclusion && (!exclusion.hasta ? plazo !== 'sin_fecha' : hasta && hasta.getTime() <= exclusion.hasta.getTime()))
          throw mal('AUTOEXCLUSION_NO_SE_ACORTA', `La que tienes va ${exclusion.hasta ? `hasta el ${diaLargo(exclusion.hasta)}` : 'sin fecha'}. Solo se puede alargar.`);
        exigirCodigo(plazo, codigo);
        exclusion = { codigo: exclusion?.codigo ?? 'CLV-AE-00031', plazo, desde: exclusion?.desde ?? ahora, ...(hasta ? { hasta } : {}), minimo: hasta ?? masMeses(ahora, 12) };
        pausa = undefined;
        d.soltarReservas();
        return ver();
      }),
    pedirCodigoRegreso: () =>
      listo(() => {
        cumplida();
        return enviar('volver');
      }),
    pedirRegreso: ({ periodo, limite, codigo }) =>
      listo(() => {
        const x = cumplida();
        if (limite <= 0) throw mal('VALOR_INVALIDO', 'Escribe con qué límite quieres volver.', 'datos_invalidos');
        exigirCodigo('volver', codigo);
        const desde = new Date(d.ahora().getTime() + ESPERA_VOLVER * DIA);
        x.regreso = { desde, hasta: new Date(desde.getTime() + CONFIRMAR * DIA), periodo, limite };
        return ver();
      }),
    cancelarRegreso: () =>
      listo(() => {
        delete vigente().regreso;
        return ver();
      }),
    confirmarRegreso: () =>
      listo(() => {
        const r = vigente().regreso;
        const ahora = d.ahora();
        if (!r || r.hasta.getTime() <= ahora.getTime()) throw mal('REGRESO_NO_PEDIDO', 'Primero pide volver y espera los días. La autoexclusión sigue activa.');
        if (ahora.getTime() < r.desde.getTime()) throw mal('TODAVIA_EN_ESPERA', `Puedes confirmarlo desde el ${diaLargo(r.desde)}.`);
        exclusion = undefined;
        limites.clear();
        limites.set(r.periodo, { valor: r.limite, desde: ahora, obligatorioHasta: masMeses(ahora, MESES_CON_LIMITE) });
        return ver();
      }),
    async constanciaAutoexclusion() {
      await d.pausa();
      throw new ErrorDatos('no_implementado', 'El visor de documentos todavía no está disponible.');
    },

    bloqueado: () => d.haySesion() && (exclusion !== undefined || enPausa() !== undefined),
    exigirVerRifa(id) {
      if (!d.haySesion() || !exclusion || d.boletos().some((b) => b.rifaId === id)) return;
      const hasta = exclusion.hasta && exclusion.hasta.getTime() > d.ahora().getTime() ? `hasta el ${diaLargo(exclusion.hasta)}` : exclusion.hasta ? 'hasta que tú decidas' : 'sin fecha';
      throw new ErrorDatos('rifas_ocultas', `Tienes la autoexclusión activa ${hasta}. Tú lo decidiste y aquí la cumplimos.`, { detalles: { motivo: 'autoexclusion', ...(exclusion.hasta ? { hasta: iso(exclusion.hasta) } : {}) } });
    },
    exigirPuedeComprar() {
      if (!d.haySesion()) return;
      const p = enPausa();
      if (exclusion) throw new ErrorDatos('cuenta_autoexcluida', 'Tienes la autoexclusión activa. Tú lo decidiste y aquí la cumplimos.', { detalles: { motivo: 'autoexclusion', ...(exclusion.hasta ? { hasta: iso(exclusion.hasta) } : {}) } });
      if (p) throw new ErrorDatos('cuenta_en_pausa', `Puedes comprar desde el ${diaYHora(p.hasta)}.`, { detalles: { motivo: 'pausa', hasta: iso(p.hasta) } });
    },
    exigirLimite(precio, cuantos, minimo, reserva) {
      if (!d.haySesion()) return;
      if (enOtraMoneda) throw new ErrorDatos('falta_limite', `Tu límite está en otra moneda. Antes de comprar aquí, ponte uno en ${pais.moneda}.`, { detalles: { moneda: pais.moneda } });
      const total = precio * cuantos;
      const m = medir(reserva).filter((l) => l.lleva + total > l.valor).sort((a, b) => a.queda - b.queda)[0];
      if (!m) return;
      const caben = Math.floor(m.queda / precio);
      const alcanzan = caben < minimo ? 0 : caben;
      const { Este } = PERIODO[m.periodo];
      throw new ErrorDatos(
        'limite_de_gasto',
        m.queda === 0
          ? `${Este} ya gastaste los ${plata(m.valor)} que decidiste.`
          : `Elegiste ${cantidad(cuantos, 'boleto')}: ${plata(total)}. ${Este} te quedan ${plata(m.queda)} de tu límite.`,
        { detalles: { titulo: m.queda === 0 ? 'Llegaste a tu límite' : alcanzan ? `Te alcanza para ${alcanzan}` : 'Esta compra pasa tu límite', periodo: m.periodo, limite: m.valor, lleva: m.lleva, queda: m.queda, alcanzan, precio, moneda: pais.moneda, renueva_en: m.renuevaEn } },
      );
    },
  };
}
