'use client';

/** Bandeja de avisos en una página: la de celular, y «Ver todos» desde la campana. */
import Link from 'next/link';
import { Icono } from '@clover/ui-web';
import { Marco, Pagina } from '@/locales';
import { useExigirSesion } from '@/locales/f3/sesion';
import { Encabezado } from '@/locales/kit';
import { AvisosCelular } from '@/locales/cuenta-celular/avisos';
import { useCelular } from '@/locales/cuenta-celular/piezas';
import { ListaAvisos } from '@/locales/cuenta2026/avisos';

const Ajustes = ({ clase }: { clase: string }) => (
  <Link className={clase} href="/perfil/cuenta#notificaciones" aria-label="Elegir qué avisos recibo">
    <Icono nombre="ajustes" tamano={20} />
    {clase.includes('cl-btn--') && 'Elegir qué recibo'}
  </Link>
);

export default function PaginaAvisos() {
  const { comprador } = useExigirSesion('/avisos');
  const celular = useCelular();
  if (celular) return <AvisosCelular conCuenta={Boolean(comprador)} />;
  return (
    <Marco activa="perfil" pie celular={{ titulo: 'Avisos', atras: '/perfil', acciones: <Ajustes clase="cl-btn-icono" /> }}>
      <Pagina className="cw-bandeja-pagina">
        <Encabezado titulo="Avisos" soloEscritorio acciones={<Ajustes clase="cl-btn cl-btn--secundario" />} />
        {comprador && (
          <div className="cw-tarjeta">
            <ListaAvisos />
          </div>
        )}
      </Pagina>
    </Marco>
  );
}
