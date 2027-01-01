'use client';

/** Hojas sobre el en vivo: entrar para participar y reportar. El video sigue detrás. */
import Link from 'next/link';
import { useState } from 'react';
import { type MotivoReporteVivo } from '@clover/datos-compradores';
import { Icono, useIdioma } from '@clover/ui-web';
import { useMedia } from '@/locales/f1/comun';
import { Dialogo } from '@/locales/kit';
import { obtenerRepositorio } from '@/datos/proveedor';
import { motivoDe } from './usar-en-vivo';

export type ParaQue = 'comentar' | 'me_gusta' | 'recordar' | 'reportar';

const TITULO: Record<ParaQue, string> = {
  comentar: 'Entra para comentar',
  me_gusta: 'Entra para dar me gusta',
  recordar: 'Entra para que te lo recordemos',
  reportar: 'Entra para reportar',
};

/** Sin cuenta: por qué hace falta y por dónde entrar. Al terminar vuelve a `volver`. */
export function HojaEntrar({ para, volver, alCerrar }: { para: ParaQue | null; volver: string; alCerrar: () => void }) {
  // También sale en Rifas, donde cada texto pasa por `t`.
  const { t } = useIdioma();
  const celular = useMedia('(max-width: 767px)');
  const ruta = `/ingresar?volver=${encodeURIComponent(volver)}`;
  return (
    <Dialogo
      abierto={para !== null}
      alCerrar={alCerrar}
      titulo={t(TITULO[para ?? 'comentar'])}
      className="cv-hoja"
      sinCerrar={!celular}
      pie={
        <>
          <Link className="cl-btn cl-btn--compra cl-btn--bloque" href={ruta}>
            <Icono nombre="celular" tamano={20} />
            {t('Entrar con tu celular')}
          </Link>
          <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={`${ruta}&con=correo`}>
            <Icono nombre="correo" tamano={20} />
            {t('Entrar con tu correo')}
          </Link>
          <button type="button" className="cl-btn cl-btn--texto cl-btn--bloque" onClick={alCerrar}>
            {t(para === 'recordar' ? 'Ahora no' : 'Seguir viendo')}
          </button>
        </>
      }
    >
      <p>{t('Puedes ver el en vivo sin cuenta. Para escribir, preguntar o comprar necesitas una.')}</p>
    </Dialogo>
  );
}

export function HojaReportar({ abierta, rifaId, motivos, alCerrar, alEnviar }: { abierta: boolean; rifaId: string; motivos: MotivoReporteVivo[]; alCerrar: () => void; alEnviar: () => void }) {
  const [motivo, setMotivo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enviar = async () => {
    if (!motivo) return setError('Elige qué está pasando.');
    setEnviando(true);
    setError(null);
    try {
      await obtenerRepositorio().reportarEnVivo(rifaId, { motivo });
      setMotivo(null);
      alEnviar();
    } catch (e) {
      setError(motivoDe(e));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Dialogo
      abierto={abierta}
      alCerrar={alCerrar}
      titulo="¿Qué está pasando?"
      className="cv-hoja"
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--bloque" disabled={enviando} onClick={() => void enviar()}>
            {enviando ? 'Enviando…' : 'Enviar el reporte'}
          </button>
          <p className="cv-hoja__nota">Lo revisa una persona de Clover.</p>
        </>
      }
    >
      <fieldset className="cv-motivos">
        <legend className="cl-oculto">¿Qué está pasando?</legend>
        {motivos.map((m) => (
          <label key={m.codigo}>
            <input
              type="radio"
              name="cv-motivo"
              value={m.codigo}
              checked={motivo === m.codigo}
              onChange={() => {
                setMotivo(m.codigo);
                setError(null);
              }}
            />
            <span aria-hidden="true">
              <Icono nombre="check" tamano={16} />
            </span>
            {m.texto}
          </label>
        ))}
      </fieldset>
      {error && (
        <p className="cl-campo__error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {error}
        </p>
      )}
    </Dialogo>
  );
}
