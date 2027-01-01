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
import { Marco, Migas, Pagina } from '@/locales';
import { AvisoFlotante, Cargando, EstadoErrorCarga, Esqueleto } from '@/locales/kit';
import { Esperando, NoCargo } from '@/locales/cuenta-celular/piezas';
import { useMedia } from '@/locales/f1/comun';
import { MarcoCompraCelular } from '@/locales/f1/compra-celular';
import { avisar } from '@/locales/f3/comunes';
import { useExigirSesion } from '@/locales/f3/sesion';
import { RegistroJugador } from '@/locales/registro/registro';
import type { VistaRegistro } from '@/locales/registro/registro-datos';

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

  const movil = useMedia('(max-width: 767px)');
  if (movil) {
    const atras = '/perfil/cuenta';
    return registro.estado === 'listo' ? (
      <RegistroJugador
        contexto="perfil"
        comprador={comprador}
        estado={registro.datos}
        vista={vista}
        alTerminar={() => {
          avisar(registro.datos.requiereConfirmacion ? 'Listo, tus datos quedaron confirmados.' : 'Guardamos tus datos.');
          router.push(atras);
        }}
        marco={{ atras }}
      />
    ) : (
      <MarcoCompraCelular titulo="Tus datos" atras={atras}>
        {registro.estado === 'error' ? <NoCargo titulo="No pudimos cargar tus datos" alReintentar={registro.recargar} /> : <Esperando etiqueta="Cargando tus datos" altos={[40, 200, 56]} />}
      </MarcoCompraCelular>
    );
  }
  return (
    <Marco activa="perfil" pie celular={{ titulo: 'Tus datos de registro', atras: '/perfil/cuenta' }}>
      <Pagina>
        <Migas pasos={[{ texto: 'Perfil', href: '/perfil' }, { texto: 'Cuenta y soporte', href: '/perfil/cuenta' }, { texto: 'Tus datos de registro' }]} />
        {registro.estado === 'listo' ? (
          <RegistroJugador
            key={vuelta}
            contexto="perfil"
            comprador={comprador}
            estado={registro.datos}
            ensayo={demo === 'ensayo'}
            vista={vista}
            pasoManual={pasoManual}
            alTerminar={(e) => {
              registro.poner(e);
              setVuelta((v) => v + 1);
              setAviso('Guardamos tus datos.');
              if (vista) router.replace('/perfil/registro');
            }}
          />
        ) : registro.estado === 'error' ? (
          <EstadoErrorCarga titulo="No pudimos cargar tus datos" alReintentar={registro.recargar} />
        ) : (
          <Cargando>
            <Esqueleto alto={320} />
          </Cargando>
        )}
      </Pagina>
      {aviso && <AvisoFlotante texto={aviso} icono="check-circulo" alCerrar={cerrarAviso} />}
    </Marco>
  );
}
