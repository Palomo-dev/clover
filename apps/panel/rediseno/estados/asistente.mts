/** A16 Calidad del asistente. */
import { D, S, V, type Estado } from "./tipos.mts";

const a = (nombre: string, consulta: string, tablero: string, mas: Partial<Estado> = {}): Estado => ({ nombre: `A16-${nombre}`, persona: S, ruta: `/asistente${consulta}`, tablero, ...mas });

export const ASISTENTE: Estado[] = [
  a("conversacion", "", "Asistente"),
  a("automatica", "?id=AS-02826", "AsistenteAutomatica"),
  a("sin-asignar", "?id=AS-02833", "AsistenteUbicacion"),
  a("tarjeta", "?id=AS-02820", "AsistenteTarjeta"),
  a("otra-persona", "?id=AS-02836", "Asistente", { persona: D }),
  a("solo-ver", "?id=AS-02836", "Asistente", { persona: V }),
  a("corregidas", "?pestana=corregidas", "AsistenteCorregidas"),
  a("escaladas", "?pestana=escaladas", "AsistenteEscaladas"),
  a("consumo", "?pestana=consumo", "AsistenteConsumo"),
  a("consumo-rifadores", "?pestana=consumo&tipo=rifador", "AsistenteConsumo"),
  a("consumo-nadie", "?pestana=consumo&q=zzz", "AsistenteConsumo"),
  a("guardar", "?accion=guardar", "AsistenteGuardar"),
  a("guardar-tema", "?id=AS-02826&accion=guardar", "AsistenteGuardarTema"),
  a("escalar", "?accion=escalar", "AsistenteEscalar"),
  a("escalar-automatica", "?id=AS-02826&accion=escalar", "AsistenteEscalar"),
  a("sin-cambios", "?id=AS-02820&accion=sin-cambios", "AsistenteSinCambios"),
  a("limite", "?pestana=consumo&id=US-102118&accion=limite", "AsistenteLimite"),
  a("filtros", "?filtros=1&riesgo=medio", "AsistenteFiltros"),
  a("sin-resultados", "?q=zzz", "AsistenteFiltros"),
  a("vacia", "", "AsistenteAlDia", { escenario: "a16-vacia" }),
];
