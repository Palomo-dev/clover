/**
 * Recorrido EN VIVO contra la API de ensayo. Omitido por defecto: solo corre con `CLOVER_API_EN_VIVO=1`.
 *
 *   CLOVER_API_EN_VIVO=1 NODE_OPTIONS=--experimental-eventsource npx vitest run src/api/en-vivo.test.ts
 *
 * (`--experimental-eventsource` le da a Node 22 el `EventSource` global para la suscripción en vivo.)
 * Dirección: `CLOVER_API_URL` (por defecto http://127.0.0.1:8000). La base de datos es compartida:
 * - la cuenta sembrada de Laura solo se LEE (ingreso con código de ensayo, sus boletos y su cuenta);
 * - la reserva se hace sin sesión y se cancela enseguida;
 * - la cuenta C16 es una cuenta nueva de esta prueba, que se elimina al final (no tiene boletos).
 * Nunca paga, ni reinicia ni siembra datos.
 */
import { describe, expect, it } from 'vitest';
import { crearRepositorioEjemplo } from '../ejemplo/repositorio';
import { ErrorDatos } from '../repositorio';
import type { ConteosRifa } from '../tipos';
import { crearRepositorioApi } from './index';

const EN_VIVO = process.env.CLOVER_API_EN_VIVO === '1';
const BASE = (process.env.CLOVER_API_URL ?? 'http://127.0.0.1:8000').replace(/\/+$/, '');
const CORREO = process.env.CLOVER_API_CORREO ?? 'laura@ejemplo.com';
const MOTO = 'RF-00142';
const IPHONE = 'RF-00151';

const informe = (texto: string) => console.warn(`[en vivo] ${texto}`);

async function json<T>(ruta: string): Promise<T> {
  const r = await fetch(`${BASE}${ruta}`);
  if (!r.ok) throw new Error(`${ruta} → ${r.status} ${await r.text()}`);
  return (await r.json()) as T;
}

/** Último código de 6 cifras que llegó al buzón de ensayo para ese destino. */
async function codigoDelBuzon(destino: string): Promise<string> {
  const buzon = await json<{ cuerpo: string; creado_en: string }[]>(`/ensayo/buzon?destino=${encodeURIComponent(destino)}`);
  const ultimo = [...buzon].sort((a, b) => Date.parse(b.creado_en) - Date.parse(a.creado_en))[0];
  const codigo = ultimo?.cuerpo.match(/\b(\d{6})\b/)?.[1];
  if (!codigo) throw new Error(`No llegó el código al buzón de ensayo (${destino})`);
  return codigo;
}

/** `fetch` que anota el estado de cada respuesta (para ver el 304 del ETag). */
function fetchAnotado() {
  const estados: { url: string; estado: number; ifNoneMatch?: string }[] = [];
  const f: typeof fetch = async (entrada, init) => {
    const r = await fetch(entrada, init);
    const encabezados = (init?.headers ?? {}) as Record<string, string>;
    const ifNoneMatch = encabezados['If-None-Match'];
    estados.push({ url: String(entrada), estado: r.status, ...(ifNoneMatch ? { ifNoneMatch } : {}) });
    return r;
  };
  return { fetch: f, estados };
}

describe.skipIf(!EN_VIVO)('API en vivo (ensayo)', () => {
  it('recorre salud, catálogo, ficha, garantías, números, verificador, Laura (solo lectura) y una reserva cancelada', async () => {
    const repo = crearRepositorioApi({ baseUrl: BASE, respaldo: crearRepositorioEjemplo() });

    // /salud y /entorno
    const salud = await json<{ estado: string }>('/salud');
    expect(salud.estado).toBe('ok');
    const entorno = await json<{ es_ensayo: boolean; banda: { texto: string | null }; hora_servidor: string }>('/entorno');
    expect(entorno.es_ensayo).toBe(true);
    informe(`salud: ${salud.estado} · entorno: ${entorno.banda.texto} · hora ${entorno.hora_servidor}`);

    // Lista única de categorías
    const catalogo = await repo.catalogoCategorias();
    informe(
      `categorías: ${catalogo.categorias.length} · grupos: ${catalogo.grupos.map((g) => `${g.nombre}=${g.categorias.join('+')}`).join(' | ')}`,
    );
    expect(catalogo.categorias.length).toBeGreaterThanOrEqual(10);
    expect(catalogo.grupos.find((g) => g.codigo === 'tecnologia')?.categorias).toEqual(['celulares', 'computadores-y-tecnologia']);

    // C1 · /rifas (sin pedir la ficha de cada tarjeta) y filtro por grupo
    const rifas = await repo.rifas();
    informe(
      `rifas: ${rifas.length} → ${rifas.map((r) => `${r.id} ${r.nombre} (${r.categoria}/${r.categoriaCodigo}, ${r.cantidadBoletos}, rifador ${r.rifadorId})`).join(' | ')}`,
    );
    expect(rifas.some((r) => r.id === MOTO)).toBe(true);
    expect(rifas.every((r) => /^US-\d+$/.test(r.rifadorId))).toBe(true);
    const tecnologia = await repo.rifas({ categoria: 'Tecnología' });
    const porCodigo = await repo.rifas({ grupo: 'tecnologia', orden: 'mas_vendidas' });
    informe(
      `grupo Tecnología: ${tecnologia.map((r) => `${r.id} (${r.categoriaCodigo})`).join(', ')} · tecnologia/mas_vendidas: ${porCodigo.map((r) => r.id).join(', ')}`,
    );
    expect(tecnologia.length).toBeGreaterThan(0);
    expect(tecnologia.every((r) => r.grupo === 'tecnologia')).toBe(true);
    expect(porCodigo.map((r) => r.id).sort()).toEqual(tecnologia.map((r) => r.id).sort());
    const motos = await repo.rifas({ categoria: 'Motos', loteria: 'Medellín', tamano: 'hasta_1000', orden: 'recientes' });
    informe(`rifas (Motos · Medellín · 101 a 1.000 · recientes): ${motos.map((r) => r.id).join(', ')}`);

    // C2 · ficha de la moto
    const { rifa, rifador } = await repo.rifa(MOTO);
    informe(
      `ficha: ${rifa.nombre} · ${rifa.precioBoleto} c/u · premio ${rifa.valorPremio} · ${rifa.vendidos}/${rifa.cantidadBoletos} vendidos · ` +
        `${rifa.reservados} reservados · cifras ${rifa.cifras} · cuentan ${rifa.reglaSorteo.cifrasQueCuentan} · ` +
        `${rifa.loteria} ${rifa.fechaSorteo} · cierre ${rifa.cierreVentas} · ${rifa.estado} · ${rifa.garantias.autorizacion} · ` +
        `rifador ${rifador.nombre} (${rifador.id})`,
    );
    expect(rifa).toMatchObject({ id: MOTO, cantidadBoletos: 1000, cifras: 4, loteria: 'Medellín', grupo: 'motos' });
    expect(rifa.fechaSorteo).toMatch(/-05:00$/);
    expect(rifador.id).toMatch(/^US-\d+$/);
    expect(await repo.rifador(rifador.id)).toMatchObject({ id: rifador.id, nombre: rifador.nombre });

    // Los tres datos que no cuadraban con la historia común
    const iphone = await repo.rifa(IPHONE);
    const conteosIphone = await repo.conteos(IPHONE);
    informe(`dato 1 · cierre de la moto (historia: 18:00): ${rifa.cierreVentas}`);
    informe(
      `dato 2 · iPhone (historia: sorteo_pendiente, ventas cerradas): estado ${iphone.rifa.estado} · ventasAbiertas ${conteosIphone.ventasAbiertas} · ` +
        `cierre ${iphone.rifa.cierreVentas} · hora del servidor ${entorno.hora_servidor}`,
    );

    // C3 · garantías
    const comprobantes = await repo.comprobantes(MOTO);
    informe(`garantías: ${comprobantes.map((c) => `${c.tipo} (${c.datos.length} datos)`).join(', ')}`);
    expect(comprobantes).toHaveLength(5);

    // C4 · bloques de números (varios niveles, del servidor)
    const bloques = await repo.bloques(MOTO);
    const suma = bloques.reduce((t, b) => t + b.disponibles + b.reservados + b.vendidos + b.tuyos, 0);
    informe(`bloques: ${bloques.length} · ${bloques.map((b) => `${b.desde}-${b.hasta}:${b.disponibles}d/${b.vendidos}v/${b.reservados}r`).join(' ')}`);
    expect(suma).toBe(1000);
    const finos = await repo.bloques(MOTO, { desde: 600, hasta: 699 });
    informe(`bloque 0600-0699 en 10: ${finos.map((b) => `${b.desde}:${b.disponibles}d`).join(' ')}`);
    expect(finos).toHaveLength(10);

    // C15 · verificador público
    const v = await repo.verificarBoleto('CLV-0427-7KQ2');
    informe(
      `dato 3 · verificador CLV-0427-7KQ2: ${
        v.valido
          ? `válido · ${v.boleto.numero} · ${v.boleto.estado} · código ${v.boleto.codigo} · corto ${v.boleto.codigoCorto} · rifa ${v.rifa.id} · ` +
            `${v.rifa.vendidos}/${v.rifa.cantidadBoletos} · cierre ${v.rifa.cierreVentas} · comprado ${v.boleto.compradoEn}`
          : v.motivo
      }`,
    );
    expect(v.valido && v.boleto.codigoCorto).toBe('CLV-0427-7KQ2');
    for (const codigo of ['CLV-0037-P4D9', 'CLV-0311-9TX4', 'CLV-0000-ZZZZ']) {
      const otro = await repo.verificarBoleto(codigo);
      informe(`verificador ${codigo}: ${otro.valido ? `válido · ${otro.boleto.estado}` : otro.motivo}`);
    }

    // C5 · acceso de Laura con código de ensayo: SOLO LECTURA
    const enviado = await repo.enviarCodigo(CORREO);
    const { existe } = await repo.verificarCodigo(CORREO, await codigoDelBuzon(CORREO));
    try {
      const yo = await repo.sesion();
      informe(
        `acceso: código enviado a ${enviado.enviadoA} · existe=${existe} · sesión de ${yo?.nombre} ${yo?.apellido} ` +
          `(${yo?.alias}, doc …${yo?.documentoTerminaEn}, ciudad «${yo?.ciudad}»)`,
      );
      expect(yo?.correo).toBe(CORREO);

      // C9 · mis boletos (una sola lista, sin detalle por boleto)
      const boletos = await repo.boletos();
      informe(
        `mis boletos: ${boletos
          .map(
            (b) =>
              `${b.boleto.numero} ${b.rifa.nombre} (${b.boleto.estado}, ${b.boleto.codigo} / ${b.boleto.codigoCorto}, ` +
              `${b.boleto.compradoEn}, ${b.boleto.titular}, $${b.boleto.valor})`,
          )
          .join(' | ')}`,
      );
      expect(boletos.length).toBeGreaterThan(0);
      const [primero] = boletos;
      if (primero) {
        const detalle = await repo.boleto(primero.boleto.id);
        informe(`C10 ${detalle.boleto.numero}: ${detalle.boleto.codigoCorto} · ${detalle.boleto.compradoEn} · ${detalle.boleto.titular} · rifador ${detalle.rifador.id}`);
        expect(detalle.boleto.codigoCorto).toBe(primero.boleto.codigoCorto);
      }

      // C16 · cuenta de Laura (solo lectura)
      const cuenta = await repo.cuenta();
      informe(
        `cuenta de Laura: ${cuenta.comprador.alias} · intereses ${cuenta.comprador.intereses.join(', ') || '—'} · ` +
          `notificaciones ${JSON.stringify(cuenta.notificaciones)}`,
      );
      expect(cuenta.notificaciones.resultados).toBe(true);
    } finally {
      await repo.cerrarSesion();
      informe(`sesión de Laura cerrada: ${(await repo.sesion()) === null}`);
    }

    // C4 · una reserva SIN sesión que se cancela enseguida (nunca se paga)
    const [numero] = await repo.alAzar(MOTO, 1);
    if (!numero) throw new Error('No hay números disponibles en la moto');
    const reserva = await repo.reservar(MOTO, [numero]);
    try {
      const leida = await repo.reserva(reserva.id);
      informe(
        `reserva sin sesión: ${reserva.id} · ${reserva.numeros.join(', ')} · total ${reserva.total} · creada ${reserva.creadaEn} · ` +
          `vence ${reserva.vence} · leída ${leida.numeros.join(', ')}`,
      );
      expect(leida.numeros).toEqual([numero]);
      expect(reserva.creadaEn).toMatch(/-05:00$/);
    } finally {
      await repo.liberarReserva(reserva.id);
    }
    informe(`reserva cancelada: ${reserva.id}`);
  }, 120_000);

  it('disponibilidad en vivo: conteos con ETag (304), suscripción SSE y azar sin reservar', async () => {
    const anotado = fetchAnotado();
    const repo = crearRepositorioApi({ baseUrl: BASE, fetch: anotado.fetch });

    // Conteos con ETag: dos llamadas seguidas; la segunda, 304.
    const primera = await repo.conteos(MOTO);
    const segunda = await repo.conteos(MOTO);
    const deConteos = anotado.estados.filter((e) => e.url.endsWith(`/rifas/${MOTO}/conteos`));
    informe(
      `conteos: ${deConteos.map((e) => `${e.estado}${e.ifNoneMatch ? ` (If-None-Match ${e.ifNoneMatch})` : ''}`).join(' → ')} · ` +
        `${primera.vendidos} vendidos · ${primera.reservados} reservados · versión ${primera.version}`,
    );
    expect(deConteos.map((e) => e.estado)).toEqual([200, 304]);
    expect(segunda).toEqual(primera);

    // Azar sin reservar: los números siguen disponibles.
    const azar = await repo.alAzar(MOTO, 3, ['0700']);
    const estados = await Promise.all(azar.map((n) => repo.buscarNumero(MOTO, n)));
    informe(`azar (sin 0700): ${azar.join(', ')} → ${estados.map((e) => `${e.numero}:${e.estado}`).join(', ')}`);
    expect(azar).toHaveLength(3);
    expect(azar).not.toContain('0700');
    expect(estados.every((e) => e.estado === 'disponible')).toBe(true);

    // Suscripción por SSE: al menos un evento «conteos» (llega al conectar).
    const Fuente = (globalThis as { EventSource?: unknown }).EventSource;
    expect(typeof Fuente, 'Corre con NODE_OPTIONS=--experimental-eventsource para tener EventSource').toBe('function');
    const vistos: ConteosRifa[] = [];
    const errores: unknown[] = [];
    const llamadasAntes = anotado.estados.length;
    const cancelar = repo.suscribirConteos(
      MOTO,
      (c) => vistos.push(c),
      (e) => errores.push(e),
    );
    try {
      const limite = Date.now() + 10_000;
      while (vistos.length === 0 && Date.now() < limite) await new Promise((r) => setTimeout(r, 50));
    } finally {
      cancelar();
    }
    informe(
      `SSE: ${vistos.length} evento(s) · ${vistos.map((c) => `v${c.version} ${c.disponibles} disponibles (${c.enVivo})`).join(' | ')} · ` +
        `consultas de respaldo a /conteos: ${anotado.estados.length - llamadasAntes} · errores: ${errores.length}`,
    );
    expect(vistos.length).toBeGreaterThan(0);
    expect(vistos[0]?.rifaId).toBe(MOTO);
    // Llegó por eventos, no por consultas a /conteos.
    expect(anotado.estados.length).toBe(llamadasAntes);
  }, 60_000);

  it('C16 con una cuenta nueva de la prueba: cuenta, preferencias, datos, contacto y eliminación', async () => {
    const repo = crearRepositorioApi({ baseUrl: BASE, respaldo: crearRepositorioEjemplo() });
    const marca = Date.now().toString(36);
    const correo = `prueba.paquete.${marca}@ejemplo.com`;
    await repo.enviarCodigo(correo);
    const { existe } = await repo.verificarCodigo(correo, await codigoDelBuzon(correo));
    expect(existe).toBe(false);
    let eliminada = false;
    try {
      const documento = String(1_000_000_000 + Math.floor(Math.random() * 8_999_999_999)).slice(0, 10);
      const registrada = await repo.registrar({
        contacto: correo,
        nombre: 'Prueba',
        apellido: 'Paquete',
        tipoDocumento: 'CC',
        documento,
        mayorDeEdad: true,
        aceptaTerminos: true,
      });
      informe(`cuenta nueva: ${registrada.id} · ${correo} · doc …${registrada.documentoTerminaEn}`);

      const cuenta = await repo.cuenta();
      informe(`cuenta(): ${cuenta.comprador.nombre} ${cuenta.comprador.apellido} · notificaciones ${JSON.stringify(cuenta.notificaciones)}`);
      expect(cuenta.comprador.correo).toBe(correo);
      expect(cuenta.notificaciones.resultados).toBe(true);

      // Preferencias: `resultados` siempre queda activa.
      await repo.guardarNotificaciones({ ...cuenta.notificaciones, resultados: false, recordatorios: false, novedades: true, mensajes: false });
      const despues = (await repo.cuenta()).notificaciones;
      informe(`preferencias guardadas: ${JSON.stringify(despues)}`);
      expect(despues).toMatchObject({ resultados: true, recordatorios: false, novedades: true, mensajes: false });

      // Datos sueltos (sin boletos, el nombre sí cambia) e intereses.
      const cambiada = await repo.actualizarCuenta({ alias: `prueba.${marca}`, ciudad: 'Pereira', nombre: 'Prueba Dos' });
      await repo.guardarIntereses(['Tecnología', 'Motos']);
      const yo = await repo.sesion();
      informe(`datos: alias ${cambiada.alias} · ciudad ${cambiada.ciudad} · nombre ${cambiada.nombre} · intereses ${yo?.intereses.join(', ')}`);
      expect(cambiada).toMatchObject({ ciudad: 'Pereira', nombre: 'Prueba Dos' });
      expect(yo?.intereses).toEqual(expect.arrayContaining(['Tecnología', 'Motos']));

      // Cambio de correo con código (dos pasos).
      const nuevo = `prueba.paquete.${marca}.b@ejemplo.com`;
      await repo.pedirCambioContacto(nuevo);
      const malo = await repo.confirmarCambioContacto(nuevo, '000000').catch((e: unknown) => e);
      const conNuevo = await repo.confirmarCambioContacto(nuevo, await codigoDelBuzon(nuevo));
      informe(`contacto: código errado → ${malo instanceof ErrorDatos ? malo.codigo : 'sin error'} · correo nuevo ${conNuevo.correo}`);
      expect(conNuevo.correo).toBe(nuevo);

      // Sin boletos, la cuenta se elimina.
      await repo.eliminarCuenta();
      eliminada = true;
      informe(`cuenta eliminada · sesión: ${(await repo.sesion()) === null ? 'cerrada' : 'abierta'}`);
      expect(await repo.sesion()).toBeNull();
    } finally {
      if (!eliminada) {
        await repo.eliminarCuenta().catch((e: unknown) => informe(`no se pudo eliminar la cuenta de prueba: ${String(e)}`));
      }
    }
  }, 120_000);
});
