'use client';

/** Piezas que se repiten antes, durante y después del en vivo. */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { nivelDe, pesos, type Rifa, type RifadorVivo, type RifaVivo } from '@clover/datos-compradores';
import { Avatar, FotoPremio, Icono, InsigniaVerificado, TEXTO_NIVEL } from '@clover/ui-web';
import { EnlaceDeVuelta } from '@/datos/camino';
import { useControl } from '@/datos/control';
import { useParametros } from '@/datos/parametros';
import { usePaisApp } from '@/idiomas';
import { useLugar } from '@/locales/compra2026/ciudad';
import { seCompraDesde } from '@/locales/compra2026/lugar-texto';
import { useAhora } from '@/locales/f1/comun';
import { FotoRifa } from '@/locales/kit';
import { pausaDeVentas } from '@/locales/ventas-pausa';

export const rutaVivo = (rifaId: string) => `/rifas/${encodeURIComponent(rifaId)}/en-vivo`;

/** La franja que no se oculta nunca. El nivel se dice cuando la ficha lo confirma, no antes. */
export function textoLegal(ficha: Rifa | null): string {
  const resto = '+18 · Juega con responsabilidad';
  return ficha ? `${TEXTO_NIVEL[nivelDe(ficha)]} · ${resto}` : resto;
}

/** La foto del premio o el dibujo de su categoría, que viene en la ficha. */
export function FotoVivo({ rifa, ficha, chica }: { rifa: Pick<RifaVivo, 'foto'>; ficha: Rifa | null; chica?: boolean }) {
  if (ficha) return <FotoRifa rifa={ficha} chica={chica ?? false} prioritaria={!chica} />;
  return rifa.foto ? <FotoPremio imagen={rifa.foto} alt="" /> : null;
}

export function Quien({ rifador, apoyo }: { rifador: RifadorVivo; apoyo?: ReactNode }) {
  return (
    <div className="cv-quien">
      <Avatar nombre={rifador.nombre} rifador decorativo tamano={40} {...(rifador.foto ? { imagen: rifador.foto } : {})} />
      <p>
        <b>
          <span translate="no">{rifador.nombre}</span>
          {rifador.verificado && <InsigniaVerificado tamano={16} />}
        </b>
        {apoyo && <small>{apoyo}</small>}
      </p>
    </div>
  );
}

/** Por qué no se puede comprar ahora, con las palabras de la ficha. `null`: sí se puede. */
export function useMotivoSinCompra(rifa: RifaVivo, ficha: Rifa | null, disponibles: number): string | null {
  const ahora = useAhora(30_000);
  const { control } = useControl();
  const { ciudad } = useLugar();
  const otroPais = usePaisApp() !== 'CO';
  const pausa = pausaDeVentas(ficha, null, useParametros());
  if (!rifa.enVenta || (ficha && (ficha.estado !== 'en_venta' || new Date(ficha.cierreVentas) <= ahora))) return 'Ventas cerradas';
  if (disponibles <= 0) return 'Se acabaron los boletos';
  if (otroPais) return 'Solo se vende en Colombia';
  // La ciudad de la conexión es aproximada: no alcanza para decirle a alguien que no puede comprar.
  if (ficha && ciudad && ciudad.origen !== 'conexion' && seCompraDesde(ficha.lugar, ciudad.municipio) === false) return `Desde ${ciudad.nombre} no la puedes comprar`;
  if (control && control.estado !== 'libre') return control.estado === 'pausa' ? 'Estás en pausa' : 'Autoexclusión activa';
  return pausa ? 'Ventas en pausa' : null;
}

/** El premio, el precio y lo que se puede hacer con la rifa. */
export function TarjetaPremio({ rifa, ficha, titulo, apoyo, children }: { rifa: RifaVivo; ficha: Rifa | null; titulo?: ReactNode; apoyo?: ReactNode; children: ReactNode }) {
  return (
    <div className="cv-premio">
      <span className="cv-premio__foto">
        <FotoVivo rifa={rifa} ficha={ficha} chica />
      </span>
      <p>
        <span>{titulo ?? <span translate="no">{rifa.nombre}</span>}</span>
        <span>
          <b>{pesos(rifa.precioBoleto, ficha?.moneda)}</b> <small>{apoyo ?? 'por boleto'}</small>
        </span>
      </p>
      {children}
    </div>
  );
}

export function VerLaRifa({ rifaId, principal }: { rifaId: string; principal: boolean }) {
  return (
    <EnlaceDeVuelta className={`cl-btn ${principal ? 'cl-btn--compra' : 'cl-btn--secundario'}`} href={`/rifas/${encodeURIComponent(rifaId)}`}>
      Ver la rifa
    </EnlaceDeVuelta>
  );
}

/** «En vivo» con el punto, sobre el video o una foto. */
export function ChipVivo({ children = 'En vivo' }: { children?: ReactNode }) {
  return <span className="cv-chip cv-chip--vivo">{children}</span>;
}

export function ChipViendo({ cuantos, texto }: { cuantos: string; texto: string }) {
  return (
    <span className="cv-chip" role="img" aria-label={texto}>
      <Icono nombre="ojo" tamano={16} />
      {cuantos}
    </span>
  );
}

/** Mientras se ve el video a pantalla completa, la página de atrás no se mueve. */
export function useSinDesplazar(activo: boolean) {
  useEffect(() => {
    if (!activo) return;
    // En <html> y no en <body>: las hojas guardan y devuelven el del body, y al salir con una abierta quedaría trabado.
    const { style } = document.documentElement;
    const antes = style.overflow;
    style.overflow = 'hidden';
    return () => {
      style.overflow = antes;
    };
  }, [activo]);
}

/** Una hoja abierta a la vez. `cerrar` no cambia, para no volver a mover el foco. */
export function useHoja<T extends string>() {
  const [hoja, setHoja] = useState<T | null>(null);
  return { hoja, abrir: setHoja, cerrar: useCallback(() => setHoja(null), []) };
}
