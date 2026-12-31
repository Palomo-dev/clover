'use client';

/**
 * El boleto de C10: la pieza `Boleto` de ui-web, horizontal desde 768 y vertical en celular, con el estado del sello
 * público en el talón; y «Guardar la imagen», que lo dibuja en un lienzo.
 */
import { fecha, nombreLoteria, nivelDe, pesos, type Boleto as DatosBoleto, type EstadoSello, type Rifa, type Rifador } from '@clover/datos-compradores';
import { Boleto, TEXTO_NIVEL, type EstadoBoleto as EstadoPieza } from '@clover/ui-web';
import { Icono } from '@/locales';

const ESTADO: Record<DatosBoleto['estado'], EstadoPieza> = {
  en_venta: 'vigente',
  sorteo_pendiente: 'por-confirmar',
  ganador: 'ganador',
  no_ganador: 'no-ganador',
};

const SELLO: Record<EstadoSello, string> = { sellado: 'Sellado', sellando: 'En camino', demorado: 'Demorado' };

type RifaBoleto = Pick<Rifa, 'nombre' | 'fechaSorteo' | 'loteria' | 'garantias' | 'nivel' | 'cambioFecha'>;
type BoletoDatos = Pick<DatosBoleto, 'numero' | 'titular' | 'valor' | 'moneda' | 'codigo' | 'codigoCorto' | 'estado'>;

export function BoletoTalon({
  boleto,
  rifa,
  rifador,
  sello,
  alAbrirQr,
  alCopiar,
}: {
  boleto: BoletoDatos;
  rifa: RifaBoleto;
  rifador: Pick<Rifador, 'nombre'>;
  /** Cómo va el sello público, si el boleto lo tiene. */
  sello?: EstadoSello | null;
  alAbrirQr: () => void;
  alCopiar: () => void;
}) {
  const codigo = boleto.codigoCorto ?? boleto.codigo;
  const lineaSello = sello && (
    <span className="cw-boleto-2026__sello">
      <Icono nombre={sello === 'sellado' ? 'check' : 'reloj'} tam={16} />
      Sello público · {SELLO[sello]}
    </span>
  );
  const comun = {
    numero: boleto.numero,
    rifa: rifa.nombre,
    rifador: rifador.nombre,
    sorteo: fecha(rifa.fechaSorteo),
    ...(rifa.cambioFecha ? { sorteoAntes: fecha(rifa.cambioFecha.antes) } : {}),
    valor: pesos(boleto.valor, boleto.moneda),
    titular: boleto.titular,
    loteria: nombreLoteria(rifa.loteria),
    nivel: nivelDe(rifa),
    estado: ESTADO[boleto.estado],
    alAbrirQr,
  };
  return (
    <>
      <div className="cw-solo-escritorio">
        <Boleto
          {...comun}
          orientacion="horizontal"
          className="cw-boleto-2026"
          acciones={
            <p className="cw-boleto-2026__codigo">
              <small>Código verificable</small>
              <b>{codigo}</b>
              {lineaSello}
            </p>
          }
        />
      </div>
      <div className="cw-solo-celular">
        <Boleto {...comun} className="cw-boleto-2026" codigo={codigo} alCopiar={alCopiar} {...(lineaSello ? { acciones: lineaSello } : {})} />
      </div>
    </>
  );
}

/** «Guardar la imagen»: dibuja el boleto horizontal en un lienzo y lo descarga como PNG. Todo pasa en el navegador. */
export async function descargarBoleto(boleto: BoletoDatos, rifa: RifaBoleto, rifador: Pick<Rifador, 'nombre'>): Promise<void> {
  const e = 2;
  const [ancho, alto, talon] = [840, 320, 232];
  const cuerpo = ancho - talon;
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho * e;
  lienzo.height = alto * e;
  const c = lienzo.getContext('2d');
  if (!c) return;
  c.scale(e, e);
  // Los colores y la letra salen de los tokens de la página.
  const estilo = getComputedStyle(document.querySelector('.cl-app') ?? document.documentElement);
  const token = (n: string) => estilo.getPropertyValue(n).trim();
  const letra = token('--cl-familia-marca') || 'sans-serif';
  const texto = estilo.fontFamily || 'sans-serif';
  await document.fonts?.ready;
  const gano = boleto.estado === 'ganador';
  const apagado = boleto.estado === 'no_ganador';
  const trebol = token('--cl-protagonista');
  const pino = token('--cl-autoridad');
  const tinta = gano ? 'white' : 'black';

  c.fillStyle = gano ? 'black' : apagado ? token('--cl-superficie-hundida') : trebol;
  c.beginPath();
  c.roundRect(0, 0, cuerpo, alto, [32, 0, 0, 32]);
  c.fill();
  c.fillStyle = 'white';
  c.beginPath();
  c.roundRect(cuerpo, 0, talon, alto, [0, 0, 32, 0]);
  c.fill();
  // Las muescas quedan transparentes, para que se fundan con cualquier fondo.
  c.globalCompositeOperation = 'destination-out';
  for (const y of [0, alto]) {
    c.beginPath();
    c.arc(cuerpo, y, 12, 0, Math.PI * 2);
    c.fill();
  }
  c.globalCompositeOperation = 'source-over';

  const pastilla = (t: string, x: number, fondo: string, color: string) => {
    c.font = `700 13px ${texto}`;
    const w = c.measureText(t).width + 24;
    c.fillStyle = fondo;
    c.beginPath();
    c.roundRect(x, 24, w, 28, 14);
    c.fill();
    c.fillStyle = color;
    c.fillText(t, x + 12, 43);
    return x + w + 8;
  };
  const estado = { en_venta: 'Pagado', sorteo_pendiente: 'Por confirmar', ganador: 'Ganador', no_ganador: 'Sorteado' }[boleto.estado];
  const sigue = pastilla(estado, 28, gano ? trebol : 'black', gano ? 'black' : 'white');
  if (!apagado) pastilla(TEXTO_NIVEL[nivelDe(rifa)], sigue, token('--cl-energia'), pino);

  c.fillStyle = gano ? trebol : apagado ? token('--cl-texto-terciario') : 'black';
  c.font = `800 ${Math.min(148, (cuerpo - 56) / (boleto.numero.length * 0.6))}px ${letra}`;
  c.letterSpacing = '-7px';
  c.fillText(boleto.numero, 22, 178);
  c.letterSpacing = '0px';
  c.fillStyle = tinta;
  c.font = `800 26px ${letra}`;
  c.fillText(rifa.nombre, 28, 222, cuerpo - 56);
  c.fillStyle = gano ? 'white' : pino;
  c.font = `600 14px ${texto}`;
  c.fillText(rifador.nombre, 28, 244, cuerpo - 56);
  c.globalAlpha = 0.2;
  c.fillRect(28, 262, cuerpo - 56, 1);
  c.globalAlpha = 1;
  c.fillText(nombreLoteria(rifa.loteria), 28, 290);
  c.textAlign = 'right';
  c.fillText(fecha(rifa.fechaSorteo), cuerpo - 28, 290);

  const centro = cuerpo + talon / 2;
  c.textAlign = 'center';
  await new Promise<void>((listo) => {
    const img = new Image();
    img.onload = () => {
      c.drawImage(img, centro - 64, 48, 128, 128);
      listo();
    };
    img.onerror = () => listo();
    img.src = '/qr-marcador.svg';
  });
  c.fillStyle = pino;
  c.font = `600 12px ${texto}`;
  c.fillText('Código verificable', centro, 210);
  c.fillStyle = 'black';
  c.font = `800 18px ${letra}`;
  c.fillText(boleto.codigoCorto ?? boleto.codigo, centro, 234, talon - 24);
  c.fillStyle = pino;
  c.font = `600 12px ${texto}`;
  c.fillText('+18 · Juega con responsabilidad', centro, 268, talon - 24);

  const enlace = document.createElement('a');
  enlace.download = `boleto-${boleto.numero}.png`;
  enlace.href = lienzo.toDataURL('image/png');
  enlace.click();
}
