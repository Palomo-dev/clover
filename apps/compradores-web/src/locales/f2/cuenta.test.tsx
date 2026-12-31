/**
 * C16 · Cuenta y soporte con un repositorio falso: datos sueltos (`datos_nominativos`), cambio de correo con código
 * (`destino_en_uso`, `codigo_invalido`), preferencias (`resultados` fija) y eliminar la cuenta con sus reglas.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ErrorDatos, type Comprador, type RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({
  repo: null as unknown as RepositorioCompradores,
  comprador: null as unknown,
  salir: null as unknown as () => Promise<void>,
  navegar: null as unknown as (ruta: string) => void,
  push: null as unknown as (ruta: string) => void,
  params: {} as Record<string, string>,
  busqueda: '',
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => h.params,
  useSearchParams: () => new URLSearchParams(h.busqueda),
  usePathname: () => '/perfil/cuenta',
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: h.comprador, cargando: false, refrescar: async () => {}, salir: h.salir, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/locales/f2/piezas', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  navegarCompleto: (ruta: string) => h.navegar(ruta),
}));

import { CuentaYSoporte } from './cuenta';
import { PaginaEliminarCuenta } from './cuenta-paginas';
import { PaginaPreguntas } from './preguntas';
import { PaginaReclamo, PaginaReclamoDetalle, PaginaReclamos } from './reclamos';

/** El repositorio de ejemplo (sin latencia) con las operaciones de C16 en manos de la prueba. */
async function preparar(cambios: Partial<Record<keyof RepositorioCompradores, unknown>> = {}, pagina: ReactNode = <CuentaYSoporte />, titulo = 'Tus datos') {
  const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true });
  const laura = (await base.cuenta()).comprador;
  const falsos: Record<string, unknown> = {
    guardarNotificaciones: vi.fn(async () => {}),
    ...cambios,
  };
  h.repo = new Proxy(base, {
    get: (objetivo, clave, receptor) => (typeof clave === 'string' && clave in falsos ? falsos[clave] : Reflect.get(objetivo, clave, receptor)),
  });
  h.comprador = laura;
  h.salir = vi.fn(async () => {});
  h.navegar = vi.fn();
  h.push = vi.fn();
  render(pagina);
  await screen.findAllByRole('heading', { name: titulo }, { timeout: 5000 });
  return { laura, falsos };
}

const dialogo = () => screen.getByRole('dialog');

beforeEach(() => {
  window.sessionStorage.clear();
  h.params = {};
  h.busqueda = '';
});
afterEach(cleanup);

describe('C16 · Tus datos', () => {
  it('la ciudad de su registro no sale «sin elegir», y solo se guarda en la cuenta si la acepta', async () => {
    const base = await crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true }).cuenta();
    const comprador = { ...base.comprador, ciudad: '' };
    const actualizarCuenta = vi.fn(async () => ({ ...comprador, ciudad: 'Santiago de Cali' }));
    const municipio = { codigoDane: '76001', nombre: 'Santiago de Cali', departamento: 'Valle del Cauca' };
    await preparar({ cuenta: async () => ({ ...base, comprador }), estadoRegistro: async () => ({ completo: true, requiereConfirmacion: false, datos: { municipio } }), actualizarCuenta });
    fireEvent.click(await screen.findByRole('button', { name: 'Ciudad: Santiago de Cali. Cambiar' }));
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(actualizarCuenta).toHaveBeenCalledWith({ ciudad: 'Santiago de Cali' }));
  });

  it('el celular de su registro no sale «sin elegir»: se ve por confirmar y ya queda escrito', async () => {
    const base = await crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: true }).cuenta();
    await preparar({ cuenta: async () => ({ ...base, comprador: { ...base.comprador, celular: '', celularPorConfirmar: '310 555 0000' } }) });
    fireEvent.click(screen.getByRole('button', { name: 'Celular: 310 555 0000 · Por confirmar. Confirmar' }));
    expect(within(dialogo()).getByLabelText<HTMLInputElement>('Número nuevo').value).toBe('310 555 0000');
  });

  it('el nombre no cambia con boletos emitidos (datos_nominativos)', async () => {
    const actualizarCuenta = vi.fn(async () => {
      throw new ErrorDatos('datos_nominativos', 'Tu nombre no se puede cambiar…');
    });
    await preparar({ actualizarCuenta });
    fireEvent.click(screen.getByRole('button', { name: /^Nombre: Laura Restrepo/ }));
    fireEvent.change(within(dialogo()).getByLabelText('Nombres'), { target: { value: 'Laura María' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Guardar' }));
    expect(
      await within(dialogo()).findByText('Tu nombre no se puede cambiar porque tus boletos están a tu nombre. Si hay un error, abre un reclamo.'),
    ).toBeTruthy();
    expect(actualizarCuenta).toHaveBeenCalledWith({ nombre: 'Laura María', apellido: 'Restrepo' });
    expect(within(dialogo()).getByRole('link', { name: 'Abrir un reclamo' }).getAttribute('href')).toBe('/perfil/cuenta/reclamo?tipo=cuenta');
  });

  it('cambia el alias con actualizarCuenta y avisa que se guardó', async () => {
    const actualizarCuenta = vi.fn(async (d: Partial<Comprador>) => ({ ...(h.comprador as Comprador), ...d }));
    await preparar({ actualizarCuenta });
    fireEvent.click(screen.getByRole('button', { name: /^Alias: laura\.r/ }));
    fireEvent.change(within(dialogo()).getByLabelText('Alias'), { target: { value: 'lau.r' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Guardamos el cambio.')).toBeTruthy();
    expect(actualizarCuenta).toHaveBeenCalledWith({ alias: 'lau.r' });
    expect(screen.getByRole('button', { name: /^Alias: lau\.r\. Cambiar/ })).toBeTruthy();
  });

  it('el correo se cambia con un código enviado al correo nuevo', async () => {
    const pedirCambioContacto = vi.fn(async (nuevo: string) => {
      if (nuevo === 'otra@ejemplo.com') throw new ErrorDatos('destino_en_uso', 'Ese correo ya es de otra cuenta.');
      return { enviadoA: nuevo };
    });
    const confirmarCambioContacto = vi.fn(async (nuevo: string, codigo: string) => {
      if (codigo !== '123456') throw new ErrorDatos('codigo_invalido', 'El código no es correcto. Te quedan 2 intentos.');
      return { ...(h.comprador as Comprador), correo: nuevo };
    });
    const actualizarCuenta = vi.fn();
    await preparar({ pedirCambioContacto, confirmarCambioContacto, actualizarCuenta });
    fireEvent.click(screen.getByRole('button', { name: /^Correo: laura@ejemplo\.com/ }));

    // Ya es de otra cuenta.
    fireEvent.change(within(dialogo()).getByLabelText('Correo nuevo'), { target: { value: 'otra@ejemplo.com' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Enviar código' }));
    expect(await within(dialogo()).findByText('Ese correo ya es de otra cuenta. Usa otro o ingresa con esa cuenta.')).toBeTruthy();

    // Correo libre: pide el código, uno malo y luego el bueno.
    fireEvent.change(within(dialogo()).getByLabelText('Correo nuevo'), { target: { value: 'laura.nueva@ejemplo.com' } });
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByRole('dialog', { name: 'Escribe el código' })).toBeTruthy();
    const grupo = within(dialogo()).getByRole('group', { name: /Código de 6 cifras/ });
    const pegar = (codigo: string) => fireEvent.paste(within(grupo).getByLabelText('Cifra 1 de 6'), { clipboardData: { getData: () => codigo } });
    expect(within(dialogo()).getByText('laura.nueva@ejemplo.com')).toBeTruthy();
    expect(within(dialogo()).getByText(/^Reenviar en 0[01]:\d\d$/)).toBeTruthy();
    expect(within(dialogo()).getByRole('button', { name: 'Confirmar' })).toHaveProperty('disabled', true);
    pegar('000000');
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Confirmar' }));
    expect(await within(dialogo()).findByText('El código no es correcto. Te quedan 2 intentos.')).toBeTruthy();
    pegar('123456');
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByRole('button', { name: /^Correo: laura\.nueva@ejemplo\.com/ })).toBeTruthy();
    expect(pedirCambioContacto).toHaveBeenLastCalledWith('laura.nueva@ejemplo.com');
    expect(confirmarCambioContacto).toHaveBeenLastCalledWith('laura.nueva@ejemplo.com', '123456');
    // El correo nunca va por actualizarCuenta.
    expect(actualizarCuenta).not.toHaveBeenCalled();
  });
});

describe('C16 · Notificaciones', () => {
  it('guarda el interruptor con «Resultados» y «Pasos del premio» siempre activas', async () => {
    const { falsos } = await preparar();
    // Las dos que no se pueden apagar no tienen interruptor: lo dicen con palabras y candado.
    expect(screen.getByText('Siempre activo: te avisamos si ganas o no')).toBeTruthy();
    expect(screen.getByText('Siempre activo, para que no pierdas tu premio')).toBeTruthy();
    expect(screen.queryByRole('switch', { name: /Resultados|Premios/ })).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: /Mensajes nuevos/ }));
    await waitFor(() => expect(falsos.guardarNotificaciones).toHaveBeenCalled());
    expect(falsos.guardarNotificaciones).toHaveBeenCalledWith(expect.objectContaining({ mensajes: false, resultados: true, pasosPremio: true }));
    expect(await screen.findByText('Guardamos el cambio.')).toBeTruthy();
  });
});

describe('C16 · Eliminar mi cuenta', () => {
  const abrir = (cambios: Partial<Record<keyof RepositorioCompradores, unknown>>) => preparar(cambios, <PaginaEliminarCuenta />, '¿Eliminar tu cuenta?');
  const confirmar = async (texto: string) => {
    const boton = await screen.findByRole('button', { name: 'Eliminar mi cuenta' });
    expect(boton).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Entiendo que pierdo mi perfil, mis mensajes y mis grupos.' }));
    fireEvent.click(boton);
    const eliminar = within(dialogo()).getByRole('button', { name: 'Eliminar mi cuenta' });
    expect(eliminar).toHaveProperty('disabled', true);
    fireEvent.change(within(dialogo()).getByLabelText('Escribe ELIMINAR para confirmar'), { target: { value: texto } });
    fireEvent.click(eliminar);
  };

  it('con boletos por sortear no deja seguir', async () => {
    const eliminarCuenta = vi.fn();
    await abrir({ eliminarCuenta });
    expect(await screen.findByRole('heading', { name: 'Todavía no puedes eliminar tu cuenta' })).toBeTruthy();
    expect(screen.getByText(/^Tienes \d+ boletos por sortear$/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Reclamar' }).getAttribute('href')).toBe('/boletos/b-0058/premio');
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar mi cuenta' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(eliminarCuenta).not.toHaveBeenCalled();
  });

  it('si el servidor dice que hay rifas en curso, lo explica', async () => {
    const eliminarCuenta = vi.fn(async () => {
      throw new ErrorDatos('cuenta_con_rifas', 'No puedes eliminar tu cuenta mientras tengas rifas en curso.');
    });
    await abrir({ eliminarCuenta, boletos: async () => [] });
    await confirmar('eliminar');
    expect(await screen.findByText('No puedes eliminar tu cuenta mientras tengas rifas en curso. Escríbenos a soporte.')).toBeTruthy();
    expect(h.salir).not.toHaveBeenCalled();
  });

  it('sin nada pendiente, elimina, cierra la sesión y vuelve al inicio con el aviso', async () => {
    const eliminarCuenta = vi.fn(async () => {});
    await abrir({ eliminarCuenta, boletos: async () => [] });
    await confirmar('ELIMINAR');
    await waitFor(() => expect(h.navegar).toHaveBeenCalledWith('/descubrir'));
    expect(eliminarCuenta).toHaveBeenCalledTimes(1);
    expect(h.salir).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem('clover-aviso-al-llegar')).toBe('Tu cuenta fue eliminada.');
  });
});

describe('C16 · Reclamos', () => {
  it('llega con el tema y el boleto puestos, pide 20 caracteres y envía el reclamo', async () => {
    h.busqueda = 'tipo=entrega&boleto=b-0058';
    const abrirReclamo = vi.fn(async () => ({ id: 'REC-2026-0047' }));
    await preparar({ abrirReclamo }, <PaginaReclamo />, '¿Qué pasó?');
    expect((await screen.findByRole('radio', { name: 'Un premio' })).getAttribute('aria-checked')).toBe('true');
    expect((screen.getByLabelText(/Rifa o boleto/) as HTMLSelectElement).value).toBe('b-0058');
    const texto = screen.getByLabelText('Cuéntanos');
    fireEvent.change(texto, { target: { value: 'No llegó' } });
    fireEvent.blur(texto);
    expect(screen.getByText('Cuéntanos un poco más: escribe al menos 20 caracteres.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enviar reclamo' })).toHaveProperty('disabled', true);
    fireEvent.change(texto, { target: { value: 'La nevera llegó con un golpe en la puerta.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar reclamo' }));
    expect(await screen.findByRole('heading', { name: 'Recibimos tu reclamo' })).toBeTruthy();
    expect(abrirReclamo).toHaveBeenCalledWith('Entrega del premio', 'La nevera llegó con un golpe en la puerta.', 'nevera-samsung-400', []);
    expect(screen.getByRole('link', { name: 'Ver el reclamo' }).getAttribute('href')).toBe('/perfil/cuenta/reclamos/REC-2026-0047');
  });

  it('los soportes: distingue el formato del peso y deja quitarlos', async () => {
    await preparar({}, <PaginaReclamo />, '¿Qué pasó?');
    const entrada = (await screen.findByLabelText('Agregar archivo', { selector: 'input' })) as HTMLInputElement;
    const poner = (f: File) => fireEvent.change(entrada, { target: { files: [f] } });
    poner(new File(['x'], 'nota.docx'));
    expect(screen.getByText('Solo recibimos JPG, PNG o PDF.')).toBeTruthy();
    const grande = new File(['x'], 'grande.pdf', { type: 'application/pdf' });
    Object.defineProperty(grande, 'size', { value: 11 * 1024 * 1024 });
    poner(grande);
    expect(screen.getByText('El archivo pesa más de 10 MB.')).toBeTruthy();
    poner(new File(['x'], 'extracto.pdf', { type: 'application/pdf' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quitar extracto.pdf' }));
    expect(screen.queryByText('extracto.pdf')).toBeNull();
  });

  it('con algo escrito, pregunta antes de salir', async () => {
    await preparar({}, <PaginaReclamo />, '¿Qué pasó?');
    fireEvent.change(await screen.findByLabelText('Cuéntanos'), { target: { value: 'Me cobraron' } });
    fireEvent.click(screen.getByRole('link', { name: 'Privacidad' }));
    expect(screen.getByRole('dialog', { name: '¿Salir sin enviar?' })).toBeTruthy();
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Salir' }));
    expect(h.push).toHaveBeenCalledWith('/perfil/privacidad');
  });

  it('la lista y el detalle: estado, fechas y conversación; se puede agregar información y cerrarlo', async () => {
    await preparar({}, <PaginaReclamos />, 'Mis reclamos');
    const fila = await screen.findByRole('link', { name: /Consulta sobre la entrega de la nevera/ });
    expect(fila.getAttribute('href')).toBe('/perfil/cuenta/reclamos/REC-2026-0031');
    expect(within(fila).getByText('En revisión')).toBeTruthy();
    cleanup();

    h.params = { reclamo: 'REC-2026-0031' };
    await preparar({}, <PaginaReclamoDetalle />, 'Consulta sobre la entrega de la nevera');
    expect(screen.getByText('A más tardar el 19/12/2026')).toBeTruthy();
    expect(await screen.findByText(/incluye la instalación/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Agregar información'), { target: { value: 'Llegan por la tarde.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('Llegan por la tarde.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar el reclamo' }));
    fireEvent.click(within(dialogo()).getByRole('button', { name: 'Cerrar el reclamo' }));
    await waitFor(() => expect(screen.queryByLabelText('Agregar información')).toBeNull());
    expect(screen.getAllByText('Resuelto').length).toBeGreaterThan(0);
  });

  it('manda los soportes con el reclamo', async () => {
    const abrirReclamo = vi.fn(async () => ({ id: 'REC-2026-0047' }));
    await preparar({ abrirReclamo }, <PaginaReclamo />, '¿Qué pasó?');
    fireEvent.click(await screen.findByRole('radio', { name: 'Un pago' }));
    fireEvent.change(screen.getByLabelText('Cuéntanos'), { target: { value: 'Me cobraron dos veces el mismo boleto.' } });
    const extracto = new File(['x'], 'extracto.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Agregar archivo', { selector: 'input' }), { target: { files: [extracto] } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar reclamo' }));
    await screen.findByRole('heading', { name: 'Recibimos tu reclamo' });
    expect(abrirReclamo).toHaveBeenCalledWith('Pago o cobro', 'Me cobraron dos veces el mismo boleto.', undefined, [extracto]);
  });

  it('si el mensaje no se envía, avisa y no lo borra', async () => {
    h.params = { reclamo: 'REC-2026-0031' };
    const escribirEnReclamo = vi.fn(async () => Promise.reject(new Error('sin red')));
    await preparar({ escribirEnReclamo }, <PaginaReclamoDetalle />, 'Consulta sobre la entrega de la nevera');
    const caja = (await screen.findByLabelText('Agregar información')) as HTMLInputElement;
    fireEvent.change(caja, { target: { value: 'Llegan por la tarde.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText(/No pudimos enviar tu mensaje/)).toBeTruthy();
    expect(caja.value).toBe('Llegan por la tarde.');
  });
});

it('las preguntas frecuentes salen por secciones, cada una con su respuesta', async () => {
  await preparar({}, <PaginaPreguntas />, 'Preguntas frecuentes');
  expect(await screen.findByRole('heading', { name: 'El sorteo' })).toBeTruthy();
  expect(screen.getByText('¿Cómo compro un boleto?').closest('details')?.textContent).toContain('Apartamos tus números');
});
