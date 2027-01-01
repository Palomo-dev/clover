/**
 * Implementación de ejemplo del repositorio: en memoria, con los datos de `./datos`.
 * Simula identidad, pasarela, póliza, subidas, chat (eco local), asistente y respuestas
 * automáticas. Nada sale del dispositivo.
 */
import { formatearFecha, formatearPesos, resumenExtracto } from '../formato';
import { calcularCupo, LOTERIAS } from '../sorteo';
import { ocultarContactos, validarArchivo } from '../validaciones';
import { ErrorRepositorio } from '../repositorio';
import type { BloqueNumeros, DatosCuenta, DatosRegistro, DocumentosIdentidad, MapaNumeros, RepositorioRifadores, ResultadoPago } from '../repositorio';
import type {
  Liquidacion,
  BorradorRifa,
  CompradorDeRifa,
  CompraMinima,
  EstadoNumero,
  ConfiguracionAutomatica,
  Conversacion,
  CuentaBancaria,
  Entrega,
  Grupo,
  Mensaje,
  NuevoVideo,
  Pregunta,
  ResumenInicio,
  RevisionRegistro,
  Rifa,
  Rifador,
  ReglasRifa,
  Sesion,
  SolicitudGrupo,
  Verificacion,
  Video,
} from '../tipos';
import type { PasoVida, PruebaVida } from '@clover/tokens/prueba-vida';
import { crearCombosEjemplo } from './combo';
import { crearEntregasCombo, esComboSorteado, PLANES_COMBO, resultadoCombo, RIFAS_COMBO, VENTAS_COMBO } from './escena-combo';
import { buscarMunicipiosEjemplo, DEPARTAMENTOS } from './municipios';
import { crearCodigosEjemplo, crearRespaldosEjemplo, RIFAS_POR_PUBLICAR } from './respaldo';
import * as D from './datos';
import { crearServiciosEjemplo } from './servicios';
import * as T from './transparencia';
import type { DiaSorteo } from '../transparencia';

const PASOS_VIDA: PasoVida[] = ['frente', 'derecha', 'izquierda', 'cerca'];
const pasoDeEjemplo = (hechos: number): PruebaVida => ({
  id: 'prueba-ejemplo',
  pasos: PASOS_VIDA,
  hechos,
  siguiente: PASOS_VIDA[hechos] ?? null,
  selfie: hechos >= PASOS_VIDA.length ? 'ARC-EJEMPLO-SELFIE' : null,
});

export interface OpcionesEjemplo {
  /** La moto como rifa de una empresa autorizada («Cinco garantías») y no «Verificada por Clover». */
  cincoGarantias?: boolean;
  /** Milisegundos de espera simulada en cada llamada (0 en pruebas). */
  latencia?: number;
  /** Estado inicial de la verificación para recorrer R4 en sus tres variantes. */
  verificacion?: Verificacion['estado'];
  /** Entorno de ensayo: muestra la banda «Ninguna compra es real». */
  ensayo?: boolean;
  /**
   * El recorrido entero, como lo pide la API: código para guardar la cuenta, firma del respaldo antes de publicar, y
   * reglas del nivel (envío sin pago, o pago previo con `cincoGarantias`). Lo usa la web.
   */
  completo?: boolean;
  /** Sin cupo mensual (variante de R6 y crear rifa). */
  sinCupo?: boolean;
}

/** HH:MM del reloj en Bogotá (UTC−5). */
function horaBogota(): string {
  return new Date(Date.now() - 5 * 3_600_000).toISOString().slice(11, 16);
}

/** Las rifas del historial (R18) también se abren por su id, en solo lectura y liquidadas. */
function rifaPasada(id: string): Rifa | undefined {
  const p = D.HISTORIAL.find((x) => x.id === id);
  if (!p) return undefined;
  return {
    id: p.id,
    titulo: p.titulo,
    estado: p.estado,
    premio: { nombre: p.titulo, categoria: 'Motos', descripcion: '', valor: 0, fotos: 0, tieneVideo: false },
    boletos: p.boletos,
    precio: p.precio,
    loteria: p.loteria,
    fechaSorteo: p.fechaSorteo,
    horaSorteo: '23:00',
    evidencias: [],
    linea: [
      { estado: 'Sorteada', fecha: p.fechaSorteo },
      { estado: 'Premio entregado', fecha: p.entregado },
    ],
    creada: p.fechaSorteo,
    vendidos: p.vendidos,
    reservados: 0,
    enlace: '',
  };
}

const clonar = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

export function crearRepositorioEjemplo(opciones: OpcionesEjemplo = {}): RepositorioRifadores {
  const latencia = opciones.latencia ?? 0;
  const esperar = <T>(v: T): Promise<T> =>
    latencia > 0 ? new Promise((r) => setTimeout(() => r(clonar(v)), latencia)) : Promise.resolve(clonar(v));

  // Estado mutable de la sesión de ejemplo.
  const rifador: Rifador = clonar(D.RIFADOR);
  if (opciones.verificacion && opciones.verificacion !== 'Aprobada') {
    rifador.verificacion = {
      estado: opciones.verificacion,
      enviada: '2026-11-30T09:41:00-05:00',
      ...(opciones.verificacion === 'Rechazada'
        ? { motivo: 'La foto de la cédula está borrosa y no se leen los datos. Tómala de nuevo con buena luz.' }
        : {}),
    };
    rifador.verificado = false;
  }
  const moto: Rifa = opciones.cincoGarantias ? { ...D.RIFA_MOTO, ...D.MOTO_CINCO_GARANTIAS } : D.RIFA_MOTO;
  const completo = Boolean(opciones.completo);
  const reglas: ReglasRifa = completo ? D.reglasDelNivel(opciones.cincoGarantias ? 'cinco_garantias' : 'verificada') : D.REGLAS;
  const rifas: Rifa[] = [clonar(moto)];
  const pasada = (id: string) => {
    const p = D.HISTORIAL.find((x) => x.id === id);
    return p ? D.liquidacionPasada(p) : null;
  };
  const rifasCombo: Rifa[] = clonar([...RIFAS_COMBO, ...RIFAS_POR_PUBLICAR]);
  // La rifa de 100.000 boletos usa un tamaño «por validar»: solo se lista en ensayo,
  // pero se abre por su id para revisar el mapa por bloques y el resultado con serie.
  const grande: Rifa = clonar(completo ? { ...D.RIFA_GRANDE, compraMinima: { cantidad: 5, maximo: 50, pagoMinimo: 10_000, texto: 'Desde 5 boletos: $ 10.000' } } : D.RIFA_GRANDE);
  const mapas = new Map<string, EstadoNumero[]>();
  const mapaDe = (r: Rifa): EstadoNumero[] => {
    let m = mapas.get(r.id);
    if (!m) {
      m = D.mapaMoto(r.vendidos, r.reservados, r.boletos);
      mapas.set(r.id, m);
    }
    return m;
  };
  const enviadas = opciones.sinCupo ? ['2026-11-10', '2026-11-24'] : ['2026-11-10'];
  let borrador: BorradorRifa | null = null;
  let subidos = 0;
  let diaTracer: DiaSorteo = clonar(T.DIA_SORTEO_PREPARACION);
  const videos: Video[] = clonar(D.VIDEOS);
  const conversaciones: Conversacion[] = clonar(D.CONVERSACIONES);
  const casos = clonar(D.CASOS_SOPORTE);
  const fotosChat = new Map<string, Blob>();
  const entraron: { grupo: string; persona: string; nombre: string }[] = [];
  const solicitudes: Record<string, SolicitudGrupo[]> = clonar(D.SOLICITUDES_GRUPO);
  const mensajes: Mensaje[] = clonar(D.MENSAJES);
  const grupos: Grupo[] = clonar(D.GRUPOS);
  const preguntas: Pregunta[] = clonar(D.PREGUNTAS);
  let automaticas: ConfiguracionAutomatica = clonar(D.AUTOMATICAS);
  let entrega: Entrega = clonar(D.ENTREGA_MOTO);
  let secuencia = 1000;
  const nuevoId = (prefijo: string) => `${prefijo}-${++secuencia}`;
  const ahora = () => `${D.HOY}T09:41:00-05:00`;
  const combos = crearCombosEjemplo(nuevoId, {
    minimo: reglas.porcentajes.premioMinimo.valor,
    tamanos: reglas.tamanos.filter((t) => t.estado === 'habilitado').map((t) => t.boletos),
    semillas: PLANES_COMBO,
  });
  const entregas = crearEntregasCombo();
  const codigosCuenta = crearCodigosEjemplo(6, 3);
  const respaldos = crearRespaldosEjemplo(rifador.nombre);
  const datosCuenta = (c: DatosCuenta) => [c.banco, c.tipo, c.numero.replace(/\D/g, ''), c.titular].join('|');
  /** En una compra solo caben los boletos que no pasan de ninguno de los dos topes. */
  const compraMinimaDe = (cantidad: number, precio: number): CompraMinima => {
    const topes = reglas.compraMinima ?? D.TOPES_COMPRA_MINIMA;
    const maximo = precio > 0 ? Math.max(1, Math.min(topes.topeBoletos, Math.floor(topes.topePesos / precio))) : topes.topeBoletos;
    return { cantidad, maximo, pagoMinimo: cantidad * precio, texto: cantidad > 1 ? `Desde ${cantidad} boletos: ${formatearPesos(cantidad * precio)}` : 'Sin compra mínima' };
  };
  /** Para las operaciones que lanzan su error al momento. */
  const intentar = <T>(hacer: () => T): Promise<T> => {
    try {
      return esperar(hacer());
    } catch (e) {
      return Promise.reject(e);
    }
  };

  const buscarRifa = (id: string): Rifa => {
    const r = rifas.find((x) => x.id === id) ?? (id === grande.id ? grande : undefined) ?? (id === T.RIFA_TRACER.id ? T.RIFA_TRACER : undefined) ?? rifasCombo.find((x) => x.id === id) ?? rifaPasada(id);
    if (!r) throw new ErrorRepositorio('no-encontrado', 'No encontramos esa rifa.');
    const combo = combos.de(id, r);
    if (combo) r.combo = combo;
    return r;
  };
  /** El respaldo se consulta desde «Revisa y envía», cuando la rifa todavía es un borrador. */
  const rifaOBorrador = (id: string): Rifa => {
    const b = borrador;
    if (b?.id !== id) return buscarRifa(id);
    return { id, titulo: b.premio.nombre ?? '', estado: 'En revisión', nivelGarantias: b.nivelGarantias ?? 'verificada', premio: { nombre: b.premio.nombre ?? '', valor: b.premio.valor ?? 0 }, fechaSorteo: b.fechaSorteo ?? '', linea: [], creada: D.HOY } as unknown as Rifa;
  };

  return {
    ...crearServiciosEjemplo({ esperar, intentar, nuevoId, rifador, rifas, conversaciones, mensajes, grupos, preguntas, casos, fotos: fotosChat, entraron, borrador: () => borrador, cincoGarantias: Boolean(opciones.cincoGarantias), reglas }),
    origen: 'ejemplo',

    // ---- Sesión y alta
    obtenerSesion: () => esperar<Sesion>({ rifador, hoy: D.HOY, ensayo: opciones.ensayo ?? false }),
    cerrarSesion: () => Promise.resolve(),
    registrarTelefono: () => Promise.resolve(),
    llaveNavegador: () => Promise.resolve(null),
    obtenerReglas: () => esperar(reglas),
    fechasDeLoteria: (id, desde, hasta) => esperar(D.fechasDeLoteriaEjemplo(id, desde, hasta)),
    revisarRegistro: ({ tipoPersona, persona }) => {
      const campos: RevisionRegistro['campos'] = [];
      const cedula = (tipoPersona === 'juridica' ? persona?.cedulaRepresentante : persona?.cedula) ?? '';
      // Documentos de prueba para ver los dos rechazos del servidor.
      if (tipoPersona === 'juridica' && persona?.nit?.replace(/\D/g, '') === '1111111111') {
        campos.push({ campo: 'nit', codigo: 'NIT_INVALIDO', mensaje: 'El dígito de verificación del NIT no coincide. Revísalo.' });
      }
      if (cedula.replace(/\D/g, '') === '1111111111') {
        campos.push({ campo: 'datos', codigo: 'REGISTRO_NO_DISPONIBLE', mensaje: 'Con estos datos no podemos crear una cuenta nueva. Revísalos, ingresa con la cuenta que ya tienes o escríbenos.' });
      }
      return esperar({ puedeSeguir: campos.length === 0, campos, aviso: 'Si ya tienes cuenta, el código te lleva a ella.' });
    },
    ingresoCelular: () => Promise.resolve(true),
    registrar: (datos: DatosRegistro) => esperar({ codigoEnviadoA: datos.contacto, segundosParaReenviar: 45 }),
    // En el ejemplo, cualquier código de 6 dígitos sirve salvo 000000 (para ver el error).
    verificarCodigo: (codigo: string) => esperar({ valido: /^\d{6}$/.test(codigo) && codigo !== '000000' }),
    reenviarCodigo: () => esperar({ segundosParaReenviar: 45 }),
    enviarIdentidad: (docs: DocumentosIdentidad) => {
      if (!docs.autorizaBiometricos) {
        return Promise.reject(new ErrorRepositorio('invalido', 'Para verificarte necesitamos tu autorización de datos biométricos.'));
      }
      rifador.verificacion = { estado: opciones.verificacion ?? 'Aprobada', enviada: ahora(), resuelta: ahora() };
      rifador.verificado = rifador.verificacion.estado === 'Aprobada';
      return esperar(rifador.verificacion);
    },
    revisarCedula: (lado) => esperar(`ARC-EJEMPLO-${lado.toUpperCase()}`),
    avanceIdentidad: () => esperar({}),
    empezarPruebaVida: () => esperar(pasoDeEjemplo(0)),
    pasoPruebaVida: (_id, paso) => esperar(pasoDeEjemplo(PASOS_VIDA.indexOf(paso) + 1)),
    obtenerVerificacion: () => esperar(rifador.verificacion ?? null),
    guardarCuentaBancaria: (cuenta) => {
      if (completo) {
        if (!cuenta.codigo) return Promise.reject(new ErrorRepositorio('invalido', 'Escribe el código que te enviamos.', 'CODIGO_REQUERIDO'));
        try {
          codigosCuenta.usar('cuenta', datosCuenta(cuenta), cuenta.codigo);
        } catch (e) {
          return Promise.reject(e);
        }
      }
      const desde = `${D.sumarDias(D.HOY, 7)}T09:41:00-05:00`;
      const guardada: CuentaBancaria = {
        banco: cuenta.banco,
        tipo: cuenta.tipo,
        titular: cuenta.titular,
        documentoTitular: cuenta.documentoTitular,
        terminaEn: cuenta.numero.replace(/\D/g, '').slice(-4),
        verificada: true,
        ...(completo
          ? { pagosSolosDesde: desde, esperaTexto: `Por seguridad, los pagos automáticos a esta cuenta empiezan el ${formatearFecha(desde)}. Antes, los aprueba una persona.` }
          : {}),
      };
      rifador.cuentaBancaria = guardada;
      return esperar(guardada);
    },
    // Sin `completo`, la cuenta se guarda sin código.
    pedirCodigoCuenta: (cuenta, canal) => esperar(completo ? codigosCuenta.pedir('cuenta', datosCuenta(cuenta), canal) : null),
    recordarCuentaBancaria: () =>
      esperar({ enviadoA: 'an***@ejemplo.com', proximo: `${D.sumarDias(D.HOY, 3)}T09:41:00-05:00`, texto: 'Te enviamos el enlace para registrarla cuando tengas el certificado.' }),
    obtenerRifador: () => esperar(rifador),
    actualizarPerfil: (cambios) => {
      Object.assign(rifador, cambios);
      return esperar(rifador);
    },
    obtenerCategorias: () => esperar(D.CATEGORIAS),
    listarBancos: () => esperar([...D.BANCOS]),
    leerCertificacion: () => esperar({ leida: false }),
    leerFactura: () => esperar(null),
    leerSerial: () => esperar(null),
    sugerirCiudad: () => esperar(null),
    // Subida SIMULADA: revisa tipo y tamaño con los mismos mensajes de la API; el archivo no sale del dispositivo.
    subirArchivo: (proposito, archivo, nombre) => {
      const n = nombre ?? ('name' in archivo && typeof archivo.name === 'string' ? archivo.name : 'archivo');
      const tipo = 'type' in archivo && typeof archivo.type === 'string' ? archivo.type : '';
      const tamano = 'size' in archivo && typeof archivo.size === 'number' ? archivo.size : 1;
      const error = validarArchivo(proposito, { nombre: n, tipo, tamano });
      if (error) return Promise.reject(new ErrorRepositorio('invalido', error.mensaje, error.codigo));
      subidos += 1;
      return esperar({ referencia: `ARC-EJEMPLO${String(subidos).padStart(4, '0')}`, proposito, nombre: n, tipo, tamano, simulado: true });
    },

    // ---- Inicio e historial
    obtenerInicio: () => {
      const cupo = calcularCupo(enviadas, D.HOY, D.REGLAS.rifasPorMes);
      const resumen: ResumenInicio = {
        hoy: D.HOY,
        rifasActivas: rifas.filter((r) => r.estado === 'En venta'),
        ventasHoy: D.VENTAS_HOY,
        cupo: { mes: 'noviembre', usadas: cupo.usadas, maximo: cupo.maximo, ...(cupo.proximaFecha ? { proximaFecha: cupo.proximaFecha } : {}) },
        pendientes: [
          { id: 'PD-1', tipo: 'pregunta', texto: `Responder ${preguntas.filter((p) => !p.respuesta).length} preguntas de la Moto Yamaha MT-03 2027`, ruta: '/mensajes/preguntas' },
          { id: 'PD-2', tipo: 'video', texto: 'Tu video «Prueba de manejo en Cali» está en revisión', ruta: '/videos' },
          { id: 'PD-3', tipo: 'video', texto: 'Corregir el video rechazado «Gánatela este enero»', ruta: '/videos' },
        ],
        mensajesSinLeer: conversaciones.reduce((s, c) => s + c.sinLeer, 0),
      };
      return esperar(resumen);
    },
    listarRifas: () => esperar(opciones.ensayo ? [...rifas, grande] : rifas),
    listarHistorial: () => esperar(D.HISTORIAL),
    listarCasosSoporte: () => esperar(casos),
    abrirCasoSoporte: (c) => {
      const caso = { id: nuevoId('SP'), asunto: c.tema, estado: 'Abierto' as const, fecha: D.HOY, ...(c.rifaId ? { rifaId: c.rifaId } : {}) };
      casos.unshift(caso);
      return esperar(caso);
    },
    listarDocumentos: () => esperar(D.DOCUMENTOS),
    renovarCertificado: () =>
      esperar(D.DOCUMENTOS.map((d) => (d.tipo === 'certificado_camara' ? { ...d, renovacion: { estado: 'en revisión' as const, enviada: '2026-11-30' } } : d))),

    // ---- Crear rifa
    obtenerBorrador: () => esperar(borrador),
    guardarBorrador: (b) => {
      // Hora real del guardado (reloj de Bogotá); la fecha sigue siendo la del ejemplo.
      borrador = { ...clonar(b), actualizado: `${D.HOY}T${horaBogota()}:00-05:00` };
      // Como la API (A-01): el cierre de ventas lo da el servidor para la fecha y la lotería elegidas.
      const lot = LOTERIAS.find((l) => l.id === b.loteria);
      if (b.fechaSorteo && lot) borrador.cierreVentas = D.cierreEjemplo(b.fechaSorteo, lot.hora);
      else delete borrador.cierreVentas;
      if (completo && reglas.nivelGarantias) borrador.nivelGarantias = reglas.nivelGarantias;
      if (b.compraMinima) borrador.compraMinima = compraMinimaDe(b.compraMinima.cantidad, b.precio ?? 0);
      if (b.combo) combos.nombrar(b.id, b.premio.nombre);
      const combo = combos.de(b.id, b);
      if (combo) {
        borrador.combo = combo;
        borrador.premio = { ...borrador.premio, nombre: combo.nombre ?? '', valor: combo.suma, ...(combo.premios[0] ? { categoria: combo.premios[0].categoria } : {}) };
      } else delete borrador.combo;
      return esperar(borrador);
    },
    descartarBorrador: () => {
      borrador = null;
      return esperar(undefined);
    },
    pagarYEnviar: (borradorId) => {
      const cupo = calcularCupo(enviadas, D.HOY, D.REGLAS.rifasPorMes);
      if (cupo.restantes === 0) {
        return Promise.reject(new ErrorRepositorio('sin-cupo', 'Ya creaste 2 rifas en noviembre. Podrás crear otra desde el 01/12/2026.'));
      }
      if (!borrador || borrador.id !== borradorId) {
        return Promise.reject(new ErrorRepositorio('no-encontrado', 'No encontramos el borrador.'));
      }
      const b = borrador;
      const verificada = b.nivelGarantias === 'verificada';
      const rifa: Rifa = {
        id: nuevoId('RF'),
        titulo: b.premio.nombre ?? 'Rifa sin nombre',
        estado: 'En revisión',
        premio: {
          nombre: b.premio.nombre ?? '',
          categoria: b.premio.categoria ?? 'Otros',
          descripcion: b.premio.descripcion ?? '',
          valor: b.premio.valor ?? 0,
          fotos: b.premio.fotos ?? 0,
          tieneVideo: b.premio.tieneVideo ?? false,
        },
        boletos: b.boletos ?? 1000,
        precio: b.precio ?? 0,
        loteria: b.loteria ?? 'medellin',
        fechaSorteo: b.fechaSorteo ?? '',
        horaSorteo: '23:00',
        ...(b.cierreVentas ? { cierreVentas: b.cierreVentas } : {}),
        ...(b.poliza && !verificada ? { poliza: b.poliza } : {}),
        ...(b.nivelGarantias ? { nivelGarantias: b.nivelGarantias } : {}),
        ...(b.nivelNombre ? { nivelNombre: b.nivelNombre } : {}),
        ...(b.compraMinima ? { compraMinima: b.compraMinima } : {}),
        ...(b.lugar ? { lugar: b.lugar } : {}),
        ...(b.combo ? { combo: b.combo } : {}),
        ...(b.tipoSorteo ? { tipoSorteo: b.tipoSorteo } : {}),
        evidencias: b.evidencias,
        linea: [{ estado: 'En revisión', fecha: D.HOY, nota: 'Enviada' }],
        creada: D.HOY,
        enviada: D.HOY,
        vendidos: 0,
        reservados: 0,
        enlace: '',
      };
      rifas.push(rifa);
      enviadas.push(D.HOY);
      borrador = null;
      const pago: ResultadoPago = verificada
        ? { aprobado: true, referencia: '', simulado: true, sinPago: true }
        : { aprobado: true, referencia: nuevoId('PG'), simulado: true };
      return esperar({ rifa, pago });
    },
    resultadoPagoPrevio: (id, referencia) => {
      try {
        return esperar({ rifa: buscarRifa(id), pago: { aprobado: true, referencia, simulado: true } });
      } catch (e) {
        return Promise.reject(e);
      }
    },
    obtenerRifa: (id) => {
      try {
        return esperar(buscarRifa(id));
      } catch (e) {
        return Promise.reject(e);
      }
    },
    corregirRifa: (id, evidenciaId, archivo, datos) => {
      const r = buscarRifa(id);
      const ev = r.evidencias.find((e) => e.id === evidenciaId);
      if (ev) Object.assign(ev, { estado: 'Cargada' as const, ...(archivo ? { archivo } : {}), ...(datos ? { datos: { ...ev.datos, ...datos } } : {}) });
      r.estado = 'En revisión';
      r.linea.push({ estado: 'En revisión', fecha: D.HOY, nota: 'Corregida' });
      return esperar(r);
    },
    publicarRifa: (id) => {
      const r = buscarRifa(id);
      try {
        if (completo) respaldos.exigir(r);
      } catch (e) {
        return Promise.reject(e);
      }
      r.estado = 'En venta';
      r.linea.push({ estado: 'En venta', fecha: D.HOY });
      return esperar(r);
    },

    // Sin `completo`, ninguna rifa espera la firma del respaldo.
    obtenerRespaldo: (id) => intentar(() => (completo ? respaldos.de(rifaOBorrador(id)) : null)),
    pedirCodigoRespaldo: (id) => intentar(() => respaldos.pedirCodigo(buscarRifa(id))),
    firmarRespaldo: (id, codigo) => intentar(() => respaldos.firmar(buscarRifa(id), codigo, ahora())),
    subirPolizaRespaldo: (id, poliza) => intentar(() => respaldos.subirPoliza(rifaOBorrador(id), poliza)),
    pedirTopeRespaldo: (id) => intentar(() => respaldos.pedirTope(rifaOBorrador(id), ahora())),

    // ---- Dónde se vende y compra mínima
    buscarMunicipios: (texto, departamento) => esperar(buscarMunicipiosEjemplo(texto, departamento)),
    listarDepartamentos: () => esperar([...DEPARTAMENTOS]),
    bajarCompraMinima: (id, cantidad) =>
      intentar(() => {
        const r = buscarRifa(id);
        if (cantidad >= (r.compraMinima?.cantidad ?? 1)) throw new ErrorRepositorio('invalido', 'Con la rifa en venta, el mínimo solo puede bajar.', 'COMPRA_MINIMA_SOLO_BAJA');
        r.compraMinima = compraMinimaDe(cantidad, r.precio);
        return r;
      }),

    // ---- Combos
    cambiarModoPremio: (rifaId, esCombo) => intentar(() => combos.cambiarModo(rifaId, esCombo, borrador?.id === rifaId ? borrador.premio : undefined)),
    agregarPremio: (rifaId, premio) => intentar(() => combos.agregar(rifaId, premio)),
    guardarPremio: (rifaId, premioId, cambios) => intentar(() => combos.guardar(rifaId, premioId, cambios)),
    quitarPremio: (rifaId, premioId) => intentar(() => combos.quitar(rifaId, premioId)),
    ordenarPremios: (rifaId, ids) => intentar(() => combos.ordenar(rifaId, ids)),
    guardarPruebaPremio: (rifaId, premioId, prueba) => intentar(() => combos.prueba(rifaId, premioId, prueba)),
    guardarGastos: (rifaId, quienPaga) => intentar(() => combos.gastos(rifaId, quienPaga)),

    // ---- Vender y cerrar
    obtenerVentas: (rifaId) => {
      const r = buscarRifa(rifaId);
      const esMoto = rifaId === D.RIFA_MOTO.id;
      const esGrande = rifaId === D.RIFA_GRANDE.id;
      const esCombo = !!r.combo;
      return esperar({
        rifaId,
        vendidos: r.vendidos,
        reservados: r.reservados,
        disponibles: r.boletos - r.vendidos - r.reservados,
        recaudo: r.vendidos * r.precio,
        hoy: esMoto ? D.VENTAS_HOY : esGrande ? { boletos: 1_320, recaudo: 2_640_000 } : esCombo && r.estado === 'En venta' ? VENTAS_COMBO.hoy : { boletos: 0, recaudo: 0 },
        compradoresDistintos: esMoto ? D.COMPRADORES_DISTINTOS : esGrande ? 18_904 : esCombo && r.vendidos ? VENTAS_COMBO.compradoresDistintos : 0,
        ...(esGrande && completo ? { compras: D.VENTAS_GRANDE.compras } : {}),
        ultimosDias: esMoto ? D.ULTIMOS_DIAS : completo && (esGrande || (esCombo && r.estado === 'En venta')) ? D.ULTIMOS_DIAS.map((d, i) => ({ ...d, boletos: (esGrande ? D.VENTAS_GRANDE : VENTAS_COMBO).dias[i] ?? 0 })) : [],
        ...(esMoto && completo ? { porDepartamento: D.VENTAS_POR_DEPARTAMENTO } : {}),
        ...(esCombo && r.vendidos ? { porPremio: VENTAS_COMBO.porPremio } : {}),
      });
    },
    listarVentasRecientes: (rifaId, limite = 20) => esperar(rifaId === D.RIFA_MOTO.id ? D.VENTAS_RECIENTES.slice(0, limite) : []),
    async listarCompradores(rifaId, { orden = 'recientes', alias = '', cuantos = 20 } = {}) {
      const personas = new Map<string, CompradorDeRifa>();
      for (const v of await this.listarVentasRecientes(rifaId, 100)) {
        const ya = personas.get(v.comprador.alias);
        if (ya) {
          ya.boletos += v.boletos.length;
          delete ya.numero;
        } else personas.set(v.comprador.alias, { clave: v.comprador.alias, alias: v.comprador.alias, boletos: v.boletos.length, ultimaCompra: v.instante, ...(v.boletos.length === 1 ? { numero: v.boletos[0] } : {}) });
      }
      const lista = [...personas.values()].filter((c) => c.alias.includes(alias.trim().toLowerCase()));
      if (orden === 'boletos') lista.sort((a, b) => b.boletos - a.boletos);
      return { items: lista.slice(0, cuantos), total: lista.length };
    },
    async ventasDeTodas() {
      const enVenta = (await this.listarRifas()).filter((r) => r.estado === 'En venta');
      return Promise.all(enVenta.map(async (r) => ({ rifaId: r.id, ventas: await this.obtenerVentas(r.id), recientes: await this.listarVentasRecientes(r.id, 3) })));
    },
    obtenerMapa: (rifaId, rango) => {
      const r = buscarRifa(rifaId);
      const todos = mapaDe(r);
      const desde = Math.max(0, rango?.desde ?? 0);
      const hasta = Math.min(r.boletos - 1, rango?.hasta ?? r.boletos - 1);
      const mapa: MapaNumeros = { rifaId, total: r.boletos, desde, estados: todos.slice(desde, hasta + 1) };
      return esperar(mapa);
    },
    obtenerBloques: (rifaId, tamanoBloque) => {
      const r = buscarRifa(rifaId);
      const todos = mapaDe(r);
      const paso = tamanoBloque ?? Math.max(1, Math.ceil(r.boletos / 10));
      const bloques: BloqueNumeros[] = [];
      for (let desde = 0; desde < r.boletos; desde += paso) {
        const tramo = todos.slice(desde, Math.min(r.boletos, desde + paso));
        const vendidos = tramo.filter((e) => e === 'Vendido').length;
        const reservados = tramo.filter((e) => e === 'Reservado').length;
        bloques.push({ desde, hasta: desde + tramo.length - 1, vendidos, reservados, disponibles: tramo.length - vendidos - reservados });
      }
      return esperar(bloques);
    },
    obtenerNumero: (rifaId, numero) => {
      const r = buscarRifa(rifaId);
      if (!Number.isInteger(numero) || numero < 0 || numero >= r.boletos) {
        return Promise.reject(new ErrorRepositorio('invalido', 'Ese número no existe en esta rifa.'));
      }
      const estado = mapaDe(r)[numero] ?? 'Disponible';
      const comprador = rifaId === D.RIFA_GRANDE.id && numero === 35427 ? 'laura.r' : D.BOLETOS_CONOCIDOS[numero];
      return esperar({ numero, estado, ...(estado === 'Vendido' && comprador ? { comprador } : {}) });
    },
    obtenerResultado: (rifaId) => esperar(rifaId === D.RIFA_MOTO.id ? D.RESULTADO_MOTO : rifaId === D.RIFA_GRANDE.id ? D.RESULTADO_GRANDE : esComboSorteado(rifaId) ? resultadoCombo(rifaId) : null),
    obtenerEntrega: (rifaId, premioId) => intentar(() => (esComboSorteado(rifaId) ? entregas.de(rifaId, premioId) : entrega)),
    registrarEntrega: (rifaId, datos) => {
      entrega = { rifaId, estado: 'Pendiente de validación', ...datos };
      return esperar(entrega);
    },
    proponerEntrega: (rifaId, p, premioId) => {
      if (esComboSorteado(rifaId)) return intentar(() => entregas.proponer(rifaId, premioId, p));
      entrega = { rifaId, estado: 'Por coordinar', fecha: p.fecha, lugar: p.lugar, quienEntrega: p.quienEntrega, propuestaPor: 'rifador', acordada: false, ...(p.franja ? { franja: p.franja } : {}) };
      return esperar(entrega);
    },
    aceptarEntrega: (rifaId, premioId) => {
      if (esComboSorteado(rifaId)) return intentar(() => entregas.de(rifaId, premioId));
      entrega = { ...entrega, rifaId, acordada: true };
      return esperar(entrega);
    },
    registrarActa: (rifaId, a, premioId) => {
      if (!a.aceptaDeclaracion) return Promise.reject(new ErrorRepositorio('invalido', 'Acepta la declaración para registrar el acta.'));
      if (esComboSorteado(rifaId)) return intentar(() => entregas.acta(rifaId, premioId, ahora()));
      entrega = { ...entrega, rifaId, estado: 'Pendiente de validación', ...(a.lugar ? { lugar: a.lugar } : {}), acta: nuevoId('AE') };
      return esperar(entrega);
    },

    guardarDeclaracionGanador: () => esperar(undefined),
    guardarPasoVivienda: (rifaId, paso, datos, premioId) => intentar(() => entregas.paso(rifaId, premioId, paso, datos)),

    // ---- Descargas: en el ejemplo cada app arma su archivo en el dispositivo
    listarDescargas: () => esperar([]),
    descargarDocumento: () => Promise.resolve(null),

    // ---- Transparencia del sorteo (TR2, TR3). Simulado: nada sale del dispositivo.
    obtenerDiaSorteo: (rifaId) => esperar(rifaId === T.RIFA_TRACER.id ? clonar(diaTracer) : null),
    pedirReprogramacion: (rifaId, propuesta) => {
      if (rifaId !== T.RIFA_TRACER.id) return Promise.reject(new ErrorRepositorio('no-encontrado', 'Esta rifa no tiene un sorteo con número aleatorio.'));
      const base = T.DIA_SORTEO_SIN_VENDER;
      if (!base.reprogramacion) return Promise.reject(new ErrorRepositorio('invalido', 'No hay nada que reprogramar.'));
      diaTracer = {
        ...base,
        reprogramacion: { ...base.reprogramacion, fechaPropuesta: propuesta.fecha, horaPropuesta: propuesta.hora, enviada: `${D.HOY}T${horaBogota()}:00-05:00` },
      };
      return esperar(clonar(diaTracer));
    },
    obtenerSello: (rifaId) => esperar(rifaId === T.SELLO_MOTO.rifaId ? clonar(T.SELLO_MOTO) : null),
    reporteSellos: (rifaId) => {
      if (rifaId !== T.SELLO_MOTO.rifaId) return esperar('numero,huella,estado,registro,fecha\n');
      const s = T.SELLO_MOTO;
      const filas = Array.from({ length: s.vendidos }, (_, i) => {
        const numero = String(i).padStart(4, '0');
        const estado = i < s.sellados ? 'sellado' : 'sellando';
        // Huellas de marcador: el ejemplo no sella nada.
        const huella = `ejemplo-${(i * 2654435761 >>> 0).toString(16).padStart(8, '0')}`;
        return `${numero},${huella},${estado},${estado === 'sellado' ? 'registro público (ejemplo)' : ''},${estado === 'sellado' ? s.ultimoSello ?? '' : ''}`;
      });
      return esperar(['numero,huella,estado,registro,fecha', ...filas].join('\n') + '\n');
    },
    avisarSorteoAleatorio: () => esperar(undefined),
    obtenerLiquidacion: (rifaId) => esperar(esComboSorteado(rifaId) ? entregas.liquidacion(rifaId) : rifaId !== D.RIFA_MOTO.id ? pasada(rifaId) : opciones.cincoGarantias ? D.LIQUIDACION_CINCO_GARANTIAS : D.LIQUIDACION_MOTO),

    obtenerExtracto: (desde, hasta) => {
      const { comision, pasarela } = reglas.porcentajes;
      const vivas = rifas.filter((r) => r.vendidos > 0).map((r) => ({ id: r.id, titulo: r.titulo, ventas: r.vendidos * r.precio, estado: r.estado as string, pagada: null as Liquidacion | null }));
      const pagadas = D.HISTORIAL.filter((p) => p.entregado <= hasta && p.fechaSorteo >= desde).map((p) => ({ id: p.id, titulo: p.titulo, ventas: p.vendidos * p.precio, estado: 'Transferida', pagada: D.liquidacionPasada(p) }));
      const porRifa = [...vivas, ...pagadas].map((r) => ({
        rifaId: r.id,
        titulo: r.titulo,
        vendido: r.ventas,
        transferido: r.pagada?.desembolso ?? 0,
        guardadas: r.pagada ? 0 : r.ventas,
        teQueda: r.pagada ? 0 : r.ventas - Math.round((r.ventas * comision.valor) / 100) - Math.round((r.ventas * pasarela.valor) / 100),
        estado: r.estado,
      }));
      return esperar({ desde, hasta, resumen: resumenExtracto(porRifa), porRifa });
    },

    // ---- Videos
    listarVideos: () => esperar(videos),
    subirVideo: (v: NuevoVideo) => {
      const video: Video = { id: nuevoId('VD'), titulo: v.titulo, rifaId: v.rifaId, estado: 'En revisión', enviado: D.HOY, duracion: '00:30', vistas: 0, guardados: 0, ventas: 0 };
      videos.unshift(video);
      return esperar(video);
    },
    retirarVideo: (id) => {
      const v = videos.find((x) => x.id === id);
      if (!v) return Promise.reject(new ErrorRepositorio('no-encontrado', 'No encontramos ese video.'));
      v.estado = 'Retirado';
      return esperar(v);
    },

    // ---- Mensajes
    listarConversaciones: () => esperar(conversaciones.filter((c) => !c.archivada)),
    marcarLeida: (conversacionId) => {
      const c = conversaciones.find((x) => x.id === conversacionId);
      if (c) c.sinLeer = 0;
      return esperar(undefined);
    },
    listarMensajes: (conversacionId) => {
      const c = conversaciones.find((x) => x.id === conversacionId);
      if (c) c.sinLeer = 0;
      return esperar(mensajes.filter((m) => m.conversacionId === conversacionId));
    },
    enviarMensaje: (conversacionId, texto, con = {}) => {
      const filtrado = ocultarContactos(texto);
      const foto = con.foto instanceof Blob ? nuevoId('ARC') : null;
      if (foto) fotosChat.set(foto, con.foto as Blob);
      const m: Mensaje = {
        id: nuevoId('MS'),
        ...(con.idCliente ? { idCliente: con.idCliente } : {}),
        conversacionId,
        autor: 'rifador',
        texto: filtrado.texto,
        instante: ahora(),
        ...(filtrado.avisos.length ? { avisos: filtrado.avisos } : {}),
        ...(foto ? { fotos: [{ referencia: foto, estado: 'publicada' as const }] } : {}),
        ...(con.rifaId ? { rifaId: con.rifaId } : {}),
      };
      mensajes.push(m);
      const c = conversaciones.find((x) => x.id === conversacionId);
      if (c) Object.assign(c, { ultimo: `Tú: ${filtrado.texto || (con.rifaId ? 'Una rifa' : 'Una foto')}`, instante: m.instante });
      return esperar(m);
    },
    reportarConversacion: () => esperar(undefined),
    bloquearConversacion: (conversacionId) => {
      const c = conversaciones.find((x) => x.id === conversacionId);
      if (!c) return Promise.reject(new ErrorRepositorio('no-encontrado', 'No encontramos la conversación.'));
      c.bloqueada = true;
      return esperar(c);
    },
    desbloquearConversacion: (conversacionId) => {
      const c = conversaciones.find((x) => x.id === conversacionId);
      if (!c) return Promise.reject(new ErrorRepositorio('no-encontrado', 'No encontramos la conversación.'));
      c.bloqueada = false;
      return esperar(c);
    },
    listarGrupos: () => esperar(grupos),
    crearGrupo: ({ nombre, descripcion, foto }) => {
      const g: Grupo = { id: nuevoId('GR'), nombre, descripcion, miembros: 1, rol: 'Creador', creado: ahora(), ...(foto instanceof Blob ? { conFoto: true } : {}) };
      if (foto instanceof Blob) fotosChat.set(g.id, foto);
      grupos.push(g);
      return esperar(g);
    },
    unirseAGrupo: (enlace) => {
      const codigo = enlace.trim().split('/').pop() ?? '';
      const g = grupos.find((x) => x.id === codigo || x.enlace?.endsWith(codigo));
      return codigo ? esperar({ grupo: g?.nombre ?? 'Grupo', estado: 'pendiente' as const }) : Promise.reject(new ErrorRepositorio('no-encontrado', 'Ese enlace no abre ningún grupo.'));
    },
    listarSolicitudesGrupo: (id) => esperar(solicitudes[id] ?? []),
    resolverSolicitudGrupo: (id, persona, aceptar) => {
      const g = grupos.find((x) => x.id === id);
      const quien = solicitudes[id]?.find((s) => s.persona === persona);
      if (aceptar && quien) entraron.push({ grupo: id, persona, nombre: quien.nombre });
      solicitudes[id] = (solicitudes[id] ?? []).filter((s) => s.persona !== persona);
      if (g) {
        g.solicitudesPendientes = solicitudes[id].length;
        if (aceptar) g.miembros += 1;
      }
      return esperar(undefined);
    },
    listarPreguntas: () => esperar(preguntas),
    responderPregunta: (id, respuesta) => {
      const p = preguntas.find((x) => x.id === id);
      if (!p) return Promise.reject(new ErrorRepositorio('no-encontrado', 'No encontramos la pregunta.'));
      const filtrado = ocultarContactos(respuesta);
      if (filtrado.avisos.length) {
        return Promise.reject(new ErrorRepositorio('invalido', 'Quita el teléfono o el enlace: las respuestas son públicas.'));
      }
      p.respuesta = respuesta;
      return esperar(p);
    },

    // ---- Asistente y automáticas (guionizados)
    sugerenciasAsistente: (contexto, referencia) =>
      esperar(contexto === 'chat' && referencia && referencia !== 'CV-laura' ? D.SUGERENCIAS_CHAT : D.SUGERENCIAS[contexto]),
    preguntarAsistente: (texto) =>
      esperar<Mensaje>({
        id: nuevoId('MS'),
        conversacionId: 'asistente',
        autor: 'sistema',
        texto: /30|40|premio/i.test(texto)
          ? 'El premio debe valer al menos el 30 % del total de boletos emitidos. Con 1.000 boletos a $ 80.000, el mínimo es $ 24.000.000.'
          : /14|derechos/i.test(texto)
            ? 'Los derechos de explotación son el 14 % del total emitido. Se pagan por adelantado y se ajustan a lo vendido al cerrar.'
            : 'Te ayudo con las reglas de tu rifa, la descripción del premio, tus videos y tus respuestas. Soy una inteligencia artificial: revisa lo que te sugiero antes de usarlo.',
        instante: ahora(),
      }),
    obtenerAutomaticas: () => esperar(automaticas),
    contarAutomaticas: () => esperar(automaticas.activa ? rifas.filter((r) => r.estado === 'En venta').length : 0),
    guardarAutomaticas: (config) => {
      automaticas = clonar(config);
      return esperar(automaticas);
    },
    listarRegistroAutomatico: (rifaId) => esperar(D.REGISTRO_AUTOMATICO.filter((r) => r.rifaId === rifaId)),
  };
}
