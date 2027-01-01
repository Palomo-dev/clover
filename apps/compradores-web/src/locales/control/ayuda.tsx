'use client';

/**
 * Hablar con alguien y cómo ayudar a otra persona. Dentro de «Tu control», la línea es la del país de la cuenta; en
 * `/ayuda`, que se comparte y se abre sin cuenta, la del país elegido.
 */
import Link from 'next/link';
import { useState } from 'react';
import { lineaDeAyuda, type TuControl } from '@clover/datos-compradores';
import { useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useControl } from '@/datos/control';
import { useSesion } from '@/datos/proveedor';
import { usePaisApp } from '@/idiomas';
import { Icono, Marco, Pagina } from '@/locales';
import { Migas } from '@/locales/basicos';
import { AyudaCelular, AyudaPublicaCelular, OtraCelular } from '../cuenta-celular/control-paginas';
import { segunPantalla } from '../cuenta-celular/piezas';
import { Encabezado } from '../kit';
import { Avisos, copiar, puedeCompartir } from '../f3/comunes';
import { Filas, MarcoControl, RUTA, conControl, useTexto, type FilaDeControl } from './piezas';

/** La franja con el número en grande: en el celular se marca al tocarlo. */
function FranjaLinea({ numero }: { numero: string }) {
  const t = useTexto();
  const linea = lineaDeAyuda(numero);
  return (
    <section className="cl-bloque cl-bloque--pino cw-ctl__franja cw-ctl__franja--linea">
      <div>
        <h1>{t('No tienes que hacerlo a solas')}</h1>
        <p>{t(numero === '106' ? 'Marca 106 desde cualquier teléfono en Colombia. Es gratis, en reserva y a toda hora. Es del Ministerio de Salud, no de Clover.' : linea.largo)}</p>
        <a className="cl-btn cl-btn--compra" href={linea.marcar}>
          <Icono nombre="celular" tam={20} />
          {t(`Llamar al ${numero}`)}
        </a>
      </div>
      <p className="cw-ctl__cifra" data-largo={numero.length > 4 ? 'si' : undefined}>
        <b>{t(numero)}</b>
      </p>
    </section>
  );
}

function Senales() {
  const t = useTexto();
  return (
    <section className="cw-tarjeta" aria-labelledby="ctl-senales">
      <h2 id="ctl-senales">{t('Señales para parar')}</h2>
      <Filas
        lisa
        filas={[
          { icono: 'banco', titulo: 'Gastas plata de otra cosa', detalle: 'Del arriendo, el mercado o una deuda' },
          { icono: 'historial', titulo: 'Compras para recuperar', detalle: 'Lo que ya gastaste no vuelve con otro boleto' },
          { icono: 'ojo-tachado', titulo: 'Se lo escondes a alguien', detalle: 'O dices que gastaste menos' },
          { icono: 'reloj', titulo: 'Piensas en eso todo el día', detalle: 'Y te cuesta dejarlo' },
        ]}
      />
    </section>
  );
}

function EmpiezaHoy({ estado, otra }: { estado: TuControl['estado']; otra: string }) {
  const t = useTexto();
  const filas: FilaDeControl[] = [
    ...(estado === 'libre' ? [{ icono: 'reloj' as const, titulo: 'Poner un límite', href: `${RUTA}?abrir=limite` }] : []),
    ...(estado === 'autoexclusion'
      ? []
      : [
          { icono: 'pausa' as const, titulo: estado === 'pausa' ? 'Alargar la pausa' : 'Tomar una pausa', href: `${RUTA}?abrir=pausa` },
          { icono: 'bloquear' as const, titulo: 'Autoexclusión', href: `${RUTA}/autoexclusion` },
        ]),
    { icono: 'perfil', titulo: 'Me preocupa otra persona', href: otra },
  ];
  return (
    <section className="cw-tarjeta" aria-labelledby="ctl-hoy">
      <h2 id="ctl-hoy">{t(estado === 'autoexclusion' ? 'Más ayuda' : 'Empieza hoy')}</h2>
      <Filas lisa filas={filas} />
    </section>
  );
}

function Contenido({ control }: { control: TuControl }) {
  const t = useTexto();
  return (
    <MarcoControl titulo="Hablar con alguien" atras={RUTA}>
      <Migas pasos={[{ texto: t('Tu control'), href: RUTA }, { texto: t('Ayuda') }]} />
      <FranjaLinea numero={control.lineaAyuda} />
      <div className="cw-ctl__dos cw-ctl__sigue">
        <Senales />
        <EmpiezaHoy estado={control.estado} otra={`${RUTA}/ayuda-otra`} />
      </div>
    </MarcoControl>
  );
}
export const AyudaJuego = conControl(segunPantalla(AyudaCelular, Contenido), 'Hablar con alguien');

/* ---------- Otra persona ---------- */

function Acompanar({ numero }: { numero: string }) {
  const { t } = useIdioma();
  const linea = lineaDeAyuda(numero);
  const [copiado, setCopiado] = useState(false);
  const compartir = async () => {
    const url = `${window.location.origin}/ayuda`;
    const texto = t('Si comprar boletos dejó de ser un gusto, aquí hay ayuda.');
    if (puedeCompartir()) return void navigator.share({ text: texto, url }).catch(() => undefined);
    await copiar(`${texto} ${url}`, t('Copiamos el enlace'));
    setCopiado(true);
  };
  return (
    <div className="cw-ctl__dos">
      <section className="cw-tarjeta" aria-labelledby="ctl-acompanar">
        <h2 id="ctl-acompanar">{t('Acompañar')}</h2>
        <Filas
          lisa
          filas={[
            { icono: 'mensajes', titulo: 'Háblalo en calma', detalle: 'Sin regaños y fuera del momento de comprar' },
            { icono: 'banco', titulo: 'No le prestes para boletos', detalle: 'Ni pagues sus deudas de juego' },
            {
              icono: 'celular',
              titulo: `Llamen a la ${linea.nombre}`,
              detalle: linea.familia,
              derecha: (
                <a className="cl-btn cl-btn--secundario cl-btn--compacto" href={linea.marcar} aria-label={t(`Llamar a la ${linea.nombre}`)}>
                  {t('Llamar')}
                </a>
              ),
            },
            { icono: 'compartir', titulo: copiado ? 'Enlace copiado' : 'Comparte esta ayuda', detalle: 'Le llega el enlace, no quién lo pidió', alElegir: () => void compartir() },
          ]}
        />
      </section>
      <section className="cw-tarjeta" aria-labelledby="ctl-menor">
        <h2 id="ctl-menor">{t('Si es menor de edad')}</h2>
        <p>{t('En Clover no puede haber cuentas de menores. Cuéntanos y la cerramos.')}</p>
        <Link className="cl-btn cl-btn--secundario cl-btn--bloque cw-ctl__reportar" href={`/perfil/cuenta/reclamo?tipo=cuenta&texto=${encodeURIComponent(t('Creo que esta cuenta es de una persona menor de edad: '))}`}>
          <Icono nombre="reportar" tam={20} />
          {t('Reportar una cuenta')}
        </Link>
        <p className="cw-apoyo">{t('Por reserva no te decimos si alguien tiene cuenta, límites o autoexclusión.')}</p>
      </section>
    </div>
  );
}

function Otra({ control }: { control: TuControl }) {
  const t = useTexto();
  return (
    <MarcoControl titulo="Otra persona" atras={`${RUTA}/ayuda`}>
      <Migas pasos={[{ texto: t('Ayuda'), href: `${RUTA}/ayuda` }, { texto: t('Otra persona') }]} />
      <Encabezado titulo={t('Cómo ayudar a alguien')} apoyo={t('La autoexclusión solo la puede pedir cada quien. Tú sí puedes acompañar.')} />
      <Acompanar numero={control.lineaAyuda} />
    </MarcoControl>
  );
}
export const AyudaOtra = conControl(segunPantalla(OtraCelular, Otra), 'Cómo ayudar a alguien');

/* ---------- Sin cuenta ---------- */

/** `/ayuda`: se comparte. Con sesión, la línea es la de la cuenta. */
function AyudaPublicaEscritorio() {
  const t = useTexto();
  const pais = usePaisApp();
  const { comprador } = useSesion();
  const { control } = useControl();
  const paises = useConsulta((r) => r.paises(), []);
  const del = (codigo: string) => (paises.estado === 'listo' ? paises.datos.find((p) => p.codigo === codigo)?.lineaAyuda : undefined);
  const numero = control?.lineaAyuda ?? del(pais) ?? '106';
  const esperando = !control && paises.estado === 'cargando';
  return (
    <Marco activa={null} pie celular={{ titulo: t('Ayuda'), atras: comprador ? RUTA : '/rifas' }}>
      <Pagina className="cw-ctl cw-ctl--publica">
        {esperando ? <div className="cl-esqueleto cw-ctl__espera" style={{ height: 240 }} role="status" aria-label={t('Cargando')} /> : <FranjaLinea numero={numero} />}
        <div className="cw-ctl__dos cw-ctl__sigue">
          <Senales />
          <EmpiezaHoy estado={control?.estado ?? 'libre'} otra="#otra-persona" />
        </div>
        <section id="otra-persona" className="cw-ctl__sigue">
          <h2>{t('Cómo ayudar a alguien')}</h2>
          <Acompanar numero={numero} />
        </section>
      </Pagina>
      <Avisos />
    </Marco>
  );
}
export const AyudaPublica = segunPantalla(AyudaPublicaCelular, AyudaPublicaEscritorio);
