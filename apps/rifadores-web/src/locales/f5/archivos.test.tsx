import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { crearRepositorioEjemplo, ErrorRepositorio, type Categoria, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { borradorVacio } from './ejemplo';
import { ProveedorAsistente, useAsistente } from './contexto';
import { R7Premio } from './r7-premio';
import { R10Evidencias } from './r10-evidencias';
import { R11Poliza } from './r11-poliza';
import { R12Resumen } from './r12-resumen';

const nav = vi.hoisted(() => ({ ruta: '/crear/premio', params: '' }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.ruta,
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.params),
  useParams: () => ({}),
}));

beforeAll(() => {
  // jsdom no trae `URL.createObjectURL` (la vista previa local).
  URL.createObjectURL = vi.fn(() => 'blob:prueba');
});
afterEach(() => cleanup());

/** Muestra lo que el borrador guarda, para revisar las referencias. */
function Espia() {
  const { borrador } = useAsistente();
  return <pre data-testid="borrador">{JSON.stringify(borrador)}</pre>;
}
const leerBorrador = () => JSON.parse(screen.getByTestId('borrador').textContent ?? '{}') as ReturnType<typeof borradorVacio>;

function montar(ui: React.ReactNode, repo: RepositorioRifadores = crearRepositorioEjemplo()) {
  return render(
    <ProveedorDatos repo={repo}>
      <ProveedorAsistente>
        {ui}
        <Espia />
      </ProveedorAsistente>
    </ProveedorDatos>,
  );
}

const archivo = (nombre: string, tipo: string, bytes = 2048) => new File([new Uint8Array(bytes)], nombre, { type: tipo });

/** Coljuegos 2025 (A-13): evidencias y póliza van solo en PDF. */
const MENSAJE_SOLO_PDF = 'Este archivo no es PDF. Sube un archivo PDF.';
const MENSAJE_TIPO_EVIDENCIA = MENSAJE_SOLO_PDF;

describe('R7 · categorías desde el repositorio', () => {
  it('arma el selector con obtenerCategorias: solo las disponibles y «por validar» con su marca', async () => {
    nav.ruta = '/crear/premio';
    const base = crearRepositorioEjemplo();
    const lista: Categoria[] = [
      { codigo: 'motos', nombre: 'Motos', grupo: 'motos', grupoNombre: 'Motos', estado: 'habilitada', disponibleParaCrear: true },
      { codigo: 'drones', nombre: 'Drones', grupo: 'tecnologia', grupoNombre: 'Tecnología', estado: 'habilitada', disponibleParaCrear: false },
      { codigo: 'viajes', nombre: 'Viajes', grupo: 'viajes', grupoNombre: 'Viajes', estado: 'por validar', disponibleParaCrear: true },
    ];
    const obtenerCategorias = vi.fn(async () => lista);
    montar(<R7Premio />, { ...base, obtenerCategorias });
    const select = (await screen.findByLabelText('Categoría')) as HTMLSelectElement;
    await waitFor(() => expect(select.disabled).toBe(false));
    expect(obtenerCategorias).toHaveBeenCalled();
    expect([...select.options].map((o) => o.textContent)).toEqual(['Elige una categoría', 'Motos', 'Viajes · por validar']);
    // El borrador del ejemplo es la moto: la categoría se muestra tal cual.
    await waitFor(() => expect(select.value).toBe('Motos'));
    fireEvent.change(select, { target: { value: 'Viajes' } });
    expect(select.value).toBe('Viajes');
    expect(leerBorrador().premio.categoria).toBe('Viajes');
  });

  it('con la fuente de ejemplo trae la lista única de la API (11 categorías)', async () => {
    nav.ruta = '/crear/premio';
    montar(<R7Premio />);
    const select = (await screen.findByLabelText('Categoría')) as HTMLSelectElement;
    await waitFor(() => expect(select.options.length).toBe(12));
    expect([...select.options].map((o) => o.textContent)).toContain('Computadores y tecnología');
    expect([...select.options].map((o) => o.textContent)).toContain('Viajes · por validar');
  });

  it('si no carga, lo dice sin rojo y deja reintentar', async () => {
    nav.ruta = '/crear/premio';
    const base = crearRepositorioEjemplo();
    let falla = true;
    const obtenerCategorias = vi.fn(async () => {
      if (falla) throw new Error('sin red');
      return base.obtenerCategorias();
    });
    montar(<R7Premio />, { ...base, obtenerCategorias });
    expect(await screen.findByText('No pudimos cargar las categorías.', { exact: false })).toBeTruthy();
    expect((screen.getByLabelText('Categoría') as HTMLSelectElement).disabled).toBe(true);
    falla = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect((screen.getByLabelText('Categoría') as HTMLSelectElement).disabled).toBe(false));
  });

  it('R12 muestra el nombre de la categoría tal cual', async () => {
    nav.ruta = '/crear/resumen';
    montar(<R12Resumen />);
    expect(await screen.findByText('Motos ·', { exact: false })).toBeTruthy();
  });
});

describe('R7 · fotos y video se suben con subirArchivo', () => {
  it('una foto: «Subiendo…» y luego su referencia queda en premio.fotosRef', async () => {
    nav.ruta = '/crear/premio';
    const base = crearRepositorioEjemplo();
    const subirArchivo = vi.fn(base.subirArchivo);
    montar(<R7Premio />, { ...base, subirArchivo });
    const entrada = await screen.findByLabelText('Elegir fotos del premio');
    await waitFor(() => expect(leerBorrador().premio.fotos).toBe(5));
    fireEvent.change(entrada, { target: { files: [archivo('moto-lado.jpg', 'image/jpeg')] } });
    expect(screen.getByText('Subiendo… Falta 1 foto.')).toBeTruthy();
    expect(screen.getByText('Subiendo… Falta 1 foto.').getAttribute('aria-live')).toBe('polite');
    await waitFor(() => expect(leerBorrador().premio.fotosRef).toEqual(['ARC-EJEMPLO0001']));
    expect(subirArchivo).toHaveBeenCalledWith('foto_premio', expect.any(File), 'moto-lado.jpg');
    expect(leerBorrador().premio.fotos).toBe(6);
    expect(screen.queryByText('Subiendo… Falta 1 foto.')).toBeNull();
    // Fuente de ejemplo: la subida es simulada y así se dice.
    expect(screen.getByText('Subida de ejemplo: el archivo no sale de tu equipo.')).toBeTruthy();
  });

  it('un archivo que no es foto muestra el mensaje de la API y no se sube', async () => {
    nav.ruta = '/crear/premio';
    const base = crearRepositorioEjemplo();
    const subirArchivo = vi.fn(base.subirArchivo);
    montar(<R7Premio />, { ...base, subirArchivo });
    const entrada = await screen.findByLabelText('Elegir fotos del premio');
    fireEvent.change(entrada, { target: { files: [archivo('notas.txt', 'text/plain')] } });
    expect(await screen.findByText('Este archivo no es JPG, PNG o WEBP. Sube un archivo JPG, PNG o WEBP.')).toBeTruthy();
    expect(subirArchivo).not.toHaveBeenCalled();
    expect(leerBorrador().premio.fotosRef).toBeUndefined();
  });

  it('si la API rechaza el video, se ve su mensaje y el borrador no guarda la referencia', async () => {
    nav.ruta = '/crear/premio';
    const base = crearRepositorioEjemplo();
    const mensaje = 'Este archivo no es MOV o MP4. Sube un archivo MOV o MP4.';
    const subirArchivo = vi.fn(() => Promise.reject(new ErrorRepositorio('invalido', mensaje, 'TIPO_NO_PERMITIDO')));
    montar(<R7Premio />, { ...base, subirArchivo });
    const entrada = await screen.findByLabelText('Elegir el video del premio');
    fireEvent.change(entrada, { target: { files: [archivo('premio.mp4', 'video/mp4')] } });
    const error = await screen.findByText(mensaje);
    expect(error.closest('.cl-campo__error')).toBeTruthy();
    expect(leerBorrador().premio.videoRef).toBeUndefined();
    // El video que ya estaba (marcador del ejemplo) sigue.
    expect(screen.getByText('video-premio.mp4')).toBeTruthy();
  });

  it('un borrador guardado con referencias muestra sus fotos', async () => {
    nav.ruta = '/crear/numeros';
    const base = crearRepositorioEjemplo();
    await base.guardarBorrador({ ...borradorVacio(), premio: { nombre: 'Moto', fotos: 3, fotosRef: ['ARC-1', 'ARC-2', 'ARC-3'] } });
    montar(<R7Premio />, base);
    const fotos = await screen.findByRole('region', { name: 'Fotos' });
    await waitFor(() => expect(within(fotos).getAllByRole('img', { name: /^Foto \d del premio/ })).toHaveLength(3));
  });
});

describe('R10 · evidencias se suben con subirArchivo', () => {
  it('subida exitosa: la evidencia guarda la referencia ARC-…', async () => {
    nav.ruta = '/crear/evidencias';
    nav.params = '';
    montar(<R10Evidencias />);
    const cambiar = await screen.findByLabelText('Cambiar archivo');
    fireEvent.change(cambiar, { target: { files: [archivo('factura-nueva.pdf', 'application/pdf')] } });
    expect(screen.getAllByText('Subiendo…').length).toBeGreaterThan(0);
    await waitFor(() => expect(leerBorrador().evidencias.find((e) => e.id === 'factura')).toMatchObject({ archivo: 'ARC-EJEMPLO0001', estado: 'Cargada' }));
    expect(screen.getByText('factura-nueva.pdf')).toBeTruthy();
  });

  it('un .txt muestra el mensaje de la API (fuente de ejemplo) en rojo', async () => {
    nav.ruta = '/crear/evidencias';
    montar(<R10Evidencias />);
    const cambiar = await screen.findByLabelText('Cambiar archivo');
    fireEvent.change(cambiar, { target: { files: [archivo('factura.txt', 'text/plain')] } });
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toBe(MENSAJE_TIPO_EVIDENCIA);
    expect(alerta.classList.contains('w5-error')).toBe(true);
  });

  it('solo PDF (A-13): un .jpg se rechaza con el mensaje de la API y no se sube', async () => {
    nav.ruta = '/crear/evidencias';
    nav.params = '';
    const base = crearRepositorioEjemplo();
    const subirArchivo = vi.fn(base.subirArchivo);
    montar(<R10Evidencias />, { ...base, subirArchivo });
    const cambiar = await screen.findByLabelText('Cambiar archivo');
    expect(cambiar.getAttribute('accept')).toBe('application/pdf,.pdf');
    fireEvent.change(cambiar, { target: { files: [archivo('factura.jpg', 'image/jpeg')] } });
    expect((await screen.findByRole('alert')).textContent).toBe(MENSAJE_SOLO_PDF);
    expect(subirArchivo).not.toHaveBeenCalled();
    // La ayuda antes de subir sale de `textoArchivosPermitidos` y ya no habla de JPG ni PNG.
    expect(document.body.textContent).toContain('Solo PDF, hasta 10 MB.');
    expect(document.body.textContent).not.toMatch(/JPG|PNG/);
  });

  it('si la API la rechaza, se muestra e.message y no se guarda la referencia', async () => {
    nav.ruta = '/crear/evidencias';
    const base = crearRepositorioEjemplo();
    // La API revisa por el contenido: un «PDF» que no lo es.
    const subirArchivo = vi.fn(() => Promise.reject(new ErrorRepositorio('invalido', MENSAJE_TIPO_EVIDENCIA, 'TIPO_NO_PERMITIDO')));
    montar(<R10Evidencias />, { ...base, subirArchivo });
    const cambiar = await screen.findByLabelText('Cambiar archivo');
    fireEvent.change(cambiar, { target: { files: [archivo('factura.pdf', 'application/pdf')] } });
    expect((await screen.findByRole('alert')).textContent).toBe(MENSAJE_TIPO_EVIDENCIA);
    const factura = leerBorrador().evidencias.find((e) => e.id === 'factura');
    expect(factura?.archivo).toBeUndefined();
    expect(factura?.estado).toBe('Pendiente');
  });
});

describe('R11 · póliza propia', () => {
  it('sube el PDF y guarda poliza.documentoRef', async () => {
    nav.ruta = '/crear/poliza';
    nav.params = '';
    montar(<R11Poliza />);
    fireEvent.click(await screen.findByRole('radio', { name: /Subir una póliza propia/ }));
    // El ejemplo trae un marcador a medias: se quita y se sube uno nuevo.
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    const entrada = screen.getByLabelText('Póliza en PDF');
    fireEvent.change(entrada, { target: { files: [archivo('poliza.pdf', 'application/pdf')] } });
    expect(screen.getByText('Subiendo…', { exact: false })).toBeTruthy();
    await waitFor(() => expect(leerBorrador().poliza?.documentoRef).toBe('ARC-EJEMPLO0001'));
  });

  it('solo PDF (A-13): un .jpg se rechaza con el mensaje de la API y no se sube', async () => {
    nav.ruta = '/crear/poliza';
    nav.params = '';
    const base = crearRepositorioEjemplo();
    const subirArchivo = vi.fn(base.subirArchivo);
    montar(<R11Poliza />, { ...base, subirArchivo });
    fireEvent.click(await screen.findByRole('radio', { name: /Subir una póliza propia/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    const entrada = screen.getByLabelText('Póliza en PDF');
    expect(entrada.getAttribute('accept')).toBe('application/pdf,.pdf');
    expect(document.body.textContent).toContain('Solo PDF, hasta 10 MB.');
    fireEvent.change(entrada, { target: { files: [archivo('poliza.jpg', 'image/jpeg')] } });
    expect(await screen.findByText(MENSAJE_SOLO_PDF)).toBeTruthy();
    expect(subirArchivo).not.toHaveBeenCalled();
    expect(leerBorrador().poliza?.documentoRef).toBeUndefined();
  });
});

describe('Descartar el borrador', () => {
  const guardado = async (repo: RepositorioRifadores) => repo.guardarBorrador({ ...borradorVacio(), id: 'RF-00999', premio: { nombre: 'Moto de prueba' } });

  it('si la API no deja descartar, se ve su mensaje y el borrador sigue', async () => {
    nav.ruta = '/crear/premio';
    nav.params = '';
    const base = crearRepositorioEjemplo();
    await guardado(base);
    const mensaje = 'Esta rifa tiene un pago en proceso. Espera a que termine para descartarla.';
    const descartarBorrador = vi.fn(() => Promise.reject(new ErrorRepositorio('invalido', mensaje, 'PAGO_PREVIO_PENDIENTE')));
    montar(<R7Premio />, { ...base, descartarBorrador });
    const dialogo = await screen.findByRole('dialog', { name: 'Tienes una rifa sin terminar' });
    await act(async () => {
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Empezar otra rifa' }));
    });
    expect(descartarBorrador).toHaveBeenCalled();
    expect((await within(dialogo).findByRole('alert')).textContent).toBe(mensaje);
    expect(screen.getByRole('dialog', { name: 'Tienes una rifa sin terminar' })).toBeTruthy();
    expect(leerBorrador().premio.nombre).toBe('Moto de prueba');
    expect(await base.obtenerBorrador()).not.toBeNull();
  });

  it('si sale bien, el asistente empieza de cero', async () => {
    nav.ruta = '/crear/premio';
    const base = crearRepositorioEjemplo();
    await guardado(base);
    montar(<R7Premio />, base);
    const dialogo = await screen.findByRole('dialog', { name: 'Tienes una rifa sin terminar' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Empezar otra rifa' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tienes una rifa sin terminar' })).toBeNull());
    expect(leerBorrador().premio.nombre).toBeUndefined();
    expect(await base.obtenerBorrador()).toBeNull();
  });
});
