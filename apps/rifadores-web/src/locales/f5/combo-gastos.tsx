'use client';

/** «¿Quién paga los gastos?», entre el premio y los números de un combo. Estados: `rifador`, `ganador`, `error`. */
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { formatearPesos, type PremioCombo } from '@clover/datos-rifadores';
import { Etiqueta, Icono } from '@clover/ui-web';
import { useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { AsistentePasos, useVuelveAlResumen } from './asistente-pasos';
import { sinCortar } from './comun';
import { deEse, enumerar, nombreCorto } from './combo';
import { FilasIcono } from './combo-piezas';
import { useAsistente } from './contexto';
import { ErrorTexto } from './piezas';

type Quien = 'rifador' | 'ganador';

/** «Del carro y la moto». */
function deLos(premios: readonly PremioCombo[]): string {
  const t = premios.map((p, i) => (i === 0 ? deEse(p) : deEse(p).replace(/^del /, 'el ').replace(/^de la /, 'la ')));
  const frase = enumerar(t);
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}

export function ComboGastos() {
  const a = useAsistente();
  const router = useRouter();
  const variante = useVariante();
  const celular = useCelular();
  const vuelve = useVuelveAlResumen();
  const plan = a.borrador.combo;
  const guardado = plan?.gastos?.quienPaga ?? null;
  const [elegido, setElegido] = useState<Quien | null>(variante === 'rifador' || variante === 'ganador' ? variante : null);
  const [error, setError] = useState<string | null>(variante === 'error' ? 'Elige quién paga los gastos.' : null);
  const quien = elegido ?? (variante === 'error' ? null : guardado);
  const listo = a.estado === 'listo';

  // Con un solo premio este paso no existe.
  useEffect(() => {
    if (listo && !plan) router.replace('/crear/numeros');
  }, [listo, plan, router]);

  const guardar = async () => {
    if (!quien || quien === guardado) return null;
    return a.enCombo((r, id) => r.guardarGastos(id, quien));
  };
  const seguir = async () => {
    if (!quien) return setError('Elige quién paga los gastos.');
    const e = await guardar();
    if (e) return setError(e);
    await a.guardar(2);
    router.push(vuelve ? '/crear/resumen' : '/crear/numeros');
  };

  const suma = plan?.suma ?? 0;
  const impuesto = plan?.gastos?.impuesto ?? 0;
  const viviendas = plan?.premios.filter((p) => p.tipo === 'vivienda') ?? [];
  const vehiculos = plan?.premios.filter((p) => p.tipo === 'vehiculo') ?? [];
  const deQuien = quien ? <Etiqueta tono="neutra">{quien === 'rifador' ? 'Tú' : 'Quien gane'}</Etiqueta> : undefined;
  const opciones: { valor: Quien; titulo: string; detalle: string }[] = [
    { valor: 'rifador', titulo: 'Los pago yo', detalle: 'Quien gana recibe todo sin poner un peso' },
    { valor: 'ganador', titulo: 'Los paga quien gane', detalle: 'Se lo contamos antes de comprar' },
  ];
  return (
    <AsistentePasos
      paso={2}
      titulo="¿Quién paga los gastos?"
      apoyo="Un premio grande trae impuestos y trámites."
      alAtras={() => void guardar().then(() => router.push('/crear/premio?sigue=1'))}
      antesDeSalir={guardar}
      celular={{ nombre: 'Gastos' }}
      accion={{ texto: vuelve ? 'Volver al resumen' : 'Siguiente', alPresionar: () => void seguir(), cargando: a.guardando }}
      etiquetaLateral="Cuánto es"
      lateral={
        plan ? (
          <section>
            <h2 className="rw-co-titulo">Cuánto es</h2>
            <FilasIcono
              filas={[
                { icono: celular ? 'documento' : 'finanzas', titulo: 'Impuesto por el premio', detalle: suma ? `${Math.round((impuesto * 100) / suma)} % de ${formatearPesos(suma)}` : 'Según el valor', derecha: <b className="rw-co-valor">{sinCortar(formatearPesos(impuesto))}</b> },
                ...(viviendas.length ? [{ icono: celular ? ('inicio' as const) : ('documento' as const), titulo: 'Escritura y registro', detalle: deLos(viviendas), derecha: deQuien }] : []),
                ...(vehiculos.length ? [{ icono: celular ? ('firma' as const) : ('cedula' as const), titulo: 'Traspasos y matrículas', detalle: deLos(vehiculos), derecha: deQuien }] : []),
              ]}
            />
            {quien ? (
              <p className="rw-c-menta rw-co-consejo">
                <Icono nombre={quien === 'rifador' ? (celular ? 'check' : 'autorizacion') : 'info'} />
                <span>
                  {sinCortar(
                    quien === 'rifador'
                      ? 'Te lo recomendamos. Es lo que más confianza da, y nadie rechaza el premio por no tener la plata.'
                      : `Quien gane tendría que conseguir unos ${formatearPesos(impuesto)} antes de recibir. Va a salir en la rifa, junto al precio.`,
                  )}
                </span>
              </p>
            ) : null}
            <p className="rw-c-pequeno rw-co-contador">{plan.gastos?.nota ?? 'El porcentaje es una referencia. Confírmalo con tu contador.'}</p>
          </section>
        ) : null
      }
    >
      <div className="rw-co-tipos rw-co-gastos" role="radiogroup" aria-label="Quién paga los gastos" {...(error ? { 'aria-describedby': 'gastos-error' } : {})}>
        {opciones.map((o) => (
          <label key={o.valor} className={`rw-c-tarjeta rw-co-tipo${quien === o.valor ? ' is-elegida' : ''}${error && !quien ? ' is-mal' : ''}`}>
            {celular ? null : (
              <span className="cl-icono-caja">
                <Icono nombre={o.valor === 'rifador' ? 'banco' : 'usuarios'} />
              </span>
            )}
            <span className="rw-c-fila__texto">
              <b>{o.titulo}</b>
              <small>{o.detalle}</small>
            </span>
            <input
              type="radio"
              className="rw-radio"
              name="gastos"
              checked={quien === o.valor}
              onChange={() => {
                setElegido(o.valor);
                setError(null);
              }}
            />
          </label>
        ))}
      </div>
      <ErrorTexto id="gastos-error">{error}</ErrorTexto>
      {plan ? <p className="cl-solo-lector">{`Premios: ${enumerar(plan.premios.map(nombreCorto))}.`}</p> : null}
    </AsistentePasos>
  );
}
