'use client';

/**
 * La cabecera de todos los perfiles (C19, C21 y C22) y lo que otros compradores ven de uno.
 * Solo muestra lo que la persona decidió mostrar.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ErrorDatos, fecha, miles, type PerfilComprador, type RepositorioCompradores } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Cargando, Esqueleto, Icono } from '@/locales';
import { PildorasIntereses } from './intereses';
import { useConsulta } from '@/datos/consulta';
import { Av, AvGrupo, FotoMini, miembrosDe } from './comunes';

/** El repositorio busca por id; la ruta usa el alias («andres.m» → «andres-m»). */
export async function perfilPorAlias(repo: RepositorioCompradores, alias: string): Promise<PerfilComprador> {
  try {
    return await repo.perfilComprador(alias);
  } catch (e) {
    if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return repo.perfilComprador(alias.replace(/[._]/g, '-'));
    throw e;
  }
}

/** «Deportes y bicicletas» se muestra «Deportes» en la píldora. */
export function chipInteres(c: string): string {
  return c === 'Deportes y bicicletas' ? 'Deportes' : c;
}

export function notaPrivacidad(p: PerfilComprador): string {
  const partes = ['su alias'];
  if (p.iniciales && p.intereses?.length) partes.push('su foto');
  if (p.intereses?.length) partes.push('sus intereses');
  if (p.siguiendo?.length) partes.push('a quién sigue');
  if (p.premios?.length) partes.push('sus premios');
  if (p.rifas?.length) partes.push('las rifas por las que va');
  if (p.grupos?.length) partes.push('sus grupos');
  if (partes.length === 1) return `${p.alias} eligió mostrar solo su alias.`;
  const ultimo = partes.pop();
  return `${p.alias} eligió mostrar solo ${partes.join(', ')} y ${ultimo}.`;
}

export interface Cifra {
  valor: string;
  texto: string;
  href?: string;
}

export function CabezaPerfil({
  avatar,
  nombre,
  lugar,
  descripcion,
  cifras = [],
  acciones,
}: {
  avatar: ReactNode;
  nombre: string;
  lugar?: string;
  descripcion?: ReactNode;
  cifras?: Cifra[];
  acciones?: ReactNode;
}) {
  return (
    <section className="cw-p-cabeza">
      {avatar}
      <div className="cw-p-cabeza__texto">
        <h1>{nombre}</h1>
        {lugar && <p className="cw-p-cabeza__lugar">{lugar}</p>}
        {descripcion}
        {cifras.length > 0 && (
          <ul className="cw-p-cifras">
            {cifras.map((c) => {
              const dentro = (
                <>
                  <b>{c.valor}</b>
                  <span>{c.texto}</span>
                </>
              );
              return <li key={c.texto}>{c.href ? <Link href={c.href}>{dentro}</Link> : dentro}</li>;
            })}
          </ul>
        )}
      </div>
      {acciones && <div className="cw-p-cabeza__acciones">{acciones}</div>}
    </section>
  );
}

/** Bloque blanco con título y, a la derecha, su enlace. */
export function BloquePerfil({ titulo, accion, children, id }: { titulo?: string; accion?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className="cw-p-bloque" id={id}>
      {titulo && (
        <div className="cw-p-bloque__titulo">
          <h2>{titulo}</h2>
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

/** Renglón de un bloque: foto o ícono, título y apoyo. Con `href`, lleva flecha. */
export function FilaPerfil({ antes, icono, titulo, apoyo, href, despues, className = '' }: { antes?: ReactNode; icono?: NombreIcono; titulo: string; apoyo?: ReactNode; href?: string; despues?: ReactNode; className?: string }) {
  const clase = `cw-p-fila ${className}`.trim();
  const dentro = (
    <>
      {antes ??
        (icono && (
          <span className="cw-p-caja">
            <Icono nombre={icono} tam={24} />
          </span>
        ))}
      <span className="cw-p-fila__texto">
        <b>{titulo}</b>
        {apoyo && <small>{apoyo}</small>}
      </span>
      {despues}
      {href && <Icono nombre="adelante" tam={20} />}
    </>
  );
  return href ? (
    <Link className={clase} href={href}>
      {dentro}
    </Link>
  ) : (
    <div className={clase}>{dentro}</div>
  );
}

/** Franja blanca con ícono: privacidad y avisos quietos. */
export function NotaPerfil({ icono, children }: { icono: NombreIcono; children: ReactNode }) {
  return (
    <p className="cw-p-nota">
      <Icono nombre={icono} tam={20} />
      <span>{children}</span>
    </p>
  );
}

const TuTambien = () => <span className="cl-etiqueta cl-etiqueta--exito">Tú también</span>;

export function PerfilPublico({ perfil, acciones, nota }: { perfil: PerfilComprador; acciones?: ReactNode; /** Reemplaza la nota de lo que eligió mostrar. */ nota?: string }) {
  const intereses = perfil.intereses ?? [];
  const premios = perfil.premios ?? [];
  const siguiendo = perfil.siguiendo ?? [];
  const rifas = perfil.rifas ?? [];
  const grupos = perfil.grupos ?? [];
  const nada = intereses.length + premios.length + siguiendo.length + rifas.length + grupos.length === 0;
  const fotos = useConsulta(
    async (r) => {
      const fichas = await Promise.all(rifas.map((x) => r.rifa(x.id).catch(() => null)));
      return new Map(fichas.flatMap((f) => (f ? [[f.rifa.id, f.rifa] as const] : [])));
    },
    [perfil.id],
  );
  const cifras: Cifra[] = [
    ...(perfil.seguidores !== undefined ? [{ valor: miles(perfil.seguidores), texto: perfil.seguidores === 1 ? 'Seguidor' : 'Seguidores' }] : []),
    ...(grupos.length ? [{ valor: `${grupos.length}`, texto: grupos.length === 1 ? 'Grupo' : 'Grupos' }] : []),
    ...(perfil.enCloverDesde ? [{ valor: `${perfil.enCloverDesde}`, texto: 'En Clover desde' }] : []),
  ];
  return (
    <>
      <CabezaPerfil
        avatar={<Av nombre={perfil.alias} tam={120} siglas={perfil.iniciales} imagen={perfil.foto ?? null} />}
        nombre={perfil.alias}
        {...(perfil.ciudad ? { lugar: perfil.ciudad } : {})}
        cifras={cifras}
        acciones={acciones}
      />
      {perfil.enComun && (
        <p className="cw-p-comun">
          <Icono nombre="usuarios" tam={20} />
          {perfil.enComun}
        </p>
      )}
      {nada && !nota ? (
        <div className="cw-p-reserva">
          <span className="cw-p-caja">
            <Icono nombre="candado" tam={24} />
          </span>
          <div>
            <h2>Prefiere la reserva</h2>
            <p>{notaPrivacidad(perfil)}</p>
          </div>
        </div>
      ) : (
        <>
          <div className={rifas.length > 0 ? 'cw-p-dos cw-p-dos--amigo' : 'cw-p-dos'}>
            {rifas.length > 0 && (
              <BloquePerfil titulo="Va por estas rifas">
                {rifas.map((r) => {
                  const sorteo = r.fechaSorteo ?? fotos.datos?.get(r.id)?.fechaSorteo;
                  return (
                    <FilaPerfil
                      key={r.id}
                      antes={<FotoMini rifa={fotos.datos?.get(r.id)} tam={56} />}
                      titulo={r.nombre}
                      {...(sorteo ? { apoyo: `Sortea ${fecha(sorteo)}` } : {})}
                      href={`/rifas/${r.id}`}
                      {...(r.tuTambien ? { despues: <TuTambien /> } : {})}
                    />
                  );
                })}
                <p className="cw-m-letra cw-p-aire">Decidió mostrarlas. Nunca se ven sus números ni cuánto gasta.</p>
              </BloquePerfil>
            )}
            {grupos.length > 0 && (
              <BloquePerfil titulo="Grupos">
                {grupos.map((g) => (
                  <FilaPerfil
                    key={g.id}
                    antes={<AvGrupo foto={g.foto} nombre={g.nombre} tam={52} />}
                    titulo={g.nombre}
                    {...(g.miembros ? { apoyo: miembrosDe(g.miembros) } : {})}
                    {...(g.tuTambien ? { href: `/mensajes/${g.id}`, despues: <TuTambien /> } : {})}
                  />
                ))}
              </BloquePerfil>
            )}
            {intereses.length > 0 && (
              <BloquePerfil titulo="Le interesan">
                <PildorasIntereses intereses={intereses} />
              </BloquePerfil>
            )}
            {premios.length > 0 && (
              <BloquePerfil titulo="Premios ganados">
                {premios.map((p) => (
                  <FilaPerfil key={p.rifa} icono="premio" titulo={p.rifa} apoyo={`Sorteo ${fecha(p.fecha)}`} />
                ))}
              </BloquePerfil>
            )}
            {siguiendo.length > 0 && (
              <BloquePerfil titulo="Sigue a">
                <ul className="cw-p-gente">
                  {siguiendo.slice(0, 5).map((n) => (
                    <li key={n}>
                      <Av nombre={n} tam={52} rifador={/S\.A\.S\.?$/i.test(n)} />
                      <span>{n.replace(/ S\.A\.S\.?$/i, '')}</span>
                    </li>
                  ))}
                </ul>
              </BloquePerfil>
            )}
          </div>
          <NotaPerfil icono={nota ? 'ojo-tachado' : 'candado'}>{nota ?? notaPrivacidad(perfil)}</NotaPerfil>
        </>
      )}
    </>
  );
}

export function EsqueletoPerfil({ etiqueta = 'Cargando perfil', children }: { etiqueta?: string; children?: ReactNode }) {
  return (
    <Cargando etiqueta={etiqueta}>
      <div className="cw-p-cabeza">
        <span className="cl-esqueleto cw-p-esq-avatar" />
        <div className="cw-p-cabeza__texto cw-esq-pila">
          <Esqueleto alto={40} ancho="min(320px, 100%)" />
          <Esqueleto ancho={140} />
          <Esqueleto alto={32} ancho="min(360px, 100%)" />
        </div>
        <div className="cw-p-cabeza__acciones">
          <span className="cl-esqueleto cw-p-esq-boton" />
          <span className="cl-esqueleto cw-p-esq-boton" />
        </div>
      </div>
      {children ?? (
        <div className="cw-p-dos">
          <span className="cl-esqueleto cw-p-esq-bloque" />
          <span className="cl-esqueleto cw-p-esq-bloque" />
        </div>
      )}
    </Cargando>
  );
}

/** Perfil de alguien a quien la persona bloqueó: solo queda desbloquear o volver. */
export function PerfilBloqueado({ avatar, nombre, texto, alDesbloquear }: { avatar: ReactNode; nombre: string; texto: string; alDesbloquear: () => void }) {
  return (
    <div className="cw-estado">
      {avatar}
      <h1 className="cw-estado__titulo">{nombre}</h1>
      <p className="cw-estado__texto" role="status">
        {texto}
      </p>
      <div className="cw-estado__acciones">
        <button type="button" className="cl-btn" onClick={alDesbloquear}>
          Desbloquear
        </button>
        <button type="button" className="cl-btn cl-btn--secundario" onClick={() => window.history.back()}>
          Volver
        </button>
      </div>
    </div>
  );
}
