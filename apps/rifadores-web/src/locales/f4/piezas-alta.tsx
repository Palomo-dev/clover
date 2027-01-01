'use client';

/** Piezas del alta (R1 a R5): laterales, título, tarjeta de archivo, aviso de red, reglas y dibujos de la cámara. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { aplicarPorcentaje, formatearCantidad, formatearPesos, formatearPorcentaje, type ReglasRifa } from '@clover/datos-rifadores';
import { Bloque, Boton, ElementoLista, Icono, Lista, useIdioma } from '@clover/ui-web';
import { Cargando, Dialogo, Esqueleto } from '@/locales/kit';

/** «Las rifas que creas hoy…»: va en la bienvenida, en las reglas y antes de aceptar. */
export const SIN_OPERADOR = 'Las rifas que creas hoy no tienen todavía autorización de operador. Clover verifica tu identidad y el premio, y aprueba cada rifa antes de publicarla.';
/** La misma nota, con las palabras de la app. */
export const NOTA_AUTORIZACION = 'Las rifas que creas hoy no tienen todavía autorización de operador. Clover verifica tu identidad y el premio, y aprueba cada rifa a mano antes de publicarla.';

type FilaLateral = readonly [icono: NombreIcono, titulo: string, detalle: string];

const TEN_A_MANO: readonly FilaLateral[] = [
  ['perfil', 'Tu cédula original', 'Amarilla con hologramas o digital'],
  ['empresa', 'NIT y certificado de Cámara', 'Solo si rifas como empresa'],
  ['banco', 'Certificación bancaria', 'De menos de 30 días'],
  ['reloj', 'Unos 10 minutos', 'Puedes parar y seguir después'],
];
const SE_REVISA_SOLO: readonly FilaLateral[] = [
  ['documento', 'Leemos tu cédula al instante', 'Nombre, número y fecha, sin que los escribas'],
  ['perfil', 'Comparamos tu cara', 'Con la foto del documento'],
  ['buscar', 'Si algo no cuadra', 'Lo mira una persona de Clover, no una máquina'],
  ['candado', 'Tus fotos se borran', 'A los 90 días'],
];
const TU_PLATA: readonly FilaLateral[] = [
  ['banco', 'Solo a tu nombre', 'El titular debe ser el mismo de tu registro'],
  ['regalo', 'Después de entregar', 'Se libera cuando quien ganó firma el acta'],
  ['candado', 'Con un código', 'Para guardarla o cambiarla'],
  ['reloj', 'Los primeros 7 días', 'Una persona de Clover revisa cada pago'],
];

function Lateral({ titulo, filas }: { titulo: string; filas: readonly FilaLateral[] }) {
  return (
    <Bloque tono="pino" como="div" className="rw-al-lateral">
      <h2>{titulo}</h2>
      <ul>
        {filas.map(([icono, t, d]) => (
          <li key={t}>
            <span className="rw-al-lateral__icono">
              <Icono nombre={icono} tamano={20} />
            </span>
            <p>
              <b>{t}</b>
              <span>{d}</span>
            </p>
          </li>
        ))}
      </ul>
    </Bloque>
  );
}

/** `corto`: sin «Unos 10 minutos», como en la bienvenida. */
export const TenAMano = ({ corto }: { corto?: boolean }) => <Lateral titulo="Ten a mano" filas={corto ? TEN_A_MANO.slice(0, 3) : TEN_A_MANO} />;
export const SeRevisaSolo = () => <Lateral titulo="Casi todo se revisa solo" filas={SE_REVISA_SOLO} />;
export const TuPlata = () => <Lateral titulo="Tu plata, a tu cuenta" filas={TU_PLATA} />;

export function TituloAlta({ children, apoyo }: { children: ReactNode; apoyo?: ReactNode }) {
  return (
    <div className="rw-al-titulo">
      <h1>{children}</h1>
      {apoyo ? <p>{apoyo}</p> : null}
    </div>
  );
}

/** Botones al final de la columna; en celular quedan pegados abajo. */
export function AccionesAlta({ children }: { children: ReactNode }) {
  return <div className="rw-al-acciones">{children}</div>;
}

/** Texto subrayado que toca o navega, con 44 px de alto. */
export function EnlaceAlta({ href, alPresionar, children, etiqueta, deshabilitado }: { href?: string; alPresionar?: () => void; children: ReactNode; etiqueta?: string; deshabilitado?: boolean }) {
  return href ? (
    <Link className="rw-al-enlace" href={href} aria-label={etiqueta}>
      {children}
    </Link>
  ) : (
    <button type="button" className="rw-al-enlace" onClick={alPresionar} aria-label={etiqueta} disabled={deshabilitado}>
      {children}
    </button>
  );
}

export function NotaAlta({ children, icono = 'info' }: { children: ReactNode; icono?: NombreIcono }) {
  return (
    <div className="rw-al-nota">
      <Icono nombre={icono} tamano={20} />
      <p>{children}</p>
    </div>
  );
}

export function AvisoRed({ children }: { children: ReactNode }) {
  return (
    <div className="rw-al-red" role="alert">
      <Icono nombre="sin-red" tamano={20} />
      <p>{children}</p>
    </div>
  );
}

/** Un error que no es de un campo: ícono y frase en rojo. */
export function ErrorAlta({ children }: { children: ReactNode }) {
  return (
    <p className="rw-al-error" role="alert">
      <Icono nombre="alerta" tamano={20} />
      <span>{children}</span>
    </p>
  );
}

/** De dónde sale el documento, en celular: la hoja de la app. Los dos certificados se reciben solo en PDF. */
export function HojaOrigen({ abierto, alCerrar, titulo, detalle, alElegir }: { abierto: boolean; alCerrar: () => void; titulo: string; detalle: string; alElegir: () => void }) {
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo={titulo} className="rw-alta-hoja">
      <p className="rw-al-pie">{detalle}</p>
      <Lista sinLineaFinal>
        <ElementoLista
          icono="documento"
          titulo="Elegir un archivo"
          detalle="Desde tu celular o la nube"
          alPresionar={() => {
            alElegir();
            alCerrar();
          }}
        />
      </Lista>
    </Dialogo>
  );
}

/** El aviso negro de la app, encima de los botones de abajo. Solo en celular. */
export function AvisoFlotante({ children }: { children: ReactNode }) {
  return (
    <p className="rw-alta-flota" role="status">
      <Icono nombre="check" tamano={20} />
      {children}
    </p>
  );
}

export type EstadoCaja = 'normal' | 'sigue' | 'lista' | 'alerta';

/** Tarjeta de un archivo: qué es, cómo va y qué se puede hacer. */
export function TarjetaArchivo({
  estado = 'normal',
  icono,
  titulo,
  detalle,
  avance,
  accion,
  id,
  alPresionar,
}: {
  estado?: EstadoCaja;
  icono?: NombreIcono;
  titulo: string;
  detalle: ReactNode;
  /** Mientras sube. */
  avance?: boolean;
  accion?: ReactNode;
  id?: string;
  /** Vacía, en celular se toca toda la tarjeta. */
  alPresionar?: () => void;
}) {
  const contenido = (
    <>
      <span className={`rw-al-caja is-${estado}`}>
        <Icono nombre={icono ?? (estado === 'lista' ? 'check' : estado === 'alerta' ? 'alerta' : 'documento')} tamano={20} />
      </span>
      <span className="rw-al-archivo__texto">
        <b>{titulo}</b>
        <span role={estado === 'alerta' ? 'alert' : undefined}>{detalle}</span>
        {avance ? <span className="rw-al-avance" aria-hidden="true" /> : null}
      </span>
      {alPresionar ? <Icono nombre="adelante" tamano={20} /> : accion}
    </>
  );
  return alPresionar ? (
    <button type="button" className="rw-al-archivo" id={id} onClick={alPresionar}>
      {contenido}
    </button>
  ) : (
    <div className="rw-al-archivo" id={id}>
      {contenido}
    </div>
  );
}

// ---------------------------------------------------------------- Reglas

export function lasReglas(r: ReglasRifa | undefined): readonly { titulo: string; texto: string }[] {
  const minimo = r ? formatearPorcentaje(r.porcentajes.premioMinimo.valor) : '—';
  return [
    { titulo: `Tu premio vale al menos el ${minimo} del total`, texto: 'Si vendes todo, quien gana recibe un premio que lo vale.' },
    { titulo: 'Premios nuevos y con factura', texto: 'A tu nombre. Nada de dinero, bienes usados, armas, alcohol ni tabaco.' },
    { titulo: `Hasta ${r?.rifasPorMes ?? '—'} rifas por mes`, texto: 'Cuentan por el mes en que envías cada rifa a revisión.' },
    { titulo: `El sorteo, a más de ${r?.diasMinimosSorteo ?? '—'} días`, texto: 'Da tiempo para revisar y vender sin afanes.' },
  ];
}

export function RejillaReglas({ reglas, nivel = 3 }: { reglas: ReglasRifa | undefined; nivel?: 2 | 3 }) {
  const Titulo = nivel === 2 ? 'h2' : 'h3';
  return (
    <ol className="rw-reglas">
      {lasReglas(reglas).map((x, i) => (
        <li key={i}>
          <span className="rw-reglas__n" aria-hidden="true">
            {i + 1}
          </span>
          <div>
            <Titulo>{x.titulo}</Titulo>
            <p>{x.texto}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** La rifa del ejemplo: 1.000 boletos de $ 80.000. */
const EJEMPLO = { boletos: 1000, precio: 80_000 };

export function EjemploMoto({ reglas }: { reglas: ReglasRifa | undefined }) {
  const total = EJEMPLO.boletos * EJEMPLO.precio;
  const minimo = reglas?.porcentajes.premioMinimo.valor;
  return (
    <Bloque tono="menta" className="rw-ejemplo" aria-label="Ejemplo: la rifa de una moto">
      <p className="rw-ejemplo__rotulo">Ejemplo: la rifa de una moto</p>
      <p className="rw-ejemplo__total">{formatearPesos(total)}</p>
      <p className="rw-ejemplo__rotulo">
        {formatearCantidad(EJEMPLO.boletos)} boletos de {formatearPesos(EJEMPLO.precio)}
      </p>
      <p className="rw-ejemplo__fila">
        <span>Premio mínimo, {minimo === undefined ? '—' : formatearPorcentaje(minimo)}</span>
        <b>{minimo === undefined ? '—' : formatearPesos(aplicarPorcentaje(total, minimo))}</b>
      </p>
      <p className="rw-ejemplo__nota">Además pagas la comisión de Clover. Antes de pagar ves el valor en el simulador.</p>
    </Bloque>
  );
}

// ---------------------------------------------------------------- Dibujos

/** Una cédula dibujada: marcador mientras no hay foto. */
export function CedulaDibujada({ borrosa, reverso }: { borrosa?: boolean; reverso?: boolean }) {
  return (
    <span className={`rw-cedula${borrosa ? ' is-borrosa' : ''}${reverso ? ' is-reverso' : ''}`} aria-hidden="true">
      {reverso ? null : (
        <span className="rw-cedula__foto">
          <Icono nombre="perfil" tamano={32} />
        </span>
      )}
      <span className="rw-cedula__lineas">
        <i />
        <i />
        <i />
        <i />
      </span>
    </span>
  );
}

/** `fina`: la de la app, para el celular. */
export function Silueta({ fina }: { fina?: boolean }) {
  return fina ? (
    <svg className="rw-silueta rw-silueta--fina" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="4.2" />
      <path d="M3.8 21.3a8.2 8.2 0 0 1 16.4 0" />
    </svg>
  ) : (
    <svg className="rw-silueta" viewBox="0 0 100 108" aria-hidden="true">
      <circle cx="50" cy="28" r="24" />
      <path d="M4 104c0-26 20-42 46-42s46 16 46 42" />
    </svg>
  );
}

/** La palomita grande de «Ya tenemos tu selfie», mientras no haya foto. */
export function Palomita() {
  return (
    <svg className="rw-alta-palomita" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 12.8l4.8 4.7L20.2 6.4" />
    </svg>
  );
}

/** Frases con chulo de las pantallas de permiso. */
export function Chulos({ textos }: { textos: readonly string[] }) {
  return (
    <div className="rw-alta-chulos">
      {textos.map((t) => (
        <NotaAlta key={t} icono="check">
          {t}
        </NotaAlta>
      ))}
    </div>
  );
}

/** El permiso de notificaciones en celular: a pantalla completa, antes de que pregunte el navegador. */
export function PedirAvisos({ abierto, alSeguir, alCerrar }: { abierto: boolean; alSeguir: () => void; alCerrar: () => void }) {
  const { idioma, t } = useIdioma();
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={idioma === 'es' ? 'Entérate de\ncada venta' : t('Entérate de cada venta')}
      className="rw-alta-capa"
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            {t('Ahora no')}
          </Boton>
          <Boton onClick={alSeguir}>{t('Continuar')}</Boton>
        </>
      }
    >
      <span className="rw-alta-capa__icono">
        <Icono nombre="notificaciones" tamano={48} />
      </span>
      <p>{t('Te avisamos cuando pasa algo que te importa. Tu celular te pedirá el permiso.')}</p>
      <Chulos textos={['Ventas y preguntas de tus rifas', 'Respuestas de las revisiones', 'Sorteos y desembolsos'].map(t)} />
    </Dialogo>
  );
}

/** Lo que se ve mientras llegan los datos de cualquier paso. */
export function CargandoAlta({ etiqueta }: { etiqueta?: string }) {
  return (
    <Cargando {...(etiqueta ? { etiqueta } : {})}>
      <div className="rw-esq-verif">
        <Esqueleto forma="bloque" alto={170} />
        <Esqueleto forma="linea" ancho="60%" alto={26} />
        <Esqueleto forma="bloque" alto={210} />
      </div>
    </Cargando>
  );
}
