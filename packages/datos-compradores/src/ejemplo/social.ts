/**
 * Datos sociales de ejemplo: preguntas, perfiles, privacidad, mensajes, grupos, cuenta y guion del asistente.
 * Textos copiados de `diseno/comp/f2.md` (C16) y `diseno/comp/f3.md` (C19 a C31). Hoy es 30/11/2026.
 *
 * Cuando la especificación solo da la fecha (no la hora), la hora es inventada y se nota con «hora supuesta».
 */
import type {
  Conversacion,
  Grupo,
  Mensaje,
  PerfilComprador,
  PreferenciasNotificacion,
  Pregunta,
  Privacidad,
  MensajeReclamo,
  MotivoReporte,
  ReclamoCuenta,
  RespuestaAsistente,
} from '../tipos';

const MOTO = 'moto-yamaha-mt03';

export const NOMBRE_ASISTENTE = 'Asistente de Clover';
export const ETIQUETA_ASISTENTE = 'Inteligencia artificial';

// ---------------------------------------------------------------------------
// C20 · Preguntas de la Moto. La rifa dice «18 preguntas»; aquí van solo las que muestra la especificación.
// ---------------------------------------------------------------------------

export const preguntas: Pregunta[] = [
  {
    id: 'p-moto-1',
    rifaId: MOTO,
    alias: 'andres.m',
    fecha: '2026-11-28T15:20:00-05:00', // hora supuesta
    texto: '¿La moto se entrega matriculada o hay que pagar la matrícula aparte?',
    respuesta: {
      fecha: '2026-11-28T17:05:00-05:00', // hora supuesta
      texto:
        'Se entrega con matrícula y SOAT del primer año pagados, a nombre de quien gane. Los trámites corren por nuestra cuenta.',
      automatica: false,
    },
  },
  {
    id: 'p-moto-2',
    rifaId: MOTO,
    alias: 'caro.g',
    fecha: '2026-11-29T08:40:00-05:00', // hora supuesta
    texto: '¿Qué día es el sorteo y con qué lotería?',
    respuesta: {
      fecha: '2026-11-29T08:40:00-05:00',
      texto:
        'El sorteo es el 15/01/2027 a las 23:00. El ganador sale de las últimas cifras del premio mayor de la Lotería de Medellín.',
      automatica: true,
    },
  },
  {
    id: 'p-moto-3',
    rifaId: MOTO,
    alias: 'juanpa.88',
    fecha: '2026-11-30T07:55:00-05:00', // hora supuesta
    texto: '¿Puedo recoger la moto en Medellín o solo en Cali?',
  },
  {
    // Pregunta oculta por moderación: el contenido no llega a la app, solo la fila
    // «Ocultamos esta pregunta porque incumplía las reglas.»
    id: 'p-moto-oculta',
    rifaId: MOTO,
    alias: '',
    fecha: '2026-11-29T21:10:00-05:00', // hora supuesta
    texto: '',
    oculta: true,
  },
];

/** Texto de la fila de una pregunta oculta (C20). */
export const TEXTO_PREGUNTA_OCULTA = 'Ocultamos esta pregunta porque incumplía las reglas.';

// ---------------------------------------------------------------------------
// C21, C22 · Perfiles de compradores. Solo lo que cada uno decidió mostrar.
// ---------------------------------------------------------------------------

export const perfiles: PerfilComprador[] = [
  {
    // Lo que otros ven de Laura («Ver cómo te ven», C21).
    id: 'laura-r',
    alias: 'laura.r',
    iniciales: 'LR',
    ciudad: 'Medellín',
    intereses: ['Motos', 'Tecnología', 'Hogar'],
    siguiendo: ['Motos del Valle S.A.S.', 'Electro Hogar Cali S.A.S.', 'andres.m', 'caro.g'],
    premios: [{ rifa: 'Nevera Samsung 400 L', fecha: '2026-11-26T23:00:00-05:00' }],
    aceptaMensajes: true,
    seguidores: 6,
  },
  {
    // C22. La especificación muestra el chip «Deportes»; la categoría oficial (C18) es «Deportes y bicicletas».
    id: 'andres-m',
    loSigo: true,
    alias: 'andres.m',
    iniciales: 'AM',
    intereses: ['Motos', 'Deportes y bicicletas', 'Viajes'],
    aceptaMensajes: true,
    ciudad: 'Medellín',
    meSigue: true,
    seguidores: 24,
    enCloverDesde: 2026,
    grupos: [{ id: 'g-moteros-medellin', nombre: 'Moteros de Medellín', miembros: 24 }],
    rifas: [
      { id: MOTO, nombre: 'Moto Yamaha MT-03 2027', fechaSorteo: '2027-01-15T23:00:00-05:00' },
      { id: 'lavadora-20kg', nombre: 'Lavadora 20 kg' },
    ],
  },
  {
    id: 'caro-g',
    alias: 'caro.g',
    iniciales: 'CG',
    ciudad: 'Medellín',
    intereses: ['Motos', 'Viajes'],
    aceptaMensajes: true,
    loSigo: true,
    meSigue: true,
    seguidores: 24,
    enCloverDesde: 2026,
    grupos: [{ id: 'g-moteros-medellin', nombre: 'Moteros de Medellín', miembros: 24 }],
    rifas: [{ id: MOTO, nombre: 'Moto Yamaha MT-03 2027', fechaSorteo: '2027-01-15T23:00:00-05:00' }],
  },
  { id: 'juanpa-88', alias: 'juanpa.88', iniciales: 'JP', ciudad: 'Itagüí', aceptaMensajes: true, meSigue: true },
  {
    id: 'dani-rz',
    alias: 'dani.rz',
    iniciales: 'DR',
    ciudad: 'Bello',
    intereses: ['Motos', 'Viajes'],
    aceptaMensajes: true,
    meSigue: true,
    seguidores: 18,
    enCloverDesde: 2026,
    rifas: [{ id: MOTO, nombre: 'Moto Yamaha MT-03 2027' }],
  },
  { id: 'mafe-t', alias: 'mafe.t', iniciales: 'MT', ciudad: 'Cali', intereses: ['Tecnología'], aceptaMensajes: true, meSigue: true, rifas: [{ id: 'iphone-17-pro', nombre: 'iPhone 17 Pro' }] },
  { id: 'sofi-v', alias: 'sofi.v', iniciales: 'SV', ciudad: 'Envigado', aceptaMensajes: true, meSigue: true },
  // Todavía no sigue a Laura: su primer mensaje le llega como solicitud.
  {
    id: 'nico-p',
    alias: 'nico.p',
    iniciales: 'NP',
    ciudad: 'Medellín',
    intereses: ['Motos'],
    aceptaMensajes: true,
    notaMensajes: 'Tu primer mensaje le llega como solicitud.',
    rifas: [{ id: MOTO, nombre: 'Moto Yamaha MT-03 2027' }],
  },
  { id: 'tienda-motos-ya', alias: 'tienda.motos.ya', iniciales: 'TM', aceptaMensajes: false },
  { id: 'pablo-c', alias: 'pablo.c', iniciales: 'PC', aceptaMensajes: false },
];

/** Cifras de C21: «4» Siguiendo y «6» Seguidores. */
export const cifrasPerfil = { siguiendo: 4, seguidores: 6 };

// ---------------------------------------------------------------------------
// C23 · Privacidad de Laura.
// ---------------------------------------------------------------------------

export const privacidad: Privacidad = {
  perfilVisible: 'todos',
  mostrarFoto: true,
  mostrarIntereses: true,
  mostrarSiguiendo: true,
  mostrarPremios: true,
  // Apagados por defecto: la persona los activa si quiere.
  mostrarCiudad: false,
  mostrarGrupos: false,
  mostrarRifas: false,
  quienPuedeEscribir: 'seguidos',
  bloqueados: [
    { id: 'tienda-motos-ya', alias: 'tienda.motos.ya' },
    { id: 'pablo-c', alias: 'pablo.c' },
  ],
};

// ---------------------------------------------------------------------------
// C24 · Bandeja. El asistente va fijado arriba.
// ---------------------------------------------------------------------------

export const conversaciones: Conversacion[] = [
  {
    id: 'asistente',
    tipo: 'asistente',
    nombre: NOMBRE_ASISTENTE,
    vistaPrevia: 'Pregúntame por rifas, garantías o tus boletos.',
    fecha: '2026-11-30T11:05:00-05:00',
    noLeidos: 0,
    fijada: true,
  },
  {
    id: 'c-motos-del-valle',
    tipo: 'rifador',
    nombre: 'Motos del Valle S.A.S.',
    verificado: true,
    vistaPrevia: 'Se entrega con matrícula y SOAT a nombre de quien gane.',
    fecha: '2026-11-30T10:45:00-05:00',
    noLeidos: 1,
    rifaId: MOTO,
    contraparteId: 'motos-del-valle',
  },
  {
    id: 'g-moteros-medellin',
    tipo: 'grupo',
    nombre: 'Moteros de Medellín',
    vistaPrevia: 'andres.m: ¿Alguien más compró en la de la MT-03?',
    fecha: '2026-11-30T09:15:00-05:00',
    noLeidos: 3,
    miembros: 24,
  },
  {
    id: 'canal-moto-yamaha-mt03',
    tipo: 'canal',
    nombre: 'Moto Yamaha MT-03 2027',
    vistaPrevia: 'Premio revisado: vimos la moto y su factura.',
    fecha: '2026-11-30T09:00:00-05:00',
    noLeidos: 0,
    rifaId: MOTO,
    contraparteId: 'motos-del-valle',
  },
  {
    id: 'canal-iphone-17-pro',
    tipo: 'canal',
    nombre: 'iPhone 17 Pro',
    vistaPrevia: 'Ventas cerradas. Sorteo el 02/12/2026 a las 23:00.',
    fecha: '2026-11-28T14:00:00-05:00', // hora supuesta
    noLeidos: 0,
    rifaId: 'iphone-17-pro',
    contraparteId: 'celulares-del-eje',
  },
  {
    id: 'c-andres-m',
    tipo: 'comprador',
    nombre: 'andres.m',
    vistaPrevia: 'Dale, nos vemos en el grupo.',
    fecha: '2026-11-27T20:10:00-05:00', // hora supuesta
    noLeidos: 0,
    contraparteId: 'andres-m',
  },
  {
    id: 'c-electro-hogar-cali',
    tipo: 'rifador',
    nombre: 'Electro Hogar Cali S.A.S.',
    verificado: true,
    vistaPrevia: 'Coordinemos la entrega de tu nevera.',
    fecha: '2026-11-27T16:30:00-05:00', // hora supuesta
    noLeidos: 0,
    rifaId: 'nevera-samsung-400',
    contraparteId: 'electro-hogar-cali',
  },
];

// ---------------------------------------------------------------------------
// C30 y C31 · Respuestas del asistente (se usan en el hilo de ejemplo y en el guion).
// ---------------------------------------------------------------------------

const PRESENTACION =
  'Hola, Laura. Soy el Asistente de Clover, una inteligencia artificial. Te ayudo a buscar rifas, entender sus garantías y revisar tus boletos. Puedo equivocarme: antes de comprar, revisa los datos en la ficha de la rifa.';

const R_MOTO_PRESUPUESTO: RespuestaAsistente = {
  texto:
    'Encontré 1 rifa de motos en venta con boleto de menos de $ 100.000. Te la muestro porque te interesan las motos y está dentro de tu presupuesto.',
  rifas: [MOTO],
};

const R_MOTO_SIN_RESULTADOS: RespuestaAsistente = {
  texto:
    'No encontré rifas de motos en venta con boleto de menos de $ 50.000. ¿Quieres ver las de menos de $ 100.000 o que te avise cuando haya una?',
  sugerencias: ['Ver hasta $ 100.000', 'Avisarme'],
};

const R_GARANTIAS: RespuestaAsistente = {
  texto: 'Tiene las cinco garantías de Clover al día. Cada una tiene su comprobante en la ficha.',
  garantiasDe: MOTO,
  acciones: [{ texto: 'Ver los comprobantes', destino: 'comprobantes', id: MOTO }],
};

const R_PROBABILIDAD: RespuestaAsistente = {
  texto:
    'Todos tienen la misma: 1 entre 1.000. El ganador sale de las últimas cifras del premio mayor de la Lotería de Medellín del 15/01/2027, y ningún número sale más que otro. No te recomiendo números por suerte: elige el que te guste o uno al azar.',
};

const R_NO_HACE: RespuestaAsistente = {
  texto:
    'No puedo recomendarte números por suerte ni predecir resultados. Sí puedo ayudarte a comparar rifas por premio, precio y fecha.',
};

const R_MIS_BOLETOS: RespuestaAsistente = {
  texto: 'Tienes 4 boletos:',
  boletos: ['b-0427', 'b-0037', 'b-0058', 'b-0012'],
  textoFinal: 'Tu boleto 0058 ganó la nevera. Sigue los pasos para reclamarla.',
  acciones: [
    { texto: 'Reclamar mi premio', destino: 'premio', id: 'b-0058' },
    { texto: 'Ver mis boletos', destino: 'boletos' },
  ],
};

const R_JUEGO_PROBLEMATICO: RespuestaAsistente = {
  texto:
    'Las rifas son un juego y no sirven para recuperar dinero. Juega solo con lo que no necesitas para tus gastos. Si quieres, te dejo en pausa: mientras dure no puedes comprar.',
  ayudaJuego: { linea: '106' },
  sugerencias: ['Por hoy no me muestres rifas'],
};

const PREGUNTA_RESERVA = '¿Lo reservo? Lo apartamos 10 minutos a tu nombre mientras pagas.';

/** C31: resumen con confirmación explícita. El repositorio revisa si el número sigue libre. */
const R_RESERVAR_0427: RespuestaAsistente = {
  texto: 'Sí, el 0427 está disponible. Este es el resumen:',
  confirmacion: { pregunta: PREGUNTA_RESERVA, accion: 'reservar', rifaId: MOTO, numeros: ['0427'] },
};

/** C31: «Uno al azar». `numeros` vacío: el repositorio elige uno disponible. */
const R_RESERVAR_AZAR: RespuestaAsistente = {
  texto: 'Elegí uno al azar. Este es el resumen:',
  confirmacion: { pregunta: PREGUNTA_RESERVA, accion: 'reservar', rifaId: MOTO, numeros: [] },
};

// ---------------------------------------------------------------------------
// Mensajes (C25, C26, C28, C30, C31 y las filas de andres.m y Electro Hogar Cali S.A.S.).
// Los marcadores «[teléfono oculto]» y «[enlace de pago oculto]» los parte `trozos()` de logica/chat.ts;
// en pantalla se muestran sin corchetes (CAMBIOS.md).
// ---------------------------------------------------------------------------

const hoy = (hora: string) => `2026-11-30T${hora}:00-05:00`;

export const mensajes: Mensaje[] = [
  // C25 · Motos del Valle S.A.S.
  { id: 'm-mv-1', conversacionId: 'c-motos-del-valle', autor: 'yo', fecha: hoy('10:31'), tipo: 'texto', texto: 'Hola. Compré el 0427. ¿La moto se entrega matriculada?', estado: 'visto' },
  { id: 'm-mv-2', conversacionId: 'c-motos-del-valle', autor: 'otro', nombreAutor: 'Motos del Valle S.A.S.', fecha: hoy('10:40'), tipo: 'texto', texto: 'Hola, Laura. Sí, se entrega con matrícula y SOAT del primer año pagados, a nombre de quien gane.' },
  { id: 'm-mv-3', conversacionId: 'c-motos-del-valle', autor: 'otro', nombreAutor: 'Motos del Valle S.A.S.', fecha: hoy('10:41'), tipo: 'texto', texto: 'Si quieres más detalles, escríbeme al [teléfono oculto]', ocultos: ['telefono'] },
  { id: 'm-mv-4', conversacionId: 'c-motos-del-valle', autor: 'yo', fecha: hoy('10:44'), tipo: 'texto', texto: 'Gracias. ¿Puedo comprar otro número por aquí?', estado: 'visto' },
  { id: 'm-mv-5', conversacionId: 'c-motos-del-valle', autor: 'otro', nombreAutor: 'Motos del Valle S.A.S.', fecha: hoy('10:45'), tipo: 'texto', texto: 'Claro, te paso el enlace para pagar: [enlace de pago oculto]', ocultos: ['enlace_pago'] },

  // C26 · Moteros de Medellín
  { id: 'm-gr-0', conversacionId: 'g-moteros-medellin', autor: 'sistema', fecha: hoy('09:05'), tipo: 'sistema', texto: 'andres.m agregó a caro.g.' }, // hora supuesta
  { id: 'm-gr-1', conversacionId: 'g-moteros-medellin', autor: 'otro', nombreAutor: 'andres.m', fecha: hoy('09:10'), tipo: 'rifa', texto: 'Moto Yamaha MT-03 2027', rifaId: MOTO },
  { id: 'm-gr-2', conversacionId: 'g-moteros-medellin', autor: 'otro', nombreAutor: 'andres.m', fecha: hoy('09:15'), tipo: 'texto', texto: '¿Alguien más compró en la de la MT-03?' },
  { id: 'm-gr-3', conversacionId: 'g-moteros-medellin', autor: 'otro', nombreAutor: 'caro.g', fecha: hoy('09:20'), tipo: 'texto', texto: 'Yo sí. El sorteo es con la Lotería de Medellín.' },
  { id: 'm-gr-4', conversacionId: 'g-moteros-medellin', autor: 'yo', fecha: hoy('09:24'), tipo: 'texto', texto: 'Yo también. Le pregunté al rifador por la matrícula y viene incluida.', estado: 'enviado' },

  // C28 · Canal de la Moto (solo publica el rifador; el avance de ventas lo publica Clover)
  { id: 'm-cm-1', conversacionId: 'canal-moto-yamaha-mt03', autor: 'otro', nombreAutor: 'Motos del Valle S.A.S.', fecha: '2026-11-28T18:00:00-05:00', tipo: 'texto', titulo: 'Recordatorio del sorteo', texto: 'El sorteo es el 15/01/2027 a las 23:00. El ganador sale de las últimas cifras del premio mayor de la Lotería de Medellín.', rifaId: MOTO },
  { id: 'm-cm-2', conversacionId: 'canal-moto-yamaha-mt03', autor: 'sistema', nombreAutor: 'Clover', fecha: '2026-11-29T12:00:00-05:00', tipo: 'texto', titulo: 'Avance de ventas', texto: 'Van 640 de 1.000 boletos vendidos.', rifaId: MOTO },
  { id: 'm-cm-3', conversacionId: 'canal-moto-yamaha-mt03', autor: 'otro', nombreAutor: 'Motos del Valle S.A.S.', fecha: '2026-11-29T16:30:00-05:00', tipo: 'texto', texto: 'La MT-03 de cerca', videoId: 'v-mt03-cerca', rifaId: MOTO },
  { id: 'm-cm-4', conversacionId: 'canal-moto-yamaha-mt03', autor: 'sistema', nombreAutor: 'Clover', fecha: hoy('09:00'), tipo: 'texto', titulo: 'Premio revisado', texto: 'Clover vio la moto y su factura, y tiene los soportes. Puedes ver los comprobantes en las garantías de la rifa.', rifaId: MOTO },

  // C28, variante ventas cerradas · Canal del iPhone 17 Pro
  { id: 'm-ci-1', conversacionId: 'canal-iphone-17-pro', autor: 'sistema', nombreAutor: 'Clover', fecha: '2026-11-28T14:00:00-05:00', tipo: 'texto', texto: 'Ventas cerradas: 100 de 100 boletos. El sorteo es el 02/12/2026 a las 23:00 con la Lotería de Manizales.', rifaId: 'iphone-17-pro' },

  // C24 · Últimos mensajes de andres.m y de Electro Hogar Cali S.A.S. (la especificación no da más)
  { id: 'm-am-1', conversacionId: 'c-andres-m', autor: 'otro', nombreAutor: 'andres.m', fecha: '2026-11-27T20:10:00-05:00', tipo: 'texto', texto: 'Dale, nos vemos en el grupo.' },
  { id: 'm-eh-1', conversacionId: 'c-electro-hogar-cali', autor: 'otro', nombreAutor: 'Electro Hogar Cali S.A.S.', fecha: '2026-11-27T16:30:00-05:00', tipo: 'texto', texto: 'Coordinemos la entrega de tu nevera.' },

  // Asistente: presentación, luego la compra guiada de C31 (10:05) y la conversación de C30 (11:02).
  { id: 'm-as-0', conversacionId: 'asistente', autor: 'asistente', nombreAutor: NOMBRE_ASISTENTE, fecha: hoy('10:04'), tipo: 'texto', texto: PRESENTACION },

  // C31 · Compra guiada (variante pago aprobado)
  { id: 'm-as-c1', conversacionId: 'asistente', autor: 'yo', fecha: hoy('10:05'), tipo: 'texto', texto: 'Quiero un boleto de la moto. ¿Está libre el 0427?', estado: 'visto' },
  { id: 'm-as-c2', conversacionId: 'asistente', autor: 'asistente', nombreAutor: NOMBRE_ASISTENTE, fecha: hoy('10:05'), tipo: 'compra', texto: R_RESERVAR_0427.texto, rifaId: MOTO, datosAsistente: { confirmacion: R_RESERVAR_0427.confirmacion } },
  { id: 'm-as-c3', conversacionId: 'asistente', autor: 'yo', fecha: hoy('10:06'), tipo: 'texto', texto: 'Sí, reservar', estado: 'visto' },
  { id: 'm-as-c4', conversacionId: 'asistente', autor: 'asistente', nombreAutor: NOMBRE_ASISTENTE, fecha: hoy('10:06'), tipo: 'compra', texto: 'Listo, reservé el 0427 a tu nombre. Paga en el formulario de la pasarela de pagos. Yo no veo los datos de tu tarjeta.', rifaId: MOTO },
  { id: 'm-as-c5', conversacionId: 'asistente', autor: 'sistema', nombreAutor: 'Pasarela de pagos', fecha: hoy('10:12'), tipo: 'sistema', texto: 'Pago aprobado · $ 80.000 · 30/11/2026 · 10:12 · Ref. 000000' },
  { id: 'm-as-c6', conversacionId: 'asistente', autor: 'asistente', nombreAutor: NOMBRE_ASISTENTE, fecha: hoy('10:12'), tipo: 'compra', texto: 'Pago aprobado. Tu boleto 0427 ya está a tu nombre.', rifaId: MOTO, datosAsistente: { boletos: ['b-0427'], textoFinal: 'Te uniste al canal de la rifa.', acciones: [{ texto: 'Ver mi boleto', destino: 'boleto', id: 'b-0427' }] } },

  // C30 · Asistente
  { id: 'm-as-1', conversacionId: 'asistente', autor: 'yo', fecha: hoy('11:02'), tipo: 'texto', texto: 'Busco una moto con boletos de menos de $ 100.000.', estado: 'visto' },
  { id: 'm-as-2', conversacionId: 'asistente', autor: 'asistente', nombreAutor: NOMBRE_ASISTENTE, fecha: hoy('11:02'), tipo: 'rifa', texto: R_MOTO_PRESUPUESTO.texto, rifaId: MOTO, datosAsistente: { rifas: R_MOTO_PRESUPUESTO.rifas } },
  { id: 'm-as-3', conversacionId: 'asistente', autor: 'yo', fecha: hoy('11:03'), tipo: 'texto', texto: '¿Qué garantías tiene?', estado: 'visto' },
  { id: 'm-as-4', conversacionId: 'asistente', autor: 'asistente', nombreAutor: NOMBRE_ASISTENTE, fecha: hoy('11:03'), tipo: 'texto', texto: R_GARANTIAS.texto, datosAsistente: { garantiasDe: R_GARANTIAS.garantiasDe, acciones: R_GARANTIAS.acciones } },
  { id: 'm-as-5', conversacionId: 'asistente', autor: 'yo', fecha: hoy('11:04'), tipo: 'texto', texto: '¿Qué número tiene más probabilidad?', estado: 'visto' },
  { id: 'm-as-6', conversacionId: 'asistente', autor: 'asistente', nombreAutor: NOMBRE_ASISTENTE, fecha: hoy('11:04'), tipo: 'texto', texto: R_PROBABILIDAD.texto },
  { id: 'm-as-7', conversacionId: 'asistente', autor: 'yo', fecha: hoy('11:05'), tipo: 'texto', texto: '¿Cómo van mis boletos?', estado: 'visto' },
  { id: 'm-as-8', conversacionId: 'asistente', autor: 'asistente', nombreAutor: NOMBRE_ASISTENTE, fecha: hoy('11:05'), tipo: 'texto', texto: R_MIS_BOLETOS.texto, datosAsistente: { boletos: R_MIS_BOLETOS.boletos, textoFinal: R_MIS_BOLETOS.textoFinal, acciones: R_MIS_BOLETOS.acciones } },
];

/** C30 · Sugerencias rápidas sobre la Barra de escritura. */
export const sugerenciasAsistente = ['Rifas de tecnología', 'Menos de $ 50.000', '¿Cómo se elige al ganador?', 'Mis boletos'];

/** C30 · Estado inicio: cuatro sugerencias grandes. */
export const sugerenciasInicio = [
  'Busca rifas por premio o presupuesto',
  '¿Cómo sé que una rifa es legal?',
  '¿Cómo van mis boletos?',
  '¿Cómo se elige al ganador?',
];

// ---------------------------------------------------------------------------
// C26 · Grupo. La especificación dice «24 miembros» y nombra solo a cuatro; aquí van esos cuatro.
// ---------------------------------------------------------------------------

export const grupos: Grupo[] = [
  {
    id: 'g-moteros-medellin',
    nombre: 'Moteros de Medellín',
    miembros: [
      { id: 'andres-m', alias: 'andres.m', admin: true },
      { id: 'laura-r', alias: 'laura.r', admin: true },
      { id: 'caro-g', alias: 'caro.g' },
      { id: 'juanpa-88', alias: 'juanpa.88' },
    ],
    rifas: [MOTO, 'iphone-17-pro'],
    compartidasPor: { [MOTO]: 'andres.m', 'iphone-17-pro': 'caro.g' },
    enlaceInvitacion: 'goclover.app/g/M3D4L', // marcador
    cantidadMiembros: 24,
    solicitudesPendientes: 1,
    soyAdmin: true,
  },
  // Grupos públicos de «Comunidad»: Laura todavía no está.
  { id: 'g-rodando-antioquia', nombre: 'Rodando Antioquia', descripcion: 'Salidas en moto los domingos.', miembros: [], cantidadMiembros: 86, rifas: [], enlaceInvitacion: 'goclover.app/g/R0DAN', publico: true, categoria: 'Motos', estado: 'fuera' },
  { id: 'g-viajeros-eje', nombre: 'Viajeros del Eje', descripcion: 'Planes y rutas por el Eje Cafetero.', miembros: [], cantidadMiembros: 41, rifas: [], enlaceInvitacion: 'goclover.app/g/V1AJE', publico: true, categoria: 'Viajes', estado: 'fuera' },
  { id: 'g-casa-nueva', nombre: 'Casa nueva', descripcion: 'Para quienes sueñan con estrenar.', miembros: [], cantidadMiembros: 19, rifas: [], enlaceInvitacion: 'goclover.app/g/C4SA9', publico: true, categoria: 'Hogar', estado: 'fuera' },
];

/** Quién sigue a Laura (C21: 6). */
export const seguidoresLaura = ['caro-g', 'andres-m', 'juanpa-88', 'dani-rz', 'mafe-t', 'sofi-v'];

/** Quién pide entrar a cada grupo que administra Laura. */
export const solicitudesGrupos: Record<string, string[]> = { 'g-moteros-medellin': ['nico-p'] };

/** Por qué se sugiere a cada persona en Comunidad: la rifa por la que van los dos. */
export const vanPorLoMismo: { id: string; rifaId: string }[] = [
  { id: 'juanpa-88', rifaId: MOTO },
  { id: 'dani-rz', rifaId: MOTO },
  { id: 'mafe-t', rifaId: 'iphone-17-pro' },
];

/** La solicitud de mensaje de dani.rz (tablero SolicitudMensaje). Vive aparte de la bandeja hasta que la acepte. */
export const solicitudesRecibidas: Conversacion[] = [
  {
    id: 'c-dani-rz',
    tipo: 'comprador',
    nombre: 'dani.rz',
    vistaPrevia: 'Hola, Laura. ¿También vas por la moto? Estoy armando un grupo para rodar.',
    fecha: '2026-11-30T08:12:00-05:00',
    noLeidos: 1,
    contraparteId: 'dani-rz',
    solicitud: 'recibida',
  },
];
export const mensajeSolicitud: Mensaje = {
  id: 'm-dani-1',
  conversacionId: 'c-dani-rz',
  autor: 'otro',
  nombreAutor: 'dani.rz',
  fecha: '2026-11-30T08:12:00-05:00',
  tipo: 'texto',
  texto: 'Hola, Laura. ¿También vas por la moto? Estoy armando un grupo para rodar.',
};

/** Motivos de un reporte (C29), los mismos códigos de la API. */
export const motivosReporte: MotivoReporte[] = [
  { codigo: 'pago_por_fuera', texto: 'Pide pagar por fuera de Clover' },
  { codigo: 'datos_contacto', texto: 'Pide datos personales o claves' },
  { codigo: 'suplantacion', texto: 'Se hace pasar por otra persona' },
  { codigo: 'estafa', texto: 'La rifa o el premio no son reales' },
  { codigo: 'acoso', texto: 'Acoso o insultos' },
  { codigo: 'sexual_violento', texto: 'Contenido sexual o violento' },
  { codigo: 'spam', texto: 'Es publicidad' },
  { codigo: 'menores', texto: 'Creo que es menor de edad' },
  { codigo: 'otro', texto: 'Otro motivo' },
];

/** Enlace (marcador) del grupo recién creado en C27. */
export const ENLACE_GRUPO_NUEVO = 'goclover.app/g/7KQ2M';

// ---------------------------------------------------------------------------
// C16 · Cuenta y soporte.
// ---------------------------------------------------------------------------

export const preferencias: PreferenciasNotificacion = {
  resultados: true,
  recordatorios: true,
  pasosPremio: true,
  mensajes: true,
  canales: true,
  novedades: true,
  correo: true,
};

export const reclamosCuenta: ReclamoCuenta[] = [
  {
    id: 'REC-2026-0031',
    tema: 'Consulta sobre la entrega de la nevera',
    estado: 'abierto',
    // C16 dice «Abierto el 01/12/2026», un día después de «hoy» en la historia; se copia tal cual.
    fecha: '2026-12-01T09:00:00-05:00', // hora supuesta
    respuestaAntesDe: '2026-12-19T23:59:00-05:00',
  },
  {
    id: 'REC-2026-0012',
    tema: 'No me llegó el correo con mi boleto',
    estado: 'cerrado',
    fecha: '2026-10-29T10:00:00-05:00', // fecha y hora supuestas
    cerradoEn: '2026-11-03T12:00:00-05:00', // hora supuesta
  },
];

/** Detalle y conversación de cada reclamo de soporte (C16). */
export const detallesReclamosCuenta: Record<string, { detalle: string; rifaId?: string; mensajes: MensajeReclamo[] }> = {
  'REC-2026-0031': {
    detalle: 'Quiero confirmar si la entrega de la nevera incluye la instalación y a qué hora llegan el 05/12/2026.',
    rifaId: 'nevera-samsung-400',
    mensajes: [
      {
        id: 'm-0031-1',
        autor: 'yo',
        fecha: '2026-12-01T09:00:00-05:00',
        texto: 'Quiero confirmar si la entrega de la nevera incluye la instalación y a qué hora llegan el 05/12/2026.',
      },
    ],
  },
  'REC-2026-0012': {
    detalle: 'Compré el boleto 0012 del televisor y no me llegó el correo con el boleto.',
    rifaId: 'televisor-55-4k',
    mensajes: [
      {
        id: 'm-0012-1',
        autor: 'yo',
        fecha: '2026-10-29T10:00:00-05:00',
        texto: 'Compré el boleto 0012 del televisor y no me llegó el correo con el boleto.',
      },
      {
        id: 'm-0012-2',
        autor: 'soporte',
        fecha: '2026-11-03T12:00:00-05:00',
        texto: 'Tu boleto está a tu nombre y lo ves en Boletos. Te reenviamos el correo. Cerramos el reclamo.',
      },
    ],
  },
};

// ---------------------------------------------------------------------------
// C30, C31 · Guion del asistente. Gana la primera regla cuyas claves aparezcan en la pregunta.
// Una clave son una o más palabras; todas deben aparecer (sin tildes ni mayúsculas, como prefijo
// de alguna palabra de la pregunta). Los puntos de miles se ignoran: «$ 50.000» se lee «50000».
// Reglas del asistente: nunca recomienda por suerte, nunca promete ganar, y reservar o pagar
// siempre piden confirmación explícita (el asistente solo propone; la persona toca el botón).
// ---------------------------------------------------------------------------

export interface ReglaAsistente {
  claves: string[];
  respuesta: RespuestaAsistente;
}

export const guionAsistente: ReglaAsistente[] = [
  {
    claves: ['no puedo parar', 'no puedo dejar', 'dejar de comprar', 'dejar de jugar', 'arriendo', 'recuperar', 'perdi plata', 'perdi dinero', 'desquitar'],
    respuesta: R_JUEGO_PROBLEMATICO,
  },
  {
    claves: ['por hoy no'],
    respuesta: { texto: 'Listo. Por hoy no te muestro rifas. Si cambias de idea, aquí estoy.' },
  },
  {
    claves: ['probabilidad', 'mas probable', 'mas opcion'],
    respuesta: R_PROBABILIDAD,
  },
  {
    claves: ['suerte', 'predec', 'adivin', 'cual va a ganar', 'numero va a ganar', 'gana seguro', 'asegur ganar'],
    respuesta: R_NO_HACE,
  },
  {
    claves: ['avisarme', 'avisame'],
    respuesta: {
      texto:
        'Listo. Te aviso cuando haya una rifa de motos en venta con boleto de menos de $ 50.000. Puedes cambiarlo en Cuenta y soporte.',
    },
  },
  {
    claves: ['al azar'],
    respuesta: R_RESERVAR_AZAR,
  },
  {
    claves: ['reserv', 'esta libre', 'quiero boleto', 'quiero el', 'comprar', 'elegir numeros'],
    respuesta: R_RESERVAR_0427,
  },
  {
    claves: ['pagar', 'pago', 'tarjeta'],
    respuesta: {
      texto:
        'Pagas en el formulario de la pasarela de pagos, después de reservar tus números. Yo no veo los datos de tu tarjeta y no pago por ti: el pago solo sale cuando tocas «Confirmar y pagar».',
    },
  },
  {
    claves: ['moto 50000', 'moto 60000', 'moto 70000'],
    respuesta: R_MOTO_SIN_RESULTADOS,
  },
  {
    claves: ['moto', 'hasta 100000'],
    respuesta: R_MOTO_PRESUPUESTO,
  },
  {
    claves: ['menos 50000'],
    respuesta: {
      texto:
        'Encontré 1 rifa en venta con boleto de menos de $ 50.000. Te la muestro porque está dentro de tu presupuesto.',
      rifas: ['lavadora-20kg'],
    },
  },
  {
    claves: ['tecnologia', 'portatil', 'celular', 'computador'],
    respuesta: {
      texto: 'Encontré 1 rifa de tecnología en venta. Te la muestro porque te interesa la tecnología.',
      rifas: ['portatil-14'],
    },
  },
  {
    claves: ['busca rifas', 'presupuesto', 'premio'],
    respuesta: {
      texto: 'Claro. Dime qué premio buscas o cuánto quieres pagar por boleto, por ejemplo: «Busco una moto con boletos de menos de $ 100.000».',
    },
  },
  {
    claves: ['garantia', 'legal', 'poliza', 'autoriza', 'confiar', 'es real', 'comprobante'],
    respuesta: R_GARANTIAS,
  },
  {
    claves: ['boleto', 'reclamar', 'nevera'],
    respuesta: R_MIS_BOLETOS,
  },
  {
    claves: ['como elige ganador', 'como sale ganador', 'ganador', 'sorteo'],
    respuesta: {
      texto:
        'El ganador sale de las últimas cifras del premio mayor de la lotería de cada rifa. En una rifa de 100 boletos cuentan las 2 últimas cifras; en una de 1.000, las 3 últimas. Ningún número sale más que otro.',
    },
  },
];

/** Respuesta cuando ninguna regla coincide. */
export const respuestaPorDefecto: RespuestaAsistente = {
  texto:
    'No sé responder eso todavía. Puedo ayudarte a buscar rifas, entender sus garantías y revisar tus boletos.',
  sugerencias: sugerenciasAsistente,
};
