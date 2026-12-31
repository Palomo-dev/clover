'use client';

/**
 * R14 · Pestaña «Compartir»: el enlace, las piezas listas (historia, publicación, mensaje y código QR) y la vista previa.
 * Las imágenes se arman en el navegador (`pieza-imagen.ts`). El nivel de garantías y la línea responsable son fijos.
 */
import { useRef, useState, type ReactNode } from 'react';
import { cifrasEnPalabras, cifrasGanadoras, formatearFecha, formatearPesos, loteria, type Rifa, type Rifador, type TamanoRifa } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, InsigniaVerificado, QrMarcador, TEXTO_NIVEL } from '@clover/ui-web';
import { BarraAccion } from '@/locales/kit';
import { copiarTexto } from './comunes';
import { bajarArchivo, FilaPanel, ListaPanel } from './panel-piezas';
import { imagenPieza, imagenQr } from './pieza-imagen';
import { PortadaPremio } from '@/locales/kit/miniatura';
import { useFotoPremio } from '@/datos/fotos';

export type Pieza = 'historia' | 'publicacion' | 'mensaje' | 'qr';

export const RESPONSABLE = 'Juega con responsabilidad · +18 · Aplican condiciones';

const PIEZAS: { clave: Pieza; icono: NombreIcono; nombre: string; corto: string; apoyo: string; texto: string; medida?: string; compartir: string; archivo?: string }[] = [
  { clave: 'historia', icono: 'celular', nombre: 'Historia', corto: 'Historia', apoyo: 'Vertical', texto: 'Para Instagram, Facebook y estados de WhatsApp.', medida: '1080 × 1920', compartir: 'Compartir la historia', archivo: 'historia' },
  { clave: 'publicacion', icono: 'imagen', nombre: 'Publicación', corto: 'Publicación', apoyo: 'Cuadro 4 a 5', texto: 'Para el muro de Instagram y Facebook.', medida: '1080 × 1350', compartir: 'Compartir la publicación', archivo: 'publicacion' },
  { clave: 'mensaje', icono: 'mensajes', nombre: 'Mensaje', corto: 'Mensaje', apoyo: 'Texto con tu enlace', texto: 'Listo para pegar en WhatsApp o en un correo.', compartir: 'Compartir el mensaje' },
  { clave: 'qr', icono: 'qr', nombre: 'Código QR', corto: 'QR', apoyo: 'Para imprimir', texto: 'Imprímelo o ponlo en tu vitrina.', compartir: 'Compartir el código', archivo: 'codigo-qr' },
];

/** «una Moto…»; si no se sabe el género del premio, dos puntos. */
function premioEnFrase(rifa: Rifa): string {
  return /^(moto|bicicleta|casa|consola|camioneta|nevera|finca)\b/i.test(rifa.titulo) ? ` una ${rifa.titulo}` : `: ${rifa.titulo}`;
}

function conQueSortea(rifa: Rifa): string {
  return rifa.tipoSorteo === 'aleatorio' ? 'número al azar en vivo' : loteria(rifa.loteria).nombre;
}

/** Los renglones del mensaje, con el enlace aparte para resaltarlo. */
export function lineasMensaje(rifa: Rifa): { antes: string[]; enlace: string; legal: string } {
  return {
    antes: [
      `Estoy rifando${premioEnFrase(rifa)}.`,
      `Boleto: ${formatearPesos(rifa.precio)}`,
      `Sorteo: ${formatearFecha(rifa.fechaSorteo)}, ${conQueSortea(rifa)}`,
      rifa.autorizacion ? `Rifa autorizada: ${rifa.autorizacion}.` : 'Rifa verificada por Clover: rifador y premio revisados.',
    ],
    enlace: rifa.enlace,
    legal: RESPONSABLE,
  };
}

export function mensajeDeTexto(rifa: Rifa): string {
  const m = lineasMensaje(rifa);
  return [...m.antes, m.enlace, '', m.legal].join('\n');
}

/** «Ganan las últimas tres cifras del premio mayor.» */
function reglaCorta(rifa: Rifa, tamano: TamanoRifa): string {
  if (rifa.tipoSorteo === 'aleatorio') return `Ganan las últimas ${cifrasEnPalabras(cifrasGanadoras(tamano))} cifras del número al azar.`;
  const r = tamano.regla;
  if (r.tipo === 'ultimas-cifras') return `Ganan las ${r.cifras >= tamano.cifras ? '' : 'últimas '}${cifrasEnPalabras(r.cifras)} cifras del premio mayor.`;
  const serie = r.cifrasSerie === 1 ? 'la última cifra de la serie' : `las últimas ${cifrasEnPalabras(r.cifrasSerie)} cifras de la serie`;
  return `Gana el número que forman ${serie} y las ${cifrasEnPalabras(r.cifrasNumero)} cifras del premio mayor.`;
}

/** Enlace de la rifa con «Copiar». */
export function EnlaceRifa({ enlace, alAvisar }: { enlace: string; alAvisar: (texto: string) => void }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    const pudo = await copiarTexto(enlace);
    setCopiado(pudo);
    alAvisar(pudo ? 'Enlace copiado' : 'No pudimos copiar. Mantén presionado el enlace para copiarlo.');
  };
  return (
    <div className="rw-p-enlace">
      <span aria-label={`Enlace de la rifa: ${enlace}`}>{enlace}</span>
      <Boton compacto onClick={() => void copiar()}>
        {copiado ? 'Copiado' : 'Copiar'}
      </Boton>
    </div>
  );
}

function VistaPieza({ pieza, rifa, rifador, tamano }: { pieza: Pieza; rifa: Rifa; rifador: Rifador; tamano: TamanoRifa }) {
  if (pieza === 'mensaje') {
    const m = lineasMensaje(rifa);
    return (
      <div className="rw-p-mensaje">
        {m.antes.map((l) => (
          <p key={l}>{l}</p>
        ))}
        <p>
          <b>{m.enlace}</b>
        </p>
        <p className="rw-p-mensaje__legal">{m.legal}</p>
      </div>
    );
  }
  if (pieza === 'qr')
    return (
      <div className="rw-p-qr">
        <span className="rw-p-qr__marco">
          <QrMarcador etiqueta={`Código QR de ${rifa.titulo}`} />
        </span>
        <h4>{rifa.titulo}</h4>
        <p>{rifa.enlace}</p>
        <p className="rw-p-qr__legal">{RESPONSABLE}</p>
      </div>
    );
  return (
    <div className={`rw-p-pieza rw-p-pieza--${pieza}`} role="img" aria-label={`${pieza === 'historia' ? 'Historia' : 'Publicación'} de ${rifa.titulo}: ${formatearPesos(rifa.precio)} el boleto, sortea el ${formatearFecha(rifa.fechaSorteo)}, ${conQueSortea(rifa)}. ${RESPONSABLE}`}>
      <PortadaPremio premio={rifa.premio} className="rw-p-pieza__foto" />
      <div className="rw-p-pieza__datos">
        <b className="rw-p-pieza__titulo">{rifa.titulo}</b>
        <b className="rw-p-pieza__precio">{formatearPesos(rifa.precio)} el boleto</b>
        <span className="rw-p-pieza__linea">
          Sortea el {formatearFecha(rifa.fechaSorteo)}
          <span className="rw-solo-celular"> · {rifa.horaSorteo}</span>
        </span>
        {pieza === 'historia' ? (
          <span className="rw-p-pieza__linea rw-solo-celular">
            {conQueSortea(rifa).replace(/^n/, 'N')}. {reglaCorta(rifa, tamano)}
          </span>
        ) : null}
        <span className="rw-p-pieza__pie">
          <span className="rw-p-pieza__linea rw-solo-celular">Rifa de {rifador.nombre}</span>
          <span className="rw-p-pieza__nivel">
            <InsigniaVerificado tamano={16} tono="pino" decorativo />
            {rifa.autorizacion ? `${TEXTO_NIVEL.cinco} · ${rifa.autorizacion}` : TEXTO_NIVEL.verificada}
          </span>
          <span className="rw-p-pieza__legal">{RESPONSABLE}</span>
        </span>
      </div>
    </div>
  );
}

/** Comparte con la hoja del sistema. `false` si el navegador no la tiene; cancelar cuenta como hecho. */
async function hojaDelSistema(datos: ShareData): Promise<boolean> {
  if (typeof navigator.share !== 'function' || (datos.files && !navigator.canShare?.(datos))) return false;
  try {
    await navigator.share(datos);
    return true;
  } catch (e) {
    return e instanceof DOMException && e.name === 'AbortError';
  }
}

export function PestanaCompartir({ rifa, rifador, tamano, piezaInicial = 'historia', alAvisar, aviso }: { rifa: Rifa; rifador: Rifador; tamano: TamanoRifa; piezaInicial?: Pieza; alAvisar: (texto: string) => void; aviso?: ReactNode }) {
  const [pieza, setPieza] = useState<Pieza>(piezaInicial);
  const [haciendo, setHaciendo] = useState<'compartir' | 'descargar' | null>(null);
  const vista = useRef<HTMLDivElement>(null);
  const p = PIEZAS.find((x) => x.clave === pieza) as (typeof PIEZAS)[number];
  const mensaje = mensajeDeTexto(rifa);
  // La misma de la vista previa. La imagen espera a que llegue.
  const foto = useFotoPremio(rifa.premio, 800);
  const esperaFoto = foto.cargando && (pieza === 'historia' || pieza === 'publicacion');

  const crear = async (): Promise<File> => {
    const caja = vista.current as HTMLElement;
    const blob =
      pieza === 'qr'
        ? await imagenQr(caja)
        : await imagenPieza(
            pieza as 'historia' | 'publicacion',
            {
              titulo: rifa.titulo,
              precio: `${formatearPesos(rifa.precio)} el boleto`,
              lineas: [`Sortea el ${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`, conQueSortea(rifa).replace(/^n/, 'N'), rifa.enlace],
              nivel: rifa.autorizacion ? `${TEXTO_NIVEL.cinco} · ${rifa.autorizacion}` : TEXTO_NIVEL.verificada,
              legal: RESPONSABLE,
              foto: foto.url,
            },
            caja,
          );
    return new File([blob], `${p.archivo}-${rifa.id}.png`, { type: 'image/png' });
  };

  const compartir = async () => {
    setHaciendo('compartir');
    try {
      if (pieza === 'mensaje') {
        if (await hojaDelSistema({ title: rifa.titulo, text: mensaje })) return;
        alAvisar((await copiarTexto(mensaje)) ? 'Mensaje copiado' : 'No pudimos copiar el mensaje');
        return;
      }
      const archivo = await crear();
      if (await hojaDelSistema({ title: rifa.titulo, text: mensaje, files: [archivo] })) return;
      const bajo = bajarArchivo(archivo.name, archivo);
      const copio = await copiarTexto(mensaje);
      alAvisar(bajo ? (copio ? 'Imagen descargada y mensaje copiado' : 'Imagen descargada') : 'No pudimos crear la imagen. Intenta de nuevo.');
    } catch {
      alAvisar('No pudimos crear la imagen. Intenta de nuevo.');
    } finally {
      setHaciendo(null);
    }
  };

  const descargar = async () => {
    if (pieza === 'mensaje') {
      alAvisar((await copiarTexto(mensaje)) ? 'Mensaje copiado' : 'No pudimos copiar el mensaje');
      return;
    }
    setHaciendo('descargar');
    try {
      const archivo = await crear();
      alAvisar(bajarArchivo(archivo.name, archivo) ? (pieza === 'qr' ? 'Código descargado' : 'Imagen descargada') : 'No pudimos descargar la imagen');
    } catch {
      alAvisar('No pudimos crear la imagen. Intenta de nuevo.');
    } finally {
      setHaciendo(null);
    }
  };

  const principal = (
    <Boton variante="compra" icono="compartir" cargando={haciendo === 'compartir' || esperaFoto} onClick={() => void compartir()}>
      {p.compartir}
    </Boton>
  );

  return (
    <div className="rw-p-compartir">
      {aviso}
      <h2 className="cl-solo-lector">Compartir la rifa</h2>
      <div className="rw-p-compartir__lista">
        <h3>Enlace de tu rifa</h3>
        <EnlaceRifa enlace={rifa.enlace} alAvisar={alAvisar} />
        <h3 className="rw-solo-escritorio">Piezas listas</h3>
        <ListaPanel etiqueta="Piezas listas" className="rw-solo-escritorio">
          {PIEZAS.map((x) => (
            <FilaPanel key={x.clave} icono={x.icono} titulo={x.nombre} apoyo={x.apoyo} elegida={x.clave === pieza} alElegir={() => setPieza(x.clave)} />
          ))}
        </ListaPanel>
        <p className="rw-p-compartir__nota rw-solo-escritorio">La línea de juego responsable no se puede quitar.</p>
      </div>
      <section className="rw-p-compartir__pieza" aria-label={p.nombre}>
        <div className="rw-p-chips rw-solo-celular" role="group" aria-label="Pieza">
          {PIEZAS.map((x) => (
            <button key={x.clave} type="button" className="cl-chip" aria-pressed={x.clave === pieza} onClick={() => setPieza(x.clave)}>
              {x.corto}
            </button>
          ))}
        </div>
        <h3 className="rw-solo-escritorio">{p.nombre}</h3>
        <p className="rw-p-compartir__para rw-solo-escritorio">
          {p.texto} {p.medida ? `${p.medida}.` : null}
        </p>
        <div ref={vista} className="rw-p-compartir__vista">
          <VistaPieza pieza={pieza} rifa={rifa} rifador={rifador} tamano={tamano} />
        </div>
        <p className="rw-p-compartir__nota rw-solo-celular">{p.medida ? `Sale en ${p.medida}. ` : ''}La línea de juego responsable no se puede quitar.</p>
        <div className="rw-p-compartir__botones">
          <span className="rw-solo-escritorio">{principal}</span>
          <Boton variante="secundario" cargando={haciendo === 'descargar' || esperaFoto} onClick={() => void descargar()}>
            {pieza === 'mensaje' ? 'Copiar el texto' : 'Descargar'}
          </Boton>
        </div>
      </section>
      <div className="rw-p-solo-barra">
        <BarraAccion accion={principal} />
      </div>
    </div>
  );
}
