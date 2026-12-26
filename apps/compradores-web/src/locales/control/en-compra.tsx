'use client';

/** «Tu control» en el resto de la web: al elegir números, al pagar, en una ficha compartida y donde ya no se muestran rifas. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { PERIODO, diaConSemana, diaLargo, diaSinAno, fechaCorta, frenoDe, pesos, seRenueva, trasLaCompra, type FrenoDeCompra, type Rifa } from '@clover/datos-compradores';
import { useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useControl } from '@/datos/control';
import { useRepositorio } from '@/datos/proveedor';
import { Icono, Marco, Pagina } from '@/locales';
import { mensajeError } from '../cuenta2026/regalo-piezas';
import { Modal } from '../f3/comunes';
import { BarraGasto, Centrado, Filas, Frase, MarcoPaso, RUTA, SiFalla, llevas, useTexto } from './piezas';

/* ---------- Al elegir números ---------- */

/** Aparece cuando la compra lo deja cerca del tope, antes de reservar. */
export function CompraCerca({ total, moneda = 'COP' }: { total: number; moneda?: string }) {
  const { control } = useControl();
  const t = useTexto();
  const r = total > 0 ? trasLaCompra(control, total, moneda) : null;
  if (!r) return null;
  const parte = Math.min(100, Math.round(((r.limite.lleva + total) * 100) / r.limite.valor));
  if (parte < 80) return null;
  const pasa = r.queda < 0;
  const { nombre } = PERIODO[r.limite.periodo];
  return (
    <div className="cw-ctl-cerca" aria-live="polite">
      <p>
        <b>{t(pasa ? 'Esta compra pasa tu límite' : `Con esta compra te quedan ${pesos(r.queda, moneda)}`)}</b>
        <small>{t(pasa ? `Te quedan ${pesos(r.limite.queda, moneda)} de ${pesos(r.limite.valor, moneda)} por ${nombre}` : `De tu límite de ${pesos(r.limite.valor, moneda)} por ${nombre}`)}</small>
      </p>
      <BarraGasto porcentaje={parte} etiqueta={`Con esta compra vas en el ${parte} % de tu límite`} />
    </div>
  );
}

/** Por qué no se pudo comprar y qué sí se puede. */
export function DialogoFreno({ freno: f, rifa, alLlevar, alCerrar, llevando }: { freno: FrenoDeCompra; rifa: Rifa; /** Reserva solo esos. */ alLlevar?: (cuantos: number) => void; alCerrar: () => void; llevando?: boolean }) {
  const { t: sin } = useIdioma();
  const t = useTexto();
  const enlace = (texto: string, href: string, principal = false) => (
    <Link className={`cl-btn${principal ? '' : ' cl-btn--secundario'}`} href={href}>
      {sin(texto)}
    </Link>
  );
  const cerrar = (texto: string, principal = false) => (
    <button type="button" className={`cl-btn${principal ? '' : ' cl-btn--secundario'}`} onClick={alCerrar}>
      {sin(texto)}
    </button>
  );
  const dialogo = (titulo: string, pie: ReactNode, children: ReactNode) => (
    <Modal abierto alCerrar={alCerrar} titulo={t(titulo)} pie={pie} ancho={480}>
      {children}
    </Modal>
  );
  if (f.tipo === 'limite') {
    const { Este } = PERIODO[f.periodo];
    const limite = { lleva: f.lleva, valor: f.limite, moneda: f.moneda };
    if (f.alcanzan > 0 && alLlevar)
      return dialogo(
        f.titulo,
        <>
          {enlace('Ver tu límite', RUTA)}
          <button type="button" className="cl-btn cl-btn--compra" disabled={llevando} onClick={() => alLlevar(f.alcanzan)}>
            {t(`Llevar ${f.alcanzan} · ${pesos(f.alcanzan * f.precio, f.moneda)}`)}
          </button>
        </>,
        <div className="cw-ctl__form">
          <p>
            <Frase fuerte={pesos(f.queda, f.moneda)}>{f.mensaje}</Frase>
          </p>
          <div>
            <BarraGasto porcentaje={f.limite > 0 ? (f.lleva * 100) / f.limite : 100} etiqueta={llevas(limite)} />
            <p className="cw-ctl__pie">
              <span>{t(llevas(limite))}</span>
              {f.renuevaEn && <span>{t(seRenueva({ periodo: f.periodo, renuevaEn: f.renuevaEn }))}</span>}
            </p>
          </div>
        </div>,
      );
    const cuando = f.renuevaEn ? diaConSemana(f.renuevaEn) : '';
    return dialogo(
      f.titulo,
      <>
        {enlace('Ver tu límite', RUTA)}
        {cerrar('Entendido', true)}
      </>,
      <>
        <p>
          {f.queda === 0 && cuando ? (
            <Frase fuerte={cuando}>{`${Este} ya gastaste los ${pesos(f.limite, f.moneda)} que decidiste. Puedes volver a comprar el ${cuando}.`}</Frase>
          ) : (
            <Frase fuerte={pesos(f.queda, f.moneda)}>{f.mensaje}</Frase>
          )}
        </p>
        <GuardarRifa rifa={rifa} />
      </>,
    );
  }
  if (f.tipo === 'falta_limite')
    return dialogo(
      'Primero ponte un límite',
      <>
        {cerrar('Ahora no')}
        {enlace('Poner un límite', `${RUTA}?abrir=limite`, true)}
      </>,
      <p>{t(f.mensaje)}</p>,
    );
  if (f.tipo === 'verificacion')
    return dialogo(
      'Falta confirmar tu identidad',
      <>
        {cerrar('Ahora no')}
        {enlace('Escribir a soporte', '/perfil/cuenta/reclamo?tipo=cuenta', true)}
      </>,
      <p>{t(f.mensaje)}</p>,
    );
  return dialogo(
    f.tipo === 'pausa' ? 'Estás en pausa' : 'Autoexclusión activa',
    <>
      {enlace('Ver tu control', RUTA)}
      {cerrar('Entendido', true)}
    </>,
    <p>{t(f.mensaje)}</p>,
  );
}

function GuardarRifa({ rifa }: { rifa: Rifa }) {
  const repo = useRepositorio();
  const { t } = useIdioma();
  const suyas = useConsulta((r) => r.rifasGuardadas().catch((): string[] => []), []);
  const [elegida, setGuardada] = useState<boolean | null>(null);
  const guardada = elegida ?? suyas.datos?.includes(rifa.id) ?? false;
  const [fallo, setFallo] = useState<string | null>(null);
  const alternar = () => {
    setFallo(null);
    repo
      .guardarRifa(rifa.id, !guardada)
      .then(() => setGuardada(!guardada))
      .catch((e: unknown) => setFallo(mensajeError(e, 'No pudimos guardarla. Intenta de nuevo.')));
  };
  return (
    <>
      <Filas
        filas={[
          { icono: 'boleto', titulo: 'Tus boletos siguen en juego', detalle: 'Y si ganas, el premio es tuyo' },
          {
            icono: 'guardar',
            titulo: guardada ? 'Rifa guardada' : 'Guarda esta rifa',
            detalle: `Sortea el ${diaSinAno(rifa.fechaSorteo)}`,
            derecha: (
              <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={alternar}>
                {t(guardada ? 'Quitar' : 'Guardar')}
              </button>
            ),
          },
        ]}
      />
      <SiFalla>{fallo}</SiFalla>
    </>
  );
}

/* ---------- Al pagar ---------- */

/** El límite se llenó mientras pagaba (en el celular, por ejemplo). Nada se cobró. */
export function PagoTope({ freno, total, rifaId }: { freno: FrenoDeCompra; total: number; rifaId: string }) {
  const limite = freno.tipo === 'limite';
  const excluida = freno.tipo === 'autoexclusion';
  const titulo = limite ? 'Esta compra pasa tu límite' : freno.tipo === 'pausa' ? 'Estás en pausa' : excluida ? 'Autoexclusión activa' : freno.tipo === 'falta_limite' ? 'Primero ponte un límite' : 'Falta confirmar tu identidad';
  const texto = limite ? `Te quedan ${pesos(freno.queda, freno.moneda)} ${PERIODO[freno.periodo].este} y esta compra es de ${pesos(total, freno.moneda)}. No se cobró nada.` : `${freno.mensaje} No se cobró nada.`;
  return (
    <MarcoPaso titulo="Pagar" atras={excluida ? '/boletos' : `/rifas/${rifaId}`}>
      <Centrado
        icono="reloj"
        titulo={titulo}
        texto={texto}
        acciones={[excluida ? { texto: 'Ir a mis boletos', href: '/boletos' } : { texto: 'Volver a la rifa', href: `/rifas/${rifaId}` }, { texto: limite ? 'Ver tu límite' : 'Ver tu control', href: RUTA }]}
      />
    </MarcoPaso>
  );
}

/* ---------- Donde ya no hay rifas ---------- */

/** Descubrir y Rifas: en pausa dicen cuándo vuelven; con la autoexclusión activa se va a Boletos. */
export function ConRifas({ seccion, children }: { seccion: 'descubrir' | 'rifas'; children: ReactNode }) {
  const { control } = useControl();
  const router = useRouter();
  const excluida = control?.estado === 'autoexclusion';
  useEffect(() => {
    if (excluida) router.replace('/boletos');
  }, [excluida, router]);
  if (!control || control.estado === 'libre') return children;
  return (
    <Marco activa={excluida ? null : seccion} pie>
      <Pagina className="cw-ctl">
        {!excluida && (
          <Centrado
            icono="pausa"
            titulo="Aquí no hay rifas por ahora"
            texto={`Estás en pausa hasta el ${diaSinAno(control.pausa?.hasta ?? new Date())}. Mientras tanto no te mostramos nada en venta.`}
            acciones={[
              { texto: 'Ver mis boletos', href: '/boletos' },
              { texto: 'Ver mi pausa', href: RUTA },
            ]}
          />
        )}
      </Pagina>
    </Marco>
  );
}

/** Una rifa que le compartieron, en pausa: la puede leer, no comprar. `null` si puede comprar. */
export function SinComprar() {
  const { control } = useControl();
  const t = useTexto();
  if (!control || control.estado === 'libre') return null;
  const excluida = control.estado === 'autoexclusion';
  return (
    <div className="cw-ctl-sin">
      <span className="cl-icono-caja">
        <Icono nombre={excluida ? 'bloquear' : 'pausa'} />
      </span>
      <span className="cw-fila26__texto">
        <b>{t(excluida ? 'Autoexclusión activa' : 'Estás en pausa')}</b>
        <small>{t(excluida ? 'Tus boletos siguen en juego' : `Puedes comprar desde el ${fechaCorta(control.pausa?.hasta ?? '')}`)}</small>
      </span>
      <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href={RUTA} aria-label={t(excluida ? 'Ver tu control' : 'Ver tu pausa')}>
        {t('Ver')}
      </Link>
    </div>
  );
}

/** Le compartieron una rifa y tiene la autoexclusión activa. */
export function RifaOculta({ error }: { error: unknown }) {
  const f = frenoDe(error);
  const hasta = f && 'hasta' in f && f.hasta ? f.hasta : undefined;
  return (
    <Marco activa={null} pie celular={{ atras: '/boletos' }}>
      <Pagina className="cw-ctl">
        <Centrado
          icono="bloquear"
          titulo="No puedes ver esta rifa"
          texto={hasta ? `Tienes la autoexclusión activa hasta el ${diaLargo(hasta)}. Tú lo decidiste y aquí la cumplimos.` : 'Tienes la autoexclusión activa. Tú lo decidiste y aquí la cumplimos.'}
          acciones={[
            { texto: 'Ir a mis boletos', href: '/boletos' },
            { texto: 'Hablar con alguien', href: `${RUTA}/ayuda` },
          ]}
        />
      </Pagina>
    </Marco>
  );
}

/* ---------- En Boletos ---------- */

/** Pasó de cierta cifra y no tiene límite: se le pregunta una vez al mes, nunca bloquea. */
export function AvisoSinLimite() {
  const { control, recargar } = useControl();
  const repo = useRepositorio();
  const router = useRouter();
  const t = useTexto();
  const [cerrado, setCerrado] = useState(false);
  const pregunta = control?.estado === 'libre' ? control.preguntarLimite : undefined;
  if (!control || !pregunta || cerrado) return null;
  const cerrar = () => {
    setCerrado(true);
    void repo
      .preguntaLimiteVista()
      .then(recargar)
      .catch(() => undefined);
  };
  const gastado = pesos(pregunta.gastado, control.moneda);
  return (
    <Modal
      abierto
      alCerrar={cerrar}
      titulo={t('¿Quieres ponerte un límite?')}
      ancho={480}
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={cerrar}>
            {t('Ahora no')}
          </button>
          <button
            type="button"
            className="cl-btn"
            onClick={() => {
              cerrar();
              router.push(`${RUTA}?abrir=limite`);
            }}
          >
            {t('Poner un límite')}
          </button>
        </>
      }
    >
      <p>
        <Frase fuerte={gastado}>{`Este mes llevas ${gastado} en boletos.`}</Frase>
      </p>
      <p className="cw-apoyo">{t('Te lo preguntamos una sola vez al mes. Nadie más lo ve.')}</p>
    </Modal>
  );
}

/** Encima de Boletos con la autoexclusión activa. */
export function BannerExcluido() {
  const { control } = useControl();
  const t = useTexto();
  const x = control?.autoexclusion;
  if (control?.estado !== 'autoexclusion' || !x) return null;
  return (
    <Link className="cl-bloque cl-bloque--menta cw-ctl-banner" href={RUTA}>
      <Icono nombre="bloquear" />
      <span className="cw-fila26__texto">
        <b>{t('Autoexclusión activa')}</b>
        <small>{t(x.hasta && !x.cumplida ? `Hasta el ${diaLargo(x.hasta)}` : 'Hasta que tú decidas')}</small>
      </span>
      <Icono nombre="adelante" tam={20} />
    </Link>
  );
}
