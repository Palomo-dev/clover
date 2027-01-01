'use client';

/** «Lo que te gusta» y «Intereses» en celular, como la app. */
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { parteNivelGusto, textoNivelGusto, unirNombres, type AjusteGusto, type Categoria, type DetalleGusto, type Gusto, type Gustos } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Icono } from '@/locales';
import { mensajeError } from '../cuenta2026/regalo-piezas';
import { avisar } from '../f3/comunes';
import { DibujoGusto, RejillaIntereses, dibujoDeGusto, elegidos } from '../f3/intereses';
import { useExigirSesion } from '../f3/sesion';
import { Aparte, AvisoLinea, Boton, BotonCabecera, Centrado, Confirma, Enlace, Esperando, Fila, FilaInterruptor, FilaRadio, Grupo, Hoja, MarcoApp, NoCargo, Nota, Seccion, Tarjeta, TituloGrande } from './piezas';

const RUTA = '/perfil/intereses';
const ELEGIR = `${RUTA}?elegir=si`;
/** Ancho de la barra por nivel, de 0 a 4. */
const BARRA = [0, 18, 38, 64, 92];

/* ---------- Elegir a mano ---------- */

/** La rejilla con su bandeja: cuántas lleva y «Guardar». */
export function DockIntereses({ cuantas, detalle, children }: { cuantas: number; detalle: string; children: ReactNode }) {
  return (
    <div className="cc-dock__fila">
      <p className="cc-dock__total" aria-live="polite">
        <b>{cuantas === 0 ? 'Ninguno todavía' : elegidos(cuantas)}</b>
        <small>{cuantas === 0 ? 'Elige al menos uno' : detalle}</small>
      </p>
      {children}
    </div>
  );
}

const mismas = (a: Categoria[], b: Categoria[]) => a.length === b.length && a.every((c) => b.includes(c));

function ElegirIntereses() {
  const repo = useRepositorio();
  const router = useRouter();
  const { comprador, refrescar } = useSesion();
  const iniciales = comprador?.intereses ?? [];
  const [editadas, setEditadas] = useState<Categoria[] | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const valor = editadas ?? iniciales;
  const cambiado = !mismas(valor, iniciales);

  const guardar = async () => {
    setSaliendo(false);
    if (valor.length === 0) return;
    setGuardando(true);
    setFallo(false);
    try {
      await repo.guardarIntereses(valor);
      await refrescar();
      avisar('Guardamos tus intereses.');
      router.push(RUTA);
    } catch {
      setFallo(true);
      setGuardando(false);
    }
  };

  return (
    <MarcoApp
      titulo="Intereses"
      atras={cambiado ? () => setSaliendo(true) : RUTA}
      className="cc-pagina--junta"
      dock={
        <DockIntereses cuantas={valor.length} detalle="Ordenan lo que ves">
          <Boton deshabilitado={valor.length === 0 || !cambiado} cargando={guardando} alTocar={() => void guardar()}>
            Guardar
          </Boton>
        </DockIntereses>
      }
    >
      <p className="cc-cuerpo cc-suave">Elige las categorías de premios que quieres ver primero.</p>
      <RejillaIntereses
        clase="cc-intereses"
        valor={valor}
        deshabilitada={guardando}
        alCambiar={(v) => {
          setFallo(false);
          setEditadas(v);
        }}
      />
      {fallo && <AvisoLinea tono="alerta" icono="alerta">No pudimos guardar tus intereses. Revisa tu conexión e inténtalo de nuevo.</AvisoLinea>}
      <p className="cc-pie cc-suave">Solo usamos tus intereses para ordenar lo que ves.</p>
      {saliendo && (
        <Confirma
          titulo="¿Salir sin guardar?"
          texto="Tus cambios en intereses se pierden."
          alCerrar={() => setSaliendo(false)}
          confirmar={{ texto: 'Guardar', alTocar: () => void guardar() }}
          cancelar={{ texto: 'Salir sin guardar', alTocar: () => router.push(RUTA) }}
        />
      )}
    </MarcoApp>
  );
}

/* ---------- Lo que te gusta ---------- */

function HojaAjustar({ gusto, alCerrar, alGuardar }: { gusto: Gusto; alCerrar: () => void; alGuardar: (a: AjusteGusto) => Promise<unknown> }) {
  const [valor, setValor] = useState<AjusteGusto>(gusto.ajuste);
  const [ocupado, setOcupado] = useState(false);
  const opciones: [AjusteGusto, string][] = [
    ['mas', 'Mostrarme más'],
    ['normal', 'Así está bien'],
    ['menos', 'Mostrarme menos'],
    ['nunca', `No mostrarme ${gusto.nombre.toLowerCase()}`],
  ];
  return (
    <Hoja
      titulo={gusto.nombre}
      alCerrar={alCerrar}
      acciones={
        <Boton
          cargando={ocupado}
          alTocar={() => {
            setOcupado(true);
            void alGuardar(valor).finally(() => setOcupado(false));
          }}
        >
          Guardar
        </Boton>
      }
    >
      <div className="cc-gusto-motivo">
        <DibujoGusto nombre={gusto.nombre} tamano={56} />
        <p className="cc-pie cc-suave">{gusto.elegida && /^Lo elegiste/.test(gusto.motivo) ? `${gusto.motivo}.` : `Lo aprendimos por esto: ${gusto.motivo.charAt(0).toLowerCase()}${gusto.motivo.slice(1)}.`}</p>
      </div>
      <div className="cc-lisa" role="radiogroup" aria-label={`Qué hacer con ${gusto.nombre}`}>
        {opciones.map(([id, texto]) => (
          <FilaRadio key={id} texto={texto} elegida={valor === id} alTocar={() => setValor(id)} />
        ))}
      </div>
    </Hoja>
  );
}

/** El ícono sale de lo que dice la frase: el servidor puede cambiar cuáles y cuántas manda. */
const DE_QUE: [RegExp, NombreIcono][] = [
  [/no me interesa/i, 'cerrar'],
  [/mensaje/i, 'mensajes'],
  [/ubicaci|ciudad/i, 'ubicacion'],
  [/documento/i, 'documento'],
  [/pagas|gastas/i, 'tarjeta'],
  [/video|ves/i, 'reproducir'],
  [/guardas/i, 'guardar'],
  [/pregunt/i, 'preguntar'],
  [/rifa/i, 'boleto'],
  [/elig/i, 'ajustes'],
];
export const iconoDeFrase = (frase: string): NombreIcono => DE_QUE.find(([re]) => re.test(frase))?.[1] ?? 'info';

function HojaQue({ gustos, alCerrar }: { gustos: Gustos; alCerrar: () => void }) {
  const filas = (textos: string[], si: boolean) => (
    <div className="cc-lisa">
      {textos.map((x) => (
        <Fila key={x} icono={iconoDeFrase(x)} titulo={x} derecha={<Icono nombre={si ? 'check' : 'cerrar'} tam={20} {...(si ? { className: 'cc-si' } : {})} />} />
      ))}
    </div>
  );
  return (
    <Hoja titulo="Qué usamos y qué no" alCerrar={alCerrar} className="cc-hoja--junta" acciones={<Boton alTocar={alCerrar}>Entendido</Boton>}>
      {filas(gustos.usamos, true)}
      <h3 className="cc-h3">Nunca</h3>
      {filas(gustos.noUsamos, false)}
      <Aparte>Lo de hace 90 días casi no cuenta. No le vendemos esto a nadie.</Aparte>
    </Hoja>
  );
}

/** «Moto deportiva», «Yamaha»: lo aprendido, cada uno con su X para quitarlo. */
function Fichas({ detalles, ocupado, alQuitar, etiqueta }: { detalles: DetalleGusto[]; ocupado: boolean; alQuitar: (d: DetalleGusto) => void; etiqueta: string }) {
  return (
    <ul className="cc-fichas" aria-label={etiqueta}>
      {detalles.map((d) => (
        <li key={`${d.tipo}:${d.codigo}`}>
          <span>{d.nombre}</span>
          <button type="button" aria-label={`Quitar ${d.nombre}`} disabled={ocupado} onClick={() => alQuitar(d)}>
            <Icono nombre="cerrar" tam={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}

const MOSTRAR = [
  { clave: 'cierranPronto', titulo: 'Rifas que cierran pronto', apoyo: 'Solo de lo que te gusta' },
  { clave: 'nuevas', titulo: 'Rifas nuevas', apoyo: 'Para que también se conozcan' },
  { clave: 'distinto', titulo: 'Algo distinto', apoyo: '1 de cada 10, por si te sorprende' },
] as const;

function FilaGusto({ gusto, ocupado, alTocar, alQuitar }: { gusto: Gusto; ocupado: boolean; alTocar: () => void; alQuitar: (d: DetalleGusto) => void }) {
  const nivel = textoNivelGusto(gusto.nivel);
  return (
    <div className="cc-gusto">
      <button type="button" onClick={alTocar} aria-haspopup="dialog" aria-label={`${gusto.nombre}, ${nivel}. ${gusto.motivo}`}>
        <DibujoGusto nombre={gusto.nombre} tamano={36} />
        <span className="cc-gusto__texto">
          <span className="cc-gusto__arriba">
            <b>{gusto.nombre}</b>
            <em>{nivel}</em>
          </span>
          <span className="cc-gusto__barra">
            <span style={{ width: `${BARRA[parteNivelGusto(gusto.nivel)] ?? 0}%` }} />
          </span>
          <small>{gusto.motivo}</small>
        </span>
        <Icono nombre="adelante" tam={20} />
      </button>
      {gusto.detalles?.length ? <Fichas detalles={gusto.detalles} ocupado={ocupado} alQuitar={alQuitar} etiqueta={`Lo que más ves de ${gusto.nombre}`} /> : null}
    </div>
  );
}

function Contenido({ gustos, poner }: { gustos: Gustos; poner: (g: Gustos) => void }) {
  const repo = useRepositorio();
  const [capa, setCapa] = useState<'que' | 'pausar' | 'borrar' | null>(null);
  const [ajustando, setAjustando] = useState<Gusto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cerrar = () => setCapa(null);
  const elegidas = gustos.categorias.filter((g) => g.elegida).map((g) => g.nombre);

  /** Cambia algo y pinta lo que contesta el servidor. */
  const cambiar = async (accion: () => Promise<Gustos>, listo?: string) => {
    setOcupado(true);
    try {
      poner(await accion());
      if (listo) avisar(listo);
    } catch (e) {
      avisar(mensajeError(e, 'No pudimos guardar el cambio. Intenta otra vez.'), 'error');
    } finally {
      setOcupado(false);
    }
  };
  const quitar = (d: DetalleGusto) => void cambiar(() => repo.quitarDetalleGusto(d.tipo, d.codigo), `Quitamos ${d.nombre}.`);

  const capas = (
    <>
      {ajustando && (
        <HojaAjustar
          gusto={ajustando}
          alCerrar={() => setAjustando(null)}
          alGuardar={async (ajuste) => {
            await cambiar(() => repo.ajustarGusto(ajustando.codigo, { ajuste }), 'Listo. Lo notas desde el próximo video.');
            // Con error también se cierra: el aviso dice qué pasó y queda a la vista.
            setAjustando(null);
          }}
        />
      )}
      {capa === 'que' && <HojaQue gustos={gustos} alCerrar={cerrar} />}
      {capa === 'pausar' && (
        <Confirma
          titulo="¿Dejar de aprender?"
          texto={`${elegidas.length ? `Te mostramos solo lo que elegiste: ${unirNombres(elegidas)}.` : 'Te mostramos las rifas por tu ciudad y por fecha de sorteo.'} Lo aprendido se guarda por si vuelves.`}
          alCerrar={cerrar}
          confirmar={{
            texto: 'Dejar de aprender',
            alTocar: () => {
              cerrar();
              void cambiar(() => repo.guardarGustos({ aprender: false }));
            },
          }}
          cancelar={{ texto: 'Seguir igual' }}
        />
      )}
      {capa === 'borrar' && (
        <Confirma
          titulo="¿Borrar lo aprendido?"
          texto="Empezamos de cero con lo que elegiste. Tus boletos, guardados y mensajes no cambian. No se puede deshacer."
          alCerrar={cerrar}
          confirmar={{
            texto: 'Borrar',
            peligro: true,
            alTocar: () => {
              cerrar();
              void cambiar(() => repo.borrarGustos(), 'Borramos lo aprendido.');
            },
          }}
          cancelar={{ texto: 'Cancelar' }}
        />
      )}
    </>
  );

  if (gustos.aprender && gustos.categorias.length === 0)
    return (
      <MarcoApp atras="/perfil" centrada>
        <Centrado
          icono="ojo"
          titulo="Empezamos de cero"
          texto="Ve algunos videos y guarda lo que te guste. En unos minutos te mostramos cosas más tuyas."
          acciones={[
            { texto: 'Ir a Descubrir', href: '/descubrir' },
            { texto: 'Elegir mis gustos', href: ELEGIR },
          ]}
        />
        {capas}
      </MarcoApp>
    );

  const aprender = (
    <Tarjeta className="cc-tarjeta--filas">
      <FilaInterruptor
        titulo="Aprender de lo que hago"
        detalle={gustos.aprender ? 'Si lo apagas, usamos solo lo que tú elijas' : 'Está apagado'}
        activo={gustos.aprender}
        deshabilitado={ocupado}
        alCambiar={(si) => (si ? void cambiar(() => repo.guardarGustos({ aprender: true })) : setCapa('pausar'))}
      />
    </Tarjeta>
  );

  return (
    <MarcoApp atras="/perfil" acciones={<BotonCabecera icono="info" etiqueta="Qué usamos y qué no" alTocar={() => setCapa('que')} />}>
      <TituloGrande detalle={gustos.aprender ? 'Según lo que haces en Clover. Toca una para cambiarla.' : 'Solo lo que tú elegiste.'}>Lo que te gusta</TituloGrande>
      {gustos.aprender ? (
        <>
          <div className="cc-con-enlace">
            <Grupo etiqueta="Tus gustos">
              {gustos.categorias.map((g) => (
                <FilaGusto key={g.codigo} gusto={g} ocupado={ocupado} alTocar={() => setAjustando(g)} alQuitar={quitar} />
              ))}
            </Grupo>
            <Enlace href={ELEGIR}>Agregar otra</Enlace>
          </div>
          {gustos.temas?.length ? (
            <div className="cc-gustos__para">
              <Seccion titulo="Para qué te gustan" detalle="Por lo que se dice en los videos que ves. Toca la X para quitar uno.">
                <Fichas detalles={gustos.temas} ocupado={ocupado} alQuitar={quitar} etiqueta="Para qué te gustan" />
              </Seccion>
            </div>
          ) : null}
          {gustos.contenidos?.length ? (
            <Seccion titulo="Videos que más ves">
              <Fichas detalles={gustos.contenidos} ocupado={ocupado} alQuitar={quitar} etiqueta="Videos que más ves" />
            </Seccion>
          ) : null}
          {aprender}
          <Seccion titulo="Qué más te mostramos">
            <Tarjeta className="cc-tarjeta--filas">
              {MOSTRAR.map((m) => (
                <FilaInterruptor key={m.clave} titulo={m.titulo} detalle={m.apoyo} activo={gustos.mostrar[m.clave]} deshabilitado={ocupado} alCambiar={(si) => void cambiar(() => repo.guardarGustos({ [m.clave]: si }))} />
              ))}
            </Tarjeta>
          </Seccion>
          {gustos.mostramosMenos?.length ? (
            <Seccion titulo="Te mostramos menos">
              <Grupo>
                {gustos.mostramosMenos.map((x) => (
                  <Fila key={x} icono="ojo-tachado" titulo={x} />
                ))}
              </Grupo>
              <Aparte>Siguen saliendo, más abajo. Se quita al borrar lo aprendido.</Aparte>
            </Seccion>
          ) : null}
        </>
      ) : (
        <>
          <div className="cc-con-enlace">
            {elegidas.length ? (
              <ul className="cc-gustos-elegidos">
                {elegidas.map((n) => (
                  <li key={n}>
                    {dibujoDeGusto(n) && <DibujoGusto nombre={n} tamano={24} />}
                    {n}
                  </li>
                ))}
              </ul>
            ) : (
              <Aparte>Todavía no eliges ninguna.</Aparte>
            )}
            <Enlace href={ELEGIR}>Editar</Enlace>
          </div>
          {aprender}
          <Nota icono="info">Las rifas salen por lo que elegiste, por tu ciudad y por fecha de sorteo.</Nota>
        </>
      )}
      <Grupo>
        <Fila icono="rifas" titulo="Ver las rifas para mí" href="/rifas/para-ti" />
        <Fila icono="ojo" titulo="Qué usamos y qué no" alTocar={() => setCapa('que')} hoja />
        {gustos.hayAprendido && <Fila icono="eliminar" titulo="Borrar lo aprendido" alTocar={() => setCapa('borrar')} hoja />}
      </Grupo>
      {capas}
    </MarcoApp>
  );
}

function LoQueLeGusta() {
  const demo = useDemo();
  const { comprador } = useExigirSesion();
  const c = useConsulta((r) => r.gustos(), [comprador?.id], { activa: Boolean(comprador) });
  if (c.estado === 'error')
    return (
      <MarcoApp atras="/perfil" centrada>
        <NoCargo nivel={1} titulo="No pudimos cargar tus gustos" alReintentar={c.recargar} />
      </MarcoApp>
    );
  if (c.estado !== 'listo')
    return (
      <MarcoApp atras="/perfil">
        <TituloGrande detalle="Según lo que haces en Clover.">Lo que te gusta</TituloGrande>
        <Esperando etiqueta="Cargando tus gustos" altos={[340, 90, 200]} />
      </MarcoApp>
    );
  return <Contenido gustos={demo === 'vacio' ? { ...c.datos, categorias: [], hayAprendido: false } : c.datos} poner={c.poner} />;
}

export function GustosCelular() {
  const { comprador } = useSesion();
  return useSearchParams().get('elegir') === 'si' && comprador ? <ElegirIntereses /> : <LoQueLeGusta />;
}
