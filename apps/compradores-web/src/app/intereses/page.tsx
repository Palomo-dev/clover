'use client';

/**
 * C18 · Intereses, primer ingreso (`/intereses?volver=<ruta>`): la misma rejilla de Perfil, con «Omitir».
 * Al guardar u omitir vuelve a donde iba la persona; Descubrir ya sale ordenado con lo elegido.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { Categoria } from '@clover/datos-compradores';
import { Icono, Marco, Pagina } from '@/locales';
import { useInvitado } from '@/datos/invitado';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { memoria } from '@/locales/f1/memoria';
import { InteresesInicioCelular } from '@/locales/cuenta-celular/intereses-inicio';
import { useCelular } from '@/locales/cuenta-celular/piezas';
import { elegidos, RejillaIntereses } from '@/locales/f3/intereses';

export default function PaginaInteresesPrimerIngreso() {
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const { comprador, refrescar } = useSesion();
  const invitado = useInvitado();
  const [elegido, setElegido] = useState<Categoria[] | null>(null);
  const celular = useCelular();
  const [estado, setEstado] = useState<'quieto' | 'guardando' | 'error'>('quieto');
  const valor = elegido ?? comprador?.intereses ?? invitado.intereses;

  const seguir = (aviso?: string) => {
    memoria.marcarInteresesVistos();
    if (aviso) memoria.dejarAviso(aviso);
    const volver = params.get('volver');
    router.replace(volver && volver.startsWith('/') && !volver.startsWith('//') ? volver : '/descubrir');
  };

  const guardar = async () => {
    setEstado('guardando');
    try {
      await repo.guardarIntereses(valor);
      void refrescar();
      seguir();
    } catch {
      setEstado('error');
    }
  };

  const omitir = () => seguir('Puedes elegir tus intereses después en Perfil.');

  if (celular) return <InteresesInicioCelular valor={valor} alCambiar={setElegido} estado={estado} guardar={() => void guardar()} omitir={omitir} />;

  return (
    <Marco activa={null} pie sinPestanas>
      <Pagina>
        <div className="cw-p-primer">
          <div className="cw-encabezado">
            <div className="cw-encabezado__texto">
              <h1>¿Qué te gusta?</h1>
              <p>Elige y te mostramos primero esas rifas.</p>
            </div>
            <button type="button" className="cl-enlace cw-p-omitir" onClick={omitir}>
              Omitir
            </button>
          </div>
          <RejillaIntereses valor={valor} alCambiar={setElegido} deshabilitada={estado === 'guardando'} />
          {estado === 'error' && (
            <p className="cl-campo__error cw-p-aire" role="alert">
              <Icono nombre="alerta" tam={16} />
              No pudimos guardar tus intereses. Revisa tu conexión e inténtalo de nuevo.
            </p>
          )}
          <div className="cw-p-guardar">
            <button className="cl-btn" type="button" disabled={valor.length === 0 || estado === 'guardando'} aria-describedby="intereses-cuenta" onClick={() => void guardar()}>
              {estado === 'guardando' ? 'Guardando…' : 'Guardar'}
            </button>
            <span id="intereses-cuenta" aria-live="polite">
              {valor.length === 0 ? 'Elige al menos uno' : elegidos(valor.length)}
            </span>
          </div>
        </div>
      </Pagina>
    </Marco>
  );
}
