'use client';

/**
 * Primera vez: tu ciudad (tablero LugarInicio). Se puede usar la ubicación, escribirla a mano o dejarlo para después.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Marco } from '@/locales';
import { EstadoCentrado } from '@/locales/kit';
import { ciudadDe, useLugar } from '@/locales/compra2026/ciudad';
import { DialogoLugar, DialogoUbicacion } from '@/locales/compra2026/lugar';
import { pedirUbicacion } from '@/locales/registro/ubicacion';
import { useRepositorio } from '@/datos/proveedor';

export default function PaginaCiudad() {
  const repo = useRepositorio();
  const router = useRouter();
  const { elegir } = useLugar();
  const [dialogo, setDialogo] = useState<'permiso' | 'buscar' | null>(null);
  const [nota, setNota] = useState<string>();
  const [ubicando, setUbicando] = useState(false);

  const usar = async () => {
    setDialogo(null);
    setUbicando(true);
    const { ubicacion, negado } = await pedirUbicacion();
    const m = ubicacion ? await repo.municipioPorUbicacion(ubicacion).catch(() => null) : null;
    setUbicando(false);
    if (m) {
      elegir(ciudadDe(m, 'dispositivo'));
      router.push('/rifas');
      return;
    }
    setNota(negado ? 'No tenemos permiso para ver tu ubicación. Escribe tu municipio.' : 'No encontramos tu municipio con tu ubicación. Escríbelo.');
    setDialogo('buscar');
  };

  return (
    <Marco activa="rifas" pie>
      <div className="cw-pagina cw-llena">
        <div className="cw-contenedor">
        <EstadoCentrado
          icono="ubicacion"
          titulo="¿En qué ciudad estás?"
          texto="Hay rifas que solo se venden en una ciudad o en un departamento. Así ves las que puedes comprar."
          acciones={
            <>
              <button type="button" className="cl-btn" disabled={ubicando} onClick={() => setDialogo('permiso')}>
                {ubicando ? 'Buscando tu ciudad…' : 'Usar mi ubicación'}
              </button>
              <button
                type="button"
                className="cl-btn cl-btn--secundario"
                onClick={() => {
                  setNota(undefined);
                  setDialogo('buscar');
                }}
              >
                Elegir mi ciudad
              </button>
              <Link className="cl-enlace cw-ciudad-despues" href="/rifas">
                Ahora no
              </Link>
            </>
          }
        />
        </div>
      </div>
      <DialogoUbicacion abierto={dialogo === 'permiso'} alCerrar={() => setDialogo(null)} alContinuar={() => void usar()} />
      <DialogoLugar abierto={dialogo === 'buscar'} buscar nota={nota} alCerrar={() => setDialogo(null)} alElegir={() => router.push('/rifas')} />
    </Marco>
  );
}
