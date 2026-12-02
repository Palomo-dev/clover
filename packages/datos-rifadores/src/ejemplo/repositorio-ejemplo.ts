/**
 * Implementación de ejemplo del repositorio: en memoria, con los datos de `./datos`.
 * Simula identidad, pasarela, póliza, subidas, chat (eco local), asistente y respuestas
 * automáticas. Nada sale del dispositivo.
 */
import { calcularCupo, LOTERIAS } from '../sorteo';
import { ocultarContactos, validarArchivo } from '../validaciones';
import { ErrorRepositorio } from '../repositorio';
import type { BloqueNumeros, DatosRegistro, DocumentosIdentidad, MapaNumeros, RepositorioRifadores, ResultadoPago } from '../repositorio';
import type {
  BorradorRifa,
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
  Rifa,
  Rifador,
  Sesion,
  Verificacion,
  Video,
} from '../tipos';
import * as D from './datos';
import * as T from './transparencia';
import type { DiaSorteo } from '../transparencia';

export interface OpcionesEjemplo {
  /** Milisegundos de espera simulada en cada llamada (0 en pruebas). */
  latencia?: number;
  /** Estado inicial de la verificación para recorrer R4 en sus tres variantes. */
  verificacion?: Verificacion['estado'];
  /** Entorno de ensayo: muestra la banda «Ninguna compra es real». */
  ensayo?: boolean;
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
  const rifas: Rifa[] = [clonar(D.RIFA_MOTO)];
  // La rifa de 100.000 boletos usa un tamaño «por validar»: solo se lista en ensayo,
  // pero se abre por su id para revisar el mapa por bloques y el resultado con serie.
  const grande: Rifa = clonar(D.RIFA_GRANDE);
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
  const mensajes: Mensaje[] = clonar(D.MENSAJES);
  const grupos: Grupo[] = clonar(D.GRUPOS);
  const preguntas: Pregunta[] = clonar(D.PREGUNTAS);
  let automaticas: ConfiguracionAutomatica = clonar(D.AUTOMATICAS);
  let entrega: Entrega = clonar(D.ENTREGA_MOTO);
  let secuencia = 1000;
  const nuevoId = (prefijo: string) => `${prefijo}-${++secuencia}`;
  const ahora = () => `${D.HOY}T09:41:00-05:00`;

  const buscarRifa = (id: string): Rifa => {
    const r = rifas.find((x) => x.id === id) ?? (id === grande.id ? grande : undefined) ?? (id === T.RIFA_TRACER.id ? T.RIFA_TRACER : undefined) ?? rifaPasada(id);
    if (!r) throw new ErrorRepositorio('no-encontrado', 'No encontramos esa rifa.');
    return r;
  };

  return {
    origen: 'ejemplo',

    // ---- Sesión y alta
    obtenerSesion: () => esperar<Sesion>({ rifador, hoy: D.HOY, ensayo: opciones.ensayo ?? false }),
    obtenerReglas: () => esperar(D.REGLAS),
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
    obtenerVerificacion: () => esperar(rifador.verificacion ?? null),
    guardarCuentaBancaria: (cuenta) => {
      const guardada: CuentaBancaria = {
        banco: cuenta.banco,
        tipo: cuenta.tipo,
        titular: cuenta.titular,
        documentoTitular: cuenta.documentoTitular,
        terminaEn: cuenta.numero.replace(/\D/g, '').slice(-4),
        verificada: true,
      };
      rifador.cuentaBancaria = guardada;
      return esperar(guardada);
    },
    obtenerRifador: () => esperar(rifador),
    actualizarPerfil: (cambios) => {
      Object.assign(rifador, cambios);
      return esperar(rifador);
    },
    obtenerCategorias: () => esperar(D.CATEGORIAS),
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
    listarCasosSoporte: () => esperar(D.CASOS_SOPORTE),
    listarDocumentos: () => esperar(D.DOCUMENTOS),

    // ---- Crear rifa
    obtenerBorrador: () => esperar(borrador),
    guardarBorrador: (b) => {
      // Hora real del guardado (reloj de Bogotá); la fecha sigue siendo la del ejemplo.
    borrador = { ...clonar(b), actualizado: `${D.HOY}T${horaBogota()}:00-05:00` };
      // Como la API (A-01): el cierre de ventas lo da el servidor para la fecha y la lotería elegidas.
      const lot = LOTERIAS.find((l) => l.id === b.loteria);
      if (b.fechaSorteo && lot) borrador.cierreVentas = D.cierreEjemplo(b.fechaSorteo, lot.hora);
      else delete borrador.cierreVentas;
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
        ...(b.poliza ? { poliza: b.poliza } : {}),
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
      const pago: ResultadoPago = { aprobado: true, referencia: nuevoId('PG'), simulado: true };
      return esperar({ rifa, pago });
    },
    obtenerRifa: (id) => {
      try {
        return esperar(buscarRifa(id));
      } catch (e) {
        return Promise.reject(e);
      }
    },
    corregirRifa: (id, evidenciaId, archivo) => {
      const r = buscarRifa(id);
      const ev = r.evidencias.find((e) => e.id === evidenciaId);
      if (ev) Object.assign(ev, { archivo, estado: 'Cargada' as const });
      r.estado = 'En revisión';
      r.linea.push({ estado: 'En revisión', fecha: D.HOY, nota: 'Corregida' });
      return esperar(r);
    },
    publicarRifa: (id) => {
      const r = buscarRifa(id);
      r.estado = 'En venta';
      r.linea.push({ estado: 'En venta', fecha: D.HOY });
      return esperar(r);
    },

    // ---- Vender y cerrar
    obtenerVentas: (rifaId) => {
      const r = buscarRifa(rifaId);
      const esMoto = rifaId === D.RIFA_MOTO.id;
      const esGrande = rifaId === D.RIFA_GRANDE.id;
      return esperar({
        rifaId,
        vendidos: r.vendidos,
        reservados: r.reservados,
        disponibles: r.boletos - r.vendidos - r.reservados,
        recaudo: r.vendidos * r.precio,
        hoy: esMoto ? D.VENTAS_HOY : esGrande ? { boletos: 1_320, recaudo: 2_640_000 } : { boletos: 0, recaudo: 0 },
        compradoresDistintos: esMoto ? D.COMPRADORES_DISTINTOS : esGrande ? 18_904 : 0,
        ultimosDias: esMoto ? D.ULTIMOS_DIAS : [],
      });
    },
    listarVentasRecientes: (rifaId, limite = 20) => esperar(rifaId === D.RIFA_MOTO.id ? D.VENTAS_RECIENTES.slice(0, limite) : []),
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
    obtenerResultado: (rifaId) => esperar(rifaId === D.RIFA_MOTO.id ? D.RESULTADO_MOTO : rifaId === D.RIFA_GRANDE.id ? D.RESULTADO_GRANDE : null),
    obtenerEntrega: () => esperar(entrega),
    registrarEntrega: (rifaId, datos) => {
      entrega = { rifaId, estado: 'Pendiente de validación', ...datos };
      return esperar(entrega);
    },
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
    obtenerLiquidacion: (rifaId) => esperar(rifaId === D.RIFA_MOTO.id ? D.LIQUIDACION_MOTO : null),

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
    listarConversaciones: () => esperar(conversaciones),
    listarMensajes: (conversacionId) => {
      const c = conversaciones.find((x) => x.id === conversacionId);
      if (c) c.sinLeer = 0;
      return esperar(mensajes.filter((m) => m.conversacionId === conversacionId));
    },
    enviarMensaje: (conversacionId, texto) => {
      const filtrado = ocultarContactos(texto);
      const m: Mensaje = {
        id: nuevoId('MS'),
        conversacionId,
        autor: 'rifador',
        texto: filtrado.texto,
        instante: ahora(),
        ...(filtrado.avisos.length ? { avisos: filtrado.avisos } : {}),
      };
      mensajes.push(m);
      const c = conversaciones.find((x) => x.id === conversacionId);
      if (c) Object.assign(c, { ultimo: `Tú: ${filtrado.texto}`, instante: m.instante });
      return esperar(m);
    },
    reportarConversacion: () => esperar(undefined),
    bloquearConversacion: (conversacionId) => {
      const c = conversaciones.find((x) => x.id === conversacionId);
      if (!c) return Promise.reject(new ErrorRepositorio('no-encontrado', 'No encontramos la conversación.'));
      c.bloqueada = true;
      return esperar(c);
    },
    listarGrupos: () => esperar(grupos),
    crearGrupo: (datos) => {
      const g: Grupo = { id: nuevoId('GR'), ...datos, miembros: 1, rol: 'Creador' };
      grupos.push(g);
      return esperar(g);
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
    sugerenciasAsistente: (contexto) => esperar(D.SUGERENCIAS[contexto]),
    preguntarAsistente: (texto) =>
      esperar<Mensaje>({
        id: nuevoId('MS'),
        conversacionId: 'asistente',
        autor: 'sistema',
        texto: /40|premio/i.test(texto)
          ? 'El premio debe valer al menos el 40 % del total de boletos emitidos. Con 1.000 boletos a $ 80.000, el mínimo es $ 32.000.000.'
          : /14|derechos/i.test(texto)
            ? 'Los derechos de explotación son el 14 % del total emitido. Se pagan por adelantado y se ajustan a lo vendido al cerrar.'
            : 'Te ayudo con las reglas de tu rifa, la descripción del premio, tus videos y tus respuestas. Soy una inteligencia artificial: revisa lo que te sugiero antes de usarlo.',
        instante: ahora(),
      }),
    obtenerAutomaticas: () => esperar(automaticas),
    guardarAutomaticas: (config) => {
      automaticas = clonar(config);
      return esperar(automaticas);
    },
    listarRegistroAutomatico: (rifaId) => esperar(D.REGISTRO_AUTOMATICO.filter((r) => r.rifaId === rifaId)),
  };
}
