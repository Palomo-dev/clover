import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearRepositorioEjemplo, ErrorRepositorio, type RepositorioRifadores } from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';
import { PanelAsistente } from '@/locales/panel-asistente';
import { PantallaAutomaticas } from './automaticas';
import { PantallaPerfil } from './perfil';
import { erroresDescripcion, erroresTextoVideo } from './logica';
import { PantallaVideoNuevo } from './video-nuevo';
import { PantallaVideos } from './videos';

const nav = vi.hoisted(() => ({ ruta: '/videos', params: new URLSearchParams(), push: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.ruta,
  useSearchParams: () => nav.params,
  useRouter: () => ({ push: nav.push, replace: nav.push, back: vi.fn() }),
}));

function montar(ui: ReactNode, ruta: string, estado = '') {
  nav.ruta = ruta;
  nav.params = new URLSearchParams(estado ? { estado } : {});
  const repo = crearRepositorioEjemplo();
  render(<ProveedorDatos repo={repo}>{ui}</ProveedorDatos>);
  return repo;
}

afterEach(cleanup);

describe('R21 · Mis videos', () => {
  it('lista los cinco videos con su estado, cada uno con ícono y palabra', async () => {
    const repo = montar(<PantallaVideos />, '/videos');
    const videos = await repo.listarVideos();
    const tabla = await screen.findByRole('table');
    const filas = within(tabla).getAllByRole('row').slice(1);
    expect(filas).toHaveLength(5);
    videos.forEach((v, i) => {
      const fila = filas[i]!;
      within(fila).getByText(v.titulo);
      within(fila).getByText(v.estado);
    });
    // Chips con el conteo por estado
    screen.getByRole('button', { name: /Todos\s*5/ });
    screen.getByRole('button', { name: /Publicados\s*2/ });
  });

  it('retirar un video pide confirmación y lo deja como Retirado', async () => {
    const repo = montar(<PantallaVideos />, '/videos');
    fireEvent.click(await screen.findByRole('button', { name: 'Retirar video' }));
    const dialogo = await screen.findByRole('dialog', { name: '¿Retirar este video?' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Retirar video' }));
    await screen.findByText('Retiramos el video.');
    const retirados = (await repo.listarVideos()).filter((v) => v.estado === 'Retirado');
    expect(retirados).toHaveLength(2);
  });
});

describe('R20 · Subir video', () => {
  it('rechaza un texto que promete ganar y no deja enviar', async () => {
    montar(<PantallaVideoNuevo />, '/videos/nuevo');
    const texto = await screen.findByLabelText('Texto del video');
    const enviar = screen.getByRole('button', { name: 'Enviar a revisión' });
    expect((enviar as HTMLButtonElement).disabled).toBe(false);
    fireEvent.change(texto, { target: { value: 'Así es la moto. Gana seguro con tu boleto.' } });
    await screen.findByText('Quita “Gana seguro”. En Clover no se promete ganar.');
    expect(texto.getAttribute('aria-invalid')).toBe('true');
    expect((screen.getByRole('button', { name: 'Enviar a revisión' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('agregar la fecha y el precio pide confirmación con antes y después', async () => {
    montar(<PantallaVideoNuevo />, '/videos/nuevo');
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar al texto' }));
    const dialogo = await screen.findByRole('dialog', { name: '¿Cambiar el texto del video?' });
    within(dialogo).getByText('Antes');
    within(dialogo).getByText('Después');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Sí, cambiar' }));
    const texto = (await screen.findByLabelText('Texto del video')) as HTMLTextAreaElement;
    expect(texto.value).toBe('Así es la Yamaha MT-03 2027 que rifamos. Sorteo el 15/01/2027 con la Lotería de Medellín. Boleto a $ 80.000.');
    await screen.findByText('Cambiamos el texto del video.');
  });

  it('valida teléfonos, enlaces y promesas en los textos públicos', () => {
    expect(erroresTextoVideo('Llámame al 300 000 0000')).toContain('Quita el número de teléfono del texto. Los datos de contacto no se publican en Clover.');
    expect(erroresTextoVideo('Mira www.otra-pagina.com/pago')).toContain('Quita el enlace del texto. Los videos no pueden llevar enlaces.');
    expect(erroresDescripcion('Aquí sí ganas la moto')).toContain('Quita “Aquí sí ganas”. En Clover no se promete ganar.');
    expect(erroresTextoVideo('Sorteo el 15/01/2027. Boleto a $ 80.000.')).toEqual([]);
  });
});

describe('R28 · Respuestas automáticas', () => {
  it('guarda los temas elegidos', async () => {
    const repo = montar(<PantallaAutomaticas />, '/respuestas-automaticas');
    const entrega = await screen.findByRole('checkbox', { name: /Entrega del premio/ });
    expect((entrega as HTMLInputElement).checked).toBe(false);
    const guardar = screen.getByRole('button', { name: 'Guardar' }) as HTMLButtonElement;
    expect(guardar.disabled).toBe(true);
    fireEvent.click(entrega);
    screen.getByText('Tienes cambios sin guardar.');
    expect(guardar.disabled).toBe(false);
    fireEvent.click(guardar);
    await screen.findByText('Guardamos tus respuestas automáticas.');
    const config = await repo.obtenerAutomaticas('RF-00142');
    expect(config.temas.entrega).toBe(true);
    expect(config.temas.fecha).toBe(true);
  });

  it('sin temas marcados muestra el error y no deja guardar', async () => {
    montar(<PantallaAutomaticas />, '/respuestas-automaticas');
    await screen.findByRole('checkbox', { name: /Entrega del premio/ });
    for (const n of [/Fecha y lotería/, /Precio y boletos/, /Cómo se elige/, /Autorización y póliza/]) fireEvent.click(screen.getByRole('checkbox', { name: n }));
    await screen.findByText('Elige al menos un tema o apaga las respuestas automáticas.');
    expect((screen.getByRole('button', { name: 'Guardar' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('cada respuesta del registro va marcada como respuesta automática', async () => {
    const repo = montar(<PantallaAutomaticas />, '/respuestas-automaticas');
    const registro = await repo.listarRegistroAutomatico('RF-00142');
    const marcas = await screen.findAllByText('Respuesta automática · Inteligencia artificial');
    expect(marcas).toHaveLength(Math.min(4, registro.length));
  });
});

describe('Panel del asistente', () => {
  it('dice «Inteligencia artificial» y Escape lo cierra', async () => {
    const alCerrar = vi.fn();
    montar(<PanelAsistente alCerrar={alCerrar} />, '/inicio');
    await screen.findAllByText(/una inteligencia artificial/, {}, { timeout: 8000 });
    const panel = screen.getByRole('dialog', { name: 'Asistente de Clover' });
    within(panel).getByText('Inteligencia artificial');
    within(panel).getByText('Hola. Soy el Asistente de Clover, una inteligencia artificial. Te ayudo a crear tu rifa y tus videos. Puedo equivocarme: revisa lo que te sugiero. No cambio nada sin que lo confirmes.');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(alCerrar).toHaveBeenCalled();
  });

  it('en crear rifa trae lo que falta con las cifras de la rifa', async () => {
    montar(<PanelAsistente alCerrar={() => undefined} />, '/crear/evidencias');
    await screen.findByText('Paso 4 de 6 · Evidencias', {}, { timeout: 8000 });
    screen.getByText('4 de 7 listos');
    await waitFor(() => expect(screen.getByText('$ 18.240.000')).toBeTruthy());
  });
});

describe('R19 · Perfil público', () => {
  function montarPerfil(cambios: Partial<RepositorioRifadores>) {
    nav.ruta = '/perfil';
    nav.params = new URLSearchParams();
    const base = crearRepositorioEjemplo();
    const repo: RepositorioRifadores = {
      ...base,
      origen: 'api',
      obtenerRifador: async () => ({ ...(await base.obtenerRifador()), seguidores: null }),
      ...cambios,
    };
    render(
      <ProveedorDatos repo={repo}>
        <PantallaPerfil />
      </ProveedorDatos>,
    );
    return repo;
  }

  it('con seguidores en null muestra «—» con texto accesible, nunca 0', async () => {
    montarPerfil({});
    const vista = await screen.findByRole('region', { name: 'Vista previa del perfil' });
    expect(within(vista).getByLabelText('Seguidores: sin dato').textContent).toBe('—');
    expect(within(vista).queryByText('0')).toBeNull();
  });

  it('el nombre es de solo lectura y sale de la verificación de identidad', async () => {
    montarPerfil({});
    const nombre = (await screen.findByLabelText('Nombre público')) as HTMLInputElement;
    expect(nombre.readOnly).toBe(true);
    screen.getByText('Tu nombre sale de tu verificación de identidad.');
  });

  it('muestra bajo el campo el mensaje con que la API rechaza la descripción', async () => {
    const actualizar = vi.fn().mockRejectedValue(new ErrorRepositorio('invalido', 'Quita los teléfonos y enlaces de tu descripción.', 'CONTENIDO_NO_PERMITIDO'));
    montarPerfil({ actualizarPerfil: actualizar });
    const descripcion = await screen.findByLabelText('Descripción');
    fireEvent.change(descripcion, { target: { value: 'Concesionario de motos en Cali. Entregamos las motos matriculadas en nuestra sede.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toContain('Quita los teléfonos y enlaces de tu descripción.');
    expect(document.getElementById('r19-descripcion-ayuda')?.contains(alerta)).toBe(true);
    expect(descripcion.getAttribute('aria-invalid')).toBe('true');
    expect(actualizar).toHaveBeenCalledWith({ descripcion: 'Concesionario de motos en Cali. Entregamos las motos matriculadas en nuestra sede.', ciudad: expect.any(String) });
  });
});
