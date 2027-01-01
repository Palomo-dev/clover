'use client';

/** R13 en un combo: cómo va cada premio y corregir solo el devuelto. Los aprobados ya no se tocan. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { agruparMiles, ErrorRepositorio, falloDePapel, formatearPesos, loteria as datosLoteria, quienAutoriza, type DatosPapel, type PlanPremios, type PremioCombo, type Rifa, type TipoPruebaPremio } from '@clover/datos-rifadores';
import { Boton, Etiqueta, Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { BarraAccion, Dialogo, useCelular } from '@/locales/kit';
import { conArticulo, deEse, enMayuscula, enumerar, esFemenino, nombreCorto } from './combo';
import { resumenPapeles, useFormPapeles } from './combo-papeles';
import { DibujoPremio, FilasIcono } from './combo-piezas';
import { leerPesos, sinCortar } from './comun';
import type { PasoLinea } from './linea';
import { CampoForm, describe, useFija } from './piezas';
import { MarcoRevision, textoObservacion } from './revision-marco';


const PAPELES: [RegExp, TipoPruebaPremio, string][] = [
  [/aval[uú]o/i, 'avaluo', 'avalúo'],
  [/tradici[oó]n|hipoteca|embargo/i, 'tradicion', 'certificado de tradición'],
  [/paz y salvo/i, 'paz_y_salvo', 'paz y salvo'],
  [/chasis/i, 'serial', 'número de chasis'],
  [/serial|imei/i, 'serial', 'serial'],
  [/factura/i, 'factura', 'factura'],
];
/** Qué papel hay que corregir, por lo que escribió el equipo. */
export function papelObservado(p: Pick<PremioCombo, 'observacion' | 'pruebas'>): { tipo: TipoPruebaPremio; nombre: string } | null {
  const x = PAPELES.find(([patron, tipo]) => patron.test(p.observacion ?? '') && p.pruebas.some((y) => y.tipo === tipo));
  return x ? { tipo: x[1], nombre: x[2] } : null;
}
const textoCorregir = (p: PremioCombo) => {
  const papel = papelObservado(p);
  if (!papel) return `Corregir ${conArticulo(p)}`;
  return papel.tipo === 'factura' ? 'Subir otra factura' : papel.tipo === 'serial' ? `Corregir el ${papel.nombre}` : `Subir otro ${papel.nombre}`;
};

const devueltos = (plan: PlanPremios) => plan.premios.filter((p) => p.estado === 'devuelto');
const aprobados = (plan: PlanPremios) => plan.premios.filter((p) => p.estado === 'aprobado');
export const rutaCorregir = (id: string) => `/crear/evidencias?estado=correccion&rifa=${encodeURIComponent(id)}`;

/** «Lo que falta para publicar»: los premios aprobados, el que se corrige y lo que sigue. */
export function lineaCombo(rifa: Rifa, plan: PlanPremios): PasoLinea[] {
  const { fecha } = textoObservacion(rifa);
  const bien = aprobados(plan);
  const juega = rifa.tipoSorteo === 'aleatorio' ? null : datosLoteria(rifa.loteria).nombre;
  const verificada = rifa.nivelGarantias === 'verificada';
  return [
    ...(bien.length
      ? [{ titulo: `${enMayuscula(enumerar(bien.map(nombreCorto)))} ${bien.length > 1 ? (bien.every(esFemenino) ? 'aprobadas' : 'aprobados') : bien.every(esFemenino) ? 'aprobada' : 'aprobado'}`, tipo: 'hecho' as const, detalles: fecha ? [fecha] : [] }]
      : []),
    ...devueltos(plan).map((p, i) => {
      const papel = papelObservado(p);
      return { titulo: papel ? `Corriges ${papel.tipo === 'factura' ? 'la' : 'el'} ${papel.nombre} ${deEse(p)}` : `Corriges ${conArticulo(p)}`, tipo: i === 0 ? ('actual' as const) : ('pendiente' as const), detalles: ['Lo volvemos a revisar'] };
    }),
    { titulo: verificada ? 'Clover la aprueba' : 'Se activa la póliza', tipo: 'pendiente', detalles: [verificada ? `Con los ${plan.premios.length} premios revisados` : `Cubre los ${plan.premios.length} premios`] },
    verificada
      ? { titulo: 'Firmas el respaldo y la publicas', tipo: 'pendiente', detalles: [`Clover responde por los ${plan.premios.length} premios`] }
      : { titulo: 'La autoridad la aprueba', tipo: 'pendiente', detalles: [`${enMayuscula(quienAutoriza(rifa.lugar))}${juega ? ` · con la ${juega}` : ''}`] },
  ];
}

/** El bloque de arriba cuando hay premios devueltos. */
export function EstadoCombo({ plan, verificada }: { plan: PlanPremios; verificada: boolean }) {
  const mal = devueltos(plan);
  const bien = aprobados(plan).length;
  return (
    <section className="rw-r-estado">
      <h2>{bien ? `Ya revisamos ${bien} de ${plan.premios.length}` : 'Hay algo que corregir'}</h2>
      <p>
        {bien ? `Solo falta que corrijas ${enumerar(mal.map(conArticulo))}. Lo demás ya quedó.` : `Corrige ${enumerar(mal.map(conArticulo))}.`}
        {verificada ? '' : ' No tienes que pagar de nuevo.'}
      </p>
    </section>
  );
}

/** Los premios con lo que dijo la revisión de cada uno. */
export function PremiosRevisados({ rifa, plan }: { rifa: Rifa; plan: PlanPremios }) {
  const router = useRouter();
  const [ver, setVer] = useState<PremioCombo | null>(null);
  const cerrar = useFija(() => setVer(null));
  return (
    <>
      <div className="rw-c-tarjeta rw-r-lista rw-co-papeles" role="group" aria-label="Tus premios">
        {plan.premios.map((p) => (
          <button key={p.id} type="button" onClick={() => (p.estado === 'devuelto' ? router.push(rutaCorregir(rifa.id)) : setVer(p))}>
            <DibujoPremio premio={p} className="rw-co-foto rw-co-foto--64" />
            <span className="rw-co-fila__texto">
              <span className="rw-co-nombre">{p.nombre}</span>
              <span className="rw-co-detalle">{p.estado === 'devuelto' ? (p.observacion ?? 'Te pedimos un cambio') : p.estado === 'aprobado' ? `${resumenPapeles(p)} en orden` : 'Lo estamos revisando'}</span>
              {p.estado === 'devuelto' ? (
                <Etiqueta tono="alerta">Corrige esto</Etiqueta>
              ) : p.estado === 'aprobado' ? (
                <Etiqueta tono="exito" icono="check">
                  Aprobado
                </Etiqueta>
              ) : (
                <Etiqueta tono="pendiente">En revisión</Etiqueta>
              )}
            </span>
            <Icono nombre="adelante" tamano={20} />
          </button>
        ))}
      </div>
      <Dialogo abierto={!!ver} alCerrar={cerrar} titulo={ver?.nombre ?? ''} pie={<Boton onClick={cerrar}>Entendido</Boton>}>
        {ver ? (
          <FilasIcono
            filas={[
              { icono: 'etiqueta', titulo: formatearPesos(ver.valor), detalle: 'El valor que escribiste' },
              ...ver.pruebas.map((x) => ({ icono: 'documento' as const, titulo: x.nombre, detalle: ver.estado === 'aprobado' ? 'Aprobado' : 'En revisión' })),
            ]}
          />
        ) : null}
      </Dialogo>
    </>
  );
}

export function BotonCorregir({ rifa, plan }: { rifa: Rifa; plan: PlanPremios }) {
  const router = useRouter();
  const [primero] = devueltos(plan);
  return primero ? (
    <Boton icono={papelObservado(primero) ? 'subir' : 'editar'} onClick={() => router.push(rutaCorregir(rifa.id))}>
      {textoCorregir(primero)}
    </Boton>
  ) : null;
}

/** Corregir los premios devueltos, uno por uno, y reenviar la rifa sin pagar de nuevo. */
export function CorreccionCombo({ rifa, plan, titular, hoy }: { rifa: Rifa; plan: PlanPremios; titular: string; hoy: string }) {
  const [actual, setActual] = useState(plan);
  // Los que se devolvieron al entrar: el que se corrige deja de estar devuelto al guardarlo.
  const [pendientes] = useState(() => devueltos(plan).map((p) => p.id));
  const [cual, setCual] = useState(0);
  const premio = actual.premios.find((p) => p.id === pendientes[cual]);
  const volver = `/rifas/${encodeURIComponent(rifa.id)}/revision`;
  return (
    <MarcoRevision rifa={rifa} estado={{ tono: 'alerta', texto: 'Con observaciones' }} atras={volver} titulo="Corregir" corrige>
      {premio ? (
        <CorregirPremio key={premio.id} rifa={rifa} premio={premio} plan={actual} titular={titular} hoy={hoy} ultimo={cual === pendientes.length - 1} alGuardar={setActual} alSeguir={() => setCual((x) => x + 1)} />
      ) : (
        <p className="rw-c-tarjeta">Ya no hay premios por corregir.</p>
      )}
    </MarcoRevision>
  );
}

function CorregirPremio({ rifa, premio, plan, titular, hoy, ultimo, alGuardar, alSeguir }: { rifa: Rifa; premio: PremioCombo; plan: PlanPremios; titular: string; hoy: string; ultimo: boolean; alGuardar: (p: PlanPremios) => void; alSeguir: () => void }) {
  const repo = useRepositorio();
  const router = useRouter();
  const [observacion] = useState(premio.observacion);
  const [valor, setValor] = useState(premio.valor);
  const [errorValor, setErrorValor] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const mensaje = (e: unknown) => (e instanceof ErrorRepositorio && e.codigo !== 'red' ? e.message : 'No pudimos enviar la corrección. Lo que cambiaste sigue aquí.');
  const mandar = async (prueba: { tipo: TipoPruebaPremio; archivo: string; datos?: DatosPapel }) => {
    try {
      alGuardar(await repo.guardarPruebaPremio(rifa.id, premio.id, prueba));
      return null;
    } catch (e) {
      return falloDePapel(e, mensaje(e));
    }
  };
  const [observado] = useState(() => papelObservado(premio)?.tipo);
  // El avalúo se compara con el valor que se está corrigiendo aquí mismo.
  const { tarjetas, guardar, cambio } = useFormPapeles({ rifaId: rifa.id, premio: { ...premio, valor }, titular, hoy, observado, mandar });
  const [guardado, setGuardado] = useState(false);
  const cambioValor = valor !== premio.valor;
  const puede = cambio || cambioValor || guardado;
  const celular = useCelular();
  const sinPago = rifa.nivelGarantias === 'verificada' ? 'La revisamos otra vez y te avisamos.' : 'No tienes que pagar de nuevo.';

  const reenviar = async () => {
    if (!valor) return setErrorValor('Escribe el valor del premio.');
    setFallo(null);
    setEnviando(true);
    try {
      if (cambioValor) alGuardar(await repo.guardarPremio(rifa.id, premio.id, { valor }));
      if (!(await guardar())) return;
      setGuardado(true);
      if (!ultimo) return alSeguir();
      await repo.corregirRifa(rifa.id, '');
      router.push(`/rifas/${encodeURIComponent(rifa.id)}/revision${celular ? '?aviso=correccion' : ''}`);
    } catch (e) {
      setFallo(mensaje(e));
    } finally {
      setEnviando(false);
    }
  };
  const boton = (
    <Boton variante="compra" deshabilitado={!puede} cargando={enviando} aria-describedby="rw-r-sin-pago" onClick={() => void reenviar()}>
      {fallo ? 'Intentar de nuevo' : ultimo ? 'Reenviar a revisión' : 'Guardar y seguir'}
    </Boton>
  );
  const demas = plan.premios.filter((p) => p.id !== premio.id && p.estado === 'aprobado');

  return (
    <>
      <div className="rw-r-cols">
        <div className="rw-c-form">
          {celular ? (
            <div className="rw-co-titular">
              <DibujoPremio premio={premio} className="rw-co-foto rw-co-foto--64" />
              <h2 className="rw-r-titular">{`Papeles ${deEse(premio)}`}</h2>
            </div>
          ) : null}
          {fallo ? (
            <div className="rw-c-tarjeta rw-c-sin-guardar" role="alert">
              <Icono nombre="sin-red" />
              <p>{fallo}</p>
            </div>
          ) : (
            <section className="rw-c-tarjeta rw-r-corregir">
              <h2>
                <Icono nombre="alerta" />
                {celular ? 'Qué corregir' : `Qué corregir ${deEse(premio)}`}
              </h2>
              <p>{observacion ?? 'Revisa los papeles de este premio.'}</p>
              <small>Equipo de Clover{textoObservacion(rifa).fecha ? ` · ${textoObservacion(rifa).fecha}` : ''}</small>
            </section>
          )}
          <CampoForm id="correccion-valor" etiqueta="Valor del premio" error={errorValor} ayuda="Cámbialo solo si no es el del papel.">
            <span className="cl-entrada">
              <span className="cl-entrada__apoyo">$</span>
              <input
                id="correccion-valor"
                inputMode="numeric"
                autoComplete="off"
                value={valor ? agruparMiles(valor) : ''}
                {...describe('correccion-valor', errorValor, true)}
                onChange={(e) => {
                  setErrorValor(null);
                  setValor(leerPesos(e.target.value) ?? 0);
                }}
              />
            </span>
          </CampoForm>
          {tarjetas}
          {celular ? null : <p className="rw-c-pequeno" id="rw-r-sin-pago">{sinPago}</p>}
          <div className="rw-r-acciones rw-solo-escritorio">{boton}</div>
        </div>
        <div className="rw-r-lado">
          {demas.length && !celular ? (
            <section>
              <h2>Sin cambios</h2>
              <ul className="rw-c-tarjeta rw-co-lista">
                {demas.map((p) => (
                  <li key={p.id}>
                    <DibujoPremio premio={p} className="rw-co-mini" />
                    <span className="rw-c-fila__texto">
                      <b>{sinCortar(p.nombre)}</b>
                      <small>Ya quedó, no hay que tocarlo</small>
                    </span>
                    <Icono nombre="check" tamano={20} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
      <div className="rw-p-solo-barra">
        <BarraAccion accion={boton} etiqueta="Enviar la corrección">
          {celular ? <p className="rw-r-nota-barra" id="rw-r-sin-pago">{sinPago}</p> : null}
        </BarraAccion>
      </div>
    </>
  );
}
