'use client';

/** El código que llega al correo: confirma que quien lo pide es la persona dueña de la cuenta. */
import { useCallback, useState } from 'react';
import { ErrorDatos, segundosRestantes, type CodigoControl } from '@clover/datos-compradores';
import { Campo, CodigoVerificacion, useIdioma } from '@clover/ui-web';
import { Cargando, Esqueleto } from '@/locales';
import { SiFalla, useReloj, useTexto } from './piezas';

const reloj = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Se pide al llegar al paso del código (`enviar`) y se puede pedir otro cuando pasa el minuto. */
export function useCodigo(pedir: () => Promise<CodigoControl>) {
  const [enviado, setEnviado] = useState<{ codigo: CodigoControl; en: number } | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const enviar = useCallback(async () => {
    setPidiendo(true);
    setFallo(null);
    try {
      const codigo = await pedir();
      setEnviado({ codigo, en: Date.now() });
    } catch (e) {
      setFallo(e instanceof ErrorDatos && e.message ? e.message : 'No pudimos enviar el código. Revisa tu conexión.');
    } finally {
      setPidiendo(false);
    }
  }, [pedir]);
  return { enviado, fallo, pidiendo, enviar };
}

export function CampoCodigo({ codigo: { enviado, fallo, pidiendo, enviar }, valor, alCambiar, error, ocupado }: { codigo: ReturnType<typeof useCodigo>; valor: string; alCambiar: (v: string) => void; error: string | null; ocupado: boolean }) {
  const { t } = useIdioma();
  const texto = useTexto();
  const ahora = useReloj(1000);
  if (!enviado)
    return fallo ? (
      <div>
        <SiFalla>{fallo}</SiFalla>
        <div className="cw-botones26">
          <button type="button" className="cl-btn cl-btn--secundario" disabled={pidiendo} onClick={() => void enviar()}>
            {t('Intentar de nuevo')}
          </button>
        </div>
      </div>
    ) : (
      <Cargando etiqueta={t('Enviando el código')}>
        <Esqueleto alto={24} />
        <Esqueleto alto={64} />
      </Cargando>
    );
  // El reloj de la página va hasta un segundo atrás de cuando llegó el código.
  const momento = new Date(Math.max(ahora.getTime(), enviado.en));
  const vence = segundosRestantes(enviado.codigo.venceEn, momento);
  const espera = Math.ceil(enviado.codigo.reenviarEnSegundos - (momento.getTime() - enviado.en) / 1000);
  const malo = error ?? fallo;
  return (
    <div className="cw-ctl__codigo">
      <p>{texto(`Lo enviamos a ${enviado.codigo.destino} para saber que eres tú.`)}</p>
      <Campo como="grupo" etiqueta={t(`Código de ${enviado.codigo.cifras} cifras`)} {...(malo ? { error: texto(malo) } : {})}>
        <CodigoVerificacion longitud={enviado.codigo.cifras} valor={valor} deshabilitado={ocupado} alCambiar={alCambiar} />
      </Campo>
      <p className="cw-ctl__pie">
        <span>{t(vence > 0 ? `Vence en ${reloj(vence)}` : 'El código venció')}</span>
        {espera > 0 && vence > 0 ? (
          <span>{t(`Enviar otro en ${espera} s`)}</span>
        ) : (
          <button
            type="button"
            className="cl-enlace"
            disabled={pidiendo}
            onClick={() => {
              alCambiar('');
              void enviar();
            }}
          >
            {t('Enviar otro')}
          </button>
        )}
      </p>
    </div>
  );
}
