'use client';

/** C18 · Intereses en Perfil (diseno/cweb/f1/C18-1440-en-perfil.html). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Categoria } from '@clover/datos-compradores';
import { Dialogo, ErrorCarga, Marco } from '@/locales';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Aviso } from '@/locales/f1/comun';
import { CuadriculaIntereses, CuadriculaInteresesCargando, ERROR_GUARDAR, elegidas } from '@/locales/f1/intereses';

const SECCIONES = [
  { href: '/perfil', texto: 'Mi perfil' },
  { href: '/perfil/privacidad', texto: 'Privacidad' },
  { href: '/perfil/intereses', texto: 'Intereses' },
  { href: '/perfil/cuenta', texto: 'Cuenta y soporte' },
];

function iguales(a: Categoria[], b: Categoria[]) {
  return a.length === b.length && a.every((x) => b.includes(x));
}

export default function PaginaIntereses() {
  const repo = useRepositorio();
  const router = useRouter();
  const { comprador, cargando: cargandoSesion, refrescar } = useSesion();
  const cuenta = useConsulta((r) => r.cuenta(), []);
  // Lo guardado viene de la cuenta hasta que se guarda aquí; lo elegido, de lo guardado hasta que se toca.
  const [guardadasLocal, setGuardadas] = useState<Categoria[] | null>(null);
  const guardadas = guardadasLocal ?? (cuenta.estado === 'listo' ? cuenta.datos.comprador.intereses : null);
  const [valorUsuario, setValor] = useState<Categoria[] | null>(null);
  const valor = valorUsuario ?? guardadas ?? [];
  const [estado, setEstado] = useState<'quieto' | 'guardando' | 'guardado' | 'error'>('quieto');
  const [salirA, setSalirA] = useState<string | null>(null);

  useEffect(() => {
    if (!cargandoSesion && !comprador) router.replace(`/ingresar?volver=${encodeURIComponent('/perfil/intereses')}`);
  }, [cargandoSesion, comprador, router]);


  const cambios = guardadas !== null && !iguales(valor, guardadas);

  useEffect(() => {
    if (!cambios) return;
    const antes = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', antes);
    return () => window.removeEventListener('beforeunload', antes);
  }, [cambios]);

  const guardar = async (): Promise<boolean> => {
    setEstado('guardando');
    try {
      await repo.guardarIntereses(valor);
      setGuardadas(valor);
      setEstado('guardado');
      void refrescar();
      return true;
    } catch {
      setEstado('error');
      return false;
    }
  };

  const irA = (href: string) => (e: React.MouseEvent) => {
    if (!cambios || href === '/perfil/intereses') return;
    e.preventDefault();
    setSalirA(href);
  };

  return (
    <Marco activa="perfil" celular={{ titulo: 'Intereses', atras: '/perfil' }}>
      <div className="cw-pagina">
        <div className="cw-contenedor cw-reticula cw-f1-ajustes">
          <nav className="cw-c3 cw-subnav cw-f1-subnav cw-solo-escritorio" aria-label="Ajustes de Perfil">
            {SECCIONES.map((s) => (
              <Link key={s.href} href={s.href} aria-current={s.href === '/perfil/intereses' ? 'page' : undefined} onClick={irA(s.href)}>
                {s.texto}
              </Link>
            ))}
          </nav>
          <section className="cw-c6 cw-desde5 cw-f1-col">
            <h1 className="cl-h2 cw-solo-escritorio">Intereses</h1>
            <p className="cl-cuerpo cl-texto-2 cw-f1-m8">Elige las categorías de premios que quieres ver primero.</p>
            {estado === 'guardado' && (
              <Aviso tipo="exito" className="cw-f1-m16">
                Guardamos tus intereses.
              </Aviso>
            )}
            <div className="cw-f1-m24">
              {cuenta.estado === 'error' ? (
                <ErrorCarga titulo="No pudimos cargar tus intereses" texto="Revisa tu conexión e inténtalo de nuevo." alReintentar={cuenta.recargar} />
              ) : guardadas === null ? (
                <CuadriculaInteresesCargando />
              ) : (
                <CuadriculaIntereses
                  valor={valor}
                  deshabilitada={estado === 'guardando'}
                  alCambiar={(v) => {
                    setValor(v);
                    if (estado !== 'guardando') setEstado('quieto');
                  }}
                />
              )}
            </div>
            <p className="cl-dato cw-f1-m24" aria-live="polite">
              {elegidas(valor.length)}
            </p>
            {estado === 'error' && (
              <Aviso tipo="error" className="cw-f1-m16">
                {ERROR_GUARDAR}
              </Aviso>
            )}
            {valor.length === 0 && guardadas !== null && (
              <p className="cl-pie cl-texto-2 cw-f1-m16" id="intereses-ayuda">
                Elige al menos una categoría.
              </p>
            )}
            <button
              className="cl-btn cw-f1-m16 cw-f1-btn-guardar"
              type="button"
              disabled={!cambios || valor.length === 0 || estado === 'guardando'}
              aria-describedby={valor.length === 0 ? 'intereses-ayuda' : undefined}
              onClick={guardar}
            >
              {estado === 'guardando' ? 'Guardando…' : 'Guardar'}
            </button>
          </section>
        </div>
      </div>
      <Dialogo
        abierto={salirA !== null}
        alCerrar={() => setSalirA(null)}
        titulo="¿Salir sin guardar?"
        pie={
          <>
            <button
              type="button"
              className="cl-btn cl-btn--texto"
              onClick={() => {
                const destino = salirA;
                setSalirA(null);
                setValor(null);
                if (destino) router.push(destino);
              }}
            >
              Salir sin guardar
            </button>
            <button
              type="button"
              className="cl-btn cl-btn--principal"
              onClick={async () => {
                const destino = salirA;
                setSalirA(null);
                if ((await guardar()) && destino) router.push(destino);
              }}
            >
              Guardar
            </button>
          </>
        }
      >
        <p>Tus cambios en intereses se pierden.</p>
      </Dialogo>
    </Marco>
  );
}
