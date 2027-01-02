import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ErrorDatos, type Rifa, type Rifador } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';
import { ComprobanteCelular } from '@/locales/f1/garantias-celular';
import { SIN_DOCUMENTO, VisorComprobante, conComprobante, fichaGarantia } from '@/locales/f1/garantias';
import { EnlaceDocumento, rutaDeApi } from './documentos';

const repo = vi.hoisted(() => ({ modo: 'api', descargar: vi.fn() }));
vi.mock('./proveedor', () => ({ useRepositorio: () => repo }));

afterEach(() => {
  cleanup();
  repo.modo = 'api';
  repo.descargar.mockReset();
});

describe('EnlaceDocumento', () => {
  const enlace = (api?: string) => (
    <EnlaceDocumento ejemplo="/ejemplo/acta.pdf" api={api}>
      Ver el acta
    </EnlaceDocumento>
  );

  it('con datos de ejemplo abre el archivo de ejemplo', () => {
    repo.modo = 'ejemplo';
    render(enlace('/rifas/RF-1/acta-resultado.pdf'));
    expect(screen.getByRole('link').getAttribute('href')).toBe('/ejemplo/acta.pdf');
  });

  it('con la API baja el PDF del servidor y, si falla, dice por qué', async () => {
    repo.descargar.mockRejectedValue(new ErrorDatos('no_encontrado', 'Esta rifa todavía no tiene acta.'));
    render(enlace('/rifas/RF-1/acta-resultado.pdf'));
    fireEvent.click(screen.getByRole('link'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Esta rifa todavía no tiene acta.'));
    expect(repo.descargar).toHaveBeenCalledWith('/rifas/RF-1/acta-resultado.pdf');
  });

  it('con la API y sin ruta no se pinta: nunca el documento de ejemplo', () => {
    render(enlace());
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('reconoce las direcciones de la API', () => {
    expect(rutaDeApi('http://127.0.0.1:8000/boletos/1/comprobante.pdf')).toBe('/boletos/1/comprobante.pdf');
    expect(rutaDeApi('https://otra.example/x.pdf')).toBeNull();
  });
});

describe('garantías con los comprobantes del servidor', () => {
  it('usa sus datos y nunca llama seguro ni póliza al respaldo de Clover', async () => {
    const { rifa, rifador } = (await crearRepositorioEjemplo({ latenciaMs: 0 }).rifa('moto-yamaha-mt03')) as { rifa: Rifa; rifador: Rifador };
    const conRespaldo: Rifa = { ...rifa, garantias: { ...rifa.garantias, poliza: '', respaldo: 'RC-00142', polizaVigente: true } };
    const ficha = fichaGarantia('poliza', conRespaldo, rifador);
    expect(ficha.dato).toContain('Respaldo RC-00142');
    expect(`${ficha.titulo} ${ficha.corto} ${ficha.documento}`).not.toMatch(/póliza|seguro|aseguradora/i);

    const delServidor = conComprobante(ficha, [{ id: 'p', tipo: 'poliza', titulo: 'Entrega respaldada', cumplida: true, dato: 'RC-00142', datos: [{ rotulo: 'Número', valor: 'RC-00142' }] }]);
    expect(delServidor).toMatchObject({ dato: 'RC-00142', cumplida: true, filas: [{ rotulo: 'Número', valor: 'RC-00142' }] });
    expect(conComprobante(ficha, [{ id: 'p', tipo: 'poliza', titulo: 'x', datos: [] }])).toBe(ficha);
  });

  it('con el servidor no dibuja un documento: van los datos y se dice por qué no está', async () => {
    const { rifa, rifador } = (await crearRepositorioEjemplo({ latenciaMs: 0 }).rifa('moto-yamaha-mt03')) as { rifa: Rifa; rifador: Rifador };
    const ficha = conComprobante(fichaGarantia('premio', rifa, rifador), [{ id: 'p', tipo: 'premio', titulo: 'Premio verificado', cumplida: true, datos: [{ rotulo: 'Factura', valor: 'FE-4410' }] }]);

    const ancha = render(<VisorComprobante ficha={ficha} acciones={<button type="button">Ver en grande</button>} />);
    expect(screen.getByText('FE-4410')).toBeTruthy();
    expect(screen.getByText(SIN_DOCUMENTO)).toBeTruthy();
    expect(ancha.container.querySelector('.cw-visor__papel, .cw-visor__renglon')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();

    const celular = render(<ComprobanteCelular rifa={rifa} ficha={ficha} alReintentar={vi.fn()} />);
    expect(screen.getByText('FE-4410')).toBeTruthy();
    expect(screen.getByText(SIN_DOCUMENTO)).toBeTruthy();
    expect(celular.container.querySelector('.ca-visor')).toBeNull();
    expect(screen.queryByText('Guardar PDF')).toBeNull();
  });
});
