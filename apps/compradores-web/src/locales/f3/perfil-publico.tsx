'use client';

/**
 * Lo que otros compradores ven de un perfil (C22, y «Ver cómo te ven» de C21).
 * Solo muestra lo que la persona decidió mostrar.
 */
import type { ReactNode } from 'react';
import { ErrorDatos, fecha, type PerfilComprador, type RepositorioCompradores } from '@clover/datos-compradores';
import { Icono } from '@/locales';

/** El repositorio busca por id; la ruta usa el alias («andres.m» → «andres-m»). */
export async function perfilPorAlias(repo: RepositorioCompradores, alias: string): Promise<PerfilComprador> {
  try {
    return await repo.perfilComprador(alias);
  } catch (e) {
    if (e instanceof ErrorDatos && e.codigo === 'no_encontrado') return repo.perfilComprador(alias.replace(/[._]/g, '-'));
    throw e;
  }
}

/** «Deportes y bicicletas» se muestra «Deportes» en el chip, como en la especificación. */
export function chipInteres(c: string): string {
  return c === 'Deportes y bicicletas' ? 'Deportes' : c;
}

export function notaPrivacidad(p: PerfilComprador): string {
  const partes = ['su alias'];
  if (p.iniciales && p.intereses?.length) partes.push('su foto');
  if (p.intereses?.length) partes.push('sus intereses');
  if (p.siguiendo?.length) partes.push('a quién sigue');
  if (p.premios?.length) partes.push('sus premios');
  if (partes.length === 1) return `${p.alias} eligió mostrar solo su alias.`;
  const ultimo = partes.pop();
  return `${p.alias} eligió mostrar solo ${partes.join(', ')} y ${ultimo}.`;
}

export function PerfilPublico({
  perfil,
  acciones,
  bloqueado,
  gris,
}: {
  perfil: PerfilComprador;
  /** Columna de acciones (4 col). */
  acciones?: ReactNode;
  /** Lo que reemplaza intereses y nota cuando está bloqueado. */
  bloqueado?: ReactNode;
  gris?: boolean;
}) {
  return (
    <section className="cw-reticula cw-f3-cabeza">
      <div className="cw-c8 cw-f3-pila cw-f3-pila--5">
        <div className="cw-f3-identidad">
          <span className={`cl-avatar cw-f3-avatar-120${gris ? ' cw-f3-avatar-gris' : ''}`} aria-hidden="true">
            {perfil.iniciales}
          </span>
          <div className="cw-f3-identidad__texto cw-f3-identidad__texto--centro">
            <h1 className={`cl-h2${gris ? ' cl-texto-2' : ''}`}>{perfil.alias}</h1>
          </div>
        </div>
        {bloqueado ?? (
          <>
            {perfil.intereses && perfil.intereses.length > 0 && (
              <section className="cw-f3-seccion" style={{ marginTop: 24 }}>
                <h2 className="cl-h3">Intereses</h2>
                <div className="cl-chips cw-f3-chips-lectura">
                  {perfil.intereses.map((i) => (
                    <span key={i} className="cl-chip">
                      {chipInteres(i)}
                    </span>
                  ))}
                </div>
              </section>
            )}
            {perfil.premios && perfil.premios.length > 0 && (
              <section className="cw-f3-seccion">
                <h2 className="cl-h3">Premios ganados</h2>
                {perfil.premios.map((p) => (
                  <p key={p.rifa} className="cl-cuerpo">
                    {p.rifa} · <span className="cw-f3-mono">Sorteo {fecha(p.fecha)}</span>
                  </p>
                ))}
              </section>
            )}
            <p className="cw-f3-nota">
              <Icono nombre="candado" />
              {notaPrivacidad(perfil)}
            </p>
          </>
        )}
      </div>
      {acciones && <div className="cw-c4 cw-f3-acciones cw-f3-acciones--apiladas">{acciones}</div>}
    </section>
  );
}
