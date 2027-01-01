'use client';

/**
 * R25 · `/mensajes/grupos`: tus grupos, crear uno (`?estado=crear`) y, con `?grupo=`, su conversación, su información o
 * a quiénes invitar.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorRepositorio, ocultarContactos, type Conversacion, type Grupo } from '@clover/datos-rifadores';
import { AreaTexto, Boton, Campo, Entrada, Etiqueta, Icono } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { BarraAccion, Cargando, Encabezado, EstadoCentrado, EsqueletoLista, Migas, useCelular, useUltimos } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { textoMayores, useReglas } from '@/locales/reglas';
import { useVariante } from '@/locales/variante';
import { Bandeja, conversacionDeGrupo } from './bandeja';
import { CajaGrupo, MenuMas, cabezaCerrar, Radios, TextoConOcultos, errorArchivo } from './comun';
import { ChatGrupo, ElegirSeguidores, InfoGrupo, SOLO_CONVERSAR, cuantosMiembros, rutaGrupo, useOpcionesGrupo } from './grupo';
import { bandeja, conCambios, useBandeja } from './estado-bandeja';

const MAX_NOMBRE = 40;
const MAX_DESCRIPCION = 200;
const MAX_GRUPOS = 5;

export function PantallaGrupos() {
  const variante = useVariante();
  const celular = useCelular();
  const router = useRouter();
  const params = useSearchParams();
  const [version, setVersion] = useState(0);
  const alCambiar = useCallback(() => setVersion((v) => v + 1), []);
  const datos = useDatos(async (r) => {
    const [grupos, conversaciones, rifador] = await Promise.all([r.listarGrupos(), r.listarConversaciones(), r.obtenerRifador()]);
    return { grupos, conversaciones, seguidores: rifador.seguidores };
  }, [version]);
  const opciones = useOpcionesGrupo(alCambiar);
  const { alInvitar, mostrar } = opciones;

  const { datos: d } = useUltimos(datos);
  const elegido = d?.grupos.find((g) => g.id === params.get('grupo'));
  const conv = elegido && d ? conversacionDeGrupo(elegido, d.conversaciones) : undefined;
  const ver = params.get('ver');
  const grupos = variante === 'vacio' ? [] : (d?.grupos ?? []);
  const primero = grupos[0];
  // Los cerrados no cuentan para el máximo.
  const creados = grupos.filter((g) => g.rol === 'Creador' && !g.cerrado).length;

  // Variante «invitar»: el diálogo del primer grupo a la vista.
  const abierto = useRef(false);
  useEffect(() => {
    if (variante !== 'invitar' || !primero || abierto.current) return;
    abierto.current = true;
    alInvitar(primero);
  }, [variante, primero, alInvitar]);
  const idHilo = conv?.id;
  useEffect(() => {
    if (conv) bandeja.marcar(conv, 0);
  }, [conv]);

  if (elegido && !ver)
    return (
      <Marco activo="mensajes" sinContenido>
        <ChatGrupo key={elegido.id} grupo={elegido} alCambiar={alCambiar} volver="/mensajes/grupos" lista={<Bandeja abierta={idHilo ?? elegido.id} version={version} />} {...(conv ? { conv } : {})} />
      </Marco>
    );

  if (variante === 'crear')
    return (
      <Marco activo="mensajes" sinBarra="celular" claseContenido="rw-cta" celular={cabezaCerrar(() => router.push('/mensajes/grupos'))}>
        <CrearGrupo
          seguidores={d?.seguidores ?? null}
          lleno={creados >= MAX_GRUPOS}
          alCrear={(g) => {
            alCambiar();
            router.replace('/mensajes/grupos');
            // Sin aviso aparte: el diálogo de invitar ya confirma el grupo, y en celular el aviso taparía sus botones.
            alInvitar(g);
          }}
        />
        {opciones.dialogos}
      </Marco>
    );

  if (elegido)
    return (
      <Marco
        activo="mensajes"
        sinBarra="celular"
        claseContenido="rw-cta"
        celular={ver === 'info' ? { atras: rutaGrupo(elegido.id), acciones: <MenuMas etiqueta="Más opciones del grupo" titulo={elegido.nombre} filas={opciones.filas(elegido, conv, 'info')} /> } : { titulo: 'Invitar seguidores', atras: rutaGrupo(elegido.id, 'info') }}
      >
        {ver === 'info' ? (
          <InfoGrupo grupo={elegido} alCambiar={alCambiar} opciones={opciones} />
        ) : (
          <ElegirSeguidores
            grupo={elegido}
            seguidores={d?.seguidores ?? null}
            alInvitar={(texto) => {
              mostrar(texto);
              router.push('/mensajes/grupos');
            }}
          />
        )}
        {opciones.dialogos}
      </Marco>
    );

  const maximo = <p className="rw-m-apoyo">Ya creaste {MAX_GRUPOS} grupos, el máximo. Para crear otro, cierra uno.</p>;
  const crear = (
    <Boton variante="compra" href="/mensajes/grupos?estado=crear" comoEnlace={Link}>
      Crear un grupo
    </Boton>
  );
  return (
    <Marco activo="mensajes" sinBarra="celular" claseContenido="rw-cta" celular={{ atras: '/mensajes' }}>
      {celular && !(d && !grupos.length) ? <Encabezado titulo="Grupos" {...(variante === 'error-carga' || (!d && datos.estado === 'error') ? {} : { apoyo: `Para conversar con quienes te siguen. ${SOLO_CONVERSAR}` })} /> : null}
      {d && !grupos.length ? (
        <EstadoCentrado icono="usuarios" titulo="Reúne a quienes te siguen" texto="Un grupo sirve para conversar. Las ventas van siempre por la rifa." {...(celular ? {} : { acciones: crear })} />
      ) : (!d && datos.estado === 'error') || variante === 'error-carga' ? (
        <EstadoCentrado tono="error" nivel={celular ? 2 : 1} {...(celular ? { icono: 'sin-red' as const } : {})} titulo="No pudimos cargar tus grupos" texto="Siguen ahí. Vuelve a intentar." acciones={<Boton onClick={datos.recargar}>Reintentar</Boton>} />
      ) : (
        <div className="rw-m-grupos">
          <div className="rw-solo-escritorio">
            <Migas pasos={[{ texto: 'Mensajes', href: '/mensajes' }, { texto: 'Grupos' }]} />
            <h1>Grupos</h1>
          </div>
          {celular ? null : <p>Para conversar con quienes te siguen. {SOLO_CONVERSAR}</p>}
          {!d || variante === 'cargando' ? (
            <Cargando etiqueta="Cargando tus grupos">
              <EsqueletoLista filas={4} />
            </Cargando>
          ) : (
            <>
              <ul className="rw-m-lista rw-m-lista--grupos">
                {grupos.map((g) => (
                  <FilaGrupo key={g.id} g={g} conv={conversacionDeGrupo(g, d.conversaciones)} filas={opciones.filas} />
                ))}
              </ul>
              {celular ? null : creados >= MAX_GRUPOS ? maximo : crear}
            </>
          )}
        </div>
      )}
      {celular && d && variante !== 'cargando' && variante !== 'error-carga' ? <BarraAccion etiqueta="Crear un grupo" accion={creados >= MAX_GRUPOS || variante === 'limite' ? maximo : crear} /> : null}
      {opciones.dialogos}
    </Marco>
  );
}

function FilaGrupo({ g, conv, filas }: { g: Grupo; conv: Conversacion | undefined; filas: ReturnType<typeof useOpcionesGrupo>['filas'] }) {
  const guardado = useBandeja();
  const n = conv ? conCambios(conv, guardado).sinLeer : 0;
  const cerrado = Boolean(g.cerrado) || guardado.cerrados.includes(g.id);
  return (
    <li>
      <Link href={rutaGrupo(g.id)}>
        <CajaGrupo grupo={g} lado={52} />
        <span>
          <b>{g.nombre}</b>
          <small>
            {cerrado ? 'Cerrado' : g.rol === 'Creador' ? 'Lo creaste tú' : g.rol === 'Administrador' ? 'Administras' : 'Miembro'} · {cuantosMiembros(g.miembros)}
          </small>
          {conv?.ultimo ? (
            <span className={n ? 'is-nuevo' : undefined}>
              <TextoConOcultos texto={conv.ultimo} />
            </span>
          ) : null}
          {g.solicitudesPendientes && !cerrado ? <Etiqueta tono="pendiente">{g.solicitudesPendientes === 1 ? '1 persona pide entrar' : `${g.solicitudesPendientes} personas piden entrar`}</Etiqueta> : null}
        </span>
        {n ? (
          <span className="rw-m-cuenta" aria-label={`${n} sin leer`}>
            {n}
          </span>
        ) : null}
      </Link>
      <MenuMas etiqueta={`Opciones de ${g.nombre}`} titulo={g.nombre} variante="normal" filas={filas(g, conv)} />
    </li>
  );
}

function CrearGrupo({ seguidores, lleno, alCrear }: { seguidores: number | null; lleno: boolean; alCrear: (g: Grupo) => void }) {
  const reglas = useReglas();
  const celular = useCelular();
  const repo = useRepositorio();
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [quien, setQuien] = useState<'invitacion' | 'seguidores'>('invitacion');
  const [tocado, setTocado] = useState(false);
  const [foto, setFoto] = useState<{ archivo: File; url: string } | null>(null);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [falla, setFalla] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  const avisos = ocultarContactos(nombre).avisos;
  const error = avisos.includes('enlace-pago')
    ? 'Ese nombre tiene un enlace. Quítalo.'
    : avisos.includes('telefono')
      ? 'Ese nombre tiene un teléfono. Quítalo.'
      : tocado && !nombre.trim()
        ? 'Escribe un nombre para el grupo.'
        : null;
  // `null`: el servidor todavía no cuenta seguidores. Sin cifra, nunca «0 seguidores».
  const cuantos = seguidores === null ? 'Cualquiera de tus seguidores puede pedir entrar.' : `Cualquiera de tus ${seguidores.toLocaleString('es-CO')} seguidores puede pedir entrar.`;

  const crear = async () => {
    setTocado(true);
    if (!nombre.trim() || error || lleno) return;
    setEnviando(true);
    setFalla(null);
    try {
      alCrear(await repo.crearGrupo({ nombre: nombre.trim(), descripcion: descripcion.trim(), entrada: quien, ...(foto ? { foto: foto.archivo } : {}) }));
    } catch (e) {
      // Lo que decide el servidor (el máximo de grupos, la edad) se dice con sus palabras; una caída, no.
      setFalla(e instanceof ErrorRepositorio && e.codigoApi && e.codigo !== 'red' ? e.message : 'No pudimos crear el grupo. Lo que escribiste sigue aquí. Vuelve a intentar.');
      setEnviando(false);
    }
  };

  const nota = `${textoMayores(reglas)} Nadie entra sin aceptar. También aquí se ocultan los teléfonos y los enlaces de pago.`;
  return (
    <form
      className="rw-m-crear"
      onSubmit={(e) => {
        e.preventDefault();
        void crear();
      }}
      noValidate
    >
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Grupos', href: '/mensajes/grupos' }, { texto: 'Crear un grupo' }]} />
        <h1>Crear un grupo</h1>
      </div>
      {celular ? <Encabezado titulo="Crear un grupo" /> : null}
      {lleno && !celular ? (
        <p className="rw-m-tetoca" role="alert">
          <Icono nombre="info" tamano={24} />
          Ya creaste {MAX_GRUPOS} grupos, el máximo. Para crear otro, cierra uno.
        </p>
      ) : null}
      <div className="rw-m-crear__foto">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto.url} alt="Foto del grupo" />
        ) : (
          <span aria-hidden="true">
            <Icono nombre="camara" tamano={32} />
          </span>
        )}
        <Boton compacto variante="secundario" onClick={() => archivo.current?.click()}>
          {foto ? 'Cambiar foto' : 'Agregar foto'}
        </Boton>
        <input
          ref={archivo}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const mal = errorArchivo('foto_grupo', f);
            setErrorFoto(mal);
            if (!mal) setFoto({ archivo: f, url: URL.createObjectURL(f) });
          }}
        />
      </div>
      {errorFoto ? (
        <p className="rw-m-fallo" role="alert">
          <Icono nombre="alerta" tamano={20} />
          {errorFoto}
        </p>
      ) : null}
      <Campo etiqueta="Nombre" {...(error ? { error } : { ayuda: `${nombre.length} de ${MAX_NOMBRE}` })}>
        <Entrada placeholder="Por ejemplo: Moteros del Valle" maxLength={MAX_NOMBRE} valor={nombre} alCambiar={setNombre} onBlur={() => setTocado(true)} />
      </Campo>
      <Campo etiqueta="Descripción, si quieres" ayuda={`${descripcion.length} de ${MAX_DESCRIPCION}`}>
        <AreaTexto valor={descripcion} alCambiar={setDescripcion} filas={3} maxLength={MAX_DESCRIPCION} placeholder="De qué se habla en el grupo" />
      </Campo>
      <h2>Quién puede entrar</h2>
      <Radios
        etiqueta="Quién puede entrar"
        valor={quien}
        alCambiar={setQuien}
        opciones={[
          { valor: 'invitacion', texto: 'Quien tenga la invitación', apoyo: 'Recibe el enlace y lo acepta' },
          { valor: 'seguidores', texto: 'Quienes te siguen', apoyo: 'Lo ven en tu perfil y piden entrar' },
        ]}
      />
      {celular && quien !== 'seguidores' ? null : (
        <p className="rw-m-apoyo" aria-live="polite">
          {quien === 'seguidores' ? cuantos : ''}
          {celular ? '' : `${quien === 'seguidores' ? ' ' : ''}${nota}`}
        </p>
      )}
      {falla ? (
        <p className="rw-m-fallo" role="alert">
          <Icono nombre="alerta" tamano={20} />
          {falla}
        </p>
      ) : null}
      {celular ? (
        <BarraAccion
          etiqueta="Crear el grupo"
          accion={
            lleno ? (
              <p className="rw-m-apoyo">Ya creaste {MAX_GRUPOS} grupos, el máximo. Para crear otro, cierra uno.</p>
            ) : (
              <Boton variante="compra" type="submit" cargando={enviando} deshabilitado={Boolean(error)}>
                Crear el grupo
              </Boton>
            )
          }
        >
          {lleno ? null : <p className="rw-cta__nota">{nota}</p>}
        </BarraAccion>
      ) : (
        <Boton variante="compra" type="submit" cargando={enviando} deshabilitado={lleno || (!nombre.trim() && !tocado)}>
          Crear el grupo
        </Boton>
      )}
    </form>
  );
}
