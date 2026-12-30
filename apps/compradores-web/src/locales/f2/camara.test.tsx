// @vitest-environment jsdom
/** La cámara: el servidor revisa la cédula antes de dejar usarla y manda los pasos de la selfie. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ErrorDatos, type PasoVida, type PruebaVida } from '@clover/datos-compradores';
import { VisorCamara } from './camara';

const h = vi.hoisted(() => ({ repo: {} as Record<string, unknown> }));
vi.mock('@/datos/proveedor', () => ({ useRepositorio: () => h.repo }));

beforeEach(() => {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [{ stop: () => undefined }] }) } });
  vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(1280);
  vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(720);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,eA==');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

it('cédula: dice por qué no sirve y solo entrega la foto que el servidor acepta', async () => {
  const mala = new ErrorDatos('documento_ilegible', 'La foto salió movida. Sostén el celular quieto.', { codigoApi: 'DOCUMENTO_NO_SIRVE', detalles: { motivo: 'movida', titulo: 'La foto salió movida' } });
  const revisarCedula = vi.fn(async () => 'ARC-F').mockRejectedValueOnce(mala);
  h.repo = { revisarCedula };
  const alCapturar = vi.fn();
  render(<VisorCamara abierto modo="frente" para="registro" alCerrar={vi.fn()} alCapturar={alCapturar} />);
  await act(async () => undefined);
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Tomar foto' })));
  expect(screen.getByText('La foto salió movida')).toBeTruthy();
  expect(screen.getByText('Sostén el celular quieto.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Usar esta' })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Tomar otra' }));
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Tomar foto' })));
  fireEvent.click(screen.getByRole('button', { name: 'Usar esta' }));
  expect(alCapturar).toHaveBeenCalledWith('data:image/jpeg;base64,eA==', 'ARC-F');
  expect(revisarCedula).toHaveBeenCalledWith('frente', expect.any(Blob), 'registro');
});

it('selfie: hace los movimientos que pide el servidor y entrega la selfie que él guardó', async () => {
  vi.useFakeTimers();
  const pasos: PasoVida[] = ['frente', 'derecha'];
  const con = (hechos: number): PruebaVida => ({ id: 'p', pasos, hechos, siguiente: pasos[hechos] ?? null, selfie: hechos === 2 ? 'ARC-S' : null });
  h.repo = { empezarPruebaVida: async () => con(0), pasoPruebaVida: async (_id: string, paso: PasoVida) => con(pasos.indexOf(paso) + 1) };
  const alCapturar = vi.fn();
  render(<VisorCamara abierto modo="selfie" alCerrar={vi.fn()} alCapturar={alCapturar} />);
  await act(async () => vi.advanceTimersByTimeAsync(10));
  // Primero se explica; nada se toma hasta tocar «Empezar».
  expect(screen.getByText('Así es la selfie')).toBeTruthy();
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Empezar' })));
  expect(screen.getByText('Foto 1 de 2 · Se toma sola')).toBeTruthy();
  await act(async () => vi.advanceTimersByTimeAsync(2300));
  expect(screen.getByText('No te muevas')).toBeTruthy();
  expect(screen.getByText('3')).toBeTruthy();
  await act(async () => vi.advanceTimersByTimeAsync(3700));
  expect(screen.getByText('Gira la cabeza a tu derecha')).toBeTruthy();
  await act(async () => vi.advanceTimersByTimeAsync(4900));
  expect(screen.getByText('Ya tenemos tu selfie')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Usar esta' }));
  expect(alCapturar).toHaveBeenCalledWith(expect.any(String), 'ARC-S');
});
