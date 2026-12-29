'use client';

/**
 * R5 · Cuenta bancaria: en el alta (paso 4) y en `/cuenta/banco`, donde primero se ve la cuenta registrada.
 * Lee `obtenerRifador`, sube la certificación con `subirArchivo`, pide el código que autoriza esos datos
 * (`pedirCodigoCuenta`) y escribe con `guardarCuentaBancaria`. Si algo cambia después de pedirlo, se pide otro.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { textoArchivosPermitidos, validarArchivo, validarCuenta, type CanalCodigo, type CodigoEnviado, type CuentaBancaria, type RecordatorioCuenta, type Rifador, ErrorRepositorio } from '@clover/datos-rifadores';
import { Boton, Campo as CampoForma, Entrada, Etiqueta, Icono, Selector } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo, Encabezado, EstadoCentrado, EstadoErrorCarga, Migas } from '@/locales/kit';
import { EnlaceSalida, Marco, MarcoPasos, PASOS_ALTA } from '@/locales/marcos';
import { useTextosPendientes } from '@/locales/marco/textos-pendientes';
import { useVariante } from '@/locales/variante';
import { aDonde, CajaCodigo, mensajeServidor, useCodigo } from './codigo';
import { pesoArchivo, useArchivoLocal, type ArchivoLocal } from './comun';
import { AccionesAlta, AvisoRed, CargandoAlta, EnlaceAlta, NotaAlta, TarjetaArchivo, TituloAlta, TuPlata } from './piezas-alta';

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

type Guardada = { banco: string; tipo: Tipo; terminaEn: string; esperaTexto?: string };
type Dialogos = 'despues' | 'salir' | null;

const RECORDATORIO_EJEMPLO: RecordatorioCuenta = { enviadoA: 'an***@ejemplo.com', texto: 'Te enviamos el enlace para registrarla cuando tengas el certificado.' };
/** Lo que se dice de una cuenta nueva mientras no llega el texto del servidor. */
const ESPERA = 'Los primeros 7 días, los pagos no salen solos: los revisa una persona de Clover.';

function useFormularioBanco({ rifador, inicial, titularError, sinRed, subiendo }: { rifador: Rifador; inicial: Formulario; titularError?: boolean; sinRed?: boolean; subiendo?: boolean }) {
  const repo = useRepositorio();
  const [f, setF] = useState<Formulario>(inicial);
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

  const archivo = useArchivoLocal('r5-archivo', (a: ArchivoLocal) => {
    // Mismos mensajes que la API (`TIPO_NO_PERMITIDO`, `ARCHIVO_DEMASIADO_GRANDE`); la API vuelve a revisar.
    const malo = validarArchivo('certificacion_bancaria', { nombre: a.nombre, tipo: a.tipo, tamano: a.bytes });
    if (malo) {
      setErrores((e) => ({ ...e, certificado: malo.mensaje }));
      return;
    }
    setTitular(false);
    setF((v) => ({ ...v, certificado: { nombre: a.nombre, nota: pesoArchivo(a.bytes) } }));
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
        // Se llena solo lo que está vacío: nunca se cambia lo que la persona ya escribió.
        setF((v) =>
          v.certificado?.nombre === a.nombre
            ? {
                ...v,
                certificado: { ...v.certificado, ref: referencia, ...(l.expedida ? { nota: `Expedida el ${l.expedida}` } : {}) },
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
    setGuardada({ banco: c.banco, tipo: c.tipo, terminaEn: c.terminaEn, ...(c.esperaTexto ? { esperaTexto: c.esperaTexto } : {}) });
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
    cambiar,
    guardar,
    pedirCodigo,
    escribirCuenta,
    dialogoTextos: textos.dialogo,
    /** Vuelve al formulario con lo escrito. El código enviado ya no se usa: al guardar se pide otro. */
    corregir: () => setEnvio(null),
    sucio: JSON.stringify(f) !== JSON.stringify(inicial),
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
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void c.verificar();
      }}
    >
      <TituloAlta apoyo={aDonde(c.envio)}>Confirma que eres tú</TituloAlta>
      <div className="rw-al-archivo rw-b5-cuenta">
        <span className="rw-al-caja">
          <Icono nombre="banco" tamano={20} />
        </span>
        <div className="rw-al-archivo__texto">
          <b>
            {b.f.banco} · {b.f.tipo}
          </b>
          <span>Cuenta terminada en {termina}</span>
        </div>
        <EnlaceAlta alPresionar={alCorregir} etiqueta="Cambiar los datos de la cuenta">
          Cambiar
        </EnlaceAlta>
      </div>
      <CajaCodigo c={c} etiqueta="Código para guardar la cuenta" />
      <NotaAlta>El código solo sirve para esta cuenta. No lo compartas con nadie: Clover nunca te lo pide.</NotaAlta>
      <AccionesAlta>
        {c.pideOtro ? (
          <Boton onClick={() => void c.reenviar()} deshabilitado={c.pidiendo}>
            Pedir un código nuevo
          </Boton>
        ) : (
          <Boton variante="compra" type="submit" deshabilitado={c.verificando} aria-busy={c.verificando || undefined}>
            {c.verificando ? 'Guardando…' : c.fallo?.tipo === 'red' ? 'Reintentar' : 'Guardar la cuenta'}
          </Boton>
        )}
        <Boton variante="secundario" onClick={alCorregir} deshabilitado={c.verificando}>
          Volver
        </Boton>
      </AccionesAlta>
    </form>
  );
}

function documentoDe(r: Rifador): string {
  // El servidor no entrega la cédula de una persona natural: sin ella no se deja el rótulo solo.
  return r.nit ? `NIT ${r.nit}` : r.representante?.cedula ? `C.C. ${r.representante.cedula}` : 'Con tu mismo documento';
}

function CamposBanco({ rifador, b, salida }: { rifador: Rifador; b: Banco; salida: ReactNode }) {
  const { f, errores, titular, leyendo, guardando, errorRed, motivo, archivo, cambiar, guardar } = b;
  const lista = useDatos((r) => r.listarBancos(), []);
  const bancos = Array.from(new Set([...(lista.estado === 'listo' ? lista.datos : []), rifador.cuentaBancaria?.banco, f.banco].filter((x): x is string => !!x)));
  const juridica = rifador.tipoPersona === 'juridica';
  const cambiarArchivo = (texto: string) => (
    <EnlaceAlta alPresionar={archivo.abrir} etiqueta={`${texto} la certificación`}>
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
      <div className="rw-al-pila rw-al-pila--16">
        {errorRed ? <AvisoRed>No pudimos guardar tu cuenta. Lo que escribiste sigue aquí.</AvisoRed> : null}
        {motivo ? (
          <p className="rw-al-error" role="alert">
            <Icono nombre="alerta" tamano={20} />
            {motivo}
          </p>
        ) : null}

        <div className="rw-al-archivo">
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
          <p className="rw-al-pie">De menos de 30 días, a nombre del titular. {textoArchivosPermitidos('certificacion_bancaria')}</p>
          <input id="r5-archivo" className="cl-solo-lector" type="file" accept="application/pdf,.pdf" onChange={archivo.alCambiar} tabIndex={-1} aria-labelledby="r5-cert" />
          <div className={`rw-al-suelta${archivo.encima ? ' is-encima' : ''}`} {...archivo.soltar}>
            {leyendo && f.certificado ? (
              <div role="status">
                <TarjetaArchivo titulo={f.certificado.nombre} detalle="Leyendo la certificación…" avance />
              </div>
            ) : titular ? (
              <TarjetaArchivo
                estado="alerta"
                titulo={f.certificado?.nombre ?? 'Certificación bancaria'}
                detalle={juridica ? `Está a nombre de ${rifador.representante?.nombre ?? 'otra persona'}, no de ${rifador.nombre}` : 'Está a nombre de otra persona. Solo desembolsamos a cuentas a tu nombre.'}
              />
            ) : errores.certificado ? (
              <TarjetaArchivo estado="alerta" titulo={f.certificado ? f.certificado.nombre : 'Falta la certificación'} detalle={errores.certificado} accion={cambiarArchivo('Subir')} />
            ) : f.certificado ? (
              <TarjetaArchivo estado="lista" titulo={f.certificado.nombre} detalle={f.certificado.nota} accion={cambiarArchivo('Cambiar')} />
            ) : (
              <TarjetaArchivo icono="subir" titulo="Subir la certificación" detalle="Elige el PDF o arrástralo aquí" accion={cambiarArchivo('Subir')} />
            )}
          </div>
          {titular ? (
            <Boton className="rw-al-otro-archivo" variante="secundario" icono="subir" onClick={archivo.abrir}>
              Subir otra certificación
            </Boton>
          ) : null}
        </div>

        <CampoForma etiqueta="Banco" idControl="r5-banco" {...(errores.banco ? { error: errores.banco } : {})}>
          <Selector opciones={bancos.map((x) => ({ valor: x, etiqueta: x }))} valor={f.banco} alCambiar={(v) => cambiar('banco', v)} marcador="Elige tu banco" />
        </CampoForma>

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
            ['confirma', 'Confirma el número de cuenta'],
          ] as const
        ).map(([campo, etiqueta]) => (
          <CampoForma key={campo} etiqueta={etiqueta} idControl={`r5-${campo}`} {...(errores[campo] ? { error: errores[campo] } : {})}>
            <Entrada tipo="numero" mono valor={f[campo]} alCambiar={(v) => cambiar(campo, v)} autoComplete="off" {...(campo === 'confirma' ? { onPaste: (e) => e.preventDefault() } : {})} />
          </CampoForma>
        ))}

        <NotaAlta>Para guardarla te enviamos un código. Los primeros 7 días, una persona de Clover revisa cada pago antes de que salga.</NotaAlta>
      </div>

      <AccionesAlta>
        <Boton variante="compra" type="submit" deshabilitado={titular || guardando || leyendo} aria-busy={guardando || undefined}>
          {guardando ? 'Enviando código…' : errorRed ? 'Reintentar' : 'Guardar'}
        </Boton>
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
      <Dialogo abierto alCerrar={() => router.push('/inicio')} titulo="Te lo recordamos" pie={<Boton onClick={() => router.push('/inicio')}>Ir al inicio</Boton>}>
        <p>{recordado.texto}</p>
        {recordado.enviadoA ? <p>Lo enviamos a {recordado.enviadoA}.</p> : null}
      </Dialogo>
    );
  }
  return (
    <Dialogo
      abierto={cual !== null}
      alCerrar={alCerrar}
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
          ? 'Puedes crear tu primera rifa, pero necesitas la cuenta antes de enviarla a revisión. Te mandamos un correo con el enlace, para cuando tengas el certificado del banco.'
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
  return (
    <EstadoCentrado
      tono="exito"
      icono="check"
      titulo="Cuenta guardada"
      texto={`${cuenta.banco} · ${cuenta.tipo} · termina en ${cuenta.terminaEn}. ${cuenta.esperaTexto ?? ESPERA}`}
      acciones={
        volver ? (
          <Boton onClick={volver}>Ver mi cuenta</Boton>
        ) : (
          <Boton href="/inicio" comoEnlace={Link}>
            Ir al inicio
          </Boton>
        )
      }
    />
  );
}

const TITULO = '¿Dónde te enviamos la plata?';
const APOYO = 'Aquí te desembolsamos lo recaudado, después de entregar el premio.';

// ---------------------------------------------------------------- Paso 4 del alta

function BancoAlta({ rifador, inicial, variante }: { rifador: Rifador; inicial: Formulario; variante: string }) {
  const router = useRouter();
  const [dialogo, setDialogo] = useState<Dialogos>(variante === 'despues' || variante === 'salir' ? variante : variante === 'despues-enviado' ? 'despues' : null);
  const [probar, setProbar] = useState(() => envioDeVariante(variante));
  const b = useFormularioBanco({ rifador, inicial, titularError: variante === 'titular', sinRed: variante === 'sin-red', subiendo: variante === 'subiendo' });
  const cuenta = b.guardada ?? (variante === 'guardada' && rifador.cuentaBancaria ? rifador.cuentaBancaria : null);
  if (cuenta) {
    return (
      <MarcoPasos pasos={PASOS_ALTA} actual={4}>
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
      <MarcoPasos pasos={PASOS_ALTA} actual={4} ancho="angosto" salida={<EnlaceSalida href="/inicio">Seguir después</EnlaceSalida>}>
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
  return (
    <>
      <Encabezado titulo="Tu cuenta" soloEscritorio />
      <section className="rw-cuenta" aria-label="Cuenta registrada">
        <div className="rw-cuenta__tope">
          <span className="rw-al-caja">
            <Icono nombre="banco" tamano={20} />
          </span>
          <Etiqueta tono={cuenta.verificada ? 'exito' : 'pendiente'}>{cuenta.verificada ? 'Confirmada' : 'La estamos confirmando'}</Etiqueta>
        </div>
        <p className="rw-cuenta__numero" aria-label={`Cuenta terminada en ${cuenta.terminaEn}`}>
          ●●●● {cuenta.terminaEn}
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
      <NotaAlta>{cuenta.esperaTexto ?? 'Aquí te llega el desembolso de cada rifa, después de entregar el premio.'}</NotaAlta>
      <AccionesAlta>
        <Boton variante="secundario" onClick={() => setAbierto(true)}>
          Cambiar cuenta
        </Boton>
      </AccionesAlta>
      <Dialogo
        abierto={abierto}
        alCerrar={() => setAbierto(false)}
        titulo="Cambiar tu cuenta"
        pie={
          <>
            <Boton variante="secundario" onClick={() => setAbierto(false)}>
              Dejarla como está
            </Boton>
            <Boton variante="compra" onClick={alCambiar}>
              Cambiar la cuenta
            </Boton>
          </>
        }
      >
        <p>Te pedimos una certificación nueva, a nombre del mismo titular, y un código. Al guardarla, la cuenta nueva reemplaza a la actual.</p>
        <p>{ESPERA}</p>
      </Dialogo>
    </>
  );
}

function BancoMenu({ rifador, conCuenta, variante, alTerminar }: { rifador: Rifador; conCuenta: boolean; variante: string; alTerminar: () => void }) {
  const [dialogo, setDialogo] = useState<Dialogos>(null);
  const [probar, setProbar] = useState(() => envioDeVariante(variante));
  const b = useFormularioBanco({ rifador, inicial: probar ? llena(rifador) : vacio() });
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
          conCuenta ? (
            <Boton variante="secundario" onClick={() => (b.sucio ? setDialogo('salir') : alTerminar())}>
              Dejarla como está
            </Boton>
          ) : null
        }
      />
      <DialogosBanco cual={dialogo} alCerrar={() => setDialogo(null)} salirA="/inicio" />
    </div>
  );
}

export function DatosBancariosMenu() {
  const variante = useVariante();
  const rifador = useDatos((r) => r.obtenerRifador(), []);
  const [cambiando, setCambiando] = useState(variante === 'formulario' || envioDeVariante(variante) !== null);
  const cuenta = rifador.estado === 'listo' ? rifador.datos.cuentaBancaria : undefined;
  return (
    <Marco activo="banco" celular={{ titulo: 'Cuenta bancaria', atras: '/historial' }}>
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Historial y cuenta', href: '/historial' }, { texto: 'Cuenta bancaria' }]} />
      </div>
      {rifador.estado === 'cargando' ? (
        <CargandoAlta />
      ) : rifador.estado === 'error' ? (
        <EstadoErrorCarga alReintentar={rifador.recargar} />
      ) : cuenta && !cambiando ? (
        <CuentaRegistrada rifador={rifador.datos} cuenta={variante === 'sin-confirmar' ? { ...cuenta, verificada: false } : variante === 'en-espera' ? { ...cuenta, esperaTexto: 'Por seguridad, los pagos automáticos a esta cuenta empiezan el 07/12/2026. Antes, los aprueba una persona.' } : cuenta} alCambiar={() => setCambiando(true)} preguntar={variante === 'cambiar'} />
      ) : (
        <BancoMenu
          rifador={rifador.datos}
          conCuenta={!!cuenta}
          variante={variante}
          alTerminar={() => {
            setCambiando(false);
            rifador.recargar();
          }}
        />
      )}
    </Marco>
  );
}
