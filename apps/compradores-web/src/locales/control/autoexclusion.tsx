'use client';

/** Autoexclusión: qué es, por cuánto tiempo, qué pasa hoy y el código del correo. Al final, la constancia y con quién hablar. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { NOMBRE_DOCUMENTO, diaLargo, lineaDeAyuda, plazosParaAlargar, type OpcionPlazo, type TuControl } from '@clover/datos-compradores';
import { BarraPasos, Casilla, GrupoOpciones, Opcion, useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Icono, Marco } from '@/locales';
import { Migas } from '@/locales/basicos';
import { AutoexclusionCelular } from '../cuenta-celular/control-paginas';
import { segunPantalla } from '../cuenta-celular/piezas';
import { Encabezado } from '../kit';
import { Avisos } from '../f3/comunes';
import { CampoCodigo, useCodigo } from './codigo';
import { useConstancia } from './parada';
import { Centrado, Filas, Frase, MarcoControl, MarcoPaso, RUTA, SiFalla, TarjetaLinea, conControl, tieneMotivo, useAccion, useTexto, type FilaDeControl } from './piezas';

type Paso = 'que' | 'plazo' | 'revisar' | 'codigo' | 'listo' | 'fallo';
const TITULOS = { plazo: '¿Por cuánto tiempo?', revisar: 'Esto pasa hoy', codigo: 'Escribe el código' } as const;
const ORDEN: Paso[] = ['que', 'plazo', 'revisar', 'codigo'];

function Contenido({ control }: { control: TuControl }) {
  const pedido = useSearchParams().get('alargar');
  const router = useRouter();
  const repo = useRepositorio();
  const { t } = useIdioma();
  const texto = useTexto();
  const [alarga] = useState(pedido === 'si' && control.estado === 'autoexclusion');
  const [paso, setPaso] = useState<Paso>(alarga ? 'plazo' : 'que');
  const [plazo, setPlazo] = useState<OpcionPlazo | null>(null);
  const [entiende, setEntiende] = useState(false);
  const [valor, setValor] = useState('');
  const [enPausa, setEnPausa] = useState(false);
  const { ocupado, fallo, hacer, olvidarFallo } = useAccion();
  // Lo que tenía al empezar: cuando quede activa ya no se puede volver a preguntar.
  const [conReserva] = useState(control.enReserva > 0);
  const cual = plazo?.plazo ?? '6_meses';
  const pedir = useCallback(() => repo.pedirCodigoAutoexclusion(cual), [repo, cual]);
  const codigo = useCodigo(pedir);
  const cifras = codigo.enviado?.codigo.cifras ?? 6;

  const irA = (p: Paso) => {
    setPaso(p);
    window.scrollTo({ top: 0 });
  };
  const aCodigo = () => {
    irA('codigo');
    void codigo.enviar();
  };
  const atras = () => {
    olvidarFallo();
    setValor('');
    if (paso === 'fallo') return irA('codigo');
    const i = ORDEN.indexOf(paso);
    if (i <= (alarga ? 1 : 0)) return router.push(RUTA);
    irA(ORDEN[i - 1] ?? 'que');
  };

  const activar = async () => {
    if (!plazo || valor.length < cifras) return;
    let explicado = true;
    const r = await hacer(async () => {
      try {
        return await repo.autoexcluirse(plazo.plazo, valor, 'web');
      } catch (e) {
        explicado = tieneMotivo(e);
        throw e;
      }
    });
    if (r) return irA('listo');
    setValor('');
    if (explicado) return;
    // Fue un daño nuestro o la conexión: mientras tanto, que no pueda comprar.
    const pausa = control.estado === 'libre' ? await hacer(() => repo.tomarPausa(24, 'web')) : null;
    olvidarFallo();
    setEnPausa(pausa !== null || control.estado === 'pausa');
    irA('fallo');
  };

  if (paso === 'listo') return <Listo control={control} {...(plazo?.hasta ? { hasta: plazo.hasta } : {})} alarga={alarga} />;

  if (paso === 'fallo')
    return (
      <MarcoPaso titulo="Autoexclusión" atras={atras}>
        <Centrado
          tono="aviso"
          icono="alerta"
          titulo={alarga ? 'No quedó guardado' : 'Todavía no quedó activa'}
          texto={
            alarga
              ? 'Hubo un problema nuestro. La autoexclusión que ya tienes sigue activa.'
              : enPausa
                ? 'Hubo un problema nuestro. Mientras lo arreglamos te dejamos en pausa de 24 horas, para que no puedas comprar.'
                : 'No pudimos conectarnos. Revisa tu conexión e intenta de nuevo.'
          }
          acciones={[
            { texto: 'Intentar de nuevo', alElegir: aCodigo },
            { texto: 'Escribir a soporte', href: `/perfil/cuenta/reclamo?tipo=cuenta&texto=${encodeURIComponent('No pude activar la autoexclusión.')}` },
          ]}
        />
      </MarcoPaso>
    );

  if (paso === 'que') return <Que control={control} alSeguir={() => irA('plazo')} />;

  const plazos = alarga ? plazosParaAlargar(control) : control.opciones.plazos;
  const hastaCuando = diaLargo(plazo?.hasta ?? plazo?.minimoHasta ?? new Date());
  return (
    <MarcoPaso titulo={alarga ? 'Alargar la autoexclusión' : 'Autoexclusión'} atras={atras} className="cw-ctl--paso">
      <BarraPasos actual={ORDEN.indexOf(paso)} total={3} titulo={t(TITULOS[paso])} nota="" />
      <h1 className="cw-ctl__titulo">{t(TITULOS[paso])}</h1>
      {paso === 'plazo' && (
        <>
          <p className="cw-ctl__intro">{t('Cuando se cumpla el tiempo no vuelves a comprar por accidente: tienes que pedirlo.')}</p>
          <GrupoOpciones etiqueta={t('Por cuánto tiempo')} className="cw-ctl__opciones">
            {plazos.map((p) => (
              <Opcion
                key={p.plazo}
                seleccionada={plazo?.plazo === p.plazo}
                alElegir={() => {
                  setPlazo(p);
                  setEntiende(false);
                }}
                descripcion={texto(p.hasta ? `Hasta el ${diaLargo(p.hasta)}` : 'Dura al menos 1 año. Después decides tú')}
              >
                {t(p.nombre)}
              </Opcion>
            ))}
          </GrupoOpciones>
        </>
      )}
      {paso === 'revisar' && (
        <>
          <Revisar control={control} conReserva={!alarga && conReserva} />
          <Casilla marcada={entiende} alCambiar={setEntiende} className="cw-ctl__entiendo">
            <Frase fuerte={hastaCuando}>{plazo?.hasta ? `Entiendo que no puedo comprar hasta el ${hastaCuando} y que no se puede acortar.` : `Entiendo que no puedo comprar al menos hasta el ${hastaCuando} y que no se puede acortar.`}</Frase>
          </Casilla>
        </>
      )}
      {paso === 'codigo' && (
        <CampoCodigo
          codigo={codigo}
          valor={valor}
          alCambiar={(v) => {
            olvidarFallo();
            setValor(v);
          }}
          error={fallo}
          ocupado={ocupado}
        />
      )}
      {paso !== 'codigo' && <SiFalla>{fallo}</SiFalla>}
      <div className="cw-ctl__botones">
        {paso === 'codigo' ? (
          <button type="button" className="cl-btn" disabled={ocupado || valor.length < cifras} onClick={() => void activar()}>
            {t(alarga ? 'Alargar la autoexclusión' : 'Activar la autoexclusión')}
          </button>
        ) : (
          <button type="button" className="cl-btn" disabled={paso === 'plazo' ? !plazo : !entiende} onClick={paso === 'plazo' ? () => irA('revisar') : aCodigo}>
            {t('Continuar')}
          </button>
        )}
        <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado} onClick={atras}>
          {t('Volver')}
        </button>
      </div>
    </MarcoPaso>
  );
}
export const Autoexclusion = conControl(segunPantalla(AutoexclusionCelular, Contenido), 'Autoexclusión');

function Que({ control, alSeguir }: { control: TuControl; alSeguir: () => void }) {
  const { t } = useIdioma();
  const documento = NOMBRE_DOCUMENTO(control.moneda);
  const activa = control.estado === 'autoexclusion';
  return (
    <MarcoControl titulo="Autoexclusión" atras={RUTA}>
      <Migas pasos={[{ texto: t('Tu control'), href: RUTA }, { texto: t('Autoexclusión') }]} />
      <Encabezado titulo={t('Cierra la puerta por un tiempo')} apoyo={t('Es para cuando comprar boletos dejó de ser un gusto.')} />
      <div className="cw-ctl__dos">
        <section className="cw-tarjeta" aria-labelledby="ctl-cambia">
          <h2 id="ctl-cambia">{t('Lo que cambia')}</h2>
          <Filas
            lisa
            filas={[
              { icono: 'bloquear', titulo: 'No puedes comprar', detalle: `Con tu ${documento}, en ninguna cuenta` },
              { icono: 'ojo-tachado', titulo: 'No te mostramos rifas', detalle: 'Ni videos, avisos o correos' },
              { icono: 'candado', titulo: 'Nadie la puede acortar', detalle: 'Tampoco soporte' },
              { icono: 'silencio', titulo: 'No se le cuenta a nadie', detalle: 'Ni a rifadores ni a tus grupos' },
            ]}
          />
        </section>
        <section className="cw-tarjeta" aria-labelledby="ctl-igual">
          <h2 id="ctl-igual">{t('Lo que sigue igual')}</h2>
          <Filas
            lisa
            filas={[
              { icono: 'boleto', titulo: 'Tus boletos juegan', detalle: 'Y ves el resultado' },
              { icono: 'premio', titulo: 'Tus premios se entregan', detalle: 'Con el mismo plazo y respaldo' },
              { icono: 'mensajes', titulo: 'Soporte y reclamos', detalle: 'Siempre abiertos' },
              { icono: 'documento', titulo: 'Tu constancia', detalle: 'En PDF, para lo que necesites' },
            ]}
          />
        </section>
      </div>
      <div className="cw-ctl__botones">
        {activa ? (
          <Link className="cl-btn" href={RUTA}>
            {t('Ver tu control')}
          </Link>
        ) : (
          <>
            <button type="button" className="cl-btn" onClick={alSeguir}>
              {t('Elegir por cuánto tiempo')}
            </button>
            <Link className="cl-btn cl-btn--secundario" href={`${RUTA}?abrir=pausa`}>
              {t('Prefiero una pausa corta')}
            </Link>
          </>
        )}
      </div>
    </MarcoControl>
  );
}

function Revisar({ control, conReserva }: { control: TuControl; conReserva: boolean }) {
  const carga = useConsulta((r) => r.boletos(), []);
  const nombres = carga.estado === 'listo' ? [...new Set(carga.datos.filter((b) => b.boleto.estado === 'en_venta' || b.boleto.estado === 'sorteo_pendiente').map((b) => b.rifa.nombre))] : [];
  const n = control.porSortear;
  const filas: FilaDeControl[] = [
    ...(n > 0 ? [{ icono: 'boleto' as const, titulo: n === 1 ? 'Tu boleto sigue en juego' : `Tus ${n} boletos siguen en juego`, detalle: nombres.length > 0 ? nombres.slice(0, 3).join(', ') : 'Y si ganas, el premio es tuyo' }] : []),
    ...(conReserva ? [{ icono: 'reloj' as const, titulo: 'Tu reserva queda libre', detalle: 'Lo que no habías pagado' }] : []),
    { icono: 'sin-notificaciones', titulo: 'Dejas de recibir promociones', detalle: 'Solo resultados, premios y soporte' },
    { icono: 'silencio', titulo: 'Tus grupos y canales se silencian', detalle: 'Puedes seguir leyendo tus chats' },
  ];
  return <Filas filas={filas} />;
}

function Listo({ control, hasta, alarga }: { control: TuControl; hasta?: string; alarga: boolean }) {
  const { t } = useIdioma();
  const { bajar, ocupado } = useConstancia();
  const linea = lineaDeAyuda(control.lineaAyuda);
  const mensaje = hasta ? `Hasta el ${diaLargo(hasta)} no puedes comprar en Clover. Te mandamos la constancia al correo.` : 'No puedes comprar en Clover hasta que tú decidas volver. Te mandamos la constancia al correo.';
  return (
    <Marco activa="control">
      <div className="cw-ctl-listo">
        <div role="status">
          <span className="cw-ctl-listo__icono">
            <Icono nombre="check" tam={48} />
          </span>
          <h1>{t(alarga ? 'Listo. Quedó alargada' : 'Listo. Quedó activa')}</h1>
          <p>
            <Frase fuerte={hasta ? diaLargo(hasta) : 'hasta que tú decidas volver'}>{mensaje}</Frase>
          </p>
        </div>
        <div className="cw-ctl__botones">
          <Link className="cl-btn" href="/boletos">
            {t('Ir a mis boletos')}
          </Link>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={bajar} disabled={ocupado}>
            <Icono nombre="descargar" tam={20} />
            {t('Descargar la constancia')}
          </button>
        </div>
        <TarjetaLinea numero={control.lineaAyuda} detalle={control.lineaAyuda === '106' ? 'Gratis, en reserva, a toda hora' : linea.corto} />
      </div>
      <Avisos />
    </Marco>
  );
}
