'use client';

/** C21 · Mi perfil (`/perfil`, `?editar=1`). */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { fecha, nombreLoteria, type BoletoConRifa, type Comprador, type PerfilComprador, type Privacidad } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Cargando, Esqueleto, ErrorCarga, Icono, Marco, Pagina } from '@/locales';
import {
  Avisos,
  avisar,
  compartir,
  Foto,
  iniciales,
  Insignia,
  Modal,
  PestanasAjustes,
  SubnavAjustes,
} from '@/locales/f3/comunes';
import { chipInteres, perfilPorAlias, PerfilPublico } from '@/locales/f3/perfil-publico';
import { useExigirSesion } from '@/locales/f3/sesion';
import { seguidoresDe, siguiendoDe } from '@/locales/f3/brechas';

interface DatosMiPerfil {
  publico: PerfilComprador;
  privacidad: Privacidad;
  premios: BoletoConRifa[];
  siguiendo: { nombre: string; href: string; verificado: boolean }[];
}

const ALIAS_VALIDO = /^[A-Za-z0-9._]{3,20}$/;

export default function MiPerfil() {
  const { comprador } = useExigirSesion('/perfil');
  const params = useSearchParams();
  const router = useRouter();
  const editar = params.get('editar') === '1';
  const [viendo, setViendo] = useState(false);

  const c = useConsulta<DatosMiPerfil>(
    async (repo) => {
      const yo = await repo.sesion();
      if (!yo) throw new Error('sin sesión');
      const [publico, privacidad, boletos] = await Promise.all([repo.perfilComprador(yo.id), repo.privacidad(), repo.boletos()]);
      const siguiendo = await Promise.all(siguiendoDe(publico).map(async (s) => {
        const rifador = s.rifadorId ? await repo.rifador(s.rifadorId).catch(() => null) : null;
        return {
          nombre: s.nombre,
          href: rifador ? `/rifadores/${rifador.id}?desde=perfil` : `/compradores/${encodeURIComponent(s.nombre)}?desde=perfil`,
          verificado: Boolean(rifador?.verificado),
        };
      }));
      return { publico, privacidad, premios: boletos.filter((b) => b.boleto.estado === 'ganador'), siguiendo };
    },
    [comprador?.id],
  );

  const ponerEditar = (si: boolean) => router.replace(si ? '/perfil?editar=1' : '/perfil', { scroll: false });

  return (
    <Marco activa="perfil" pie celular={{ titulo: 'Perfil' }}>
      <Pagina className="cw-f3">
        {viendo && c.datos ? (
          <>
            <div className="cw-f3-franja-vista" role="status">
              <span className="cl-cuerpo">Así te ven otros compradores</span>
              <button type="button" className="cl-btn cl-btn--texto" onClick={() => setViendo(false)}>
                Salir
              </button>
            </div>
            <PerfilPublico perfil={c.datos.publico} />
          </>
        ) : (
          <>
            <h1 className="cl-h1">Perfil</h1>
            <PestanasAjustes activa="perfil" />
            <div className="cw-reticula cw-f3-ajustes">
              <SubnavAjustes activa="perfil" />
              <div className="cw-f3-pila cw-f3-pila--5 cw-f3-contenido-ajustes">
                {(c.estado === 'cargando' || !comprador) && c.estado !== 'error' && <EsqueletoMiPerfil />}
                {c.estado === 'error' && <ErrorCarga titulo="No pudimos cargar tu perfil." alReintentar={c.recargar} />}
                {c.estado === 'listo' && comprador && (editar ? (
                  <Editar comprador={comprador} alSalir={() => ponerEditar(false)} />
                ) : (
                  <Vista comprador={comprador} datos={c.datos} alEditar={() => ponerEditar(true)} alVer={() => setViendo(true)} />
                ))}
              </div>
            </div>
          </>
        )}
      </Pagina>
      <Avisos />
    </Marco>
  );
}

/** Lo que se cambió en «Editar» vive aquí hasta que el repositorio tenga `guardarPerfil`. */
const local: { alias?: string; ciudad?: string; foto?: string | null } = {};

function Vista({
  comprador,
  datos,
  alEditar,
  alVer,
}: {
  comprador: Comprador;
  datos: DatosMiPerfil;
  alEditar: () => void;
  alVer: () => void;
}) {
  const alias = local.alias ?? comprador.alias;
  const ciudad = local.ciudad ?? comprador.ciudad;
  const intereses = comprador.intereses;
  const premiosVisibles = datos.privacidad.mostrarPremios;
  return (
    <>
      <div className="cw-f3-identidad">
        <Avatar88 texto={iniciales(alias)} foto={local.foto ?? undefined} />
        <div className="cw-f3-identidad__texto" style={{ paddingTop: 4 }}>
          <p className="cl-h2">{alias}</p>
          <p className="cl-cuerpo cl-texto-2">{ciudad}</p>
          <p className="cl-pie cl-texto-2">Tu nombre y tus datos de contacto no se muestran en tu perfil.</p>
        </div>
      </div>
      <div className="cw-f3-cifras-linea">
        <Link href="/perfil#siguiendo">
          <b>{datos.siguiendo.length}</b>
          <span>Siguiendo</span>
        </Link>
        <Link href="/perfil#seguidores">
          <b>{seguidoresDe(comprador.id)}</b>
          <span>Seguidores</span>
        </Link>
      </div>
      <div className="cw-f3-fila">
        <button className="cl-btn" type="button" style={{ minWidth: 120 }} onClick={alEditar}>
          Editar
        </button>
        <button className="cl-btn cl-btn--texto" type="button" onClick={alVer}>
          Ver cómo te ven
        </button>
        <button
          className="cl-btn-icono"
          type="button"
          aria-label="Compartir perfil"
          data-tip="Compartir perfil"
          onClick={() => void compartir(`/compradores/${encodeURIComponent(alias)}`, alias)}
        >
          <Icono nombre="compartir" />
        </button>
      </div>

      <section className="cw-f3-seccion" style={{ marginTop: 24 }}>
        <div className="cw-f3-seccion__titulo">
          <h2 className="cl-h3">Intereses</h2>
          {intereses.length > 0 && (
            <Link className="cl-btn cl-btn--texto" href="/perfil/intereses">
              Editar
            </Link>
          )}
        </div>
        {intereses.length > 0 ? (
          <div className="cl-chips cw-f3-chips-lectura">
            {intereses.map((i) => (
              <span key={i} className="cl-chip">
                {chipInteres(i)}
              </span>
            ))}
          </div>
        ) : (
          <p className="cl-cuerpo cl-texto-2">
            Todavía no elegiste intereses.{' '}
            <Link className="cl-btn cl-btn--texto cw-f3-plano" href="/perfil/intereses">
              Elegir intereses
            </Link>
          </p>
        )}
      </section>

      <section className="cw-f3-seccion" style={{ marginTop: 24 }} id="siguiendo">
        <div className="cw-f3-seccion__titulo">
          <h2 className="cl-h3">Siguiendo</h2>
          {datos.siguiendo.length > 0 && (
            <Link className="cl-btn cl-btn--texto" href="/perfil#siguiendo">
              Ver todos
            </Link>
          )}
        </div>
        {datos.siguiendo.length > 0 ? (
          <div className="cw-f3-siguiendo">
            {datos.siguiendo.slice(0, 4).map((s) => (
              <Link key={s.nombre} href={s.href}>
                <span className={`cl-avatar cw-f3-avatar-56${s.verificado ? ' cl-avatar--rifador' : ''}`} aria-hidden="true">
                  {iniciales(s.nombre)}
                </span>
                <span>
                  {s.nombre}
                  {s.verificado && <Insignia />}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="cl-cuerpo cl-texto-2">
            Sigue a rifadores para ver sus rifas primero.{' '}
            <Link className="cl-btn cl-btn--texto cw-f3-plano" href="/rifas">
              Ver rifas
            </Link>
          </p>
        )}
      </section>

      {datos.premios.length > 0 && (
        <section className={`cw-f3-seccion${premiosVisibles ? '' : ' cw-f3-solo-tu'}`} style={{ marginTop: 24 }}>
          <div className="cw-f3-seccion__titulo">
            <h2 className="cl-h3">Premios ganados</h2>
            {premiosVisibles && (
              <span className="cw-f3-fila">
                <span className="cl-pie cl-texto-2">Visible en tu perfil</span>
                <Link className="cl-btn cl-btn--texto" href="/perfil/privacidad">
                  Cambiar
                </Link>
              </span>
            )}
          </div>
          {!premiosVisibles && (
            <p className="cl-cuerpo">
              Solo tú lo ves. Puedes mostrarlo en tu perfil desde Privacidad.{' '}
              <Link className="cl-btn cl-btn--texto cw-f3-plano" href="/perfil/privacidad">
                Ir a Privacidad
              </Link>
            </p>
          )}
          {datos.premios.map(({ boleto, rifa }) => (
            <Link key={boleto.id} className="cw-f3-compacta" href={`/boletos/${boleto.id}`}>
              <Foto />
              <div className="cw-f3-pila" style={{ gap: 2 }}>
                <p className="cl-cuerpo-fuerte">{rifa.nombre}</p>
                <p className="cl-dato cl-texto-2">
                  Boleto {boleto.numero} · Sorteo {fecha(rifa.fechaSorteo)} · {nombreLoteria(rifa.loteria)}
                </p>
              </div>
              <span className="cl-etiqueta cl-etiqueta--ganador">Ganador</span>
            </Link>
          ))}
        </section>
      )}
    </>
  );
}

function Avatar88({ texto, foto, cargando }: { texto: string; foto?: string; cargando?: boolean }) {
  return (
    <span className="cl-avatar cw-f3-avatar-88 cw-f3-avatar-foto" aria-hidden="true" style={foto ? { backgroundImage: `url(${foto})` } : undefined}>
      {cargando ? <span className="cw-f3-girando" /> : foto ? null : texto}
    </span>
  );
}

function Editar({ comprador, alSalir }: { comprador: Comprador; alSalir: () => void }) {
  const repo = useRepositorio();
  const id = useId();
  const [alias, setAlias] = useState(local.alias ?? comprador.alias);
  const [ciudad, setCiudad] = useState(local.ciudad ?? comprador.ciudad);
  const [foto, setFoto] = useState<string | null>(local.foto ?? null);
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
    setRecorte(URL.createObjectURL(f));
  };

  const guardar = async () => {
    const limpio = alias.trim();
    if (!ALIAS_VALIDO.test(limpio)) {
      setError('Usa entre 3 y 20 caracteres: letras, números, punto o guion bajo.');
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
    local.alias = limpio;
    local.ciudad = ciudad.trim();
    local.foto = foto;
    setGuardando(false);
    avisar('Guardamos tu perfil.');
    alSalir();
  };

  return (
    <form
      className="cw-f3-pila cw-f3-pila--5"
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <h2 className="cl-h2">Editar perfil</h2>
      <div className="cw-f3-foto-fila">
        <Avatar88 texto={iniciales(alias)} foto={foto ?? undefined} cargando={subiendo} />
        <div className="cl-grupo-botones">
          <button className="cl-btn cl-btn--texto" type="button" onClick={() => archivo.current?.click()}>
            Cambiar foto
          </button>
          {foto && (
            <button className="cl-btn cl-btn--texto" type="button" onClick={() => setFoto(null)}>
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
      </div>
      <div className={`cl-campo${error ? ' is-error' : ''}`}>
        <label className="cl-campo__etiqueta" htmlFor={`${id}-alias`}>
          Alias
        </label>
        <div className="cl-entrada">
          <input
            ref={campoAlias}
            id={`${id}-alias`}
            type="text"
            value={alias}
            maxLength={20}
            onChange={(e) => setAlias(e.target.value)}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={`${id}-ayuda${error ? ` ${id}-error` : ''}`}
          />
        </div>
        {error && (
          <p className="cl-campo__error" id={`${id}-error`}>
            <Icono nombre="alerta" tam={16} />
            {error}
          </p>
        )}
        <p className="cl-campo__ayuda" id={`${id}-ayuda`}>
          Entre 3 y 20 caracteres: letras, números, punto o guion bajo.
        </p>
      </div>
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor={`${id}-ciudad`}>
          Ciudad
        </label>
        <div className="cl-entrada">
          <input id={`${id}-ciudad`} type="text" value={ciudad} onChange={(e) => setCiudad(e.target.value)} />
        </div>
      </div>
      <div className="cl-grupo-botones" style={{ marginTop: 24 }}>
        <button className="cl-btn" type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        <button className="cl-btn cl-btn--texto" type="button" onClick={alSalir}>
          Cancelar
        </button>
      </div>

      <Modal
        abierto={recorte !== null}
        alCerrar={() => setRecorte(null)}
        titulo="Foto de perfil"
        pie={
          <>
            <button
              type="button"
              className="cl-btn"
              onClick={() => {
                const url = recorte;
                setRecorte(null);
                setSubiendo(true);
                window.setTimeout(() => {
                  setFoto(url);
                  setSubiendo(false);
                }, 600);
              }}
            >
              Usar foto
            </button>
            <button type="button" className="cl-btn cl-btn--texto" onClick={() => archivo.current?.click()}>
              Elegir otra
            </button>
          </>
        }
      >
        <div className="cw-f3-recorte">
          {recorte && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={recorte} alt="Vista previa de tu foto" />
          )}
        </div>
      </Modal>
    </form>
  );
}

function EsqueletoMiPerfil() {
  return (
    <Cargando etiqueta="Cargando tu perfil">
      <div className="cw-f3-identidad">
        <span className="cl-esqueleto" style={{ width: 88, height: 88, borderRadius: '50%' }} />
        <div className="cw-f3-identidad__texto" style={{ width: 240 }}>
          <Esqueleto alto={28} ancho="70%" />
          <Esqueleto ancho="40%" />
        </div>
      </div>
      <div className="cw-f3-pila" style={{ marginTop: 24 }}>
        <Esqueleto ancho={160} alto={20} />
        <Esqueleto ancho="80%" />
      </div>
      <div className="cw-f3-pila" style={{ marginTop: 24 }}>
        <Esqueleto ancho={160} alto={20} />
        <Esqueleto ancho="60%" />
      </div>
    </Cargando>
  );
}
