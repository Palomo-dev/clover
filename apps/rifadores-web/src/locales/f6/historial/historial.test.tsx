/** R18 · Historial y cuenta, con el repositorio de ejemplo y con datos de la API. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, ErrorRepositorio, type Documento, type RepositorioRifadores, type RifaPasada } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';

const ruta = { query: '' };
const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };

vi.mock('next/navigation', () => ({
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(ruta.query),
  usePathname: () => '/historial',
  useRouter: () => router,
}));

import { PaginaPreguntas } from '../preguntas-frecuentes';
import { HistorialCuenta } from '.';

const montar = (nodo: ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) => render(<ProveedorDatos repo={repo}>{nodo}</ProveedorDatos>);
const comoApi = (cambios: Partial<RepositorioRifadores>): RepositorioRifadores => ({ ...crearRepositorioEjemplo(), origen: 'api', ...cambios });

beforeEach(() => {
  ruta.query = '';
  vi.clearAllMocks();
});
afterEach(() => cleanup());

describe('R18 · Historial y cuenta', () => {
  it('muestra las tres más recientes y cambia de pestaña en la dirección', async () => {
    montar(<HistorialCuenta />);
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Rifas' }).getAttribute('aria-selected')).toBe('true'));
    const historial = await crearRepositorioEjemplo().listarHistorial();
    for (const r of historial.slice(0, 3)) expect(screen.getByRole('button', { name: `Ver el detalle de ${r.titulo}` })).toBeTruthy();
    if (historial.length > 3) expect(screen.getByRole('link', { name: 'Ver todas las anteriores' }).getAttribute('href')).toBe('/historial?vista=todas');
    fireEvent.click(screen.getByRole('tab', { name: 'Documentos' }));
    expect(router.replace).toHaveBeenCalledWith('/historial?seccion=documentos', { scroll: false });
  });

  it('en «todas» busca por título, avisa si no hay y quita los filtros', async () => {
    ruta.query = 'vista=todas';
    montar(<HistorialCuenta />);
    const historial = await crearRepositorioEjemplo().listarHistorial();
    for (const r of historial) expect(await screen.findByText(r.titulo)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Buscar una rifa'), { target: { value: 'zzz' } });
    expect(screen.getByText('No encontramos «zzz»')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    for (const r of historial) expect(screen.getByText(r.titulo)).toBeTruthy();
  });

  it('sin rifas invita a crear la primera', async () => {
    ruta.query = 'estado=vacio';
    montar(<HistorialCuenta />);
    expect(await screen.findByText('Aquí vas a ver tus rifas')).toBeTruthy();
  });

  it('avisa que el certificado vence', async () => {
    ruta.query = 'seccion=documentos';
    montar(<HistorialCuenta />);
    expect(await screen.findByText(/Tu certificado vence el 02\/12\/2026/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Subir el certificado' }).getAttribute('href')).toContain('vista=subir');
  });

  it('rechaza un archivo que no sirve o pesa mucho y deja enviar uno bueno', async () => {
    ruta.query = 'vista=subir';
    montar(<HistorialCuenta />);
    const entrada = await screen.findByLabelText('Elegir el documento');
    const enviar = () => screen.getByRole('button', { name: 'Enviar a revisión' }) as HTMLButtonElement;
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'nota.txt', { type: 'text/plain' })] } });
    expect(screen.getByRole('alert').textContent).toContain('PDF, JPG o PNG');
    const grande = new File(['x'], 'grande.pdf', { type: 'application/pdf' });
    Object.defineProperty(grande, 'size', { value: 11 * 1024 * 1024 });
    fireEvent.change(entrada, { target: { files: [grande] } });
    expect(screen.getByRole('alert').textContent).toContain('10 MB');
    expect(enviar().disabled).toBe(true);
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'certificado.pdf', { type: 'application/pdf' })] } });
    expect(screen.getByText('certificado.pdf')).toBeTruthy();
    fireEvent.click(enviar());
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/historial?vista=revision'));
  });

  it('abre soporte con sus casos, la ayuda y la cuenta', async () => {
    ruta.query = 'seccion=soporte';
    montar(<HistorialCuenta />);
    await waitFor(() => expect(screen.getByText('Tus casos')).toBeTruthy());
    for (const c of await crearRepositorioEjemplo().listarCasosSoporte()) expect(screen.getByText(c.asunto)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Cuándo me desembolsan/ }));
    expect(screen.getByRole('dialog', { name: 'Cuándo te desembolsamos' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Datos bancarios/ }).getAttribute('href')).toBe('/cuenta/banco');
  });

  it('escribe a Soporte y abre un caso', async () => {
    const repo = crearRepositorioEjemplo();
    ruta.query = 'vista=escribir';
    montar(<HistorialCuenta />, repo);
    fireEvent.change(await screen.findByLabelText('Cuéntanos qué pasó'), { target: { value: 'No me llegó el código al correo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/historial\?vista=enviado&caso=SP-\d{4}$/)));
    cleanup();
    ruta.query = String(router.replace.mock.calls[0]?.[0]).split('?')[1]?.replace('enviado', 'caso') ?? '';
    montar(<HistorialCuenta />, repo);
    expect(await screen.findByText('No me llegó el código al correo')).toBeTruthy();
  });
});

describe('R18 · con datos de la API', () => {
  const historial: RifaPasada[] = [
    { id: 'RF-00203', titulo: 'Carro Renault Duster 2027', boletos: 100_000, precio: 2000, vendidos: 7, loteria: 'medellin', fechaSorteo: '2027-01-15', boletoGanador: 35427, cifras: 5, entregado: '', estado: 'Sorteada', ganadorTexto: 'Ganó el N.º 35427' },
    { id: 'RF-00204', titulo: 'Moto Honda XR190L 2027', boletos: 1000, precio: 80_000, vendidos: 25, loteria: 'medellin', fechaSorteo: '2027-01-08', boletoGanador: -1, entregado: '', estado: 'Sorteada', ganadorTexto: 'El número ganador no se vendió' },
  ];

  it('formatea el boleto ganador con sus cifras y nunca muestra «N.º -1»', async () => {
    montar(<HistorialCuenta />, comoApi({ listarHistorial: async () => historial }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ver el detalle de Carro Renault Duster 2027' }));
    const detalle = await screen.findByRole('dialog', { name: 'Carro Renault Duster 2027' });
    expect(within(detalle).getByText('N.º 35427')).toBeTruthy();
    expect(within(detalle).getByText('Pendiente')).toBeTruthy();
    fireEvent.click(within(detalle).getByRole('button', { name: /Cerrar/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver el detalle de Moto Honda XR190L 2027' }));
    const otro = await screen.findByRole('dialog', { name: 'Moto Honda XR190L 2027' });
    expect(within(otro).getByText('El número ganador no se vendió')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/N\.º\s?-1/);
  });

  it('sin entregas a tiempo ni reclamos calculados, lo dice', async () => {
    const { entregasATiempo: _e, reclamosResueltos: _r, ...rifador } = await crearRepositorioEjemplo().obtenerRifador();
    montar(<HistorialCuenta />, comoApi({ obtenerRifador: async () => rifador }));
    expect(await screen.findByRole('img', { name: 'Entregas a tiempo: sin dato' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Reclamos resueltos: sin dato' })).toBeTruthy();
  });

  it('muestra estado, detalle y vencimiento de cada documento, agrupados', async () => {
    ruta.query = 'seccion=documentos';
    const documentos: Documento[] = [
      { id: 'certificado_camara', nombre: 'Certificado de cámara de comercio', fecha: '2025-03-03', tipo: 'certificado_camara', grupo: 'empresa', estado: 'Verificado', detalle: 'Subido 03/03/2025' },
      { id: 'poliza-RF-00142', nombre: 'Póliza N.º 000000', fecha: '2026-11-10', tipo: 'poliza', grupo: 'rifas', estado: 'Vigente', detalle: 'Moto Yamaha MT-03 2027 · Aseguradora aliada', vence: '2027-05-17', rifaId: 'RF-00142' },
    ];
    montar(<HistorialCuenta />, comoApi({ listarDocumentos: async () => documentos }));
    const empresa = await screen.findByRole('list', { name: 'Documentos de tu empresa' });
    expect(within(empresa).getByText('Verificado')).toBeTruthy();
    expect(within(empresa).getByText('Subido 03/03/2025')).toBeTruthy();
    const rifas = screen.getByRole('list', { name: 'Documentos de tus rifas' });
    expect(within(rifas).getByText('Póliza N.º 000000')).toBeTruthy();
    expect(within(rifas).getByText('Vigente')).toBeTruthy();
    expect(within(rifas).getByText('Moto Yamaha MT-03 2027 · Aseguradora aliada')).toBeTruthy();
    expect(within(rifas).getByText('Actualizado 10/11/2026 · Vence 17/05/2027')).toBeTruthy();
    // El certificado no trae vencimiento: no se muestra el aviso de la escena.
    expect(screen.queryByText(/Tu certificado vence/)).toBeNull();
  });

  it('un documento se baja de verdad: el que subió, su archivo; el acta, la que arma el servidor. Nunca un dibujo', async () => {
    const descargarDocumento = vi.fn<RepositorioRifadores['descargarDocumento']>(async () => ({ nombre: 'certificado.pdf', tipo: 'application/pdf', contenido: new Blob(['%PDF']) }));
    const documentos: Documento[] = [
      { id: 'certificado_camara', nombre: 'Certificado de cámara de comercio', fecha: '2026-12-03', tipo: 'certificado_camara', grupo: 'empresa', estado: 'Verificado', archivo: 'ARC-1' },
      { id: 'verificacion_identidad', nombre: 'Tu cédula', fecha: '2026-12-03', tipo: 'verificacion_identidad', grupo: 'empresa', estado: 'Verificado' },
    ];
    const repo = comoApi({ listarDocumentos: async () => documentos, descargarDocumento });
    ruta.query = 'vista=visor&doc=certificado_camara';
    montar(<HistorialCuenta />, repo);
    fireEvent.click(await screen.findByRole('button', { name: /^Descargar/ }));
    await waitFor(() => expect(descargarDocumento).toHaveBeenLastCalledWith({ clave: 'archivo', archivo: 'ARC-1' }));
    expect(screen.queryByRole('img', { name: /Vista previa|Dibujo/ })).toBeNull();
    cleanup();
    ruta.query = new URLSearchParams({ vista: 'visor', doc: 'Acta · Moto', rifa: 'RF-00099' }).toString();
    montar(<HistorialCuenta />, repo);
    fireEvent.click(await screen.findByRole('button', { name: /^Descargar/ }));
    await waitFor(() => expect(descargarDocumento).toHaveBeenLastCalledWith({ clave: 'acta_entrega', rifaId: 'RF-00099' }));
    cleanup();
    // Sin archivo que bajar no se ofrece: se pide a Soporte.
    ruta.query = 'vista=visor&doc=verificacion_identidad';
    montar(<HistorialCuenta />, repo);
    expect(await screen.findByText('Si necesitas una copia, pídesela a Soporte.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Descargar/ })).toBeNull();
  });

  const escribir = async (texto: string) => {
    fireEvent.change(await screen.findByLabelText('Cuéntanos qué pasó'), { target: { value: texto } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
  };

  it('cuando el servidor recibe el mensaje, lleva al caso con su número', async () => {
    ruta.query = 'vista=escribir';
    const abrirCasoConCapturas = vi.fn<RepositorioRifadores['abrirCasoConCapturas']>(async () => ({ id: 'SP-0003', asunto: 'Una rifa', estado: 'Abierto', fecha: '2026-12-25', situacion: 'abierto', estadoTexto: 'Abierto', abierto: true, cerradoEn: null, mensajes: [] }));
    montar(<HistorialCuenta />, comoApi({ abrirCasoConCapturas }));
    await escribir(' No me carga la rifa de la moto ');
    await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1));
    expect(router.replace.mock.calls[0]?.[0]).toMatch(/vista=enviado.*caso=SP-0003/);
    expect(abrirCasoConCapturas).toHaveBeenCalledWith(expect.objectContaining({ texto: 'No me carga la rifa de la moto' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('no dice que un mensaje llegó si el servidor no lo recibe, y conserva lo escrito', async () => {
    ruta.query = 'vista=escribir';
    const abrirCasoConCapturas = vi
      .fn<RepositorioRifadores['abrirCasoConCapturas']>()
      .mockRejectedValueOnce(new ErrorRepositorio('red', 'Sin conexión'))
      .mockRejectedValueOnce(new ErrorRepositorio('invalido', 'Cuéntanos un poco más para poder ayudarte.'));
    montar(<HistorialCuenta />, comoApi({ abrirCasoConCapturas }));
    await escribir('Hola, no me carga la rifa');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No pudimos enviarlo'));
    expect((screen.getByLabelText('Cuéntanos qué pasó') as HTMLTextAreaElement).value).toBe('Hola, no me carga la rifa');
    // Un rechazo del servidor sale con su propio mensaje.
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Cuéntanos un poco más'));
    expect((screen.getByLabelText('Cuéntanos qué pasó') as HTMLTextAreaElement).value).toBe('Hola, no me carga la rifa');
    expect(router.replace).not.toHaveBeenCalled();
  });
});

it('las preguntas frecuentes salen por secciones, cada una con su respuesta', async () => {
  montar(<PaginaPreguntas />);
  expect(await screen.findByRole('heading', { name: 'Tu plata' })).toBeTruthy();
  expect(screen.getByText('¿Cuánto cobra Clover?').closest('details')?.textContent).toContain('La comisión de Clover es');
});
