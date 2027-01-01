'use client';

/**
 * Crear un regalo: qué, cuánto, para cuántas personas y cuándo se elige. Se confirma en un diálogo.
 * Previas (`?estado=`, solo con el ejemplo): `bono`, `producto`, `ahora`, `errores`, `dinero`, `confirmar-dinero`, `otro`, `otro-elegido`, `quienes`, `confirmar`, `error`.
 */
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { agruparMiles, formatearPesos, sumarDias, validarArchivo, validarRegalo, type ErroresRegalo, type InstanteISO, type RegalosDeRifa, type Rifa, type Rifador, type TipoRegalo } from '@clover/datos-rifadores';
import { Avatar, Boton, Campo, Casilla, Chip, Chips, Entrada, Etiqueta, Icono, Segmentado } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useMiFoto } from '@/datos/foto-propia';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { CampoFecha } from '@/locales/campo-fecha';
import { useRifaId } from '@/locales/f6/comunes';
import { horaDeTexto, normalizarHora } from '@/locales/f6/proponer-fecha';
import { MarcoEsperaApp, MarcoRifaApp } from '@/locales/f6/celular/marco-rifa';
import { EstadoApp } from '@/locales/f6/celular/piezas';
import { Cargando, Dialogo, EstadoCentrado, useCelular } from '@/locales/kit';
import { EnlaceSalida, MarcoPasos } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { ahoraDe, Caja, Fallo, mensajeDe, Renglones, rutaRegalo, rutaRegalos } from './comun';
import { NuevoCelular } from './celular/nuevo';
import { diaYHora, personas, soloDia, tituloRegalo } from './logica';

const TIPOS: readonly { tipo: TipoRegalo; icono: NombreIcono; titulo: string; apoyo: string }[] = [
  { tipo: 'dinero', icono: 'finanzas', titulo: 'Dinero', apoyo: 'A su Nequi o cuenta' },
  { tipo: 'bono', icono: 'boleto', titulo: 'Bono de compra', apoyo: 'Para usar en una tienda' },
  { tipo: 'producto', icono: 'regalo', titulo: 'Producto', apoyo: 'Casco, accesorios, lo que quieras' },
];
const CANTIDADES = [1, 2, 3, 5] as const;

interface Formulario {
  tipo: TipoRegalo;
  descripcion: string;
  valor: number;
  cantidad: number;
  cuando: 'ahora' | 'fecha';
  fecha: string;
  hora: string;
}

const VACIO: Formulario = { tipo: 'bono', descripcion: '', valor: 0, cantidad: 1, cuando: 'fecha', fecha: '', hora: '18:00' };
const BONO: Formulario = { ...VACIO, descripcion: 'Bono de la tienda Motos del Valle', valor: 100_000, cantidad: 2, fecha: '2026-12-04' };
const PREVIAS: Record<string, Formulario> = {
  bono: BONO,
  dinero: { ...BONO, tipo: 'dinero', descripcion: '' },
  'confirmar-dinero': { ...BONO, tipo: 'dinero', descripcion: '' },
  producto: { ...BONO, tipo: 'producto', descripcion: 'Casco integral talla M', valor: 250_000, cantidad: 1 },
  ahora: { ...BONO, cuando: 'ahora', fecha: '' },
  errores: { ...BONO, valor: 5_000, fecha: '2027-01-15' },
  'otro-elegido': { ...BONO, valor: 50_000, cantidad: 10 },
};

export function NuevoRegalo() {
  const id = useRifaId();
  const variante = useVariante();
  const carga = useDatos(async (r) => {
    const [rifa, de, rifador, ahora] = await Promise.all([r.obtenerRifa(id), r.obtenerRegalos(id), r.obtenerRifador(), ahoraDe(r)]);
    return { rifa, de, rifador, ahora };
  }, [id]);
  const router = useRouter();
  const salir = rutaRegalos(id);
  const celular = useCelular();

  if (celular) {
    if (carga.estado !== 'listo') return <MarcoEsperaApp seguida id={id} titulo="" atras={salir} bloque={40} cargando="Abriendo el regalo" {...(carga.estado === 'error' ? { error: 'No pudimos abrir el regalo', alReintentar: carga.recargar } : {})} />;
    if (carga.datos.de.puedeCrear) return <NuevoCelular key={variante} {...carga.datos} variante={variante} />;
    return (
      <MarcoRifaApp rifa={carga.datos.rifa} tono={null} titulo="" propio atras={salir}>
        <EstadoApp nivel={1} icono="regalo" titulo="Por ahora no puedes crear otro regalo" {...(carga.datos.de.impedimento ? { texto: carga.datos.de.impedimento.mensaje } : {})} acciones={<Boton onClick={() => router.push(salir)}>Volver a tus regalos</Boton>} />
      </MarcoRifaApp>
    );
  }
  if (carga.estado === 'listo' && carga.datos.de.puedeCrear) return <Pantalla key={variante} {...carga.datos} variante={variante} />;
  return (
    <Marco salir={salir} alSalir={() => router.push(salir)}>
      {carga.estado === 'cargando' ? (
        <Cargando etiqueta="Abriendo el regalo">
          <div className="rw-g-esq rw-g-esq--nuevo">
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
          </div>
        </Cargando>
      ) : carga.estado === 'error' ? (
        <EstadoCentrado tono="error" icono="sin-red" titulo="No pudimos abrir el regalo" texto="Revisa tu conexión e intenta de nuevo." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
      ) : (
        <EstadoCentrado
          tono="aviso"
          icono="regalo"
          titulo="Por ahora no puedes crear otro regalo"
          texto={carga.datos.de.impedimento?.mensaje}
          acciones={<Boton onClick={() => router.push(salir)}>Volver a tus regalos</Boton>}
        />
      )}
    </Marco>
  );
}

function Marco({ salir, alSalir, lateral, capas, children }: { salir: string; alSalir: () => void; lateral?: ReactNode; capas?: ReactNode; children: ReactNode }) {
  return (
    <MarcoPasos
      className="rw-suelto rw-g-nuevo"
      pasos={[{ nombre: 'Nuevo regalo' }]}
      actual={1}
      atras={{ etiqueta: 'Volver a los regalos', alPresionar: alSalir }}
      salida={<EnlaceSalida href={salir}>Cerrar</EnlaceSalida>}
      lateral={lateral}
      etiquetaLateral="Así les llega a tus compradores"
      capas={capas}
    >
      {children}
    </MarcoPasos>
  );
}

type Capa = 'otro' | 'quienes' | 'confirmar' | 'error' | null;

function Pantalla({ rifa, de, rifador, ahora, variante }: { rifa: Rifa; de: RegalosDeRifa; rifador: Rifador; ahora: InstanteISO; variante: string }) {
  const miFoto = useMiFoto(rifador);
  const repo = useRepositorio();
  const router = useRouter();
  const ejemplo = repo.origen === 'ejemplo';
  const previa = ejemplo && variante ? (PREVIAS[variante] ?? BONO) : VACIO;
  const [f, setF] = useState<Formulario>(previa === VACIO && de.tipos.some((t) => t.tipo === 'dinero' && t.disponible) ? { ...VACIO, tipo: 'dinero' } : previa);
  const [foto, setFoto] = useState<{ ref: string; nombre: string } | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [falloFoto, setFalloFoto] = useState('');
  const [sinDinero, setSinDinero] = useState(false);
  const [capa, setCapa] = useState<Capa>(ejemplo && (variante === 'otro' || variante === 'quienes' || variante === 'confirmar' || variante === 'error') ? variante : ejemplo && variante === 'confirmar-dinero' ? 'confirmar' : null);
  const [acepta, setAcepta] = useState(ejemplo && variante.startsWith('confirmar'));
  const [enviando, setEnviando] = useState(false);
  const [falloEnvio, setFalloEnvio] = useState('');
  const [revisado, setRevisado] = useState(ejemplo && variante === 'errores');
  /** El mismo intento no crea dos regalos aunque se repita el envío. */
  const clave = useRef('');
  const archivo = useRef<HTMLInputElement>(null);

  const cambiar = (c: Partial<Formulario>) => setF((x) => ({ ...x, ...c }));
  const dinero = de.tipos.find((t) => t.tipo === 'dinero');
  const hora = horaDeTexto(f.hora);
  const elegirEn = f.cuando === 'fecha' && f.fecha && hora ? `${f.fecha}T${hora}:00-05:00` : undefined;
  const errores: ErroresRegalo = useMemo(
    () =>
      revisado
        ? validarRegalo({ tipo: f.tipo, descripcion: f.descripcion, valor: f.valor, cantidad: f.cantidad, enFecha: f.cuando === 'fecha', ...(elegirEn ? { elegirEn } : {}) }, de, ahora, formatearPesos, soloDia)
        : {},
    [revisado, f, elegirEn, de, ahora],
  );
  const conErrores = Object.keys(errores).length > 0;
  const titulo = tituloRegalo(f.tipo, f.cantidad, f.valor, f.descripcion);
  const otro = !(CANTIDADES as readonly number[]).includes(f.cantidad);
  const salir = rutaRegalos(rifa.id);

  const revisar = () => {
    setRevisado(true);
    const e = validarRegalo({ tipo: f.tipo, descripcion: f.descripcion, valor: f.valor, cantidad: f.cantidad, enFecha: f.cuando === 'fecha', ...(elegirEn ? { elegirEn } : {}) }, de, ahora, formatearPesos, soloDia);
    const primero = (['descripcion', 'valor', 'cantidad', 'elegirEn'] as const).find((k) => e[k]);
    if (primero) {
      document.getElementById(`rg-${primero}`)?.scrollIntoView({ block: 'center' });
      document.querySelector<HTMLElement>(`#rg-${primero} input`)?.focus({ preventScroll: true });
      return;
    }
    setFalloEnvio('');
    setCapa('confirmar');
  };

  const crear = async () => {
    if (!acepta) {
      setFalloEnvio('Marca que lo entregas en 3 días.');
      return;
    }
    setEnviando(true);
    clave.current ||= typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}`;
    try {
      const r = await repo.crearRegalo(rifa.id, {
        tipo: f.tipo,
        descripcion: f.descripcion.trim(),
        valor: f.valor,
        cantidad: f.cantidad,
        ...(foto && f.tipo === 'producto' ? { fotoRef: foto.ref } : {}),
        ...(elegirEn ? { elegirEn } : {}),
        acepta,
        clave: clave.current,
      });
      router.push(`${rutaRegalo(rifa.id, r.codigo)}?nuevo=1`);
    } catch (e) {
      setEnviando(false);
      const codigo = (e as { codigo?: string }).codigo;
      if (codigo === 'red') return setCapa('error');
      // Lo que diga el servidor (un tope, una fecha) se muestra tal cual; con otros datos es otro intento.
      clave.current = '';
      setFalloEnvio(mensajeDe(e, 'No pudimos crear el regalo. Intenta de nuevo.'));
    }
  };

  const elegirFoto = async (a: File | undefined) => {
    if (!a) return;
    const mal = validarArchivo('foto_regalo', { nombre: a.name, tipo: a.type, tamano: a.size });
    setFalloFoto(mal?.mensaje ?? '');
    if (mal) return;
    setSubiendo(true);
    try {
      const s = await repo.subirArchivo('foto_regalo', a, a.name);
      setFoto({ ref: s.referencia, nombre: a.name });
    } catch (e) {
      setFalloFoto(mensajeDe(e, 'No pudimos subir la foto. Intenta de nuevo.'));
    } finally {
      setSubiendo(false);
      if (archivo.current) archivo.current.value = '';
    }
  };

  const cuandoCorto = f.cuando === 'ahora' ? 'Hoy mismo' : elegirEn ? diaYHora(elegirEn).replace(/\/\d{4}/, '') : 'Elige la fecha';
  const lateral = (
    <div className="rw-g-previa">
      <p className="rw-g-previa__titulo">Así les llega a tus compradores</p>
      <div className="rw-g-previa__tarjeta">
        <p>
          <Avatar nombre={rifador.nombre} {...(miFoto ? { imagen: miFoto } : {})} tamano={40} rifador decorativo />
          <b>{rifador.nombre}</b>
        </p>
        <strong>{titulo}</strong>
        <span>{cuandoCorto}</span>
        <small>Ya estás participando por tener un boleto. Es un regalo aparte del premio.</small>
      </div>
      <div className="rw-g-previa__total">
        <span>Vas a entregar</span>
        <strong>{formatearPesos(f.valor * f.cantidad)}</strong>
        <small>
          {f.valor ? `${f.cantidad} × ${formatearPesos(f.valor)}. ` : ''}{f.tipo === 'dinero' ? 'Se lo pasas tú, directo a su Nequi, Daviplata, llave o cuenta. Clover no recibe esa plata ni cobra por esto.' : 'Lo pagas tú, directo a cada persona. Clover no cobra por esto.'}
        </small>
      </div>
    </div>
  );

  const capas = (
    <>
      {capa === 'otro' ? <OtraCantidad inicial={otro ? f.cantidad : 10} maximo={de.ganadoresMaximo} alCerrar={() => setCapa(null)} alUsar={(n) => { cambiar({ cantidad: n }); setCapa(null); }} /> : null}
      {capa === 'quienes' ? (
        <Dialogo abierto alCerrar={() => setCapa(null)} titulo="¿Quiénes participan?" pie={<Boton onClick={() => setCapa(null)}>Entendido</Boton>}>
          <div className="rw-g-radio">
            <span>
              <b>Una oportunidad por persona</b>
              <small>{personas(de.participan)}. Todas con la misma probabilidad.</small>
            </span>
            <input className="rw-radio" type="radio" checked readOnly aria-label="Una oportunidad por persona" />
          </div>
          <p className="rw-g-nota">También cuentan quienes compren antes de la hora elegida.</p>
        </Dialogo>
      ) : null}
      {capa === 'confirmar' ? (
        <Dialogo
          abierto
          alCerrar={() => (enviando ? undefined : setCapa(null))}
          titulo="Confirma el regalo"
          ancho={600}
          pie={
            <>
              <Boton variante="secundario" onClick={() => setCapa(null)} deshabilitado={enviando}>
                Volver
              </Boton>
              <Boton variante="compra" cargando={enviando} onClick={() => void crear()}>
                {f.cuando === 'ahora' ? 'Elegir ahora' : 'Programar el regalo'}
              </Boton>
            </>
          }
        >
          <Renglones
            filas={[
              { etiqueta: 'Regalo', valor: titulo },
              { etiqueta: 'Se elige', valor: elegirEn ? diaYHora(elegirEn) : 'Apenas confirmes' },
              { etiqueta: 'Participan', valor: `${personas(de.participan)}, una oportunidad cada una` },
              { etiqueta: 'Vas a entregar', valor: formatearPesos(f.valor * f.cantidad), grande: true },
            ]}
          />
          <Casilla
            marcada={acepta}
            alCambiar={(v) => {
              setAcepta(v);
              setFalloEnvio('');
            }}
          >
            {de.compromiso}
          </Casilla>
          {falloEnvio ? <Fallo>{falloEnvio}</Fallo> : null}
        </Dialogo>
      ) : null}
      {capa === 'error' ? (
        <Dialogo
          abierto
          alCerrar={() => setCapa(null)}
          titulo="No pudimos crear el regalo"
          pie={
            <>
              <Boton variante="secundario" onClick={() => setCapa(null)}>
                Cerrar
              </Boton>
              <Boton onClick={() => setCapa('confirmar')}>Intentar de nuevo</Boton>
            </>
          }
        >
          <p>Se cortó la conexión. No se creó ni se avisó a nadie. Tus datos siguen aquí.</p>
        </Dialogo>
      ) : null}
    </>
  );

  return (
    <Marco salir={salir} alSalir={() => router.push(salir)} lateral={lateral} capas={capas}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          revisar();
        }}
      >
        <h1>Nuevo regalo</h1>
        <p className="rw-g-nuevo__apoyo">Para quienes compraron en {rifa.titulo}.</p>

        <fieldset className="rw-g-grupo">
          <legend>¿Qué vas a regalar?</legend>
          <div className="rw-g-tipos">
            {TIPOS.map((t) => {
              const apagado = t.tipo === 'dinero' && !dinero?.disponible;
              return (
                <label key={t.tipo} className={`rw-g-tipo${apagado ? ' is-apagado' : ''}`}>
                  <span className="rw-g-tipo__alto">
                    <Caja nombre={t.icono} />
                    <input
                      className="rw-radio"
                      type="radio"
                      name="tipo"
                      checked={f.tipo === t.tipo}
                      aria-describedby={apagado ? 'rg-dinero' : undefined}
                      onChange={() => {
                        if (apagado) return setSinDinero(true);
                        setSinDinero(false);
                        cambiar({ tipo: t.tipo, ...(t.tipo === f.tipo ? {} : { descripcion: '' }) });
                      }}
                    />
                  </span>
                  <span className="rw-g-tipo__texto">
                    <b>{t.titulo}</b>
                    <small>{t.apoyo}</small>
                    {apagado ? <Etiqueta tono="neutra">No disponible</Etiqueta> : null}
                  </span>
                </label>
              );
            })}
          </div>
          {sinDinero ? (
            <div className="rw-g-info" role="status" id="rg-dinero">
              <Icono nombre="info" tamano={24} />
              <p>
                <span>{dinero?.nota ?? 'Regalar dinero no está disponible por ahora. Puedes regalar un bono o un producto.'}</span>
              </p>
            </div>
          ) : null}
        </fieldset>

        {f.tipo === 'dinero' ? null : (
          <div id="rg-descripcion">
            <Campo className="rw-g-campo" etiqueta={f.tipo === 'bono' ? '¿Qué bono es?' : '¿Qué producto es?'} {...(errores.descripcion ? { error: errores.descripcion } : {})}>
              <Entrada valor={f.descripcion} maxLength={160} placeholder={f.tipo === 'bono' ? 'Bono de la tienda…' : 'Casco integral talla M'} alCambiar={(descripcion) => cambiar({ descripcion })} />
            </Campo>
          </div>
        )}
        <div id="rg-valor">
          <Campo className="rw-g-campo" etiqueta={f.tipo === 'producto' ? '¿Cuánto vale?' : f.tipo === 'dinero' ? '¿Cuánto recibe cada uno?' : '¿Cuánto vale cada uno?'} ayuda={`Mínimo ${formatearPesos(de.valorMinimo)}`} {...(errores.valor ? { error: errores.valor } : {})}>
            <Entrada tipo="numero" prefijo="$" valor={f.valor ? agruparMiles(f.valor) : ''} alCambiar={(t) => cambiar({ valor: Number(t.replace(/\D/g, '').slice(0, 10)) })} />
          </Campo>
        </div>
        {f.tipo === 'producto' ? (
          <div className="rw-g-campo">
            <p className="rw-g-etiqueta">Foto del producto</p>
            <input ref={archivo} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="Foto del producto" onChange={(e) => void elegirFoto(e.target.files?.[0])} />
            <button type="button" className={`rw-g-foto${foto ? ' is-lista' : ''}`} onClick={() => archivo.current?.click()} disabled={subiendo}>
              <Icono nombre={foto ? 'check' : 'camara'} tamano={24} />
              <span>{subiendo ? 'Subiendo…' : foto ? `${foto.nombre} · Cambiar` : 'Agregar una foto'}</span>
            </button>
            {falloFoto ? <Fallo>{falloFoto}</Fallo> : null}
          </div>
        ) : null}

        <fieldset className="rw-g-grupo" id="rg-cantidad">
          <legend>¿Cuántos ganadores?</legend>
          <Chips etiqueta="Cantidad de ganadores">
            {CANTIDADES.map((n) => (
              <Chip key={n} seleccionado={f.cantidad === n} alPresionar={() => cambiar({ cantidad: n })}>
                {String(n)}
              </Chip>
            ))}
            <Chip seleccionado={otro} alPresionar={() => setCapa('otro')}>
              {otro ? `Otro: ${f.cantidad}` : 'Otro'}
            </Chip>
          </Chips>
          {errores.cantidad ? <Fallo>{errores.cantidad}</Fallo> : null}
        </fieldset>

        <fieldset className="rw-g-grupo" id="rg-elegirEn">
          <legend>¿Cuándo se elige?</legend>
          <Segmentado
            className="rw-g-cuando"
            etiqueta="¿Cuándo se elige?"
            opciones={[
              { clave: 'ahora', etiqueta: 'Ahora mismo' },
              { clave: 'fecha', etiqueta: 'En una fecha' },
            ]}
            activa={f.cuando}
            alCambiar={(cuando) => cambiar({ cuando })}
          />
          {f.cuando === 'fecha' ? (
            <div className="rw-g-fecha">
              <CampoFecha
                etiqueta="Fecha"
                valor={f.fecha}
                alCambiar={(fecha) => cambiar({ fecha })}
                minimo={ahora.slice(0, 10)}
                {...(de.antesDe ? { maximo: de.antesDe.slice(0, 10), ayuda: `Antes del ${soloDia(de.antesDe)}, cuando cierran las ventas` } : { maximo: sumarDias(ahora.slice(0, 10), 365) })}
                error={errores.elegirEn}
              />
              <Campo etiqueta="Hora">
                <Entrada valor={f.hora} inputMode="numeric" placeholder="hh:mm" autoComplete="off" iconoFinal="reloj" alCambiar={(t) => cambiar({ hora: normalizarHora(t) })} />
              </Campo>
            </div>
          ) : (
            <p className="rw-g-nota">Al confirmar, el sistema elige y les avisa de una vez.</p>
          )}
        </fieldset>

        <section className="rw-g-campo">
          <h2 className="rw-g-etiqueta">¿Quiénes participan?</h2>
          <div className="rw-g-participan">
            <Caja nombre="perfil" />
            <span>
              <b>Todos los que ya compraron</b>
              <small>{personas(de.participan)} · una oportunidad cada una</small>
            </span>
            <button type="button" className="cl-btn cl-btn--texto" onClick={() => setCapa('quienes')}>
              Cómo es
            </button>
          </div>
          <p className="rw-g-nota">Tú, tu equipo y quienes comparten tu cuenta bancaria o tu dirección quedan por fuera.</p>
        </section>

        <div className="rw-pasos__pie">
          <Boton variante="secundario" onClick={() => router.push(salir)}>
            Cancelar
          </Boton>
          {conErrores ? <Boton type="submit">Corregir</Boton> : <Boton variante="compra" type="submit">Revisar y confirmar</Boton>}
        </div>
      </form>
    </Marco>
  );
}

function OtraCantidad({ inicial, maximo, alCerrar, alUsar }: { inicial: number; maximo: number; alCerrar: () => void; alUsar: (n: number) => void }) {
  const [n, setN] = useState(Math.min(inicial, maximo));
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="¿Cuántos ganadores?"
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton onClick={() => alUsar(n)}>Usar {n}</Boton>
        </>
      }
    >
      <div className="rw-g-contador">
        <button type="button" className="cl-btn-icono" aria-label="Uno menos" disabled={n <= 1} onClick={() => setN(n - 1)}>
          <Icono nombre="menos" />
        </button>
        <output aria-live="polite">{n}</output>
        <button type="button" className="cl-btn-icono" aria-label="Uno más" disabled={n >= maximo} onClick={() => setN(n + 1)}>
          <Icono nombre="mas" />
        </button>
      </div>
      <p className="rw-g-contador__tope">Hasta {maximo} por ronda.</p>
    </Dialogo>
  );
}
