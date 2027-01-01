'use client';

/** C22 · Perfil de otro comprador (`/compradores/[alias]`). */
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorDatos, type PerfilComprador } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Casilla } from '@clover/ui-web';
import { Icono, Marco, Migas, Pagina, type Pestana } from '@/locales';
import { EstadoCentrado, EstadoErrorCarga } from '@/locales/kit';
import { Av, Avisos, avisar, compartir, Confirmar, MenuMas } from '@/locales/f3/comunes';
import { EsqueletoPerfil, PerfilBloqueado, perfilPorAlias, PerfilPublico } from '@/locales/f3/perfil-publico';
import { useCelular } from '@/locales/f3/celular';
import { CompradorCelular, MarcoPerfil, PerfilCargando, PerfilNoCargo, PerfilNoEsta } from '@/locales/f3/perfiles-celular';
import { DialogoReportar, useAlBloquear, useReportar } from '@/locales/f3/reportar';
import { DialogoInvitarAGrupo, useEscribirle } from '@/locales/cuenta2026/comunidad';

export default function PaginaPerfilComprador() {
  const { alias: crudo } = useParams<{ alias: string }>();
  const alias = decodeURIComponent(crudo);
  const params = useSearchParams();
  const desde = params.get('desde');
  const comunidad = desde === 'comunidad';
  const activa: Pestana = comunidad ? 'perfil' : desde === 'rifas' || desde === 'perfil' ? desde : 'mensajes';
  const c = useConsulta((repo) => perfilPorAlias(repo, alias), [alias]);
  const noDisponible = c.estado === 'error' && c.error instanceof ErrorDatos && c.error.codigo === 'no_encontrado';

  if (useCelular()) {
    if (c.estado === 'listo') return <Perfil perfil={c.datos} enCelular={activa} />;
    return (
      <MarcoPerfil activa={activa} respaldo={`/${activa}`} sinPestanas>
        {c.estado === 'cargando' ? <PerfilCargando /> : noDisponible ? <PerfilNoEsta texto="La persona cerró su cuenta o cambió su alias." /> : <PerfilNoCargo alReintentar={c.recargar} />}
      </MarcoPerfil>
    );
  }

  const origen = { mensajes: 'Mensajes', rifas: 'Rifas', perfil: 'Perfil', descubrir: 'Descubrir', boletos: 'Boletos' }[activa];

  return (
    <Marco activa={activa} pie celular={{ titulo: 'Perfil', atras: () => window.history.back() }}>
      <Pagina className="cw-llena">
        <Migas pasos={[comunidad ? { texto: 'Tu gente en Clover', href: '/comunidad' } : { texto: origen, href: `/${activa}` }, { texto: alias }]} />
        {c.estado === 'cargando' && <EsqueletoPerfil />}
        {noDisponible && (
          <EstadoCentrado
            icono="perfil"
            titulo="Este perfil ya no está"
            texto="La persona cerró su cuenta en Clover o cambió su alias."
            acciones={
              <button type="button" className="cl-btn cl-btn--secundario" onClick={() => window.history.back()}>
                Volver
              </button>
            }
          />
        )}
        {c.estado === 'error' && !noDisponible && <EstadoErrorCarga titulo="No cargó este perfil" alReintentar={c.recargar} />}
        {c.estado === 'listo' && <Perfil perfil={c.datos} />}
      </Pagina>
      <DialogoReportar />
      <Avisos />
    </Marco>
  );
}

function Perfil({ perfil, enCelular }: { perfil: PerfilComprador; /** Pestaña de la que se llegó: con ella sale la versión de la app. */ enCelular?: Pestana }) {
  const repo = useRepositorio();
  const router = useRouter();
  const reportar = useReportar();
  const { comprador, refrescar } = useSesion();
  const [siguiendoElegido, setSiguiendo] = useState<boolean | null>(null);
  const [bloqueadoElegido, setBloqueado] = useState<boolean | null>(null);
  const [preguntaBloquear, setPreguntaBloquear] = useState(false);
  const [preguntaDejar, setPreguntaDejar] = useState(false);
  const [preguntaDesbloquear, setPreguntaDesbloquear] = useState(false);
  const [reportarTambien, setReportarTambien] = useState(false);
  const [invitar, setInvitar] = useState(false);
  const escribirle = useEscribirle();
  useAlBloquear(perfil.id, () => setBloqueado(true));
  const priv = useConsulta(async (r) => (comprador ? r.privacidad() : null), [comprador?.id]);

  // Lo que dicen los datos, hasta que la persona cambie algo aquí.
  const siguiendo = siguiendoElegido ?? perfil.loSigo ?? Boolean(comprador?.siguiendo.includes(perfil.id));
  const bloqueado = bloqueadoElegido ?? Boolean(priv.datos?.bloqueados.some((b) => b.id === perfil.id));

  /** Bloquear, reportar o invitar piden cuenta; al ingresar vuelve aquí. */
  const cuenta = (hacer: () => void) =>
    comprador ? hacer() : router.push(`/ingresar?volver=${encodeURIComponent(`/compradores/${encodeURIComponent(perfil.alias)}`)}`);

  const seguir = async (si: boolean) => {
    setSiguiendo(si);
    try {
      await repo.seguir(perfil.id, si);
      void refrescar();
      if (si && enCelular && comprador) avisar(perfil.meSigue ? `Ahora ${perfil.alias} y tú son amigos.` : `Ahora sigues a ${perfil.alias}`);
    } catch {
      setSiguiendo(!si);
      avisar('No pudimos guardar el cambio. Intenta de nuevo.', 'error');
    }
  };

  const bloquear = async () => {
    setPreguntaBloquear(false);
    try {
      await repo.bloquear(perfil.id);
      setBloqueado(true);
      if (enCelular) avisar(`Bloqueaste a ${perfil.alias}.`);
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

  const capas = (
    <>
      <DialogoInvitarAGrupo abierto={invitar} alCerrar={() => setInvitar(false)} persona={perfil} yaEsta={(perfil.grupos ?? []).map((g) => g.id)} />
      <Confirmar
        abierto={preguntaDejar}
        alCerrar={() => setPreguntaDejar(false)}
        titulo={`¿Dejar de seguir a ${perfil.alias}?`}
        texto={enCelular ? 'Si te escribe, le llega como solicitud. No le avisamos.' : 'Dejan de ser amigos. Si te escribe, le llega como solicitud. No le avisamos.'}
        confirmar={{
          texto: 'Dejar de seguir',
          alElegir: () => {
            setPreguntaDejar(false);
            void seguir(false);
          },
        }}
      />
      <Confirmar
        abierto={preguntaBloquear}
        alCerrar={() => setPreguntaBloquear(false)}
        titulo={`¿Bloquear a ${perfil.alias}?`}
        texto="No podrá escribirte, ver tu perfil ni invitarte a grupos. No le avisamos."
        peligro
        confirmar={{ texto: 'Bloquear', alElegir: () => void bloquear() }}
      >
        <Casilla marcada={reportarTambien} alCambiar={setReportarTambien}>
          Reportar también este perfil
        </Casilla>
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

  if (enCelular)
    return (
      <CompradorCelular
        perfil={perfil}
        activa={enCelular}
        sigue={siguiendo}
        bloqueado={bloqueado}
        alSeguir={() => void seguir(true)}
        alDejar={() => setPreguntaDejar(true)}
        alEscribir={() => cuenta(() => void escribirle(perfil.id))}
        alInvitar={() => cuenta(() => setInvitar(true))}
        alCompartir={() => void compartir(`/compradores/${encodeURIComponent(perfil.alias)}`, perfil.alias)}
        alReportar={() => reportar('perfil', perfil.id)}
        alBloquear={() => cuenta(() => setPreguntaBloquear(true))}
        alDesbloquear={() => setPreguntaDesbloquear(true)}
        capas={capas}
      />
    );

  return (
    <>
      {bloqueado ? (
        <PerfilBloqueado
          avatar={<Av nombre={perfil.alias} tam={96} siglas={perfil.iniciales} apagado />}
          nombre={perfil.alias}
          texto={`Bloqueaste a ${perfil.alias}. No puede escribirte ni ver tu perfil.`}
          alDesbloquear={() => setPreguntaDesbloquear(true)}
        />
      ) : (
        <PerfilPublico
          perfil={perfil}
          acciones={
            <>
              {perfil.aceptaMensajes && (
                <button type="button" className="cl-btn" onClick={() => void escribirle(perfil.id)}>
                  <Icono nombre="mensajes" tam={20} />
                  Escribirle
                </button>
              )}
              <button
                type="button"
                className={`cl-btn${siguiendo || perfil.aceptaMensajes ? ' cl-btn--secundario' : ''}`}
                aria-pressed={siguiendo}
                onClick={() => (siguiendo && perfil.meSigue ? setPreguntaDejar(true) : void seguir(!siguiendo))}
              >
                <Icono nombre={siguiendo ? 'siguiendo' : 'seguir'} tam={20} />
                {siguiendo ? (perfil.meSigue ? 'Amigos' : 'Siguiendo') : perfil.meSigue ? 'Seguir también' : 'Seguir'}
              </button>
              <span className="cw-p-cabeza__par">
                <button type="button" className="cl-btn cl-btn--secundario" onClick={() => cuenta(() => setInvitar(true))}>
                  <Icono nombre="usuarios" tam={20} />
                  Invitar
                </button>
                <MenuMas
                clase="cl-btn-icono cl-btn-icono--relleno"
                ancho={288}
                opciones={[
                  { texto: 'Compartir perfil', icono: 'compartir', alElegir: () => void compartir(`/compradores/${encodeURIComponent(perfil.alias)}`, perfil.alias) },
                  { texto: 'Reportar perfil', icono: 'reportar', alElegir: () => reportar('perfil', perfil.id) },
                  { texto: 'Bloquear', icono: 'bloquear', alElegir: () => cuenta(() => setPreguntaBloquear(true)) },
                ]}
                />
              </span>
              {(!perfil.aceptaMensajes || perfil.notaMensajes) && <p className="cw-m-letra">{perfil.notaMensajes ?? `${perfil.alias} solo recibe mensajes de personas que sigue.`}</p>}
            </>
          }
        />
      )}
      {capas}
    </>
  );
}
