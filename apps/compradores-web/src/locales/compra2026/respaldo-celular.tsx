'use client';

/** El respaldo de entrega y su documento en celular, como en la app. */
import { FRASE_SIN_AUTORIZACION, Icono, Logo, useIdioma } from '@clover/ui-web';
import { RESPALDO_NO_ES_SEGURO, fecha, pesos, type RespaldoPublico } from '@clover/datos-compradores';
import { DatosCelular, DockCelular, EnlaceCelular, EnlacesCelular, Fila, Grupo, Seccion } from '@/locales/f2/celular';
import { QrEnlace } from './qr';
import { Certificado, enlaceRespaldo, estadoRespaldo, rutaDocumentoRespaldo } from './respaldo';

/** Qué cubre, de dónde sale la plata y qué hay que saber. */
export function RespaldoCelular({ r }: { r: RespaldoPublico }) {
  const { t } = useIdioma();
  return (
    <>
      <Certificado r={r} titulo="h2" />
      <div className="cb-respaldoque">
        <h2>{t('Si no te entregan, respondemos')}</h2>
        <p>{t(`Si ganas y pasan ${r.diasEntrega} días sin que el rifador te entregue, Clover te entrega el mismo premio o uno equivalente, de igual o mayor valor.`)}</p>
      </div>
      <Seccion id="de-donde-sale" titulo="De dónde sale la plata">
        <Grupo>
          <Fila icono="candado" titulo="De las ventas, que están guardadas" detalle="El rifador no las recibe hasta entregar" />
          <Fila icono="banco" titulo="Del fondo de Clover" detalle="Si las ventas no alcanzan" />
          <Fila icono="documento" titulo="Del rifador" detalle="Firmó que le responde a Clover" />
        </Grupo>
      </Seccion>
      <Seccion id="lo-que-tienes-que-saber" titulo="Lo que tienes que saber">
        <Grupo>
          <Fila icono="check" titulo="No te cuesta nada" detalle="Ya viene con tu boleto" />
          <Fila icono="perfil" titulo="Reclama a tiempo" detalle="Tu identidad se verifica como en cualquier premio" />
          <Fila icono="poliza" titulo="Hace las veces de la póliza" detalle="Todavía no trabajamos con una aseguradora. Cuando la haya, responde ella" />
          <Fila icono="info" titulo={RESPALDO_NO_ES_SEGURO} />
        </Grupo>
      </Seccion>
      <EnlacesCelular>
        <EnlaceCelular href={rutaDocumentoRespaldo(r.codigo)}>Ver el documento</EnlaceCelular>
        <EnlaceCelular href={`/verificar?codigo=${encodeURIComponent(r.codigo)}`}>Comprobar el código</EnlaceCelular>
      </EnlacesCelular>
    </>
  );
}

/** La misma hoja que se descarga, con su QR. */
export function DocumentoCelular({ r, error, bajando, alDescargar }: { r: RespaldoPublico; error: string; bajando: boolean; alDescargar: () => void }) {
  const { t } = useIdioma();
  const enlace = enlaceRespaldo(r);
  return (
    <>
      <article className="cb-hojarc" aria-labelledby="hoja-respaldo">
        <Logo alto={26} />
        <div>
          <h2 id="hoja-respaldo">{t('Respaldo de entrega')}</h2>
          <p>{r.texto}</p>
        </div>
        <DatosCelular
          pares={[
            { rotulo: 'Código', valor: r.codigo },
            { rotulo: 'Emitido', valor: fecha(r.emitido) },
            { rotulo: 'Premio', valor: r.rifa.premio.replace(/(\S)-(?=\S)/g, '$1-\u2060') },
            { rotulo: 'Cubre hasta', valor: pesos(r.cubreHasta) },
            { rotulo: 'Rifador', valor: r.rifador },
            { rotulo: 'Estado', valor: estadoRespaldo(r) },
          ]}
        />
        {r.rifa.premios.length > 1 && <p>{t(`Los ${r.rifa.premios.length} premios: ${r.rifa.premios.join(' · ')}`)}</p>}
        <div className="cb-hojarc__qr">
          <QrEnlace enlace={`https://${enlace}`} etiqueta={`Código QR de ${enlace}`} />
          <small>{t(`Escanéalo para comprobar que sigue activo, o entra a ${enlace}`)}</small>
        </div>
        <small>{r.aviso || `${RESPALDO_NO_ES_SEGURO} ${FRASE_SIN_AUTORIZACION}`}</small>
      </article>
      <DockCelular etiqueta="Descargar el documento" {...(error ? { nota: <span role="alert">{error}</span> } : {})}>
        <button type="button" className="cl-btn" disabled={bajando} aria-busy={bajando || undefined} onClick={alDescargar}>
          <Icono nombre="descargar" />
          {t(bajando ? 'Descargando…' : 'Descargar')}
        </button>
      </DockCelular>
    </>
  );
}
