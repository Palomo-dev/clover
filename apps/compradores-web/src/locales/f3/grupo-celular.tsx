'use client';

/** Grupos en celular, igual que la app: miembros, rifas compartidas, invitar y crear. */
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import type { Grupo as DatosGrupo, PerfilComprador, Rifa } from '@clover/datos-compradores';
import { AreaTexto, Buscador, Campo, Entrada } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { Esqueleto, Icono, Responsable } from '@/locales';
import { compartir, Confirmar, copiar, FotoMini, miembrosDe, Modal, puedeCompartir, type OpcionMenu } from './comunes';
import { Avatar, AvatarGrupo, Circulo, EnlaceCorto, Fila, FilaInterruptor, Grupo, HojaOpciones, Menu, Nota, PieFijo, Seccion, useVolver, Vacio } from './celular';
import { ReglasComunidad } from './mensajes-celular';
import { Recorte } from './perfil-celular';
import { FranjaRifa, lineaRifa } from './uno-a-uno';

type Miembro = DatosGrupo['miembros'][number];
const A_LA_VISTA = 6;

/** La cabecera de una pantalla del grupo: volver y el mismo menú del chat. */
function Cabecera({ respaldo, titulo, nombre, opciones }: { respaldo: string; titulo?: string; nombre: string; opciones: OpcionMenu[] }) {
  const volver = useVolver(respaldo);
  return (
    <div className="cs-cabecera cs-cabecera--pegada">
      <Circulo icono="atras" etiqueta="Volver" alTocar={volver} />
      {titulo ? <h1>{titulo}</h1> : <span className="cs-hueco" />}
      <Menu titulo={nombre} opciones={opciones} />
    </div>
  );
}

export interface PropsMiembros {
  conv: { id: string; nombre: string };
  grupo: DatosGrupo | undefined;
  rifas: Record<string, Rifa>;
  lista: Miembro[];
  /** El total: la bandeja lo sabe aunque el grupo traiga solo una parte. */
  total: number;
  yo: string | undefined;
  miFoto: string | null;
  fuera: boolean;
  quierenEntrar: ReactNode;
  opcionesGrupo: OpcionMenu[];
  opcionesDe: (m: Miembro, bloquear: () => void) => OpcionMenu[];
  alInvitar: () => void;
  alBloquear: (m: Miembro) => void;
}

/** Quiénes están en el grupo y qué rifas se han compartido. */
export function MiembrosCelular({ conv, grupo, rifas, lista, total, yo, miFoto, fuera, quierenEntrar, opcionesGrupo, opcionesDe, alInvitar, alBloquear }: PropsMiembros) {
  const [buscando, setBuscando] = useState(false);
  const [todos, setTodos] = useState(false);
  const [busca, setBusca] = useState('');
  const [elegido, setElegido] = useState<Miembro | null>(null);
  const [bloquear, setBloquear] = useState<Miembro | null>(null);
  // Solo suma «Amigos»: si no carga, la lista sale igual.
  const amigos = useConsulta((r) => r.amigos().then((l) => l.map((p) => p.id), () => [] as string[]), []);
  const q = busca.trim().toLowerCase();
  const encontrados = lista.filter((m) => !q || m.alias.toLowerCase().includes(q));
  const visibles = buscando || todos ? encontrados : encontrados.slice(0, A_LA_VISTA);
  const compartidas = (grupo?.rifas ?? []).flatMap((id) => rifas[id] ?? []);
  const nombre = grupo?.nombre ?? conv.nombre;
  return (
    <section className="cw-m-chat cs-area cs-pantalla" aria-label="Miembros del grupo">
      <Cabecera respaldo={`/mensajes/${conv.id}`} nombre={nombre} opciones={opcionesGrupo} />
      <div className="cs-grupo-portada">
        <AvatarGrupo nombre={nombre} foto={grupo?.foto} tam={96} />
        <div>
          <h1>{nombre}</h1>
          {grupo?.descripcion && <p className="cs-nota">{grupo.descripcion}</p>}
        </div>
        {grupo?.fotoEnRevision && <p className="cs-nota">{grupo.fotoEnRevision}</p>}
        {!fuera && (
          <button type="button" className="cl-btn cs-bloque" onClick={alInvitar}>
            <Icono nombre="seguir" tam={20} />
            Invitar
          </button>
        )}
      </div>
      {quierenEntrar}
      <Seccion
        titulo={miembrosDe(total)}
        accion={
          lista.length > A_LA_VISTA
            ? {
                texto: buscando ? 'Cerrar' : 'Buscar',
                alTocar: () => {
                  setBuscando(!buscando);
                  setBusca('');
                },
              }
            : undefined
        }
      >
        {buscando && <Buscador valor={busca} alCambiar={setBusca} etiqueta="Busca un miembro" />}
        {!grupo ? (
          <Esqueleto alto={200} />
        ) : visibles.length === 0 ? (
          <Vacio icono="buscar" titulo="No encontramos a nadie" texto={`Ningún miembro tiene “${busca.trim()}” en su alias.`} />
        ) : (
          <Grupo>
            {visibles.map((m) => {
              const esYo = m.id === yo;
              return (
                <Fila
                  key={m.id}
                  izquierda={<Avatar nombre={m.alias} foto={esYo ? miFoto : (m.foto ?? null)} />}
                  titulo={esYo ? `${m.alias} (tú)` : m.alias}
                  detalle={m.admin ? 'Administra el grupo' : amigos.datos?.includes(m.id) ? 'Amigos' : undefined}
                  alTocar={esYo ? undefined : () => setElegido(m)}
                />
              );
            })}
          </Grupo>
        )}
        {!buscando && !todos && lista.length > A_LA_VISTA && <EnlaceCorto alTocar={() => setTodos(true)}>{`Ver los ${lista.length} miembros`}</EnlaceCorto>}
      </Seccion>
      {compartidas.length > 0 && (
        <Seccion titulo="Rifas compartidas" accion={compartidas.length > 3 ? { texto: 'Ver todas', href: `/mensajes/${conv.id}?ver=rifas` } : undefined}>
          <Grupo>
            {compartidas.slice(0, 3).map((r) => {
              const quien = grupo?.compartidasPor?.[r.id];
              return <Fila key={r.id} izquierda={<FotoMini rifa={r} tam={56} />} titulo={r.nombre} detalle={quien ? `La compartió ${quien}` : lineaRifa(r)} href={`/rifas/${r.id}`} />;
            })}
          </Grupo>
        </Seccion>
      )}
      <HojaOpciones abierto={elegido !== null} alCerrar={() => setElegido(null)} titulo={elegido?.alias ?? ''} opciones={elegido ? opcionesDe(elegido, () => setBloquear(elegido)) : []} />
      <Confirmar
        abierto={bloquear !== null}
        alCerrar={() => setBloquear(null)}
        titulo={`¿Bloquear a ${bloquear?.alias ?? ''}?`}
        texto="No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos."
        peligro
        confirmar={{
          texto: 'Bloquear',
          alElegir: () => {
            const m = bloquear;
            setBloquear(null);
            if (m) alBloquear(m);
          },
        }}
      />
    </section>
  );
}

/** Todas las rifas que se han compartido, con quién las compartió. */
export function RifasGrupoCelular({ conv, grupo, rifas, opcionesGrupo }: Pick<PropsMiembros, 'conv' | 'grupo' | 'rifas' | 'opcionesGrupo'>) {
  const lista = (grupo?.rifas ?? []).flatMap((id) => rifas[id] ?? []);
  return (
    <section className="cw-m-chat cs-area cs-pantalla" aria-label="Rifas compartidas">
      <Cabecera respaldo={`/mensajes/${conv.id}?ver=miembros`} titulo="Rifas compartidas" nombre={grupo?.nombre ?? conv.nombre} opciones={opcionesGrupo} />
      {!grupo ? (
        <Esqueleto alto={200} />
      ) : lista.length === 0 ? (
        <Vacio icono="rifas" titulo="Todavía no hay rifas" texto="Comparte una desde el chat del grupo o desde su ficha." />
      ) : (
        <div className="cs-pila cs-pila--12 cs-rifas-grupo">
          {lista.map((r) => {
            const quien = grupo.compartidasPor?.[r.id];
            return <FranjaRifa key={r.id} rifa={r} numeros={[]} detalle={quien ? `${lineaRifa(r)}\nLa compartió ${quien}` : lineaRifa(r)} />;
          })}
          <Responsable />
        </div>
      )}
    </section>
  );
}

/** Personas que sigue, para invitar. Quien no recibe invitaciones se ve, pero no se puede marcar. */
export function ListaInvitar({ seguidos, marcados, alCambiar, suelto }: { seguidos: PerfilComprador[]; marcados: string[]; alCambiar: (ids: string[]) => void; suelto?: boolean }) {
  return (
    <Grupo {...(suelto ? { suelto } : {})}>
      {seguidos.map((p) => {
        const marcado = marcados.includes(p.id);
        return (
          <li key={p.id}>
            <label className={`cs-fila cs-invitar${p.aceptaMensajes ? '' : ' is-apagado'}`}>
              <Avatar nombre={p.alias} foto={p.foto ?? null} apagado={!p.aceptaMensajes} />
              <span className="cs-fila__texto">
                <b>{p.alias}</b>
                <small>{p.aceptaMensajes ? 'Recibe invitaciones' : 'No recibe invitaciones de ti'}</small>
              </span>
              <input
                type="checkbox"
                className="cl-oculto"
                disabled={!p.aceptaMensajes}
                checked={marcado}
                onChange={(e) => alCambiar(e.target.checked ? [...marcados, p.id] : marcados.filter((x) => x !== p.id))}
              />
              {marcado && <Icono nombre="check" />}
            </label>
          </li>
        );
      })}
    </Grupo>
  );
}

/** «Invitar»: el enlace del grupo y las personas que sigue y todavía no están. */
export function InvitarCelular({
  abierto,
  alCerrar,
  enlace,
  grupo,
  miembros,
  seguidos,
  cargando,
  marcados,
  alMarcar,
  alInvitar,
}: {
  abierto: boolean;
  alCerrar: () => void;
  enlace: string;
  grupo: string;
  miembros: string[];
  seguidos: PerfilComprador[];
  cargando: boolean;
  marcados: string[];
  alMarcar: (ids: string[]) => void;
  alInvitar: () => void;
}) {
  const faltan = seguidos.filter((p) => !miembros.includes(p.id));
  const hayAQuien = !cargando && faltan.length > 0;
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Invitar"
      {...(hayAQuien
        ? {
            pie: (
              <button type="button" className="cl-btn" disabled={marcados.length === 0} onClick={alInvitar}>
                {marcados.length > 0 ? `Invitar a ${marcados.length}` : 'Invitar'}
              </button>
            ),
          }
        : {})}
    >
      <div className="cs-pila cs-invitar-hoja">
        {enlace && (
          <>
            <div className="cw-m-enlace">
              <input type="text" value={enlace} readOnly aria-label="Enlace del grupo" onFocus={(e) => e.target.select()} />
              <button type="button" className="cl-btn cl-btn--compacto" onClick={() => void copiar(enlace)}>
                <Icono nombre="copiar" tam={20} />
                Copiar
              </button>
            </div>
            <div className="cs-pila cs-pila--8 cs-al-inicio">
              {puedeCompartir() && <EnlaceCorto alTocar={() => void compartir(`/g/${enlace.split('/').pop() ?? ''}`, grupo)}>Compartir enlace</EnlaceCorto>}
              <Nota>Quien lo tenga puede pedir entrar.</Nota>
            </div>
          </>
        )}
        <h3 className="cs-h3">Personas que sigues</h3>
        {cargando ? (
          <Esqueleto alto={88} />
        ) : faltan.length === 0 ? (
          <p className="cs-gris">{seguidos.length > 0 ? 'Quienes sigues ya están en el grupo.' : 'Todavía no sigues a ningún comprador. Invita con el enlace.'}</p>
        ) : (
          <ListaInvitar suelto seguidos={faltan} marcados={marcados} alCambiar={alMarcar} />
        )}
        {hayAQuien && <Nota>Entran al grupo solo si aceptan.</Nota>}
      </div>
    </Modal>
  );
}

export interface PropsCrearCelular {
  nombre: string;
  setNombre: (v: string) => void;
  alSalirDelNombre: () => void;
  errorNombre: string | null;
  descripcion: string;
  setDescripcion: (v: string) => void;
  foto: { url: string; archivo: File } | null;
  setFoto: (f: { url: string; archivo: File } | null) => void;
  seguidos: PerfilComprador[];
  cargandoSeguidos: boolean;
  invitados: string[];
  setInvitados: (ids: string[]) => void;
  conEnlace: boolean;
  setConEnlace: (v: boolean) => void;
  creando: boolean;
  error: boolean;
  alCrear: () => void;
  alCerrar: () => void;
}

/** Crear un grupo: pantalla completa con el botón pegado abajo. */
export function CrearGrupoCelular(p: PropsCrearCelular) {
  const [hojaFoto, setHojaFoto] = useState(false);
  const [reglas, setReglas] = useState(false);
  const [recorte, setRecorte] = useState<{ url: string; archivo: File; origen: 'camara' | 'galeria' } | null>(null);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const abrir = (o: 'camara' | 'galeria') => (o === 'camara' ? camara : galeria).current?.click();
  const entrada = (origen: 'camara' | 'galeria') => ({
    type: 'file',
    accept: 'image/jpeg,image/png',
    hidden: true,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      if (f) setRecorte({ url: URL.createObjectURL(f), archivo: f, origen });
      e.target.value = '';
    },
  });
  return (
    <section className="cw-m-chat cs-area cs-pantalla" aria-label="Crear un grupo">
      <div className="cs-cabecera cs-cabecera--pegada">
        <Circulo icono="cerrar" etiqueta="Cerrar" alTocar={p.alCerrar} />
        <h1>Crear un grupo</h1>
      </div>
      <button type="button" className="cs-foto-grupo" aria-haspopup="dialog" onClick={() => setHojaFoto(true)}>
        {p.foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.foto.url} alt="" />
        ) : (
          <span aria-hidden="true">
            <Icono nombre="camara" tam={32} />
          </span>
        )}
        <span>
          <b>{p.foto ? 'Cambiar foto' : 'Agregar foto'}</b>
          <small>Opcional</small>
        </span>
      </button>
      <input ref={camara} capture="environment" {...entrada('camara')} />
      <input ref={galeria} {...entrada('galeria')} />
      <div className="cs-pila cs-pila--20">
        <Campo etiqueta="Nombre del grupo" ayuda="Lo ven todos los miembros." {...(p.errorNombre ? { error: p.errorNombre } : {})}>
          <Entrada valor={p.nombre} alCambiar={p.setNombre} onBlur={p.alSalirDelNombre} maxLength={40} placeholder="Ej.: Moteros de Medellín" final={<span className="cs-nota">{p.nombre.length}/40</span>} />
        </Campo>
        <Campo etiqueta="Descripción (opcional)" ayuda={`${p.descripcion.length}/140`}>
          <AreaTexto valor={p.descripcion} alCambiar={p.setDescripcion} maxLength={140} filas={4} placeholder="¿De qué se trata el grupo?" />
        </Campo>
      </div>
      <Seccion titulo="Invita a quienes sigues">
        {p.cargandoSeguidos ? (
          <Esqueleto alto={130} />
        ) : p.seguidos.length === 0 ? (
          <p className="cs-gris">Todavía no sigues a ningún comprador. Invita con el enlace.</p>
        ) : (
          <ListaInvitar seguidos={p.seguidos} marcados={p.invitados} alCambiar={p.setInvitados} />
        )}
        <Nota>Solo aparecen compradores. Entran al grupo si aceptan la invitación.</Nota>
      </Seccion>
      <ul className="cs-tarjeta cs-lista-suelta">
        <FilaInterruptor titulo="Enlace de invitación" detalle="Quien lo tenga puede pedir entrar" activo={p.conEnlace} alCambiar={p.setConEnlace} />
      </ul>
      <div className="cs-pila cs-pila--4 cs-al-inicio">
        <Nota>Al crear el grupo aceptas las reglas de la comunidad: nada de ventas por fuera de Clover, teléfonos ni enlaces de pago.</Nota>
        <EnlaceCorto alTocar={() => setReglas(true)}>Ver las reglas</EnlaceCorto>
      </div>
      {p.error && (
        <p className="cs-fallo" role="alert">
          <Icono nombre="alerta" tam={20} />
          No pudimos crear el grupo. Intenta de nuevo.
        </p>
      )}
      <PieFijo>
        <button type="button" className="cl-btn" disabled={p.nombre.trim().length < 3 || Boolean(p.errorNombre) || p.creando} onClick={p.alCrear}>
          {p.creando ? 'Creando…' : 'Crear grupo'}
        </button>
      </PieFijo>
      <HojaOpciones
        abierto={hojaFoto}
        alCerrar={() => setHojaFoto(false)}
        titulo="Foto del grupo"
        opciones={[
          { texto: 'Tomar una foto', icono: 'camara', alElegir: () => abrir('camara') },
          { texto: 'Elegir de la galería', icono: 'imagen', alElegir: () => abrir('galeria') },
          ...(p.foto ? [{ texto: 'Quitar foto', icono: 'eliminar' as const, alElegir: () => p.setFoto(null) }] : []),
        ]}
      />
      {recorte && (
        <Recorte
          uri={recorte.url}
          alUsar={() => {
            p.setFoto({ url: recorte.url, archivo: recorte.archivo });
            setRecorte(null);
          }}
          alRepetir={() => {
            setRecorte(null);
            abrir(recorte.origen);
          }}
          alCerrar={() => setRecorte(null)}
        />
      )}
      <ReglasComunidad abierto={reglas} alCerrar={() => setReglas(false)} />
    </section>
  );
}

/** Lo que se ve al crear un grupo. */
export function GrupoListoCelular({ abierto, alCerrar, nombre, invitados, enlace }: { abierto: boolean; alCerrar: () => void; nombre: string; invitados: number; enlace: string | undefined }) {
  return (
    <Modal abierto={abierto} alCerrar={alCerrar} titulo="Tu grupo está listo">
      <div className="cs-pila">
        <p>
          {invitados > 0 && `Invitamos a ${invitados} ${invitados === 1 ? 'persona' : 'personas'}. `}
          {enlace
            ? `${invitados > 0 ? 'También puedes compartir el enlace' : 'Comparte el enlace para invitar'}: quien lo tenga puede pedir entrar.`
            : invitados > 0
              ? 'Entran al grupo solo si aceptan.'
              : 'Invita a quien quieras desde «Miembros».'}
        </p>
        {enlace && <output className="cs-enlace-nuevo">{enlace}</output>}
        <div className="cs-pila cs-pila--8">
          {enlace && puedeCompartir() && (
            <button type="button" className="cl-btn" onClick={() => void compartir(`/g/${enlace.split('/').pop() ?? ''}`, nombre)}>
              Compartir enlace
            </button>
          )}
          {enlace && (
            <button type="button" className={`cl-btn${puedeCompartir() ? ' cl-btn--secundario' : ''}`} onClick={() => void copiar(enlace)}>
              Copiar enlace
            </button>
          )}
          <button type="button" className="cl-btn cl-btn--texto" onClick={alCerrar}>
            Ir al grupo
          </button>
        </div>
      </div>
    </Modal>
  );
}
