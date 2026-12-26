import { CONTRASENA_ENSAYO } from "../../src/datos/ejemplo/equipo.ts";
import { A, D, type Estado } from "./tipos.mts";

export const MARCO: Estado[] = [
  { nombre: "AVISO-ancho", persona: A, ruta: "/perfiles", completa: false },
  { nombre: "AVISO-exito", persona: A, ruta: "/perfiles", aviso: "Listo. Aprobaste el perfil de Andrés Muñoz.", completa: false },
  { nombre: "MENU-contraido-burbuja", persona: A, ruta: "/tablero", completa: false, hacer: `(async () => { document.querySelector('nav[aria-label="Panel"] button[aria-expanded]').click(); await new Promise((r) => setTimeout(r, 400)); document.querySelector('nav[aria-label="Panel"] a[href="/perfiles"]').focus(); })()` },
  { nombre: "ERR-403", persona: A, ruta: "/sin-permiso", completa: false },
  { nombre: "ERR-404", persona: A, ruta: "/no-existe", completa: false },
  { nombre: "A01-usuario", ruta: "/ingreso", tablero: "Ingreso" },
  { nombre: "A01-mal", ruta: "/ingreso", tablero: "IngresoMal", hacer: `(async () => { await new Promise((r) => setTimeout(r, 2500)); document.querySelector('#a1-usuario').value = 'agomez'; document.querySelector('#a1-clave').value = 'no-es-esta'; document.querySelector('form').requestSubmit(); await new Promise((r) => setTimeout(r, 1500)); })()` },
  { nombre: "A01-olvido", ruta: "/ingreso", tablero: "IngresoOlvido", hacer: `[...document.querySelectorAll('button')].find((b) => b.textContent.includes('Olvidaste')).click()` },
  { nombre: "A01-codigo", ruta: "/ingreso?paso=codigo&usuario=agomez", tablero: "IngresoCodigo" },
  { nombre: "A01-codigo-mal", ruta: "/ingreso", tablero: "IngresoCodigoMal", hacer: `(async () => {
    const espera = (ms) => new Promise((r) => setTimeout(r, ms));
    const pon = (c, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(c, v); c.dispatchEvent(new Event('input', { bubbles: true })); };
    await espera(1500);
    pon(document.querySelector('[name=usuario]'), 'agomez');
    pon(document.querySelector('[name=contrasena]'), ${JSON.stringify(CONTRASENA_ENSAYO)});
    document.querySelector('form').requestSubmit();
    await espera(2000);
    document.querySelectorAll('form input[inputmode=numeric]').forEach((c) => pon(c, '9'));
    await espera(300);
    if (!document.querySelector('.cl-campo__error, #a1-error-codigo')) document.querySelector('form').requestSubmit();
    await espera(1500);
  })()` },
  { nombre: "A01-sin-app", ruta: "/ingreso?paso=codigo&usuario=agomez", tablero: "IngresoSinApp", hacer: `[...document.querySelectorAll('button')].find((b) => b.textContent.includes('No tienes')).click()` },
  { nombre: "A01-bloqueada", ruta: "/ingreso?paso=bloqueada&usuario=agomez", tablero: "IngresoBloqueada" },
  { nombre: "A01-inactividad", ruta: "/ingreso?motivo=inactividad", tablero: "IngresoInactividad" },
  { nombre: "A01-reemplazada", ruta: "/ingreso?motivo=reemplazada", tablero: "IngresoReemplazada" },
  { nombre: "A02-tablero", persona: A, ruta: "/tablero" },
  { nombre: "A02-tablero-superadmin", persona: D, ruta: "/tablero" },
  { nombre: "A02-descartar", persona: A, ruta: "/tablero?accion=descartar&alerta=AL-0101" },
  { nombre: "A02-ventas-suspendidas", persona: D, ruta: "/tablero", escenario: "a11-ventas-suspendidas" },
];
