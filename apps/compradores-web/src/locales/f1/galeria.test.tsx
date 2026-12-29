import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { rifas } from '@clover/datos-compradores/ejemplo';
import type { Rifa, VideoFicha } from '@clover/datos-compradores';
import { Galeria } from './ficha';

const rifa = rifas.find((r) => r.id === 'moto-yamaha-mt03') as Rifa;
const VIDEO: VideoFicha = { fuente: 'https://api.test/rifas/RF-1/video', portada: 'https://api.test/rifas/RF-1/video/portada', duracion: 32 };
const elVideo = () => document.querySelector('video');

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function abrir(video: VideoFicha) {
  render(<Galeria rifa={rifa} video={video} />);
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Ver video del premio, 0:32' })));
}

describe('Galería de la ficha', () => {
  it('reproduce el video de verdad, sin sonido al empezar', async () => {
    await abrir(VIDEO);
    expect(elVideo()?.getAttribute('src')).toBe(VIDEO.fuente);
    expect(elVideo()?.muted).toBe(true);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Activar el sonido' }));
    expect(elVideo()?.muted).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
  });

  it('si no carga lo dice, en vez de hacer como si avanzara', async () => {
    await abrir(VIDEO);
    fireEvent.error(elVideo()!);
    expect(elVideo()).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('No pudimos cargar el video');
    expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull();
  });
});
