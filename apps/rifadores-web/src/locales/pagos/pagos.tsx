'use client';

/**
 * Pagos: dónde está la plata de cada rifa, cuándo te llega y a cuál cuenta.
 * Previas (`?estado=`, solo con el ejemplo): `varias`, `devuelto`, `extracto`, `vacio`, `cargando`, `error`.
 */
import Link from 'next/link';
import { useState } from 'react';
import { formatearFecha, formatearPesos, type ClaveExtracto, type CuentaBancaria, type Extracto as ExtractoDatos } from '@clover/datos-rifadores';
import { Boton, Chip, Etiqueta, Icono } from '@clover/ui-web';
import { descargar } from '@/datos/descargas';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { CampoFecha } from '@/locales/campo-fecha';
import { bajarPdf } from '@/locales/f6/pdf';
import { AvisoFlotante, AvisoSinRed, Cargando, Columnas, Dialogo, Encabezado, EstadoCentrado, horaAhora, letrasDe, MiniaturaPremio, useUltimos } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { ahoraDe, Caja, Renglones } from '@/locales/regalos/comun';
import { useVariante } from '@/locales/variante';
import { escenaPagos, leerPagos, type DatosPagos, type FilaPago } from './datos';

export function Pagos() {
  const variante = useVariante();
  const carga = useDatos(
    async (r) => {
      const hoy = (await ahoraDe(r)).slice(0, 10);
      const d = await leerPagos(r, hoy);
      return { ...(r.origen === 'ejemplo' ? escenaPagos(variante, d) : d), hora: horaAhora() };
    },
    [variante],
  );
  const { datos, viejo } = useUltimos(carga);
  const [extracto, setExtracto] = useState(variante === 'extracto');
  const [aviso, setAviso] = useState('');
  const d = variante === 'cargando' || variante === 'error' ? null : datos;
  const falla = variante === 'error' || (!d && carga.estado === 'error');
  const filas = variante === 'vacio' ? [] : (d?.filas ?? []);

  return (
    <Marco
      activo="pagos"
      claseContenido="rw-cta"
      sinBarra="celular"
      celular={{ atras: '/perfil' }}
      capas={
        <>
          {extracto && d ? <Extracto hoy={d.hoy} alCerrar={() => setExtracto(false)} alAvisar={setAviso} /> : null}
          {aviso ? <AvisoFlotante key={aviso} texto={aviso} icono={aviso.startsWith('No ') ? 'alerta' : 'check'} alCerrar={() => setAviso('')} /> : null}
        </>
      }
    >
      <Encabezado titulo="Pagos" apoyo={d && filas.length ? 'Lo que has vendido y cuándo te llega.' : undefined} />
      {falla ? (
        <EstadoCentrado tono="error" icono="sin-red" nivel={2} titulo="No pudimos cargar tus pagos" texto="Tu plata está bien. Revisa tu conexión e intenta de nuevo." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
      ) : !d ? (
        <Cargando etiqueta="Cargando tus pagos">
          <div className="rw-g-esq rw-pg-esq">
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
          </div>
        </Cargando>
      ) : (
        <>
          {viejo ? <AvisoSinRed hora={d.hora} alReintentar={carga.recargar} /> : null}
          {filas
            .filter((f) => f.falla)
            .map((f) => (
              <section className="rw-pg-falla" role="alert" key={f.rifaId}>
                <Icono nombre="alerta" tamano={24} />
                <div>
                  <h2>Tu banco devolvió el pago de {f.titulo}</h2>
                  <p>La plata sigue segura en Clover. Corrige la cuenta y la enviamos otra vez.</p>
                </div>
                <Boton href="/cuenta/banco" comoEnlace={Link}>
                  Corregir la cuenta
                </Boton>
              </section>
            ))}
          <Columnas ancho={380} etiquetaLateral="Tu cuenta y cómo te pagamos" lateral={<Lateral d={d} falla={filas.some((f) => f.falla)} sinCuenta={filas.length === 0} />}>
            {filas.length === 0 ? (
              <EstadoCentrado
                icono="banco"
                nivel={2}
                titulo="Aquí verás tu plata"
                texto="Cuando vendas el primer boleto, la guardamos hasta que entregues el premio."
                acciones={
                  <Boton variante="compra" href="/crear/premio" comoEnlace={Link}>
                    Crear una rifa
                  </Boton>
                }
              />
            ) : (
              <>
                <Guardado extracto={d.extracto} />
                <div className="rw-pg-cabeza">
                  <h2 className="rw-g-t2">Tus rifas</h2>
                  <Boton variante="texto" icono="descargar" onClick={() => setExtracto(true)}>
                    Descargar extracto
                  </Boton>
                </div>
                <Tabla filas={filas} />
              </>
            )}
          </Columnas>
        </>
      )}
    </Marco>
  );
}

/** Las cuatro cifras del extracto, con los nombres del PDF y del Excel. Manda lo que sigue guardado. */
function Guardado({ extracto }: { extracto: ExtractoDatos }) {
  const cifra = (clave: ClaveExtracto) => extracto.resumen.find((x) => x.clave === clave);
  const guardadas = cifra('guardadas');
  const rifas = extracto.porRifa.filter((f) => f.guardadas > 0).length;
  return (
    <section className="rw-pg-total" aria-label="Tu plata en los últimos 12 meses">
      <div>
        <p>{guardadas?.texto}</p>
        <strong style={letrasDe(formatearPesos(guardadas?.valor ?? 0))}>{formatearPesos(guardadas?.valor ?? 0)}</strong>
        <p>{rifas === 0 ? 'No tienes ventas por liberar' : rifas === 1 ? '1 rifa · se libera cuando entregas el premio' : `${rifas} rifas · se liberan cuando entregas cada premio`}</p>
      </div>
      <div>
        <dl>
        {(['te_queda', 'vendido', 'transferido'] as const).map((k) => {
          const x = cifra(k);
          return x ? (
            <div key={k}>
              <dt>{x.texto}</dt>
              <dd>{formatearPesos(x.valor)}</dd>
            </div>
          ) : null;
        })}
        </dl>
        <p>Últimos 12 meses</p>
      </div>
    </section>
  );
}

function Tabla({ filas }: { filas: readonly FilaPago[] }) {
  return (
    <div className="rw-pg-tabla" role="table" aria-label="La plata de tus rifas">
      <div role="row" className="rw-pg-tabla__cabeza">
        <span role="columnheader">Rifa</span>
        <span role="columnheader">Ventas</span>
        <span role="columnheader">En qué va</span>
        <span role="columnheader">
          <span className="cl-solo-lector">Acción</span>
        </span>
      </div>
      {filas.map((f) => (
        <div role="row" key={f.rifaId} className={f.falla ? 'is-falla' : undefined}>
          <div role="cell" className="rw-pg-rifa">
            <MiniaturaPremio premio={f} />
            <span>
              <b>{f.titulo}</b>
              <small>{f.situacion}</small>
            </span>
          </div>
          <div role="cell" className="rw-pg-ventas">
            {formatearPesos(f.ventas)}
          </div>
          <div role="cell" className="rw-pg-va">
            <b>{f.va}</b>
            <small>{f.detalle}</small>
          </div>
          <div role="cell" className="rw-pg-boton">
            <Boton compacto variante={f.boton.principal ? 'principal' : 'secundario'} href={f.boton.href} comoEnlace={Link} aria-label={`${f.boton.texto}: ${f.titulo}`}>
              {f.boton.texto}
            </Boton>
          </div>
        </div>
      ))}
    </div>
  );
}

function Cuenta({ cuenta, falla }: { cuenta: CuentaBancaria | undefined; falla: boolean }) {
  if (!cuenta)
    return (
      <section className="rw-pg-cuenta">
        <p>Todavía no tienes una cuenta para recibir tus pagos.</p>
        <Boton variante="secundario" href="/cuenta/banco" comoEnlace={Link}>
          Agregar una cuenta
        </Boton>
      </section>
    );
  const mal = falla || !cuenta.verificada;
  return (
    <section className="rw-pg-cuenta">
      <div>
        <Caja nombre="banco" />
        <span>
          <b>{cuenta.banco}</b>
          <small>
            {cuenta.tipo} · termina en {cuenta.terminaEn}
          </small>
        </span>
        <Etiqueta tono={falla ? 'alerta' : mal ? 'neutra' : 'ganador'}>{falla ? 'Por corregir' : mal ? 'Por verificar' : 'Verificada'}</Etiqueta>
      </div>
      <p>A nombre de {cuenta.titular.replace(/\.?$/, '.')} Solo pagamos a una cuenta con tu mismo documento.</p>
      {cuenta.esperaTexto ? <p>{cuenta.esperaTexto}</p> : null}
      <Boton variante={falla ? 'principal' : 'secundario'} href="/cuenta/banco" comoEnlace={Link}>
        {falla ? 'Corregir la cuenta' : 'Cambiar la cuenta'}
      </Boton>
    </section>
  );
}

function Lateral({ d, falla, sinCuenta }: { d: DatosPagos; falla: boolean; sinCuenta: boolean }) {
  const pasos = [
    ['regalo', '1. Entregas el premio', 'Con acta, fotos y firmas'],
    ['check', '2. Clover valida el acta', d.revisionDias ? `Hasta ${d.revisionDias} días hábiles` : '1 a 2 días hábiles'],
    ['banco', '3. Se aprueba el pago', `Hasta ${formatearPesos(d.tope)} sale solo si todo está en orden. Por encima, lo aprueban dos personas.`],
    ['reloj', '4. Llega a tu cuenta', d.pagoDias ? `Hasta ${d.pagoDias} días hábiles después` : '1 día hábil después'],
  ] as const;
  return (
    <div className="rw-g-lado">
      {sinCuenta ? null : (
        <section>
          <h2 className="rw-g-t2">Tu cuenta</h2>
          <Cuenta cuenta={d.cuenta} falla={falla} />
        </section>
      )}
      <section>
        <h2 className="rw-g-t2">Cómo te pagamos</h2>
        <ol className="rw-g-filas">
          {pasos.map(([icono, titulo, apoyo]) => (
            <li key={titulo}>
              <Caja nombre={icono} />
              <span>
                <b>{titulo}</b>
                <small>{apoyo}</small>
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

const MES = new Intl.DateTimeFormat('es-CO', { month: 'long', timeZone: 'UTC' });
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Este mes, el anterior y el año, hasta hoy. */
export function rangosDeExtracto(hoy: string): { nombre: string; desde: string; hasta: string }[] {
  const anterior = new Date(`${hoy.slice(0, 8)}01T12:00:00Z`);
  anterior.setUTCDate(0);
  const fin = anterior.toISOString().slice(0, 10);
  const mes = (f: string) => mayuscula(MES.format(new Date(`${f}T12:00:00Z`)));
  return [
    { nombre: mes(hoy), desde: `${hoy.slice(0, 8)}01`, hasta: hoy },
    { nombre: mes(fin), desde: `${fin.slice(0, 8)}01`, hasta: fin },
    { nombre: `Todo ${hoy.slice(0, 4)}`, desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy },
  ];
}

function Extracto({ hoy, alCerrar, alAvisar }: { hoy: string; alCerrar: () => void; alAvisar: (t: string) => void }) {
  const repo = useRepositorio();
  const rangos = rangosDeExtracto(hoy);
  const [desde, setDesde] = useState(rangos[0]?.desde ?? hoy);
  const [hasta, setHasta] = useState(hoy);
  const [bajando, setBajando] = useState<'' | 'pdf' | 'xlsx'>('');
  const [error, setError] = useState('');
  const dias = (Date.parse(hasta) - Date.parse(desde)) / 86_400_000;
  const mal = !desde || !hasta ? 'Elige las dos fechas.' : dias < 0 ? 'La fecha «Hasta» no puede ser anterior a «Desde».' : dias > 366 ? 'El extracto cubre máximo un año.' : '';
  // Lo mismo que trae el archivo, para verlo antes de descargarlo.
  const cifras = useDatos(async (r) => (mal ? null : r.obtenerExtracto(desde, hasta)), [desde, hasta, mal]);
  const bajar = async (formato: 'pdf' | 'xlsx') => {
    if (mal) return setError(mal);
    setError('');
    setBajando(formato);
    const r = await descargar(repo, { clave: 'extracto', desde, hasta, formato }, () =>
      bajarPdf(`extracto-pagos-${hasta}.pdf`, {
        titulo: 'Extracto de pagos',
        renglones: [
          ['Desde', formatearFecha(desde)],
          ['Hasta', formatearFecha(hasta)],
          '',
          ...(cifras.datos?.resumen ?? []).map((x) => [x.texto, formatearPesos(x.valor)] as [string, string]),
          '',
          ...(cifras.datos?.porRifa ?? []).map((f) => [f.titulo, `${formatearPesos(f.vendido)} · ${f.estado}`] as [string, string]),
        ],
      }),
    );
    setBajando('');
    if (!r.ok) return setError(r.mensaje);
    alAvisar('Extracto descargado');
    alCerrar();
  };
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="Extracto de pagos"
      ancho={600}
      className="rw-c-apilado"
      pie={
        <>
          {/* El Excel lo arma el servidor; con el ejemplo solo hay PDF. */}
          <Boton variante="secundario" cargando={bajando === 'xlsx'} deshabilitado={repo.origen === 'ejemplo'} onClick={() => void bajar('xlsx')}>
            Descargar Excel
          </Boton>
          <Boton cargando={bajando === 'pdf'} onClick={() => void bajar('pdf')}>
            Descargar PDF
          </Boton>
        </>
      }
    >
      <div className="rw-pg-rangos" role="group" aria-label="Periodo">
        {rangos.map((r) => (
          <Chip
            key={r.nombre}
            seleccionado={r.desde === desde && r.hasta === hasta}
            alPresionar={() => {
              setDesde(r.desde);
              setHasta(r.hasta);
              setError('');
            }}
          >
            {r.nombre}
          </Chip>
        ))}
      </div>
      <div className="rw-pg-fechas">
        <CampoFecha etiqueta="Desde" valor={desde} maximo={hoy} alCambiar={setDesde} />
        <CampoFecha etiqueta="Hasta" valor={hasta} maximo={hoy} alCambiar={setHasta} />
      </div>
      <Renglones filas={cifras.datos ? cifras.datos.resumen.map((x) => ({ etiqueta: x.texto, valor: formatearPesos(x.valor) })) : [{ etiqueta: 'Incluye', valor: 'Ventas, comisión, pasarela y transferencias' }]} />
      {error ? (
        <p className="rw-pg-error" role="alert">
          {error}
        </p>
      ) : null}
    </Dialogo>
  );
}
