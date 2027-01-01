'use client';

/** En celular, poner un límite, bajarlo, pedir subirlo y ver el que ya rige son pantallas completas, como en la app. */
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  PERIODO,
  PERIODOS,
  bajanConEl,
  choqueDe,
  cuandoSeRenueva,
  diaLargo,
  diaSinAno,
  diaYNumero,
  enDias,
  fecha,
  fechaCorta,
  gastadoYReservado,
  limiteDe,
  losOtros,
  pesos,
  proximaRenovacion,
  ultimoDia,
  type LimiteGasto,
  type PeriodoLimite,
  type TuControl,
} from '@clover/datos-compradores';
import { useRepositorio } from '@/datos/proveedor';
import { avisar } from '../f3/comunes';
import { useGuardar } from '../control/limite-dialogos';
import { BarraGasto, Frase, RUTA, llevas, useAccion } from '../control/piezas';
import { CadaCuanto, CampoMonto, Cifra, NotaFuerte, Puntos, Rapidos, useCual } from './control-piezas';
import { Aparte, Bloque, Boton, Centrado, Confirma, Fallo, Fila, Grupo, Hoja, MarcoApp, Nota, Seccion, Tarjeta, useTx } from './piezas';

/** No quedó guardado y no fue por el valor: lo escrito sigue ahí. */
const NoQuedo = ({ rige, atras, ocupado, alReintentar, alVolver }: { rige: boolean; atras: string; ocupado: boolean; alReintentar: () => void; alVolver: () => void }) => (
  <MarcoApp titulo="Poner un límite" atras={atras} centrada>
    <Centrado
      nivel={2}
      icono="alerta"
      tono="ambar"
      titulo="No quedó guardado"
      texto={rige ? 'Tu límite sigue como estaba. Intenta de nuevo: no perdiste lo que escribiste.' : 'Tu límite todavía no rige. Intenta de nuevo: no perdiste lo que escribiste.'}
      acciones={[
        { texto: 'Intentar de nuevo', cargando: ocupado, alTocar: alReintentar },
        { texto: 'Volver', alTocar: alVolver },
      ]}
    />
  </MarcoApp>
);

/** Poner un límite, o bajar el que ya tiene en `pedido`. */
export function PantallaPoner({ control, pedido, bajar = false, atras = RUTA }: { control: TuControl; pedido?: PeriodoLimite; bajar?: boolean; atras?: string }) {
  const t = useTx();
  const router = useRouter();
  const [periodo, setPeriodo] = useState<PeriodoLimite>(() => pedido ?? PERIODOS.find((p) => p !== 'dia' && !limiteDe(control, p)) ?? 'mes');
  const [valor, setValor] = useState(0);
  const [confirmando, setConfirmando] = useState(false);
  const { ocupado, fallo, rechazo, guardar, olvidarFallo } = useGuardar(control, () => router.push(RUTA));
  const { nombre, este, Este, corre, entre } = PERIODO[periodo];
  const actual = limiteDe(control, periodo);
  const { esperaSubirDias: espera } = control.opciones;
  const plata = (v: number) => pesos(v, control.moneda);
  const escribir = (v: number) => {
    olvidarFallo();
    setValor(v);
  };

  if (fallo && !rechazo) return <NoQuedo rige={Boolean(actual)} atras={atras} ocupado={ocupado} alReintentar={() => void guardar(periodo, valor)} alVolver={olvidarFallo} />;

  const bajando = bajar && actual !== undefined;
  const choque = valor > 0 ? choqueDe(control, periodo, valor) : null;
  const lleva = gastadoYReservado(control, periodo);
  const queda = valor - lleva;
  const yaPasado = valor > 0 && !choque && queda <= 0 && lleva > 0;
  const renueva = actual?.renuevaEn ?? proximaRenovacion(periodo, new Date());
  const subiria = !bajando && actual !== undefined && valor > actual.valor;
  const igual = actual !== undefined && valor === actual.valor;
  const mal = choque?.error ?? (bajando && valor >= (actual?.valor ?? 0) && valor > 0 ? `Escribe menos de ${plata(actual?.valor ?? 0)}.` : igual ? 'Ese ya es tu límite.' : null);
  const tambien = valor > 0 ? bajanConEl(control, periodo, valor) : [];
  return (
    <MarcoApp
      titulo={bajando ? 'Bajar el límite' : 'Poner un límite'}
      atras={atras}
      dock={
        choque ? (
          <Boton alTocar={() => escribir(choque.tope)}>{`Dejarlo en ${plata(choque.tope)}`}</Boton>
        ) : subiria ? (
          <Boton href={`${RUTA}/limite/${periodo}?abrir=subir`}>Pedir que suba</Boton>
        ) : (
          <Boton
            deshabilitado={valor === 0 || Boolean(mal)}
            alTocar={() => {
              olvidarFallo();
              setConfirmando(true);
            }}
          >
            Continuar
          </Boton>
        )
      }
    >
      {bajando ? (
        <p className="cc-suave">{t(`Hoy es de ${plata(actual?.valor ?? 0)} por ${nombre}`)}</p>
      ) : (
        <CadaCuanto
          activa={periodo}
          alCambiar={(p) => {
            setPeriodo(p);
            escribir(0);
          }}
        />
      )}
      <CampoMonto valor={valor} moneda={control.moneda} alCambiar={escribir} error={mal ?? (rechazo ? fallo : null)} etiqueta={`Tu límite por ${nombre}`} />
      <Rapidos valores={bajando ? control.opciones.botones[periodo].filter((v) => v < (actual?.valor ?? 0)) : control.opciones.botones[periodo]} valor={valor} moneda={control.moneda} alElegir={escribir} />
      {choque ? (
        <Nota icono="info">{choque.nota}</Nota>
      ) : yaPasado ? (
        <NotaFuerte icono="info" fuerte={plata(lleva)}>{`${Este} ya llevas ${plata(lleva)}. Si lo pones, no puedes comprar hasta ${periodo === 'dia' ? 'mañana' : `el ${diaYNumero(renueva)}`}.`}</NotaFuerte>
      ) : (
        <Puntos
          puntos={[
            valor > 0
              ? { icono: 'boleto', titulo: `${Este} llevas ${plata(lleva)}`, detalle: `Te quedarían ${plata(Math.max(0, queda))}` }
              : { icono: 'boleto', titulo: `El último mes gastaste ${plata(control.ultimoMes)}`, detalle: 'Tú decides cuánto está bien para ti' },
            { icono: 'fecha', titulo: corre, detalle: cuandoSeRenueva(periodo) },
            subiria
              ? { icono: 'reloj', titulo: `Sube en ${espera} días, si lo confirmas`, detalle: `Mientras tanto ${este} sigue en ${plata(actual?.valor ?? 0)}` }
              : { icono: 'check', titulo: 'Rige de una vez', detalle: `Para subirlo después esperas ${espera} días` },
          ]}
        />
      )}
      {confirmando && !rechazo && (
        <Hoja
          titulo={`${plata(valor)} por ${nombre}`}
          alCerrar={() => setConfirmando(false)}
          acciones={
            <>
              <Boton variante="compra" cargando={ocupado} alTocar={() => void guardar(periodo, valor)}>
                Poner este límite
              </Boton>
              <Boton variante="secundario" deshabilitado={ocupado} alTocar={() => setConfirmando(false)}>
                Cambiar el valor
              </Boton>
            </>
          }
        >
          <p>{t(`Desde ya no puedes gastar más de eso ${entre}, en ninguna rifa de Clover.`)}</p>
          {tambien.length > 0 && <p className="cc-suave">{t(`También baja a ese valor tu límite ${tambien.map((l) => (l.periodo === 'semana' ? 'de la semana' : 'del día')).join(' y el ')}.`)}</p>}
          <NotaFuerte fuerte={`${espera} días`}>{`Bajarlo es inmediato. Para subirlo o quitarlo esperas ${espera} días y lo confirmas otra vez.`}</NotaFuerte>
        </Hoja>
      )}
    </MarcoApp>
  );
}

function PantallaSubir({ control, limite, atras }: { control: TuControl; limite: LimiteGasto; atras: string }) {
  const t = useTx();
  const router = useRouter();
  const [valor, setValor] = useState(0);
  const { ocupado, fallo, rechazo, guardar, olvidarFallo } = useGuardar(control, () => router.push(RUTA));
  const { nombre } = PERIODO[limite.periodo];
  const { esperaSubirDias: espera } = control.opciones;
  const plata = (v: number) => pesos(v, control.moneda);
  const escribir = (v: number) => {
    olvidarFallo();
    setValor(v);
  };
  if (fallo && !rechazo) return <NoQuedo rige atras={atras} ocupado={ocupado} alReintentar={() => void guardar(limite.periodo, valor)} alVolver={olvidarFallo} />;
  const cambia = valor > limite.valor;
  const choque = cambia ? choqueDe(control, limite.periodo, valor) : null;
  const error = valor > 0 && !cambia ? `Escribe más de ${plata(limite.valor)}. Para bajarlo no hay que esperar.` : (choque?.error ?? (rechazo ? fallo : null));
  const dia = diaSinAno(enDias(new Date(), espera));
  return (
    <MarcoApp
      titulo="Subir el límite"
      atras={atras}
      dock={
        <Boton cargando={ocupado} deshabilitado={!cambia || choque !== null} alTocar={() => void guardar(limite.periodo, valor)}>
          Pedir el cambio
        </Boton>
      }
    >
      <p className="cc-suave">{t(`Hoy es de ${plata(limite.valor)} por ${nombre}`)}</p>
      <CampoMonto valor={valor} moneda={control.moneda} alCambiar={escribir} error={error} etiqueta={`Tu límite nuevo por ${nombre}`} />
      <Rapidos valores={control.opciones.botones[limite.periodo].filter((v) => v > limite.valor)} valor={valor} moneda={control.moneda} alElegir={escribir} />
      {choque && <Nota icono="info">{choque.nota}</Nota>}
      <Bloque tono="menta">
        <h2 className="cc-h2">{t(`Primero, ${espera} días`)}</h2>
        <p className="cc-cuerpo">
          <Frase fuerte={dia}>{`Así no decides en caliente. El ${dia} te preguntamos si aún lo quieres. Si no respondes, queda como está.`}</Frase>
        </p>
      </Bloque>
    </MarcoApp>
  );
}

/* ---------- Un límite que ya rige ---------- */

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

export function DetalleCelular({ control }: { control: TuControl }) {
  const l = useLimite(control);
  const pide = useSearchParams().get('abrir');
  const t = useTx();
  const [quitando, setQuitando] = useState(false);
  if (!l) return <AlControl />;
  const ruta = `${RUTA}/limite/${l.periodo}`;
  if (pide === 'bajar') return <PantallaPoner control={control} pedido={l.periodo} bajar atras={ruta} />;
  if (pide === 'subir' && l.obligatorioHasta === undefined && !l.cambio) return <PantallaSubir control={control} limite={l} atras={ruta} />;
  const { nombre } = PERIODO[l.periodo];
  const enEspera = `En ${control.opciones.esperaSubirDias} días, si lo confirmas`;
  const obligatorio = l.obligatorioHasta !== undefined;
  return (
    <MarcoApp titulo={`Límite por ${nombre}`} atras={RUTA}>
      <Cifra etiqueta="Tu límite" valor={pesos(l.valor, l.moneda)} />
      <Tarjeta className="cc-tarjeta--columna">
        <p className="cc-extremos cc-fuerte">
          <span>{t(llevas(l).split(' de ')[0] ?? '')}</span>
          <span>{l.porcentaje} %</span>
        </p>
        <BarraGasto porcentaje={l.porcentaje} etiqueta={llevas(l)} />
        <p className="cc-pie cc-suave">{t(`Te quedan ${pesos(l.queda, l.moneda)} hasta ${l.periodo === 'dia' ? 'la medianoche' : `el ${ultimoDia(l)}`}.`)}</p>
      </Tarjeta>
      {l.cambio && (
        <Grupo>
          <Fila
            icono="reloj"
            titulo={l.cambio.quitar ? 'Pediste quitarlo' : `Pediste subirlo a ${pesos(l.cambio.valor ?? 0, l.moneda)}`}
            detalle={l.cambio.sePuedeConfirmar ? `Tienes hasta el ${fechaCorta(l.cambio.confirmarHasta)} para responder` : `Confírmalo el ${fechaCorta(l.cambio.confirmarDesde)}`}
            href={l.cambio.sePuedeConfirmar ? `${ruta}/confirmar` : RUTA}
          />
        </Grupo>
      )}
      {obligatorio && <Nota icono="info" menta>{`Es obligatorio hasta el ${diaLargo(l.obligatorioHasta ?? '')}. Bajarlo sí se puede.`}</Nota>}
      <Seccion titulo="Cambiarlo">
        <Grupo>
          <Fila icono="abajo" titulo="Bajarlo" detalle="Rige de una vez" href={`${ruta}?abrir=bajar`} />
          {!obligatorio && !l.cambio && (
            <>
              <Fila icono="mas" titulo="Subirlo" detalle={enEspera} href={`${ruta}?abrir=subir`} />
              <Fila icono="eliminar" titulo="Quitarlo" detalle={enEspera} hoja alTocar={() => setQuitando(true)} />
            </>
          )}
        </Grupo>
      </Seccion>
      <Aparte>{`Lo pusiste el ${fecha(l.desde)}.`}</Aparte>
      {quitando && <Quitar control={control} limite={l} alCerrar={() => setQuitando(false)} />}
    </MarcoApp>
  );
}

function Quitar({ control, limite: l, alCerrar }: { control: TuControl; limite: LimiteGasto; alCerrar: () => void }) {
  const repo = useRepositorio();
  const router = useRouter();
  const t = useTx();
  const { ocupado, fallo, hacer } = useAccion();
  const { esperaSubirDias: espera } = control.opciones;
  const dia = fechaCorta(enDias(new Date(), espera));
  const quitar = async () => {
    if (!(await hacer(() => repo.quitarLimite(l.periodo)))) return;
    alCerrar();
    avisar(t(`Sigue rigiendo. El ${dia} te preguntamos si aún lo quieres quitar.`));
    router.push(RUTA);
  };
  return (
    <Confirma
      titulo={`¿Quitar el límite por ${PERIODO[l.periodo].nombre}?`}
      texto={[`Sigue rigiendo ${espera} días más. El ${dia} te preguntamos si aún lo quieres quitar.`, losOtros(control, l.periodo)].filter(Boolean).join(' ')}
      alCerrar={alCerrar}
      confirmar={{ texto: 'Pedir que lo quiten', cargando: ocupado, alTocar: () => void quitar() }}
      cancelar={{ texto: 'Dejarlo' }}
    >
      <Fallo>{fallo}</Fallo>
    </Confirma>
  );
}

/** Deja de esperar: el límite sigue como estaba. */
export function CancelarCambio({ limite: l, espera, alCerrar }: { limite: LimiteGasto; espera: number; alCerrar: () => void }) {
  const repo = useRepositorio();
  const { ocupado, fallo, hacer } = useAccion();
  const valor = pesos(l.valor, l.moneda);
  return (
    <Confirma
      titulo="¿Dejar el límite como está?"
      texto={`Tu límite sigue en ${valor} por ${PERIODO[l.periodo].nombre}. Si después quieres ${l.cambio?.quitar ? 'quitarlo' : 'subirlo'}, vuelven a contar los ${espera} días.`}
      alCerrar={alCerrar}
      confirmar={{ texto: `Dejarlo en ${valor}`, cargando: ocupado, alTocar: () => void hacer(() => repo.cancelarCambioLimite(l.periodo)).then((r) => r && alCerrar()) }}
      cancelar={{ texto: 'Seguir esperando' }}
    >
      <Fallo>{fallo}</Fallo>
    </Confirma>
  );
}

/** Pasaron los días de espera: ¿todavía lo quiere? Dejarlo como está va primero. */
export function PreguntaCelular({ control }: { control: TuControl }) {
  const l = useLimite(control);
  const repo = useRepositorio();
  const router = useRouter();
  const t = useTx();
  const { ocupado, fallo, hacer } = useAccion();
  const { marcar, trabaja } = useCual<'dejar' | 'cambiar'>(ocupado);
  const [visto] = useState(l);
  const x = l?.cambio ? l : visto;
  const c = x?.cambio;
  if (!x || !c?.sePuedeConfirmar) return <AlControl />;
  const valor = pesos(x.valor, x.moneda);
  const nuevo = pesos(c.valor ?? 0, x.moneda);
  const { nombre } = PERIODO[x.periodo];
  const responder = async (que: 'dejar' | 'cambiar') => {
    marcar(que);
    if (!(await hacer(() => (que === 'dejar' ? repo.cancelarCambioLimite(x.periodo) : repo.confirmarCambioLimite(x.periodo))))) return;
    avisar(t(que === 'dejar' ? `Tu límite sigue en ${valor} por ${nombre}` : c.quitar ? `Ya no tienes límite por ${nombre}` : `Tu límite por ${nombre} es de ${nuevo}`));
    router.replace(RUTA);
  };
  const gasto = `En el último mes gastaste ${pesos(control.ultimoMes, control.moneda)}.`;
  return (
    <MarcoApp atras={RUTA} centrada>
      <Centrado
        icono="reloj"
        titulo={c.quitar ? '¿Todavía quieres quitarlo?' : '¿Todavía quieres subirlo?'}
        texto={c.quitar ? `Es de ${valor} por ${nombre}. ${gasto}` : `Pasaría de ${valor} a ${nuevo} por ${nombre}. ${gasto}`}
        acciones={[
          { texto: `Dejarlo en ${valor}`, cargando: trabaja('dejar'), alTocar: () => void responder('dejar') },
          { texto: c.quitar ? 'Quitarlo' : `Subirlo a ${nuevo}`, cargando: trabaja('cambiar'), alTocar: () => void responder('cambiar') },
        ]}
      />
      <Fallo>{fallo}</Fallo>
      <Aparte>{`Tienes hasta el ${fecha(c.confirmarHasta)}. Si no respondes, queda como está.`}</Aparte>
    </MarcoApp>
  );
}
