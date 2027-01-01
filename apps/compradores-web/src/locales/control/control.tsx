'use client';

/** «Tu control»: cuánto lleva, sus límites y cómo parar. En pausa o con la autoexclusión activa, cuánto falta y qué sigue igual. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PERIODO, PERIODOS, cantidad, hora, pesos, rangoPausas, seRenueva, textoCambio, type LimiteGasto, type PeriodoLimite, type TuControl } from '@clover/datos-compradores';
import { useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { olvidarPausa, pausaPorContar, useControl } from '@/datos/control';
import { useSesion } from '@/datos/proveedor';
import { Esqueleto, Icono } from '@/locales';
import { ControlCelular } from '../cuenta-celular/control';
import { segunPantalla } from '../cuenta-celular/piezas';
import { Encabezado } from '../kit';
import { CancelarCambio, PonerLimite, QueCuenta } from './limite-dialogos';
import { Compras, Meses } from './movimientos';
import { EnPausa, Excluida } from './parada';
import { ElegirPausa } from './pausa-dialogo';
import { BarraGasto, Centrado, MarcoControl, MarcoPaso, Nota, RUTA, TarjetaPaso, conControl, lineaEnCorto, llevas, useTexto } from './piezas';

const esPeriodo = (x: string | null): PeriodoLimite | undefined => PERIODOS.find((p) => p === x);

function Contenido({ control }: { control: TuControl }) {
  const router = useRouter();
  const abrir = useSearchParams();
  const { comprador } = useSesion();
  const [duro, setDuro] = useState(() => (control.estado === 'libre' ? pausaPorContar(new Date(), comprador?.id) : null));
  // «Poner un límite» y «Tomar una pausa» se pueden enlazar desde cualquier parte: `?abrir=limite&periodo=mes`, `?abrir=pausa`.
  const pide = abrir.get('abrir');
  const periodo = esPeriodo(abrir.get('periodo'));
  const cerrar = () => router.replace(RUTA, { scroll: false });
  const cual = control.estado === 'autoexclusion' ? null : pide === 'limite' && control.estado === 'libre' ? 'limite' : pide === 'pausa' ? 'pausa' : null;

  if (control.estado === 'autoexclusion') return <Excluida control={control} />;
  const terminoLaPausa = control.estado === 'libre' && duro !== null && cual === null;
  const seguir = () => {
    olvidarPausa();
    setDuro(null);
  };
  return (
    <>
      {control.estado === 'pausa' ? <EnPausa control={control} /> : terminoLaPausa ? <PausaTerminada dias={duro} alSeguir={seguir} /> : control.limites.length > 0 ? <ConLimites control={control} /> : <SinLimites control={control} />}
      {cual === 'limite' && (
        <PonerLimite
          control={control}
          {...(periodo ? { pedido: periodo } : {})}
          alCerrar={() => {
            seguir();
            cerrar();
          }}
          alSubir={(p) => router.push(`${RUTA}/limite/${p}?abrir=subir`)}
        />
      )}
      {cual === 'pausa' && (
        <ElegirPausa
          control={control}
          alCerrar={() => {
            seguir();
            cerrar();
          }}
        />
      )}
    </>
  );
}
export const TuControlPagina = conControl(segunPantalla(ControlCelular, Contenido));

/* ---------- La pausa terminó ---------- */

function PausaTerminada({ dias, alSeguir }: { dias: number; alSeguir: () => void }) {
  const router = useRouter();
  const ir = (ruta: string) => () => {
    alSeguir();
    router.push(ruta);
  };
  return (
    <MarcoPaso atras="/perfil">
      <Centrado
        icono="check"
        titulo="Tu pausa terminó"
        texto={dias === 1 ? 'Fue 1 día. ¿Quieres ponerte un límite antes de volver?' : `Fueron ${dias} días. ¿Quieres ponerte un límite antes de volver?`}
        acciones={[
          { texto: 'Poner un límite', alElegir: ir(`${RUTA}?abrir=limite`) },
          { texto: 'Tomar otra pausa', alElegir: ir(`${RUTA}?abrir=pausa`) },
          { texto: 'Volver a Clover', alElegir: ir('/descubrir') },
        ]}
      />
    </MarcoPaso>
  );
}

/* ---------- Si necesitas parar ---------- */

function SiNecesitasParar({ control }: { control: TuControl }) {
  const { t } = useIdioma();
  return (
    <section className="cw-ctl__sigue" aria-labelledby="ctl-parar">
      <h2 id="ctl-parar">{t('Si necesitas parar')}</h2>
      <div className="cw-ctl__tres">
        <TarjetaPaso icono="pausa" titulo="Tomar una pausa" texto={`${rangoPausas(control.opciones)} sin comprar.`} enlace="Elegir" href={`${RUTA}?abrir=pausa`} />
        <TarjetaPaso icono="bloquear" titulo="Autoexclusión" texto="6 meses o más. No se puede acortar." enlace="Cómo funciona" href={`${RUTA}/autoexclusion`} />
        <TarjetaPaso icono="mensajes" titulo="Hablar con alguien" texto={`${lineaEnCorto(control.lineaAyuda)}.`} enlace="Ver ayuda" href={`${RUTA}/ayuda`} />
      </div>
    </section>
  );
}

/* ---------- Sin límites ---------- */

function SinLimites({ control }: { control: TuControl }) {
  const t = useTexto();
  const { boletos, rifas } = control.mes;
  return (
    <MarcoControl titulo="Tu control">
      <Encabezado titulo={t('Tú decides hasta dónde')} apoyo={t('Pon un tope a lo que gastas en boletos. Clover no te deja pasarlo.')} />
      {control.faltaEnEstaMoneda && <Nota menta>{t(`Tu límite está en otra moneda. Para comprar, ponte uno en ${control.moneda}.`)}</Nota>}
      <section className="cl-bloque cl-bloque--menta cw-ctl__mes" aria-label={t('Este mes llevas')}>
        <div>
          <p className="cw-ctl__rotulo">{t('Este mes llevas')}</p>
          <p className="cw-ctl__gastado">{t(pesos(control.gastado.mes, control.moneda))}</p>
          <p className="cw-ctl__rotulo">
            {t(boletos > 0 ? `${cantidad(boletos, 'boleto')} en ${cantidad(rifas, 'rifa')}` : 'Todavía no has comprado')}
            {boletos > 0 && (
              <>
                {' · '}
                <Link href={`${RUTA}/actividad`}>{t('Ver detalle')}</Link>
              </>
            )}
          </p>
        </div>
        <Link className="cl-btn" href={`${RUTA}?abrir=limite`} scroll={false}>
          {t('Poner un límite')}
        </Link>
      </section>
      <SiNecesitasParar control={control} />
    </MarcoControl>
  );
}

/* ---------- Con límites ---------- */

function ConLimites({ control }: { control: TuControl }) {
  const t = useTexto();
  const { error, leidoEn, recargar } = useControl();
  const [que, setQue] = useState(false);
  const [cancelando, setCancelando] = useState<PeriodoLimite | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const actividad = useConsulta((r) => r.actividadGasto(), [control.gastado.mes, control.moneda]);
  const falta = PERIODOS.find((p) => !control.limites.some((l) => l.periodo === p));
  const cancelar = control.limites.find((l) => l.periodo === cancelando && l.cambio);
  return (
    <MarcoControl titulo="Tu control">
      <div className="cw-ctl__encima">
        <h1 className="cw-ctl__titulo cw-solo-escritorio">{t('Tu control')}</h1>
        <div className="cw-ctl__acciones">
          <button type="button" className="cl-btn-icono cl-btn-icono--relleno" aria-label={t('Qué cuenta en el límite')} onClick={() => setQue(true)}>
            <Icono nombre="info" tam={20} />
          </button>
          {error ? (
            <button
              type="button"
              className="cl-btn"
              disabled={pidiendo}
              onClick={() => {
                setPidiendo(true);
                void recargar().finally(() => setPidiendo(false));
              }}
            >
              {t('Reintentar')}
            </button>
          ) : (
            falta && (
              <Link className="cl-btn" href={`${RUTA}?abrir=limite&periodo=${falta}`} scroll={false}>
                <Icono nombre="mas" tam={20} />
                {t('Agregar límite')}
              </Link>
            )
          )}
        </div>
      </div>
      {error && <Nota icono="sin-red">{t(leidoEn ? `Sin conexión. Tus límites siguen rigiendo; lo que ves es de las ${hora(leidoEn)}.` : 'Sin conexión. Tus límites siguen rigiendo.')}</Nota>}
      <div className="cw-ctl__dos">
        {control.limites.map((l) => (
          <TarjetaLimite key={l.periodo} l={l} alCancelar={() => setCancelando(l.periodo)} />
        ))}
      </div>
      {actividad.estado === 'listo' ? (
        <div className="cw-ctl__dos cw-ctl__sigue">
          <Meses datos={actividad.datos} />
          <Compras datos={actividad.datos} maximo={3} />
        </div>
      ) : actividad.estado === 'cargando' ? (
        <div className="cw-ctl__dos cw-ctl__sigue" aria-hidden="true">
          <Esqueleto alto={260} className="cw-ctl__espera" />
          <Esqueleto alto={260} className="cw-ctl__espera" />
        </div>
      ) : null}
      <SiNecesitasParar control={control} />
      {que && <QueCuenta alCerrar={() => setQue(false)} />}
      {cancelar && <CancelarCambio limite={cancelar} espera={control.opciones.esperaSubirDias} alCerrar={() => setCancelando(null)} />}
    </MarcoControl>
  );
}

function TarjetaLimite({ l, alCancelar }: { l: LimiteGasto; alCancelar: () => void }) {
  const t = useTexto();
  const cambio = textoCambio(l);
  const ruta = `${RUTA}/limite/${l.periodo}`;
  const dentro = (
    <>
      <Icono nombre="reloj" tam={20} />
      <span>{t(cambio ?? '')}</span>
      <Icono nombre="adelante" tam={20} />
    </>
  );
  return (
    <div className="cw-tarjeta cw-ctl__limite">
      <Link href={ruta}>
        <span className="cw-ctl__cabeza">
          <b>{t(PERIODO[l.periodo].Este)}</b>
          <Icono nombre="adelante" tam={20} />
        </span>
        <span className="cw-ctl__queda">
          <strong>{t(pesos(l.queda, l.moneda))}</strong> {t('te quedan')}
        </span>
        <BarraGasto porcentaje={l.porcentaje} etiqueta={llevas(l)} />
        <span className="cw-ctl__pie">
          <span>{t(llevas(l))}</span>
          <span>{t(seRenueva(l))}</span>
        </span>
      </Link>
      {cambio &&
        (l.cambio?.sePuedeConfirmar ? (
          <Link className="cw-ctl__cambio" href={`${ruta}/confirmar`}>
            {dentro}
          </Link>
        ) : (
          <button type="button" className="cw-ctl__cambio" onClick={alCancelar}>
            {dentro}
          </button>
        ))}
    </div>
  );
}
