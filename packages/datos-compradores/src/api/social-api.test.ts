/** Lo social en el repositorio de API, contra un servidor falso con la forma de las respuestas reales. */
import { describe, expect, it } from 'vitest';
import { errorApi, errorDe, repoDePrueba } from './prueba-servidor';
import { motivoReporteApi, nombreDeDescarga, respuestaAsistenteDe } from './mapeo-social';
import { sinMarcaDePrueba } from './mapeo';

const CUENTA = {
  id: 'adee44b7-1753-40c7-bcd3-aa6e7534f1fe',
  codigo: 'US-200008',
  alias: 'laura.r',
  nombre_publico: 'Laura R.',
  nombres: 'Laura',
  apellidos: 'Restrepo',
  correo: 'laura@ejemplo.com',
  celular: null,
  documento: null,
  ciudad: null,
  intereses: [],
  preferencias: {},
  mayor_de_edad: true,
};
const mensaje = (secuencia: number, extra: Record<string, unknown> = {}) => ({
  id: `m-${secuencia}`,
  secuencia,
  tipo: 'texto',
  autor: { codigo: 'US-200039', nombre: 'uno', tipo: 'comprador', es_yo: false },
  texto: `Mensaje ${secuencia}`,
  fragmentos: [],
  enviado_en: '2026-12-25T05:00:00-05:00',
  ...extra,
});

describe('mensajes', () => {
  it('la bandeja pone de primero al asistente y traduce por qué no se puede escribir', async () => {
    const { repo } = repoDePrueba({
      'GET /mensajes/bandeja': (l) => ({
        cuerpo: {
          items: l.consulta.archivadas
            ? []
            : [
                { codigo: 'CV-000001', tipo: 'directa', nombre: 'uno', contraparte: { codigo: 'US-200039', nombre: 'uno' }, no_leidos: 2, puede_escribir: false, razon: 'solicitud_pendiente', solicitud: { estado: 'pendiente', soy_quien_recibe: false } },
                { codigo: 'CV-000002', tipo: 'canal', nombre: 'Moto', rifa: { codigo: 'RF-00142' }, puede_escribir: false, razon: 'canal_solo_lectura', ultimo_mensaje_en: null, creada_en: '2026-12-01T09:00:00-05:00' },
              ],
        },
      }),
    });
    const [asistente, directa, canal] = await repo.conversaciones();
    expect(asistente).toMatchObject({ id: 'asistente', tipo: 'asistente', fijada: true });
    expect(directa).toMatchObject({ id: 'CV-000001', tipo: 'comprador', contraparteId: 'US-200039', noLeidos: 2, solicitud: 'enviada' });
    expect(directa?.noPuedeEscribir).toMatch(/solicitud/);
    expect(directa?.bloqueada).toBeUndefined();
    // Un canal sin mensajes se ordena y se fecha con el día en que se creó.
    expect(canal).toMatchObject({ tipo: 'canal', rifaId: 'RF-00142', fecha: '2026-12-01T09:00:00-05:00' });
  });

  it('trae las páginas en orden, marca lo visto y la deja leída', async () => {
    const { repo, llamadas } = repoDePrueba({
      'GET /conversaciones/CV-1/mensajes': (l) =>
        l.consulta.antes
          ? { cuerpo: { items: [mensaje(1), mensaje(2, { autor: { es_yo: true, tipo: 'comprador' } })], hay_mas: false, visto_hasta: 2 } }
          : { cuerpo: { items: [mensaje(3), mensaje(4, { autor: { es_yo: true, tipo: 'comprador' } })], hay_mas: true, cursor_antes: 3, visto_hasta: 2 } },
      'POST /conversaciones/CV-1/lectura': { cuerpo: {} },
    });
    const lista = await repo.mensajes('CV-1');
    expect(lista.map((m) => [m.id, m.autor, m.estado])).toEqual([
      ['m-1', 'otro', undefined],
      ['m-2', 'yo', 'visto'],
      ['m-3', 'otro', undefined],
      ['m-4', 'yo', 'enviado'],
    ]);
    expect(llamadas.at(-1)?.ruta).toBe('/conversaciones/CV-1/lectura');
  });

  it('un chat nuevo nace con el primer mensaje', async () => {
    const { repo, llamadas } = repoDePrueba({
      'POST /conversaciones': { cuerpo: { codigo: 'CV-9', tipo: 'directa' } },
      'POST /conversaciones/CV-9/mensajes': { cuerpo: mensaje(1, { autor: { es_yo: true } }) },
    });
    expect(await repo.mensajes('nueva-US-200039')).toEqual([]);
    expect(await repo.enviarMensaje('nueva-US-200039', ' Hola ')).toMatchObject({ conversacionId: 'CV-9', autor: 'yo' });
    expect(llamadas.map((l) => l.cuerpo)).toMatchObject([{ usuario_id: 'US-200039' }, { texto: 'Hola' }]);
  });
});

describe('personas y perfiles', () => {
  it('pide por alias a quien ya vio por código, y no inventa lo que no muestra', async () => {
    const { repo, llamadas } = repoDePrueba({
      'GET /usuarios/yo/cuenta': { cuerpo: CUENTA },
      'GET /cuenta/amigos': { cuerpo: { items: [{ codigo: 'US-200039', nombre: 'uno.a', alias: 'uno.a', tipo: 'comprador', es_amigo: true }] } },
      'GET /compradores/uno.a': { cuerpo: { codigo: 'US-200039', alias: 'uno.a', iniciales: 'U', ciudad: null, intereses: null, premios: null, grupos: null, rifas: null, como_escribirle: 'solicitud' } },
    });
    expect(await repo.amigos()).toMatchObject([{ id: 'US-200039', esAmigo: true }]);
    const p = await repo.perfilComprador('US-200039');
    expect(p).toEqual({ id: 'US-200039', alias: 'uno.a', iniciales: 'U', aceptaMensajes: true, notaMensajes: 'Tu primer mensaje le llega como solicitud.' });
    expect(llamadas.at(-1)?.ruta).toBe('/compradores/uno.a');
  });

  it('su propia foto llega como ruta, para bajarla con su sesión aunque no la muestre a otros', async () => {
    const RUTA = '/perfiles/US-200005/foto?v=0a1b2c3d';
    const { repo } = repoDePrueba({
      'GET /usuarios/yo/cuenta': { cuerpo: CUENTA },
      'GET /cuenta/perfil-social': { cuerpo: { codigo: 'US-200005', alias: 'laura.r', foto_url: RUTA } },
      'GET /compradores/uno.a': { cuerpo: { codigo: 'US-200039', alias: 'uno.a', foto_url: '/perfiles/US-200039/foto?v=1' } },
    });
    const yo = await repo.sesion();
    expect((await repo.perfilComprador(yo?.id ?? '')).foto).toBe(RUTA);
    expect((await repo.perfilComprador('uno.a')).foto).toMatch(/^https?:.*\/perfiles\/US-200039\/foto\?v=1$/);
  });

  it('el celular que falta confirmar llega aparte: no es con el que ingresa', async () => {
    const { repo } = repoDePrueba({ 'GET /usuarios/yo/cuenta': { cuerpo: { ...CUENTA, celular: null, celular_por_confirmar: '+573105550000' } } });
    expect(await repo.sesion()).toMatchObject({ celular: '', celularPorConfirmar: '310 555 0000' });
  });

  it('una lista privada llega vacía; otra falla llega como error', async () => {
    const { repo } = repoDePrueba({ 'GET /usuarios/US-1/seguidos': { estado: 403, cuerpo: errorApi('LISTA_PRIVADA', 'No la muestra.') } });
    expect(await repo.seguidos('US-1')).toEqual([]);
    expect((await errorDe(repo.seguidos('US-2'))).codigo).toBe('no_encontrado');
  });
});

describe('grupos', () => {
  it('quien no es miembro no pide miembros ni rifas', async () => {
    const { repo, llamadas } = repoDePrueba({
      'POST /grupos/CV-1/union': { cuerpo: {} },
      'GET /grupos/CV-1': { cuerpo: { codigo: 'CV-1', nombre: 'Moteros', publico: true, miembros: 8, mi_estado: 'solicitado', mi_rol: null } },
    });
    expect(await repo.unirseAGrupo('CV-1', 'BWK3FFKK')).toMatchObject({ estado: 'solicitado', soyAdmin: false, cantidadMiembros: 8, miembros: [] });
    expect(llamadas.some((l) => /miembros|rifas/.test(l.ruta))).toBe(false);
    expect(llamadas[0]?.cuerpo).toEqual({ enlace: 'BWK3FFKK' });
  });

  it('un grupo privado, tras pedir entrar, muestra solo lo del enlace', async () => {
    const { repo } = repoDePrueba({
      'POST /grupos/CV-2/union': { cuerpo: {} },
      'GET /grupos/enlace/ABC': { cuerpo: { codigo: 'CV-2', nombre: 'Privado', miembros: 3, solicitud_enviada: true } },
    });
    expect(await repo.unirseAGrupo('CV-2', 'ABC')).toEqual({ id: 'CV-2', nombre: 'Privado', miembros: [], rifas: [], enlaceInvitacion: '', cantidadMiembros: 3, estado: 'solicitado' });
  });
});

describe('crear un grupo', () => {
  const GRUPO = { codigo: 'CV-9', nombre: 'Moteros', miembros: 1, mi_estado: 'activo', mi_rol: 'creador', foto_url: '/grupos/CV-9/foto', enlace: { activo: false, codigo: null, url: null } };
  const rutas = {
    'POST /archivos': { estado: 201, cuerpo: { referencia: 'ARC-1', ref: 'ARC-1' } },
    'POST /grupos': { estado: 201, cuerpo: GRUPO },
    'GET /grupos/CV-9': { cuerpo: GRUPO },
    'GET /grupos/CV-9/miembros': { cuerpo: { items: [] } },
    'GET /grupos/CV-9/rifas': { cuerpo: { items: [] } },
  };

  it('sube la foto como imagen y crea el grupo sin enlace si así se pidió', async () => {
    const { repo, llamadas } = repoDePrueba(rutas);
    // Una foto recién recortada en el navegador llega como dirección `data:`.
    const g = await repo.crearGrupo('Moteros', [], { foto: { uri: 'data:image/png;base64,iVBORw0KGgo=' }, enlace: false });
    const subida = llamadas.find((l) => l.ruta === '/archivos')?.cuerpo as { formulario: Record<string, unknown> };
    expect(subida.formulario.proposito).toBe('foto_grupo');
    expect(Object.values(subida.formulario)).toContainEqual(expect.objectContaining({ tipo: 'image/png', tamano: 8 }));
    expect(llamadas.find((l) => l.metodo === 'POST' && l.ruta === '/grupos')?.cuerpo).toMatchObject({ nombre: 'Moteros', enlace_activo: false, foto_ref: 'ARC-1' });
    expect(g).toMatchObject({ foto: '/grupos/CV-9/foto', enlaceInvitacion: '' });
  });

  it('con enlace es lo normal, y sin foto no manda ninguna', async () => {
    const { repo, llamadas } = repoDePrueba(rutas);
    await repo.crearGrupo('Moteros', []);
    const cuerpo = llamadas.find((l) => l.metodo === 'POST' && l.ruta === '/grupos')?.cuerpo;
    expect(cuerpo).toMatchObject({ enlace_activo: true });
    expect(cuerpo).not.toHaveProperty('foto_ref');
  });
});

describe('asistente, reportes y textos', () => {
  it('resuelve los números al azar antes de pedir la confirmación', async () => {
    const bloque = { tipo: 'resumen_compra', rifa_codigo: 'RF-1', numeros_texto: ['0427'], pregunta: '¿Los reservo?', filas: [{ etiqueta: 'Al azar', valor: '2 números' }] };
    expect(respuestaAsistenteDe({ texto: 'Resumen', bloques: [bloque] }).alAzar).toBe(2);
    const { repo, llamadas } = repoDePrueba({
      'GET /asistente/conversaciones': { cuerpo: { items: [] } },
      'POST /asistente/conversaciones': { cuerpo: { id: 'c-1' } },
      'POST /asistente/conversaciones/c-1/mensajes': { cuerpo: { texto: 'Resumen', bloques: [bloque] } },
      'GET /rifas/RF-1/numeros/azar': { cuerpo: { numeros: [1, 2], numeros_texto: ['0001', '0002'] } },
    });
    expect((await repo.preguntarAsistente('dos al azar y el 0427')).confirmacion).toMatchObject({ rifaId: 'RF-1', numeros: ['0427', '0001', '0002'] });
    expect(llamadas.at(-1)?.consulta).toEqual({ cantidad: '2', excluir: '427' });
  });

  it('no repite botones: la misma acción sale una vez y la de otra rifa dice de cuál', () => {
    const ver = (codigo: string, nombre: string) => ({ tipo: 'garantias', codigo, nombre, acciones: [{ texto: 'Ver la rifa', destino: 'rifa', codigo }] });
    const { acciones } = respuestaAsistenteDe({
      texto: 'Hola',
      bloques: [ver('RF-1', 'Moto'), ver('RF-1', 'Moto'), ver('RF-2', 'Nevera'), { tipo: 'x', acciones: [{ texto: 'Completar mi cuenta', destino: 'completar_cuenta' }, { texto: 'Completar mi registro', destino: 'registro_jugador' }] }],
    }).respuesta;
    expect(acciones?.map((a) => a.texto)).toEqual(['Ver la rifa', 'Ver la rifa: Nevera', 'Completar mi cuenta']);
  });

  it('lleva el motivo de la pantalla al código de la API', () => {
    const motivos = [{ codigo: 'spam', texto: 'Publicidad o mensajes repetidos' }, { codigo: 'estafa', texto: 'Parece una estafa' }, { codigo: 'otro', texto: 'Otro motivo' }];
    expect(motivoReporteApi('Es publicidad', motivos)).toBe('spam');
    expect(motivoReporteApi('La rifa o el premio no son reales', motivos)).toBe('estafa');
    expect(motivoReporteApi('estafa', motivos)).toBe('estafa');
    expect(motivoReporteApi('Me empujó a comprar', motivos)).toBe('otro');
  });

  it('nombra la descarga y quita la marca del entorno de pruebas', () => {
    expect(nombreDeDescarga(`attachment; filename="a.pdf"; filename*=UTF-8''acta%20n.%C2%BA%201.pdf`, '/x')).toBe('acta n.º 1.pdf');
    expect(nombreDeDescarga(null, '/boletos/1/comprobante.pdf?x=1')).toBe('comprobante.pdf');
    expect(sinMarcaDePrueba(['ENSAYO (sin cadena de bloques)', '[ensayo: sin auditoría]', 'ENSAYO-0x00', 'ensayo-sol-ef0c', 'transacción ensa…4b33'])).toEqual(['Sin cadena de bloques', 'Sin auditoría', '0x00', 'ef0c', 'transacción …4b33']);
    expect(sinMarcaDePrueba({ codigo: 'ENSAYO-CLV-0001-AAAA', t: ['Compra de ensayo confirmada'], entorno: 'ensayo' })).toEqual({ codigo: 'CLV-0001-AAAA', t: ['Compra confirmada'], entorno: 'ensayo' });
  });
});
