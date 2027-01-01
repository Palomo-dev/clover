'use client';

/**
 * C11 · Resultado del sorteo en celular, como en la app: quien gana lo ve en Trébol de lado a lado; los demás, con su
 * título. Debajo, el número ganador con las cifras que cuentan, cómo se eligió y la evidencia en una hoja.
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { avancePremio, fecha, fechaHora, hora, miles, nombreLoteria, numeroBoleto, numeroGanador, pesos, rangoBoletos, reglaSorteo, type BoletoConRifa, type Reclamo, type ResultadoSorteo, type Rifa } from '@clover/datos-compradores';
import { BotonIcono, CifraMonumental, Etiqueta, Icono, Logo, useIdioma } from '@clover/ui-web';
import { EnlaceDocumento } from '@/datos/documentos';
import { cuantosPremios, esCombo } from '@/locales/compra2026/combo';
import { FotoDePremio } from '@/locales/compra2026/dibujos';
import { FotoRifa } from '@/locales/kit/rifa';
import { Marco } from '@/locales/marco';
import { EnlaceDato } from '@/locales/sorteo/comun';
import { EnlaceSorteo } from '@/locales/sorteo/enlace';
import { Columna, DatosCelular, DockCelular, EnlacesCelular, EstadoCelular, FichaChica, HojaCelular, ListaDatos, NotaCelular, Seccion, TituloGrande } from './celular';
import { useAviso, useCompartirEnlace, useRecordar } from './comunes';

export interface DatosResultado {
  actual: BoletoConRifa;
  mios: BoletoConRifa[];
  resultado: ResultadoSorteo | null;
  reclamo: Reclamo | null;
  avisar: boolean;
}

const TITULO = 'Resultado del sorteo';

export function ResultadoCelularCargando({ boletoId, alReintentar }: { boletoId: string; alReintentar?: () => void }) {
  const { t } = useIdioma();
  return (
    <Marco activa="boletos" pie sinPestanas celular={{ titulo: TITULO, atras: `/boletos/${boletoId}` }}>
      <Columna>
        {alReintentar ? (
          <EstadoCelular
            error
            icono="alerta"
            titulo="No pudimos cargar el resultado"
            texto="Revisa tu conexión e intenta de nuevo."
            acciones={
              <button type="button" className="cl-btn" onClick={alReintentar}>
                {t('Intentar de nuevo')}
              </button>
            }
          />
        ) : (
          <div className="cb-carga" role="status" aria-label={t('Cargando el resultado')}>
            <span className="cl-esqueleto" style={{ height: 72 }} />
            <span className="cl-esqueleto" style={{ height: 136 }} />
            <span className="cl-esqueleto" style={{ height: 200 }} />
          </div>
        )}
      </Columna>
    </Marco>
  );
}

export function ResultadoCelular({ datos }: { datos: DatosResultado }) {
  const { t } = useIdioma();
  const { actual, mios, resultado, reclamo, avisar } = datos;
  const { rifa, rifador } = actual;
  const atras = `/boletos/${actual.boleto.id}`;
  const params = useSearchParams();
  const [evidencia, setEvidencia] = useState(params.get('dialogo') === 'evidencia');
  const [ahora] = useState(() => Date.now());
  const { mostrar, aviso } = useAviso();
  const num = (n: string) => numeroBoleto(n, rifa.cifras);
  const ganador = resultado ? numeroGanador(resultado.premioMayor, resultado.serie, rifa.reglaSorteo.cifrasQueCuentan, rifa.cifras) : '';
  const { compartir, dialogo } = useCompartirEnlace({
    titulo: 'Compartir que ganaste',
    nombre: rifa.nombre,
    apoyo: rifador.nombre,
    numero: ganador,
    ruta: `/rifas/${rifa.id}`,
    texto: `¡Gané ${rifa.nombre} en Clover con el ${ganador}!`,
  });

  if (!resultado) {
    const yaSeJugo = ahora >= Date.parse(rifa.fechaSorteo);
    const cuando = `el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}`;
    return (
      <Marco activa="boletos" pie sinPestanas celular={{ titulo: TITULO, atras }}>
        <Columna>
          <EstadoCelular
            icono="sorteo"
            titulo={yaSeJugo ? 'Estamos confirmando el resultado' : 'El sorteo aún no se juega'}
            texto={
              !rifa.loteria
                ? yaSeJugo
                  ? `El número al azar se pidió ${cuando}. Suele tardar menos de 1 hora y te avisamos apenas esté.`
                  : `El número al azar se pide en vivo ${cuando}. Te avisamos apenas tengamos el resultado.`
                : yaSeJugo
                  ? `La ${nombreLoteria(rifa.loteria)} jugó su sorteo ${cuando}. Comparamos el premio mayor en dos fuentes antes de publicarlo. Suele tardar menos de 1 hora y te avisamos apenas esté.`
                  : `La ${nombreLoteria(rifa.loteria)} juega su sorteo ${cuando}. Te avisamos apenas tengamos el resultado.`
            }
            acciones={
              <Link className="cl-btn cl-btn--secundario" href="/boletos">
                {t('Volver a mis boletos')}
              </Link>
            }
          />
          <EnlaceSorteo rifaId={rifa.id} className="cb-enlaces" />
        </Columna>
      </Marco>
    );
  }

  const ordenados = [...mios].sort((a, b) => Number(num(b.boleto.numero) === ganador) - Number(num(a.boleto.numero) === ganador) || a.boleto.numero.localeCompare(b.boleto.numero));
  const ganadora = ordenados.find((m) => m.boleto.estadoColjuegos === 'G' || num(m.boleto.numero) === ganador);
  // El número que salió no se vendió: nadie ganó y los boletos siguen en juego.
  const sinVender = ganadora ? undefined : resultado.sinVender;
  const nuevaFecha = sinVender?.nuevaFecha && Date.parse(sinVender.nuevaFecha) > ahora ? sinVender.nuevaFecha : undefined;
  const avance = avancePremio(reclamo);
  const alAzar = !resultado.loteria;
  const botonCompartir = <BotonIcono variante="relleno" icono="compartir" etiqueta={t('Compartir que ganaste')} onClick={() => void compartir()} />;

  if (ganadora && esCombo(rifa)) {
    const n = cuantosPremios(rifa);
    return (
      <Marco activa="boletos" sinPestanas celular={{ titulo: TITULO, atras, acciones: botonCompartir }}>
        <section className="cb-gano cb-gano--combo cl-bloque--trebol" aria-live="polite">
          <h2>{t(`¡Ganaste los ${n}!`)}</h2>
          <CifraMonumental valor={ganador} tamano="numero" />
          <p>{t('Tu boleto es igual al premio mayor')}</p>
        </section>
        <div className="cw-pagina cb-pagina cb-gano-combo">
          <Seccion id="tus-premios" titulo="Tus premios">
            <ul className="ca-tarjeta cb-premios cb-premios--ganados">
              {(rifa.premios ?? []).map((p) => {
                const suyo = reclamo?.combo?.premios.find((x) => x.id === p.id || x.nombre === p.nombre);
                const hasta = suyo?.venceEntrega ? `Máximo ${fecha(suyo.venceEntrega)}` : p.entregaDias ? `En ${p.entregaDias} días` : undefined;
                return (
                  <li key={p.id}>
                    <span className="cb-premios__foto">
                      <FotoDePremio premio={p} medida="64px" />
                    </span>
                    <span className="cb-premios__texto">
                      <b>{p.nombre}</b>
                      <small>{pesos(p.valor, p.moneda)}</small>
                      {hasta && (
                        <Etiqueta tono="pendiente" icono="reloj">
                          {t(hasta)}
                        </Etiqueta>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Seccion>
          <NotaCelular icono="poliza" menta>{`Si falta alguno, ${rifa.garantias.respaldo ? 'Clover' : 'la aseguradora'} responde por él.`}</NotaCelular>
          {resultado.resultadosUrl && (
            <EnlacesCelular>
              <EnlaceDato className="ca-enlace" url={resultado.resultadosUrl} siempre alNoDisponible={(m) => mostrar(m, 'info')}>
                {t('Ver el resultado oficial')}
              </EnlaceDato>
            </EnlacesCelular>
          )}
        </div>
        <DockCelular nota={t(avance === 'entregado' ? 'Ya te los entregaron todos' : avance === 'en_camino' ? `Vas en ${reclamo?.combo?.entregados ?? 0} de ${n}` : 'Reclamar no tiene costo')}>
          <Link className="cl-btn" href={`/boletos/${ganadora.boleto.id}/premio`}>
            {t(avance === 'por_reclamar' ? 'Reclamar mis premios' : 'Ver mis premios')}
            <Icono nombre="adelante" />
          </Link>
        </DockCelular>
        {dialogo}
        {aviso}
      </Marco>
    );
  }

  const contenido = (
    <>
      <Link className="ca-tarjeta cb-filarifa" href={`/rifas/${rifa.id}`}>
        <span className="cb-filarifa__foto">
          <FotoRifa rifa={rifa} chica />
        </span>
        <span className="cb-filarifa__texto">
          <b>{rifa.nombre}</b>
          <small>{rifador.nombre}</small>
        </span>
        {ganadora ? (
          <Etiqueta tono="ganador" icono="ganador">
            {t('Ganador')}
          </Etiqueta>
        ) : (
          <Icono nombre="adelante" tamano={20} />
        )}
      </Link>

      <NumeroGanador rifa={rifa} resultado={resultado} ganador={ganador} sinVender={Boolean(sinVender)} alVer={() => setEvidencia(true)} />

      <Seccion id="como-se-eligio" titulo="Cómo se eligió">
        {comoSeEligio(rifa, resultado).map((p, i) => (
          <p key={i} className="cb-parrafo">
            {p.map((x, j) => (typeof x === 'string' ? x : <b key={j}>{x.b}</b>))}
          </p>
        ))}
        <DatosCelular
          pares={[
            { rotulo: 'Se jugó el', valor: fecha(resultado.fechaSorteo) },
            { rotulo: 'Confirmado', valor: fechaHora(resultado.confirmadoEn) },
            ...(sinVender ? [{ rotulo: 'Nueva fecha', valor: nuevaFecha ? fechaHora(nuevaFecha) : 'Por definir' }] : []),
          ]}
        />
        <EnlaceSorteo rifaId={rifa.id} className="cb-enlaces" />
      </Seccion>

      {ordenados.length > 1 && (
        <Seccion id="tus-numeros" titulo="Tus números en esta rifa">
          <div className="cb-varios__numeros">
            {ordenados.map((m) => (
              <FichaChica key={m.boleto.id} numero={num(m.boleto.numero)} tono={num(m.boleto.numero) === ganador ? 'ganador' : sinVender ? 'normal' : 'apagado'} href={`/boletos/${m.boleto.id}`} />
            ))}
          </div>
        </Seccion>
      )}

      {!ganadora && !sinVender && <p className="cb-parrafo cb-parrafo--gris">{t(`Gracias por participar. ${rifador.nombre} coordina la entrega con quien ganó; cuando la registre, la verás en tu boleto.`)}</p>}
    </>
  );

  const hoja = (
    <HojaCelular
      abierta={evidencia}
      alCerrar={() => setEvidencia(false)}
      titulo="Resultado oficial"
      acciones={
        <>
          {resultado.acta && (
            <EnlaceDocumento className="cl-btn" ejemplo={resultado.acta} api={`/rifas/${rifa.id}/acta-resultado.pdf`}>
              <Icono nombre="documento" />
              {t('Ver el acta del sorteo')}
            </EnlaceDocumento>
          )}
          {!alAzar && (
            <EnlaceDato className="ca-enlace cb-centrado" {...(resultado.resultadosUrl ? { url: resultado.resultadosUrl } : {})} siempre alNoDisponible={(m) => mostrar(m, 'info')}>
              {t('Ver en la lotería')}
            </EnlaceDato>
          )}
        </>
      }
    >
      <div className="cb-loteria">
        <b>{nombreLoteria(resultado.loteria)}</b>
        <small>{t(`Sorteo del ${fechaHora(resultado.fechaSorteo)}`)}</small>
      </div>
      <ListaDatos
        filas={[
          [alAzar ? 'Número al azar' : 'Premio mayor', resultado.serie ? `${resultado.premioMayor} · Serie ${resultado.serie}` : resultado.premioMayor],
          ...resultado.fuentes.map((f) => [f.rotulo, f.valor] as const),
          ['Confirmado por Clover', fechaHora(resultado.confirmadoEn)],
        ]}
      />
    </HojaCelular>
  );

  if (ganadora)
    return (
      <Marco activa="boletos" pie sinPestanas celular={{ titulo: TITULO, atras, acciones: botonCompartir }}>
        <section className="cb-gano cl-bloque--trebol" aria-live="polite">
          <span className="cb-gano__simbolo" aria-hidden="true">
            <Logo variante="simbolo_negativo_sinfondo" alto={44} alt="" />
          </span>
          <h2>{t('¡Ganaste!')}</h2>
          <CifraMonumental valor={ganador} tamano="numero" />
          <p>{t('Tu boleto coincide con el número ganador')}</p>
        </section>
        <div className="cw-pagina cb-pagina cb-encima">
          <div className="cb-columna">{contenido}</div>
        </div>
        <DockCelular nota={t(avance === 'entregado' ? 'Ya te lo entregaron. Guardamos el acta de la entrega.' : reclamo ? `Tienes hasta el ${fecha(reclamo.plazo)} para empezar. Reclamar no tiene costo.` : 'Reclamar no tiene costo.')}>
          <Link className="cl-btn" href={`/boletos/${ganadora.boleto.id}/premio`}>
            {t(avance === 'por_reclamar' ? 'Reclamar mi premio' : 'Ver mi premio')}
          </Link>
        </DockCelular>
        {hoja}
        {dialogo}
        {aviso}
      </Marco>
    );

  const varios = ordenados.length > 1;
  return (
    <Marco activa="boletos" pie sinPestanas celular={{ titulo: TITULO, atras }}>
      <Columna>
        <TituloGrande
          nivel={2}
          detalle={
            sinVender
              ? `El ${ganador} no se vendió. ${varios ? 'Tus boletos siguen participando.' : 'Tu boleto sigue participando.'} ${nuevaFecha ? `Se sortea de nuevo el ${fecha(nuevaFecha)}.` : sinVender.nuevaFecha ? 'Ya se sorteó de nuevo. Estamos confirmando el resultado.' : 'Se fija una nueva fecha y te avisamos.'}`
              : varios
                ? `Ninguno de tus ${ordenados.length} boletos coincide. Ganó el ${ganador}.`
                : `Tu boleto fue el ${num(actual.boleto.numero)}. Ganó el ${ganador}.`
          }
        >
          {sinVender ? 'No hubo ganador en este intento' : 'Esta vez no ganaste'}
        </TituloGrande>
        {contenido}
      </Columna>
      {sinVender && (nuevaFecha || !sinVender.nuevaFecha) ? (
        <DockRecordar rifaId={rifa.id} conFecha={Boolean(nuevaFecha)} avisar={avisar} />
      ) : (
        <DockCelular>
          <Link className="cl-btn" href={atras}>
            {t('Ver mi boleto')}
          </Link>
        </DockCelular>
      )}
      {hoja}
      {aviso}
    </Marco>
  );
}

function DockRecordar({ rifaId, conFecha, avisar }: { rifaId: string; conFecha: boolean; avisar: boolean }) {
  const { t } = useIdioma();
  const { encendido, ocupado, alternar, avisaEn } = useRecordar(rifaId, avisar);
  const [error, setError] = useState<string | null>(null);
  const nota = error ?? (encendido ? 'Toca de nuevo para quitar el aviso.' : undefined);
  return (
    <DockCelular {...(nota ? { nota: <span role="status">{t(nota)}</span> } : {})}>
      <button
        type="button"
        className={`cl-btn${encendido ? ' cl-btn--secundario' : conFecha ? ' cl-btn--compra' : ''}`}
        aria-pressed={encendido}
        disabled={ocupado}
        onClick={() => {
          setError(null);
          void alternar().then((r) => setError(typeof r === 'string' ? r : null));
        }}
      >
        <Icono nombre={encendido ? 'check' : 'notificaciones'} />
        {t(encendido ? (avisaEn ? `Te avisamos el ${fecha(avisaEn)}` : 'Te avisamos') : conFecha ? 'Recordarme el sorteo' : 'Avisarme la nueva fecha')}
      </button>
    </DockCelular>
  );
}

/** El número ganador y las cifras del premio mayor que lo definen. */
function NumeroGanador({ rifa, resultado, ganador, sinVender, alVer }: { rifa: Rifa; resultado: ResultadoSorteo; ganador: string; sinVender: boolean; alVer: () => void }) {
  const { t } = useIdioma();
  const { usaSerie, cifrasQueCuentan: n } = rifa.reglaSorteo;
  // Con serie, las cifras que cuentan salen de la serie y el premio mayor escritos juntos.
  const cifras = [...(usaSerie ? `${resultado.serie ?? ''}${resultado.premioMayor}` : resultado.premioMayor).replace(/\D/g, '')];
  const que = resultado.loteria ? 'Premio mayor' : 'Número al azar';
  const cuentan = n === 1 ? 'Cuenta la última cifra' : `Cuentan las ${n} últimas cifras`;
  return (
    <section className="ca-tarjeta cb-numero" aria-label={t(sinVender ? 'Número sorteado' : 'Número ganador')}>
      <div>
        <h2>{t(sinVender ? 'Número sorteado' : 'Número ganador')}</h2>
        <Etiqueta tono="activa">{nombreLoteria(resultado.loteria)}</Etiqueta>
      </div>
      <div className={cifras.length > 4 ? 'cb-numero__muchas' : undefined}>
        <strong>{ganador}</strong>
        <span className="cb-cifras" role="img" aria-label={t(`${que} ${resultado.premioMayor}. ${cuentan}`)}>
          {cifras.map((c, i) => (
            <span key={i} className={i >= cifras.length - n ? 'is-cuenta' : undefined}>
              {c}
            </span>
          ))}
        </span>
      </div>
      <p>{t(`${que} ${resultado.premioMayor}${resultado.serie ? ` · Serie ${resultado.serie}` : ''}. ${cuentan}.`)}</p>
      <button className="cl-btn cl-btn--secundario" type="button" aria-haspopup="dialog" onClick={alVer}>
        <Icono nombre="verificado" />
        {t('Ver la evidencia')}
      </button>
    </section>
  );
}

type Parte = string | { b: string };

/** «Cómo se eligió», en tres párrafos y con las cifras en negrilla. */
export function comoSeEligio(rifa: Pick<Rifa, 'cantidadBoletos' | 'cifras' | 'loteria'>, resultado: ResultadoSorteo): Parte[][] {
  const regla = reglaSorteo(rifa.cantidadBoletos);
  const ganador = numeroGanador(resultado.premioMayor, resultado.serie, regla.cifrasQueCuentan, rifa.cifras);
  const final = ganador.slice(-regla.cifrasQueCuentan);
  const origen = !rifa.loteria
    ? 'El ganador sale de las últimas cifras de un número al azar.'
    : regla.usaSerie
      ? `El ganador sale de la serie y el premio mayor de la ${nombreLoteria(rifa.loteria)}.`
      : `El ganador sale de las últimas cifras del premio mayor de la ${nombreLoteria(rifa.loteria)}.`;
  const fue: Parte[] = !rifa.loteria
    ? [' El número al azar terminó en ']
    : regla.usaSerie
      ? [' La serie fue ', { b: resultado.serie ?? '' }, ' y el premio mayor ', { b: resultado.premioMayor }, ': escritos juntos terminan en ']
      : [' El premio mayor fue ', { b: resultado.premioMayor }, ': termina en '];
  return [
    [origen],
    [
      'Esta rifa tiene ',
      { b: miles(rifa.cantidadBoletos) },
      ' boletos (',
      { b: rangoBoletos(rifa.cantidadBoletos, rifa.cifras) },
      `).${rifa.loteria ? ` ${regla.descripcion}` : ''}`,
      ...fue,
      { b: final },
      ...(resultado.sinVender ? [', el boleto ', { b: ganador }, ', que nadie compró.'] : [', gana el boleto ', { b: ganador }, '.']),
    ],
    ['Boletos vendidos al cierre: ', { b: `${miles(resultado.vendidosAlCierre)} de ${miles(rifa.cantidadBoletos)}` }, '.'],
  ];
}
