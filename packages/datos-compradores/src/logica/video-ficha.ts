import type { Rifa, Video, VideoFicha } from '../tipos';

/** El video de la ficha: el que el rifador subió con el premio y, si no hay, uno suyo de Descubrir sobre esa rifa. */
export function videoDeFicha(rifa: Pick<Rifa, 'id' | 'videoPremio'>, deDescubrir: Video[]): VideoFicha | null {
  return rifa.videoPremio ?? deDescubrir.find((v) => v.rifaId === rifa.id) ?? null;
}
