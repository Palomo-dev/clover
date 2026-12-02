'use client';

/**
 * Tus datos de registro (`/perfil/registro`), desde C16: ver o actualizar los datos que pide la norma de
 * Coljuegos (§3.3.2.1). Sin registro, se completa aquí igual que en la compra; si toca confirmarlos
 * (cada 12 meses), primero «¿Tus datos siguen igual?». Revisión: `?vista=` (ver `RegistroJugador`).
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import type { EstadoRegistro } from '@clover/datos-compradores';
import { useConsulta, useDemo } from '@/datos/consulta';
import { ensayo } from '@/datos/proveedor';
import { Cargando, ErrorCarga, Esqueleto, Marco, Migas, Pagina } from '@/locales';
import { AvisoFlotante } from '@/locales/f1/comun';
import { useExigirSesion } from '@/locales/f3/sesion';
import { RegistroJugador, type VistaRegistro } from '@/locales/registro/registro';

export default function PaginaRegistroPerfil() {
  const router = useRouter();
  const params = useSearchParams();
  const demo = useDemo();
  const { comprador } = useExigirSesion('/perfil/registro');
  const vista = params.get('vista') as VistaRegistro | null;
  const pasoManual = Number(params.get('paso')) || undefined;
  const registro = useConsulta<EstadoRegistro>((r) => r.estadoRegistro(), [comprador?.id], { activa: Boolean(comprador) });
  const [vuelta, setVuelta] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const cerrarAviso = useCallback(() => setAviso(null), []);

  return (
    <Marco activa="perfil" celular={{ titulo: 'Tus datos de registro', atras: '/perfil/cuenta' }}>
      <Pagina className="cw-reg-pagina">
        <Migas pasos={[{ texto: 'Perfil', href: '/perfil' }, { texto: 'Cuenta y soporte', href: '/perfil/cuenta' }, { texto: 'Tus datos de registro' }]} />
        <div className="cw-reg-perfil">
          {registro.estado === 'listo' ? (
            <RegistroJugador
              key={vuelta}
              contexto="perfil"
              comprador={comprador}
              estado={registro.datos}
              ensayo={ensayo || demo === 'ensayo'}
              vista={vista}
              pasoManual={pasoManual}
              alTerminar={(e) => {
                registro.poner(e);
                setVuelta((v) => v + 1);
                // [pendiente de comp/]
                setAviso('Guardamos tus datos.');
                if (vista) router.replace('/perfil/registro');
              }}
            />
          ) : registro.estado === 'error' ? (
            <ErrorCarga titulo="No pudimos cargar tus datos" texto="Revisa tu conexión e inténtalo de nuevo." alReintentar={registro.recargar} />
          ) : (
            <Cargando>
              <div className="cw-f1-form cw-f1-col" style={{ gap: 12 }}>
                <Esqueleto alto={32} ancho="60%" />
                <Esqueleto alto={16} />
                <Esqueleto alto={200} />
              </div>
            </Cargando>
          )}
        </div>
      </Pagina>
      <AvisoFlotante texto={aviso} tipo="exito" alCerrar={cerrarAviso} />
    </Marco>
  );
}
