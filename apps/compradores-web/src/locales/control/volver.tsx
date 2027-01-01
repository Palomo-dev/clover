'use client';

/** Se cumplió el tiempo y quiere volver a comprar: elige un límite, lo confirma con el código y espera unos días. */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { PERIODO, PERIODOS, diaSinAno, enDias, type PeriodoLimite, type TuControl } from '@clover/datos-compradores';
import { Segmentado, useIdioma } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { VolverCelular } from '../cuenta-celular/control-paginas';
import { segunPantalla } from '../cuenta-celular/piezas';
import { CampoCodigo, useCodigo } from './codigo';
import { CampoMonto, MarcoPaso, RUTA, Rapidos, conControl, useAccion, useTexto } from './piezas';

function Contenido({ control }: { control: TuControl }) {
  const router = useRouter();
  const repo = useRepositorio();
  const { t } = useIdioma();
  const texto = useTexto();
  const [paso, setPaso] = useState<'limite' | 'codigo'>('limite');
  const [periodo, setPeriodo] = useState<PeriodoLimite>('mes');
  const [valor, setValor] = useState(0);
  const [escrito, setEscrito] = useState('');
  const { ocupado, fallo, hacer, olvidarFallo } = useAccion();
  const pedir = useCallback(() => repo.pedirCodigoRegreso(), [repo]);
  const codigo = useCodigo(pedir);
  const x = control.autoexclusion;
  const puede = Boolean(x?.puedePedirVolver && !x.regreso);
  useEffect(() => {
    if (!puede) router.replace(RUTA);
  }, [puede, router]);
  if (!puede) return null;
  const { esperaVolverDias: espera, limiteVolverMeses: meses } = control.opciones;
  const cifras = codigo.enviado?.codigo.cifras ?? 6;
  const atras = () => {
    olvidarFallo();
    setEscrito('');
    if (paso === 'codigo') setPaso('limite');
    else router.push(RUTA);
  };
  const enviar = async () => {
    if (!(await hacer(() => repo.pedirRegreso({ periodo, limite: valor, codigo: escrito })))) setEscrito('');
  };
  return (
    <MarcoPaso titulo="Volver a comprar" atras={atras} className="cw-ctl--paso">
      {paso === 'limite' ? (
        <>
          <h1 className="cw-ctl__titulo">{t(`Piénsalo ${espera} días`)}</h1>
          <p className="cw-ctl__intro">{texto(`El ${diaSinAno(enDias(new Date(), espera))} te preguntamos otra vez. Si no respondes, la autoexclusión sigue.`)}</p>
          <section className="cw-ctl__form cw-ctl__sigue" aria-labelledby="ctl-con">
            <div>
              <h2 id="ctl-con">{t('Vuelve con un límite')}</h2>
              <p className="cw-apoyo">{t(`Es obligatorio los primeros ${meses} meses. Luego lo cambias cuando quieras.`)}</p>
            </div>
            <Segmentado etiqueta={t('Cada cuánto')} opciones={PERIODOS.map((p) => ({ clave: p, etiqueta: t(PERIODO[p].chip) }))} activa={periodo} alCambiar={setPeriodo} />
            <CampoMonto valor={valor} moneda={control.moneda} alCambiar={setValor} etiqueta={`Tu límite por ${PERIODO[periodo].nombre}`} />
            <Rapidos valores={control.opciones.botonesVolver} valor={valor} moneda={control.moneda} alElegir={setValor} />
          </section>
          <div className="cw-ctl__botones">
            <button
              type="button"
              className="cl-btn"
              disabled={valor === 0}
              onClick={() => {
                setPaso('codigo');
                void codigo.enviar();
              }}
            >
              {t('Pedir volver')}
            </button>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={atras}>
              {t('Cancelar')}
            </button>
          </div>
        </>
      ) : (
        <>
          <h1 className="cw-ctl__titulo">{t('Escribe el código')}</h1>
          <CampoCodigo
            codigo={codigo}
            valor={escrito}
            alCambiar={(v) => {
              olvidarFallo();
              setEscrito(v);
            }}
            error={fallo}
            ocupado={ocupado}
          />
          <div className="cw-ctl__botones">
            <button type="button" className="cl-btn" disabled={ocupado || escrito.length < cifras} onClick={() => void enviar()}>
              {t('Confirmar el pedido')}
            </button>
            <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado} onClick={atras}>
              {t('Volver')}
            </button>
          </div>
        </>
      )}
    </MarcoPaso>
  );
}
export const Volver = conControl(segunPantalla(VolverCelular, Contenido), 'Volver a comprar');
