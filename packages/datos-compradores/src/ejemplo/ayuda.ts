import type { SeccionAyuda } from '../ayuda';

/** Lo que responde hoy el servidor (`GET /ayuda/preguntas`), para ver la pantalla sin él. */
export const PREGUNTAS: SeccionAyuda[] = [
  {
    titulo: 'Comprar',
    preguntas: [
      { clave: 'comprar', pregunta: '¿Cómo compro un boleto?', respuesta: 'Eliges la rifa y tus números, y pagas en Clover con PSE, tarjeta, Nequi o Daviplata. Apartamos tus números 10 minutos mientras pagas. Apenas se aprueba el pago, el boleto queda a tu nombre en Mis boletos.' },
      { clave: 'cedula', pregunta: '¿Por qué me piden la cédula?', respuesta: 'Para comprar hay que tener 18 años o más, y cada boleto va a nombre de una persona. Así sabemos a quién entregarle el premio. Las fotos que tomas al registrarte se borran cuando confirmas tus datos o, a más tardar, en 30 minutos.' },
      { clave: 'cuantos', pregunta: '¿Cuántos boletos puedo comprar?', respuesta: 'Hasta 100 en cada compra. Algunas rifas piden un mínimo: lo ves en su ficha.' },
      { clave: 'hasta_cuando', pregunta: '¿Hasta cuándo puedo comprar?', respuesta: 'Hasta las 23:00 del día hábil anterior al sorteo.' },
      { clave: 'pago_fallido', pregunta: '¿Qué pasa si mi pago falla?', respuesta: 'No se hace la compra y puedes intentar de nuevo. Si ves un cobro en tu cuenta, abre un reclamo y lo revisamos.' },
      { clave: 'pasar_boleto', pregunta: '¿Puedo pasarle mi boleto a otra persona?', respuesta: 'No. Cada boleto es de quien lo compró: no se revende ni se cambia de nombre.' },
    ],
  },
  {
    titulo: 'El sorteo',
    preguntas: [
      { clave: 'ganador', pregunta: '¿Cómo se elige al ganador?', respuesta: 'La ficha de cada rifa dice con qué sorteo se elige. En la página del sorteo ves el resultado y cómo se calculó el número ganador.' },
      { clave: 'probabilidad', pregunta: '¿Hay números con más posibilidades?', respuesta: 'No. Todos los números tienen la misma probabilidad.' },
      { clave: 'no_vendido', pregunta: '¿Y si sale un número que nadie compró?', respuesta: 'Se sortea de nuevo entre los boletos vendidos, con el siguiente sorteo de la misma lotería.' },
    ],
  },
  {
    titulo: 'El premio',
    preguntas: [
      { clave: 'reclamar', pregunta: '¿Cuánto tiempo tengo para reclamar?', respuesta: '12 meses desde el día del sorteo. Lo reclamas desde tu boleto.' },
      { clave: 'entrega', pregunta: '¿Cuándo me lo entregan?', respuesta: 'A más tardar 30 días después de que lo reclames. Si es una vivienda, 90 días, por los trámites.' },
      { clave: 'no_entregan', pregunta: '¿Y si no me lo entregan?', respuesta: 'Abre un reclamo desde tu cuenta y lo revisa una persona de Clover. Quien rifa no recibe su plata mientras no recibas tu premio.' },
    ],
  },
  {
    titulo: 'Confianza',
    preguntas: [
      { clave: 'garantias', pregunta: '¿Qué garantías tiene una rifa?', respuesta: 'Las garantías son de cada rifa y están en su ficha, con su comprobante. En todas, el equipo de Clover revisa al rifador y el premio antes de publicarla. No todas tienen autorización de operador, póliza y derechos pagados: la ficha dice cuáles tiene y cuáles no.' },
      { clave: 'verificar', pregunta: '¿Cómo sé que un boleto es de verdad?', respuesta: 'Escanea su código QR o escribe su código en Verificar un boleto.' },
      { clave: 'limites', pregunta: '¿Cómo controlo lo que gasto?', respuesta: 'En Tu control puedes ponerte un límite, tomar una pausa o cerrarte la compra por más tiempo.' },
    ],
  },
];
