'use client';

/**
 * «¿Dónde se vende?»: un municipio, uno o varios departamentos (completos o algunos municipios) o todo el país. Se guarda
 * en `borrador.lugar`. A quién le corresponde autorizarla solo se dice en rifas con autorización: una «Verificada por
 * Clover» no nombra autoridades.
 * Estados: `vacio`, `error`, `municipio`, `departamento`, `municipios`, `buscar`, `departamentos`, `paises`.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { quienAutoriza, quienesCompran, type Departamento, type LugarVenta, type Municipio } from '@clover/datos-rifadores';
import { Icono, Segmentado } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { AsistentePasos, useAvisoBreve } from './asistente-pasos';
import { sinCortar } from './comun';
import { useAsistente } from './contexto';
import { Trazo } from './iconos-tanda2';
import { DialogoDepartamentos, DialogoMunicipio, DialogoPaises, textoDepartamentos } from './lugar-dialogos';
import { Enlace, ErrorTexto } from './piezas';

type Opcion = LugarVenta['tipo'];
type Lugares = NonNullable<LugarVenta['lugares']>;
type Capa = 'municipio' | 'agregar' | 'departamentos' | 'paises' | null;

/** Lo que se está eligiendo. Pasa a `borrador.lugar` cuando está completo. */
interface Eleccion {
  opcion: Opcion | null;
  municipio: Municipio | null;
  departamentos: Lugares;
  /** `null`: el departamento completo. */
  municipios: Municipio[] | null;
}

const aMunicipio = (x: Lugares[number]): Municipio => ({ codigo: x.codigo, nombre: x.nombre, departamentoCodigo: x.codigo.slice(0, 2), departamento: x.departamento });
const aLugar = (m: Municipio): Lugares[number] => ({ codigo: m.codigo, nombre: m.nombre, departamento: m.departamento });

export function eleccionDe(l: LugarVenta | undefined): Eleccion {
  const base: Eleccion = { opcion: l?.tipo ?? null, municipio: null, departamentos: [], municipios: null };
  const lugares = l?.lugares ?? [];
  const primero = lugares[0];
  if (!l || !primero || l.tipo === 'pais') return base;
  if (l.tipo === 'departamento') return { ...base, departamentos: lugares };
  if (lugares.length === 1) return { ...base, municipio: aMunicipio(primero) };
  return { ...base, opcion: 'departamento', departamentos: [{ codigo: primero.codigo.slice(0, 2), nombre: primero.departamento, departamento: primero.departamento }], municipios: lugares.map(aMunicipio) };
}

/** El lugar listo para guardar, o qué falta elegir. */
export function lugarDe(e: Eleccion): { lugar: LugarVenta } | { falta: 'opcion' | 'municipio' | 'departamento' | 'municipios' } {
  const de = (tipo: Opcion, lugares: Lugares): { lugar: LugarVenta } => ({ lugar: { tipo, codigos: lugares.map((x) => x.codigo), lugares } });
  if (!e.opcion) return { falta: 'opcion' };
  if (e.opcion === 'pais') return { lugar: { tipo: 'pais', codigos: [] } };
  if (e.opcion === 'municipio') return e.municipio ? de('municipio', [aLugar(e.municipio)]) : { falta: 'municipio' };
  if (!e.departamentos.length) return { falta: 'departamento' };
  if (!e.municipios) return de('departamento', e.departamentos);
  return e.municipios.length ? de('municipio', e.municipios.map(aLugar)) : { falta: 'municipios' };
}

const FALTA = {
  opcion: 'Elige dónde se vende tu rifa.',
  municipio: 'Sin el municipio no podemos seguir.',
  departamento: 'Sin el departamento no podemos seguir.',
  municipios: 'Agrega al menos un municipio.',
} as const;

const MEDELLIN: Municipio = { codigo: '05001', nombre: 'Medellín', departamentoCodigo: '05', departamento: 'Antioquia' };
const ANTIOQUIA: Lugares = [{ codigo: '05', nombre: 'Antioquia', departamento: 'Antioquia' }];
const VACIA: Eleccion = { opcion: null, municipio: null, departamentos: [], municipios: null };
const ESCENAS: Readonly<Record<string, Eleccion>> = {
  vacio: VACIA,
  error: { ...VACIA, opcion: 'municipio' },
  municipio: { ...VACIA, opcion: 'municipio', municipio: MEDELLIN },
  buscar: { ...VACIA, opcion: 'municipio', municipio: MEDELLIN },
  departamento: { ...VACIA, opcion: 'departamento', departamentos: ANTIOQUIA },
  departamentos: { ...VACIA, opcion: 'departamento', departamentos: ANTIOQUIA },
  municipios: {
    ...VACIA,
    opcion: 'departamento',
    departamentos: ANTIOQUIA,
    municipios: [MEDELLIN, { ...MEDELLIN, codigo: '05266', nombre: 'Envigado' }, { ...MEDELLIN, codigo: '05360', nombre: 'Itagüí' }],
  },
};
const CAPAS: Readonly<Record<string, Capa>> = { buscar: 'municipio', departamentos: 'departamentos', paises: 'paises' };

function Tarjeta({ icono, titulo, detalle, elegida, mal, alElegir, children }: { icono: ReactNode; titulo: string; detalle: string; elegida: boolean; mal?: boolean; alElegir: (conRaton: boolean) => void; children?: ReactNode }) {
  return (
    <div className={`rw-lu-opcion${elegida ? ' is-elegida' : ''}${mal ? ' is-mal' : ''}`}>
      <label>
        <span className="cl-icono-caja">{icono}</span>
        <span className="rw-c-fila__texto">
          <b>{titulo}</b>
          <small>{detalle}</small>
        </span>
        <input type="radio" className="rw-radio" name="lugar" checked={elegida} onChange={(e) => alElegir((e.nativeEvent as MouseEvent).detail > 0)} />
      </label>
      {elegida ? children : null}
    </div>
  );
}

export function R8Donde() {
  const a = useAsistente();
  const repo = useRepositorio();
  const celular = useCelular();
  const variante = useVariante();
  const { borrador: b, reglas } = a;
  const [local, setLocal] = useState<Eleccion | null>(() => ESCENAS[variante] ?? null);
  const [capa, setCapa] = useState<Capa>(CAPAS[variante] ?? null);
  const [intento, setIntento] = useState(variante === 'error');
  const [aviso, avisar] = useAvisoBreve();
  const deptos = useDatos((r) => r.listarDepartamentos(), []);
  const conAutoridad = !!reglas && !reglas.porcentajes.sinPagoPrevio;

  const e = local ?? eleccionDe(b.lugar);
  const listo = lugarDe(e);
  const falta = 'falta' in listo ? listo.falta : null;

  const poner = (n: Eleccion) => {
    setLocal(n);
    setIntento(false);
    const r = lugarDe(n);
    a.cambiar(({ lugar: _antes, ...x }) => ('lugar' in r ? { ...x, lugar: r.lugar } : x));
  };

  const sembrada = useRef(false);
  useEffect(() => {
    if (sembrada.current || a.estado !== 'listo') return;
    sembrada.current = true;
    const escena = ESCENAS[variante];
    if (escena) {
      const r = lugarDe(escena);
      a.cambiar(({ lugar: _antes, ...x }) => ('lugar' in r ? { ...x, lugar: r.lugar } : x));
    }
  }, [variante, a]);

  const elegir = (opcion: Opcion, conRaton: boolean) => {
    poner({ ...e, opcion });
    if (!conRaton) return;
    if (opcion === 'municipio' && !e.municipio) setCapa('municipio');
    if (opcion === 'departamento' && !e.departamentos.length) setCapa('departamentos');
  };

  const catalogo = deptos.estado === 'listo' ? deptos.datos : [];
  const suyos = catalogo.filter((d) => e.departamentos.some((x) => x.codigo === d.codigo));
  const uno: Departamento | undefined = e.departamentos.length === 1 ? (suyos[0] ?? { codigo: e.departamentos[0]?.codigo ?? '', nombre: e.departamentos[0]?.nombre ?? '', municipios: 0 }) : undefined;
  const detalleDepto = !e.departamentos.length ? null : e.municipios && uno?.municipios ? `${e.municipios.length} de ${uno.municipios} municipios` : suyos.length ? textoDepartamentos(suyos) : null;
  const error = intento && falta ? FALTA[falta] : null;

  return (
    <AsistentePasos
      paso={3}
      titulo="¿Dónde se vende?"
      apoyo={celular ? 'Solo la compran quienes estén en ese lugar. Después de publicarla no se cambia.' : 'Solo la compran quienes están en ese lugar. Después de publicarla no se cambia.'}
      validar={() => {
        if (!falta) return true;
        setIntento(true);
        return false;
      }}
      etiquetaLateral="Quién la puede comprar"
      lateral={
        <>
          {'lugar' in listo ? (
            <section className="rw-c-menta rw-lu-quienes" aria-live="polite">
              <p>La podrán comprar</p>
              <h2>{sinCortar(quienesCompran(listo.lugar))}</h2>
              {conAutoridad ? <p className="rw-lu-autoriza">Le corresponde autorizarla a {quienAutoriza(listo.lugar)}.</p> : null}
            </section>
          ) : null}
          <p className="rw-c-pequeno rw-lu-nota">Clover confirma la ubicación de cada persona al pagar. Quien esté por fuera puede ver tu rifa, pero no comprarla.</p>
        </>
      }
      capas={
        <>
          {capa === 'municipio' ? (
            <DialogoMunicipio
              elegidos={e.municipio ? [e.municipio] : []}
              {...(variante === 'buscar' ? { buscar: 'San Pedro' } : {})}
              alCerrar={() => setCapa(null)}
              alElegir={([m]) => {
                if (m) poner({ ...e, opcion: 'municipio', municipio: m });
                setCapa(null);
              }}
            />
          ) : capa === 'agregar' && uno ? (
            <DialogoMunicipio
              varios
              departamento={uno}
              elegidos={e.municipios ?? []}
              alCerrar={() => setCapa(null)}
              alElegir={(lista) => {
                poner({ ...e, municipios: lista });
                setCapa(null);
              }}
            />
          ) : capa === 'departamentos' ? (
            <DialogoDepartamentos
              elegidos={e.departamentos.map((d) => d.codigo)}
              conAutoridad={conAutoridad}
              alCerrar={() => setCapa(null)}
              alElegir={(lista) => {
                const mismo = lista.length === 1 && lista[0]?.codigo === uno?.codigo;
                poner({ ...e, opcion: 'departamento', departamentos: lista.map((d) => ({ codigo: d.codigo, nombre: d.nombre, departamento: d.nombre })), municipios: mismo ? e.municipios : null });
                setCapa(null);
              }}
            />
          ) : capa === 'paises' ? (
            <DialogoPaises
              alCerrar={() => setCapa(null)}
              // La API todavía no guarda este pedido: con ella solo se explica.
              {...(repo.origen === 'ejemplo'
                ? {
                    alAvisar: () => {
                      setCapa(null);
                      avisar('Listo. Te avisamos cuando se pueda.');
                    },
                  }
                : {})}
            />
          ) : null}
          {aviso}
        </>
      }
    >
      <div role="radiogroup" aria-label="Dónde se vende" className="rw-lu-opciones" {...(error ? { 'aria-describedby': 'r8-lugar-error' } : {})}>
        <Tarjeta icono={<Icono nombre="ubicacion" />} titulo="Un municipio" detalle="Por ejemplo, solo Medellín" elegida={e.opcion === 'municipio'} mal={!!error && falta === 'municipio'} alElegir={(r) => elegir('municipio', r)}>
          <div className="rw-lu-dentro">
            <div className="rw-c-fila__texto">
              {e.municipio ? (
                <>
                  <b>{e.municipio.nombre}</b>
                  <small>{e.municipio.departamento}</small>
                </>
              ) : (
                <span className="rw-lu-vacio">Elige el municipio</span>
              )}
            </div>
            <Enlace onClick={() => setCapa('municipio')} etiqueta={e.municipio ? 'Cambiar el municipio' : 'Elegir el municipio'}>
              {e.municipio ? 'Cambiar' : 'Elegir'}
            </Enlace>
          </div>
          {falta === 'municipio' ? <ErrorTexto id="r8-lugar-error">{error}</ErrorTexto> : null}
        </Tarjeta>
        <Tarjeta icono={<Trazo nombre="mapa" />} titulo="Por departamento" detalle="Uno, varios o algunos municipios" elegida={e.opcion === 'departamento'} mal={!!error && (falta === 'departamento' || falta === 'municipios')} alElegir={(r) => elegir('departamento', r)}>
          <div className="rw-lu-dentro">
            <div className="rw-c-fila__texto">
              {e.departamentos.length ? (
                <>
                  <b>{e.departamentos.map((d) => d.nombre).join(', ')}</b>
                  {detalleDepto ? <small>{detalleDepto}</small> : null}
                </>
              ) : (
                <span className="rw-lu-vacio">Elige el departamento</span>
              )}
            </div>
            <Enlace onClick={() => setCapa('departamentos')} etiqueta={e.departamentos.length ? 'Cambiar el departamento' : 'Elegir el departamento'}>
              {e.departamentos.length ? 'Cambiar' : 'Elegir'}
            </Enlace>
          </div>
          {uno && uno.municipios !== 1 ? (
            <>
              <Segmentado
                className="rw-lu-segmentado"
                etiqueta="Qué parte del departamento"
                activa={e.municipios ? 'algunos' : 'todo'}
                alCambiar={(c) => poner({ ...e, municipios: c === 'todo' ? null : (e.municipios ?? []) })}
                opciones={[
                  { clave: 'todo', etiqueta: 'Todo' },
                  { clave: 'algunos', etiqueta: 'Elegir municipios' },
                ]}
              />
              {e.municipios ? (
                <ul className="rw-lu-fichas" aria-label="Municipios elegidos">
                  {e.municipios.map((m) => (
                    <li key={m.codigo}>
                      <button type="button" className="rw-lu-ficha" aria-label={`Quitar ${m.nombre}`} onClick={() => poner({ ...e, municipios: (e.municipios ?? []).filter((x) => x.codigo !== m.codigo) })}>
                        {m.nombre}
                        <Icono nombre="cerrar" tamano={16} />
                      </button>
                    </li>
                  ))}
                  <li>
                    <button type="button" className="rw-lu-ficha rw-lu-ficha--mas" onClick={() => setCapa('agregar')}>
                      <Icono nombre="mas" tamano={16} />
                      Agregar
                    </button>
                  </li>
                </ul>
              ) : null}
            </>
          ) : null}
          {falta === 'departamento' || falta === 'municipios' ? <ErrorTexto id="r8-lugar-error">{error}</ErrorTexto> : null}
        </Tarjeta>
        <Tarjeta icono={<Trazo nombre="bandera" />} titulo="Todo el país" detalle="Cualquier persona en Colombia" elegida={e.opcion === 'pais'} alElegir={(r) => elegir('pais', r)} />
      </div>
      <button type="button" className="rw-lu-opcion rw-lu-internacional" onClick={() => setCapa('paises')}>
        <span className="cl-icono-caja">
          <Trazo nombre="globo" />
        </span>
        <span className="rw-c-fila__texto">
          <b>Internacional</b>
          <small>Todavía no se puede. Ver por qué</small>
        </span>
        <Icono nombre="adelante" tamano={20} />
      </button>
      {falta === 'opcion' ? <ErrorTexto id="r8-lugar-error">{error}</ErrorTexto> : null}
    </AsistentePasos>
  );
}
