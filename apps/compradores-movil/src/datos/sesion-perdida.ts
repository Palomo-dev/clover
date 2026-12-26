/**
 * El servidor dejó de aceptar la sesión: `reemplazada` = se abrió Clover en otro dispositivo (hay una sola sesión por
 * cuenta); `vencida` = pasó el plazo o se cerró. El repositorio avisa y `ProveedorApp` quita la sesión de la app.
 */
export type MotivoSesionPerdida = "reemplazada" | "vencida";

const oyentes = new Set<(motivo: MotivoSesionPerdida) => void>();

export function avisarSesionPerdida(motivo: MotivoSesionPerdida): void {
  for (const oyente of [...oyentes]) oyente(motivo);
}

export function alPerderSesion(oyente: (motivo: MotivoSesionPerdida) => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}
