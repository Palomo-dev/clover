/** Estados de «Reclamos y fraude» (A09), con el tablero aprobado de cada uno. */
import { A, C, D, S, V, type Estado } from "./tipos.mts";

const R9 = "/reclamos";
const CASO = `${R9}?id=CS-0418`;
const ALERTA = `${R9}?pestana=alertas&id=CS-0423`;
const BLOQUEO = `${R9}?pestana=bloqueos&id=CS-0428`;
const CERRADO = `${R9}?pestana=cerrados`;

export const CASOS: Estado[] = [
  { nombre: "A09-soporte", persona: A, ruta: CASO, tablero: "Reclamos" },
  { nombre: "A09-esperando", persona: A, ruta: `${R9}?id=CS-0415`, tablero: "ReclamoEsperando" },
  { nombre: "A09-informacion", persona: A, ruta: `${R9}?id=CS-0421` },
  { nombre: "A09-sin-asignar", persona: A, ruta: `${R9}?id=CS-0419` },
  { nombre: "A09-solo-ver", persona: C, ruta: CASO },
  { nombre: "A09-moderacion", persona: S, ruta: BLOQUEO },
  { nombre: "A09-dialogo-resolver", persona: A, ruta: `${CASO}&accion=resolver`, tablero: "ReclamoResolver" },
  { nombre: "A09-dialogo-responder", persona: A, ruta: `${R9}?id=CS-0419&accion=resolver` },
  { nombre: "A09-dialogo-sin-accion", persona: A, ruta: `${CASO}&accion=cerrar-sin-accion`, tablero: "ReclamoSinAccion" },
  { nombre: "A09-dialogo-escalar", persona: A, ruta: `${CASO}&accion=escalar`, tablero: "ReclamoEscalar" },
  { nombre: "A09-dialogo-reasignar", persona: A, ruta: `${CASO}&accion=reasignar`, tablero: "ReclamoReasignar" },
  { nombre: "A09-dialogo-datos", persona: A, ruta: `${CASO}&accion=datos&usuario=US-100552` },
  { nombre: "A09-alerta", persona: A, ruta: ALERTA, tablero: "Alertas_" },
  { nombre: "A09-alerta-masiva", persona: A, ruta: `${R9}?pestana=alertas&id=CS-0425` },
  { nombre: "A09-alerta-rifador", persona: V, ruta: `${R9}?pestana=alertas&id=CS-0426` },
  { nombre: "A09-dialogo-alerta-escalar", persona: A, ruta: `${ALERTA}&accion=escalar`, tablero: "AlertaEscalar" },
  { nombre: "A09-dialogo-bloquear", persona: A, ruta: `${ALERTA}&accion=bloquear`, tablero: "AlertaBloquear" },
  { nombre: "A09-dialogo-descartar", persona: A, ruta: `${ALERTA}&accion=descartar`, tablero: "AlertaDescartar" },
  { nombre: "A09-bloqueada", persona: A, ruta: ALERTA, escenario: "a9-cuenta-bloqueada", aviso: "Cuenta bloqueada. Queda en la bitácora.", tablero: "AlertaBloqueada" },
  { nombre: "A09-dialogo-levantar-cuenta", persona: A, ruta: `${ALERTA}&accion=levantar-cuenta&usuario=US-104512`, escenario: "a9-cuenta-bloqueada", tablero: "CuentaLevantar" },
  { nombre: "A09-bloqueo", persona: A, ruta: BLOQUEO, tablero: "Bloqueos" },
  { nombre: "A09-bloqueo-telefono", persona: D, ruta: `${R9}?pestana=bloqueos&id=CS-0427` },
  { nombre: "A09-dialogo-bloqueo-resolver", persona: A, ruta: `${BLOQUEO}&accion=resolver`, tablero: "BloqueoResolver" },
  { nombre: "A09-dialogo-bloqueo-levantar", persona: A, ruta: `${BLOQUEO}&accion=levantar`, tablero: "BloqueoLevantar" },
  { nombre: "A09-cerrados", persona: A, ruta: CERRADO, tablero: "ReclamosCerrados" },
  { nombre: "A09-cerrados-pagina-2", persona: A, ruta: `${CERRADO}&pagina=2` },
  { nombre: "A09-ingreso-bloqueado", persona: A, ruta: `${CERRADO}&id=CS-0414`, tablero: "AlertaCerrada" },
  { nombre: "A09-bloqueo-cerrado", persona: A, ruta: `${CERRADO}&id=CS-0422`, tablero: "BloqueoCerrado" },
  { nombre: "A09-filtros", persona: A, ruta: `${R9}?filtros=1`, tablero: "ReclamosFiltros" },
  { nombre: "A09-filtros-cerrados", persona: A, ruta: `${CERRADO}&filtros=1&tipo=alertas` },
  { nombre: "A09-sin-resultados", persona: A, ruta: `${R9}?q=zzzz` },
  { nombre: "A09-no-existe", persona: A, ruta: `${R9}?id=CS-9999` },
  { nombre: "A09-al-dia", persona: A, ruta: R9, escenario: "a9-al-dia", tablero: "ReclamosAlDia" },
];
