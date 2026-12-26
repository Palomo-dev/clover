import { describe, expect, it } from 'vitest';
import { errorDe } from '../api/prueba-servidor';
import { armarParaTi } from '../gustos';
import { grupoDeAviso } from '../avisos';
import { buscarPaises, idiomaDelDispositivo, PAISES_DEL_MUNDO } from '../internacional';
import { agruparRegalos, celularLegible, etapaRegalo, limpiarDatosRegalo, sumarDias, validarDatosRegalo, validarNoLlego } from '../regalos';
import { REGALOS_POR_ESTADO } from './cuenta-comunidad';
import { crearRepositorioEjemplo } from './repositorio';

const HOY = new Date('2026-11-30T10:50:00-05:00');
const nuevo = (o = {}) => crearRepositorioEjemplo({ ahora: () => HOY, ...o });

describe('regalos · lógica', () => {
  it('cada código de ejemplo da su pantalla', () => {
    const etapas = Object.fromEntries(REGALOS_POR_ESTADO().map((r) => [r.id, etapaRegalo(r, HOY)]));
    expect(etapas).toEqual({
      'RG-ELIGIENDO': 'eligiendo',
      'RG-GANASTE': 'ganaste',
      'RG-PRODUCTO': 'ganaste',
      'RG-DINERO': 'ganaste',
      'RG-FALTA': 'falta',
      'RG-ESPERA': 'espera',
      'RG-TARDE': 'tarde',
      'RG-REVISION': 'revision',
      'RG-PERSONA': 'persona',
      'RG-VENCIO': 'vencio',
      'RG-CANCELADO': 'cancelado',
      'RG-NO-SALISTE': 'no_saliste',
    });
  });

  it('un reclamo pasa a una persona a los 2 días', () => {
    const r = REGALOS_POR_ESTADO().find((x) => x.id === 'RG-REVISION')!;
    expect(etapaRegalo(r, new Date('2026-12-01T19:39:00-05:00'))).toBe('revision');
    expect(etapaRegalo(r, new Date('2026-12-01T19:41:00-05:00'))).toBe('persona');
  });

  it('suma días en hora de Colombia', () => {
    expect(sumarDias('2026-11-30T23:30:00-05:00', 2)).toBe('2026-12-02T23:30:00-05:00');
  });

  it('valida los datos con las reglas del servidor', () => {
    expect(validarDatosRegalo('dinero', { medio: 'nequi', numero: '310482', titular: 'Laura Restrepo' })).toEqual({ numero: 'Son 10 números. Te faltan 4.' });
    expect(validarDatosRegalo('dinero', { medio: 'nequi', numero: '310 482 119', titular: 'Laura Restrepo' }).numero).toBe('Son 10 números. Te falta 1.');
    expect(validarDatosRegalo('dinero', { medio: 'cuenta', numero: '123', titular: 'Laura Restrepo' })).toEqual({
      banco: 'Elige el banco.',
      tipoCuenta: 'Elige ahorros o corriente.',
      numero: 'Revisa el número de la cuenta.',
      documento: 'Escribe el número de documento del titular. El banco lo pide.',
    });
    expect(limpiarDatosRegalo('dinero', { medio: 'cuenta', banco: 'Banco Uno', tipoCuenta: 'ahorros', numero: '000-123456', documento: '1.000.000-1', titular: 'Laura R.' })).toMatchObject({ numero: '000123456', documento: '10000001' });
    expect(validarDatosRegalo('bono', { correo: 'laura@ejemplo' }).correo).toBeDefined();
    expect(validarDatosRegalo('producto', { direccion: 'Calle 10 # 43-21', ciudad: 'Medellín' })).toEqual({});
    expect(limpiarDatosRegalo('dinero', { medio: 'llave', llave: ' @laura ', numero: '1', titular: 'Laura  R. ' })).toEqual({ medio: 'llave', llave: '@laura', titular: 'Laura R.' });
    expect(celularLegible('3104821190')).toBe('310 482 1190');
  });

  it('«Otra cosa» pide contarlo', () => {
    expect(validarNoLlego(null, '')).toBe('Elige qué pasó.');
    expect(validarNoLlego('otra', 'corto')).toMatch(/10 letras/);
    expect(validarNoLlego('no_veo', '')).toBeNull();
    expect(validarNoLlego('no_veo', 'x'.repeat(201))).toMatch(/200/);
  });
});

describe('regalos · ejemplo', () => {
  it('trae uno por responder, dos que vienen y dos que ya pasaron', async () => {
    const { pendientes, pronto, anteriores } = agruparRegalos(await nuevo().regalos(), HOY);
    expect(pendientes.map((r) => etapaRegalo(r, HOY))).toEqual(['llego']);
    expect(pronto.map((r) => r.que)).toEqual(['2 bonos de $ 100.000', '1 casco integral']);
    expect(anteriores.map((r) => etapaRegalo(r, HOY))).toEqual(['no_saliste', 'recibido']);
  });

  it('del regalo que salió a recibido', async () => {
    const repo = nuevo();
    expect((await errorDe(repo.dejarDatosRegalo('RG-GANASTE', { correo: 'mal' }))).detalle).toEqual({ campo: 'correo' });
    const conDatos = await repo.dejarDatosRegalo('RG-GANASTE', { correo: 'laura@ejemplo.com' });
    expect(conDatos.mio).toMatchObject({ estado: 'por_entregar', entregarHasta: '2026-12-03T23:59:00-05:00' });
    const recibido = await repo.confirmarRegalo('RG-00142-02', { mostrar: true });
    expect(recibido.mio).toMatchObject({ estado: 'cumplido', datosSeBorranEn: '2026-12-30T10:50:00-05:00' });
    expect((await errorDe(repo.confirmarRegalo('RG-00142-02'))).codigo).toBe('paso_no_disponible');
  });

  it('«No me ha llegado» lo deja en revisión', async () => {
    const r = await nuevo().avisarRegaloNoLlego('RG-00142-02', { motivo: 'no_veo' });
    expect(etapaRegalo(r, HOY)).toBe('revision');
  });

  it('la prueba es pública y solo existe cuando la lista se cerró', async () => {
    const repo = nuevo({ sesionIniciada: false });
    expect((await repo.pruebaRegalo('RG-00142-02')).pasos).toHaveLength(3);
    expect((await errorDe(repo.pruebaRegalo('RG-00142-04'))).codigo).toBe('paso_no_disponible');
    expect((await errorDe(repo.regalos())).codigo).toBe('sin_sesion');
    expect(await repo.regalosDeRifa('moto-yamaha-mt03')).toEqual([]);
  });
});

describe('gustos · ejemplo', () => {
  it('apagar «Aprender» deja solo lo elegido y volver a encenderlo lo recupera', async () => {
    const repo = nuevo();
    expect((await repo.gustos()).categorias.map((c) => [c.nombre, c.nivel])).toEqual([['Motos', 'mucho'], ['Viajes', 'bastante'], ['Tecnología', 'algo'], ['Hogar', 'poco']]);
    const pausado = await repo.guardarGustos({ aprender: false });
    expect(pausado.categorias.map((c) => c.nombre).sort()).toEqual(['Hogar', 'Motos', 'Tecnología']);
    expect((await repo.guardarGustos({ aprender: true })).categorias).toHaveLength(4);
  });

  it('borrar no toca lo elegido', async () => {
    const g = await nuevo().borrarGustos();
    expect(g.hayAprendido).toBe(false);
    expect(g.categorias.every((c) => c.elegida)).toBe(true);
  });

  it('«No me interesa» saca el video de Descubrir y se deshace', async () => {
    const repo = nuevo();
    const antes = (await repo.descubrir()).map((x) => x.video.id);
    const r = await repo.noMeInteresa('v-mt03-cerca', [{ motivo: 'video' }]);
    expect((await repo.descubrir()).map((x) => x.video.id)).toEqual(antes.filter((x) => x !== 'v-mt03-cerca'));
    await repo.deshacerNoInteresa(r.deshacer!);
    expect((await repo.descubrir()).map((x) => x.video.id)).toEqual(antes);
  });

  it('en un combo, cada premio tiene su razón', async () => {
    const repo = nuevo({ rifasNuevas: true });
    const combo = (await repo.descubrir()).find((x) => x.rifa.esCombo);
    if (!combo) return;
    expect((await repo.porQueVideo(combo.video.id)).premios?.length).toBeGreaterThan(1);
  });

  it('«Para ti» no repite rifas ni saca lo que pidió no ver', async () => {
    const repo = nuevo();
    await repo.ajustarGusto('motos', { ajuste: 'nunca' });
    const [descubrir, cercanas, recientes, gustos] = await Promise.all([repo.descubrir(), repo.rifas({ orden: 'sorteo_cercano' }), repo.rifas({ orden: 'recientes' }), repo.gustos()]);
    const p = armarParaTi({ descubrir, cercanas, recientes, gustos });
    const ids = [p.destacada?.id, ...p.cierran.map((r) => r.id), ...p.nuevas.map((n) => n.rifa.id)].filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('moto-yamaha-mt03');
    const sin = armarParaTi({ descubrir, cercanas, recientes, gustos: { ...gustos, mostrar: { cierranPronto: false, nuevas: false, distinto: false } } });
    expect([sin.cierran, sin.nuevas]).toEqual([[], []]);
  });
});

describe('avisos, idioma y país · ejemplo', () => {
  it('leer uno y leer todos', async () => {
    const repo = nuevo();
    expect(await repo.avisosNoLeidos()).toBe(4);
    expect(await repo.leerAviso('av-1')).toBe(3);
    expect(await repo.leerTodosLosAvisos()).toBe(0);
    expect((await repo.avisos({ soloNoLeidos: true })).avisos).toEqual([]);
  });

  it('agrupa por día de Colombia', () => {
    expect(grupoDeAviso('2026-11-30T00:10:00-05:00', HOY)).toBe('hoy');
    expect(grupoDeAviso('2026-11-29T23:50:00-05:00', HOY)).toBe('ayer');
    expect(grupoDeAviso('2026-11-28T23:50:00-05:00', HOY)).toBe('antes');
  });

  it('un país sin abrir no se guarda; el idioma sí', async () => {
    const repo = nuevo();
    expect((await errorDe(repo.guardarRegion({ pais: 'MX' }))).codigo).toBe('no_disponible');
    expect(await repo.guardarRegion({ idioma: 'en' })).toEqual({ idioma: 'en', pais: 'CO' });
    await expect(repo.avisarmeDePais('MX')).resolves.toBeUndefined();
  });

  it('busca países sin tildes', async () => {
    const conocidos = await nuevo().paises();
    expect(buscarPaises('mex', conocidos).map((p) => p.codigo)).toEqual(['MX']);
    expect(buscarPaises('ESPAÑA', conocidos)[0]?.codigo).toBe('ES');
    expect(buscarPaises('', conocidos)[0]?.codigo).toBe('CO');
    expect(buscarPaises('zzz', conocidos)).toEqual([]);
    expect(new Set(PAISES_DEL_MUNDO.map((p) => p.codigo)).size).toBe(PAISES_DEL_MUNDO.length);
    expect(idiomaDelDispositivo(['fr-FR', 'pt-BR'])).toBe('pt');
  });
});

describe('comunidad · ejemplo', () => {
  it('amigos son los que se siguen los dos', async () => {
    const repo = nuevo();
    expect((await repo.amigos()).map((p) => p.nombre)).toEqual(['caro.g', 'andres.m']);
    expect(await repo.seguidores()).toHaveLength(6);
    await repo.seguir('dani-rz', true);
    expect((await repo.amigos()).map((p) => p.nombre)).toContain('dani.rz');
    expect((await repo.comunidad()).personas.map((p) => p.nombre)).not.toContain('dani.rz');
  });

  it('una solicitud recibida entra a la bandeja solo si se acepta', async () => {
    const repo = nuevo();
    expect((await repo.conversaciones()).some((c) => c.id === 'c-dani-rz')).toBe(false);
    expect((await repo.mensajes('c-dani-rz'))).toHaveLength(1);
    await repo.responderSolicitudMensaje('c-dani-rz', true);
    expect(await repo.solicitudesMensajes()).toEqual([]);
    expect((await repo.conversaciones()).some((c) => c.id === 'c-dani-rz')).toBe(true);
  });

  it('escribirle a quien no te sigue crea una solicitud', async () => {
    const repo = nuevo();
    const m = await repo.enviarMensaje('nueva-nico-p', 'Hola, ¿vas por la moto?');
    expect(await repo.conversacion(m.conversacionId)).toMatchObject({ solicitud: 'enviada', noPuedeEscribir: 'Espera a que nico.p acepte tu solicitud.' });
    const amigo = await repo.enviarMensaje('nueva-caro-g', 'Hola');
    expect((await repo.conversacion(amigo.conversacionId)).solicitud).toBeUndefined();
  });

  it('quien administra acepta a quien pide entrar', async () => {
    const repo = nuevo();
    expect((await repo.solicitudesGrupo('g-moteros-medellin')).map((p) => p.nombre)).toEqual(['nico.p']);
    await repo.responderSolicitudGrupo('g-moteros-medellin', 'nico-p', true);
    expect((await repo.grupo('g-moteros-medellin')).miembros.map((m) => m.id)).toContain('nico-p');
    expect((await errorDe(repo.responderSolicitudGrupo('g-moteros-medellin', 'nico-p', true))).codigo).toBe('no_encontrado');
  });
});
