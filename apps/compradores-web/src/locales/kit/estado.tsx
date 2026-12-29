'use client';

/**
 * Estado centrado: vacío, error, sin conexión o éxito, para toda una página o una zona.
 *
 *   <EstadoCentrado icono="boleto" titulo="Aquí van tus boletos" texto="Compra el primero y lo ves aquí."
 *     acciones={<><BotonEnlace href="/rifas">Ver rifas</BotonEnlace><Boton variante="secundario">Verificar</Boton></>} />
 *   <EstadoCentrado tono="error" titulo="No pudimos cargar esto" … />
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono, useIdioma } from '@clover/ui-web';

/** menta: vacío o éxito · blanco: error (el error no es rojo) · amarillo: sin conexión o algo por resolver. */
export type TonoEstado = 'vacio' | 'exito' | 'error' | 'aviso';

export function EstadoCentrado({
  tono = 'vacio',
  icono,
  titulo,
  texto,
  acciones,
  nivel = 1,
  children,
}: {
  tono?: TonoEstado;
  icono?: NombreIcono;
  titulo: ReactNode;
  texto?: ReactNode;
  /** La principal primero. */
  acciones?: ReactNode;
  /** 1 si es lo único de la página; 2 si la página ya tiene su h1. */
  nivel?: 1 | 2;
  children?: ReactNode;
}) {
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  const deTono: NombreIcono = tono === 'exito' ? 'check' : tono === 'error' ? 'alerta' : tono === 'aviso' ? 'sin-red' : 'buscar';
  return (
    <div className={`cw-estado cw-estado--${tono}`} role={tono === 'error' || tono === 'aviso' ? 'alert' : undefined}>
      <span className="cw-estado__icono">
        <Icono nombre={icono ?? deTono} tamano={32} />
      </span>
      <Titulo className="cw-estado__titulo">{titulo}</Titulo>
      {texto && <p className="cw-estado__texto">{texto}</p>}
      {children}
      {acciones && <div className="cw-estado__acciones">{acciones}</div>}
    </div>
  );
}

/** Error al cargar, con el texto de siempre. `alReintentar` vuelve a pedir los datos. */
export function EstadoErrorCarga({ alReintentar, nivel = 1, titulo = 'No pudimos cargar esto' }: { alReintentar: () => void; nivel?: 1 | 2; titulo?: string }) {
  const { t } = useIdioma();
  return (
    <EstadoCentrado
      tono="error"
      nivel={nivel}
      titulo={t(titulo)}
      texto={t('El problema es nuestro. Prueba otra vez en un momento.')}
      acciones={
        <button type="button" className="cl-btn" onClick={alReintentar}>
          {t('Reintentar')}
        </button>
      }
    />
  );
}

/** Sin internet (`useSinRed()` de `@/locales/f1/comun`). */
export function EstadoSinConexion({ alReintentar, nivel = 1 }: { alReintentar: () => void; nivel?: 1 | 2 }) {
  const { t } = useIdioma();
  return (
    <EstadoCentrado
      tono="aviso"
      nivel={nivel}
      titulo={t('Sin conexión')}
      texto={t('Revisa tu internet. Tus boletos guardados sí los puedes ver.')}
      acciones={
        <>
          <button type="button" className="cl-btn" onClick={alReintentar}>
            {t('Reintentar')}
          </button>
          <Link className="cl-btn cl-btn--secundario" href="/boletos">
            {t('Ver mis boletos')}
          </Link>
        </>
      }
    />
  );
}
