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
  const buscarCategoria = () => document.getElementById('r7-categoria') as HTMLButtonElement;
  /** El campo «Categoría», cuando ya se puede tocar. */
  async function botonCategoria(): Promise<HTMLButtonElement> {
    await waitFor(() => expect(buscarCategoria()?.disabled).toBe(false), { timeout: 4000 });
    return buscarCategoria();
  }
  async function abrirCategorias(): Promise<HTMLElement> {
    fireEvent.click(await botonCategoria());
    return screen.findByRole('dialog', { name: 'Categoría' });
  }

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
    const boton = await botonCategoria();
    expect(obtenerCategorias).toHaveBeenCalled();
    // El borrador del ejemplo es la moto: la categoría se muestra tal cual.
    await waitFor(() => expect(boton.textContent).toContain('Motos'));
    const d = await abrirCategorias();
    expect(within(d).getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual(['Motos', 'Viajes · por validar']);
    expect(within(d).getByRole<HTMLInputElement>('radio', { name: 'Motos' }).checked).toBe(true);
    fireEvent.click(within(d).getByRole('radio', { name: /Viajes/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Categoría' })).toBeNull());
    expect((await botonCategoria()).textContent).toContain('Viajes');
    expect(leerBorrador().premio.categoria).toBe('Viajes');
  });

  it('con la fuente de ejemplo trae la lista única de la API (12 categorías, con vivienda)', async () => {
    nav.ruta = '/crear/premio';
    montar(<R7Premio />);
    await botonCategoria();
    const nombres = within(await abrirCategorias())
      .getAllByRole('radio')
      .map((r) => r.closest('label')?.textContent);
    expect(nombres).toHaveLength(12);
    expect(nombres).toContain('Vivienda');
    expect(nombres).toContain('Computadores y tecnología');
    expect(nombres).toContain('Viajes · por validar');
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
    expect(buscarCategoria().disabled).toBe(true);
    falla = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await botonCategoria();
  });

  it('R12 muestra el nombre de la categoría tal cual', async () => {
    nav.ruta = '/crear/resumen';
    montar(<R12Resumen />);
    expect(await screen.findByText('· Motos', { exact: false })).toBeTruthy();
  });
});

it('R7 · «Escribir a soporte» lleva a Soporte, no a los chats con compradores', async () => {
  nav.ruta = '/crear/premio';
  montar(<R7Premio />);
  fireEvent.click(await screen.findByRole('button', { name: 'Qué no se puede rifar' }));
  const d = await screen.findByRole('dialog', { name: 'No se puede rifar' });
  expect(within(d).getByRole('link', { name: 'Escribir a soporte' }).getAttribute('href')).toBe('/historial?seccion=soporte');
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
  });

  it('un archivo que no es foto dice cuáles sirven y no se sube', async () => {
    nav.ruta = '/crear/premio';
    const base = crearRepositorioEjemplo();
    const subirArchivo = vi.fn(base.subirArchivo);
    montar(<R7Premio />, { ...base, subirArchivo });
    const entrada = await screen.findByLabelText('Elegir fotos del premio');
    fireEvent.change(entrada, { target: { files: [archivo('notas.txt', 'text/plain')] } });
    expect(await screen.findByText('no es JPG, PNG ni WEBP. Elige otra.', { exact: false })).toBeTruthy();
    expect(subirArchivo).not.toHaveBeenCalled();
    expect(leerBorrador().premio.fotosRef ?? []).toEqual([]);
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
    const cambiar = await screen.findByLabelText('Cambiar factura de compra', { selector: 'input' });
    fireEvent.change(cambiar, { target: { files: [archivo('factura-nueva.pdf', 'application/pdf')] } });
    expect(screen.getAllByText('Subiendo…', { exact: false }).length).toBeGreaterThan(0);
    await waitFor(() => expect(leerBorrador().evidencias.find((e) => e.id === 'factura')).toMatchObject({ archivo: 'ARC-EJEMPLO0001', estado: 'Cargada' }));
    expect(screen.getByText('factura-nueva.pdf')).toBeTruthy();
  });

  it('un .txt muestra el mensaje de la API (fuente de ejemplo) en rojo', async () => {
    nav.ruta = '/crear/evidencias';
    montar(<R10Evidencias />);
    const cambiar = await screen.findByLabelText('Cambiar factura de compra', { selector: 'input' });
    fireEvent.change(cambiar, { target: { files: [archivo('factura.txt', 'text/plain')] } });
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toBe(MENSAJE_TIPO_EVIDENCIA);
    expect(!!alerta.closest('.is-mal')).toBe(true);
  });

  it('solo PDF (A-13): un .jpg se rechaza con el mensaje de la API y no se sube', async () => {
    nav.ruta = '/crear/evidencias';
    nav.params = '';
    const base = crearRepositorioEjemplo();
    const subirArchivo = vi.fn(base.subirArchivo);
    montar(<R10Evidencias />, { ...base, subirArchivo });
    const cambiar = await screen.findByLabelText('Cambiar factura de compra', { selector: 'input' });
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
    const cambiar = await screen.findByLabelText('Cambiar factura de compra', { selector: 'input' });
    fireEvent.change(cambiar, { target: { files: [archivo('factura.pdf', 'application/pdf')] } });
    expect((await screen.findByRole('alert')).textContent).toBe(MENSAJE_TIPO_EVIDENCIA);
    const factura = leerBorrador().evidencias.find((e) => e.id === 'factura');
    expect(factura?.archivo).toBeUndefined();
    expect(factura?.estado).toBe('Pendiente');
  });
});

describe('R10 · con el servidor, la factura se lee de verdad', () => {
  const VIN = '9FKRH0710T2000123';
  async function subirFactura(leerFactura: RepositorioRifadores['leerFactura']) {
    nav.ruta = '/crear/evidencias';
    nav.params = '';
    const base = crearRepositorioEjemplo();
    await base.guardarBorrador({ ...borradorVacio(), boletos: 1000, precio: 80_000, premio: { nombre: 'Nevera LG', valor: 32_000_000 }, loteria: 'medellin', fechaSorteo: '2027-01-15' });
    montar(<R10Evidencias />, { ...base, origen: 'api', leerFactura });
    const entrada = await screen.findByLabelText(/^(Subir|Cambiar) factura de compra/, { selector: 'input' });
    fireEvent.change(entrada, { target: { files: [archivo('factura.pdf', 'application/pdf')] } });
  }

  it('dice cuántos datos coinciden y ofrece el serial que trae', async () => {
    const leerFactura = vi.fn(() =>
      Promise.resolve({ total: 32_000_000, serial: VIN, revisiones: [{ clave: 'comprador' as const, estado: 'coincide' as const }, { clave: 'producto' as const, estado: 'coincide' as const }] }),
    );
    await subirFactura(leerFactura);
    expect(await screen.findByText(/Coinciden 3 de 3 datos/)).toBeTruthy();
    expect(leerFactura).toHaveBeenCalledWith(expect.any(String), 'ARC-EJEMPLO0001', {});
    fireEvent.click(screen.getByRole('button', { name: /Revisar/ }));
    const d = await screen.findByRole('dialog', { name: 'Lo que leímos' });
    expect(within(d).getByText(VIN)).toBeTruthy();
    expect(within(d).queryByText(/inteligencia artificial/)).toBeNull();
    fireEvent.click(within(d).getByRole('button', { name: 'Sí, usar estos datos' }));
    expect(await screen.findByDisplayValue(VIN)).toBeTruthy();
  });

  it('si es de otra persona, lo dice y no la guarda', async () => {
    const motivo = 'Esta factura está a nombre de otra persona.';
    await subirFactura(() => Promise.reject(new ErrorRepositorio('invalido', motivo, 'FACTURA_A_NOMBRE_DE_OTRO')));
    expect((await screen.findByRole('alert')).textContent).toBe(motivo);
    await waitFor(() => expect(leerBorrador().evidencias.find((e) => e.id === 'factura')?.archivo).toBeUndefined());
  });

  it('si no se pudo leer, no dice que coincide', async () => {
    await subirFactura(() => Promise.resolve(null));
    expect(await screen.findByText('No pudimos leer esta factura')).toBeTruthy();
    expect(screen.queryByText(/Coinciden/)).toBeNull();
    expect(leerBorrador().evidencias.find((e) => e.id === 'factura')?.archivo).toBe('ARC-EJEMPLO0001');
  });
});

describe('R10 · la foto del serial se lee para ayudar, sin frenar', () => {
  const IMEI = '490154203237518';
  async function subirFoto(leerSerial: RepositorioRifadores['leerSerial'], escrito = '') {
    nav.ruta = '/crear/evidencias';
    nav.params = '';
    const base = crearRepositorioEjemplo();
    await base.guardarBorrador({ ...borradorVacio(), boletos: 1000, precio: 80_000, premio: { nombre: 'Teléfono', categoria: 'Celulares', valor: 3_000_000 }, loteria: 'medellin', fechaSorteo: '2027-01-15' });
    montar(<R10Evidencias />, { ...base, origen: 'api', leerFactura: () => Promise.resolve(null), leerSerial });
    const campo = (await screen.findByLabelText('IMEI')) as HTMLInputElement;
    if (escrito) fireEvent.change(campo, { target: { value: escrito } });
    fireEvent.change(document.getElementById('r10-serial-archivo') as HTMLInputElement, { target: { files: [archivo('serial.jpg', 'image/jpeg')] } });
    return campo;
  }
  const serialGuardado = () => leerBorrador().evidencias.find((e) => e.id === 'serial');

  it('llena el IMEI vacío y lo deja en el borrador', async () => {
    const campo = await subirFoto(() => Promise.resolve({ serial: IMEI, enFactura: 'coincide' }));
    await waitFor(() => expect(campo.value).toBe(IMEI));
    expect(screen.getByText(/Es el mismo de la factura/)).toBeTruthy();
    expect(serialGuardado()).toMatchObject({ estado: 'Cargada', archivo: 'ARC-EJEMPLO0001', datos: { imei: IMEI } });
    fireEvent.change(campo, { target: { value: '123' } });
    expect(screen.queryByText(/Es el mismo de la factura/)).toBeNull();
  });

  it('no pisa lo que la persona escribió', async () => {
    const campo = await subirFoto(() => Promise.resolve({ serial: IMEI }), '356938035643809');
    expect(await screen.findByText(new RegExp(`En la foto leímos ${IMEI}`))).toBeTruthy();
    expect(campo.value).toBe('356938035643809');
  });

  it.each([
    ['no se lee', () => Promise.resolve({})],
    ['falla la red', () => Promise.reject(new ErrorRepositorio('red', 'sin red'))],
  ])('si %s, la foto queda y se escribe a mano', async (_, leer) => {
    const campo = await subirFoto(leer);
    await waitFor(() => expect(screen.queryByText(/Leyendo el número/)).toBeNull());
    fireEvent.change(campo, { target: { value: IMEI } });
    await waitFor(() => expect(serialGuardado()?.estado).toBe('Cargada'));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('R11 · póliza propia', () => {
  /** Un borrador guardado que aún no tiene póliza (el del ejemplo ya trae una). */
  async function sinPoliza(): Promise<RepositorioRifadores> {
    const repo = crearRepositorioEjemplo();
    await repo.guardarBorrador({ ...borradorVacio(), boletos: 1000, precio: 80_000, premio: { nombre: 'Moto', valor: 32_000_000 }, loteria: 'medellin', fechaSorteo: '2027-01-15' });
    return repo;
  }

  it('con la aliada no finge una consulta: muestra de una vez la prima y dice que es estimada', async () => {
    nav.ruta = '/crear/poliza';
    nav.params = '';
    montar(<R11Poliza />, await sinPoliza());
    fireEvent.click(await screen.findByRole('radio', { name: /Cotizar con la aseguradora aliada/ }));
    expect(document.body.textContent).not.toContain('Cotizando');
    expect(document.body.textContent).toContain('Prima estimada');
  });

  it('sube el PDF y guarda poliza.documentoRef', async () => {
    nav.ruta = '/crear/poliza';
    nav.params = '';
    montar(<R11Poliza />, await sinPoliza());
    fireEvent.click(await screen.findByRole('radio', { name: /Subir una póliza propia/ }));
    expect(screen.queryByRole('button', { name: 'Cancelar la subida: póliza en PDF' })).toBeNull();
    const entrada = screen.getByLabelText('Subir póliza en PDF');
    fireEvent.change(entrada, { target: { files: [archivo('poliza.pdf', 'application/pdf')] } });
    expect(screen.getByText('Subiendo…', { exact: false })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancelar la subida: póliza en PDF' })).toBeTruthy();
    await waitFor(() => expect(leerBorrador().poliza?.documentoRef).toBe('ARC-EJEMPLO0001'));
  });

  it('solo PDF (A-13): un .jpg se rechaza con el mensaje de la API y no se sube', async () => {
    nav.ruta = '/crear/poliza';
    nav.params = '';
    const base = await sinPoliza();
    const subirArchivo = vi.fn(base.subirArchivo);
    montar(<R11Poliza />, { ...base, subirArchivo });
    fireEvent.click(await screen.findByRole('radio', { name: /Subir una póliza propia/ }));
    const entrada = screen.getByLabelText('Subir póliza en PDF');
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
    // Se confirma antes de borrar.
    expect(descartarBorrador).not.toHaveBeenCalled();
    const confirmar = await screen.findByRole('dialog', { name: '¿Empezar otra rifa?' });
    await act(async () => {
      fireEvent.click(within(confirmar).getByRole('button', { name: 'Borrar y empezar' }));
    });
    expect(descartarBorrador).toHaveBeenCalled();
    expect((await within(confirmar).findByRole('alert')).textContent).toBe(mensaje);
    expect(screen.getByRole('dialog', { name: '¿Empezar otra rifa?' })).toBeTruthy();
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
    fireEvent.click(within(await screen.findByRole('dialog', { name: '¿Empezar otra rifa?' })).getByRole('button', { name: 'Borrar y empezar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(leerBorrador().premio.nombre).toBeUndefined();
    expect(await base.obtenerBorrador()).toBeNull();
  });
});
