/** A3 · el certificado nuevo de una empresa, A7 · confirmar la cuenta bancaria de quien rifa, y A13 · las fotos que esperan antes de publicarse. */
import type { IdRifa, IdUsuario } from "../tipos/comun";
import type { CertificadoPorRevisar, CuentaBancariaRifador, FotoPorRevisar, LineaLeida, RepositorioCuentasFotos } from "../tipos/servidor";
import { falla, fechaHora, hecho, leido, motivoApi, obj, r, revisionDe, si, texto, type J, type Nucleo } from "./comun";

export const refDe = (url: unknown): string | undefined => /^\/archivos\/([^/]+)\/contenido$/.exec(texto(url) ?? "")?.[1];

/** Lo que el servidor leyó del papel frente a lo que escribió el rifador. */
export function lecturaDe(x: unknown): LineaLeida[] | undefined {
  if (!Array.isArray(x) || x.length === 0) return undefined;
  return x.map((l: J) => ({
    texto: texto(l.texto) ?? "",
    estado: l.estado === "coincide" || l.estado === "no_coincide" ? l.estado : "sin_leer",
    ...si("dice", texto(l.dice)),
  }));
}

export function cuentaDe(x: J): CuentaBancariaRifador {
  const estado = texto(x.estado);
  return {
    id: texto(x.id) ?? "",
    estado: estado === "confirmada" || estado === "devuelta" ? estado : "por_confirmar",
    estadoTexto: texto(x.estado_visible) ?? "",
    ...si("usuario", texto(x.usuario_codigo) as IdUsuario | undefined),
    rifador: texto(x.nombre_titular) ?? "",
    titular: texto(x.titular) ?? "",
    titularCoincide: x.titular_coincide === true,
    banco: texto(x.banco) ?? "",
    tipo: texto(x.tipo_visible) ?? "",
    ultimos4: texto(x.ultimos4) ?? "",
    ...si("certificacion", refDe(x.certificacion_url)),
    ...si("lectura", lecturaDe(x.lectura)),
    registrada: fechaHora(x.registrada_en) ?? "",
    ...si("confirmada", fechaHora(x.verificada_en)),
    ...si("devuelta", fechaHora(x.devuelta_en)),
    ...si("motivo", texto(x.motivo)),
    ...si("motivoDetalle", texto(x.motivo_detalle)),
    ...si("reviso", texto(x.revisada_por)),
  };
}

export function certificadoDe(x: J): CertificadoPorRevisar {
  const estado = texto(x.estado);
  return {
    id: texto(x.id) ?? "",
    estado: estado === "aprobada" || estado === "devuelta" ? estado : "en_revision",
    estadoTexto: texto(x.estado_visible) ?? "",
    ...si("usuario", texto(x.usuario_codigo) as IdUsuario | undefined),
    empresa: texto(x.nombre_titular) ?? "",
    ...si("nit", texto(x.nit)),
    ...si("representante", texto(x.representante_nombre)),
    ...si("nuevo", refDe(x.certificado_url)),
    ...si("vigente", refDe(x.certificado_actual_url)),
    ...si("lectura", lecturaDe(x.lectura)),
    enviado: fechaHora(x.enviada_en) ?? "",
    ...si("resuelto", fechaHora(x.resuelta_en)),
    ...si("motivo", texto(x.motivo)),
    ...si("motivoDetalle", texto(x.motivo_detalle)),
    ...si("reviso", texto(x.revisada_por)),
  };
}

export function fotoDe(x: J): FotoPorRevisar {
  const estado = texto(x.estado);
  const conversacion = obj(x.conversacion) ?? {};
  const quien = obj(x.subida_por) ?? {};
  return {
    codigo: texto(x.codigo) ?? "",
    estado: estado === "publicada" || estado === "rechazada" ? estado : "en_revision",
    que: texto(x.objeto_visible) ?? "",
    ...si("archivo", refDe(x.foto_url)),
    ...si("texto", texto(x.texto)),
    donde: texto(conversacion.nombre) ?? "",
    ...si("rifa", texto(x.rifa_codigo) as IdRifa | undefined),
    subio: { codigo: texto(quien.codigo) ?? "", nombre: texto(quien.nombre) ?? "" },
    subida: fechaHora(x.subida_en) ?? "",
    ...si("decidida", fechaHora(x.decidida_en)),
    ...si("motivo", texto(x.motivo)),
    ...si("motivoDetalle", texto(x.motivo_detalle)),
    ...si("revision", revisionDe(x.revision_automatica)),
  };
}

export function operacionesCuentasFotos(n: Nucleo): RepositorioCuentasFotos {
  return {
    async certificados(token, estado) {
      const s = await n.lectura(token, "perfiles.ver");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver los certificados.");
      return leido(async () => ({
        filas: (await n.todas(token, "/admin/certificados", { estado })).map(certificadoDe),
        puede: s.permisos.includes("perfiles.decidir") && !s.soloLectura,
      }));
    },
    decidirCertificado: (token, id, e) =>
      n.escribir(token, async () =>
        hecho(
          undefined,
          await n.pedir("POST", `/admin/certificados/${r(id)}/decision`, token, { cuerpo: { decision: e.aprobar ? "aprobar" : "devolver", ...(e.motivo ? motivoApi(e.motivo) : {}) } }),
          e.aprobar ? "Aprobaste el certificado. Ya reemplaza al anterior." : "Devolviste el certificado. Ya le avisamos qué debe corregir.",
        ),
      ),
    async cuentasBancarias(token, estado) {
      const s = await n.lectura(token, "cuentas.confirmar", "finanzas.ver");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver las cuentas bancarias.");
      return leido(async () => ({
        filas: (await n.todas(token, "/admin/cuentas-bancarias", { estado })).map(cuentaDe),
        puede: s.permisos.includes("cuentas.confirmar") && !s.soloLectura,
      }));
    },
    decidirCuentaBancaria: (token, id, e) =>
      n.escribir(token, async () =>
        hecho(
          undefined,
          await n.pedir("POST", `/admin/cuentas-bancarias/${r(id)}/decision`, token, { cuerpo: { decision: e.confirmar ? "confirmar" : "devolver", ...(e.motivo ? motivoApi(e.motivo) : {}) } }),
          e.confirmar ? "Confirmaste la cuenta. Ya puede recibir pagos." : "Devolviste la cuenta. Ya le avisamos qué debe corregir.",
        ),
      ),
    async fotosPorRevisar(token, estado) {
      const s = await n.lectura(token, "fotos.decidir");
      if (!s) return falla("sin_permiso", "Tu rol no puede ver las fotos.");
      return leido(async () => ({ filas: (await n.todas(token, "/admin/fotos", { estado })).map(fotoDe), puede: !s.soloLectura }));
    },
    decidirFoto: (token, codigo, e) =>
      n.escribir(token, async () =>
        hecho(
          undefined,
          await n.pedir("POST", `/admin/fotos/${r(codigo)}/decision`, token, {
            cuerpo: { decision: e.aprobar ? "aprobar" : "rechazar", ...(e.motivo ? motivoApi(e.motivo) : {}), ...(e.explicacion ? { motivo_detalle: e.explicacion } : {}) },
          }),
          e.aprobar ? "Publicaste la foto." : "Rechazaste la foto. Ya le avisamos a quien la subió.",
        ),
      ),
  };
}
