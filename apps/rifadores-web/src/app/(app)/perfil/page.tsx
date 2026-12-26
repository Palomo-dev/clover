'use client';

import { PantallaPerfil } from '@/locales/f7/perfil';
import { PantallaPerfilPublico } from '@/locales/f7/perfil-publico';
import { useVariante } from '@/locales/variante';

/** El menú del perfil. `?estado=editando` y `?estado=errores` siguen abriendo el editor, como antes. */
export default function Perfil() {
  const variante = useVariante();
  return variante === 'editando' || variante === 'errores' ? <PantallaPerfilPublico /> : <PantallaPerfil />;
}
