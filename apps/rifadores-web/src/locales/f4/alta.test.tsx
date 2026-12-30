import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, ErrorRepositorio } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { Bienvenida } from './r1-bienvenida';
import { Registro } from './r2-registro';
import { VerificacionIdentidad } from './r3-identidad';
import { EstadoVerificacion } from './r4-estado';
import { DatosBancariosAlta, DatosBancariosMenu } from './r5-banco';

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  useSearchParams: () => nav.params,
}));

function montar(ui: ReactNode, repo = crearRepositorioEjemplo()) {
  return { repo, ...render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>) };
}

/** Pega el código completo en la primera casilla. */
function escribirCodigo(codigo: string) {
  fireEvent.paste(screen.getByLabelText('Cifra 1 de 6'), { clipboardData: { getData: () => codigo } });
}

beforeEach(() => {
  window.sessionStorage.clear();
  nav.params = new URLSearchParams();
  nav.push.mockReset();
  nav.replace.mockReset();
});
afterEach(cleanup);

describe('R2 · Ingresar', () => {
  it('si ya pidió muchos códigos dice eso, y no que revise la conexión', async () => {
    const registrar = () => Promise.reject(new ErrorRepositorio('invalido', 'Hoy ya te enviamos muchos códigos. Usa el último que te llegó o inténtalo mañana.', 'MUCHOS_CODIGOS_HOY'));
    montar(<Registro paso="ingresar" />, { ...crearRepositorioEjemplo(), registrar });
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByText('Hoy ya te enviamos muchos códigos. Usa el último que te llegó o inténtalo mañana.')).toBeTruthy();
    expect(screen.queryByText(/Revisa tu conexión/)).toBeNull();
  });
});

describe('R1 · Bienvenida', () => {
  it('muestra las reglas y el ejemplo con las cifras de obtenerReglas', async () => {
    montar(<Bienvenida />);
    const { rifasPorMes, diasMinimosSorteo } = await crearRepositorioEjemplo().obtenerReglas();
    expect(await screen.findByText('Tu premio vale al menos el 30 % del total')).toBeTruthy();
    expect(screen.getByText(`Hasta ${rifasPorMes} rifas por mes`)).toBeTruthy();
    expect(screen.getByText(`El sorteo, a más de ${diasMinimosSorteo} días`)).toBeTruthy();
    expect(screen.getByText('Premio mínimo, 30 %')).toBeTruthy();
    expect(screen.getByText('$ 80.000.000')).toBeTruthy();
    expect(screen.getByText('$ 24.000.000')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Crear cuenta' })[0]?.getAttribute('href')).toBe('/registro');
    expect(screen.getAllByRole('link', { name: 'Ingresar' })[0]?.getAttribute('href')).toBe('/registro?paso=ingresar');
  });

  it('sin conexión ofrece reintentar y deja crear la cuenta', async () => {
    const repo = crearRepositorioEjemplo();
    repo.obtenerReglas = () => Promise.reject(new Error('sin red'));
    montar(<Bienvenida />, repo);
    expect(await screen.findByText('No pudimos cargar las reglas')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Crear cuenta' }).length).toBeGreaterThan(0);
  });
});

describe('Solo con correo', () => {
  it('no ofrece el celular mientras el servidor no mande SMS', async () => {
    nav.params = new URLSearchParams('paso=ingresar');
    const pregunta = vi.fn(async () => false);
    montar(<Registro paso="ingresar" />, { ...crearRepositorioEjemplo(), origen: 'api', ingresoCelular: pregunta });
    expect(await screen.findByLabelText('Correo')).toBeTruthy();
    await waitFor(() => expect(pregunta).toHaveBeenCalled());
    expect(screen.queryByRole('tab', { name: 'Celular' })).toBeNull();
  });

  it.each(['ingresar', null])('ofrece el celular de primero y el correo al lado (paso %s)', async (paso) => {
    nav.params = new URLSearchParams(paso ? `paso=${paso}` : '');
    montar(<Registro paso={paso} />, { ...crearRepositorioEjemplo(), origen: 'api', ingresoCelular: async () => true });
    expect(await screen.findByLabelText('Celular')).toBeTruthy();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Celular', 'Correo']);
    fireEvent.click(screen.getByRole('tab', { name: 'Correo' }));
    expect(await screen.findByLabelText('Correo')).toBeTruthy();
  });
});

describe('R2 · Registro', () => {
  it('con el servidor, una persona nueva ve el formulario vacío: no se le pide ningún perfil', async () => {
    const obtenerRifador = vi.fn(async () => Promise.reject(new Error('401')));
    montar(<Registro paso={null} />, { ...crearRepositorioEjemplo(), origen: 'api', obtenerRifador, ingresoCelular: async () => false });
    expect(((await screen.findByLabelText('Correo')) as HTMLInputElement).value).toBe('');
    expect(obtenerRifador).not.toHaveBeenCalled();
  });

  it('el formulario lleno pasa por sus tres partes, envía todo y sigue al código', async () => {
    const { repo } = montar(<Registro paso={null} />);
    const registrar = vi.spyOn(repo, 'registrar');
    expect(await screen.findByRole('heading', { name: 'Crea tu cuenta de rifador' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { name: 'Los datos de tu empresa' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { name: 'Revisa y acepta' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/registro?paso=codigo'));
    expect(registrar.mock.calls[0]?.[0]).toMatchObject({
      tipoPersona: 'juridica',
      medio: 'correo',
      persona: { razonSocial: 'Motos del Valle S.A.S.', nit: '900.000.000-0', mayorDeEdad: true, aceptaTerminos: true, autorizaDatos: true },
    });
  });

  it('ingresar pide solo el contacto y, con el código, lleva a Inicio', async () => {
    const { repo } = montar(<Registro paso="ingresar" />);
    const registrar = vi.spyOn(repo, 'registrar');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/registro?paso=codigo'));
    expect(registrar.mock.calls[0]?.[0].persona).toBeUndefined();
    cleanup();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    montar(<Registro paso="codigo" />);
    escribirCodigo('481027');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(nav.replace).toHaveBeenCalledWith('/inicio');
    vi.useRealTimers();
  });

  it('marca los errores de campo con el resumen arriba', async () => {
    nav.params = new URLSearchParams('estado=errores');
    montar(<Registro paso={null} />);
    expect(await screen.findByText('Revisa 4 datos para seguir.')).toBeTruthy();
    expect(screen.getByText('Revisa el NIT: son 9 dígitos y el dígito de verificación, así: 900.000.000-0.')).toBeTruthy();
    expect(screen.getByText('La cédula tiene entre 6 y 10 dígitos.')).toBeTruthy();
    expect(screen.getByText('Falta el certificado')).toBeTruthy();
    expect(screen.getByLabelText('NIT').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('link', { name: 'NIT' }).getAttribute('href')).toBe('#r2-nit');
  });

  it('un correo mal escrito no deja pasar de la primera parte', async () => {
    nav.params = new URLSearchParams('estado=correo');
    montar(<Registro paso={null} />);
    expect(await screen.findByText('Revisa el correo. Debe verse así: nombre@empresa.com')).toBeTruthy();
    expect(screen.getByLabelText('Correo').getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('Revisa 1 dato para seguir.')).toBeTruthy();
  });

  it('sin aceptar los términos no se envía el código', async () => {
    nav.params = new URLSearchParams('estado=aceptar');
    const { repo } = montar(<Registro paso={null} />);
    const registrar = vi.spyOn(repo, 'registrar');
    fireEvent.click(await screen.findByLabelText('Acepto los Términos y condiciones para rifadores.'));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('Acepta los términos para seguir.')).toBeTruthy();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('ingresar con un contacto sin cuenta lo dice y ofrece crearla', async () => {
    window.sessionStorage.setItem('clover-alta-desde', 'ingresar');
    const repo = crearRepositorioEjemplo();
    repo.verificarCodigo = () => Promise.reject(new ErrorRepositorio('invalido', 'Escribe tu nombre completo.', 'CAMPO_REQUERIDO'));
    montar(<Registro paso="codigo" />, repo);
    escribirCodigo('481027');
    expect((await screen.findByRole('alert')).textContent).toBe('Aún no hay una cuenta de rifador con este correo.');
    fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(nav.push).toHaveBeenCalledWith('/registro');
  });

  it('R2.1 muestra el error con el código 000000 del repositorio', async () => {
    montar(<Registro paso="codigo" />);
    escribirCodigo('000000');
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toBe('El código no coincide. Te quedan 2 intentos.');
    expect(nav.replace).not.toHaveBeenCalled();
  });

  it('R2.1 con un código válido pasa a la verificación de identidad', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    montar(<Registro paso="codigo" />);
    escribirCodigo('481027');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(nav.replace).toHaveBeenCalledWith('/identidad');
    vi.useRealTimers();
  });
});

describe('R3 · Verificación de identidad', () => {
  it('una foto que no es de una cédula se rechaza con el motivo, y no se puede usar', async () => {
    const repo = crearRepositorioEjemplo();
    repo.revisarCedula = () =>
      Promise.reject(new ErrorRepositorio('invalido', 'No vemos una cédula. Pon tu cédula dentro del marco.', 'DOCUMENTO_NO_SIRVE', { motivo: 'no_es_cedula', titulo: 'No vemos una cédula' }));
    montar(<VerificacionIdentidad />, repo);
    fireEvent.change(await screen.findByLabelText('Elegir la foto de la cédula'), { target: { files: [new File(['x'], 'gato.png', { type: 'image/png' })] } });
    expect(await screen.findByRole('heading', { name: 'No vemos una cédula' })).toBeTruthy();
    expect(screen.getByText('Pon tu cédula dentro del marco.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Usar esta foto' })).toBeNull();
  });

  it('con el servidor, corregir una foto pide todas de nuevo: nunca se manda una inventada', async () => {
    nav.params = new URLSearchParams('paso=reverso');
    montar(<VerificacionIdentidad />, { ...crearRepositorioEjemplo(), origen: 'api' });
    expect(await screen.findByText('0 de 4 listos')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Enviar' })).toBeNull();
  });

  it('al volver, lo que el servidor ya aceptó no se pide otra vez y se envía', async () => {
    const repo = { ...crearRepositorioEjemplo(), origen: 'api' as const, avanceIdentidad: async () => ({ frente: 'ARC-F', reverso: 'ARC-R', selfie: 'ARC-S' }) };
    const enviar = vi.spyOn(repo, 'enviarIdentidad');
    montar(<VerificacionIdentidad />, repo);
    expect(await screen.findByText('4 de 4 listos')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(enviar).toHaveBeenCalledWith({ frente: 'ARC-F', reverso: 'ARC-R', selfie: 'ARC-S', autorizaBiometricos: true }));
  });

  it('el servidor revisa la foto subida antes de dejar usarla', async () => {
    const { repo } = montar(<VerificacionIdentidad />);
    const revisar = vi.spyOn(repo, 'revisarCedula');
    const entrada = await screen.findByLabelText('Elegir la foto de la cédula');
    const foto = new File(['x'], 'cedula-frente.png', { type: 'image/png' });
    fireEvent.change(entrada, { target: { files: [foto] } });
    expect(await screen.findByText('Se lee bien')).toBeTruthy();
    expect(revisar).toHaveBeenCalledWith('frente', foto);
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }));
    expect(await screen.findByText('Sube las dos caras')).toBeTruthy();
    expect(screen.getByText(/cedula-frente.png · se lee bien/)).toBeTruthy();
  });

  it('sin la autorización no se puede tomar la selfie', async () => {
    nav.params = new URLSearchParams('estado=autorizacion');
    montar(<VerificacionIdentidad />);
    fireEvent.click(await screen.findByRole('button', { name: 'Autorizar y seguir' }));
    expect(screen.getByText('Marca la casilla para autorizar.')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Autorizar y seguir' }));
    expect(screen.getByRole('heading', { name: 'Ahora, una selfie en vivo' })).toBeTruthy();
  });

  it('la cámara no se pide sin explicarlo antes, y sin cámara hay otras salidas', async () => {
    nav.params = new URLSearchParams('estado=cedula-antes');
    montar(<VerificacionIdentidad />);
    fireEvent.click(await screen.findByRole('button', { name: 'Tomar foto' }));
    expect(screen.getByRole('heading', { name: 'Clover necesita tu cámara' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('heading', { name: 'La cámara está desactivada' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Verificarme por videollamada' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pedir la videollamada' }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/identidad/estado'));
  });

  it('con todo listo envía la verificación y pasa a R4', async () => {
    nav.params = new URLSearchParams('estado=todo-listo');
    const { repo } = montar(<VerificacionIdentidad />);
    const enviar = vi.spyOn(repo, 'enviarIdentidad');
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar' }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/identidad/estado'));
    expect(enviar.mock.calls[0]?.[0].autorizaBiometricos).toBe(true);
  });
});

describe('R4 · Estado de la verificación', () => {
  it('aprobada con las fechas de obtenerVerificacion', async () => {
    montar(<EstadoVerificacion />);
    expect(await screen.findByText('Identidad verificada')).toBeTruthy();
    expect(screen.getAllByText('04/03/2025 · 10:12').length).toBe(1);
    expect(screen.getAllByText('04/03/2025 · 10:15').length).toBe(2);
    expect(screen.getByRole('link', { name: 'Registrar mi cuenta' }).getAttribute('href')).toBe('/banco');
  });

  it('en revisión manual muestra la fecha límite que calcula la API (días hábiles y festivos)', async () => {
    nav.params = new URLSearchParams('estado=revision');
    const repo = crearRepositorioEjemplo();
    const base = await repo.obtenerVerificacion();
    repo.obtenerVerificacion = async () => ({
      ...base!,
      estado: 'En revisión manual',
      respuestaEstimada: { etiqueta: 'Te respondemos antes de', en: '2026-12-09T18:00:00-05:00', texto: 'Martes 09/12/2026 · 18:00', pie: '' },
    });
    montar(<EstadoVerificacion />, repo);
    expect(await screen.findByText('09/12/2026 · 18:00')).toBeTruthy();
  });

  it('rechazada muestra el motivo y lleva a corregir el reverso', async () => {
    nav.params = new URLSearchParams('estado=rechazada');
    montar(<EstadoVerificacion />);
    expect(await screen.findByRole('heading', { name: 'El reverso quedó cortado' })).toBeTruthy();
    expect(screen.getByText('No se ven los números de la parte de abajo.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Repetir el reverso' }).getAttribute('href')).toBe('/identidad?paso=reverso');
  });

  it('si aún no se ha enviado, invita a empezar', async () => {
    const repo = crearRepositorioEjemplo();
    repo.obtenerVerificacion = () => Promise.resolve(null);
    montar(<EstadoVerificacion />, repo);
    expect(await screen.findByText('Aún no has enviado tu verificación')).toBeTruthy();
  });
});

describe('R5 · Datos bancarios', () => {
  it('desde el menú muestra la cuenta registrada y pide confirmar antes de cambiarla', async () => {
    montar(<DatosBancariosMenu />);
    expect(await screen.findByText('Confirmada')).toBeTruthy();
    expect(screen.getByLabelText('Cuenta terminada en 4321')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar cuenta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar la cuenta' }));
    expect(screen.getByRole('heading', { name: '¿Dónde te enviamos la plata?' })).toBeTruthy();
  });

  it('guarda la cuenta y avisa', async () => {
    const { repo } = montar(<DatosBancariosAlta />);
    const guardar = vi.spyOn(repo, 'guardarCuentaBancaria');
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('heading', { name: 'Cuenta guardada' })).toBeTruthy();
    expect(screen.getByText('Banco de ejemplo · Corriente · termina en 4321. Los primeros 7 días, los pagos no salen solos: los revisa una persona de Clover.')).toBeTruthy();
    expect(guardar.mock.calls[0]?.[0]).toMatchObject({ titular: 'Motos del Valle S.A.S.', documentoTitular: '900.000.000-0', tipo: 'Corriente' });
  });

  it('titular que no coincide deja Guardar deshabilitado', async () => {
    nav.params = new URLSearchParams('estado=titular');
    montar(<DatosBancariosAlta />);
    expect(await screen.findByText('Está a nombre de Andrés Gómez, no de Motos del Valle S.A.S.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Guardar' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('la certificación se sube al elegirla y se guarda su referencia', async () => {
    nav.params = new URLSearchParams('estado=formulario');
    const { repo } = montar(<DatosBancariosMenu />);
    const subir = vi.spyOn(repo, 'subirArchivo');
    const guardar = vi.spyOn(repo, 'guardarCuentaBancaria');
    const entrada = (await screen.findByLabelText('Certificación bancaria', { selector: 'input' })) as HTMLInputElement;
    fireEvent.change(entrada, { target: { files: [new File(['%PDF-1.4'], 'certificacion.pdf', { type: 'application/pdf' })] } });
    await waitFor(() => expect(subir).toHaveBeenCalledWith('certificacion_bancaria', expect.any(File), 'certificacion.pdf'));
    await waitFor(() => expect(screen.queryByText('Leyendo la certificación…')).toBeNull());
    fireEvent.change(screen.getByLabelText('Banco'), { target: { value: 'Banco Ejemplo' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Ahorros' }));
    fireEvent.change(screen.getByLabelText('Número de cuenta'), { target: { value: '0011223344' } });
    fireEvent.change(screen.getByLabelText('Confirma el número de cuenta'), { target: { value: '0011223344' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(guardar).toHaveBeenCalled());
    expect(guardar.mock.calls[0]?.[0].certificacion).toBe('ARC-EJEMPLO0001');
  });

  it('lo que se lee de la certificación llena el formulario, sin cambiar lo ya escrito ni la confirmación', async () => {
    nav.params = new URLSearchParams('estado=formulario');
    const { repo } = montar(<DatosBancariosMenu />);
    vi.spyOn(repo, 'leerCertificacion').mockResolvedValue({ leida: true, banco: 'Banco Ejemplo', tipo: 'Corriente', numero: '00112233445', expedida: '20/12/2026' });
    const entrada = (await screen.findByLabelText('Certificación bancaria', { selector: 'input' })) as HTMLInputElement;
    fireEvent.change(screen.getByLabelText('Número de cuenta'), { target: { value: '999888777' } });
    fireEvent.change(entrada, { target: { files: [new File(['%PDF-1.4'], 'certificacion.pdf', { type: 'application/pdf' })] } });
    expect(await screen.findByText(/Expedida el 20\/12\/2026/)).toBeTruthy();
    expect((screen.getByLabelText('Banco') as HTMLSelectElement).value).toBe('Banco Ejemplo');
    expect((screen.getByRole('radio', { name: 'Corriente' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Número de cuenta') as HTMLInputElement).value).toBe('999888777');
    expect((screen.getByLabelText('Confirma el número de cuenta') as HTMLInputElement).value).toBe('');
  });

  it('una certificación de otra persona se rechaza al subirla, con el motivo del servidor', async () => {
    nav.params = new URLSearchParams('estado=formulario');
    const { repo } = montar(<DatosBancariosMenu />);
    const motivo = 'La certificación está a nombre de otra persona.';
    vi.spyOn(repo, 'leerCertificacion').mockRejectedValue(new ErrorRepositorio('invalido', motivo, 'TITULAR_NO_COINCIDE'));
    const entrada = (await screen.findByLabelText('Certificación bancaria', { selector: 'input' })) as HTMLInputElement;
    fireEvent.change(entrada, { target: { files: [new File(['%PDF-1.4'], 'certificacion.pdf', { type: 'application/pdf' })] } });
    expect(await screen.findByText(motivo)).toBeTruthy();
    expect(screen.queryByText('certificacion.pdf')).toBeNull();
  });

  it('un archivo que no sirve muestra el mensaje de la API y no se sube', async () => {
    nav.params = new URLSearchParams('estado=formulario');
    const { repo } = montar(<DatosBancariosMenu />);
    const subir = vi.spyOn(repo, 'subirArchivo');
    const entrada = (await screen.findByLabelText('Certificación bancaria', { selector: 'input' })) as HTMLInputElement;
    fireEvent.change(entrada, { target: { files: [new File(['hola'], 'notas.txt', { type: 'text/plain' })] } });
    expect(await screen.findByText('Este archivo no es PDF. Sube un archivo PDF.')).toBeTruthy();
    expect(subir).not.toHaveBeenCalled();
  });

  it('desde el menú exige los datos con los textos de la app', async () => {
    nav.params = new URLSearchParams('estado=formulario');
    montar(<DatosBancariosMenu />);
    fireEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Elige el banco.')).toBeTruthy();
    expect(screen.getByText('Elige si es de ahorros o corriente.')).toBeTruthy();
    expect(screen.getByText('Escribe el número de cuenta completo.')).toBeTruthy();
    expect(screen.getByText('Sube la certificación bancaria.')).toBeTruthy();
  });
});
