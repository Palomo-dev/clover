'use client';

/** C21 · Mi perfil (`/perfil`), Editar (`?editar=1`), Tu gente (`?ver=amigos|siguiendo|seguidores`) y cómo te ven (`?ver=publico`). */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Campo, Entrada, Interruptor } from '@clover/ui-web';
import { agruparRegalos, AYUDA_ALIAS, ErrorDatos, limpiarAlias, miles, validarAlias, type BoletoConRifa, type Comprador, type Conversacion, type PerfilComprador, type Persona, type Privacidad, type Rifador } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useExcluida } from '@/datos/control';
import { ponerMiFoto } from '@/datos/foto-propia';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Icono, Marco, Pagina } from '@/locales';
import { Encabezado, EstadoErrorCarga } from '@/locales/kit';
import { Av, AvGrupo, Avisos, avisar, compartir, FotoMini, Modal, SubnavAjustes } from '@/locales/f3/comunes';
import { PildorasIntereses } from '@/locales/f3/intereses';
import { BloquePerfil, CabezaPerfil, EsqueletoPerfil, FilaPerfil, perfilPorAlias, PerfilPublico } from '@/locales/f3/perfil-publico';
import { AsiTeVen, EditarCelular, PerfilSinCarga, PortadaPerfil } from '@/locales/f3/perfil-celular';
import { Esperando, InvitaAIngresar, useCelular, useSesionDePagina } from '@/locales/f3/celular';
import { TuGente, vistaDeGente } from '@/locales/cuenta2026/comunidad';

interface Seguido {
  nombre: string;
  href: string;
  rifador?: Rifador;
  ciudad?: string;
  foto?: string | undefined;
}

interface DatosMiPerfil {
  publico: PerfilComprador;
  privacidad: Privacidad;
  boletos: BoletoConRifa[];
  grupos: Conversacion[];
  siguiendo: Seguido[];
  /** Solo en celular: lo que muestra la portada de la app. */
  celular?: { seguidos: Persona[]; amigos: number; porResponder: number };
}

const cuantos = (n: number, uno: string, varios: string) => `${miles(n)} ${n === 1 ? uno : varios}`;
const corto = (nombre: string) => nombre.replace(/ S\.A\.S\.?$/i, '');

/** La recién elegida por cada cuenta en esta visita: se ve de una, sin esperar a que el servidor la prepare. */
const local = new Map<string, string | null>();
const fotoDe = (p: PerfilComprador): string | null => (local.has(p.id) ? (local.get(p.id) ?? null) : (p.foto ?? null));

export default function MiPerfil() {
  const { comprador, celular, invitar } = useSesionDePagina('/perfil');
  const params = useSearchParams();
  const router = useRouter();
  const editar = params.get('editar') === '1';
  const ver = params.get('ver');
  const gente = vistaDeGente(ver);

  const c = useConsulta<DatosMiPerfil>(
    async (repo) => {
      const yo = await repo.sesion();
      if (!yo) throw new Error('sin sesión');
      const [publico, privacidad, boletos, conversaciones] = await Promise.all([
        repo.perfilComprador(yo.id),
        repo.privacidad(),
        repo.boletos(),
        repo.conversaciones().catch(() => []),
      ]);
      const seguidos = await repo.seguidos();
      const grupos = conversaciones.filter((x) => x.tipo === 'grupo');
      if (celular) {
        const [amigos, porResponder] = await Promise.all([
          repo.amigos().then((l) => l.length, () => 0),
          repo.regalos().then((l) => agruparRegalos(l, new Date()).pendientes.length, () => 0),
        ]);
        return { publico, privacidad, boletos, grupos, siguiendo: [], celular: { seguidos, amigos, porResponder } };
      }
      const siguiendo = await Promise.all(
        seguidos.map(async (p): Promise<Seguido> => {
          const rifador = p.tipo === 'rifador' ? await repo.rifador(p.id).catch(() => null) : null;
          if (rifador) return { nombre: p.nombre, href: `/rifadores/${rifador.id}?desde=perfil`, rifador, ciudad: rifador.ciudad, foto: p.foto };
          const alias = p.alias ?? p.nombre;
          return { nombre: alias, href: `/compradores/${encodeURIComponent(alias)}?desde=perfil`, ...(p.ciudad ? { ciudad: p.ciudad } : {}), foto: p.foto };
        }),
      );
      return { publico, privacidad, boletos, grupos, siguiendo };
    },
    [comprador?.id, celular],
  );

  const ir = (ruta: string) => router.push(ruta);
  const listo = c.estado === 'listo' && comprador;
  const conMenu = editar || gente !== null;
  const titulo = editar ? 'Editar perfil' : gente ? 'Tu gente' : ver === 'publico' ? 'Así te ven' : 'Perfil';

  if (celular) {
    const d = c.estado === 'listo' ? c.datos : null;
    const quien = d?.celular && comprador ? { comprador, foto: fotoDe(d.publico), publico: d.publico, privacidad: d.privacidad, boletos: d.boletos, siguiendo: d.celular.seguidos } : null;
    if (gente && !invitar) return <TuGente key={gente} vista={gente} />;
    return (
      <Marco activa="perfil" pie sinPestanas={editar} celular={{ titulo: 'Perfil' }}>
        <Pagina className="cs-area cs-propia">
          {invitar ? (
            <InvitaAIngresar texto="Ingresa o crea tu cuenta para ver tu perfil." volver="/perfil" />
          ) : c.estado === 'error' && comprador ? (
            <PerfilSinCarga alReintentar={c.recargar} />
          ) : !d || !quien || !d.celular ? (
            <Esperando etiqueta="Cargando tu perfil" altos={[88, 48, 56, 120, 180]} />
          ) : editar ? (
            <Editar comprador={quien.comprador} fotoActual={quien.foto} privacidad={d.privacidad} alSalir={() => ir('/perfil')} />
          ) : ver === 'publico' ? (
            <AsiTeVen {...quien} />
          ) : (
            <PortadaPerfil {...quien} grupos={d.grupos} amigos={d.celular.amigos} porResponder={d.celular.porResponder} />
          )}
        </Pagina>
        <Avisos />
      </Marco>
    );
  }

  const cuerpo = c.estado === 'error' ? (
    <EstadoErrorCarga titulo="No cargó tu perfil" alReintentar={c.recargar} />
  ) : !listo ? (
    <EsqueletoPerfil etiqueta="Cargando tu perfil" />
  ) : editar ? (
    <Editar comprador={comprador} fotoActual={fotoDe(c.datos.publico)} privacidad={c.datos.privacidad} alSalir={() => ir('/perfil')} />
  ) : gente ? (
    <TuGente key={gente} vista={gente} />
  ) : ver === 'publico' ? (
    <>
      <div className="cw-p-vista" role="status">
        <Icono nombre="ojo" tam={24} />
        <b>Así te ven otros compradores</b>
        <Link className="cl-btn cl-btn--compra cl-btn--compacto" href="/perfil/privacidad">
          Cambiar lo que se ve
        </Link>
        <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href="/perfil">
          Salir
        </Link>
      </div>
      <PerfilPublico perfil={{ ...c.datos.publico, foto: c.datos.privacidad.mostrarFoto ? (fotoDe(c.datos.publico) ?? undefined) : undefined }} {...oculto(c.datos.privacidad)} />
    </>
  ) : (
    <Vista comprador={comprador} datos={c.datos} alEditar={() => ir('/perfil?editar=1')} />
  );

  return (
    <Marco activa="perfil" pie celular={{ titulo, ...(conMenu || ver ? { atras: '/perfil' } : {}) }}>
      <Pagina className="cw-llena">
        {conMenu ? (
          <div className="cw-ajustes">
            <SubnavAjustes activa="perfil" />
            <div className="cw-ajustes__contenido">
              <Encabezado titulo={titulo} />
              {cuerpo}
            </div>
          </div>
        ) : (
          cuerpo
        )}
      </Pagina>
      <Avisos />
    </Marco>
  );
}

/** «Tus premios y a quién sigues están ocultos», según lo que eligió en Privacidad. */
function oculto(p: Privacidad): { nota: string } {
  const partes = [!p.mostrarFoto && 'tu foto', !p.mostrarIntereses && 'tus intereses', !p.mostrarPremios && 'tus premios', !p.mostrarSiguiendo && 'a quién sigues'].filter(
    (x): x is string => Boolean(x),
  );
  if (partes.length === 0) return { nota: 'No ocultas nada: se ven tu foto, tus intereses, tus premios y a quién sigues.' };
  const ultimo = partes.pop();
  const frase = partes.length ? `${partes.join(', ')} y ${ultimo}` : `${ultimo}`;
  return { nota: `No se ve: ${frase}.` };
}

function Vista({ comprador, datos, alEditar }: { comprador: Comprador; datos: DatosMiPerfil; alEditar: () => void }) {
  // Con la autoexclusión activa nada invita a ver rifas.
  const excluida = useExcluida();
  const { alias, ciudad, intereses } = comprador;
  const visibles = datos.privacidad.mostrarPremios;
  const premios = datos.boletos.filter((b) => b.boleto.estado === 'ganador');
  const rifas = new Map<string, { b: BoletoConRifa; n: number }>();
  for (const b of datos.boletos) {
    if (b.boleto.estado === 'ganador' || b.boleto.estado === 'no_ganador') continue;
    rifas.set(b.rifa.id, { b, n: (rifas.get(b.rifa.id)?.n ?? 0) + 1 });
  }
  return (
    <>
      <CabezaPerfil
        avatar={<Av nombre={alias} tam={120} {...(fotoDe(datos.publico) ? { imagen: fotoDe(datos.publico) as string } : {})} />}
        nombre={alias}
        lugar={ciudad}
        cifras={[
          { valor: `${datos.siguiendo.length}`, texto: 'Siguiendo', href: '/perfil?ver=siguiendo' },
          { valor: `${datos.publico.seguidores ?? 0}`, texto: 'Seguidores', href: '/perfil?ver=seguidores' },
        ]}
        acciones={
          <>
            <button className="cl-btn" type="button" onClick={alEditar}>
              Editar
            </button>
            <Link className="cl-btn cl-btn--secundario" href="/perfil?ver=publico">
              Ver cómo te ven
            </Link>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void compartir(`/compradores/${encodeURIComponent(alias)}`, alias)}>
              <Icono nombre="compartir" tam={20} />
              Compartir
            </button>
          </>
        }
      />
      <div className="cw-p-columnas">
        <div>
          <BloquePerfil titulo="Tus rifas" accion={rifas.size > 0 && <Link className="cl-enlace" href="/boletos">Ver boletos</Link>}>
            {rifas.size === 0 && (
              <p className="cw-p-vacio">
                No tienes boletos por sortear. <Link href="/rifas">Ver rifas</Link>
              </p>
            )}
            {[...rifas.values()].slice(0, 3).map(({ b, n }) => (
              <FilaPerfil
                key={b.rifa.id}
                antes={<FotoMini rifa={b.rifa} tam={56} />}
                titulo={b.rifa.nombre}
                apoyo={`${cuantos(n, 'boleto', 'boletos')} · Solo tú lo ves`}
                href={n === 1 ? `/boletos/${b.boleto.id}` : '/boletos'}
              />
            ))}
          </BloquePerfil>
          {premios.length > 0 && (
            <BloquePerfil
              titulo="Premios ganados"
              accion={
                <Link className="cl-enlace" href="/perfil/privacidad">
                  {visibles ? 'Cambiar' : 'Ir a Privacidad'}
                </Link>
              }
            >
              {premios.map(({ boleto, rifa }) => (
                <FilaPerfil
                  key={boleto.id}
                  antes={<FotoMini rifa={rifa} tam={56} />}
                  titulo={rifa.nombre}
                  apoyo={`Boleto ${boleto.numero} · ${visibles ? 'Visible en tu perfil' : 'Solo tú lo ves'}`}
                  href={`/boletos/${boleto.id}`}
                />
              ))}
            </BloquePerfil>
          )}
          {!excluida && <BloquePerfil
            titulo="Te interesan"
            accion={
              <Link className="cl-enlace" href="/perfil/intereses">
                {intereses.length > 0 ? 'Editar' : 'Elegir'}
              </Link>
            }
          >
            {intereses.length > 0 ? <PildorasIntereses intereses={intereses} /> : <p className="cw-p-vacio">Elige qué te gusta y te mostramos primero esas rifas.</p>}
          </BloquePerfil>}
        </div>
        <div>
          <BloquePerfil titulo="Tus grupos" accion={!excluida && <Link className="cl-enlace" href="/mensajes/nuevo-grupo">Crear</Link>}>
            {datos.grupos.length === 0 && <p className="cw-p-vacio">Crea uno para elegir rifas con tu gente.</p>}
            {datos.grupos.map((g) => (
              <FilaPerfil
                key={g.id}
                antes={<AvGrupo foto={g.foto} nombre={g.nombre} tam={52} />}
                titulo={g.nombre}
                {...(g.miembros ? { apoyo: cuantos(g.miembros, 'miembro', 'miembros') } : {})}
                href={`/mensajes/${g.id}`}
              />
            ))}
          </BloquePerfil>
          <BloquePerfil titulo="Sigues a" accion={datos.siguiendo.length > 0 && <Link className="cl-enlace" href="/perfil?ver=siguiendo">Ver todos</Link>}>
            {datos.siguiendo.length > 0 ? (
              <ul className="cw-p-gente">
                {datos.siguiendo.slice(0, 5).map((s) => (
                  <li key={s.nombre}>
                    <Link href={s.href}>
                      <Av nombre={s.nombre} tam={52} rifador={Boolean(s.rifador)} verificado={Boolean(s.rifador?.verificado)} imagen={s.foto ?? null} />
                      <span>{corto(s.nombre)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cw-p-vacio">
                {excluida ? 'Aquí ves a quiénes sigues.' : <>Sigue a rifadores para ver sus rifas primero. <Link href="/rifas">Ver rifas</Link></>}
              </p>
            )}
          </BloquePerfil>
          <BloquePerfil>
            <FilaPerfil icono="usuarios" titulo="Tus amigos" apoyo="Se siguen los dos y se escriben directo" href="/perfil?ver=amigos" />
            {!excluida && <FilaPerfil icono="buscar" titulo="Tu gente en Clover" apoyo="Personas de tus mismas rifas y grupos" href="/comunidad" />}
            <FilaPerfil icono="ojo" titulo="Privacidad" apoyo="Tú eliges qué se ve y quién te escribe" href="/perfil/privacidad" />
            <FilaPerfil icono="ajustes" titulo="Cuenta y soporte" href="/perfil/cuenta" />
          </BloquePerfil>
        </div>
      </div>
    </>
  );
}

function Editar({ comprador, fotoActual, privacidad, alSalir }: { comprador: Comprador; fotoActual: string | null; privacidad: Privacidad; alSalir: () => void }) {
  const repo = useRepositorio();
  const { refrescar } = useSesion();
  const celular = useCelular();
  const [alias, setAlias] = useState(comprador.alias);
  const [ciudad, setCiudad] = useState(comprador.ciudad);
  const [foto, setFoto] = useState<string | null>(fotoActual);
  /** Archivo por subir; `null` quita la foto; `undefined` si no cambió. */
  const [porSubir, setPorSubir] = useState<File | null | undefined>(undefined);
  const elegido = useRef<File | null>(null);
  const [mostrarFoto, setMostrarFoto] = useState(privacidad.mostrarFoto);
  const [mostrarCiudad, setMostrarCiudad] = useState(privacidad.mostrarCiudad ?? false);
  const [recorte, setRecorte] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const campoAlias = useRef<HTMLInputElement>(null);

  useEffect(() => {
    campoAlias.current?.focus();
  }, []);

  const elegir = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type)) {
      avisar('No pudimos subir tu foto. Intenta de nuevo.', 'error');
      return;
    }
    elegido.current = f;
    setRecorte(URL.createObjectURL(f));
  };

  const guardar = async () => {
    const limpio = limpiarAlias(alias);
    const falla = validarAlias(limpio);
    if (falla) {
      setError(falla);
      return;
    }
    setError(null);
    setGuardando(true);
    if (limpio !== comprador.alias) {
      const otro = await perfilPorAlias(repo, limpio).catch(() => null);
      if (otro && otro.id !== comprador.id) {
        setGuardando(false);
        setError('Ese alias ya existe. Prueba con otro.');
        return;
      }
    }
    try {
      await repo.actualizarCuenta({ alias: limpio, ciudad: ciudad.trim(), ...(porSubir !== undefined ? { foto: porSubir } : {}) });
      const cambiaCiudad = mostrarCiudad !== (privacidad.mostrarCiudad ?? false);
      if (mostrarFoto !== privacidad.mostrarFoto || cambiaCiudad) await repo.guardarPrivacidad({ ...privacidad, mostrarFoto, ...(cambiaCiudad ? { mostrarCiudad } : {}) });
    } catch (e) {
      setGuardando(false);
      if (e instanceof ErrorDatos && e.message) setError(e.message);
      else avisar('No pudimos guardar tu perfil. Intenta de nuevo.', 'error');
      return;
    }
    if (porSubir !== undefined) {
      local.set(comprador.id, foto);
      ponerMiFoto(comprador.id, foto);
    }
    await refrescar();
    setGuardando(false);
    avisar('Guardamos tu perfil.');
    alSalir();
  };

  const usarRecorte = () => {
    const url = recorte;
    setRecorte(null);
    setSubiendo(true);
    window.setTimeout(() => {
      setFoto(url);
      setPorSubir(elegido.current ?? undefined);
      setSubiendo(false);
    }, 600);
  };
  const quitarFoto = () => {
    setFoto(null);
    setPorSubir(null);
  };

  if (celular)
    return (
      <EditarCelular
        alias={alias}
        setAlias={(v) => {
          setAlias(v);
          setError(null);
        }}
        error={error}
        ciudad={ciudad}
        setCiudad={setCiudad}
        foto={foto}
        quitarFoto={quitarFoto}
        elegirArchivo={elegir}
        recorte={recorte}
        usarRecorte={usarRecorte}
        cerrarRecorte={() => setRecorte(null)}
        mostrarFoto={mostrarFoto}
        setMostrarFoto={setMostrarFoto}
        mostrarCiudad={mostrarCiudad}
        setMostrarCiudad={setMostrarCiudad}
        subiendo={subiendo}
        guardando={guardando}
        cambios={alias !== comprador.alias || ciudad !== comprador.ciudad || porSubir !== undefined || mostrarFoto !== privacidad.mostrarFoto || mostrarCiudad !== (privacidad.mostrarCiudad ?? false)}
        guardar={() => void guardar()}
        alSalir={alSalir}
      />
    );

  return (
    <form
      className="cw-p-editar"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <div className="cw-p-foto">
        <Av nombre={alias} tam={112} {...(foto ? { imagen: foto } : {})} apagado={subiendo} />
        <button className="cl-btn cl-btn--secundario" type="button" onClick={() => archivo.current?.click()} disabled={subiendo}>
          <Icono nombre="camara" tam={20} />
          {subiendo ? 'Subiendo…' : 'Cambiar foto'}
        </button>
        {foto && (
          <button className="cl-enlace" type="button" onClick={quitarFoto}>
            Quitar foto
          </button>
        )}
        <input
          ref={archivo}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          onChange={(e) => {
            elegir(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      <Campo etiqueta="Alias" ayuda={AYUDA_ALIAS} {...(error ? { error } : {})}>
        <Entrada ref={campoAlias} valor={alias} alCambiar={setAlias} maxLength={20} autoCapitalize="words" autoCorrect="off" spellCheck={false} />
      </Campo>
      <Campo etiqueta="Ciudad" ayuda="Es la de tu perfil. No cambia las rifas que ves.">
        <Entrada valor={ciudad} alCambiar={setCiudad} autoComplete="address-level2" />
      </Campo>
      {foto && (
        <Interruptor
          etiqueta={mostrarFoto ? 'Mostrar mi foto en tu perfil, los chats y los grupos' : 'Mostrar mi foto. Ahora los demás ven tus iniciales'}
          activo={mostrarFoto}
          alCambiar={setMostrarFoto}
        />
      )}
      <div className="cw-p-guardar">
        <button className="cl-btn" type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        <button className="cl-btn cl-btn--secundario" type="button" onClick={alSalir}>
          Cancelar
        </button>
      </div>

      <Modal
        abierto={recorte !== null}
        alCerrar={() => setRecorte(null)}
        titulo="Tu foto"
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => archivo.current?.click()}>
              Elegir otra
            </button>
            <button
              type="button"
              className="cl-btn"
              onClick={usarRecorte}
            >
              Usar foto
            </button>
          </>
        }
      >
        <div className="cw-p-recorte">
          {recorte && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={recorte} alt="Vista previa de tu foto" />
          )}
        </div>
        <p className="cw-m-letra cw-p-aire">Se ve en círculo. JPG o PNG.</p>
      </Modal>
    </form>
  );
}
