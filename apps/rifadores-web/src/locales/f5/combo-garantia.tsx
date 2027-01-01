'use client';

/**
 * El paso «Garantía» de un combo «Verificada por Clover»: Clover responde por la entrega de cada premio hasta el tope. Si
 * el combo pasa el tope, se sube una póliza que cubra todos los premios o se pide que una persona acompañe la rifa.
 * Estados: `tope`, `poliza` (los diálogos).
 */
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { formatearPesos } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { Esqueleto, useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { AsistentePasos, useAvisoBreve } from './asistente-pasos';
import { enMayuscula, enumerar, nombreCorto, plazosDe } from './combo';
import { ListaPremios, MosaicoCombo } from './combo-piezas';
import { sinCortar } from './comun';
import { useAsistente } from './contexto';
import { Enlace } from './piezas';
import { DialogosRespaldo, type PasoRespaldo } from './respaldo';

export const TITULO_GARANTIA = 'Quién respalda la entrega';

/** El bloque con el que abre el paso: Pino si responde Clover, Menta si hace falta una aseguradora. */
export function BloqueGarantia({ tono, icono, titulo, children }: { tono: 'pino' | 'menta'; icono: Parameters<typeof Icono>[0]['nombre']; titulo: string; children: ReactNode }) {
  const celular = useCelular();
  return (
    <section className={`rw-co-bloque rw-co-bloque--${tono}`} aria-label={titulo}>
      <Icono nombre={icono} tamano={celular && tono === 'pino' ? 48 : 32} />
      <h2>{sinCortar(titulo)}</h2>
      <p>{children}</p>
    </section>
  );
}

export function FilasMonto({ etiqueta, filas }: { etiqueta: string; filas: { concepto: string; valor: string; detalle?: string | undefined }[] }) {
  return (
    <dl className="rw-c-tarjeta rw-c-tarjeta--lista rw-r-filas" aria-label={etiqueta}>
      {filas.map((f) => (
        <div key={f.concepto}>
          <dt>
            {f.concepto}
            {f.detalle ? <small>{sinCortar(f.detalle)}</small> : null}
          </dt>
          <dd>{sinCortar(f.valor)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function GarantiaDelCombo() {
  const a = useAsistente();
  const celular = useCelular();
  const router = useRouter();
  const variante = useVariante();
  const { borrador: b } = a;
  const premios = b.combo?.premios ?? [];
  const suma = b.combo?.suma ?? 0;
  const [paso, setPaso] = useState<PasoRespaldo | null>(variante === 'tope' ? 'tope' : variante === 'poliza' ? 'poliza' : null);
  const [breve, avisar] = useAvisoBreve();
  const datos = useDatos(async (r) => (a.estado === 'listo' && suma ? r.obtenerRespaldo(b.id) : null), [a.estado, b.id, suma, a.guardadoA]);
  const r = datos.estado === 'listo' ? datos.datos : null;
  const enRevision = r?.poliza ? 'Recibimos tu póliza y la estamos revisando.' : r?.topePedido ? 'Le avisamos al equipo de Clover. Te escribe una persona.' : null;
  const falta = !!r?.topeSuperado && !r.cumple;
  const nombres = enMayuscula(enumerar(premios.map(nombreCorto)));

  return (
    <AsistentePasos
      paso={6}
      titulo={TITULO_GARANTIA}
      etiquetaLateral="Lo que cubre"
      lateral={celular ? null : <ListaPremios titulo="Lo que cubre" premios={premios} />}
      {...(falta && !enRevision
        ? {
            celular: {
              bajoPie: (
                <Boton variante="secundario" className="rw-c-pie__accion" onClick={() => void a.guardar(6).then(() => router.push('/crear/resumen'))}>
                  Seguir y resolverlo después
                </Boton>
              ),
            },
          }
        : {})}
      {...(falta && !enRevision ? { accion: { texto: 'Ver qué puedes hacer', variante: celular ? ('compra' as const) : ('principal' as const), alPresionar: () => setPaso('tope') } } : {})}
      capas={
        <>
          {r ? (
            <DialogosRespaldo
              rifa={{ id: b.id, fechaSorteo: b.fechaSorteo ?? '', premio: { valor: suma } }}
              respaldo={r}
              paso={paso}
              alPaso={setPaso}
              alCambiar={(_r, que) => {
                datos.recargar();
                if (que === 'poliza') avisar('Recibimos tu póliza. Te avisamos cuando la revisemos.');
              }}
            />
          ) : null}
          {breve}
        </>
      }
    >
      {datos.estado === 'error' && celular ? (
        <div className="rw-c-sin-respaldo">
          <div className="rw-c-tarjeta rw-c-sin-guardar" role="alert">
            <Icono nombre="sin-red" tamano={20} />
            <p>No pudimos consultar el respaldo.</p>
            <Enlace onClick={datos.recargar}>Reintentar</Enlace>
          </div>
          <p className="rw-c-pequeno">Puedes seguir: lo volvemos a mirar antes de publicar la rifa.</p>
        </div>
      ) : datos.estado === 'error' ? (
        <section className="rw-c-tarjeta rw-c-aviso rw-c-aviso--neutro" role="alert">
          <Icono nombre="sin-red" />
          <h2>No pudimos consultar el respaldo</h2>
          <p>Puedes seguir: lo volvemos a mirar antes de enviar la rifa.</p>
          <Enlace onClick={datos.recargar}>Intentar de nuevo</Enlace>
        </section>
      ) : !r ? (
        <Esqueleto forma="bloque" ancho="100%" alto={220} />
      ) : falta ? (
        <>
          <BloqueGarantia tono="menta" icono="poliza" titulo={`Tu combo vale más de ${formatearPesos(r.tope ?? 0)}`}>
            {enRevision ?? `Hasta ese valor responde Clover. Para el tuyo hace falta la póliza de una aseguradora, que cubra los ${premios.length} premios, o que te acompañe una persona de Clover.`}
          </BloqueGarantia>
          <FilasMonto
            etiqueta="El respaldo"
            filas={[
              { concepto: 'Tu combo vale', valor: formatearPesos(suma), detalle: nombres },
              { concepto: 'Clover cubre hasta', valor: formatearPesos(r.tope ?? 0) },
            ]}
          />
        </>
      ) : (
        <>
          <MosaicoCombo premios={premios} className="rw-co-garantia" />
          <BloqueGarantia tono="pino" icono="verificado" titulo={r.cumple === 'poliza' ? 'Responde tu póliza' : 'Responde Clover'}>
            {r.cumple === 'poliza'
              ? `Cubre los ${premios.length} premios. Ya la revisamos.`
              : `Si falta alguno de los ${premios.length} premios en ${plazosDe(premios)}, lo entregamos nosotros y te cobramos lo que cueste.`}
          </BloqueGarantia>
          <FilasMonto
            etiqueta="El respaldo"
            filas={[
              { concepto: 'Tu combo vale', valor: formatearPesos(suma), detalle: nombres },
              ...(r.tope ? [{ concepto: 'Cubrimos hasta', valor: formatearPesos(r.tope) }] : []),
              { concepto: 'Cuesta', valor: 'Incluido', detalle: 'Dentro de la comisión' },
            ]}
          />
          <Enlace onClick={() => setPaso('info')}>Cómo funciona</Enlace>
        </>
      )}
    </AsistentePasos>
  );
}
