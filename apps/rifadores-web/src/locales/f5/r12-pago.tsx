'use client';

/** Lo que sigue a «Pagar y enviar»: el diálogo de la pasarela, «Estamos confirmando tu pago» y los resultados. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { ErrorRepositorio, formatearFecha, formatearHora, formatearPesos, type Rifa } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Icono, Logo } from '@clover/ui-web';
import { descargar } from '@/datos/descargas';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo, EsqueletoLista, EstadoErrorCarga, useCelular } from '@/locales/kit';
import { EnlaceSalida, MarcoPasos } from '@/locales/marcos';
import { useAvisoBreve, usePasos } from './asistente-pasos';
import { adelantoDe, descargarComprobante, soloNumero } from './comprobante';
import { sinCortar } from './comun';
import { HORA_PAGO_EJEMPLO, type MedioPago } from './ejemplo';
import { useFija } from './piezas';
import { MEDIOS } from './r12-datos';

export interface DatosEnvio {
  rifa: Rifa;
  referencia: string;
  medio: MedioPago;
  hora: string;
  /** Se envió sin pago previo («Verificada por Clover»): no hay cobro ni comprobante que mostrar. */
  sinPago?: boolean;
}

/** Diálogo del pago: Clover nunca pide datos del banco ni de la tarjeta; se escriben en la página de la pasarela. */
export function Pasarela({ total, medio, alCerrar, alPagar }: { total: number; medio: MedioPago; alCerrar: () => void; alPagar: () => void }) {
  const app = medio === 'Nequi' || medio === 'Daviplata';
  const texto = app
    ? `Apruebas el pago en tu app de ${medio} y vuelves aquí.`
    : medio === 'PSE'
      ? 'Vas a salir a la página segura de tu banco y vuelves aquí.'
      : 'Escribes los datos en la página segura de la pasarela y vuelves aquí.';
  return (
    <Dialogo
      abierto
      alCerrar={useFija(alCerrar)}
      titulo={sinCortar(`Paga ${formatearPesos(total)}`)}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton variante="compra" onClick={alPagar}>
            {app ? `Abrir ${medio}` : medio === 'PSE' ? 'Ir a mi banco' : 'Ir a pagar'}
          </Boton>
        </>
      }
    >
      <div className="rw-c-lee rw-c-pasarela">
        <Icono nombre="candado" />
        <p>
          <b>{medio}</b>
          <span>{texto} Clover no ve estos datos.</span>
        </p>
      </div>
    </Dialogo>
  );
}

/** Marco de los resultados: los pasos hechos y «Ir a Mis rifas». */
function MarcoFin({ children, pagando, alCerrar }: { children: ReactNode; pagando?: boolean; /** La X de celular; por defecto lleva a Inicio. */ alCerrar?: (() => void) | undefined }) {
  const pasos = usePasos();
  const router = useRouter();
  return (
    <MarcoPasos
      className="rw-c rw-c-fin"
      pasos={pasos.map((p) => ({ nombre: p.nombre }))}
      actual={pagando ? pasos.length : pasos.length + 1}
      celular={{ titulo: '', cerrar: true }}
      {...(pagando ? {} : { atras: { etiqueta: 'Cerrar', alPresionar: alCerrar ?? (() => router.push('/inicio')) } })}
      {...(pagando ? {} : { salida: <EnlaceSalida href="/rifas">Ir a Mis rifas</EnlaceSalida> })}
    >
      {children}
    </MarcoPasos>
  );
}

export function Pagando({ total, medio, sinPago }: { total?: number; medio?: MedioPago; sinPago?: boolean }) {
  const celular = useCelular();
  return (
    <MarcoFin pagando>
      <div className="rw-c-pagando" role="status" aria-live="assertive">
        <Logo variante={celular ? 'simbolo_negativo_sinfondo' : 'simbolo_positivo_sinfondo'} alto={88} alt="" />
        <h1>{sinPago ? <>Estamos enviando tu&nbsp;rifa</> : <>Estamos confirmando tu&nbsp;pago</>}</h1>
        <p>No cierres esta ventana. Puede tardar unos segundos.</p>
        {sinPago || total === undefined ? null : (
          <>
            <strong>{sinCortar(formatearPesos(total))}</strong>
            <p>{medio}</p>
          </>
        )}
      </div>
    </MarcoFin>
  );
}

function Resultado({ icono, tono, titulo, texto, filas, nota, acciones, capas, alCerrar }: { alCerrar?: (() => void) | undefined; icono?: NombreIcono; tono?: 'alerta'; titulo: string; texto: string; filas: [string, string][]; nota?: string; acciones: ReactNode; capas?: ReactNode }) {
  const celular = useCelular();
  return (
    <MarcoFin alCerrar={alCerrar}>
      <div className="rw-c-resultado" role="status">
        {icono ? (
          <span className={`cl-icono-caja rw-c-resultado__icono${tono ? ' is-alerta' : ''}`}>
            <Icono nombre={icono} tamano={32} />
          </span>
        ) : null}
        <h1>{titulo}</h1>
        <p>{texto}</p>
      </div>
      <Filas filas={filas} grande={!icono} />
      {nota ? <p className="rw-c-pequeno">{nota}</p> : null}
      <div className={celular ? 'rw-c-pie rw-c-pie--columna' : 'rw-c-fin__acciones'}>{acciones}</div>
      {capas}
    </MarcoFin>
  );
}

function Filas({ filas, grande = true }: { filas: [string, string][]; grande?: boolean }) {
  return (
    <dl className="rw-c-tarjeta rw-c-tarjeta--lista rw-r-filas">
      {filas.map(([t, v]) => (
        <div key={t} className={t === 'Pagaste' || t === 'Valor' ? (grande ? 'is-total' : 'is-total is-normal') : undefined}>
          <dt>{t}</dt>
          <dd>{sinCortar(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

export type EstadoPago = 'pendiente' | 'rechazado' | 'sin-respuesta';

/** El pago que no terminó. Antes de volver a pagar se pregunta por la rifa: si ya salió de borrador, el pago entró. */
export function PagoSinTerminar({ estado, id, total, medio, alEntrar, alReintentar, alCambiarMedio, alCerrar }: { alCerrar?: (() => void) | undefined; estado: EstadoPago; id: string; total: number; medio: MedioPago; alEntrar: (r: Rifa) => void; alReintentar: () => void; alCambiarMedio: () => void }) {
  const repo = useRepositorio();
  const router = useRouter();
  const [aviso, avisar] = useAvisoBreve();
  const [revisando, setRevisando] = useState(false);
  const revisar = async () => {
    setRevisando(true);
    try {
      const r = await repo.obtenerRifa(id);
      if (r.estado !== 'Borrador') return alEntrar(r);
      avisar('Tu banco aún no confirma el pago. Te avisamos apenas llegue.');
    } catch (e) {
      avisar(e instanceof ErrorRepositorio && e.codigo === 'red' ? 'No pudimos revisar el pago. Revisa tu conexión e intenta de nuevo.' : 'Tu banco aún no confirma el pago. Te avisamos apenas llegue.');
    } finally {
      setRevisando(false);
    }
  };
  const valor: [string, string] = ['Valor', formatearPesos(total)];
  const conMedio: [string, string] = ['Medio', medio];
  const botonRevisar = (
    <Boton cargando={revisando} onClick={() => void revisar()}>
      Revisar el estado del pago
    </Boton>
  );
  if (estado === 'rechazado')
    return (
      <Resultado
        alCerrar={alCerrar}
        icono="alerta"
        tono="alerta"
        titulo="Tu pago no se aprobó"
        texto="Tu banco lo rechazó y no se hizo ningún cobro. Tu rifa sigue guardada."
        filas={[valor, conMedio]}
        acciones={
          <>
            <Boton variante="compra" onClick={alReintentar}>
              Intentar de nuevo
            </Boton>
            <Boton variante="secundario" onClick={alCambiarMedio}>
              Cambiar medio de pago
            </Boton>
          </>
        }
      />
    );
  if (estado === 'pendiente')
    return (
      <Resultado
        titulo="Tu banco está confirmando el pago"
        texto="Puede tardar hasta 20 minutos. No tienes que pagar otra vez."
        filas={[valor, ['Estado', 'Pendiente'], conMedio]}
        nota="Apenas se confirme, enviamos tu rifa a revisión y te avisamos."
        capas={aviso}
        acciones={
          <>
            {botonRevisar}
            <Boton variante="secundario" onClick={() => router.push('/inicio')}>
              Volver al inicio
            </Boton>
          </>
        }
      />
    );
  return (
    <Resultado
      icono="sin-red"
      titulo="No sabemos si tu pago pasó"
      texto="Revisa el estado antes de intentar de nuevo, para que no pagues dos veces."
      filas={[valor, conMedio]}
      capas={aviso}
      acciones={
        <>
          {botonRevisar}
          <Boton variante="secundario" onClick={() => router.push('/historial?seccion=soporte')}>
            Escribir a soporte
          </Boton>
        </>
      }
    />
  );
}

/** Al volver de la página de la pasarela: se pregunta cómo quedó ese pago y se dice. */
export function VueltaDelPago({ rifaId, referencia }: { rifaId: string; referencia: string }) {
  const router = useRouter();
  const [entro, setEntro] = useState<Rifa | null>(null);
  const datos = useDatos((r) => r.resultadoPagoPrevio(rifaId, referencia), [rifaId, referencia]);
  if (datos.estado !== 'listo') return datos.estado === 'error' ? <MarcoFin><EstadoErrorCarga alReintentar={datos.recargar} /></MarcoFin> : <Pagando />;
  const { pago, rifa } = datos.datos;
  const medio = MEDIOS.find((m) => m.api === pago.medio)?.clave ?? 'PSE';
  if (pago.aprobado || entro) return <Enviado datos={{ rifa: entro ?? rifa, referencia, medio, hora: formatearHora(pago.pagadoEn ?? new Date().toISOString()) }} />;
  // Para pagar otra vez se vuelve al resumen: la rifa sigue en borrador.
  const alResumen = () => router.replace('/crear/resumen');
  return <PagoSinTerminar estado={pago.pendiente ? 'pendiente' : 'rechazado'} id={rifaId} total={pago.monto ?? 0} medio={medio} alEntrar={setEntro} alReintentar={alResumen} alCambiarMedio={alResumen} />;
}

/** El estado `enviado`, con la primera rifa del repositorio. */
export function EnviadoEjemplo() {
  const datos = useDatos(async (r) => (await r.listarRifas())[0] ?? null, []);
  if (datos.estado === 'listo' && datos.datos) {
    const rifa = datos.datos;
    return <Enviado datos={{ rifa, referencia: rifa.comprobanteDerechos ?? '', medio: 'PSE', hora: HORA_PAGO_EJEMPLO, ...(rifa.nivelGarantias === 'cinco_garantias' ? {} : { sinPago: true }) }} />;
  }
  return <MarcoFin>{datos.estado === 'error' ? <EstadoErrorCarga alReintentar={datos.recargar} /> : <EsqueletoLista filas={4} />}</MarcoFin>;
}

export function Enviado({ datos }: { datos: DatosEnvio }) {
  const reglas = useDatos((r) => r.obtenerReglas(), []);
  const repo = useRepositorio();
  const [aviso, avisar] = useAvisoBreve();
  const celular = useCelular();
  const { rifa, referencia, medio, hora, sinPago = false } = datos;
  const total = reglas.estado === 'listo' ? adelantoDe(rifa, reglas.datos) : null;
  const numero = soloNumero(rifa.comprobanteDerechos ?? referencia);
  const fecha = rifa.enviada ?? rifa.creada;
  return (
    <MarcoFin>
      <section className="rw-c-menta rw-c-enviada" role="status">
        <span className="cl-icono-caja">
          <Icono nombre="check" tamano={32} />
        </span>
        <h1>Tu rifa está en revisión</h1>
        <p>{sinPago && celular ? 'Revisamos el premio y las evidencias, y te avisamos aquí y por correo.' : sinPago ? 'Recibimos tu rifa. Revisamos el premio y las evidencias, y te avisamos aquí y por correo.' : 'Recibimos tu pago. Revisamos el premio, las evidencias y la póliza, y te avisamos aquí y por correo.'}</p>
      </section>
      {sinPago ? null : (
        <Filas
          filas={[
            ['Pagaste', total === null ? '…' : formatearPesos(total)],
            ['Fecha', `${formatearFecha(fecha)} · ${hora}`],
            ['Medio', medio],
            ...(numero ? [['Comprobante', numero] as [string, string]] : []),
          ]}
        />
      )}
      <div className={celular ? 'rw-c-pie rw-c-pie--columna' : 'rw-c-fin__acciones'}>
        <Boton comoEnlace={Link} href={`/rifas/${encodeURIComponent(rifa.id)}/revision`}>Ver cómo va la revisión</Boton>
        {sinPago ? null : (
          <Boton
            variante="secundario"
            icono="descargar"
            deshabilitado={total === null}
            onClick={() =>
              void descargar(repo, { clave: 'comprobante_publicacion', rifaId: rifa.id }, () => descargarComprobante({ numero, titulo: rifa.titulo, valor: total ?? 0, fecha, medio })).then((r) => {
                if (!r.ok) avisar(r.mensaje);
              })
            }
          >
            Descargar comprobante
          </Boton>
        )}
      </div>
      {aviso}
    </MarcoFin>
  );
}
