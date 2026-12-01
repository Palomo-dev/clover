'use client';

/** C22 · Perfil de otro comprador (`/compradores/[alias]`). */
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorDatos, type PerfilComprador } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Cargando, Esqueleto, ErrorCarga, Icono, Marco, Pagina, Vacio, type Pestana } from '@/locales';
import { Avisos, avisar, Confirmar } from '@/locales/f3/comunes';
import { perfilPorAlias, PerfilPublico } from '@/locales/f3/perfil-publico';
import { DialogoReportar, useReportar } from '@/locales/f3/reportar';

export default function PaginaPerfilComprador() {
  const { alias: crudo } = useParams<{ alias: string }>();
  const alias = decodeURIComponent(crudo);
  const params = useSearchParams();
  const desde = params.get('desde');
  const activa: Pestana = desde === 'rifas' || desde === 'perfil' ? desde : 'mensajes';
  const c = useConsulta((repo) => perfilPorAlias(repo, alias), [alias]);
  const noDisponible = c.estado === 'error' && c.error instanceof ErrorDatos && c.error.codigo === 'no_encontrado';

  return (
    <Marco activa={activa} pie celular={{ titulo: alias, atras: () => window.history.back() }}>
      <Pagina className="cw-f3">
        {c.estado === 'cargando' && (
          <Cargando etiqueta="Cargando perfil">
            <section className="cw-reticula cw-f3-cabeza">
              <div className="cw-c8 cw-f3-identidad">
                <span className="cl-esqueleto cw-f3-esq-circulo" />
                <div className="cw-f3-identidad__texto" style={{ paddingTop: 40, width: 240 }}>
                  <Esqueleto alto={28} ancho="100%" />
                </div>
              </div>
              <div className="cw-c4 cw-f3-acciones cw-f3-acciones--apiladas">
                <span className="cl-esqueleto cw-f3-esq-boton" style={{ width: '100%' }} />
                <span className="cl-esqueleto cw-f3-esq-boton" style={{ width: '100%' }} />
              </div>
            </section>
          </Cargando>
        )}
        {noDisponible && <Vacio icono="perfil" titulo="Este perfil ya no está disponible." />}
        {c.estado === 'error' && !noDisponible && <ErrorCarga titulo="No pudimos cargar este perfil." alReintentar={c.recargar} />}
        {c.estado === 'listo' && <Perfil perfil={c.datos} />}
      </Pagina>
      <DialogoReportar />
      <Avisos />
    </Marco>
  );
}

function Perfil({ perfil }: { perfil: PerfilComprador }) {
  const repo = useRepositorio();
  const router = useRouter();
  const reportar = useReportar();
  const { comprador } = useSesion();
  const [siguiendoElegido, setSiguiendo] = useState<boolean | null>(null);
  const [bloqueadoElegido, setBloqueado] = useState<boolean | null>(null);
  const [preguntaBloquear, setPreguntaBloquear] = useState(false);
  const [preguntaDesbloquear, setPreguntaDesbloquear] = useState(false);
  const [reportarTambien, setReportarTambien] = useState(false);
  const priv = useConsulta(async (r) => (comprador ? r.privacidad() : null), [comprador?.id]);

  // Lo que dicen los datos, hasta que la persona cambie algo aquí.
  const siguiendo = siguiendoElegido ?? Boolean(comprador?.siguiendo.includes(perfil.id));
  const bloqueado = bloqueadoElegido ?? Boolean(priv.datos?.bloqueados.some((b) => b.id === perfil.id));

  const escribirle = async () => {
    const lista = await repo.conversaciones().catch(() => []);
    const conv = lista.find((x) => x.tipo === 'comprador' && x.contraparteId === perfil.id);
    router.push(conv ? `/mensajes/${conv.id}` : `/mensajes/nueva?comprador=${perfil.id}`);
  };

  const bloquear = async () => {
    setPreguntaBloquear(false);
    try {
      await repo.bloquear(perfil.id);
      setBloqueado(true);
      avisar(`Bloqueaste a ${perfil.alias}.`);
      if (reportarTambien) reportar('perfil', perfil.id);
    } catch {
      avisar('No pudimos bloquear este perfil. Intenta de nuevo.', 'error');
    }
  };

  const desbloquear = async () => {
    setPreguntaDesbloquear(false);
    await repo.desbloquear(perfil.id).catch(() => undefined);
    setBloqueado(false);
    avisar(`Desbloqueaste a ${perfil.alias}.`);
  };

  return (
    <>
      <PerfilPublico
        perfil={perfil}
        gris={bloqueado}
        bloqueado={
          bloqueado ? (
            <div className="cw-f3-bloqueado">
              <p className="cl-cuerpo">Bloqueaste a {perfil.alias}. No puede escribirte ni ver tu perfil.</p>
              <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setPreguntaDesbloquear(true)}>
                Desbloquear
              </button>
            </div>
          ) : undefined
        }
        acciones={
          bloqueado ? undefined : (
            <>
              {perfil.aceptaMensajes ? (
                <button type="button" className="cl-btn" onClick={() => void escribirle()}>
                  Escribirle
                </button>
              ) : (
                <p className="cl-cuerpo">{perfil.alias} solo recibe mensajes de personas que sigue.</p>
              )}
              <button
                type="button"
                className="cl-btn cl-btn--secundario"
                aria-pressed={siguiendo}
                onClick={() => setSiguiendo(!siguiendo)}
              >
                {siguiendo && <Icono nombre="siguiendo" />}
                {siguiendo ? 'Siguiendo' : 'Seguir'}
              </button>
              <div className="cl-grupo-botones">
                <button type="button" className="cl-btn cl-btn--texto" onClick={() => setPreguntaBloquear(true)}>
                  Bloquear
                </button>
                <button type="button" className="cl-btn cl-btn--texto" onClick={() => reportar('perfil', perfil.id)}>
                  Reportar
                </button>
              </div>
            </>
          )
        }
      />
      <Confirmar
        abierto={preguntaBloquear}
        alCerrar={() => setPreguntaBloquear(false)}
        titulo={`¿Bloquear a ${perfil.alias}?`}
        texto="No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos."
        confirmar={{ texto: 'Bloquear', alElegir: () => void bloquear() }}
      >
        <label className="cl-casilla">
          <input type="checkbox" checked={reportarTambien} onChange={(e) => setReportarTambien(e.target.checked)} />
          <span className="cl-casilla__texto">Reportar también este perfil</span>
        </label>
      </Confirmar>
      <Confirmar
        abierto={preguntaDesbloquear}
        alCerrar={() => setPreguntaDesbloquear(false)}
        titulo={`¿Desbloquear a ${perfil.alias}?`}
        texto="Podrá volver a escribirte según tu privacidad."
        confirmar={{ texto: 'Desbloquear', alElegir: () => void desbloquear() }}
      />
    </>
  );
}
