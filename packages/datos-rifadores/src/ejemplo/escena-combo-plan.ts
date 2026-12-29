/** Un combo de ejemplo ya sumado (`BR-COMBO…`), para ver los estados de sus pantallas sin esperar a que se guarde. */
import type { PlanPremios } from '../tipos';
import { crearCombosEjemplo } from './combo';
import { PLANES_COMBO } from './escena-combo';

export const escenaCombo = (id: string): PlanPremios | undefined => crearCombosEjemplo((p) => `${p}-0`, { semillas: PLANES_COMBO }).de(id);
