/** «Tu control» contra la API. Todo sale de `/cuenta/control`; las pantallas no completan nada por su cuenta. */
import type { ActividadGasto, Autoexclusion, CodigoControl, LimiteGasto, MetodosControl, TuControl } from '../control';
import { PERIODOS } from '../logica/control';
import type { Operaciones } from './contrato';
import type { ContextoCuentaComunidad } from './cuenta-comunidad';
import { fechaApi } from './mapeo';

type ControlApi = Operaciones['GET /cuenta/control']['salida'];
type CodigoApi = Operaciones['POST /cuenta/control/regreso/codigo']['salida'];

const limiteDe = (l: ControlApi['limites'][number]): LimiteGasto => ({
  periodo: l.periodo,
  moneda: l.moneda,
  valor: l.valor,
  lleva: l.lleva,
  enReserva: l.en_reserva,
  queda: l.queda,
  porcentaje: l.porcentaje,
  renuevaEn: fechaApi(l.renueva_en),
  desde: fechaApi(l.desde),
  ...(l.obligatorio_hasta ? { obligatorioHasta: fechaApi(l.obligatorio_hasta) } : {}),
  ...(l.cambio
    ? {
        cambio: {
          quitar: l.cambio.quitar,
          ...(l.cambio.valor === null ? {} : { valor: l.cambio.valor }),
          confirmarDesde: fechaApi(l.cambio.confirmar_desde),
          confirmarHasta: fechaApi(l.cambio.confirmar_hasta),
          sePuedeConfirmar: l.cambio.se_puede_confirmar,
        },
      }
    : {}),
});

const exclusionDe = (x: NonNullable<ControlApi['autoexclusion']>): Autoexclusion => ({
  codigo: x.codigo,
  plazo: x.plazo,
  desde: fechaApi(x.desde),
  ...(x.hasta ? { hasta: fechaApi(x.hasta) } : {}),
  ...(x.dias_restantes === null ? {} : { diasRestantes: x.dias_restantes }),
  cumplida: x.cumplida,
  puedePedirVolver: x.puede_pedir_volver,
  volverDesde: fechaApi(x.volver_desde),
  ...(x.regreso
    ? {
        regreso: {
          confirmarDesde: fechaApi(x.regreso.confirmar_desde),
          confirmarHasta: fechaApi(x.regreso.confirmar_hasta),
          sePuedeConfirmar: x.regreso.se_puede_confirmar,
          periodo: x.regreso.periodo,
          limite: x.regreso.limite,
          moneda: x.regreso.moneda,
        },
      }
    : {}),
});

export function controlDe(c: ControlApi): TuControl {
  const o = c.opciones;
  return {
    estado: c.estado,
    moneda: c.moneda,
    gastado: { dia: c.gastado.dia, semana: c.gastado.semana, mes: c.gastado.mes },
    ultimoMes: c.ultimo_mes,
    enReserva: c.en_reserva,
    mes: { boletos: c.mes.boletos, rifas: c.mes.rifas },
    limites: c.limites.map(limiteDe).sort((a, b) => PERIODOS.indexOf(a.periodo) - PERIODOS.indexOf(b.periodo)),
    faltaEnEstaMoneda: c.falta_en_esta_moneda,
    ...(c.pausa ? { pausa: { desde: fechaApi(c.pausa.desde), hasta: fechaApi(c.pausa.hasta) } } : {}),
    ...(c.autoexclusion ? { autoexclusion: exclusionDe(c.autoexclusion) } : {}),
    opciones: {
      botones: { dia: [...o.botones.dia], semana: [...o.botones.semana], mes: [...o.botones.mes] },
      botonesVolver: [...o.botones_volver],
      pausas: o.pausas.map((p) => ({ horas: p.horas, nombre: p.nombre, hasta: fechaApi(p.hasta) })),
      plazos: o.autoexclusion.map((p) => ({ plazo: p.plazo, nombre: p.nombre, ...(p.hasta ? { hasta: fechaApi(p.hasta) } : {}), minimoHasta: fechaApi(p.minimo_hasta), texto: p.texto })),
      esperaSubirDias: o.espera_subir_dias,
      confirmarDias: o.confirmar_dias,
      esperaVolverDias: o.espera_volver_dias,
      limiteVolverMeses: o.limite_volver_meses,
    },
    ...(c.preguntar_limite ? { preguntarLimite: { gastado: c.preguntar_limite.gastado } } : {}),
    lineaAyuda: c.linea_ayuda,
    porSortear: c.por_sortear,
  };
}

const codigoDe = (c: CodigoApi): CodigoControl => ({
  destino: c.destino,
  cifras: c.cifras,
  venceEn: typeof c.vence_en === 'string' ? fechaApi(c.vence_en) : new Date(Date.now() + 10 * 60_000).toISOString(),
  reenviarEnSegundos: c.reenviar_en_segundos,
});

export function crearControl({ llamar, exigirSesion, bajar }: ContextoCuentaComunidad): MetodosControl {
  return {
    async control() {
      exigirSesion();
      return controlDe(await llamar('GET /cuenta/control'));
    },
    async actividadGasto(mes): Promise<ActividadGasto> {
      exigirSesion();
      const a = await llamar('GET /cuenta/control/actividad', { consulta: mes ? { mes } : {} });
      return {
        mes: a.mes,
        moneda: a.moneda,
        gastado: a.gastado,
        meses: a.meses.map((m) => ({ mes: m.mes, gastado: m.gastado })),
        compras: a.compras.map((c) => ({ rifaId: c.rifa_codigo, rifa: c.rifa, compradaEn: fechaApi(c.comprada_en), numeros: [...c.numeros], boletoId: c.boleto_id, valor: c.valor, devuelto: c.devuelto })),
        siempre: { ...a.siempre },
      };
    },
    async ponerLimite(periodo, valor) {
      exigirSesion();
      const r = await llamar('PUT /cuenta/control/limites/{periodo}', { ruta: { periodo }, cuerpo: { valor } });
      return { ...controlDe(r), resultado: r.resultado, tambienBajaron: [...r.tambien_bajaron] };
    },
    async quitarLimite(periodo) {
      exigirSesion();
      return controlDe(await llamar('DELETE /cuenta/control/limites/{periodo}', { ruta: { periodo } }));
    },
    async confirmarCambioLimite(periodo) {
      exigirSesion();
      return controlDe(await llamar('POST /cuenta/control/limites/{periodo}/cambio/confirmacion', { ruta: { periodo } }));
    },
    async cancelarCambioLimite(periodo) {
      exigirSesion();
      return controlDe(await llamar('DELETE /cuenta/control/limites/{periodo}/cambio', { ruta: { periodo } }));
    },
    async preguntaLimiteVista() {
      exigirSesion();
      await llamar('POST /cuenta/control/pregunta/vista');
    },
    async tomarPausa(horas, origen = 'app') {
      exigirSesion();
      return controlDe(await llamar('POST /cuenta/control/pausa', { cuerpo: { horas, origen } }));
    },
    async pedirCodigoAutoexclusion(plazo) {
      exigirSesion();
      return codigoDe(await llamar('POST /cuenta/control/autoexclusion/codigo', { cuerpo: { plazo } }));
    },
    async autoexcluirse(plazo, codigo, origen = 'app') {
      exigirSesion();
      return controlDe(await llamar('POST /cuenta/control/autoexclusion', { cuerpo: { plazo, codigo, origen } }));
    },
    async pedirCodigoRegreso() {
      exigirSesion();
      return codigoDe(await llamar('POST /cuenta/control/regreso/codigo'));
    },
    async pedirRegreso(cuerpo) {
      exigirSesion();
      return controlDe(await llamar('POST /cuenta/control/regreso', { cuerpo }));
    },
    async cancelarRegreso() {
      exigirSesion();
      return controlDe(await llamar('DELETE /cuenta/control/regreso'));
    },
    async confirmarRegreso() {
      exigirSesion();
      return controlDe(await llamar('POST /cuenta/control/regreso/confirmacion'));
    },
    constanciaAutoexclusion() {
      exigirSesion();
      return bajar('/cuenta/control/constancia.pdf');
    },
  };
}
