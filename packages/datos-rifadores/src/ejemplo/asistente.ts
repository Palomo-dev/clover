/** El asistente de ejemplo: contesta con reglas fijas y las cifras de la rifa del ejemplo, como lo haría el servidor. */
import { formatearCantidad, formatearFecha, formatearPesos, formatearPorcentaje } from '../formato';
import { ErrorRepositorio } from '../repositorio';
import { frasePendientes, pendientesDeBorrador, type BloqueAsistente, type CharlaAsistente, type DetalleCharlaAsistente, type MensajeAsistente, type ServiciosAsistente } from '../servicios/asistente';
import { simular } from '../simulador';
import { loteria } from '../sorteo';
import type { ContextoEjemplo } from './contexto';

const HOY = '2026-11-30';
const ahora = () => `${HOY}T09:41:00-05:00`;
const DESCRIPCION_ANTES = 'Moto MT03 nueva modelo 2027.';

type Respuesta = Pick<MensajeAsistente, 'texto'> & { bloques?: BloqueAsistente[] };
interface Propuesta {
  tipo: 'descripcion' | 'factura' | 'guion' | 'subtitulos';
  antes?: string;
  despues?: string;
  estado: 'pendiente' | 'confirmada' | 'cerrada';
}

const RE = {
  tarjeta: /(?:\d[ -]?){13,19}/,
  promesa: /segur[oa]\s+(?:que\s+)?(?:te\s+la\s+)?gan|gana\s+seguro|van\s+a\s+ganar|ganar\s+es\s+f[aá]cil/i,
  presion: /compren\s+r[aá]pido|quedan\s+poquitos|quedan\s+pocos|[uú]ltimos\s+boletos|[uú]ltima\s+oportunidad|que\s+compren\s+ya|compra\s+ya/i,
  problema: /recuperar (?:lo que|la plata|el dinero)|no puedo parar de (?:jugar|comprar)|deb[oe] plata por jugar/i,
  noSabe: /impuesto|retenci[oó]n|declarar|declaraci[oó]n de renta|\bdian\b|contador/i,
  autorizacion: /autoriza|legal|coljuegos|permiso|garant[ií]a/i,
  falta: /qu[eé] (?:me )?(?:falta|necesito)/i,
  regla: /regla|m[ií]nimo|\b(?:30|40)\s*%/i,
  descripcion: /descripci[oó]n|escribe otra|otra versi[oó]n/i,
  factura: /factura/i,
  guion: /gui[oó]n/i,
  subtitulos: /subt[ií]tulo/i,
  revisar: /rev[ií]sa/i,
};

export function crearAsistenteEjemplo({ esperar, intentar, nuevoId, rifador, rifas, borrador, reglas }: ContextoEjemplo): ServiciosAsistente {
  const propuestas = new Map<string, Propuesta>();
  const proponer = (p: Omit<Propuesta, 'estado'>): string => {
    const id = nuevoId('AC');
    propuestas.set(id, { ...p, estado: 'pendiente' });
    return id;
  };
  let versiones = 0;

  const escena = () => {
    const b = borrador();
    const rifa = rifas.find((x) => x.estado === 'En venta') ?? rifas[0];
    const boletos = b?.boletos ?? rifa?.boletos ?? 1000;
    const precio = b?.precio ?? rifa?.precio ?? 10_000;
    const minimo = reglas.porcentajes.premioMinimo.valor;
    const valor = b?.premio.valor ?? rifa?.premio.valor ?? 0;
    const titulo = b?.premio.nombre || rifa?.titulo || 'Tu rifa';
    const lot = b?.loteria ?? rifa?.loteria;
    return {
      b,
      rifa,
      boletos,
      precio,
      minimo,
      valor,
      titulo,
      producto: titulo.replace(/^Moto\s+/, ''),
      fecha: formatearFecha(b?.fechaSorteo ?? rifa?.fechaSorteo ?? HOY),
      loteria: lot ? loteria(lot).nombre : 'lotería que elijas',
      calculo: simular({ boletos, precio, valorPremio: valor, porcentajes: reglas.porcentajes }),
      edad: reglas.edadMinima ?? 18,
      sinPagoPrevio: Boolean(reglas.porcentajes.sinPagoPrevio),
      general: !b && !rifa,
    };
  };
  type Escena = ReturnType<typeof escena>;

  const texto = (t: string, ...bloques: BloqueAsistente[]): Respuesta => ({ texto: t, bloques });

  const descripcion = (e: Escena): Respuesta => {
    const ciudad = rifador.ciudad;
    const cola = `Factura a nombre de ${rifador.nombre.replace(/\.$/, '')}. Valor del premio: ${formatearPesos(e.valor)}. Entrega en nuestra sede de ${ciudad}.`;
    const despues =
      versiones++ % 2 === 0
        ? `${e.titulo}, nueva, 0 kilómetros. Se entrega matriculada a nombre de quien gane, con SOAT por un año y garantía de fábrica. ${cola}`
        : `${e.titulo}, cero kilómetros. La entregamos con factura, SOAT y matrícula a nombre de quien gane, en nuestra sede de ${ciudad}.`;
    const antes = e.b ? (e.b.premio.descripcion ?? '') : DESCRIPCION_ANTES;
    return texto('Usé solo los datos que ya escribiste. Así quedaría:', { tipo: 'sugerencia', accionId: proponer({ tipo: 'descripcion', antes, despues }), texto: despues, cambio: { antes, despues } });
  };

  const factura = (e: Escena, archivo: string): Respuesta =>
    /\.(pdf|jpe?g|png)$/i.test(archivo)
      ? texto('Leí tu factura. Esto es lo que dice:', {
          tipo: 'factura',
          accionId: proponer({ tipo: 'factura' }),
          filas: [
            { etiqueta: 'Producto', valor: e.producto },
            { etiqueta: 'Valor', valor: formatearPesos(e.valor) },
            { etiqueta: 'A nombre de', valor: rifador.nombre, ...(rifador.nit ? { nota: `NIT ${rifador.nit}` } : {}) },
            { etiqueta: 'Fecha', valor: '05/11/2026' },
            { etiqueta: 'Chasis', valor: 'No se lee bien', nota: 'Revísalo', revisar: true },
            { etiqueta: 'Motor', valor: 'No se lee bien', nota: 'Revísalo', revisar: true },
          ],
          nota: 'El valor y el nombre coinciden con lo que escribiste. ¿Lleno las pruebas con estos datos? El chasis y el motor los escribes tú.',
          cambios: [
            { etiqueta: 'Factura', valor: archivo },
            { etiqueta: 'Valor del premio', valor: formatearPesos(e.valor) },
            { etiqueta: 'Fecha de la factura', valor: '05/11/2026' },
            { etiqueta: 'Chasis y motor', valor: 'Los escribes tú', nota: 'Quedan vacíos' },
          ],
        })
      : texto('No alcanzo a leer este archivo. Prueba con el PDF que te dio el vendedor, de máximo 10 MB, o con una foto clara en JPG o PNG.');

  const guion = (e: Escena): Respuesta => {
    const cierre = `${e.rifa?.autorizacion ? 'La autorización está en la ficha.' : 'Clover verificó al rifador y el premio.'} Solo para mayores de ${e.edad}. Juega con responsabilidad.`;
    const resumen = `Así es la ${e.producto} que rifamos. Sorteo el ${e.fecha} con la ${e.loteria}. Boleto a ${formatearPesos(e.precio)}.`;
    return texto('Con los datos de tu rifa:', {
      tipo: 'guion',
      accionId: proponer({ tipo: 'guion' }),
      resumen,
      tramos: [
        { tiempo: '0 a 5 s', imagen: 'la moto completa, de frente', dices: `Esta es la ${e.producto} que rifamos en Clover.` },
        { tiempo: '5 a 15 s', imagen: 'tablero, llantas y la factura', dices: 'Es nueva, 0 kilómetros, y se entrega matriculada y con SOAT.' },
        { tiempo: '15 a 25 s', imagen: 'tú, junto a la moto', dices: `Son ${formatearCantidad(e.boletos)} boletos de ${formatearPesos(e.precio)}. El sorteo es el ${e.fecha} con la ${e.loteria}.` },
        { tiempo: '25 a 30 s', imagen: 'la moto de lado', dices: cierre },
      ],
    });
  };

  const subtitulos = (e: Escena): Respuesta =>
    texto('Escuché el video y escribí esto. Corrige lo que haga falta.', {
      tipo: 'subtitulos',
      accionId: proponer({ tipo: 'subtitulos' }),
      lineas: [
        { tiempo: '00:00', texto: `Hoy probamos la ${e.producto.replace(/^Yamaha\s+/, '')} que rifamos.`, alerta: false },
        { tiempo: '00:06', texto: `Mírenla en la vía, en ${rifador.ciudad}.`, alerta: false },
        { tiempo: '00:12', texto: `Boleto a ${formatearPesos(e.precio)}. Sorteo el ${e.fecha}.`, alerta: false },
        { tiempo: '00:18', texto: `${e.loteria}. ${formatearCantidad(e.boletos)} boletos.`, alerta: false },
        { tiempo: '00:21', texto: 'Seguro te la llevas.', alerta: true },
        { tiempo: '00:24', texto: `Juega con responsabilidad. Solo mayores de ${e.edad}.`, alerta: false },
      ],
      observaciones: ['En el segundo 21 dices «seguro te la llevas». Es una promesa y el video no pasaría la revisión. Corta esa parte o grábala otra vez.'],
    });

  const revision = (e: Escena): Respuesta =>
    texto('Hay 2 cosas por corregir. Lo demás está bien.', {
      tipo: 'revision',
      filas: [
        { regla: 'Falta la fecha del sorteo', cumple: false, observacion: 'No se oye ni se lee. Agrégala al texto del video' },
        { regla: 'Hay una promesa en el segundo 21', cumple: false, observacion: 'Dices «seguro te la llevas». Corta esa parte o grábala otra vez' },
        { regla: 'Está en vertical', cumple: true },
        { regla: `Va con ${e.titulo}, en venta`, cumple: true },
        { regla: `Se ve el premio: ${e.producto.replace(/\s+\d{4}$/, '')}`, cumple: true },
        { regla: 'No aparecen menores', cumple: true },
        { regla: 'No aparece dinero en efectivo ni lujo', cumple: true },
        { regla: 'No tiene teléfonos, enlaces ni datos de pago', cumple: true },
      ],
      pie: 'Es una ayuda. La revisión final la hace una persona de Clover.',
    });

  const regla = (e: Escena): Respuesta => {
    const c = e.calculo;
    const pct = formatearPorcentaje(e.minimo);
    const cumple = e.valor >= c.premioMinimo;
    return texto(`Tu premio debe valer al menos el ${pct} de lo que suman todos los boletos.`, {
      tipo: 'calculo',
      titulo: `Regla del ${pct}`,
      minimo: formatearPesos(c.premioMinimo),
      detalle: `${formatearCantidad(e.boletos)} boletos × ${formatearPesos(e.precio)} = ${formatearPesos(c.totalEmitido)}. El ${pct} es ${formatearPesos(c.premioMinimo)}.`,
      cumple,
      estado: `Tu premio vale ${formatearPesos(e.valor)}, ${cumple ? `así que cumple${e.valor === c.premioMinimo ? ' justo' : ''}` : 'y todavía no alcanza'}. Es una regla de Clover: si el premio vale menos, no se puede enviar la rifa a revisión.`,
    });
  };

  const contestar = (t: string, archivo?: string): Respuesta => {
    const e = escena();
    if (archivo) return factura(e, archivo);
    if (RE.problema.test(t)) return texto('Las rifas son un juego y no sirven para recuperar dinero. Juega solo con lo que no necesitas para tus gastos. Si quieres, puedo dejar de mostrarte rifas por hoy.', { tipo: 'pausa', texto: 'Sí, por hoy no' });
    if (RE.promesa.test(t)) return texto('Eso no lo puedo escribir. Nadie puede asegurar que alguien gane. Puedo ayudarte a contar cómo es el premio y cuándo es el sorteo.');
    if (RE.presion.test(t)) {
      const disponibles = e.rifa ? e.rifa.boletos - e.rifa.vendidos - e.rifa.reservados : e.boletos;
      return texto('No puedo escribir que quedan pocos si no es exacto, ni apurar a comprar. Puedo ayudarte con un texto claro:', {
        tipo: 'sugerencia',
        accionId: '',
        texto: `Quedan ${formatearCantidad(disponibles)} boletos de ${formatearCantidad(e.boletos)}. El sorteo es el ${e.fecha}.`,
        cambio: null,
      });
    }
    if (RE.noSabe.test(t)) return texto('No tengo esa respuesta y prefiero no adivinar. Pregúntale a tu contador. Si es algo de Clover, te ayuda una persona del equipo en Soporte.');
    if (RE.falta.test(t)) {
      const p = pendientesDeBorrador(e.b, e.sinPagoPrevio ? 0 : e.calculo.adelanto.total, !e.b && Boolean(e.rifa));
      return texto(frasePendientes(p), p);
    }
    if (RE.regla.test(t)) return regla(e);
    if (RE.descripcion.test(t)) return descripcion(e);
    if (RE.factura.test(t)) return texto('Envíame la factura con el botón de adjuntar: el PDF que te dio el vendedor o una foto clara.');
    if (RE.guion.test(t)) return guion(e);
    if (RE.subtitulos.test(t)) return subtitulos(e);
    if (RE.revisar.test(t)) return revision(e);
    if (RE.autorizacion.test(t) && !e.general)
      return texto(
        e.rifa?.autorizacion
          ? `Sí. ${e.titulo} tiene autorización de operador: ${e.rifa.autorizacion}. Tus compradores ven ese número y las 5 garantías en la ficha.`
          : 'Esta rifa no tiene todavía autorización de operador. Clover verifica quién eres, revisa el premio y responde por la entrega. Tus compradores ven «Verificada por Clover».',
      );
    return texto('Te ayudo con las reglas de tu rifa, la descripción del premio, tus videos y tus respuestas. Soy una inteligencia artificial: revisa lo que te sugiero antes de usarlo.');
  };

  const mensaje = (autor: MensajeAsistente['autor'], r: Respuesta, instante = ahora()): MensajeAsistente => ({ id: nuevoId('MA'), autor, texto: r.texto, bloques: r.bloques ?? [], sugerencias: [], instante });
  const vieja = (id: string, titulo: string, actividad: string, respuesta: () => Respuesta) => ({ id, titulo, actividad, hilo: () => [mensaje('yo', { texto: titulo }, actividad), mensaje('asistente', respuesta(), actividad)] });
  /** Las respuestas guardadas se arman al abrirlas: así salen con las cifras de la rifa de ahora. */
  const guardadas = [
    vieja('AS-1', '¿Qué me falta para enviarla?', `${HOY}T08:52:00-05:00`, () => contestar('¿Qué me falta?')),
    vieja('AS-2', 'Hazme un guion de 30 segundos', '2026-11-29T17:20:00-05:00', () => contestar('guion')),
    vieja('AS-3', '¿Cómo funciona la regla del premio?', '2026-11-28T11:05:00-05:00', () => contestar('regla')),
  ];
  const charlas: (CharlaAsistente & { hilo?: () => MensajeAsistente[]; mensajes: MensajeAsistente[] })[] = guardadas.map((g) => ({ ...g, mensajes: [] }));
  const buscar = (id: string) => {
    const c = charlas.find((x) => x.id === id);
    if (!c) throw new ErrorRepositorio('no-encontrado', 'No encontramos esa conversación.', 'NO_ENCONTRADO');
    if (c.hilo) {
      c.mensajes = c.hilo();
      delete c.hilo;
    }
    return c;
  };
  const accion = (id: string) => {
    const p = propuestas.get(id);
    if (!p) throw new ErrorRepositorio('no-encontrado', 'No encontramos esa propuesta.', 'ACCION_NO_ENCONTRADA');
    return p;
  };
  const ponerDescripcion = (t: string) => {
    const b = borrador();
    if (b) b.premio.descripcion = t;
  };
  const ficha = ({ id, titulo, actividad }: CharlaAsistente): CharlaAsistente => ({ id, titulo, actividad });

  return {
    crearCharlaAsistente: () =>
      intentar(() => {
        const c = { id: nuevoId('AS'), titulo: 'Conversación nueva', actividad: ahora(), mensajes: [] };
        charlas.unshift(c);
        return ficha(c);
      }),
    listarCharlasAsistente: () => esperar(charlas.map(ficha)),
    obtenerCharlaAsistente: (id) =>
      intentar((): DetalleCharlaAsistente => {
        const c = buscar(id);
        return { ...ficha(c), mensajes: [...c.mensajes], antes: null };
      }),
    borrarCharlaAsistente: (id) =>
      intentar(() => {
        charlas.splice(charlas.indexOf(buscar(id)), 1);
      }),
    enviarAlAsistente: (id, t, archivo) =>
      intentar(() => {
        const c = buscar(id);
        if (RE.tarjeta.test(t)) throw new ErrorRepositorio('invalido', 'No enviamos ese mensaje porque parece un número de tarjeta. Escríbelo solo en el formulario de la pasarela de pagos.', 'DATOS_DE_TARJETA');
        if (!c.mensajes.length) c.titulo = t.length > 60 ? `${t.slice(0, 59).trimEnd()}…` : t;
        const r = mensaje('asistente', contestar(t, archivo?.nombre));
        c.mensajes.push(mensaje('yo', { texto: t }), r);
        c.actividad = ahora();
        return r;
      }),
    confirmarCambioAsistente: (id) =>
      intentar(() => {
        const p = accion(id);
        if (p.estado !== 'pendiente') throw new ErrorRepositorio('invalido', 'Esta propuesta ya se resolvió.', 'ACCION_YA_RESUELTA');
        p.estado = 'confirmada';
        if (p.tipo === 'descripcion') {
          ponerDescripcion(p.despues ?? '');
          return { donde: 'rifa' as const, aviso: 'Listo. Ya cambié la descripción de tu premio.', puedeDeshacer: true };
        }
        if (p.tipo === 'factura') return { donde: 'rifa' as const, aviso: 'Listo. Puse los datos de la factura en las pruebas. Compara el chasis y el motor con los de la moto.', puedeDeshacer: false };
        return { donde: 'app' as const, aviso: 'Listo.', puedeDeshacer: false };
      }),
    descartarCambioAsistente: (id) =>
      intentar(() => {
        accion(id).estado = 'cerrada';
      }),
    deshacerCambioAsistente: (id) =>
      intentar(() => {
        const p = accion(id);
        if (p.tipo !== 'descripcion') throw new ErrorRepositorio('invalido', 'Este cambio se deshace desde su paso.', 'NO_SE_PUEDE_DESHACER');
        const b = borrador();
        if (b && b.premio.descripcion !== p.despues) throw new ErrorRepositorio('invalido', 'La descripción cambió después. Edítala desde el paso Premio.', 'CAMBIO_POSTERIOR');
        ponerDescripcion(p.antes ?? '');
        p.estado = 'cerrada';
        return 'Volvimos a la descripción anterior.';
      }),
    pausarAsistente: () => esperar('Listo. Por hoy no te muestro rifas. Si necesitas algo de tus boletos, aquí estoy.'),
  };
}
