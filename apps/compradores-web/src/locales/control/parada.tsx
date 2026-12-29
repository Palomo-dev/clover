'use client';

/** «Tu control» mientras no puede comprar: en pausa, con la autoexclusión activa o esperando para volver. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PERIODO, diaLargo, diaYHora, faltaDePausa, fecha, lineaDeAyuda, pesos, plazosParaAlargar, type RegresoPedido, type TuControl } from '@clover/datos-compradores';
import { useDescargar } from '@/datos/documentos';
import { useRepositorio } from '@/datos/proveedor';
import { Confirmar, avisar } from '../f3/comunes';
import { Centrado, Filas, Franja, MarcoControl, RUTA, SiFalla, TarjetaPaso, lineaEnCorto, useAccion, useReloj, useTexto } from './piezas';

/* ---------- En pausa ---------- */

export function EnPausa({ control }: { control: TuControl }) {
  const t = useTexto();
  const ahora = useReloj(60_000);
  const hasta = control.pausa?.hasta ?? ahora.toISOString();
  const { cifra, resto } = faltaDePausa(ahora, hasta);
  const mayor = control.opciones.pausas[control.opciones.pausas.length - 1];
  return (
    <MarcoControl titulo="Tu control">
      <Franja icono="pausa" titulo="Estás en pausa" texto={`Termina el ${diaYHora(hasta)}.`} cifra={cifra} resto={resto} />
      <div className="cw-ctl__tres cw-ctl__sigue">
        <TarjetaPaso icono="boleto" titulo="Tus boletos" texto={control.porSortear > 0 ? `${control.porSortear} por sortear.` : 'Ninguno por sortear.'} enlace="Ver" href="/boletos" />
        <TarjetaPaso icono="premio" titulo="Tus premios" texto="Se reclaman igual que siempre." enlace="Ver" href="/boletos" />
        <TarjetaPaso icono="documento" titulo="En qué has gastado" texto={control.limites.length > 0 ? 'Tus límites siguen puestos.' : 'Cada compra, mes a mes.'} enlace="Ver" href={`${RUTA}/actividad`} />
      </div>
      <section className="cw-ctl__sigue" aria-labelledby="ctl-mas">
        <h2 id="ctl-mas">{t('¿Necesitas más tiempo?')}</h2>
        <div className="cw-ctl__tres">
          {mayor && <TarjetaPaso icono="pausa" titulo="Alargar la pausa" texto={`Hasta ${mayor.nombre} más.`} enlace="Elegir" href={`${RUTA}?abrir=pausa`} />}
          <TarjetaPaso icono="bloquear" titulo="Autoexclusión" texto="6 meses o más. No se puede acortar." enlace="Cómo funciona" href={`${RUTA}/autoexclusion`} />
          <TarjetaPaso icono="mensajes" titulo="Hablar con alguien" texto={`${lineaEnCorto(control.lineaAyuda)}.`} enlace="Ver ayuda" href={`${RUTA}/ayuda`} />
        </div>
      </section>
    </MarcoControl>
  );
}

/* ---------- Con la autoexclusión activa ---------- */

export function Excluida({ control }: { control: TuControl }) {
  const x = control.autoexclusion;
  if (!x) return null;
  if (x.regreso) return x.regreso.sePuedeConfirmar ? <ConfirmarRegreso regreso={x.regreso} /> : <RegresoEnEspera regreso={x.regreso} />;
  if (x.puedePedirVolver) return <Cumplida control={control} />;
  return <Activa control={control} />;
}

const DURO = { '6_meses': 'Se cumplieron los 6\u00A0meses', '1_ano': 'Se cumplió el año', sin_fecha: 'Se cumplió el tiempo mínimo' } as const;

/** Ya podría volver, pero nada cambia hasta que lo pida. */
function Cumplida({ control }: { control: TuControl }) {
  const router = useRouter();
  const t = useTexto();
  return (
    <MarcoControl titulo="Tu control">
      <Centrado
        icono="fecha"
        titulo={DURO[control.autoexclusion?.plazo ?? '6_meses']}
        texto="Sigue activa hasta que tú decidas. No hay afán: puedes dejarla el tiempo que quieras."
        acciones={[
          {
            texto: 'Seguir sin comprar',
            alElegir: () => {
              avisar(t('Sigue activa. Aquí estamos si necesitas algo'));
              router.push('/boletos');
            },
          },
          { texto: 'Quiero volver a comprar', href: `${RUTA}/volver` },
        ]}
      />
    </MarcoControl>
  );
}

/** Baja la constancia en PDF; también se manda al correo. */
export function useConstancia() {
  const { descargar, ocupado } = useDescargar();
  const t = useTexto();
  const bajar = async () => {
    const fallo = await descargar('/cuenta/control/constancia.pdf');
    if (fallo) avisar(t(fallo), 'error');
  };
  return { bajar: () => void bajar(), ocupado };
}

function Activa({ control }: { control: TuControl }) {
  const t = useTexto();
  const { bajar, ocupado } = useConstancia();
  const x = control.autoexclusion;
  if (!x) return null;
  const alargar = plazosParaAlargar(control);
  const lista = alargar.map((p) => (p.plazo === 'sin_fecha' ? 'sin fecha' : `a ${p.nombre}`)).join(' o ');
  const dias = x.diasRestantes;
  const linea = lineaDeAyuda(control.lineaAyuda);
  return (
    <MarcoControl titulo="Tu control">
      <Franja
        icono="bloquear"
        titulo="Autoexclusión activa"
        texto={x.hasta ? `Del ${fecha(x.desde)} al ${fecha(x.hasta)}. No se puede acortar.` : `Desde el ${fecha(x.desde)}. Desde el ${fecha(x.volverDesde)} puedes pedir volver.`}
        {...(x.hasta && dias !== undefined ? { cifra: String(dias), resto: dias === 1 ? 'día más' : 'días más' } : {})}
      />
      <div className="cw-ctl__tres cw-ctl__sigue">
        <TarjetaPaso icono="documento" titulo="Constancia" texto="PDF. También está en tu correo." enlace="Descargar" alElegir={bajar} ocupado={ocupado} />
        {alargar.length > 0 && <TarjetaPaso icono="mas" titulo="Alargarla" texto={`${lista.charAt(0).toUpperCase()}${lista.slice(1)}.`} enlace="Elegir" href={`${RUTA}/autoexclusion?alargar=si`} />}
        <TarjetaPaso icono="historial" titulo="En qué has gastado" texto="Cada compra, mes a mes." enlace="Ver" href={`${RUTA}/actividad`} />
      </div>
      <section className="cw-ctl__sigue" aria-labelledby="ctl-solas">
        <h2 id="ctl-solas">{t('No tienes que hacerlo a solas')}</h2>
        <div className="cw-ctl__tres">
          <TarjetaPaso icono="celular" titulo={linea.nombre} texto={control.lineaAyuda === '106' ? 'Salud mental, gratis y a toda hora.' : 'Gratis y en reserva.'} enlace="Llamar" href={linea.marcar} externo />
          <TarjetaPaso icono="info" titulo="Más ayuda" texto="Señales, consejos y a quién acudir." enlace="Ver" href={`${RUTA}/ayuda`} />
          <TarjetaPaso icono="mensajes" titulo="Soporte de Clover" texto="Siempre abierto para tus premios." enlace="Escribir" href="/perfil/cuenta/reclamo" />
        </div>
      </section>
    </MarcoControl>
  );
}

/* ---------- Volver ---------- */

function useSeguirSinComprar() {
  const repo = useRepositorio();
  const t = useTexto();
  const a = useAccion();
  const seguir = async () => {
    if (!(await a.hacer(() => repo.cancelarRegreso()))) return false;
    avisar(t('Sigue activa. Aquí estamos si necesitas algo'));
    return true;
  };
  return { ...a, seguir };
}

function RegresoEnEspera({ regreso: r }: { regreso: RegresoPedido }) {
  const t = useTexto();
  const ahora = useReloj(60_000);
  const { ocupado, fallo, seguir } = useSeguirSinComprar();
  const [preguntando, setPreguntando] = useState(false);
  const dias = Math.max(1, Math.ceil((Date.parse(r.confirmarDesde) - ahora.getTime()) / 86_400_000));
  return (
    <MarcoControl titulo="Tu control">
      <Franja icono="reloj" titulo="Pediste volver" texto={`Lo confirmas el ${diaLargo(r.confirmarDesde)}. Mientras tanto no puedes comprar.`} cifra={String(dias)} resto={dias === 1 ? 'día' : 'días'} />
      <div className="cw-ctl__sigue">
        <Filas
          filas={[
            {
              icono: 'reloj',
              titulo: 'Tu límite al volver',
              detalle: `${pesos(r.limite, r.moneda)} por ${PERIODO[r.periodo].nombre}`,
              derecha: (
                <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => setPreguntando(true)}>
                  {t('Mejor sigo sin comprar')}
                </button>
              ),
            },
          ]}
        />
      </div>
      <Confirmar
        abierto={preguntando}
        alCerrar={() => setPreguntando(false)}
        titulo={t('¿Seguir sin comprar?')}
        texto={t('La autoexclusión sigue activa. Si después quieres volver, lo pides otra vez.')}
        confirmar={{ texto: t('Seguir sin comprar'), alElegir: () => void seguir().then((ok) => ok && setPreguntando(false)) }}
        cancelar={t('Dejar el pedido')}
        ocupado={ocupado}
      >
        <SiFalla>{fallo}</SiFalla>
      </Confirmar>
    </MarcoControl>
  );
}

function ConfirmarRegreso({ regreso: r }: { regreso: RegresoPedido }) {
  const repo = useRepositorio();
  const router = useRouter();
  const t = useTexto();
  const { ocupado, fallo, hacer, seguir } = useSeguirSinComprar();
  const limite = `${pesos(r.limite, r.moneda)} por ${PERIODO[r.periodo].nombre}`;
  const volver = async () => {
    if (!(await hacer(() => repo.confirmarRegreso()))) return;
    avisar(t(`Volviste con un límite de ${limite}`));
    router.push('/descubrir');
  };
  return (
    <MarcoControl titulo="Tu control">
      <Centrado
        icono="perfil"
        titulo="¿Quieres volver a comprar?"
        texto={`Vuelves con un límite de ${limite}. Puedes ponerte otra pausa cuando quieras.`}
        nota={`Tienes hasta el ${fecha(r.confirmarHasta)} para responder.`}
        fallo={fallo}
        acciones={[
          { texto: 'Seguir sin comprar', ocupado, alElegir: () => void seguir() },
          { texto: 'Volver a comprar', ocupado, alElegir: () => void volver() },
        ]}
      />
    </MarcoControl>
  );
}
