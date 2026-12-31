'use client';

/** Lámina 01: «Muestra el premio en vivo» en el resumen de la rifa, con lo que diga el servidor. */
import Link from 'next/link';
import { formatearCantidad, formatearHora, type VivoDeRifa } from '@clover/datos-rifadores';
import { Icono, useIdioma } from '@clover/ui-web';
import { diaEnPalabras, horaEnPalabras } from './textos';

export const estaEnVivo = (v: VivoDeRifa | null): boolean => v?.estado === 'en_vivo' || v?.estado === 'reconectando';
/** El bloque trae el botón Trébol de la vista: lo demás baja de tono. */
export const vivoManda = (v: VivoDeRifa | null): boolean => !!v && (v.puede || estaEnVivo(v));

export function BloqueVivo({ vivo, ruta }: { vivo: VivoDeRifa; ruta: string }) {
  const { t, idioma } = useIdioma();
  const ya = estaEnVivo(vivo);
  const para = vivo.programadoPara;
  const boletos = vivo.ultimo?.cifras.boletos ?? 0;
  const titulo = ya ? 'Estás en vivo ahora' : para ? 'Tu en vivo está programado' : 'Muestra el premio en vivo';
  const texto = ya ? 'Tus compradores te están viendo. Vuelve a prender tu cámara desde aquí.' : 'Tus compradores te ven, te preguntan y eligen su boleto sin salir del video.';
  return (
    <section className="rv-bloque" aria-label={t('En vivo')}>
      <h2>{t(titulo)}</h2>
      {!ya && !vivo.puede ? (
        <p>{t(vivo.porQueNo?.texto ?? 'Ahora no puedes salir en vivo')}</p>
      ) : para && !ya ? (
        <p>
          {diaEnPalabras(para, idioma)} · {horaEnPalabras(formatearHora(para), idioma)}
        </p>
      ) : (
        <p>{t(texto)}</p>
      )}
      {vivoManda(vivo) ? (
        <Link className="cl-btn cl-btn--compra cl-btn--bloque" href={`${ruta}/en-vivo`}>
          <Icono nombre="camara" tamano={20} />
          {t(ya ? 'Volver a tu en vivo' : 'Salir en vivo')}
        </Link>
      ) : null}
      {vivo.puede && !ya ? (
        <Link className="rv-bloque__otro" href={`${ruta}/en-vivo/programar`}>
          {t(para ? 'Cambiar el día o la hora' : 'Programarlo para otro día')}
        </Link>
      ) : null}
      {vivo.ultimo && !ya ? (
        <Link className="rv-bloque__ultimo" href={`${ruta}/en-vivo?ver=ultimo`}>
          <span>
            <b>{t('Cómo te fue la última vez')}</b>
            <small>{t(boletos === 1 ? '1 boleto mientras transmitías' : `${formatearCantidad(boletos)} boletos mientras transmitías`)}</small>
          </span>
          <Icono nombre="adelante" tamano={20} />
        </Link>
      ) : null}
    </section>
  );
}
