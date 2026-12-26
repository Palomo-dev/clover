import { useEffect, useMemo } from 'react';

/** Dirección local de una foto, para mostrarla mientras se revisa. */
export function useImagen(foto: Blob | null): string | null {
  const url = useMemo(() => (foto && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(foto) : null), [foto]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return url;
}
