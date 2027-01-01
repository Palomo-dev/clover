'use client';

/** Un límite que ya rige: cuánto queda y cómo cambiarlo. `ConfirmarLimite` es la pregunta cuando pasan los días de espera. */
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PERIODO, PERIODOS, diaLargo, fecha, fechaCorta, limiteDe, pesos, ultimoDia, type TuControl } from '@clover/datos-compradores';
import { useRepositorio } from '@/datos/proveedor';
import { Migas } from '@/locales/basicos';
import { DetalleCelular, PreguntaCelular } from '../cuenta-celular/control-limite';
import { segunPantalla } from '../cuenta-celular/piezas';
import { avisar } from '../f3/comunes';
import { PonerLimite, QuitarLimite, SubirLimite } from './limite-dialogos';
import { BarraGasto, Centrado, Filas, MarcoControl, MarcoPaso, Nota, RUTA, TarjetaPaso, conControl, llevas, useAccion, useTexto } from './piezas';

function useLimite(control: TuControl) {
  const { periodo } = useParams<{ periodo: string }>();
  const p = PERIODOS.find((x) => x === periodo);
  return p ? limiteDe(control, p) : undefined;
}

/** Ya no hay nada que mostrar aquí. */
function AlControl() {
  const router = useRouter();
  useEffect(() => router.replace(RUTA), [router]);
  return null;
}

type Abierto = 'bajar' | 'subir' | 'quitar' | null;

function Detalle({ control }: { control: TuControl }) {
  const l = useLimite(control);
  const t = useTexto();
  const router = useRouter();
  const pide = useSearchParams().get('abrir');
  const [abierto, setAbierto] = useState<Abierto>(pide === 'subir' || pide === 'bajar' ? pide : null);
  if (!l) return <AlControl />;
  const { nombre } = PERIODO[l.periodo];
  const enEspera = `En ${control.opciones.esperaSubirDias} días, si lo confirmas.`;
  const obligatorio = l.obligatorioHasta !== undefined;
  const cerrar = () => setAbierto(null);
  const titulo = `Límite por ${nombre}`;
  return (
    <MarcoControl titulo={titulo} atras={RUTA}>
      <Migas pasos={[{ texto: t('Tu control'), href: RUTA }, { texto: t(titulo) }]} />
      <h1 className="cw-ctl__titulo">{t(`${pesos(l.valor, l.moneda)} por ${nombre}`)}</h1>
      <div className="cw-tarjeta cw-ctl__avance">
        <p className="cw-ctl__cabeza">
          <b>{t(llevas(l).split(' de ')[0] ?? '')}</b>
          <b>{l.porcentaje} %</b>
        </p>
        <BarraGasto porcentaje={l.porcentaje} etiqueta={llevas(l)} />
        <p className="cw-apoyo">{t(`Te quedan ${pesos(l.queda, l.moneda)} hasta ${l.periodo === 'dia' ? 'la medianoche' : `el ${ultimoDia(l)}`}.`)}</p>
      </div>
      {l.cambio && (
        <Filas
          filas={[
            {
              icono: 'reloj',
              titulo: l.cambio.quitar ? 'Pediste quitarlo' : `Pediste subirlo a ${pesos(l.cambio.valor ?? 0, l.moneda)}`,
              detalle: l.cambio.sePuedeConfirmar ? `Tienes hasta el ${fechaCorta(l.cambio.confirmarHasta)} para responder` : `Confírmalo el ${fechaCorta(l.cambio.confirmarDesde)}`,
              href: l.cambio.sePuedeConfirmar ? `${RUTA}/limite/${l.periodo}/confirmar` : RUTA,
            },
          ]}
        />
      )}
      {obligatorio && <Nota menta>{t(`Es obligatorio hasta el ${diaLargo(l.obligatorioHasta ?? '')}. Bajarlo sí se puede.`)}</Nota>}
      <section className="cw-ctl__sigue" aria-labelledby="ctl-cambiar">
        <h2 id="ctl-cambiar">{t('Cambiarlo')}</h2>
        <div className="cw-ctl__tres">
          <TarjetaPaso icono="abajo" titulo="Bajarlo" texto="Rige de una vez." enlace="Cambiar" alElegir={() => setAbierto('bajar')} />
          {!obligatorio && !l.cambio && (
            <>
              <TarjetaPaso icono="mas" titulo="Subirlo" texto={enEspera} enlace="Pedir" alElegir={() => setAbierto('subir')} />
              <TarjetaPaso icono="eliminar" titulo="Quitarlo" texto={enEspera} enlace="Pedir" alElegir={() => setAbierto('quitar')} />
            </>
          )}
        </div>
      </section>
      <p className="cw-apoyo cw-ctl__aparte">{t(`Lo pusiste el ${fecha(l.desde)}.`)}</p>
      {abierto === 'bajar' && <PonerLimite control={control} pedido={l.periodo} bajar alCerrar={cerrar} alSubir={() => setAbierto('subir')} />}
      {abierto === 'subir' && <SubirLimite control={control} limite={l} alCerrar={() => (cerrar(), router.replace(`${RUTA}/limite/${l.periodo}`, { scroll: false }))} />}
      {abierto === 'quitar' && <QuitarLimite control={control} limite={l} alCerrar={cerrar} />}
    </MarcoControl>
  );
}
export const DetalleLimite = conControl(segunPantalla(DetalleCelular, Detalle), 'Tu límite');

/** Pasaron los días de espera: ¿todavía lo quiere? Dejarlo como está va primero. */
function Pregunta({ control }: { control: TuControl }) {
  const l = useLimite(control);
  const repo = useRepositorio();
  const router = useRouter();
  const t = useTexto();
  const { ocupado, fallo, hacer } = useAccion();
  const [visto] = useState(l);
  const x = l?.cambio ? l : visto;
  const c = x?.cambio;
  if (!x || !c?.sePuedeConfirmar) return <AlControl />;
  const valor = pesos(x.valor, x.moneda);
  const nuevo = pesos(c.valor ?? 0, x.moneda);
  const { nombre } = PERIODO[x.periodo];
  const responder = async (que: 'dejar' | 'cambiar') => {
    if (!(await hacer(() => (que === 'dejar' ? repo.cancelarCambioLimite(x.periodo) : repo.confirmarCambioLimite(x.periodo))))) return;
    avisar(t(que === 'dejar' ? `Tu límite sigue en ${valor} por ${nombre}` : c.quitar ? `Ya no tienes límite por ${nombre}` : `Tu límite por ${nombre} es de ${nuevo}`));
    router.replace(RUTA);
  };
  const gasto = `En el último mes gastaste ${pesos(control.ultimoMes, control.moneda)}.`;
  return (
    <MarcoPaso>
      <Centrado
        icono="reloj"
        titulo={c.quitar ? '¿Todavía quieres quitarlo?' : '¿Todavía quieres subirlo?'}
        texto={c.quitar ? `Es de ${valor} por ${nombre}. ${gasto}` : `Pasaría de ${valor} a ${nuevo} por ${nombre}. ${gasto}`}
        nota={`Tienes hasta el ${fecha(c.confirmarHasta)}. Si no respondes, queda como está.`}
        fallo={fallo}
        acciones={[
          { texto: `Dejarlo en ${valor}`, ocupado, alElegir: () => void responder('dejar') },
          { texto: c.quitar ? 'Quitarlo' : `Subirlo a ${nuevo}`, ocupado, alElegir: () => void responder('cambiar') },
        ]}
      />
    </MarcoPaso>
  );
}
export const ConfirmarLimite = conControl(segunPantalla(PreguntaCelular, Pregunta), 'Tu límite');
