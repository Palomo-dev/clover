'use client';

/**
 * El en vivo de una rifa: `/rifas/{id}/en-vivo`. Prueba, cuenta 3, en vivo y resumen; si no puede, por qué.
 * `?ver=ultimo` abre directo cómo le fue la última vez, sin prender la cámara.
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { Rifa, VivoDeRifa } from '@clover/datos-rifadores';
import { Boton } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { useRifaId } from '@/locales/f6/comunes';
import { Cargando, EstadoCentrado, EstadoErrorCarga } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { ResumenEnVivo } from './resumen';
import { Sesion } from './sesion';

/** A dónde ir para resolver lo que no lo deja salir. */
const SALIDA: Record<string, { texto: string; href: string }> = {
  IDENTIDAD_SIN_VERIFICAR: { texto: 'Verificar mi identidad', href: '/identidad' },
  EN_VIVO_CORTADO: { texto: 'Escribir a soporte', href: '/historial?seccion=soporte' },
  CUENTA_SUSPENDIDA: { texto: 'Escribir a soporte', href: '/historial?seccion=soporte' },
};

export function PantallaEnVivo() {
  const id = useRifaId();
  const ruta = `/rifas/${encodeURIComponent(id)}`;
  const soloVer = useSearchParams().get('ver') === 'ultimo';
  const carga = useDatos<{ vivo: VivoDeRifa; rifa: Rifa }>(async (r) => {
    const [vivo, rifa] = await Promise.all([r.obtenerVivo(id), r.obtenerRifa(id)]);
    return { vivo, rifa };
  }, [id]);
  const [termino, setTermino] = useState<VivoDeRifa | null>(null);
  const marco = (contenido: React.ReactNode) => (
    <Marco activo="rifas" sinBarra="celular" celular={{ titulo: 'Salir en vivo', atras: ruta }}>
      <div className="rwa-estados" style={{ display: 'contents' }}>{contenido}</div>
    </Marco>
  );

  if (carga.estado === 'error') {
    return marco(
      carga.codigo === 'no-encontrado' ? (
        <EstadoCentrado icono="buscar" titulo="No encontramos esta rifa" texto="Revisa el enlace, o búscala en tus rifas." acciones={<Boton href="/rifas" comoEnlace={Link}>Ver mis rifas</Boton>} />
      ) : (
        <EstadoErrorCarga alReintentar={carga.recargar} />
      ),
    );
  }
  if (carga.estado !== 'listo') {
    return marco(
      <Cargando etiqueta="Abriendo tu en vivo">
        <span className="cl-esqueleto rv-esqueleto" />
      </Cargando>,
    );
  }
  const { rifa } = carga.datos;
  const vivo = termino ?? carga.datos.vivo;
  const enAire = vivo.estado === 'en_vivo' || vivo.estado === 'reconectando';
  if (vivo.ultimo && (termino || (soloVer && !enAire))) return <ResumenEnVivo id={id} rifa={rifa} vivo={vivo} />;
  if (!enAire && !vivo.puede) {
    const salida = SALIDA[vivo.porQueNo?.codigo ?? ''];
    return marco(
      <EstadoCentrado
        icono="video"
        titulo="Ahora no puedes salir en vivo"
        texto={vivo.porQueNo?.texto}
        acciones={
          <>
            {salida ? (
              <Boton href={salida.href} comoEnlace={Link}>
                {salida.texto}
              </Boton>
            ) : null}
            <Boton variante={salida ? 'secundario' : 'principal'} href={ruta} comoEnlace={Link}>
              Volver a la rifa
            </Boton>
          </>
        }
      />,
    );
  }
  return <Sesion key={id} id={id} vivo={vivo} rifa={rifa} alTerminar={setTermino} />;
}
