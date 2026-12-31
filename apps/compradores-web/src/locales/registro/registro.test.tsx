/**
 * «Completa tu registro» (norma §3.3.2.1) con un repositorio falso:
 * lectura completa → confirmar → guarda; lectura parcial → resalta y no deja confirmar hasta llenar;
 * cámara negada → caminos alternativos; ubicación negada → buscador; menor de edad → mensaje y no
 * guarda; recordatorio de 12 meses.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
  ErrorDatos,
  REVISA_TU_EDAD,
  parametrosNorma,
  type CampoLeido,
  type Comprador,
  type DatosJugador,
  type EstadoRegistro,
  type LecturaDocumento,
  type Municipio,
  type RepositorioCompradores,
} from '@clover/datos-compradores';

const h = vi.hoisted(() => ({ repo: null as unknown as RepositorioCompradores }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/perfil/registro',
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: null, cargando: false, refrescar: async () => {}, salir: async () => {}, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));

import { RegistroJugador } from './registro';

const MEDELLIN: Municipio = { codigoDane: '05001', nombre: 'Medellín', departamento: 'Antioquia' };
const ENVIGADO: Municipio = { codigoDane: '05266', nombre: 'Envigado', departamento: 'Antioquia' };
const LUGAR = { municipio: MEDELLIN, texto: 'Medellín, Antioquia' };

const leido = <T,>(valor: T | null, confianza = 0.98): CampoLeido<T> => ({ valor, confianza });

function lectura(cambios: Partial<LecturaDocumento> = {}): LecturaDocumento {
  return {
    tipoIdentificacion: leido('CC' as const),
    numeroIdentificacion: leido('1036654821'),
    primerNombre: leido('Laura'),
    segundoNombre: leido('Marcela'),
    primerApellido: leido('Restrepo'),
    segundoApellido: leido('Gómez'),
    genero: leido('femenino' as const),
    fechaNacimiento: leido('1994-03-15'),
    lugarNacimiento: leido(LUGAR),
    fechaExpedicion: leido('2012-04-10'),
    lugarExpedicion: leido(LUGAR),
    vencimientoDocumento: leido<string>(null),
    ...cambios,
  };
}

const LAURA: Comprador = {
  id: 'u-laura',
  nombre: 'Laura',
  apellido: 'Restrepo',
  alias: 'laura.r',
  ciudad: 'Medellín',
  correo: 'laura@ejemplo.com',
  celular: '300 123 4567',
  documentoTerminaEn: '4821',
  intereses: [],
  siguiendo: [],
  mayorDeEdad: true,
};

const DATOS: DatosJugador = {
  tipoIdentificacion: 'CC',
  numeroIdentificacion: '1036654821',
  primerNombre: 'Laura',
  segundoNombre: 'Marcela',
  primerApellido: 'Restrepo',
  segundoApellido: 'Gómez',
  genero: 'femenino',
  fechaNacimiento: '1994-03-15',
  lugarNacimiento: LUGAR,
  fechaExpedicion: '2012-04-10',
  lugarExpedicion: LUGAR,
  correo: 'laura@ejemplo.com',
  celular: '3001234567',
  municipio: MEDELLIN,
  direccion: 'Calle 10 # 43A-30',
  autorizaDatos: true,
};

const COMPLETO: EstadoRegistro = { completo: true, requiereConfirmacion: false, confirmadoEn: '2026-12-01T10:00:00-05:00', datos: DATOS };

function falso(cambios: Partial<Record<keyof RepositorioCompradores, unknown>> = {}) {
  const repo = {
    revisarCedula: vi.fn(async (lado: string) => `ARC-${lado}`),
    leerDocumento: vi.fn(async () => lectura()),
    buscarMunicipios: vi.fn(async (t: string) => [MEDELLIN, ENVIGADO].filter((m) => m.nombre.toLowerCase().startsWith(t.toLowerCase().slice(0, 3)))),
    municipioPorUbicacion: vi.fn(async () => MEDELLIN),
    guardarDatosJugador: vi.fn(async (_d: DatosJugador) => COMPLETO),
    confirmarDatosVigentes: vi.fn(async () => COMPLETO),
    estadoRegistro: vi.fn(async () => COMPLETO),
    parametros: vi.fn(async () => parametrosNorma()),
  };
  Object.assign(repo, cambios);
  h.repo = repo as unknown as RepositorioCompradores;
  return repo;
}

async function elegirFoto(lado: 'Frente' | 'Respaldo') {
  const entrada = (await screen.findByText(lado)).closest('label')!.querySelector('input[type="file"]')!;
  await act(async () => {
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'cedula.jpg', { type: 'image/jpeg' })] } });
  });
}

/** Sube los dos lados y sigue: llega a la confirmación. */
async function subirFoto() {
  fireEvent.click(screen.getByRole('button', { name: 'Subir una foto' }));
  await elegirFoto('Frente');
  await elegirFoto('Respaldo');
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar' }));
}

/** Elige el municipio en el buscador (sin geolocalización en jsdom, va directo al buscador). */
async function elegirMunicipio(texto = 'Mede', nombre = /Medellín/, etiqueta = 'Municipio de residencia') {
  const buscador = await screen.findByRole('combobox', { name: etiqueta });
  fireEvent.focus(buscador);
  fireEvent.change(buscador, { target: { value: texto } });
  fireEvent.click(await screen.findByRole('option', { name: nombre }, { timeout: 3000 }));
}

/** La dirección no viene de la cédula: se escribe a mano. */
function escribirDireccion(texto = 'Calle 10 # 43A-30') {
  fireEvent.change(screen.getByLabelText('Dirección de residencia'), { target: { value: texto } });
}

const confirmar = () => screen.getByRole('button', { name: 'Confirmar' });

let geolocalizacion: PropertyDescriptor | undefined;
let permisos: PropertyDescriptor | undefined;
let medios: PropertyDescriptor | undefined;
beforeEach(() => {
  // jsdom no trae las direcciones locales de los archivos.
  let n = 0;
  Object.assign(URL, { createObjectURL: () => `blob:foto-${(n += 1)}`, revokeObjectURL: () => undefined });
  geolocalizacion = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
  permisos = Object.getOwnPropertyDescriptor(navigator, 'permissions');
  medios = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
});
afterEach(() => {
  cleanup();
  // El borrador del registro vive en la pestaña: cada prueba empieza sin él.
  window.sessionStorage.clear();
  for (const [clave, d] of [
    ['geolocation', geolocalizacion],
    ['permissions', permisos],
    ['mediaDevices', medios],
  ] as const) {
    if (d) Object.defineProperty(navigator, clave, d);
    else Reflect.deleteProperty(navigator, clave);
  }
});

describe('Registro · escanear y confirmar', () => {
  it('lectura completa: muestra todo lleno, no guarda sin confirmar y al confirmar guarda', async () => {
    const repo = falso();
    const alTerminar = vi.fn();
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={alTerminar} />);

    expect(screen.getByRole('heading', { name: 'Escanea tu cédula' })).toBeTruthy();
    expect(screen.getByText('Estos datos los exige la norma de rifas de Colombia. Se piden una sola vez.')).toBeTruthy();
    await subirFoto();

    await screen.findByRole('heading', { name: 'Revisa y confirma' });
    expect(repo.leerDocumento).toHaveBeenCalledTimes(1);
    expect(repo.leerDocumento).toHaveBeenCalledWith({ frente: 'ARC-frente', reverso: 'ARC-respaldo' }, undefined);
    // Agrupado y lleno: nada por revisar.
    for (const grupo of ['Documento', 'Dónde vives y contacto']) expect(screen.getByRole('group', { name: grupo })).toBeTruthy();
    expect((screen.getByLabelText('Número de documento') as HTMLInputElement).value).toBe('1036654821');
    expect((screen.getByLabelText('Primer apellido') as HTMLInputElement).value).toBe('Restrepo');
    expect((screen.getByLabelText('Fecha de nacimiento: año') as HTMLInputElement).value).toBe('1994');
    expect((screen.getByLabelText('Número de celular') as HTMLInputElement).value).toBe('300 123 4567');
    expect(screen.queryByText('Revisa este dato')).toBeNull();
    expect(repo.guardarDatosJugador).not.toHaveBeenCalled();

    // Falta el municipio, la dirección y la autorización: no deja confirmar.
    expect(confirmar()).toHaveProperty('disabled', true);
    await elegirMunicipio();
    fireEvent.click(screen.getByRole('checkbox', { name: /Autorizo el tratamiento de mis datos/ }));
    // La dirección de residencia es obligatoria (se escribe a mano).
    expect(confirmar()).toHaveProperty('disabled', true);
    expect((screen.getByLabelText('Dirección de residencia') as HTMLInputElement).autocomplete).toBe('street-address');
    escribirDireccion();
    expect(confirmar()).toHaveProperty('disabled', false);
    expect(repo.guardarDatosJugador).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(confirmar());
    });
    await waitFor(() => expect(alTerminar).toHaveBeenCalledWith(COMPLETO));
    const guardado = repo.guardarDatosJugador.mock.calls[0]![0] as DatosJugador;
    expect(guardado).toMatchObject({
      numeroIdentificacion: '1036654821',
      primerApellido: 'Restrepo',
      fechaNacimiento: '1994-03-15',
      celular: '3001234567',
      correo: 'laura@ejemplo.com',
      municipio: MEDELLIN,
      direccion: 'Calle 10 # 43A-30',
      autorizaDatos: true,
    });
  }, 15000);

  it('a medio llenar (p. ej. la sesión se cerró en otro dispositivo), al volver sigue donde iba y con lo escrito', async () => {
    const repo = falso();
    const { unmount } = render(
      <RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={vi.fn()} />,
    );
    await subirFoto();
    await screen.findByRole('heading', { name: 'Revisa y confirma' });
    escribirDireccion();
    unmount();

    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Revisa y confirma' })).toBeTruthy();
    expect((screen.getByLabelText('Número de documento') as HTMLInputElement).value).toBe('1036654821');
    expect((screen.getByLabelText('Dirección de residencia') as HTMLInputElement).value).toBe('Calle 10 # 43A-30');
    // No se volvió a leer el documento.
    expect(repo.leerDocumento).toHaveBeenCalledTimes(1);
  }, 15000);

  it('lectura parcial: resalta con texto los campos por revisar y no deja confirmar hasta llenarlos', async () => {
    falso({
      leerDocumento: vi.fn(async () =>
        lectura({ primerApellido: leido<string>(null, 0.1), fechaExpedicion: leido('2012-04-10', 0.5) }),
      ),
    });
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={vi.fn()} />);
    await subirFoto();
    await screen.findByRole('heading', { name: 'Revisa y confirma' });

    expect(screen.getByText('2 datos no se leyeron bien. Los demás ya están listos.')).toBeTruthy();
    const apellido = screen.getByLabelText('Primer apellido') as HTMLInputElement;
    expect(apellido.value).toBe('');
    expect(apellido.getAttribute('aria-invalid')).toBe('true');
    // El resaltado tiene texto y queda asociado al campo.
    const nota = document.getElementById(apellido.getAttribute('aria-describedby')!)!;
    expect(nota.textContent).toBe('Revisa este dato');
    expect(within(screen.getByRole('group', { name: 'Fecha de expedición' })).getByText('Revisa este dato')).toBeTruthy();

    await elegirMunicipio();
    fireEvent.click(screen.getByRole('checkbox', { name: /Autorizo el tratamiento/ }));
    escribirDireccion();
    expect(confirmar()).toHaveProperty('disabled', true);
    expect(confirmar().getAttribute('aria-describedby')).toBeTruthy();

    fireEvent.change(apellido, { target: { value: 'Restrepo' } });
    expect(apellido.getAttribute('aria-invalid')).toBeNull();
    expect(confirmar()).toHaveProperty('disabled', false);
  }, 15000);

  it('una foto que no es de una cédula: dice por qué y no deja seguir hasta cambiarla', async () => {
    const mala = new ErrorDatos('documento_ilegible', 'No vemos una cédula. Pon tu cédula dentro del marco.', {
      codigoApi: 'DOCUMENTO_NO_SIRVE',
      detalles: { motivo: 'no_es_cedula', titulo: 'No vemos una cédula', lado: 'frente' },
    });
    const repo = falso({ revisarCedula: vi.fn(async (lado: string) => `ARC-${lado}`).mockRejectedValueOnce(mala) });
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Subir una foto' }));
    await elegirFoto('Frente');
    expect(await screen.findByText('No vemos una cédula. Pon tu cédula dentro del marco.')).toBeTruthy();
    await elegirFoto('Respaldo');
    expect(screen.getByRole('button', { name: 'Continuar' })).toHaveProperty('disabled', true);
    await elegirFoto('Frente');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByRole('heading', { name: 'Revisa y confirma' });
    expect(repo.leerDocumento).toHaveBeenCalledTimes(1);
  }, 15000);

  it('si los dos lados no son de la misma cédula, lo dice', async () => {
    const e = new ErrorDatos('documento_ilegible', 'Los dos lados no son de la misma cédula. Toma el frente y el respaldo de la tuya.', {
      codigoApi: 'DOCUMENTO_NO_SIRVE',
      detalles: { motivo: 'lados_distintos', titulo: 'Los dos lados no son de la misma cédula' },
    });
    falso({ leerDocumento: vi.fn(async () => Promise.reject(e)) });
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={vi.fn()} />);
    await subirFoto();
    expect(await screen.findByRole('heading', { name: 'Los dos lados no son de la misma cédula' })).toBeTruthy();
  });

  it('documento ilegible: ofrece intentar de nuevo o escribirlos', async () => {
    falso({ leerDocumento: vi.fn(async () => Promise.reject(new ErrorDatos('documento_ilegible'))) });
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={vi.fn()} />);
    await subirFoto();
    await screen.findByRole('heading', { name: 'No se alcanza a leer' });
    expect(screen.getByRole('button', { name: 'Intentar otra vez' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Escribir los datos' })).toBeTruthy();
  });
});

describe('Registro · documentos que vencen', () => {
  it('PEP, PPT y CE piden la fecha de vencimiento; la cédula de ciudadanía no', async () => {
    falso();
    render(
      <RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} vista="manual" alTerminar={vi.fn()} />,
    );
    const tipo = screen.getByLabelText('Tipo de documento') as HTMLSelectElement;
    expect([...tipo.options].map((o) => o.textContent)).toContain('Permiso especial de permanencia');
    expect(screen.queryByRole('group', { name: 'Fecha de vencimiento del documento' })).toBeNull();
    for (const t of ['PEP', 'PPT', 'CE']) {
      fireEvent.change(tipo, { target: { value: t } });
      expect(screen.getByRole('group', { name: 'Fecha de vencimiento del documento' })).toBeTruthy();
    }
    fireEvent.change(tipo, { target: { value: 'CC' } });
    expect(screen.queryByRole('group', { name: 'Fecha de vencimiento del documento' })).toBeNull();
  });

  it('una lectura de PEP sin vencimiento lo marca para revisar', async () => {
    falso({ leerDocumento: vi.fn(async () => lectura({ tipoIdentificacion: leido('PEP' as const), vencimientoDocumento: leido<string>(null, 0.3) })) });
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={vi.fn()} />);
    await subirFoto();
    const grupo = await screen.findByRole('group', { name: 'Fecha de vencimiento del documento' });
    expect(within(grupo).getByText('Revisa este dato')).toBeTruthy();
  });
});

describe('Registro · cámara', () => {
  it('cámara negada: explica antes, y luego ofrece intentar de nuevo, subir una foto o escribirlos', async () => {
    const getUserMedia = vi.fn(async () => Promise.reject(new DOMException('negado', 'NotAllowedError')));
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
    falso();
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Escanear cédula' }));
    // Primero la explicación; el navegador no pregunta todavía.
    await screen.findByRole('heading', { name: 'Vamos a usar tu cámara' });
    expect(getUserMedia).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Abrir la cámara' }));
    });

    await screen.findByRole('heading', { name: 'Permite el acceso a la cámara en tu navegador.' });
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Subir una foto' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Prefiero escribirlos' }));

    // Camino manual: pasos con el avance a la vista.
    await screen.findByRole('heading', { name: '¿Cuál es tu documento?' });
    expect(screen.getByText('Paso 1 de 4')).toBeTruthy();
  });
});

describe('Registro · municipio', () => {
  it('ubicación negada: va al buscador de municipios', async () => {
    const getCurrentPosition = vi.fn((_ok: PositionCallback, error?: PositionErrorCallback | null) =>
      error?.({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: 'negado' } as GeolocationPositionError),
    );
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
    Object.defineProperty(navigator, 'permissions', { value: { query: vi.fn(async () => ({ state: 'prompt' })) }, configurable: true });
    const repo = falso();
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={vi.fn()} />);
    await subirFoto();
    await screen.findByRole('heading', { name: 'Revisa y confirma' });

    // Explica para qué es antes de pedirla.
    expect(await screen.findByText('La norma pide tu municipio de residencia. Podemos proponerlo con tu ubicación.')).toBeTruthy();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: /Usar mi ubicación/ }));
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    await screen.findByRole('combobox', { name: 'Municipio de residencia' });
    expect(screen.getByText('No tenemos permiso para ver tu ubicación. Busca tu municipio aquí.')).toBeTruthy();
    expect(repo.municipioPorUbicacion).not.toHaveBeenCalled();
    await elegirMunicipio('Envi', /Envigado/);
    expect((screen.getByRole('combobox', { name: 'Municipio de residencia' }) as HTMLInputElement).value).toBe('Envigado, Antioquia');
  }, 15000);

  it('con permiso: propone el municipio y «No es mi municipio» abre el buscador', async () => {
    const getCurrentPosition = vi.fn((ok: PositionCallback) => ok({ coords: { latitude: 6.2442, longitude: -75.5812, accuracy: 30 } } as GeolocationPosition));
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
    Object.defineProperty(navigator, 'permissions', { value: { query: vi.fn(async () => ({ state: 'granted' })) }, configurable: true });
    const repo = falso();
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} alTerminar={vi.fn()} />);
    await subirFoto();

    await screen.findByText('Medellín, Antioquia', { selector: 'b' });
    expect(screen.getByText(/Vives en|Estás en/)).toBeTruthy();
    expect(repo.municipioPorUbicacion).toHaveBeenCalledWith({ latitud: 6.2442, longitud: -75.5812, precision: 30 });
    fireEvent.click(screen.getByRole('button', { name: 'No es mi municipio' }));
    expect(await screen.findByRole('combobox', { name: 'Municipio de residencia' })).toBeTruthy();
  }, 15000);
});

describe('Registro · menor de edad', () => {
  it('no deja continuar, muestra el mensaje sin regaño y no guarda', async () => {
    const repo = falso({ leerDocumento: vi.fn(async () => lectura({ fechaNacimiento: leido('2012-06-01'), fechaExpedicion: leido('2024-07-01') })) });
    const alMenor = vi.fn();
    const alTerminar = vi.fn();
    render(
      <RegistroJugador
        contexto="compra"
        comprador={LAURA}
        estado={{ completo: false, requiereConfirmacion: false }}
        alTerminar={alTerminar}
        alMenor={alMenor}
      />,
    );
    await subirFoto();
    await screen.findByRole('heading', { name: 'Revisa y confirma' });
    await elegirMunicipio();
    fireEvent.click(screen.getByRole('checkbox', { name: /Autorizo el tratamiento/ }));
    escribirDireccion();
    await act(async () => {
      fireEvent.click(confirmar());
    });
    // Puede ser un año mal escrito: primero deja corregir y no suelta nada.
    expect(screen.getByText(REVISA_TU_EDAD)).toBeTruthy();
    expect(alMenor).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(confirmar());
    });

    await screen.findByRole('heading', { name: 'Aún no puedes comprar' });
    expect(screen.getByText('Para comprar en Clover debes ser mayor de edad. Cuando cumplas 18, aquí te esperamos.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir a Descubrir' }).getAttribute('href')).toBe('/descubrir');
    expect(alMenor).toHaveBeenCalledTimes(1);
    expect(repo.guardarDatosJugador).not.toHaveBeenCalled();
    expect(alTerminar).not.toHaveBeenCalled();
  }, 15000);

  it('en el camino manual se detiene en el paso de nacimiento', async () => {
    const repo = falso();
    const alMenor = vi.fn();
    render(
      <RegistroJugador
        contexto="compra"
        comprador={LAURA}
        estado={{ completo: false, requiereConfirmacion: false }}
        vista="manual"
        pasoManual={3}
        alTerminar={vi.fn()}
        alMenor={alMenor}
      />,
    );
    expect(screen.getByText('Paso 3 de 4')).toBeTruthy();
    const grupo = screen.getByRole('group', { name: 'Fecha de nacimiento' });
    fireEvent.change(within(grupo).getByLabelText('Fecha de nacimiento: día'), { target: { value: '1' } });
    fireEvent.change(within(grupo).getByLabelText('Fecha de nacimiento: mes'), { target: { value: '06' } });
    fireEvent.change(within(grupo).getByLabelText('Fecha de nacimiento: año'), { target: { value: '2012' } });
    await elegirMunicipio('Mede', /Medellín/, 'Lugar de nacimiento');
    const continuar = () => fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    continuar();
    expect(await screen.findByText(REVISA_TU_EDAD)).toBeTruthy();
    // Otra fecha de menor también se deja corregir; la misma, confirmada, detiene el registro.
    fireEvent.change(within(grupo).getByLabelText('Fecha de nacimiento: año'), { target: { value: '2011' } });
    expect(screen.queryByText(REVISA_TU_EDAD)).toBeNull();
    continuar();
    expect(await screen.findByText(REVISA_TU_EDAD)).toBeTruthy();
    expect(alMenor).not.toHaveBeenCalled();
    continuar();
    await screen.findByRole('heading', { name: 'Aún no puedes comprar' });
    expect(alMenor).toHaveBeenCalledTimes(1);
    expect(repo.guardarDatosJugador).not.toHaveBeenCalled();
  }, 15000);

  it('un año mal escrito se corrige y sigue, sin soltar los números', async () => {
    falso();
    const alMenor = vi.fn();
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={{ completo: false, requiereConfirmacion: false }} vista="manual" pasoManual={3} alTerminar={vi.fn()} alMenor={alMenor} />);
    const grupo = screen.getByRole('group', { name: 'Fecha de nacimiento' });
    fireEvent.change(within(grupo).getByLabelText('Fecha de nacimiento: día'), { target: { value: '1' } });
    fireEvent.change(within(grupo).getByLabelText('Fecha de nacimiento: mes'), { target: { value: '06' } });
    fireEvent.change(within(grupo).getByLabelText('Fecha de nacimiento: año'), { target: { value: '2019' } });
    await elegirMunicipio('Mede', /Medellín/, 'Lugar de nacimiento');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText(REVISA_TU_EDAD)).toBeTruthy();
    fireEvent.change(within(grupo).getByLabelText('Fecha de nacimiento: año'), { target: { value: '1991' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('Paso 4 de 4')).toBeTruthy();
    expect(alMenor).not.toHaveBeenCalled();
  }, 15000);
});

describe('Registro · a mano', () => {
  it('trae el contacto con que se ingresó y, al terminar, vuelve al paso donde falta un dato', async () => {
    const repo = falso();
    render(<RegistroJugador contexto="compra" comprador={null} contacto="nueva@ejemplo.com" estado={{ completo: false, requiereConfirmacion: false }} vista="manual" pasoManual={4} alTerminar={vi.fn()} />);
    expect(screen.getByText('Paso 4 de 4')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Correo electrónico').value).toBe('nueva@ejemplo.com');
    await elegirMunicipio();
    escribirDireccion();
    fireEvent.change(screen.getByLabelText('Número de celular'), { target: { value: '3000000912' } });
    for (const c of screen.getAllByRole('checkbox')) fireEvent.click(c);
    fireEvent.click(screen.getByRole('button', { name: 'Terminar' }));
    expect(await screen.findByText('Paso 1 de 4')).toBeTruthy();
    expect(repo.guardarDatosJugador).not.toHaveBeenCalled();
  }, 15000);
});

describe('Registro · recordatorio de 12 meses', () => {
  const VENCIDO: EstadoRegistro = { ...COMPLETO, requiereConfirmacion: true, confirmadoEn: '2025-11-20T10:00:00-05:00' };

  it('«Sí, siguen igual» confirma los datos vigentes', async () => {
    const repo = falso();
    const alTerminar = vi.fn();
    render(<RegistroJugador contexto="compra" comprador={LAURA} estado={VENCIDO} alTerminar={alTerminar} />);
    expect(screen.getByRole('heading', { name: '¿Tus datos siguen igual?' })).toBeTruthy();
    expect(screen.getByText('1036654821')).toBeTruthy();
    expect(screen.getByText('Laura Marcela Restrepo Gómez')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sí, siguen igual' }));
    });
    await waitFor(() => expect(alTerminar).toHaveBeenCalledWith(COMPLETO));
    expect(repo.confirmarDatosVigentes).toHaveBeenCalledTimes(1);
    expect(repo.guardarDatosJugador).not.toHaveBeenCalled();
  });

  it('«Actualizar» vuelve a la confirmación editable con los datos guardados', async () => {
    const repo = falso();
    render(<RegistroJugador contexto="perfil" comprador={LAURA} estado={VENCIDO} alTerminar={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await screen.findByRole('heading', { name: 'Revisa y confirma' });
    const celular = screen.getByLabelText('Número de celular') as HTMLInputElement;
    expect(celular.value).toBe('3001234567');
    expect(screen.getByText(/Vives en/)).toBeTruthy();
    fireEvent.change(celular, { target: { value: '310 555 0000' } });
    await act(async () => {
      fireEvent.click(confirmar());
    });
    await waitFor(() => expect(repo.guardarDatosJugador).toHaveBeenCalledTimes(1));
    expect((repo.guardarDatosJugador.mock.calls[0]![0] as DatosJugador).celular).toBe('3105550000');
    expect(repo.confirmarDatosVigentes).not.toHaveBeenCalled();
  });
});
