/**
 * Repositorio de ejemplo: une el contexto común con los tres grupos.
 * No lo importes desde las pantallas: usa `obtenerRepositorio()` de datos/index.ts.
 */
import type { Repositorio } from "../repositorio";
import type { ClavePersona, Pendientes, Sesion } from "../tipos/comun";
import { crearContexto, huellaDeEjemplo, type Contexto } from "./contexto";
import { CODIGO_ENSAYO, CONTRASENA_ENSAYO, DESTINO_CODIGO, EQUIPO, INTENTOS_MAXIMOS } from "./equipo";
import { FESTIVOS_EJEMPLO } from "./parametros";
import { RIFAS_COMUNES } from "./rifas";
import { USUARIOS_COMUNES } from "./usuarios";
import { BITACORA_OPERACION, RIFAS_OPERACION, USUARIOS_OPERACION, crearOperacion } from "./operacion";
import { BITACORA_DINERO, RIFAS_DINERO, USUARIOS_DINERO, crearDinero } from "./dinero";
import { OPERACIONES_SERVIDOR, type RepositorioServidor } from "../tipos/servidor";
import { BITACORA_MODERACION, RIFAS_MODERACION, USUARIOS_MODERACION, crearModeracion } from "./moderacion";

const PENDIENTES_VACIOS: Pendientes = {
  A3: 0, A4: 0, A5: 0, A6: 0, A7: 0, A8: 0, A9: 0, A13: 0, A14: 0, A15: 0, A16: 0,
};

export function crearRepositorioEjemplo(entorno: Sesion["entorno"]): Repositorio & { ctx: Contexto } {
  const ctx = crearContexto(entorno);
  for (const r of [...RIFAS_COMUNES, ...RIFAS_OPERACION, ...RIFAS_DINERO, ...RIFAS_MODERACION]) {
    if (ctx.rifas.has(r.id)) throw new Error(`Rifa repetida en los datos de ejemplo: ${r.id}`);
    ctx.rifas.set(r.id, structuredClone(r));
  }
  for (const u of [...USUARIOS_COMUNES, ...USUARIOS_OPERACION, ...USUARIOS_DINERO, ...USUARIOS_MODERACION]) {
    if (ctx.usuarios.has(u.id)) throw new Error(`Usuario repetido en los datos de ejemplo: ${u.id}`);
    ctx.usuarios.set(u.id, structuredClone(u));
  }
  const semilla = [...BITACORA_OPERACION, ...BITACORA_DINERO, ...BITACORA_MODERACION].sort(
    (a, b) => new Date(a.cuando).getTime() - new Date(b.cuando).getTime(),
  );
  // Ids: los que la semilla trae (los del diseño, como BT-0048213) se respetan; los demás
  // se numeran en orden saltándose los reservados, empezando antes del primer id del
  // diseño para que los registros anteriores queden por debajo. Nunca se repiten.
  const num = (id: string) => Number(id.replace(/\D/g, ""));
  const reservados = new Set(semilla.flatMap((r) => (r.id ? [num(r.id)] : [])));
  const primeroPropio = semilla.findIndex((r) => r.id);
  const idPropio = semilla[primeroPropio]?.id;
  let n = idPropio ? Math.max(0, num(idPropio) - primeroPropio - 1) : ctx.ultimoId;
  for (const r of semilla) {
    let id = r.id;
    if (id) {
      n = Math.max(n, num(id));
    } else {
      do n += 1;
      while (reservados.has(n));
      id = `BT-${String(n).padStart(7, "0")}`;
    }
    const previa = ctx.bitacora.at(-1)?.huella ?? "";
    ctx.bitacora.push({ ...r, id, huella: huellaDeEjemplo(previa + id + r.cuando + r.accion) });
  }
  ctx.ultimoId = Math.max(ctx.ultimoId, n, ...reservados);


  const operacion = crearOperacion(ctx);
  const dinero = crearDinero(ctx);
  const moderacion = crearModeracion(ctx);
  const pendientesVivos = (): Pendientes => ({
    ...PENDIENTES_VACIOS,
    ...operacion.pendientes(),
    ...dinero.pendientes(),
    ...moderacion.pendientes(),
  });
  ctx.pendientesVivos = pendientesVivos;

  const intentos = new Map<string, { clave: ClavePersona; fallos: number }>();
  const fallosPorUsuario = new Map<string, number>();
  let contador = 0;

  // Lo que solo existe en el servidor (respaldos, regalos, revisión automática…): aquí no se inventa.
  const soloServidor = Object.fromEntries(
    OPERACIONES_SERVIDOR.map((k) => [k, () => Promise.resolve({ ok: false, error: "estado_invalido", mensaje: "Con datos de ejemplo esta parte no está disponible." })]),
  ) as unknown as RepositorioServidor;

  return {
    ctx,
    ...soloServidor,
    ...operacion.repo,
    ...dinero.repo,
    ...moderacion.repo,

    async ingresar(usuario, contrasena) {
      const clave = usuario.trim().toLowerCase();
      const p = EQUIPO.find((x) => x.clave === clave);
      const fallos = fallosPorUsuario.get(clave) ?? 0;
      if (fallos >= INTENTOS_MAXIMOS) {
        return { ok: false, error: "cuenta_bloqueada", mensaje: "Tu cuenta quedó bloqueada por seguridad." };
      }
      if (!p || contrasena !== CONTRASENA_ENSAYO) {
        fallosPorUsuario.set(clave, fallos + 1);
        const quedan = INTENTOS_MAXIMOS - fallos - 1;
        // A-07: al bloquearse la cuenta, soporte abre una alerta en A9.
        if (quedan <= 0 && p) {
          ctx.enlaces.alertaIngresoBloqueado?.({
            persona: p.clave,
            canal: "panel",
            motivo: `${INTENTOS_MAXIMOS} contraseñas fallidas seguidas`,
            intentos: INTENTOS_MAXIMOS,
          });
        }
        return quedan <= 0
          ? { ok: false, error: "cuenta_bloqueada", mensaje: "Tu cuenta quedó bloqueada por seguridad." }
          : {
              ok: false,
              error: "credenciales",
              mensaje: `El usuario o la contraseña no coinciden. Te quedan ${quedan} intentos.`,
            };
      }
      const intento = `IN-${++contador}-${Date.now().toString(36)}`;
      intentos.set(intento, { clave: p.clave, fallos: 0 });
      return {
        ok: true,
        mensaje: "Te enviamos un código.",
        valor: { intento, destino: DESTINO_CODIGO[p.clave], intentosRestantes: INTENTOS_MAXIMOS - fallos },
      };
    },

    async verificarCodigo(intento, codigo) {
      const i = intentos.get(intento);
      if (!i) return { ok: false, error: "codigo_invalido", mensaje: "El código venció. Vuelve a ingresar." };
      if (codigo.trim() !== CODIGO_ENSAYO) {
        i.fallos += 1;
        if (i.fallos >= 3) intentos.delete(intento);
        return { ok: false, error: "codigo_invalido", mensaje: "El código no coincide. Revisa e inténtalo de nuevo." };
      }
      intentos.delete(intento);
      const token = `SE-${++contador}-${Math.random().toString(36).slice(2)}`;
      ctx.sesiones.set(token, i.clave);
      fallosPorUsuario.delete(i.clave);
      ctx.registrar({ actor: { tipo: "persona", clave: i.clave }, accion: "Ingresó al panel", pantalla: "A1", cuando: ctx.ahora() });
      return { ok: true, valor: { token }, mensaje: "Ingresaste." };
    },

    async sesion(token) {
      return ctx.sesionDe(token);
    },

    async motivoCierre() {
      // Las sesiones de ejemplo no se cierran por inactividad.
      return null;
    },

    async salir(token) {
      ctx.sesiones.delete(token);
    },

    async equipo() {
      return EQUIPO;
    },

    async parametros() {
      return ctx.parametros;
    },

    async festivos() {
      return FESTIVOS_EJEMPLO;
    },

    async pendientes() {
      return pendientesVivos();
    },

    async rifa(id) {
      return ctx.rifas.get(id) ?? null;
    },

    async usuario(id) {
      return ctx.usuarios.get(id) ?? null;
    },

    async bitacora(f) {
      let lista = [...ctx.bitacora].reverse();
      if (f.rifa) lista = lista.filter((r) => r.rifa === f.rifa);
      if (f.usuario) lista = lista.filter((r) => r.usuario === f.usuario);
      if (f.persona) lista = lista.filter((r) => r.actor.tipo === "persona" && r.actor.clave === f.persona);
      const { desde, hasta } = f;
      if (desde) lista = lista.filter((r) => new Date(r.cuando) >= new Date(desde));
      if (hasta) lista = lista.filter((r) => new Date(r.cuando) <= new Date(hasta));
      if (f.busqueda) {
        const q = f.busqueda.toLowerCase();
        lista = lista.filter((r) =>
          `${r.id} ${r.accion} ${r.detalle ?? ""} ${r.rifa ?? ""} ${r.usuario ?? ""} ${r.objeto ?? ""}`.toLowerCase().includes(q),
        );
      }
      const porPagina = f.porPagina ?? 25;
      const pagina = f.pagina ?? 1;
      return {
        elementos: lista.slice((pagina - 1) * porPagina, pagina * porPagina),
        total: lista.length,
        pagina,
        porPagina,
      };
    },
  };
}
