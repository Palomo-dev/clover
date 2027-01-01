'use client';

/** Dónde está la persona al comprar, en celular: una pantalla completa por caso, con equis para salir, como en la app. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { LugarVenta } from '@clover/datos-compradores';
import { Centrado, MarcoApp } from '@/locales/cuenta-celular/piezas';
import { ciudadDe, useLugar } from './ciudad';
import { nombreCorto, nombreLugar } from './lugar-texto';
import { DialogoActivar, minutos, y, type LugaresDeError, type PasoUbicacion } from './ubicacion-pago';

function NoSeVendeAqui({ lugares, rifaId, conReserva }: { lugares: LugaresDeError; rifaId: string; conReserva: boolean }) {
  const { elegir } = useLugar();
  const { lugar, tuLugar } = lugares;
  const aca = tuLugar?.municipioNombre ? nombreCorto(tuLugar.municipioNombre) : tuLugar?.departamentoNombre;
  const volver = { texto: 'Volver a la rifa', href: `/rifas/${rifaId}` };
  if (!aca) {
    const local = lugar && lugar.tipo !== 'pais';
    return (
      <Centrado
        icono="ubicacion"
        tono="blanca"
        titulo={local ? `Esta rifa solo se vende en ${nombreLugar(lugar)}` : 'Estás fuera de Colombia'}
        texto={`${local ? 'Tu ubicación no está ahí' : 'Esta rifa solo se puede pagar desde Colombia'}. Los boletos que ya compraste siguen siendo tuyos y participan igual.`}
        acciones={[{ texto: 'Ver mis boletos', href: '/boletos' }, volver]}
      />
    );
  }
  return (
    <Centrado
      icono="ubicacion"
      tono="blanca"
      titulo={`${tuLugar?.origen === 'registro' ? 'Vives' : 'Estás'} en ${aca}`}
      texto={`Esta rifa solo se vende en ${lugar ? nombreLugar(lugar) : 'otro lugar'}. ${conReserva ? 'Soltamos tus números y no te cobramos nada.' : 'No apartamos números ni te cobramos nada.'}`}
      acciones={[
        {
          texto: `Ver rifas para ${aca}`,
          href: '/rifas?orden=cerca',
          alTocar: () => {
            if (tuLugar?.municipio && tuLugar.municipioNombre) elegir(ciudadDe({ codigoDane: tuLugar.municipio, nombre: tuLugar.municipioNombre, departamento: tuLugar.departamentoNombre ?? '' }, 'dispositivo'));
          },
        },
        volver,
      ]}
    />
  );
}

/** Confirmar, no se pudo ver, no es exacta o no se vende ahí. */
export function UbicacionCelular({ paso, lugar, rifaId, seg, mirando, alUsar, alCerrar }: { paso: PasoUbicacion; lugar: LugarVenta | undefined; rifaId: string; /** Lo que le queda a la reserva; sin reserva todavía, nada. */ seg?: number | null; mirando: boolean; alUsar: () => void; alCerrar: () => void }) {
  const router = useRouter();
  const [como, setComo] = useState(false);
  const donde = lugar ? nombreLugar(lugar) : 'Colombia';
  const local = lugar !== undefined && lugar.tipo !== 'pais';
  const conReserva = seg !== undefined && seg !== null;
  return (
    <MarcoApp activa={null} centrada cerrar atras={paso.tipo === 'fuera' ? () => router.push(`/rifas/${rifaId}`) : alCerrar}>
      {paso.tipo === 'fuera' ? (
        <NoSeVendeAqui lugares={paso.lugares} rifaId={rifaId} conReserva={conReserva} />
      ) : paso.tipo === 'confirma' ? (
        <Centrado
          icono="ubicacion"
          titulo={`Confirma que estás en ${donde}`}
          texto={local ? 'Esta rifa solo se vende ahí. Miramos tu ubicación al pagar y el rifador no la ve.' : 'Usamos tu ubicación una sola vez, al pagar. El rifador no la ve.'}
          acciones={[
            { texto: 'Usar mi ubicación', alTocar: alUsar, cargando: mirando },
            { texto: 'Ahora no', alTocar: alCerrar },
          ]}
        />
      ) : (
        <>
          <Centrado
            icono="alerta"
            tono="ambar"
            titulo={paso.tipo === 'borde' ? 'No sabemos en qué municipio estás' : 'No pudimos ver tu ubicación'}
            texto={`${
              paso.tipo === 'borde'
                ? `${paso.municipio ? `Estás cerca del límite entre ${y(donde, paso.municipio)}` : 'Tu ubicación llega con poca exactitud'}. Activa la ubicación exacta en el navegador.`
                : 'Actívala en los ajustes del navegador y vuelve a intentarlo.'
            }${minutos(seg)}`}
            acciones={[
              { texto: 'Cómo activarla', alTocar: () => setComo(true) },
              { texto: 'Reintentar', alTocar: alUsar, cargando: mirando },
            ]}
          />
          <DialogoActivar abierto={como} alCerrar={() => setComo(false)} />
        </>
      )}
    </MarcoApp>
  );
}
