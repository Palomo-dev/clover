/**
 * Recorrido completo CONTRA UNA BASE PROPIA: crea cuentas, reserva, paga, escribe, crea grupos y reporta.
 * Omitido por defecto. Nunca apuntarlo a la base compartida:
 *
 *   CLOVER_API_RECORRIDO=1 CLOVER_API_URL=http://127.0.0.1:8012 npx vitest run src/api/recorrido.test.ts
 *
 * Usa las rifas de `scripts.sembrar`: RF-00188 (combo), RF-00185 (compra mínima de 5) y RF-00187 (solo Cali).
 */
import { describe, expect, it } from 'vitest';
import type { ErrorDatos } from '../repositorio';
import type { DatosJugador } from '../tipos';
import { lugarDe, soloMunicipio } from '../logica/registro';
import { crearRepositorioApi, type RepositorioApi } from './index';

const ACTIVO = process.env.CLOVER_API_RECORRIDO === '1';
const BASE = (process.env.CLOVER_API_URL ?? 'http://127.0.0.1:8012').replace(/\/+$/, '');
const CORRIDA = Date.now().toString(36);
const decir = (...x: unknown[]) => console.warn('[recorrido]', ...x.map((y) => (typeof y === 'string' ? y : JSON.stringify(y))));

async function codigoDelBuzon(destino: string): Promise<string> {
  const r = await fetch(`${BASE}/ensayo/buzon?destino=${encodeURIComponent(destino)}`);
  const buzon = (await r.json()) as { cuerpo: string; creado_en: string }[];
  const ultimo = [...buzon].sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en))[0];
  return /\b(\d{6})\b/.exec(ultimo?.cuerpo ?? '')?.[1] ?? '';
}

async function entrar(correo: string): Promise<{ repo: RepositorioApi; existe: boolean }> {
  const repo = crearRepositorioApi({ baseUrl: BASE, intervaloPagoMs: 300 });
  await repo.enviarCodigo(correo);
  const { existe } = await repo.verificarCodigo(correo, await codigoDelBuzon(correo));
  return { repo, existe };
}

/** Cuenta nueva con sus datos y el registro del jugador. */
async function personaNueva(nombre: string): Promise<{ repo: RepositorioApi; id: string; alias: string }> {
  const correo = `recorrido.${nombre}.${CORRIDA}@ejemplo.com`;
  const { repo, existe } = await entrar(correo);
  expect(existe).toBe(false);
  const documento = String(1_000_000_000 + Math.floor(Math.random() * 8_999_999_999)).slice(0, 10);
  await repo.registrar({ contacto: correo, nombre, apellido: 'Recorrido', tipoDocumento: 'CC', documento, mayorDeEdad: true, aceptaTerminos: true });
  expect(await repo.estadoRegistro()).toMatchObject({ completo: false });
  const [medellin] = await repo.buscarMunicipios('Medellín');
  if (!medellin) throw new Error('Sin municipios');
  const datos: DatosJugador = {
    tipoIdentificacion: 'CC',
    numeroIdentificacion: documento,
    primerNombre: nombre,
    primerApellido: 'Recorrido',
    genero: 'otro',
    fechaNacimiento: '1990-05-05',
    lugarNacimiento: lugarDe(medellin),
    fechaExpedicion: '2010-05-05',
    lugarExpedicion: lugarDe(medellin),
    correo,
    celular: `310${Math.floor(1_000_000 + Math.random() * 8_999_999)}`,
    municipio: soloMunicipio(medellin),
    direccion: '',
    autorizaDatos: true,
  };
  expect(await repo.guardarDatosJugador(datos)).toMatchObject({ completo: true });
  const alias = `r.${nombre}.${CORRIDA}`.slice(0, 20);
  const yo = await repo.actualizarCuenta({ alias });
  return { repo, id: yo.id, alias: yo.alias };
}

/** Qué respondió, para dejarlo en la salida sin cortar el recorrido. */
const razon = (e: unknown): unknown => [(e as ErrorDatos).codigo, (e as ErrorDatos).message, (e as ErrorDatos).detalle];

const falla = async (p: Promise<unknown>): Promise<ErrorDatos> => {
  try {
    await p;
  } catch (e) {
    return e as ErrorDatos;
  }
  throw new Error('Debía fallar');
};

describe.skipIf(!ACTIVO)('recorrido completo contra una base propia', () => {
  it('registro, combo, pago aprobado y rechazado, boleto, sello, verificador y PDF', async () => {
    const { repo, id } = await personaNueva('ana');
    decir('cuenta', await repo.cuenta());
    expect(id).toMatch(/^US-\d+$/);

    const combos = await repo.rifas({ combos: true });
    decir('combos', combos.map((r) => [r.id, r.esCombo, r.premios?.length, r.lugar?.texto, r.puedeComprarAqui, r.garantias, r.nivel]));
    const { rifa, rifador } = await repo.rifa('RF-00188');
    expect(rifa.esCombo).toBe(true);
    expect(rifa.premios).toHaveLength(3);
    decir('combo', rifa.premios, rifa.quienGanaTexto, rifa.garantias);

    const numeros = await repo.alAzar(rifa.id, 2);
    const reserva = await repo.reservar(rifa.id, numeros);
    expect(Date.parse(reserva.vence) - Date.parse(reserva.creadaEn)).toBe(600_000);
    const rechazado = await repo.pagar(reserva.id, 'pse', { simularRechazo: true });
    decir('rechazado', rechazado);
    expect(rechazado.estado).toBe('rechazado');
    const otra = await repo.reservar(rifa.id, await repo.alAzar(rifa.id, 100)).catch((e: unknown) => e as ErrorDatos);
    decir('100 boletos', 'numeros' in otra ? otra.numeros.length : [otra.codigo, otra.message, otra.detalle]);
    if ('numeros' in otra) {
      expect(otra.numeros).toHaveLength(100);
      await repo.liberarReserva(otra.id);
    }
    const segunda = await repo.reservar(rifa.id, await repo.alAzar(rifa.id, 2));
    const pago = await repo.pagar(segunda.id, 'pse');
    decir('aprobado', pago);
    expect(pago.estado).toBe('aprobado');

    const boletos = await repo.boletos();
    expect(boletos).toHaveLength(2);
    const b = boletos[0];
    if (!b) throw new Error('sin boletos');
    const detalle = await repo.boleto(b.boleto.id);
    decir('boleto', detalle.boleto, detalle.linea);
    decir('sello', await repo.selloBoleto(b.boleto.id));
    const v = await repo.verificarBoleto(b.boleto.codigo);
    decir('verificador', v);
    expect(v.valido).toBe(true);
    expect(await repo.verificarBoleto('CLV-0000-XXXX')).toMatchObject({ valido: false });

    for (const d of [...(await repo.documentos({ boletoId: b.boleto.id })), ...(await repo.documentos({ rifaId: rifa.id }))]) {
      const a = await repo.descargar(d.ruta).catch((e: unknown) => e as ErrorDatos);
      decir('documento', d, 'contenido' in a ? [a.nombre, a.tipo, a.contenido.size] : [a.codigo, a.message, a.detalle]);
    }
    const sinSesion = crearRepositorioApi({ baseUrl: BASE });
    expect((await falla(sinSesion.descargar(`/boletos/${b.boleto.id}/comprobante.pdf`))).codigo).toBe('sin_sesion');
    decir('sorteo', await repo.sorteo(rifa.id));
    decir('rifador', rifador, await repo.rifador(rifa.rifadorId));
  }, 90_000);

  it('compra mínima y lugar de venta', async () => {
    const { repo } = await personaNueva('leo');
    const { rifa } = await repo.rifa('RF-00185');
    expect(rifa.compraMinima).toBe(5);
    const e = await falla(repo.reservar(rifa.id, await repo.alAzar(rifa.id, 2)));
    decir('mínimo', e.codigo, e.message);
    expect(e.codigo).toBe('compra_minima');
    const lugar = await repo.rifa('RF-00187');
    decir('lugar', lugar.rifa.lugar, lugar.rifa.puedeComprarAqui);
    expect(lugar.rifa.puedeComprarAqui).toBe(false);
    const f = await falla(repo.reservar('RF-00187', await repo.alAzar('RF-00187', 1)));
    decir('fuera', f.codigo, f.message);
    expect(f.codigo).toBe('fuera_de_lugar');
    expect((await repo.rifas()).some((r) => r.id === 'RF-00187')).toBe(false);
    expect((await repo.rifas({ todas: true })).some((r) => r.id === 'RF-00187')).toBe(true);
    expect((await repo.rifas({ municipio: '76001' })).some((r) => r.id === 'RF-00187')).toBe(true);
  }, 60_000);

  it('sello comprobado, PDF verificado, reporte de archivo, soporte, foto de perfil y sorteo en vivo', async () => {
    const { repo, id } = await personaNueva('sol');
    const reserva = await repo.reservar('RF-00188', await repo.alAzar('RF-00188', 1));
    const pago = await repo.pagar(reserva.id, 'nequi');
    if (pago.estado !== 'aprobado' || !pago.boletos[0]) throw new Error('No se aprobó el pago');
    const boleto = pago.boletos[0];
    // El sello lo pone un trabajo de fondo: se espera hasta que esté.
    let sello = await repo.selloBoleto(boleto.id);
    for (let i = 0; i < 40 && sello.estado !== 'sellado'; i += 1) {
      await new Promise((r) => setTimeout(r, 3000));
      sello = await repo.selloBoleto(boleto.id);
    }
    decir('sello', sello);
    decir('comprobar', await repo.comprobarSello(boleto.codigo).catch(razon));
    decir('prueba del sello', (await repo.descargar(`/boletos/${boleto.id}/prueba-sello.pdf`).catch(razon)));
    const pdf = await repo.descargar(`/boletos/${boleto.id}/comprobante.pdf`);
    decir('verificar el PDF', await repo.verificarBoletoPdf(pdf.contenido).catch(razon));
    decir('verificar otro archivo', await repo.verificarBoletoPdf(new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' })).catch(razon));
    decir('reporte de archivo', await repo.reportarArchivo({ codigo: boleto.codigo, hashArchivo: 'a'.repeat(64), diferencias: [], nota: 'Me lo vendieron por chat.' }).catch(razon));
    const foto = new Blob([PNG], { type: 'image/png' });
    const { id: caso } = await repo.abrirReclamo('Pagos', 'Me cobraron y no veo el boleto.', 'RF-00188', [foto]);
    await repo.escribirEnReclamo(caso, 'Ya apareció, gracias.');
    decir('reclamo', await repo.reclamoCuenta(caso));
    decir('reclamo cerrado', (await repo.cerrarReclamo(caso)).estado);
    await repo.actualizarCuenta({ ciudad: 'Cali', foto });
    const conFoto = await repo.perfilComprador(id);
    decir('foto de perfil', conFoto.foto);
    expect(conFoto.foto).toBeTruthy();
    await repo.actualizarCuenta({ foto: null });
    expect((await repo.perfilComprador(id)).foto).toBeUndefined();
    for (const rifa of (process.env.CLOVER_API_ALEATORIAS ?? '').split(',').filter(Boolean)) {
      decir(`sorteo ${rifa}`, await repo.sorteo(rifa).catch(razon));
      decir(`página ${rifa}`, await repo.paginaPublicaSorteo(rifa).catch(razon));
    }
  }, 240_000);

  it('comunidad, mensajes, grupos, preguntas, reportes y asistente', async () => {
    const [ana, luz] = [await personaNueva('eva'), await personaNueva('luz')];
    // Descubrir y rifador
    const videos = await ana.repo.descubrir();
    decir('descubrir', videos.length, videos[0]);
    const primero = videos[0];
    if (primero) {
      await ana.repo.guardarRifa(primero.rifa.id, true);
      expect((await ana.repo.descubrir()).find((x) => x.rifa.id === primero.rifa.id && x.video.id === primero.video.id)?.guardada).toBe(true);
      const r = primero.rifador.id;
      await ana.repo.seguir(r, true);
      const lista = await ana.repo.rifasDeRifador(r);
      decir('rifador', await ana.repo.rifador(r), lista.activas.map((x) => [x.id, x.loteria, x.puedeComprarAqui]), lista.pasadas, await ana.repo.videosDeRifador(r), await ana.repo.entregasDeRifador(r));
    }
    // Seguir, amistades y perfiles
    await ana.repo.seguir(luz.id, true);
    await luz.repo.seguir(ana.id, true);
    expect((await ana.repo.amigos()).map((p) => p.id)).toContain(luz.id);
    expect((await ana.repo.seguidos()).map((p) => p.id)).toContain(luz.id);
    expect((await ana.repo.seguidores()).map((p) => p.id)).toContain(luz.id);
    const privacidad = await luz.repo.privacidad();
    decir('privacidad', privacidad);
    expect(privacidad).toMatchObject({ mostrarCiudad: false, mostrarGrupos: false, mostrarRifas: false });
    expect((await ana.repo.perfilComprador(luz.id)).ciudad).toBeUndefined();
    await luz.repo.guardarPrivacidad({ ...privacidad, mostrarCiudad: true, mostrarGrupos: true, mostrarRifas: true });
    expect(await luz.repo.privacidad()).toMatchObject({ mostrarCiudad: true, mostrarGrupos: true, mostrarRifas: true });
    decir('perfil', await ana.repo.perfilComprador(luz.alias), await ana.repo.perfilComprador(ana.id));
    decir('comunidad', await ana.repo.comunidad(), await ana.repo.buscarEnComunidad(luz.alias));
    // Mensajes
    const m = await ana.repo.enviarMensaje(`nueva-${luz.id}`, 'Hola, ¿vas por la moto? Escríbeme al 3001234567');
    decir('mensaje', m);
    const bandeja = await luz.repo.conversaciones();
    decir('bandeja', bandeja);
    const chat = bandeja.find((c) => c.contraparteId === ana.id);
    if (!chat) throw new Error('No llegó el mensaje');
    decir('hilo', await luz.repo.mensajes(chat.id));
    await luz.repo.enviarMensaje(chat.id, 'Sí, claro');
    expect((await ana.repo.mensajes(chat.id)).map((x) => x.autor)).toEqual(['yo', 'otro']);
    await ana.repo.ajustarConversacion(chat.id, { silenciada: true });
    expect((await ana.repo.conversacion(chat.id)).silenciada).toBe(true);
    // Desconocido: su primer mensaje es solicitud
    const beto = await personaNueva('beto');
    const s = await falla(beto.repo.enviarMensaje(`nueva-${luz.id}`, 'Hola')).catch(() => null);
    decir('desconocido', s ? [s.codigo, s.message, s.detalle] : 'enviado', await luz.repo.solicitudesMensajes());
    const [solicitud] = await luz.repo.solicitudesMensajes();
    if (solicitud) await luz.repo.responderSolicitudMensaje(solicitud.id, true);
    // Una foto y una rifa en el chat: la otra persona baja la foto con su sesión.
    await ana.repo.enviarMensaje(chat.id, '', { fotos: [new Blob([PNG], { type: 'image/png' })] });
    await ana.repo.enviarMensaje(chat.id, '', { rifaId: 'RF-00188' });
    const adjuntos = (await luz.repo.mensajes(chat.id)).slice(-2);
    decir('foto y rifa', adjuntos);
    const ruta = adjuntos.find((x) => x.fotos)?.fotos?.[0];
    if (!ruta) throw new Error('No llegó la foto');
    expect((await luz.repo.descargar(ruta)).contenido.size).toBeGreaterThan(50);
    expect(adjuntos.some((x) => x.rifaId === 'RF-00188')).toBe(true);
    // Grupos
    const grupo = await ana.repo.crearGrupo(`Grupo ${CORRIDA}`, [luz.id], { descripcion: 'De prueba', publico: true, categoria: 'motos' });
    decir('grupo', grupo);
    expect(grupo).toMatchObject({ estado: 'miembro', soyAdmin: true });
    const enlace = grupo.enlaceInvitacion.split('/').pop() ?? '';
    decir('enlace', await beto.repo.grupoPorEnlace(enlace));
    const pedido = await beto.repo.unirseAGrupo(grupo.id, enlace);
    decir('visto por quien no es miembro', pedido);
    expect(pedido).toMatchObject({ estado: 'solicitado', miembros: [] });
    expect((await ana.repo.solicitudesGrupo(grupo.id)).map((p) => p.id)).toEqual([beto.id]);
    await ana.repo.responderSolicitudGrupo(grupo.id, beto.id, true);
    expect((await luz.repo.invitacionesGrupos()).map((g) => g.id)).toContain(grupo.id);
    await luz.repo.unirseAGrupo(grupo.id);
    expect((await ana.repo.grupo(grupo.id)).miembros).toHaveLength(3);
    await ana.repo.compartirRifaEnGrupo(grupo.id, 'RF-00188');
    decir('grupo con rifa', await beto.repo.grupo(grupo.id), await beto.repo.mensajes(grupo.id));
    await ana.repo.quitarMiembro(grupo.id, beto.id);
    await luz.repo.salirDeGrupo(grupo.id);
    expect((await ana.repo.grupo(grupo.id)).miembros).toHaveLength(1);
    // Preguntas y reportes
    decir('pregunta', await ana.repo.preguntar('RF-00188', '¿Los tres premios se entregan el mismo día?'));
    decir('preguntas', await ana.repo.preguntas('RF-00188'));
    decir('motivos', await ana.repo.motivosReporte('conversacion'));
    decir('reporte', await luz.repo.reportar({ objeto: 'conversacion', objetoId: chat.id, motivo: 'Es publicidad', evidencia: [new Blob([PNG], { type: 'image/png' })] }));
    await luz.repo.bloquear(beto.id);
    expect((await luz.repo.privacidad()).bloqueados.map((b) => b.id)).toEqual([beto.id]);
    await luz.repo.desbloquear(beto.id);
    // Asistente
    for (const t of ['¿Qué rifas de motos hay?', '¿Cómo se elige al ganador?', 'Mis boletos', 'Quiero el 0427 en RF-00188']) decir('asistente', t, await ana.repo.preguntarAsistente(t));
    decir('hilo del asistente', (await ana.repo.mensajes('asistente')).slice(-2));
    // Recordar el sorteo: se activa, se lee y se quita.
    expect((await ana.repo.recordarSorteo('RF-00188', true)).activo).toBe(true);
    expect((await ana.repo.recordarSorteo('RF-00188', false)).activo).toBe(false);
    await ana.repo.guardarNotificaciones({ ...(await ana.repo.cuenta()).notificaciones, canales: false, correo: true });
    expect((await ana.repo.cuenta()).notificaciones).toMatchObject({ canales: false, correo: true });
    await ana.repo.guardarIntereses(['Motos', 'Tecnología']);
    expect((await ana.repo.sesion())?.intereses).toEqual(['Motos', 'Tecnología']);
  }, 120_000);
});

/** Llamada directa, para hacer de panel y de rifador: el paquete solo es de compradores. */
async function directo(metodo: string, ruta: string, token: string | null, cuerpo?: unknown): Promise<Record<string, unknown>> {
  const r = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}),
  });
  const x = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(`${metodo} ${ruta} → ${r.status} ${JSON.stringify(x)}`);
  return x;
}

async function tokenDe(correo: string, app: string): Promise<string> {
  await directo('POST', '/acceso/codigos', null, { canal: 'correo', destino: correo });
  const s = await directo('POST', '/acceso/sesiones', null, { canal: 'correo', destino: correo, codigo: await codigoDelBuzon(correo), app });
  return String(s.token);
}

const ADMIN = 'daniel.cardenas@clover.example';

/**
 * Mueve el reloj de la API: se corre aparte (`CLOVER_API_SORTEO=1`) y solo contra una base propia. Una vez sorteada
 * RF-00188 hay que volver a sembrar para repetirlo.
 */
describe.skipIf(process.env.CLOVER_API_SORTEO !== '1')('sorteo y entrega de un combo', () => {
  it('sorteo con número aleatorio: antes, en vivo, resultado y grabación', async () => {
    const repo = crearRepositorioApi({ baseUrl: BASE });
    const mover = async (cuerpo: object) => directo('PUT', '/ensayo/reloj', await tokenDe(ADMIN, 'panel'), cuerpo);
    const mirar = async (cuando: string) => {
      const [s, p] = [await repo.sorteo('RF-00231'), await repo.paginaPublicaSorteo('RF-00231')];
      decir(cuando, { momento: s.momento, estado: s.estado, transmision: s.transmision, resultado: s.resultado, pagina: p.momento });
      return s;
    };
    try {
      const antes = await mirar('antes');
      const hora = Date.parse(antes.horaAutorizada ?? '');
      // El equipo lo arma antes de la hora, con dos personas; el número lo pide solo.
      await mover({ adelantar_hasta: new Date(hora - 30 * 60_000).toISOString() });
      for (const [paso, quien] of [['armado', 'julian.torres'], ['confirmacion', 'valentina.ortiz']] as const)
        await directo('POST', `/admin/transparencia/sorteos/RF-00231/${paso}`, await tokenDe(`${quien}@clover.example`, 'panel')).catch((e: unknown) => decir(paso, String(e)));
      await mirar('armado');
      await mover({ adelantar_hasta: new Date(hora + 20_000).toISOString() });
      for (let i = 0; i < 16; i += 1) {
        await new Promise((r) => setTimeout(r, 15_000));
        if ((await mirar(`en vivo ${i}`)).resultado) break;
      }
      await directo('POST', '/admin/transparencia/transmisiones/RF-00231/fin', await tokenDe('julian.torres@clover.example', 'panel'));
      const final = await mirar('terminado');
      expect(['resultado', 'sin_vender']).toContain(final.momento);
      expect(final.numeroAleatorio?.ultimasCifras).toBe(final.resultado?.numero);
      expect(final.transmision?.grabacion?.duracionSegundos).toBeGreaterThan(0);
      decir('resultado', await repo.resultado('RF-00231').catch(razon));
    } finally {
      await mover({ reiniciar: true });
    }
  }, 400_000);

  it('reserva vencida, sorteo con ganador, los tres premios y sus documentos', async () => {
    const { repo } = await personaNueva('gil');
    const admin = await tokenDe(ADMIN, 'panel');
    const reloj = (cuerpo: object) => directo('PUT', '/ensayo/reloj', admin, cuerpo);
    try {
      const { rifa } = await repo.rifa('RF-00188');
      const vencida = await repo.reservar(rifa.id, await repo.alAzar(rifa.id, 1));
      await reloj({ adelantar_hasta: new Date(Date.parse(vencida.vence) + 60_000).toISOString() });
      decir('reserva vencida', await repo.reserva(vencida.id).catch((e: unknown) => String(e)));
      decir('pagar una vencida', await repo.pagar(vencida.id, 'pse').catch((e: unknown) => [(e as ErrorDatos).codigo, (e as ErrorDatos).message]));
      expect((await repo.buscarNumero(rifa.id, vencida.numeros[0] ?? '')).estado).toBe('disponible');

      const reserva = await repo.reservar(rifa.id, await repo.alAzar(rifa.id, 1));
      const pago = await repo.pagar(reserva.id, 'pse');
      if (pago.estado !== 'aprobado' || !pago.boletos[0]) throw new Error('No se aprobó el pago');
      const boleto = pago.boletos[0];
      decir('boleto', boleto);

      await reloj({ adelantar_hasta: new Date(Date.parse(rifa.fechaSorteo) + 3_600_000).toISOString() });
      decir('cierre de ventas', await repo.reservar(rifa.id, await repo.alAzar(rifa.id, 1).catch(() => ['0001'])).catch((e: unknown) => [(e as ErrorDatos).codigo, (e as ErrorDatos).message]));
      decir('sin resultado todavía', await repo.resultado(rifa.id).catch((e: unknown) => [(e as ErrorDatos).codigo, (e as ErrorDatos).message]));

      // Cierre, dos fuentes y confirmación: tres personas distintas del panel.
      const panel = await tokenDe(ADMIN, 'panel');
      const fuentes = [await tokenDe('julian.torres@clover.example', 'panel'), await tokenDe('valentina.ortiz@clover.example', 'panel')];
      const cierre = await directo('POST', `/admin/rifas/${rifa.id}/cierre-ventas`, fuentes[0] ?? '');
      const sorteoId = String(cierre.sorteo_id ?? (cierre.sorteo as { id?: string } | undefined)?.id);
      for (const [n, token] of fuentes.entries())
        await directo('POST', `/admin/sorteos/${sorteoId}/capturas`, token, {
          fuente: n + 1,
          nombre_fuente: n === 0 ? 'Sitio oficial de la Lotería de Medellín' : 'Boletín impreso de resultados',
          numero_premio_mayor: boleto.numero.padStart(4, '0'),
          serie: '117',
          evidencia_ref: `captura-${n + 1}.png`,
        });
      await directo('POST', `/admin/sorteos/${sorteoId}/confirmacion`, panel);

      // Las sesiones duran 30 días: tras el salto del reloj se vuelve a ingresar.
      const correo = `recorrido.gil.${CORRIDA}@ejemplo.com`;
      await repo.enviarCodigo(correo);
      await repo.verificarCodigo(correo, await codigoDelBuzon(correo));
      decir('resultado', await repo.resultado(rifa.id));
      const ganador = await repo.boleto(boleto.id);
      decir('boleto ganador', ganador.boleto, ganador.linea);
      expect(ganador.boleto.estado).toBe('ganador');
      decir('sorteo', await repo.sorteo(rifa.id));
      decir('premios', await repo.premios());
      const primero = await repo.reclamo(boleto.id);
      decir('reclamo', primero);
      expect(primero.combo?.total).toBe(3);

      const foto = () => new Blob([PNG], { type: 'image/png' });
      decir('identidad', await repo.enviarVerificacion(boleto.id, { cedula: [foto(), foto()], selfie: foto() }, { biometriaAutorizada: true }).catch((e: unknown) => [(e as ErrorDatos).codigo, (e as ErrorDatos).message, (e as ErrorDatos).detalle]));
      await directo('POST', `/admin/entregas/${rifa.id}/verificacion/decision`, panel, { decision: 'aprobar' }).catch((e: unknown) => decir('decisión', String(e)));
      const rifador = await tokenDe('ventas@electrohogarcali.example', 'rifadores');
      const dia = new Date(Date.parse(rifa.fechaSorteo) + 5 * 86_400_000).toISOString().slice(0, 10);
      for (const premio of primero.combo?.premios ?? []) {
        const de = { premioId: premio.id };
        await directo('POST', `/rifador/rifas/${rifa.id}/entrega/propuesta?premio=${premio.id}`, rifador, { fecha: dia, franja: '09:00-12:00', lugar: 'Calle 5 # 10-20, Cali', quien_entrega: 'Marta Ruiz', telefono: '3001112233' });
        decir('propuesta', (await repo.reclamo(boleto.id, de)).entrega);
        const aceptada = await repo.aceptarEntrega(boleto.id, 'Calle 5 # 10-20, Cali', de);
        expect(aceptada).toMatchObject({ premioId: premio.id, entrega: { acordada: true } });
      }
      // El panel cierra a los 15 minutos sin actividad: con el salto del reloj hay que volver a ingresar.
      await directo('PUT', '/ensayo/reloj', await tokenDe(ADMIN, 'panel'), { adelantar_hasta: `${dia}T15:00:00-05:00` });
      const codigo = (await repo.pedirCodigoEntrega(boleto.id)).codigoEntrega?.codigo ?? '';
      expect(codigo).toMatch(/^\w{4}-\w{4}$/);
      const otraVez = await tokenDe('ventas@electrohogarcali.example', 'rifadores');
      for (const premio of primero.combo?.premios ?? []) {
        const de = { premioId: premio.id };
        await directo('POST', `/rifador/rifas/${rifa.id}/entrega/acta?premio=${premio.id}`, otraVez, { codigo_verificacion: codigo, declaracion_rifador_aceptada: true, cedula_vista_en_persona: true, lugar: 'Cali', serial: `S-${premio.orden}`, foto_premio_ref: 'prueba', firma_entrega_ref: 'prueba', firma_recibe_ref: 'prueba' }).catch((e: unknown) => decir('acta del rifador', String(e)));
        for (const cual of ['acta', 'declaracion']) {
          const a = await repo.descargar(`/premios/${boleto.id}/${cual}.pdf?premio=${premio.id}`);
          decir(cual, a.nombre, a.contenido.size);
        }
        decir('declaración', await repo.subirDeclaracion(boleto.id, new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' }), de).catch((e: unknown) => [(e as ErrorDatos).codigo, (e as ErrorDatos).message, (e as ErrorDatos).detalle]));
        decir('recibido', await repo.confirmarRecibido(boleto.id, de).catch((e: unknown) => [(e as ErrorDatos).codigo, (e as ErrorDatos).message, (e as ErrorDatos).detalle]));
      }
      const final = await repo.reclamo(boleto.id);
      decir('final', final);
      expect(final.combo?.entregados).toBe(3);
      decir('premios al final', await repo.premios());
      decir('entregas del rifador', await repo.entregasDeRifador(rifa.rifadorId));
      decir('acta del resultado', (await repo.descargar(`/rifas/${rifa.id}/acta-resultado.pdf`)).nombre);
    } finally {
      await tokenDe(ADMIN, 'panel').then((t) => directo('PUT', '/ensayo/reloj', t, { reiniciar: true }));
    }
  }, 540_000);
});

/** PNG de 1 × 1. */
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
