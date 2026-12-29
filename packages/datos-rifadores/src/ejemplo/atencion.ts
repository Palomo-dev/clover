/** Mensajes, grupos, preguntas ocultas y soporte de ejemplo. Todo cambia en memoria, sobre las mismas listas del repositorio. */
import { ErrorRepositorio } from '../repositorio';
import type { DetalleCaso, FichaComprador, Invitable, MensajeCaso, MiembroGrupo, PreguntaOculta, ServiciosAtencion } from '../servicios/atencion';
import type { Grupo } from '../tipos';
import type { ContextoEjemplo } from './contexto';

const RIFA = 'RF-00142';
const HOY = '2026-11-30';
const AHORA = `${HOY}T09:41:00-05:00`;
const RESPONDER_ANTES = '2026-12-01T18:00:00-05:00';

type Ficha = Omit<FichaComprador, 'conversacionId' | 'alias'>;
const compra = (titulo: string, boletos: number[], rifaId = RIFA, estado = 'en_venta'): FichaComprador['compras'][number] => ({ rifaId, titulo, estado, boletos: boletos.length, numeros: boletos, pagado: boletos.length * (rifaId === RIFA ? 80_000 : 40_000) });
const MOTO = 'Moto Yamaha MT-03 2027';
/** Por alias. Quien no esté aquí sale sin compras. */
const FICHAS: Record<string, Ficha> = {
  'laura.r': {
    enCloverDesde: 2026,
    teSigueDesde: '2026-09-14T10:00:00-05:00',
    compras: [compra(MOTO, [427]), compra('Moto Honda CB190R 2026', [118, 119], 'RF-00121', 'liquidada'), compra('Moto Suzuki Gixxer 150 2026', [77], 'RF-00098', 'liquidada')],
    primeraCompra: '2026-06-03T19:20:00-05:00',
  },
  'diana.s': { enCloverDesde: 2026, teSigueDesde: null, compras: [compra(MOTO, [51])], primeraCompra: '2026-11-12T08:30:00-05:00' },
  juanca88: { enCloverDesde: 2025, teSigueDesde: '2026-10-02T12:00:00-05:00', compras: [compra(MOTO, [313])], primeraCompra: '2026-11-29T12:14:00-05:00' },
};

const GENTE: Record<string, MiembroGrupo[]> = {
  'GR-1': [
    { persona: 'US-100', nombre: 'Motos del Valle', rol: 'creador', soyYo: true, puedoSacar: false },
    { persona: 'US-101', nombre: 'andres.m', rol: 'administrador', soyYo: false, puedoSacar: true },
    { persona: 'US-102', nombre: 'laura.r', rol: 'miembro', soyYo: false, puedoSacar: true },
    { persona: 'US-103', nombre: 'juanca88', rol: 'miembro', soyYo: false, puedoSacar: true },
    { persona: 'US-104', nombre: 'pao.v', rol: 'miembro', soyYo: false, puedoSacar: true },
  ],
  'GR-2': [
    { persona: 'US-105', nombre: 'sofi.r', rol: 'creador', soyYo: false, puedoSacar: false },
    { persona: 'US-100', nombre: 'Motos del Valle', rol: 'administrador', soyYo: true, puedoSacar: false },
    { persona: 'US-106', nombre: 'diana.s', rol: 'miembro', soyYo: false, puedoSacar: true },
  ],
};
const SEGUIDORES: readonly [persona: string, nombre: string, rifas: number, recibe?: false][] = [
  ['US-102', 'laura.r', 3],
  ['US-103', 'juanca88', 2],
  ['US-106', 'diana.s', 1],
  ['US-107', 'carlos.q', 1],
  ['US-108', 'mafe_23', 1],
  ['US-109', 'jdavid', 0],
  ['US-104', 'pao.v', 0],
  ['US-105', 'sofi.r', 0],
  ['US-110', 'nico.t', 0, false],
];

const HILOS: Record<string, MensajeCaso[]> = {
  'SP-2031': [
    { id: 'MC-1', autor: 'yo', nombre: 'Tú', texto: 'Cambiamos de banco. ¿Cómo registro la cuenta nueva para los desembolsos?', adjuntos: 1, instante: '2026-10-05T10:12:00-05:00' },
    { id: 'MC-2', autor: 'equipo', nombre: 'Equipo de soporte de Clover', texto: 'Hola. Regístrala en Perfil, Cuenta bancaria, con la certificación del banco. La revisamos en 1 día hábil.', adjuntos: 0, instante: '2026-10-05T15:40:00-05:00' },
    { id: 'MC-3', autor: 'yo', nombre: 'Tú', texto: 'Listo, ya quedó. Gracias.', adjuntos: 0, instante: '2026-10-06T09:05:00-05:00' },
  ],
  'SP-2207': [
    { id: 'MC-4', autor: 'yo', nombre: 'Tú', texto: 'Me devolvieron la factura de la moto porque no se lee el valor. ¿Sirve una foto?', adjuntos: 1, instante: '2026-11-12T11:02:00-05:00' },
    { id: 'MC-5', autor: 'equipo', nombre: 'Equipo de soporte de Clover', texto: 'Sí, si se ven completos quién vende, a nombre de quién está, el premio y su valor. ¿Nos la envías por aquí?', adjuntos: 0, instante: '2026-11-12T16:25:00-05:00' },
  ],
};

export function crearAtencionEjemplo({ esperar, intentar, nuevoId, rifador, conversaciones, mensajes, grupos, preguntas, casos, fotos, entraron }: ContextoEjemplo): ServiciosAtencion {
  const miembros = new Map(Object.entries(GENTE).map(([id, lista]) => [id, lista.map((m) => (m.soyYo ? { ...m, nombre: rifador.nombre } : { ...m }))]));
  const invitados = new Map<string, Set<string>>();
  const ocultas: PreguntaOculta[] = [];
  const hilos = new Map(Object.entries(HILOS).map(([id, l]) => [id, l.map((m) => ({ ...m }))]));
  const cierres = new Map<string, string>([['SP-2031', '2026-10-06T09:05:00-05:00']]);

  const noEsta = (que: string, codigo: string) => new ErrorRepositorio('no-encontrado', `No encontramos ${que}.`, codigo);
  const grupo = (id: string): Grupo => {
    const g = grupos.find((x) => x.id === id);
    if (!g) throw noEsta('ese grupo', 'GRUPO_NO_ENCONTRADO');
    return g;
  };
  const gente = (id: string): MiembroGrupo[] => {
    grupo(id);
    const lista = miembros.get(id) ?? [{ persona: 'US-100', nombre: rifador.nombre, rol: 'creador', soyYo: true, puedoSacar: false }];
    for (const e of entraron.splice(0)) {
      const suya = miembros.get(e.grupo) ?? (e.grupo === id ? lista : []);
      miembros.set(e.grupo, [...suya, { persona: e.persona, nombre: e.nombre, rol: 'miembro', soyYo: false, puedoSacar: true }]);
    }
    const quedan = miembros.get(id) ?? lista;
    miembros.set(id, quedan);
    return quedan;
  };
  const con = <T extends { nombre: string }>(lista: readonly T[], q?: string) => lista.filter((x) => x.nombre.toLowerCase().includes((q ?? '').trim().toLowerCase()));
  const abiertoG = (g: Grupo) => {
    if (g.cerrado) throw new ErrorRepositorio('invalido', 'Este grupo está en revisión o ya está cerrado.', 'GRUPO_EN_REVISION');
    return g;
  };
  const detalle = (id: string): DetalleCaso => {
    const c = casos.find((x) => x.id === id);
    if (!c) throw noEsta('ese caso', 'CASO_NO_ENCONTRADO');
    const mios = hilos.get(id) ?? [];
    const situacion = c.estado === 'Cerrado' ? 'cerrado' : c.estado === 'Respondido' ? 'esperando_usuario' : 'abierto';
    return {
      ...c,
      situacion,
      estadoTexto: situacion === 'cerrado' ? 'Cerrado por ti' : situacion === 'abierto' ? 'Abierto' : 'Esperando tu respuesta',
      abierto: situacion !== 'cerrado',
      cerradoEn: cierres.get(id) ?? null,
      mensajes: mios,
    };
  };
  const agregar = (id: string, texto: string, adjuntos: number) => {
    const m: MensajeCaso = { id: nuevoId('MC'), autor: 'yo', nombre: 'Tú', texto, adjuntos, instante: AHORA };
    hilos.set(id, [...(hilos.get(id) ?? []), m]);
  };

  return {
    ajustarConversacion: (id, c) =>
      intentar(() => {
        const x = conversaciones.find((y) => y.id === id);
        // Un grupo sin conversación propia en el ejemplo: no hay nada que cambiar.
        if (!x) return;
        if (c.archivada && (x.tipo === 'canal' || (x.tipo === 'grupo' && grupos.some((g) => g.nombre === x.titulo && g.rol !== 'Miembro')))) {
          throw new ErrorRepositorio('invalido', x.tipo === 'canal' ? 'Los canales no se archivan. Puedes silenciarlos.' : 'No se archiva un grupo que administras. Puedes silenciarlo.', 'NO_SE_ARCHIVA');
        }
        if (c.silenciada !== undefined) x.silenciada = c.silenciada;
        if (c.archivada !== undefined) x.archivada = c.archivada;
        if (c.noLeida !== undefined) x.sinLeer = c.noLeida ? Math.max(1, x.sinLeer) : 0;
      }),
    leerFotoMensaje: (ref) =>
      intentar(() => {
        const f = fotos.get(ref);
        if (!f) throw noEsta('esa foto', 'FOTO_NO_ENCONTRADA');
        return f;
      }),
    listarArchivadas: () => esperar(conversaciones.filter((c) => c.archivada)),
    obtenerFichaComprador: (id) =>
      intentar(() => {
        const c = conversaciones.find((x) => x.id === id && x.tipo === 'comprador');
        if (!c) throw noEsta('a esta persona', 'PERFIL_NO_DISPONIBLE');
        return { conversacionId: id, alias: c.titulo, ...(FICHAS[c.titulo] ?? { enCloverDesde: 2026, teSigueDesde: null, compras: [], primeraCompra: null }) };
      }),
    listarBloqueados: () => intentar(() => conversaciones.filter((c) => c.bloqueada).map((c) => ({ persona: c.id, alias: c.titulo, desde: c.instante }))),
    desbloquearPersona: (persona) =>
      intentar(() => {
        const c = conversaciones.find((x) => x.id === persona);
        if (c) c.bloqueada = false;
      }),
    borrarNovedad: (_rifaId, novedadId) => {
      const i = mensajes.findIndex((m) => m.id === novedadId);
      if (i >= 0) mensajes.splice(i, 1);
      return esperar(undefined);
    },

    leerFotoPerfil: () => Promise.reject(noEsta('esa foto', 'FOTO_NO_ENCONTRADA')),
    leerFotoGrupo: (id) =>
      intentar(() => {
        const f = fotos.get(id);
        if (!f) throw noEsta('esa foto', 'FOTO_NO_ENCONTRADA');
        return f;
      }),
    listarMiembrosGrupo: (id, q) => intentar(() => con(gente(id), q)),
    listarInvitables: (id, q) =>
      intentar(() => {
        const adentro = new Set(gente(id).map((m) => m.persona));
        return con(
          SEGUIDORES.map(([persona, nombre, rifas, recibe]): Invitable => ({ persona, nombre, rifas, recibe: recibe ?? true, estado: adentro.has(persona) ? 'adentro' : invitados.get(id)?.has(persona) ? 'invitado' : 'fuera' })),
          q,
        );
      }),
    invitarAlGrupo: (id, personas) =>
      intentar(() => {
        abiertoG(grupo(id));
        const ya = invitados.get(id) ?? new Set<string>();
        const nuevas = personas.filter((p) => !ya.has(p));
        nuevas.forEach((p) => ya.add(p));
        invitados.set(id, ya);
        return { invitadas: nuevas.length, fuera: personas.filter((p) => !nuevas.includes(p)).map((persona) => ({ persona, razon: 'ya_invitado' })) };
      }),
    crearEnlaceGrupo: (id, dias) =>
      intentar(() => {
        const g = abiertoG(grupo(id));
        g.enlace = '/g/000000';
        return { url: g.enlace, vence: new Date(Date.parse(AHORA) + dias * 86_400_000).toISOString() };
      }),
    quitarEnlaceGrupo: (id) => intentar(() => void delete grupo(id).enlace),
    sacarDelGrupo: (id, persona) =>
      intentar(() => {
        const lista = gente(id);
        if (!lista.some((m) => m.persona === persona && m.puedoSacar)) throw noEsta('a esa persona en el grupo', 'MIEMBRO_NO_ENCONTRADO');
        miembros.set(id, lista.filter((m) => m.persona !== persona));
        grupo(id).miembros -= 1;
      }),
    cambiarRolGrupo: (id, persona, rol) =>
      intentar(() => {
        const m = gente(id).find((x) => x.persona === persona);
        if (!m) throw noEsta('a esa persona en el grupo', 'MIEMBRO_NO_ENCONTRADO');
        m.rol = rol;
      }),
    editarGrupo: (id, cambios) => intentar(() => Object.assign(abiertoG(grupo(id)), cambios)),
    cerrarGrupo: (id) =>
      intentar(() => {
        const g = abiertoG(grupo(id));
        if (g.rol !== 'Creador') throw new ErrorRepositorio('no-autorizado', 'Solo quien creó el grupo puede cerrarlo.', 'SIN_PERMISO');
        g.cerrado = true;
        delete g.enlace;
      }),
    salirDelGrupo: (id) => intentar(() => void grupos.splice(grupos.indexOf(grupo(id)), 1)),

    listarPreguntasOcultas: () => esperar(ocultas),
    ocultarPregunta: (id, motivo) =>
      intentar(() => {
        const i = preguntas.findIndex((p) => p.id === id);
        const p = preguntas[i];
        if (!p) throw noEsta('esa pregunta', 'PREGUNTA_NO_ENCONTRADA');
        preguntas.splice(i, 1);
        ocultas.unshift({ ...p, ...(motivo ? { motivo } : {}), puedesMostrarla: true });
      }),
    mostrarPregunta: (id) =>
      intentar(() => {
        const i = ocultas.findIndex((p) => p.id === id);
        const p = ocultas[i];
        if (!p) throw noEsta('esa pregunta', 'PREGUNTA_NO_ENCONTRADA');
        if (!p.puedesMostrarla) throw new ErrorRepositorio('invalido', 'La ocultó Clover. Si crees que es un error, escríbenos.', 'OCULTA_POR_CLOVER');
        const { puedesMostrarla: _si, motivo: _motivo, ...pregunta } = p;
        ocultas.splice(i, 1);
        // Vuelve a su lugar: las más nuevas primero.
        const antes = preguntas.findIndex((x) => x.instante < pregunta.instante);
        preguntas.splice(antes < 0 ? preguntas.length : antes, 0, pregunta);
      }),

    reportarPregunta: () => esperar(undefined),

    abrirCasoConCapturas: ({ tema, texto, rifaId, capturas }) =>
      intentar(() => {
        const mayor = Math.max(0, ...casos.map((c) => Number(c.id.replace(/\D/g, '')) || 0));
        const id = `SP-${mayor + 1}`;
        casos.unshift({ id, asunto: tema, estado: 'Abierto', fecha: HOY, respuestaAntesDe: RESPONDER_ANTES, ...(rifaId ? { rifaId } : {}) });
        agregar(id, texto, capturas.length);
        return detalle(id);
      }),
    obtenerCaso: (id) => intentar(() => detalle(id)),
    responderCaso: (id, texto, capturas = []) =>
      intentar(() => {
        const c = casos.find((x) => x.id === id);
        if (!c) throw noEsta('ese caso', 'CASO_NO_ENCONTRADO');
        if (c.estado === 'Cerrado') throw new ErrorRepositorio('invalido', 'Este caso ya está cerrado. Si necesitas algo más, abre uno nuevo.', 'CASO_CERRADO');
        agregar(id, texto.trim(), capturas.length);
        Object.assign(c, { estado: 'Abierto', respuestaAntesDe: RESPONDER_ANTES });
        return detalle(id);
      }),
    cerrarCaso: (id) =>
      intentar(() => {
        const c = casos.find((x) => x.id === id);
        if (!c) throw noEsta('ese caso', 'CASO_NO_ENCONTRADO');
        c.estado = 'Cerrado';
        delete c.respuestaAntesDe;
        cierres.set(id, AHORA);
        return detalle(id);
      }),
  };
}
