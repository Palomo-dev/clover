import { describe, expect, it } from 'vitest';
import { etapaRegalo } from '../regalos';
import { errorApi, errorDe, repoDePrueba } from './prueba-servidor';

const MIO = {
  estado: 'enviado',
  elegido_en: '2026-11-27T18:00:00-05:00',
  datos_hasta: '2026-12-04T23:59:59-05:00',
  entregar_hasta: '2026-11-30T23:59:59-05:00',
  enviado_en: '2026-11-30T09:24:00-05:00',
  cerrado_en: null,
  que: '1 bono de $ 100.000',
  datos: { correo: 'laura@ejemplo.com' },
  datos_pide: ['correo'],
  datos_se_borran_en: null,
  prueba: { archivo_ref: 'ARC-1', subida_en: '2026-11-30T09:24:00-05:00', estado: 'coincide', coincide: true, chequeos: [{ codigo: 'valor', texto: 'El valor es el prometido', cumplido: true }], motivo: null },
  reclamo: null,
  respuesta_de_clover: null,
  acciones: { dejar_datos: false, confirmar: true, no_llego: true },
  seguridad: 'Con esto basta.',
};
const REGALO = {
  codigo: 'RG-00142-02',
  nombre: 'Regalo del viernes',
  tipo: 'bono',
  que: '2 bonos de $ 100.000',
  descripcion: 'Bono',
  foto_ref: null,
  valor: 100000,
  cantidad: 2,
  bono_vence: '2027-05-27',
  estado: 'entregando',
  elegir_en: '2026-11-27T18:00:00-05:00',
  lista_cerrada_en: '2026-11-27T17:59:00-05:00',
  elegidos_en: '2026-11-27T18:00:20-05:00',
  prueba: '/regalos/RG-00142-02/prueba',
  rifa: { codigo: 'RF-00142', premio: 'Moto Yamaha MT-03 2027' },
  rifador: 'Motos del Valle S.A.S.',
  participan: 398,
  participas: true,
  tu_puesto: 87,
  cancelado: false,
  te_salio: MIO,
};
const VIDEO = {
  codigo: 'VD-1',
  titulo: 'La MT-03',
  rifa: { codigo: 'RF-00142', nombre_premio: 'Moto', categoria: 'motos', categoria_grupo: 'motos' },
  rifador: { codigo: 'US-1', nombre_publico: 'Motos del Valle S.A.S.', verificado: true },
};
const GUSTOS = {
  aprender: true,
  categorias: [{ codigo: 'motos', nombre: 'Motos', nivel: 'mucho', nivel_texto: 'Mucho', motivo: 'Viste 14 videos hasta el final', elegida: true, ajuste: 'mas' }],
  agregar: [{ codigo: 'viajes', nombre: 'Viajes' }],
  mostrar: { cierran_pronto: true, nuevas: false, distinto: true },
  usamos: ['a'],
  no_usamos: ['b'],
  hay_aprendido: true,
};

describe('API · regalos', () => {
  it('lee la lista y no ofrece abrir la imagen', async () => {
    const { repo } = repoDePrueba({ 'GET /regalos': { cuerpo: { regalos: [REGALO] } } });
    const [r] = await repo.regalos();
    expect(r).toMatchObject({ id: 'RG-00142-02', participan: 398, miPuesto: 87, conPrueba: true, rifa: { id: 'RF-00142' } });
    expect(r?.mio).toMatchObject({ datos: { correo: 'laura@ejemplo.com' }, prueba: { conArchivo: false }, puede: { noLlego: true } });
    expect(etapaRegalo(r!, new Date('2026-11-30T10:50:00-05:00'))).toBe('llego');
  });

  it('manda solo los datos del tipo y pone el error en su campo', async () => {
    const ok = repoDePrueba({ 'PUT /regalos/RG-1/datos': { cuerpo: { ...REGALO, te_salio: { ...MIO, estado: 'por_entregar' } } } });
    await ok.repo.dejarDatosRegalo('RG-1', { medio: 'cuenta', banco: 'Bancolombia', tipoCuenta: 'ahorros', numero: '123 456 789', documento: '52.000.000', titular: 'Laura Restrepo' });
    expect(ok.llamadas[0]?.cuerpo).toEqual({ autoriza: true, medio: 'cuenta', banco: 'Bancolombia', tipo_cuenta: 'ahorros', numero: '123456789', documento: '52000000', titular: 'Laura Restrepo' });

    const mal = repoDePrueba({ 'PUT /regalos/RG-1/datos': { estado: 422, cuerpo: errorApi('REGALO_DATOS', 'Esa cuenta es de quien hace la rifa. Escribe una cuenta tuya.', { campo: 'tipo_cuenta' }) } });
    const e = await errorDe(mal.repo.dejarDatosRegalo('RG-1', { correo: 'laura@ejemplo.com' }));
    expect(e.codigo).toBe('datos_invalidos');
    expect(e.detalle).toMatchObject({ campo: 'tipoCuenta' });

    const tarde = repoDePrueba({ 'PUT /regalos/RG-1/datos': { estado: 409, cuerpo: errorApi('REGALO_DATOS_VENCIDOS', 'Pasó el plazo.') } });
    expect((await errorDe(tarde.repo.dejarDatosRegalo('RG-1', { correo: 'laura@ejemplo.com' }))).codigo).toBe('paso_no_disponible');
  });

  it('confirma y avisa que no llegó', async () => {
    const { repo, llamadas } = repoDePrueba({ 'POST /regalos/RG-1/confirmacion': { cuerpo: REGALO }, 'POST /regalos/RG-1/no-llego': { cuerpo: REGALO } });
    await repo.confirmarRegalo('RG-1', { mensaje: '  Gracias ', mostrar: true });
    await repo.avisarRegaloNoLlego('RG-1', { motivo: 'otra', detalle: 'El bono ya estaba usado' });
    expect(llamadas.map((l) => l.cuerpo)).toEqual([{ mensaje: 'Gracias', mostrar: true }, { motivo: 'otra', detalle: 'El bono ya estaba usado' }]);
  });

  it('los de una rifa: sin boleto llega vacía; otra falla sí se dice', async () => {
    const { repo } = repoDePrueba({ 'GET /rifas/RF-1/regalos': { cuerpo: { regalos: [] } }, 'GET /rifas/RF-00142/regalos': { cuerpo: { regalos: [REGALO] } } });
    expect(await repo.regalosDeRifa('RF-1')).toEqual([]);
    expect(await repo.regalosDeRifa('RF-00142')).toHaveLength(1);
    const falla = repoDePrueba({ 'GET /rifas/RF-1/regalos': { estado: 500, cuerpo: errorApi('ERROR', 'Falla') } });
    await expect(falla.repo.regalosDeRifa('RF-1')).rejects.toBeDefined();
  });

  it('usa los plazos, el archivo y quién lo tiene, como lo dice el servidor', async () => {
    const mio = {
      ...MIO,
      estado: 'en_revision',
      ganador_id: 'g-1',
      plazos: { dejar_datos: null, entrega: null, confirmar: '2026-12-09T09:00:00-05:00', arreglo: '2026-12-03T09:00:00-05:00' },
      lo_ve_clover: { desde: '2026-12-03T09:00:00-05:00', responde_antes_de: '2026-12-05T09:00:00-05:00' },
      informacion_quedan: 2,
      prueba: { ...MIO.prueba, archivo: { url: '/regalos/RG-1/ganadores/g-1/archivo?que=prueba', tipo_contenido: 'image/png', es_imagen: true } },
      reclamo: { motivo: 'no_veo', motivo_texto: 'No veo el bono', cuando: '2026-12-01T09:00:00-05:00', informacion: [{ id: 'i-1', texto: 'Miré otra vez', archivo_ref: 'ARC-9', cuando: '2026-12-02T09:00:00-05:00' }] },
      acciones: { dejar_datos: false, confirmar: true, no_llego: false, agregar_informacion: true },
    };
    const { repo } = repoDePrueba({ 'GET /regalos/RG-00142-02': { cuerpo: { ...REGALO, avisame: { pedido: true, disponible: false }, te_salio: mio } } });
    const r = await repo.regalo('RG-00142-02');
    expect(r.avisame).toEqual({ pedido: true, disponible: false });
    expect(r.mio).toMatchObject({
      confirmarHasta: '2026-12-09T09:00:00-05:00',
      loVeClover: { respondeAntesDe: '2026-12-05T09:00:00-05:00' },
      informacionQuedan: 2,
      prueba: { conArchivo: true, archivo: { ruta: '/regalos/RG-1/ganadores/g-1/archivo?que=prueba', esImagen: true } },
      reclamo: { informacion: [{ texto: 'Miré otra vez', foto: '/regalos/RG-00142-02/ganadores/g-1/archivo?que=reclamo&informacion=i-1' }] },
      puede: { agregarInformacion: true },
    });
    // Aunque por las fechas todavía lo tendría el rifador, manda lo que dice el servidor.
    expect(etapaRegalo(r, new Date('2026-12-01T10:00:00-05:00'))).toBe('persona');
    expect(etapaRegalo({ ...r, mio: { ...r.mio!, loVeClover: null } }, new Date('2026-12-20T10:00:00-05:00'))).toBe('revision');
  });

  it('pide y quita el aviso, y agrega información', async () => {
    const { repo, llamadas } = repoDePrueba({ 'PUT /regalos/RG-1/aviso': { cuerpo: REGALO }, 'DELETE /regalos/RG-1/aviso': { cuerpo: REGALO }, 'POST /regalos/RG-1/informacion': { cuerpo: REGALO } });
    await repo.avisarmeRegalo('RG-1', true);
    await repo.avisarmeRegalo('RG-1', false);
    await repo.agregarInformacionRegalo('RG-1', { texto: ' Sigue sin llegar ', archivo: 'ARC-7' });
    expect(llamadas.map((l) => l.metodo)).toEqual(['PUT', 'DELETE', 'POST']);
    expect(llamadas[2]?.cuerpo).toEqual({ texto: 'Sigue sin llegar', archivo_ref: 'ARC-7' });
    expect((await errorDe(repo.agregarInformacionRegalo('RG-1', { texto: '  ' }))).codigo).toBe('datos_invalidos');
    const tarde = repoDePrueba({ 'PUT /regalos/RG-1/aviso': { estado: 409, cuerpo: errorApi('REGALO_AVISO_TARDE', 'Este regalo ya no está por elegir.') } });
    expect((await errorDe(tarde.repo.avisarmeRegalo('RG-1', true))).codigo).toBe('paso_no_disponible');
  });

  it('la prueba dice cómo repetir la cuenta, en orden', async () => {
    const cuerpo = { codigo: 'RG-1', nombre: 'Bono', numero_aleatorio: '7', huella_lista: 'ab', como_repetir: { version: 'x', formula: 'SHA-256(…)', explicado: ['Descarga la lista.', 'Abre la ronda 5 del faro público.'] } };
    const conPasos = repoDePrueba({ 'GET /regalos/RG-1/prueba': { cuerpo } }, { sinSesion: true });
    expect((await conPasos.repo.pruebaRegalo('RG-1')).comoRepetir).toBe('Descarga la lista. Abre la ronda 5 del faro público.');
    const sinPasos = repoDePrueba({ 'GET /regalos/RG-1/prueba': { cuerpo: { ...cuerpo, como_repetir: { version: 'x' } } } }, { sinSesion: true });
    expect((await sinPasos.repo.pruebaRegalo('RG-1')).comoRepetir).toBeUndefined();
  });

  it('la prueba sin elegir', async () => {
    const { repo } = repoDePrueba({ 'GET /regalos/RG-1/prueba': { estado: 409, cuerpo: errorApi('REGALO_SIN_ELEGIR', 'La lista todavía no se ha cerrado.') } }, { sinSesion: true });
    expect((await errorDe(repo.pruebaRegalo('RG-1'))).codigo).toBe('paso_no_disponible');
  });
});

describe('API · gustos y «No me interesa»', () => {
  const rutas = {
    'GET /videos/VD-1': { cuerpo: VIDEO },
    'GET /videos/VD-1/por-que': { cuerpo: { codigo: 'VD-1', razones: ['Porque te gustan los premios para trabajar', 'Porque te gustan las motos', 'Sigues a Motos del Valle'], detalles: { 'Porque te gustan los premios para trabajar': 'Viste 6 videos así hasta el final' }, regla: 'El rifador no pagó para salir aquí.', puede_ajustar: true } },
    'GET /cuenta/gustos': { cuerpo: GUSTOS },
    'PUT /cuenta/gustos/categorias/motos': { cuerpo: GUSTOS },
    'PUT /videos/VD-1/no-me-interesa': { cuerpo: { codigo: 'VD-1', descartado: true, mensaje: 'Listo.' } },
  };

  it('ofrece los motivos que el servidor atiende y manda cada uno como lo pide', async () => {
    const { repo, llamadas } = repoDePrueba(rutas);
    const p = await repo.porQueVideo('VD-1');
    expect(p.motivos).toEqual(['categoria', 'precio', 'repetido', 'rifador', 'video']);
    expect(p.razones).toEqual([
      { icono: 'tema', titulo: 'Te gustan los premios para trabajar', detalle: 'Viste 6 videos así hasta el final' },
      { icono: 'gusto', titulo: 'Te gustan las motos' },
      { icono: 'persona', titulo: 'Sigues a Motos del Valle' },
    ]);
    await repo.noMeInteresa('VD-1', [{ motivo: 'precio' }]);
    expect(llamadas.at(-1)?.consulta).toEqual({ motivo: 'precio' });
  });

  it('deshacer una categoría la deja como estaba', async () => {
    const { repo, llamadas } = repoDePrueba(rutas);
    const r = await repo.noMeInteresa('VD-1', [{ motivo: 'categoria' }]);
    await repo.deshacerNoInteresa(r.deshacer!);
    expect(llamadas.filter((l) => l.metodo === 'PUT').map((l) => l.cuerpo)).toEqual([{ ajuste: 'menos' }, { ajuste: 'mas' }]);
  });

  it('un video descartado se puede deshacer', async () => {
    const { repo, llamadas } = repoDePrueba({ ...rutas, 'DELETE /videos/VD-1/no-me-interesa': { cuerpo: { codigo: 'VD-1', descartado: false, motivo: null, mensaje: 'Listo.' } } });
    const r = await repo.noMeInteresa('VD-1', [{ motivo: 'video' }]);
    expect(r.mensaje).toBe('Listo.');
    await repo.deshacerNoInteresa(r.deshacer!);
    expect(llamadas.at(-1)?.metodo).toBe('DELETE');
  });
});

describe('API · avisos, idioma y país', () => {
  it('solo enlaza a rutas de la propia web', async () => {
    const aviso = (id: string, ruta: string) => ({ id, tipo: 'x', icono: 'raro', titulo: 'T', detalle: 'D', enlace: { pantalla: 'p', ruta, datos: {} }, leido: false, creado_en: '2026-11-30T09:00:00-05:00' });
    const { repo, llamadas } = repoDePrueba({ 'GET /avisos': { cuerpo: { items: [aviso('1', '/boletos/1'), aviso('2', 'https://otro.sitio'), aviso('3', '//otro.sitio')], total: 40, pagina: 1, paginas: 2 } } });
    const p = await repo.avisos();
    expect(p.avisos.map((a) => a.enlace?.ruta)).toEqual(['/boletos/1', undefined, undefined]);
    expect(p.avisos[0]?.icono).toBe('campana');
    expect(p.siguiente).toBe(2);
    expect(llamadas[0]?.consulta).toMatchObject({ app: 'compradores', pagina: '1' });
  });

  it('un país sin abrir no se guarda, pero sí se puede pedir el aviso', async () => {
    const { repo } = repoDePrueba({ 'PUT /usuarios/yo/avisos-de-paises/MX': { cuerpo: { paises: ['MX'] } }, 'GET /usuarios/yo/avisos-de-paises': { cuerpo: { paises: ['MX'] } }, 'PATCH /usuarios/yo': { estado: 409, cuerpo: errorApi('PAIS_NO_DISPONIBLE', 'Por ahora Clover no está disponible en ese país.', { campo: 'pais' }) } });
    expect((await errorDe(repo.guardarRegion({ pais: 'MX' }))).codigo).toBe('no_disponible');
    await repo.avisarmeDePais('MX');
    expect(await repo.avisosDePaises()).toEqual(['MX']);
  });

  it('el aviso de un país se puede quitar', async () => {
    const { repo, llamadas } = repoDePrueba({ 'DELETE /usuarios/yo/avisos-de-paises/MX': { cuerpo: { paises: [] } } });
    await repo.quitarAvisoDePais('MX');
    expect(llamadas.at(-1)).toMatchObject({ metodo: 'DELETE', ruta: '/usuarios/yo/avisos-de-paises/MX' });
  });

  it('francés e italiano se ven, pero no se eligen', async () => {
    const { repo } = repoDePrueba({ 'GET /idiomas': { cuerpo: [{ codigo: 'es', nombre: 'Español' }, { codigo: 'en', nombre: 'English' }, { codigo: 'pt', nombre: 'Português' }] } });
    expect((await repo.idiomas()).filter((i) => !i.disponible).map((i) => i.codigo)).toEqual(['fr', 'it']);
  });

  it('sin sesión no pide nada de la cuenta', async () => {
    const { repo, llamadas } = repoDePrueba({}, { sinSesion: true });
    expect([await repo.avisosNoLeidos(), await repo.region(), await repo.textosPorAceptar()]).toEqual([0, { idioma: null, pais: 'CO' }, []]);
    expect(llamadas).toEqual([]);
  });
});
