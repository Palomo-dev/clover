'use client';

import { useDatos } from '@/datos/proveedor';
import { RespaldoPorPublicar } from '@/locales/f5/respaldo-pagina';
import { useRifaId } from '@/locales/f6/comunes';
import { etapaDeRifa } from '@/locales/kit';
import { RespaldoRifa } from '@/locales/respaldo/respaldo';

export default function PaginaRespaldo() {
  // Antes de publicar se firma; publicada, se consulta. Mientras carga o si falla, responde la segunda.
  const id = useRifaId();
  const { datos } = useDatos((r) => r.obtenerRifa(id), [id]);
  return datos && etapaDeRifa(datos.estado) === 'antes' && datos.estado !== 'Cancelada' ? <RespaldoPorPublicar id={id} /> : <RespaldoRifa />;
}
