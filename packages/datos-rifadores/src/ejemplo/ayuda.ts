import type { SeccionAyuda } from '../servicios/ayuda';

/** Lo que responde hoy el servidor (`GET /ayuda/preguntas`), para ver la pantalla sin él. */
export const PREGUNTAS: SeccionAyuda[] = [
  {
    titulo: 'Crear tu rifa',
    preguntas: [
      { clave: 'requisitos', pregunta: '¿Qué necesito para rifar?', respuesta: 'Tener 18 años o más, verificar tu identidad y registrar una cuenta bancaria a tu nombre. Si rifas como empresa, también el certificado de Cámara de Comercio.' },
      { clave: 'premio', pregunta: '¿Qué puedo rifar?', respuesta: 'Un premio nuevo, con factura a tu nombre. Si es una vivienda, con sus papeles al día. Nunca plata ni cosas usadas.' },
      { clave: 'valor', pregunta: '¿Cuánto debe valer el premio?', respuesta: 'Al menos el 30 % de lo que suman todos los boletos.' },
      { clave: 'varios_premios', pregunta: '¿Puedo rifar varios premios?', respuesta: 'Sí, de 2 a 5 en la misma rifa. Una sola persona los gana todos.' },
      { clave: 'fecha', pregunta: '¿Cuándo puede ser el sorteo?', respuesta: 'A más de 30 días de hoy.' },
      { clave: 'cuantas', pregunta: '¿Cuántas rifas puedo hacer?', respuesta: 'Hasta 2 rifas al mes.' },
    ],
  },
  {
    titulo: 'Tu plata',
    preguntas: [
      { clave: 'cobro', pregunta: '¿Cuánto cobra Clover?', respuesta: 'La comisión de Clover es el 8 % de lo que vendas y la pasarela de pagos cobra el 2,9 %. No pagas nada por adelantado: se descuenta cuando te pagamos.' },
      { clave: 'pago', pregunta: '¿Cuándo me pagan?', respuesta: 'Cuando quien ganó recibe el premio y Clover valida el acta de entrega. Desde ahí, hasta 3 días hábiles.' },
    ],
  },
  {
    titulo: 'Sorteo y entrega',
    preguntas: [
      { clave: 'sin_vender_todo', pregunta: '¿Qué pasa si no vendo todos los boletos?', respuesta: 'El sorteo se hace igual, el día que anunciaste.' },
      { clave: 'no_vendido', pregunta: '¿Y si sale un número sin vender?', respuesta: 'Se sortea de nuevo entre los boletos vendidos, con el siguiente sorteo de la misma lotería.' },
      { clave: 'entrega', pregunta: '¿Cuánto tiempo tengo para entregar?', respuesta: 'Hasta 30 días desde que quien ganó lo reclama. Si es una vivienda, 90 días.' },
    ],
  },
  {
    titulo: 'Tu cuenta',
    preguntas: [
      { clave: 'verificacion', pregunta: '¿Cuánto tarda la verificación?', respuesta: 'Hasta 2 días hábiles. Te avisamos apenas esté.' },
      { clave: 'certificado', pregunta: '¿Cómo renuevo el certificado de mi empresa?', respuesta: 'En Historial, Documentos, abre el certificado y sube el nuevo. Mientras lo revisamos sigue vigente el anterior.' },
    ],
  },
];
