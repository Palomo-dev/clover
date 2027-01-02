/**
 * La página del en vivo es igual para todos y no sabe quién mira: trae la ficha aunque esa persona se haya autoexcluido.
 * Aquí se decide si se le muestra. Mientras no se sepa, o si no se pudo saber, no se le muestra ni se le vende.
 */
import type { TuControl } from '../control';
import type { MioVivo } from '../vivo';
import type { Reparto } from './reparto';

export type VerRifa = 'si' | 'no' | 'esperando';

/** `control`: «Tu control», que se pide al abrir la app. `mio` manda: sabe si ya tiene boletos de esa rifa. */
export function verRifaEnVivo(conCuenta: boolean, mio: Pick<MioVivo, 'oculta'> | undefined, control: Pick<TuControl, 'estado'> | null): VerRifa {
  if (!conCuenta) return 'si';
  if (mio) return mio.oculta ? 'no' : 'si';
  if (!control) return 'esperando';
  return control.estado === 'autoexclusion' ? 'no' : 'si';
}

/** Lo suyo se reparte en minutos, menos cuando de eso depende ver la rifa: «Tu control» no cargó, o está excluida. */
export const repartoDeLoSuyo = (control: Pick<TuControl, 'estado'> | null, fallo: boolean): Reparto => (control ? control.estado === 'autoexclusion' : fallo) ? 'toque' : 'pagina';

/** Si lo suyo no cargó, cuándo se vuelve a pedir. */
export const OTRA_VEZ_LO_SUYO_MS = 30_000;
