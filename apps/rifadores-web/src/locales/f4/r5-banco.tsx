'use client';

/**
 * R5 · Cuenta bancaria: en el alta (paso 4) y en `/cuenta/banco`, donde primero se ve la cuenta registrada.
 * Lee `obtenerRifador`, sube la certificación con `subirArchivo`, pide el código que autoriza esos datos
 * (`pedirCodigoCuenta`) y escribe con `guardarCuentaBancaria`. Si algo cambia después de pedirlo, se pide otro.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { textoArchivosPermitidos, validarArchivo, validarCuenta, type CanalCodigo, type CodigoEnviado, type CuentaBancaria, type RecordatorioCuenta, type Rifador, ErrorRepositorio } from '@clover/datos-rifadores';
import { Boton, BotonIcono, Buscador, Campo as CampoForma, Entrada, Etiqueta, Icono, Selector } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo, Encabezado, EstadoCentrado, EstadoErrorCarga, Migas, useCelular } from '@/locales/kit';
import { EnlaceSalida, Marco, MarcoPasos, PASOS_ALTA } from '@/locales/marcos';
import { useTextosPendientes } from '@/locales/marco/textos-pendientes';
import { useVariante } from '@/locales/variante';
import { bancosQueCoinciden, cuentaEscrita, errorEnCelular } from './alta-celular';
import { aDonde, CajaCodigo, mensajeServidor, useCodigo } from './codigo';
import { pesoArchivo, useArchivoLocal, type ArchivoLocal } from './comun';
import { AccionesAlta, AvisoRed, CargandoAlta, EnlaceAlta, ErrorAlta, HojaOrigen, NotaAlta, TarjetaArchivo, TituloAlta, TuPlata } from './piezas-alta';

/** Certificación de ejemplo de rifa/f4.md §R5 zona 6 (el repositorio no la trae). */
const CERTIFICACION_EJEMPLO = { nombre: 'certificacion-bancaria.pdf', nota: 'Expedida 25/02/2025' };

type Tipo = CuentaBancaria['tipo'];
type Campo = 'banco' | 'tipo' | 'numero' | 'confirma' | 'certificado';

interface Certificado {
  nombre: string;
  nota: string;
  /** Referencia del archivo subido (`ARC-…`). */
  ref?: string;
}

interface Formulario {
  banco: string;
  tipo: Tipo | null;
  numero: string;
  confirma: string;
  certificado: Certificado | null;
}

function vacio(): Formulario {
  return { banco: '', tipo: null, numero: '', confirma: '', certificado: null };
}

/** Mesa «Llena»: cuenta del rifador de ejemplo (el número completo no viaja: se arma con los últimos cuatro). */
function llena(r: Rifador): Formulario {
  const c = r.cuentaBancaria;
  const numero = c ? `0000 0000 ${c.terminaEn}` : '';
  return { banco: c?.banco ?? '', tipo: c?.tipo ?? null, numero, confirma: numero, certificado: { ...CERTIFICACION_EJEMPLO } };
}

export function validarBanco(f: Formulario): Partial<Record<Campo, string>> {
  const e: Partial<Record<Campo, string>> = {};
  if (!f.banco) e.banco = 'Elige el banco.';
  if (!f.tipo) e.tipo = 'Elige si es de ahorros o corriente.';
  if (!f.numero.trim() || validarCuenta(f.numero)) e.numero = 'Escribe el número de cuenta completo.';
  if (!e.numero && f.confirma.replace(/\D/g, '') !== f.numero.replace(/\D/g, '')) e.confirma = 'Los números de cuenta no coinciden. Revísalos.';
  if (!f.certificado) e.certificado = 'Sube la certificación bancaria.';
  return e;
}

type Guardada = { banco: string; tipo: Tipo; terminaEn: string; verificada?: boolean; esperaTexto?: string };
type Dialogos = 'despues' | 'salir' | null;

const RECORDATORIO_EJEMPLO: RecordatorioCuenta = { enviadoA: 'an***@ejemplo.com', texto: 'Te enviamos el enlace para registrarla cuando tengas el certificado.' };
/** Lo que se dice de una cuenta nueva mientras no llega el texto del servidor. */
const ESPERA = 'Los primeros 7 días, los pagos no salen solos: los revisa una persona de Clover.';

function useFormularioBanco({ rifador, inicial, titularError, sinRed, subiendo }: { rifador: Rifador; inicial: Formulario; titularError?: boolean; sinRed?: boolean; subiendo?: boolean }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const [escrito, setF] = useState<Formulario>(inicial);
  // Como en la app: en celular «Ahorros» viene marcado mientras no lo toque ni lo diga la certificación.
  const f = celular && !escrito.tipo ? { ...escrito, tipo: 'Ahorros' as const } : escrito;
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [titular, setTitular] = useState(!!titularError);
  const [leyendo, setLeyendo] = useState(!!subiendo);
  const [guardando, setGuardando] = useState(false);
  const [errorRed, setErrorRed] = useState(!!sinRed);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [envio, setEnvio] = useState<CodigoEnviado | null>(null);
  const [guardada, setGuardada] = useState<Guardada | null>(null);

  const quitarError = (campo: Campo) =>
    setErrores((e) => {
      const { [campo]: _quitado, ...queda } = e;
      return queda;
    });

  /** Si cancela o elige otro, lo que responda la subida anterior ya no cuenta. */
  const turno = useRef(0);
  const archivo = useArchivoLocal('r5-archivo', (a: ArchivoLocal) => {
    // Mismos mensajes que la API (`TIPO_NO_PERMITIDO`, `ARCHIVO_DEMASIADO_GRANDE`); la API vuelve a revisar.
    const malo = validarArchivo('certificacion_bancaria', { nombre: a.nombre, tipo: a.tipo, tamano: a.bytes });
    if (malo) {
      setErrores((e) => ({ ...e, certificado: malo.mensaje }));
      return;
    }
    const mio = ++turno.current;
    setTitular(false);
    setF((v) => ({ ...v, certificado: { nombre: a.nombre, nota: `${celular ? 'PDF · ' : ''}${pesoArchivo(a.bytes)}` } }));
    quitarError('certificado');
    const contenido = a.archivo;
    if (!contenido) return;
    setLeyendo(true);
    const subirYLeer = async () => {
      const { referencia } = await repo.subirArchivo('certificacion_bancaria', contenido, a.nombre);
      return { referencia, l: await repo.leerCertificacion(referencia) };
    };
    subirYLeer().then(
      ({ referencia, l }) => {
        if (mio !== turno.current) return;
        // Se llena solo lo que está vacío: nunca se cambia lo que la persona ya escribió.
        setF((v) =>
          v.certificado?.nombre === a.nombre
            ? {
                ...v,
                certificado: { ...v.certificado, ref: referencia, ...(l.expedida ? { nota: celular ? `${v.certificado.nota} · expedida el ${l.expedida}` : `Expedida el ${l.expedida}` } : {}) },
                banco: v.banco || (l.banco ?? ''),
                tipo: v.tipo ?? l.tipo ?? null,
                numero: v.numero || (l.numero ?? ''),
              }
            : v,
        );
        setErrores({});
        setLeyendo(false);
      },
      (err: unknown) => {
        if (mio !== turno.current) return;
        setF((v) => ({ ...v, certificado: null }));
        setErrores((e) => ({ ...e, certificado: err instanceof Error ? err.message : 'No pudimos subir el archivo. Inténtalo de nuevo.' }));
        setLeyendo(false);
      },
    );
  });

  function cambiar<K extends 'banco' | 'tipo' | 'numero' | 'confirma'>(campo: K, valor: Formulario[K]) {
    setF((v) => ({ ...v, [campo]: valor }));
    quitarError(campo);
  }

  /** Registrar dónde le pagan sí espera a que acepte los textos legales que cambiaron. */
  const textos = useTextosPendientes();
  function guardar() {
    const e = validarBanco(f);
    // La app pide entre 9 y 16 cifras.
    if (celular && !e.numero && f.numero.replace(/\D/g, '').length < 9) e.numero = 'Escribe el número de cuenta completo.';
    if (celular && e.numero) delete e.confirma;
    if (leyendo) e.certificado = 'Espera a que termine de subir la certificación.';
    setErrores(e);
    setErrorRed(false);
    if (Object.keys(e).length > 0) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    textos.antesDe(() => void pedirYGuardar());
  }

  async function pedirYGuardar() {
    setMotivo(null);
    setGuardando(true);
    try {
      const codigo = await pedirCodigo();
      if (codigo) setEnvio(codigo);
      else await escribirCuenta();
    } catch (err) {
      const mensaje = mensajeServidor(err);
      const campo = err instanceof ErrorRepositorio ? CAMPO_API[String(err.detalles.campo)] : undefined;
      if (mensaje && campo) setErrores({ [campo]: mensaje });
      else if (mensaje) setMotivo(mensaje);
      else setErrorRed(true);
    } finally {
      setGuardando(false);
    }
  }

  const datos = () => ({
    banco: f.banco,
    tipo: f.tipo ?? ('Ahorros' as const),
    titular: rifador.nombre,
    documentoTitular: rifador.nit ?? rifador.representante?.cedula ?? '',
    numero: f.numero,
    ...(f.certificado ? { certificacion: f.certificado.ref ?? f.certificado.nombre } : {}),
  });
  const pedirCodigo = (canal?: CanalCodigo) => repo.pedirCodigoCuenta(datos(), canal);
  async function escribirCuenta(codigo?: string) {
    const c = await repo.guardarCuentaBancaria({ ...datos(), ...(codigo ? { codigo } : {}) });
    setGuardada({ banco: c.banco, tipo: c.tipo, terminaEn: c.terminaEn, verificada: c.verificada, ...(c.esperaTexto ? { esperaTexto: c.esperaTexto } : {}) });
  }

  return {
    f,
    errores,
    titular,
    leyendo,
    guardando,
    errorRed,
    motivo,
    envio,
    guardada,
    archivo,
    cancelarSubida: () => {
      turno.current += 1;
      setLeyendo(false);
      setF((v) => ({ ...v, certificado: null }));
    },
    cambiar,
    guardar,
    pedirCodigo,
    escribirCuenta,
    dialogoTextos: textos.dialogo,
    /** Vuelve al formulario con lo escrito. El código enviado ya no se usa: al guardar se pide otro. */
    corregir: () => setEnvio(null),
    sucio: JSON.stringify(escrito) !== JSON.stringify(inicial),
  };
}

/** Los campos con error del servidor, por su nombre en el contrato. */
const CAMPO_API: Record<string, Campo> = { banco: 'banco', tipo: 'tipo', numero: 'numero', certificacion_ref: 'certificado' };

const ENVIO_EJEMPLO: CodigoEnviado = { enviadoA: 'an***@ejemplo.com', canal: 'correo', otrosCanales: ['celular'], cifras: 6, segundosParaReenviar: 45 };
/** `?estado=codigo`, `codigo-incorrecto`, `codigo-sms`…: el paso del código sin llenar antes el formulario. */
const envioDeVariante = (variante: string): CodigoEnviado | null =>
  !/^codigo(-|$)/.test(variante) ? null : variante === 'codigo-sms' ? { ...ENVIO_EJEMPLO, enviadoA: '*** 0000', canal: 'celular', otrosCanales: ['correo'] } : ENVIO_EJEMPLO;

type Banco = ReturnType<typeof useFormularioBanco>;

/** El código que autoriza justo esta cuenta. Cambiar un dato devuelve al formulario y pide otro. */
function PasoCodigoBanco({ b, envio, variante, alCorregir }: { b: Banco; envio: CodigoEnviado; variante: string; alCorregir: () => void }) {
  const c = useCodigo({
    enviado: envio,
    pedir: async (canal) => (await b.pedirCodigo(canal)) ?? envio,
    usar: (codigo) => b.escribirCuenta(codigo),
    armado: variante.replace(/^codigo-?/, ''),
  });
  const termina = b.f.numero.replace(/\D/g, '').slice(-4);
  const celular = useCelular();
  const destino = c.envio.enviadoA.replace(/^(correo|celular) /, '');
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void c.verificar();
      }}
    >
      <TituloAlta apoyo={celular ? `Lo enviamos ${c.envio.canal === 'celular' ? 'por SMS al celular ' : 'a '}${destino}` : aDonde(c.envio)}>Confirma que eres tú</TituloAlta>
      <div className="rw-al-archivo rw-b5-cuenta">
        <span className="rw-al-caja">
          <Icono nombre="banco" tamano={20} />
        </span>
        <div className="rw-al-archivo__texto">
          <b>
            {b.f.banco} · {b.f.tipo}
          </b>
          <span>{celular ? 'Termina' : 'Cuenta terminada'} en {termina}</span>
        </div>
        <EnlaceAlta alPresionar={alCorregir} etiqueta="Cambiar los datos de la cuenta">
          Cambiar
        </EnlaceAlta>
      </div>
      <CajaCodigo c={c} etiqueta="Código para guardar la cuenta" />
      <NotaAlta {...(celular ? { icono: 'candado' } : {})}>El código solo sirve para esta cuenta. No lo compartas con nadie: Clover nunca te lo pide.</NotaAlta>
      <AccionesAlta>
        {c.pideOtro ? (
          <Boton {...(celular ? { variante: 'compra' } : {})} onClick={() => void c.reenviar()} deshabilitado={c.pidiendo}>
            Pedir un código nuevo
          </Boton>
        ) : (
          <Boton variante="compra" type="submit" deshabilitado={c.verificando || (celular && (c.codigo.length < c.cifras || c.fallo?.tipo === 'no-coincide'))} aria-busy={c.verificando || undefined}>
            {c.verificando ? 'Guardando…' : c.fallo?.tipo === 'red' ? 'Reintentar' : 'Guardar la cuenta'}
          </Boton>
        )}
        {celular ? null : (
          <Boton variante="secundario" onClick={alCorregir} deshabilitado={c.verificando}>
            Volver
          </Boton>
        )}
      </AccionesAlta>
    </form>
  );
}

function documentoDe(r: Rifador): string {
  // El servidor no entrega la cédula de una persona natural: sin ella no se deja el rótulo solo.
  return r.nit ? `NIT ${r.nit}` : r.representante?.cedula ? `C.C. ${r.representante.cedula}` : 'Con tu mismo documento';
}

/** Los bancos en celular: la hoja de la app, con buscador. */
function HojaBancos({ abierto, bancos, estado, elegido, alCerrar, alElegir, alReintentar }: { abierto: boolean; bancos: readonly string[]; estado: 'cargando' | 'error' | 'listo'; elegido: string; alCerrar: () => void; alElegir: (banco: string) => void; alReintentar: () => void }) {
  const [busca, setBusca] = useState('');
  const lista = bancosQueCoinciden(bancos, busca);
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Elige tu banco" className="rw-alta-hoja rw-alta-bancos">
      <Buscador valor={busca} alCambiar={setBusca} etiqueta="Busca tu banco" />
      {estado === 'error' ? (
        <>
          <p className="rw-alta-bancos__nota">No pudimos cargar los bancos. Revisa tu conexión.</p>
          <Boton variante="secundario" onClick={alReintentar}>
            Intentar de nuevo
          </Boton>
        </>
      ) : estado === 'cargando' ? (
        <p className="rw-alta-bancos__nota" role="status">
          Cargando los bancos…
        </p>
      ) : lista.length === 0 ? (
        <p className="rw-alta-bancos__nota" role="status">
          No encontramos ese banco. Revisa cómo lo escribiste.
        </p>
      ) : (
        <div role="group" aria-label="Elige tu banco">
          {lista.map((x) => (
            <button key={x} type="button" aria-pressed={x === elegido} onClick={() => alElegir(x)}>
              {x}
              <i aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </Dialogo>
  );
}

function CamposBanco({ rifador, b, salida }: { rifador: Rifador; b: Banco; salida: ReactNode }) {
  const { f, errores, titular, leyendo, guardando, errorRed, motivo, archivo, cambiar, guardar } = b;
  const variante = useVariante();
  const lista = useDatos((r) => r.listarBancos(), []);
  const bancos = Array.from(new Set([...(lista.estado === 'listo' ? lista.datos : []), rifador.cuentaBancaria?.banco, f.banco].filter((x): x is string => !!x)));
  const juridica = rifador.tipoPersona === 'juridica';
  const celular = useCelular();
  const [hoja, setHoja] = useState<'bancos' | 'archivo' | null>(() => (variante === 'bancos' ? 'bancos' : variante === 'adjuntar' ? 'archivo' : null));
  const abrirArchivo = () => (celular ? setHoja('archivo') : archivo.abrir());
  const cambiarArchivo = (texto: string) => (
    <EnlaceAlta alPresionar={abrirArchivo} etiqueta={`${texto} la certificación`}>
      {texto}
    </EnlaceAlta>
  );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        guardar();
      }}
    >
      {b.dialogoTextos}
      {celular ? (
        <>
          <HojaOrigen
            abierto={hoja === 'archivo'}
            alCerrar={() => setHoja(null)}
            titulo="Certificación bancaria"
            detalle={`De menos de 30 días y a ${juridica ? `nombre de ${rifador.nombre.replace(/\.$/, '')}.` : 'tu nombre.'} ${textoArchivosPermitidos('certificacion_bancaria')}`}
            alElegir={archivo.abrir}
          />
          <HojaBancos
            key={hoja === 'bancos' ? 'abierta' : 'cerrada'}
            abierto={hoja === 'bancos'}
            bancos={bancos}
            estado={lista.estado}
            elegido={f.banco}
            alCerrar={() => setHoja(null)}
            alElegir={(x) => {
              cambiar('banco', x);
              setHoja(null);
            }}
            alReintentar={lista.recargar}
          />
        </>
      ) : null}
      <div className="rw-al-pila rw-al-pila--16">
        {errorRed ? <AvisoRed>No pudimos guardar tu cuenta. Lo que escribiste sigue aquí.</AvisoRed> : null}
        {motivo ? (
          <p className="rw-al-error" role="alert">
            <Icono nombre="alerta" tamano={20} />
            {motivo}
          </p>
        ) : null}

        <div className="rw-al-archivo rw-b5-titular">
          <span className="rw-al-caja">
            <Icono nombre={juridica ? 'empresa' : 'perfil'} tamano={20} />
          </span>
          <div className="rw-al-archivo__texto">
            <b>{rifador.nombre}</b>
            <span>Titular · {documentoDe(rifador)}</span>
          </div>
          <Icono nombre="candado" tamano={20} etiqueta="No se puede cambiar" />
        </div>

        <div>
          <h2 className="rw-al-subtitulo" id="r5-cert">
            Certificación bancaria
          </h2>
          {celular ? null : <p className="rw-al-pie">De menos de 30 días, a nombre del titular. {textoArchivosPermitidos('certificacion_bancaria')}</p>}
          <input id="r5-archivo" className="cl-solo-lector" type="file" accept="application/pdf,.pdf" onChange={archivo.alCambiar} tabIndex={-1} aria-labelledby="r5-cert" />
          <div className={`rw-al-suelta${archivo.encima ? ' is-encima' : ''}`} {...archivo.soltar}>
            {leyendo && f.certificado ? (
              <div role="status">
                <TarjetaArchivo titulo={f.certificado.nombre} detalle="Leyendo la certificación…" avance {...(celular ? { icono: 'subir', accion: <BotonIcono icono="cerrar" etiqueta="Cancelar la subida" onClick={b.cancelarSubida} /> } : {})} />
              </div>
            ) : titular ? (
              <TarjetaArchivo
                estado="alerta"
                titulo={f.certificado?.nombre ?? 'Certificación bancaria'}
                detalle={juridica ? `Está a nombre de ${rifador.representante?.nombre ?? 'otra persona'}, no de ${rifador.nombre}` : 'Está a nombre de otra persona. Solo desembolsamos a cuentas a tu nombre.'}
                {...(celular ? { accion: cambiarArchivo('Cambiar') } : {})}
              />
            ) : errores.certificado ? (
              <TarjetaArchivo estado="alerta" titulo={f.certificado ? f.certificado.nombre : 'Falta la certificación'} detalle={celular ? errorEnCelular(errores.certificado) : errores.certificado} accion={cambiarArchivo('Subir')} />
            ) : f.certificado ? (
              <TarjetaArchivo estado="lista" titulo={f.certificado.nombre} detalle={f.certificado.nota} accion={cambiarArchivo('Cambiar')} />
            ) : celular ? (
              <TarjetaArchivo icono="mas" titulo="Subir la certificación" detalle={textoArchivosPermitidos('certificacion_bancaria')} alPresionar={abrirArchivo} />
            ) : (
              <TarjetaArchivo icono="subir" titulo="Subir la certificación" detalle="Elige el PDF o arrástralo aquí" accion={cambiarArchivo('Subir')} />
            )}
          </div>
          {titular && !celular ? (
            <Boton className="rw-al-otro-archivo" variante="secundario" icono="subir" onClick={archivo.abrir}>
              Subir otra certificación
            </Boton>
          ) : null}
        </div>

        {celular ? (
          <div className="cl-campo">
            <span className="cl-campo__etiqueta">Banco</span>
            <button
              type="button"
              className={`rw-alta-selector${errores.banco ? ' is-mal' : ''}`}
              aria-haspopup="dialog"
              aria-label={f.banco ? `Banco: ${f.banco}` : 'Banco: elige tu banco'}
              aria-describedby={errores.banco ? 'r5-banco-error' : undefined}
              disabled={guardando}
              onClick={() => setHoja('bancos')}
            >
              <span>{f.banco || 'Elige tu banco'}</span>
              <Icono nombre="abajo" tamano={20} />
            </button>
            {errores.banco ? (
              <p className="cl-campo__error" id="r5-banco-error">
                <Icono nombre="alerta" tamano={16} />
                {errorEnCelular(errores.banco)}
              </p>
            ) : null}
          </div>
        ) : (
          <CampoForma etiqueta="Banco" idControl="r5-banco" {...(errores.banco ? { error: errores.banco } : {})}>
            <Selector opciones={bancos.map((x) => ({ valor: x, etiqueta: x }))} valor={f.banco} alCambiar={(v) => cambiar('banco', v)} marcador="Elige tu banco" />
          </CampoForma>
        )}

        <div className="cl-campo">
          <span className="cl-campo__etiqueta" id="r5-tipo">
            Tipo de cuenta
          </span>
          <div className="cl-segmentado rw-al-radios" role="radiogroup" aria-labelledby="r5-tipo" tabIndex={-1} aria-invalid={errores.tipo ? true : undefined} aria-describedby={errores.tipo ? 'r5-tipo-error' : undefined}>
            {(['Ahorros', 'Corriente'] as const).map((t) => (
              <label key={t}>
                <input className="cl-solo-lector" type="radio" name="r5-tipo" checked={f.tipo === t} onChange={() => cambiar('tipo', t)} />
                {t}
              </label>
            ))}
          </div>
          {errores.tipo ? (
            <p className="cl-campo__error" id="r5-tipo-error">
              <Icono nombre="alerta" tamano={16} />
              {errores.tipo}
            </p>
          ) : null}
        </div>

        {(
          [
            ['numero', 'Número de cuenta'],
            ['confirma', celular ? 'Confirma el número' : 'Confirma el número de cuenta'],
          ] as const
        ).map(([campo, etiqueta]) => (
          <CampoForma key={campo} etiqueta={etiqueta} idControl={`r5-${campo}`} {...(errores[campo] ? { error: celular ? errorEnCelular(errores[campo]) : errores[campo] } : {})}>
            <Entrada tipo="numero" mono valor={f[campo]} alCambiar={(v) => cambiar(campo, celular ? cuentaEscrita(v) : v)} autoComplete="off" {...(celular ? { placeholder: '0000 0000 0000' } : {})} {...(campo === 'confirma' ? { onPaste: (e) => e.preventDefault() } : {})} />
          </CampoForma>
        ))}

        {celular ? (
          <p className="rw-al-pie">La revisamos en máximo 1 día hábil. Para cambiarla después te pedimos un código y otra certificación.</p>
        ) : (
          <NotaAlta>Para guardarla te enviamos un código. Los primeros 7 días, una persona de Clover revisa cada pago antes de que salga.</NotaAlta>
        )}
      </div>

      <AccionesAlta>
        {titular && celular ? (
          <Boton variante="compra" onClick={abrirArchivo}>
            Subir otra certificación
          </Boton>
        ) : (
          <Boton variante="compra" type="submit" deshabilitado={titular || guardando || (leyendo && !celular)} aria-busy={guardando || undefined}>
            {guardando ? 'Enviando código…' : errorRed ? 'Reintentar' : 'Guardar'}
          </Boton>
        )}
        {salida}
      </AccionesAlta>
    </form>
  );
}

function DialogosBanco({ cual, alCerrar, salirA }: { cual: Dialogos; alCerrar: () => void; salirA: string }) {
  const router = useRouter();
  const repo = useRepositorio();
  const variante = useVariante();
  const [recordado, setRecordado] = useState<RecordatorioCuenta | null>(variante === 'despues-enviado' ? RECORDATORIO_EJEMPLO : null);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const despues = cual !== 'salir';
  const celular = useCelular();

  async function recordar() {
    setEnviando(true);
    setFallo(null);
    try {
      setRecordado(await repo.recordarCuentaBancaria());
    } catch (e) {
      setFallo(mensajeServidor(e) ?? 'No pudimos enviarte el enlace. Puedes registrarla cuando quieras en «Cuenta bancaria».');
    } finally {
      setEnviando(false);
    }
  }

  if (cual !== null && despues && recordado) {
    return (
      <Dialogo abierto alCerrar={() => router.push('/inicio')} titulo="Te lo recordamos" className="rw-alta-hoja" pie={<Boton onClick={() => router.push('/inicio')}>Ir al inicio</Boton>}>
        <p>{recordado.texto}</p>
        {recordado.enviadoA ? <p>Lo enviamos a {recordado.enviadoA}.</p> : null}
      </Dialogo>
    );
  }
  return (
    <Dialogo
      abierto={cual !== null}
      alCerrar={alCerrar}
      className="rw-alta-hoja"
      titulo={despues ? '¿Lo dejas para después?' : '¿Sales sin guardar?'}
      pie={
        <>
          <Boton variante="secundario" deshabilitado={enviando} onClick={() => (!despues ? router.push(salirA) : fallo ? router.push('/inicio') : void recordar())}>
            {!despues ? 'Salir sin guardar' : fallo ? 'Ir al inicio' : enviando ? 'Enviando el enlace…' : 'Dejarla para después'}
          </Boton>
          <Boton variante="compra" onClick={alCerrar}>
            Seguir aquí
          </Boton>
        </>
      }
    >
      <p>
        {despues
          ? celular
            ? 'Puedes crear tu rifa sin esto. La necesitamos antes de tu primer desembolso.'
            : 'Puedes crear tu primera rifa, pero necesitas la cuenta antes de enviarla a revisión. Te mandamos un correo con el enlace, para cuando tengas el certificado del banco.'
          : 'Lo que escribiste se borra.'}
      </p>
      {fallo ? (
        <p className="rw-al-error" role="alert">
          <Icono nombre="alerta" tamano={20} />
          {fallo}
        </p>
      ) : null}
    </Dialogo>
  );
}

function CuentaGuardada({ cuenta, volver }: { cuenta: Guardada; volver?: () => void }) {
  const celular = useCelular();
  return (
    <EstadoCentrado
      tono="exito"
      icono="check"
      titulo="Cuenta guardada"
      texto={`${cuenta.banco} · ${cuenta.tipo} · termina en ${cuenta.terminaEn}. ${cuenta.esperaTexto ?? (!celular ? ESPERA : cuenta.verificada ? 'Ya quedó confirmada.' : 'La confirmamos en máximo 1 día hábil.')}`}
      acciones={
        volver ? (
          <Boton onClick={volver}>{celular ? 'Volver' : 'Ver mi cuenta'}</Boton>
        ) : (
          <Boton href="/inicio" comoEnlace={Link}>
            Ir al inicio
          </Boton>
        )
      }
    />
  );
}

const TITULO = (
  <>
    ¿Dónde te <br className="rw-solo-celular" />
    enviamos la plata?
  </>
);
const APOYO = 'Aquí te desembolsamos lo recaudado, después de entregar el premio.';

// ---------------------------------------------------------------- Paso 4 del alta

const EN_CELULAR = { titulo: 'Cuenta bancaria', paso: { actual: 3, total: 3, nombre: 'Tu banco' } };

function BancoAlta({ rifador, inicial, variante }: { rifador: Rifador; inicial: Formulario; variante: string }) {
  const router = useRouter();
  const celular = useCelular();
  const [dialogo, setDialogo] = useState<Dialogos>(variante === 'despues' || variante === 'salir' ? variante : variante === 'despues-enviado' ? 'despues' : null);
  const [probar, setProbar] = useState(() => envioDeVariante(variante));
  const b = useFormularioBanco({ rifador, inicial, titularError: variante === 'titular', sinRed: variante === 'sin-red', subiendo: variante === 'subiendo' });
  const cuenta = b.guardada ?? (variante === 'guardada' && rifador.cuentaBancaria ? rifador.cuentaBancaria : null);
  if (cuenta) {
    return (
      <MarcoPasos pasos={PASOS_ALTA} actual={4} className="rw-alta" celular={{ titulo: '' }} {...(celular ? { atras: { etiqueta: 'Ir al inicio', alPresionar: () => router.push('/inicio') } } : {})}>
        <CuentaGuardada cuenta={cuenta} />
      </MarcoPasos>
    );
  }
  const envio = b.envio ?? probar;
  if (envio) {
    const corregir = () => {
      setProbar(null);
      b.corregir();
    };
    return (
      <MarcoPasos
        pasos={PASOS_ALTA}
        actual={4}
        ancho="angosto"
        className="rw-alta"
        celular={{ titulo: 'Cuenta bancaria' }}
        atras={{ etiqueta: 'Volver', alPresionar: corregir }}
        salida={<EnlaceSalida alPresionar={() => setDialogo('despues')}>Seguir después</EnlaceSalida>}
        lateral={<TuPlata />}
        etiquetaLateral="Cómo cuidamos tu plata"
        capas={<DialogosBanco cual={dialogo} alCerrar={() => setDialogo(null)} salirA="/identidad/estado" />}
      >
        <PasoCodigoBanco b={b} envio={envio} variante={variante} alCorregir={corregir} />
      </MarcoPasos>
    );
  }
  return (
    <MarcoPasos
      pasos={PASOS_ALTA}
      actual={4}
      ancho="angosto"
      className="rw-alta"
      celular={EN_CELULAR}
      atras={{ etiqueta: 'Volver', alPresionar: () => (b.sucio ? setDialogo('salir') : router.push('/identidad/estado')) }}
      salida={<EnlaceSalida alPresionar={() => setDialogo('despues')}>Seguir después</EnlaceSalida>}
      lateral={<TuPlata />}
      etiquetaLateral="Cómo cuidamos tu plata"
      capas={<DialogosBanco cual={dialogo} alCerrar={() => setDialogo(null)} salirA="/identidad/estado" />}
    >
      <TituloAlta apoyo={APOYO}>{TITULO}</TituloAlta>
      <CamposBanco
        rifador={rifador}
        b={b}
        salida={
          <Boton variante="secundario" onClick={() => setDialogo('despues')}>
            Lo hago después
          </Boton>
        }
      />
    </MarcoPasos>
  );
}

export function DatosBancariosAlta() {
  const repo = useRepositorio();
  const variante = useVariante();
  const rifador = useDatos((r) => r.obtenerRifador(), []);
  if (rifador.estado !== 'listo') {
    return (
      <MarcoPasos pasos={PASOS_ALTA} actual={4} ancho="angosto" className="rw-alta" celular={EN_CELULAR} salida={<EnlaceSalida href="/inicio">Seguir después</EnlaceSalida>}>
        {rifador.estado === 'cargando' ? <CargandoAlta /> : <EstadoErrorCarga alReintentar={rifador.recargar} />}
      </MarcoPasos>
    );
  }
  const inicial = repo.origen === 'ejemplo' && variante !== 'vacia' ? llena(rifador.datos) : vacio();
  return <BancoAlta key={variante} rifador={rifador.datos} inicial={inicial} variante={variante} />;
}

// ---------------------------------------------------------------- Desde el menú

function CuentaRegistrada({ rifador, cuenta, alCambiar, preguntar }: { rifador: Rifador; cuenta: CuentaBancaria; alCambiar: () => void; preguntar: boolean }) {
  const [abierto, setAbierto] = useState(preguntar);
  const celular = useCelular();
  const devuelta = celular ? cuenta.devuelta : undefined;
  return (
    <>
      {celular ? <TituloAlta>Tu cuenta</TituloAlta> : <Encabezado titulo="Tu cuenta" soloEscritorio />}
      <section className="rw-cuenta" aria-label="Cuenta registrada">
        <div className="rw-cuenta__tope">
          <span className="rw-al-caja">
            <Icono nombre="banco" tamano={20} />
          </span>
          {devuelta ? (
            <Etiqueta tono="alerta">Hay que corregirla</Etiqueta>
          ) : (
            <Etiqueta tono={cuenta.verificada ? 'exito' : 'pendiente'} {...(celular ? { icono: cuenta.verificada ? 'check' : 'reloj' } : {})}>{cuenta.verificada ? 'Confirmada' : celular ? 'Por confirmar' : 'La estamos confirmando'}</Etiqueta>
          )}
        </div>
        <p className="rw-cuenta__numero" aria-label={`Cuenta terminada en ${cuenta.terminaEn}`}>
          {celular ? '••••' : '●●●●'} {cuenta.terminaEn}
        </p>
        <b>
          {cuenta.banco} · {cuenta.tipo}
        </b>
        <small>
          {cuenta.titular} ·{' '}
          <span className="rw-al-junta">
            {cuenta.documentoTitular ? `${rifador.nit ? 'NIT' : 'C.C.'} ${cuenta.documentoTitular}` : 'Con tu mismo documento'}
          </span>
        </small>
      </section>
      {devuelta ? <ErrorAlta>{devuelta.motivo || 'No pudimos pagarte en esta cuenta. Registra otra para recibir tus desembolsos.'}</ErrorAlta> : null}
      <NotaAlta>{(celular ? undefined : cuenta.esperaTexto) ?? 'Aquí te llega el desembolso de cada rifa, después de entregar el premio.'}</NotaAlta>
      {celular && cuenta.esperaTexto && !devuelta ? <NotaAlta icono="reloj">{cuenta.esperaTexto}</NotaAlta> : null}
      <AccionesAlta>
        {devuelta ? (
          <Boton variante="compra" onClick={alCambiar}>
            Corregir mi cuenta
          </Boton>
        ) : (
          <Boton variante="secundario" onClick={() => setAbierto(true)}>
            Cambiar cuenta
          </Boton>
        )}
      </AccionesAlta>
      <Dialogo
        abierto={abierto}
        alCerrar={() => setAbierto(false)}
        titulo="Cambiar tu cuenta"
        className="rw-alta-hoja"
        pie={
          <>
            <Boton variante="secundario" onClick={() => setAbierto(false)}>
              Dejarla como está
            </Boton>
            <Boton variante="compra" onClick={alCambiar}>
              {celular ? 'Registrar otra cuenta' : 'Cambiar la cuenta'}
            </Boton>
          </>
        }
      >
        {celular ? (
          <p>Por seguridad te pedimos una certificación nueva, a nombre del mismo titular, y un código. Cuando la guardes, reemplaza a la cuenta actual.</p>
        ) : (
          <>
            <p>Te pedimos una certificación nueva, a nombre del mismo titular, y un código. Al guardarla, la cuenta nueva reemplaza a la actual.</p>
            <p>{ESPERA}</p>
          </>
        )}
      </Dialogo>
    </>
  );
}

function BancoMenu({ rifador, conCuenta, variante, alTerminar, alVolverRef }: { rifador: Rifador; conCuenta: boolean; variante: string; alTerminar: () => void; alVolverRef: { current: (() => boolean) | null } }) {
  const celular = useCelular();
  const [dialogo, setDialogo] = useState<Dialogos>(null);
  const [probar, setProbar] = useState(() => envioDeVariante(variante));
  const b = useFormularioBanco({ rifador, inicial: probar ? llena(rifador) : vacio() });
  const { guardada, sucio, corregir } = b;
  const conCodigo = Boolean(b.envio ?? probar);
  // «Atrás» en celular: del código se vuelve al formulario y, con algo escrito, se pregunta antes de salir.
  useEffect(() => {
    alVolverRef.current = () => {
      if (guardada) alTerminar();
      else if (conCodigo) {
        setProbar(null);
        corregir();
      } else if (sucio) setDialogo('salir');
      else return false;
      return true;
    };
    return () => {
      alVolverRef.current = null;
    };
  });
  if (b.guardada) return <CuentaGuardada cuenta={b.guardada} volver={alTerminar} />;
  const envio = b.envio ?? probar;
  if (envio) {
    return (
      <div className="rw-cuenta-form">
        <PasoCodigoBanco
          b={b}
          envio={envio}
          variante={variante}
          alCorregir={() => {
            setProbar(null);
            b.corregir();
          }}
        />
      </div>
    );
  }
  return (
    <div className="rw-cuenta-form">
      <TituloAlta apoyo={APOYO}>{TITULO}</TituloAlta>
      <CamposBanco
        rifador={rifador}
        b={b}
        salida={
          conCuenta && !celular ? (
            <Boton variante="secundario" onClick={() => (b.sucio ? setDialogo('salir') : alTerminar())}>
              Dejarla como está
            </Boton>
          ) : null
        }
      />
      <DialogosBanco cual={dialogo} alCerrar={() => setDialogo(null)} salirA={celular ? '/historial' : '/inicio'} />
    </div>
  );
}

export function DatosBancariosMenu() {
  const variante = useVariante();
  const router = useRouter();
  const alVolver = useRef<(() => boolean) | null>(null);
  const rifador = useDatos((r) => r.obtenerRifador(), []);
  const [cambiando, setCambiando] = useState(variante === 'formulario' || envioDeVariante(variante) !== null);
  const cuenta = rifador.estado === 'listo' ? rifador.datos.cuentaBancaria : undefined;
  return (
    <Marco
      activo="banco"
      sinBarra="celular"
      claseContenido="rw-alta rw-alta-suelta"
      celular={{
        titulo: 'Cuenta bancaria',
        atras: () => {
          if (!alVolver.current?.()) router.push('/historial');
        },
      }}
    >
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Historial y cuenta', href: '/historial' }, { texto: 'Cuenta bancaria' }]} />
      </div>
      {rifador.estado === 'cargando' ? (
        <CargandoAlta />
      ) : rifador.estado === 'error' ? (
        <EstadoErrorCarga alReintentar={rifador.recargar} />
      ) : cuenta && !cambiando ? (
        <CuentaRegistrada rifador={rifador.datos} cuenta={variante === 'sin-confirmar' ? { ...cuenta, verificada: false } : variante === 'en-espera' ? { ...cuenta, esperaTexto: 'Por seguridad, los pagos automáticos a esta cuenta empiezan el 07/12/2026. Antes, los aprueba una persona.' } : variante === 'devuelta' ? { ...cuenta, verificada: false, devuelta: { motivo: 'La certificación está a nombre de otra persona. Sube una de una cuenta a tu nombre.' } } : cuenta} alCambiar={() => setCambiando(true)} preguntar={variante === 'cambiar'} />
      ) : (
        <BancoMenu
          rifador={rifador.datos}
          conCuenta={!!cuenta}
          variante={variante}
          alVolverRef={alVolver}
          alTerminar={() => {
            setCambiando(false);
            rifador.recargar();
          }}
        />
      )}
    </Marco>
  );
}
