import { textoLugar, type Rifa } from '@clover/datos-rifadores';

/** «Solo Antioquia», «Todo el país»: va en la cabecera de un combo. */
export const dondeCombo = (rifa: Rifa) => (!rifa.lugar || rifa.lugar.tipo === 'pais' ? 'Todo el país' : `Solo ${textoLugar(rifa.lugar)}`);
