/**
 * Registro del jugador (§3.3.2.1) contra la API (fetch falso con respuestas del contrato del 01/12/2026):
 * `GET/PUT /cuenta/jugador`, `POST /archivos` + `POST /cuenta/jugador/lecturas`, `POST /cuenta/jugador/confirmacion`
 * y los municipios DIVIPOLA.
 */
import { describe, expect, it } from 'vitest';
import { municipioPorCodigo } from '../ejemplo/municipios';
import type { DatosJugador } from '../tipos';
import { lugarDe, soloMunicipio } from '../logica/registro';
import type * as C from './contrato';
import { OPERACIONES } from './contrato';
import { errorApi, errorDe, repoDePrueba } from './prueba-servidor';

function datos(cambios: Partial<DatosJugador> = {}): DatosJugador {
  const bogota = municipioPorCodigo('11001');
  if (!bogota) throw new Error('Falta Bogotá');
  return {
    tipoIdentificacion: 'CC',
    numeroIdentificacion: '80123456',
    primerNombre: 'Andrés',
    primerApellido: 'Gómez',
    genero: 'masculino',
    fechaNacimiento: '1988-04-02',
    lugarNacimiento: lugarDe(bogota),
    fechaExpedicion: '2006-04-10',
    lugarExpedicion: lugarDe(bogota),
    correo: 'andres@ejemplo.com',
    celular: '310 555 0000',
    municipio: soloMunicipio(bogota),
    direccion: 'Calle 00 # 00-00, apto. 000',
    autorizaDatos: true,
    ...cambios,
  };
}

const sinRegistro: C.RegistroJugador = {
  registrado: false,
  datos: null,
  origenes: {},
  faltan: ['tipo_documento', 'numero_documento', 'primer_nombre', 'lugar_nacimiento', 'municipio'],
  confirmado_en: null,
  vence_actualizacion: null,
  requiere_actualizacion: false,
  dias_para_actualizar: null,
  correo_cuenta: 'andres@ejemplo.com',
  puede_comprar: false,
};

const registrado: C.RegistroJugador = {
  registrado: true,
  datos: {
    tipo_documento: 'cc',
    numero_documento: '•••• 3456',
    primer_nombre: 'ANDRÉS',
    segundo_nombre: null,
    primer_apellido: 'GÓMEZ',
    segundo_apellido: 'DE LA TORRE',
    genero: 'masculino',
    fecha_nacimiento: '1988-04-02',
    nacimiento_municipio: '11001',
    nacimiento_municipio_nombre: 'BOGOTÁ, D.C., BOGOTÁ, D.C.',
    nacimiento_pais: null,
    expedicion_fecha: '2006-04-10',
    expedicion_municipio: '05088',
    expedicion_municipio_nombre: 'BELLO, ANTIOQUIA',
    expedicion_pais: null,
    vencimiento_documento: null,
    correo: 'andres@ejemplo.com',
    celular: '+573105550000',
    municipio: '99773',
    municipio_nombre: 'CUMARIBO, VICHADA',
  },
  origenes: {
    primer_nombre: { origen: 'documento', fuente: 'codigo_barras' },
    municipio: { origen: 'confirmado', fuente: 'propuesta' },
    celular: { origen: 'manual', fuente: null },
  },
  faltan: [],
  confirmado_en: '2026-12-01T17:25:36-05:00',
  vence_actualizacion: '2027-12-01T17:25:36-05:00',
  requiere_actualizacion: false,
  dias_para_actualizar: 364,
  correo_cuenta: 'andres@ejemplo.com',
  puede_comprar: true,
};

const cumaribo: C.MunicipioSalida = {
  codigo: '99773',
  nombre: 'CUMARIBO',
  departamento_codigo: '99',
  departamento: 'VICHADA',
  tipo: 'Municipio',
  latitud: 4.44,
  longitud: -69.8,
};

const lectura: C.LecturaSalida = {
  id: 'da881c80-deba-4874-a89e-bbe3ea24f813',
  lector: 'simulado',
  campos: [
    { campo: 'tipo_documento', valor: 'cc', confianza: 99, fuente: 'codigo_barras' },
    { campo: 'numero_documento', valor: '1005827741', confianza: 99, fuente: 'codigo_barras' },
    { campo: 'primer_nombre', valor: 'CAMILA', confianza: 99, fuente: 'codigo_barras' },
    { campo: 'segundo_nombre', valor: null, confianza: 0, fuente: 'no_leido' },
    { campo: 'primer_apellido', valor: 'GARCIA', confianza: 99, fuente: 'codigo_barras' },
    { campo: 'genero', valor: 'femenino', confianza: 99, fuente: 'codigo_barras' },
    { campo: 'fecha_nacimiento', valor: '1995-04-17', confianza: 99, fuente: 'codigo_barras' },
    { campo: 'expedicion_fecha', valor: '2013-05-20', confianza: 82, fuente: 'texto_impreso' },
    { campo: 'nacimiento_municipio', valor: '11001', confianza: 76, fuente: 'texto_impreso' },
    { campo: 'nacimiento_pais', valor: null, confianza: 0, fuente: 'no_leido' },
    { campo: 'expedicion_municipio', valor: null, confianza: 0, fuente: 'no_leido' },
    { campo: 'expedicion_pais', valor: 'VENEZUELA', confianza: 70, fuente: 'texto_impreso' },
  ],
  se_borra_en: '2026-12-01T17:55:15-05:00',
  nota: 'Revisa cada dato.',
};

const archivo = (referencia: string): C.ArchivoSalida => ({
  referencia,
  proposito: 'documento_registro',
  nombre: 'frente.jpg',
  tipo_contenido: 'image/jpeg',
  tamano: 70,
  sha256: 'x',
  creado_en: '2026-12-01T17:25:14-05:00',
  url_contenido: `/archivos/${referencia}/contenido`,
});

describe('registro del jugador contra la API', () => {
  it('las rutas están en el contrato en «listo» y los métodos ya no están en faltantes', () => {
    for (const ruta of [
      'GET /cuenta/jugador',
      'PUT /cuenta/jugador',
      'POST /cuenta/jugador/lecturas',
      'POST /cuenta/jugador/confirmacion',
      'GET /municipios',
      'GET /municipios/ubicacion',
      'GET /municipios/departamentos',
      'POST /archivos',
    ] as const) {
      expect(OPERACIONES[ruta].estado).toBe('listo');
    }
    const { repo } = repoDePrueba();
    for (const m of ['estadoRegistro', 'leerDocumento', 'municipioPorUbicacion', 'buscarMunicipios', 'guardarDatosJugador', 'confirmarDatosVigentes']) {
      expect(repo.faltantes).not.toContain(m);
    }
  });

  it('estado sin registro: qué falta (con los nombres del dominio) y que no puede comprar', async () => {
    const { repo } = repoDePrueba({ 'GET /cuenta/jugador': { cuerpo: sinRegistro } });
    expect(await repo.estadoRegistro()).toEqual({
      completo: false,
      requiereConfirmacion: false,
      faltan: ['tipoIdentificacion', 'numeroIdentificacion', 'primerNombre', 'lugarNacimiento', 'municipio'],
      puedeComprar: false,
      correoCuenta: 'andres@ejemplo.com',
    });
  });

  it('estado registrado: datos en nombre propio, municipios con su departamento, orígenes y vencimiento', async () => {
    const { repo, llamadas } = repoDePrueba({
      'GET /cuenta/jugador': { cuerpo: registrado },
      'GET /municipios/99773': { cuerpo: cumaribo },
    });
    const e = await repo.estadoRegistro();
    expect(e).toMatchObject({
      completo: true,
      requiereConfirmacion: false,
      puedeComprar: true,
      confirmadoEn: '2026-12-01T17:25:36-05:00',
      vence: '2027-12-01T17:25:36-05:00',
      diasParaActualizar: 364,
      faltan: [],
      origenes: {
        primerNombre: { origen: 'documento', fuente: 'codigo_barras' },
        municipio: { origen: 'confirmado', fuente: 'propuesta' },
        celular: { origen: 'manual' },
      },
    });
    expect(e.datos).toMatchObject({
      tipoIdentificacion: 'CC',
      numeroIdentificacion: '3456',
      primerNombre: 'Andrés',
      primerApellido: 'Gómez',
      segundoApellido: 'De la Torre',
      celular: '310 555 0000',
      lugarNacimiento: { municipio: { codigoDane: '11001' } },
      lugarExpedicion: { municipio: { codigoDane: '05088', nombre: 'Bello', departamento: 'Antioquia' }, texto: 'Bello, Antioquia' },
      municipio: { codigoDane: '99773', nombre: 'Cumaribo', departamento: 'Vichada' },
      autorizaDatos: true,
    });
    expect(e.datos?.direccion).toBeUndefined();
    // Bello y Bogotá salen de la lista del paquete; Cumaribo se pide una vez a la API.
    expect(llamadas.map((l) => `${l.metodo} ${l.ruta}`)).toEqual(['GET /cuenta/jugador', 'GET /municipios/99773']);
    await repo.estadoRegistro();
    expect(llamadas.filter((l) => l.ruta === '/municipios/99773')).toHaveLength(1);
  });

  it('leer el documento: sube la foto (documento_registro), pide la lectura y convierte la confianza a 0–1', async () => {
    const { repo, llamadas } = repoDePrueba({
      'POST /archivos': { estado: 201, cuerpo: archivo('ARC-FRENTE') },
      'POST /cuenta/jugador/lecturas': { estado: 201, cuerpo: lectura },
    });
    const foto = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const l = await repo.leerDocumento({ frente: foto });
    expect(llamadas[0]).toMatchObject({
      metodo: 'POST',
      ruta: '/archivos',
      cuerpo: { formulario: { proposito: 'documento_registro', archivo: { nombre: 'documento-frente.jpg', tipo: 'image/png' } } },
    });
    expect(llamadas[1]).toMatchObject({ ruta: '/cuenta/jugador/lecturas', cuerpo: { archivos: ['ARC-FRENTE'] } });
    expect(l).toMatchObject({
      tipoIdentificacion: { valor: 'CC', confianza: 0.99, fuente: 'codigo_barras' },
      primerNombre: { valor: 'Camila', confianza: 0.99 },
      segundoNombre: { valor: null, confianza: 0, fuente: 'no_leido' },
      segundoApellido: { valor: null, confianza: 0, fuente: 'no_leido' },
      fechaExpedicion: { valor: '2013-05-20', confianza: 0.82, fuente: 'texto_impreso' },
      lugarNacimiento: { valor: { municipio: { codigoDane: '11001' } }, confianza: 0.76 },
      lugarExpedicion: { valor: { texto: 'VENEZUELA' }, confianza: 0.7 },
      referencia: 'ARC-FRENTE',
      lecturaId: lectura.id,
      seBorraEn: lectura.se_borra_en,
    });
  });

  it('con el lector real sin configurar (503): `documento_ilegible` con el mensaje de la API', async () => {
    const mensaje = 'Todavía no podemos leer tu documento automáticamente. Escribe tus datos a mano.';
    const { repo } = repoDePrueba({
      'POST /archivos': { estado: 201, cuerpo: archivo('ARC-1') },
      'POST /cuenta/jugador/lecturas': { estado: 503, cuerpo: errorApi('LECTOR_NO_CONFIGURADO', mensaje) },
    });
    const e = await errorDe(repo.leerDocumento({ frente: new Blob(['x']) }));
    expect(e.codigo).toBe('documento_ilegible');
    expect(e.message).toBe(mensaje);
  });

  it('guardar: manda la lectura, lo propuesto que aceptó (municipio y correo), con dirección; y olvida la lectura', async () => {
    const { repo, llamadas } = repoDePrueba({
      'POST /archivos': { estado: 201, cuerpo: archivo('ARC-1') },
      'POST /cuenta/jugador/lecturas': { estado: 201, cuerpo: lectura },
      'GET /cuenta/jugador': { cuerpo: sinRegistro },
      'GET /municipios/ubicacion': {
        cuerpo: {
          municipio: { ...cumaribo, codigo: '11001', nombre: 'BOGOTÁ, D.C.', departamento: 'BOGOTÁ, D.C.' },
          metodo: 'cabecera_mas_cercana',
          en_colombia: null,
          distancia_km: 3,
          aproximado: true,
        },
      },
      'PUT /cuenta/jugador': { cuerpo: registrado },
      'GET /municipios/99773': { cuerpo: cumaribo },
    });
    await repo.estadoRegistro();
    await repo.leerDocumento({ frente: { uri: 'file:///fotos/frente.jpg' } });
    expect(llamadas[1]?.cuerpo).toMatchObject({ formulario: { proposito: 'documento_registro' } });
    const propuesto = await repo.municipioPorUbicacion({ latitud: 4.65, longitud: -74.1 });
    expect(propuesto).toMatchObject({ codigoDane: '11001', aproximado: true });
    const estado = await repo.guardarDatosJugador(datos());
    expect(estado.completo).toBe(true);
    const put = llamadas.find((l) => l.metodo === 'PUT');
    expect(put?.cuerpo).toEqual({
      tipo_documento: 'cc',
      numero_documento: '80123456',
      primer_nombre: 'Andrés',
      segundo_nombre: null,
      primer_apellido: 'Gómez',
      segundo_apellido: null,
      genero: 'masculino',
      fecha_nacimiento: '1988-04-02',
      nacimiento_municipio: '11001',
      nacimiento_pais: null,
      expedicion_fecha: '2006-04-10',
      expedicion_municipio: '11001',
      expedicion_pais: null,
      vencimiento_documento: null,
      correo: 'andres@ejemplo.com',
      direccion: 'Calle 00 # 00-00, apto. 000',
      celular: '3105550000',
      municipio: '11001',
      lectura_id: lectura.id,
      confirmados: ['municipio', 'correo'],
    });
    // La lectura ya se usó; volver a guardar con el documento de 4 cifras que devolvió la API no manda la
    // lectura ni el documento.
    await repo.guardarDatosJugador(datos({ numeroIdentificacion: '3456', lugarNacimiento: { texto: 'Caracas, Venezuela' } }), {
      confirmados: ['municipio'],
    });
    const segundo = llamadas.filter((l) => l.metodo === 'PUT')[1]?.cuerpo as Record<string, unknown>;
    expect(segundo).not.toHaveProperty('lectura_id');
    expect(segundo).not.toHaveProperty('numero_documento');
    expect(segundo).toMatchObject({ nacimiento_municipio: null, nacimiento_pais: 'Caracas, Venezuela', confirmados: ['municipio'] });
  });

  it('errores al guardar: menor de edad, dato inválido con su campo, documento vencido / en uso / distinto', async () => {
    let siguiente: { estado: number; cuerpo: unknown } = { estado: 500, cuerpo: null };
    const { repo } = repoDePrueba({ 'PUT /cuenta/jugador': () => siguiente });
    // La edad se revisa antes de llamar (igual que la API).
    expect((await errorDe(repo.guardarDatosJugador(datos({ fechaNacimiento: '2015-01-01' })))).codigo).toBe('menor_de_edad');

    const casos: [string, string, Record<string, unknown>, string, string][] = [
      ['MENOR_DE_EDAD', 'Para jugar en Clover debes tener 18 años o más.', { edad_minima: 18 }, 'menor_de_edad', 'fechaNacimiento'],
      ['DATO_INVALIDO', 'Elige el tipo de documento.', { campo: 'tipo_documento' }, 'desconocido', 'tipoIdentificacion'],
      ['DATO_REQUERIDO', 'Falta un dato obligatorio del registro.', { campo: 'expedicion_fecha' }, 'desconocido', 'fechaExpedicion'],
      ['CELULAR_INVALIDO', 'Escribe un celular de 10 cifras.', {}, 'desconocido', 'celular'],
      ['DOCUMENTO_VENCIDO', 'Tu documento está vencido.', {}, 'documento_vencido', 'vencimientoDocumento'],
      ['DOCUMENTO_EN_USO', 'Ese documento ya está registrado en otra cuenta.', {}, 'documento_en_uso', 'numeroIdentificacion'],
      ['DOCUMENTO_DISTINTO', 'Tus boletos están a nombre de otro documento.', {}, 'documento_distinto', 'numeroIdentificacion'],
    ];
    for (const [codigoApi, mensaje, detalles, codigo, campo] of casos) {
      siguiente = { estado: 422, cuerpo: errorApi(codigoApi, mensaje, detalles) };
      const e = await errorDe(repo.guardarDatosJugador(datos()));
      expect(e.codigo, codigoApi).toBe(codigo);
      expect(e.message).toBe(mensaje);
      expect(e.detalle, codigoApi).toMatchObject({ codigoApi, campos: { [campo]: mensaje } });
    }
  });

  it('PEP todavía no está en el contrato: falla sin llamar a la API', async () => {
    const { repo, llamadas } = repoDePrueba();
    const e = await errorDe(repo.guardarDatosJugador(datos({ tipoIdentificacion: 'PEP', vencimientoDocumento: '2030-01-01' })));
    expect(e).toMatchObject({ codigo: 'desconocido', detalle: { campos: { tipoIdentificacion: expect.any(String) } } });
    expect(llamadas).toEqual([]);
  });

  it('confirmar los datos vigentes; sin registro, `registro_incompleto`', async () => {
    let hay = true;
    const { repo, llamadas } = repoDePrueba({
      'POST /cuenta/jugador/confirmacion': () =>
        hay ? { cuerpo: registrado } : { estado: 422, cuerpo: errorApi('DATOS_JUGADOR_INCOMPLETOS', 'Completa tu registro antes de confirmarlo.') },
      'GET /municipios/99773': { cuerpo: cumaribo },
    });
    expect((await repo.confirmarDatosVigentes()).vence).toBe('2027-12-01T17:25:36-05:00');
    expect(llamadas[0]).toMatchObject({ metodo: 'POST', ruta: '/cuenta/jugador/confirmacion' });
    hay = false;
    expect((await errorDe(repo.confirmarDatosVigentes())).codigo).toBe('registro_incompleto');
  });

  it('municipios: por ubicación (fuera de Colombia → null), buscador y departamentos', async () => {
    const { repo, llamadas } = repoDePrueba({
      'GET /municipios/ubicacion': (l) =>
        l.consulta.latitud === '40.4'
          ? { cuerpo: { municipio: null, metodo: 'fuera_de_cobertura', en_colombia: false, distancia_km: null, aproximado: true } }
          : { cuerpo: { municipio: cumaribo, metodo: 'cabecera_mas_cercana', en_colombia: true, distancia_km: 2, aproximado: false } },
      'GET /municipios/cercano': { cuerpo: { municipio: cumaribo, metodo: 'cabecera_mas_cercana', en_colombia: null, distancia_km: 2, aproximado: true } },
      'GET /municipios': { cuerpo: { items: [cumaribo], total: 1, pagina: 1, por_pagina: 20, paginas: 1 } },
      'GET /municipios/departamentos': { cuerpo: [{ codigo: '99', nombre: 'VICHADA', municipios: 4 }] },
    });
    expect(await repo.municipioPorUbicacion({ latitud: 40.4, longitud: -3.7 })).toBeNull();
    expect(await repo.municipioPorUbicacion({ latitud: 4.4, longitud: -69.8 })).toEqual({
      codigoDane: '99773',
      nombre: 'Cumaribo',
      departamento: 'Vichada',
      departamentoCodigo: '99',
      aproximado: false,
    });
    expect(await repo.municipioCercano()).toMatchObject({ codigoDane: '99773', aproximado: true });
    expect((await repo.buscarMunicipios('cumari', { departamento: '99' }))[0]?.nombre).toBe('Cumaribo');
    expect(llamadas.at(-1)?.consulta).toEqual({ q: 'cumari', departamento: '99', por_pagina: '20' });
    expect(await repo.buscarMunicipios('  ')).toEqual([]);
    expect(await repo.departamentos?.()).toEqual([{ codigo: '99', nombre: 'Vichada', municipios: 4 }]);
  });

  it('pide sesión', async () => {
    const { repo } = repoDePrueba({}, { sinSesion: true });
    expect((await errorDe(repo.estadoRegistro())).codigo).toBe('sin_sesion');
    expect((await errorDe(repo.guardarDatosJugador(datos()))).codigo).toBe('sin_sesion');
    expect((await errorDe(repo.leerDocumento({ frente: new Blob(['x']) }))).codigo).toBe('sin_sesion');
  });
});
