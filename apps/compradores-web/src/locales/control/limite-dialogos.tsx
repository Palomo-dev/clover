'use client';

/** Poner un límite, bajarlo, pedir subirlo o quitarlo: se escribe la cifra y se ve de una vez qué pasa con ella. */
import { useState } from 'react';
import {
  PERIODO,
  PERIODOS,
  bajanConEl,
  choqueDe,
  cuandoSeRenueva,
  diaSinAno,
  diaYNumero,
  enDias,
  fechaCorta,
  gastadoYReservado,
  limiteDe,
  losOtros,
  pesos,
  proximaRenovacion,
  type LimiteGasto,
  type PeriodoLimite,
  type TuControl,
} from '@clover/datos-compradores';
import { Segmentado, useIdioma } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { Confirmar, Modal, avisar } from '../f3/comunes';
import { CampoMonto, Filas, Frase, Nota, Rapidos, SiFalla, useAccion, useTexto } from './piezas';

/** Guarda el valor y cuenta qué quedó. */
export function useGuardar(control: TuControl, alCerrar: () => void) {
  const repo = useRepositorio();
  const t = useTexto();
  const accion = useAccion();
  const guardar = async (periodo: PeriodoLimite, valor: number) => {
    const r = await accion.hacer(() => repo.ponerLimite(periodo, valor));
    if (!r) return false;
    const tambien = r.tambienBajaron.length ? ` Bajó también el ${r.tambienBajaron.map((p) => (p === 'semana' ? 'de la semana' : 'del día')).join(' y el ')}.` : '';
    avisar(t(r.resultado === 'en_espera' ? `Listo. El ${diaSinAno(enDias(new Date(), control.opciones.esperaSubirDias))} te preguntamos si aún lo quieres` : `Tu límite por ${PERIODO[periodo].nombre} ya rige.${tambien}`));
    alCerrar();
    return true;
  };
  return { ...accion, guardar };
}

/** No quedó guardado y no fue por el valor: lo escrito sigue ahí. */
function NoQuedo({ rige, ocupado, alCerrar, alVolver, alReintentar }: { rige: boolean; ocupado: boolean; alCerrar: () => void; alVolver: () => void; alReintentar: () => void }) {
  const t = useTexto();
  return (
    <Modal
      key="fallo"
      abierto
      alCerrar={alCerrar}
      titulo={t('No quedó guardado')}
      ancho={480}
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={alVolver}>
            {t('Volver')}
          </button>
          <button type="button" className="cl-btn" disabled={ocupado} onClick={alReintentar}>
            {t('Intentar de nuevo')}
          </button>
        </>
      }
    >
      <p role="alert">{t(rige ? 'Tu límite sigue como estaba. Intenta de nuevo: no perdiste lo que escribiste.' : 'Tu límite todavía no rige. Intenta de nuevo: no perdiste lo que escribiste.')}</p>
    </Modal>
  );
}

export function PonerLimite({ control, pedido, bajar = false, alCerrar, alSubir }: { control: TuControl; pedido?: PeriodoLimite; /** Bajar el que ya tiene en `pedido`. */ bajar?: boolean; alCerrar: () => void; /** El valor es más alto que el de ahora: eso se pide aparte. */ alSubir: (p: PeriodoLimite) => void }) {
  const { t } = useIdioma();
  const texto = useTexto();
  const [periodo, setPeriodo] = useState<PeriodoLimite>(() => pedido ?? PERIODOS.find((p) => p !== 'dia' && !limiteDe(control, p)) ?? 'mes');
  const [valor, setValor] = useState(0);
  const [confirmando, setConfirmando] = useState(false);
  const { ocupado, fallo, rechazo, guardar, olvidarFallo } = useGuardar(control, alCerrar);
  const ahora = new Date();
  const { nombre, este, Este, corre, entre } = PERIODO[periodo];
  const actual = limiteDe(control, periodo);
  const { esperaSubirDias: espera } = control.opciones;
  const plata = (v: number) => pesos(v, control.moneda);
  const escribir = (v: number) => {
    olvidarFallo();
    setValor(v);
  };

  if (fallo && !rechazo)
    return (
      <NoQuedo
        rige={Boolean(actual)}
        ocupado={ocupado}
        alCerrar={alCerrar}
        alVolver={() => {
          setConfirmando(false);
          olvidarFallo();
        }}
        alReintentar={() => void guardar(periodo, valor)}
      />
    );

  const bajando = bajar && actual !== undefined;
  const choque = valor > 0 ? choqueDe(control, periodo, valor) : null;
  const lleva = gastadoYReservado(control, periodo);
  const queda = valor - lleva;
  const yaPasado = valor > 0 && !choque && queda <= 0 && lleva > 0;
  const renueva = actual?.renuevaEn ?? proximaRenovacion(periodo, ahora);
  const subiria = !bajando && actual !== undefined && valor > actual.valor;
  const igual = actual !== undefined && valor === actual.valor;
  const mal = choque?.error ?? (bajando && valor >= (actual?.valor ?? 0) && valor > 0 ? `Escribe menos de ${plata(actual?.valor ?? 0)}.` : igual ? 'Ese ya es tu límite.' : null);
  const tambien = valor > 0 ? bajanConEl(control, periodo, valor) : [];

  if (confirmando && !rechazo)
    return (
      <Modal
        key="confirmar"
        abierto
        alCerrar={alCerrar}
        titulo={texto(`${plata(valor)} por ${nombre}`)}
        ancho={480}
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado} onClick={() => setConfirmando(false)}>
              {t('Cambiar el valor')}
            </button>
            <button type="button" className="cl-btn cl-btn--compra" disabled={ocupado} onClick={() => void guardar(periodo, valor)}>
              {t('Poner este límite')}
            </button>
          </>
        }
      >
        <p>{texto(`Desde ya no puedes gastar más de eso ${entre}, en ninguna rifa de Clover.`)}</p>
        {tambien.length > 0 && <p className="cw-apoyo">{texto(`También baja a ese valor tu límite ${tambien.map((l) => (l.periodo === 'semana' ? 'de la semana' : 'del día')).join(' y el ')}.`)}</p>}
        <Nota icono="reloj" menta>
          <Frase fuerte={`${espera} días`}>{`Bajarlo es inmediato. Para subirlo o quitarlo esperas ${espera} días y lo confirmas otra vez.`}</Frase>
        </Nota>
      </Modal>
    );

  return (
    <Modal
      key="poner"
      abierto
      alCerrar={alCerrar}
      titulo={t(bajando ? 'Bajar el límite' : 'Poner un límite')}
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={alCerrar}>
            {t('Cancelar')}
          </button>
          {choque ? (
            <button type="button" className="cl-btn" onClick={() => escribir(choque.tope)}>
              {texto(`Dejarlo en ${plata(choque.tope)}`)}
            </button>
          ) : (
            <button
              type="button"
              className="cl-btn"
              disabled={valor === 0 || Boolean(mal)}
              onClick={() => {
                olvidarFallo();
                if (subiria) alSubir(periodo);
                else setConfirmando(true);
              }}
            >
              {t(subiria ? 'Pedir que suba' : 'Continuar')}
            </button>
          )}
        </>
      }
    >
      <div className="cw-ctl__form">
        {bajando ? (
          <p className="cw-apoyo">{texto(`Hoy es de ${plata(actual?.valor ?? 0)} por ${nombre}`)}</p>
        ) : (
          <Segmentado
            etiqueta={t('Cada cuánto')}
            opciones={PERIODOS.map((p) => ({ clave: p, etiqueta: t(PERIODO[p].chip) }))}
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
          <Nota>{texto(choque.nota)}</Nota>
        ) : yaPasado ? (
          <Nota menta>
            <Frase fuerte={plata(lleva)}>{`${Este} ya llevas ${plata(lleva)}. Si lo pones, no puedes comprar hasta ${periodo === 'dia' ? 'mañana' : `el ${diaYNumero(renueva)}`}.`}</Frase>
          </Nota>
        ) : (
          <Filas
            filas={[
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
      </div>
    </Modal>
  );
}

export function SubirLimite({ control, limite, alCerrar }: { control: TuControl; limite: LimiteGasto; alCerrar: () => void }) {
  const { t } = useIdioma();
  const texto = useTexto();
  const [valor, setValor] = useState(0);
  const { ocupado, fallo, rechazo, guardar, olvidarFallo } = useGuardar(control, alCerrar);
  const { nombre } = PERIODO[limite.periodo];
  const { esperaSubirDias: espera } = control.opciones;
  const plata = (v: number) => pesos(v, control.moneda);
  const escribir = (v: number) => {
    olvidarFallo();
    setValor(v);
  };
  if (fallo && !rechazo) return <NoQuedo rige ocupado={ocupado} alCerrar={alCerrar} alVolver={olvidarFallo} alReintentar={() => void guardar(limite.periodo, valor)} />;
  const cambia = valor > limite.valor;
  const choque = cambia ? choqueDe(control, limite.periodo, valor) : null;
  const error = valor > 0 && !cambia ? `Escribe más de ${plata(limite.valor)}. Para bajarlo no hay que esperar.` : (choque?.error ?? (rechazo ? fallo : null));
  const dia = diaSinAno(enDias(new Date(), espera));
  return (
    <Modal
      key="subir"
      abierto
      alCerrar={alCerrar}
      titulo={t('Subir el límite')}
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={alCerrar}>
            {t('Cancelar')}
          </button>
          <button type="button" className="cl-btn" disabled={ocupado || !cambia || choque !== null} onClick={() => void guardar(limite.periodo, valor)}>
            {t('Pedir el cambio')}
          </button>
        </>
      }
    >
      <div className="cw-ctl__form">
        <p className="cw-apoyo">{texto(`Hoy es de ${plata(limite.valor)} por ${nombre}`)}</p>
        <CampoMonto valor={valor} moneda={control.moneda} alCambiar={escribir} error={error} etiqueta={`Tu límite nuevo por ${nombre}`} />
        <Rapidos valores={control.opciones.botones[limite.periodo].filter((v) => v > limite.valor)} valor={valor} moneda={control.moneda} alElegir={escribir} />
        {choque && <Nota>{texto(choque.nota)}</Nota>}
        <Nota icono="reloj" menta>
          <b>{t(`Primero, ${espera} días`)}.</b> {texto(`Así no decides en caliente. El ${dia} te preguntamos si aún lo quieres. Si no respondes, queda como está.`)}
        </Nota>
      </div>
    </Modal>
  );
}

export function QuitarLimite({ control, limite, alCerrar }: { control: TuControl; limite: LimiteGasto; alCerrar: () => void }) {
  const repo = useRepositorio();
  const texto = useTexto();
  const { ocupado, fallo, hacer } = useAccion();
  const { nombre } = PERIODO[limite.periodo];
  const { esperaSubirDias: espera } = control.opciones;
  const dia = fechaCorta(enDias(new Date(), espera));
  const quitar = async () => {
    if (!(await hacer(() => repo.quitarLimite(limite.periodo)))) return;
    avisar(texto(`Sigue rigiendo. El ${dia} te preguntamos si aún lo quieres quitar.`));
    alCerrar();
  };
  return (
    <Confirmar
      abierto
      alCerrar={alCerrar}
      titulo={texto(`¿Quitar el límite por ${nombre}?`)}
      texto={texto([`Sigue rigiendo ${espera} días más. El ${dia} te preguntamos si aún lo quieres quitar.`, losOtros(control, limite.periodo)].filter(Boolean).join(' '))}
      confirmar={{ texto: texto('Pedir que lo quiten'), alElegir: () => void quitar() }}
      cancelar={texto('Dejarlo')}
      ocupado={ocupado}
    >
      <SiFalla>{fallo}</SiFalla>
    </Confirmar>
  );
}

/** Deja de esperar: el límite sigue como estaba. */
export function CancelarCambio({ limite: l, espera, alCerrar }: { limite: LimiteGasto; espera: number; alCerrar: () => void }) {
  const repo = useRepositorio();
  const texto = useTexto();
  const { ocupado, fallo, hacer } = useAccion();
  const valor = pesos(l.valor, l.moneda);
  return (
    <Confirmar
      abierto
      alCerrar={alCerrar}
      titulo={texto('¿Dejar el límite como está?')}
      texto={texto(`Tu límite sigue en ${valor} por ${PERIODO[l.periodo].nombre}. Si después quieres ${l.cambio?.quitar ? 'quitarlo' : 'subirlo'}, vuelven a contar los ${espera} días.`)}
      confirmar={{ texto: texto(`Dejarlo en ${valor}`), alElegir: () => void hacer(() => repo.cancelarCambioLimite(l.periodo)).then((r) => r && alCerrar()) }}
      cancelar={texto('Seguir esperando')}
      ocupado={ocupado}
    >
      <SiFalla>{fallo}</SiFalla>
    </Confirmar>
  );
}

export function QueCuenta({ alCerrar }: { alCerrar: () => void }) {
  const { t } = useIdioma();
  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={t('Qué cuenta')}
      pie={
        <button type="button" className="cl-btn" onClick={alCerrar}>
          {t('Entendido')}
        </button>
      }
    >
      <Filas
        filas={[
          { icono: 'boleto', titulo: 'Todos los boletos que pagas', detalle: 'En cualquier rifa y con cualquier medio' },
          { icono: 'reloj', titulo: 'Lo que tienes en reserva', detalle: 'Hasta que pagues o se venza' },
          { icono: 'historial', titulo: 'Las devoluciones se restan', detalle: 'En el periodo en que compraste' },
          { icono: 'regalo', titulo: 'Los regalos no cuentan', detalle: 'Ni los premios que ganes' },
        ]}
      />
      <p className="cw-apoyo">{t('Solo tú ves tus límites. Los rifadores no se enteran.')}</p>
    </Modal>
  );
}
