import { redirect } from 'next/navigation';

/** La sesión de ejemplo está iniciada: la raíz lleva a Inicio. El alta empieza en /bienvenida. */
export default function Raiz() {
  redirect('/inicio');
}
