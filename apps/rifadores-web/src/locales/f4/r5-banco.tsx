'use client';

/**
 * R5 · Datos bancarios (diseno/rweb/src/R5-1440*.html): en el alta (plantilla Entrada) y desde el menú.
 * Lee `obtenerRifador` y escribe con `guardarCuentaBancaria`. La lectura de la certificación es simulada:
 * el archivo queda en el navegador.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { textoArchivosPermitidos, validarArchivo, validarCuenta, type CuentaBancaria, type Rifador, BANCOS } from '@clover/datos-rifadores';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '@/locales/dialogo';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { Icono } from '@/locales/icono';
import { MarcoEntrada, MarcoEscritorio } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { BarraAlta, BotonBarra, MarcaAlta, useArchivoLocal, type ArchivoLocal } from './comun';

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

function ErrorBanco({ id, texto }: { id: string; texto?: string }) {
  if (!texto) return null;
  return (
    <span className="cl-campo__error" id={id}>
      <Icono nombre="error-circulo" tamano={16} />
      {texto}
    </span>
  );
}

function FormularioBanco({ rifador, inicial, modo, titularError, conDialogo }: { rifador: Rifador; inicial: Formulario; modo: 'alta' | 'menu'; titularError: boolean; conDialogo: boolean }) {
  const repo = useRepositorio();
  const router = useRouter();
  const [f, setF] = useState<Formulario>(inicial);
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [titular, setTitular] = useState(titularError);
  const [leyendo, setLeyendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorRed, setErrorRed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [despues, setDespues] = useState(conDialogo);
  const [salir, setSalir] = useState(false);

  const archivo = useArchivoLocal('r5-archivo', (a: ArchivoLocal) => {
    // Mismos mensajes que la API (`TIPO_NO_PERMITIDO`, `ARCHIVO_DEMASIADO_GRANDE`); la API vuelve a revisar.
    const malo = validarArchivo('certificacion_bancaria', { nombre: a.nombre, tipo: a.tipo, tamano: a.bytes });
    if (malo) {
      setErrores((e) => ({ ...e, certificado: malo.mensaje }));
      return;
    }
    setTitular(false);
    setLeyendo(true);
    const nota = a.bytes >= 1048576 ? `${(a.bytes / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(a.bytes / 1024))} KB`;
    setF((v) => ({ ...v, certificado: { nombre: a.nombre, nota } }));
    setErrores((e) => ({ ...e, certificado: undefined }));
    if (!a.archivo) {
      setLeyendo(false);
      return;
    }
    repo.subirArchivo('certificacion_bancaria', a.archivo, a.nombre).then(
      (s) => {
        setF((v) => (v.certificado?.nombre === a.nombre ? { ...v, certificado: { ...v.certificado, ref: s.referencia } } : v));
        setLeyendo(false);
      },
      (err: unknown) => {
        setF((v) => ({ ...v, certificado: null }));
        setErrores((e) => ({ ...e, certificado: err instanceof Error ? err.message : 'No pudimos subir el archivo. Inténtalo de nuevo.' }));
        setLeyendo(false);
      },
    );
  });

  useEffect(() => {
    if (!toast || modo !== 'alta') return undefined;
    const t = setTimeout(() => router.push('/inicio'), 1500);
    return () => clearTimeout(t);
  }, [toast, modo, router]);

  const cambiar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => {
    setF((v) => ({ ...v, [campo]: valor }));
    setErrores((e) => (e[campo as Campo] ? { ...e, [campo]: undefined } : e));
  };

  const sucio = JSON.stringify(f) !== JSON.stringify(inicial);
  const bancos = Array.from(new Set([...BANCOS, rifador.cuentaBancaria?.banco, f.banco].filter((b): b is string => !!b)));

  async function guardar() {
    const e = validarBanco(f);
    setErrores(e);
    setErrorRed(false);
    if (Object.keys(e).length > 0) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setGuardando(true);
    try {
      await repo.guardarCuentaBancaria({
        banco: f.banco,
        tipo: f.tipo ?? 'Ahorros',
        titular: rifador.nombre,
        documentoTitular: rifador.nit ?? rifador.representante?.cedula ?? '',
        numero: f.numero,
        ...(f.certificado ? { certificacion: f.certificado.ref ?? f.certificado.nombre } : {}),
      });
      setToast('Cuenta guardada. La confirmamos en máximo 1 día hábil.');
    } catch {
      setErrorRed(true);
    } finally {
      setGuardando(false);
    }
  }

  const alta = modo === 'alta';
  const juridica = rifador.tipoPersona === 'juridica';
  const g = titular ? 16 : 24;
  const nit = rifador.nit ? `NIT ${rifador.nit}` : `C.C. ${rifador.representante?.cedula ?? ''}`;

  const aviso = (
    <div className="cl-aviso" style={alta ? { marginTop: 16 } : undefined}>
      <Icono nombre="info" />
      <p>Revisamos que la certificación coincida con el titular y el número. Si después cambias de cuenta, te pediremos un código y una certificación nueva.</p>
    </div>
  );

  const formulario: ReactNode = (
    <>
      <div className="w4-encabezado">
        <h2 className="cl-h2">¿Dónde te enviamos el dinero?</h2>
        <p className="cl-cuerpo cl-texto-2">
          {juridica
            ? `Aquí te desembolsamos lo recaudado después de entregar el premio. La cuenta debe estar a nombre de ${rifador.nombre}`
            : 'Aquí te desembolsamos lo recaudado después de entregar el premio. La cuenta debe estar a tu nombre.'}
          {juridica && !rifador.nombre.endsWith('.') ? '.' : ''}
        </p>
      </div>

      <div className="cl-campo" style={{ marginTop: g }}>
        <span className="cl-campo__etiqueta" id="r5-titular">
          Titular de la cuenta
        </span>
        <div className="w4-lectura" aria-labelledby="r5-titular">
          <div className="w4-lectura__texto">
            <span>{rifador.nombre}</span>
            <span className="cl-dato cl-texto-2">{nit}</span>
          </div>
          <Icono nombre="candado" tamano={20} etiqueta="No se puede cambiar" />
        </div>
        <span className="cl-campo__ayuda">Es el titular verificado. Por seguridad, no se puede cambiar.</span>
      </div>

      <div className="w4-fila-banco r4-fila-banco" style={{ marginTop: g }}>
        <div className={`cl-campo${errores.banco ? ' is-error' : ''}`}>
          <label className="cl-campo__etiqueta" htmlFor="r5-banco">
            Banco
          </label>
          <span className={`cl-entrada${f.banco ? '' : ' w4-vacio'}`}>
            <select id="r5-banco" value={f.banco} onChange={(e) => cambiar('banco', e.target.value)} aria-invalid={errores.banco ? true : undefined} aria-describedby={errores.banco ? 'r5-banco-error' : undefined}>
              <option value="">Elige tu banco</option>
              {bancos.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <Icono nombre="abajo" tamano={20} />
          </span>
          <ErrorBanco id="r5-banco-error" texto={errores.banco} />
        </div>
        <div className={`cl-campo${errores.tipo ? ' is-error' : ''}`}>
          <span className="cl-campo__etiqueta" id="r5-tipo">
            Tipo de cuenta
          </span>
          <div className={`cl-segmentado${f.tipo ? '' : ' w4-seg-vacio'}`} role="radiogroup" aria-labelledby="r5-tipo" aria-describedby={errores.tipo ? 'r5-tipo-error' : undefined}>
            {(['Ahorros', 'Corriente'] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={f.tipo === t} onClick={() => cambiar('tipo', t)}>
                {t}
              </button>
            ))}
          </div>
          <ErrorBanco id="r5-tipo-error" texto={errores.tipo} />
        </div>
      </div>

      <div className="w4-dos r4-dos" style={{ marginTop: 16 }}>
        {(
          [
            ['numero', 'r5-numero', 'Número de cuenta'],
            ['confirma', 'r5-confirma', 'Confirma el número de cuenta'],
          ] as const
        ).map(([campo, id, etiqueta]) => (
          <div key={campo} className={`cl-campo${errores[campo] ? ' is-error' : ''}`}>
            <label className="cl-campo__etiqueta" htmlFor={id}>
              {etiqueta}
            </label>
            <span className="cl-entrada cl-entrada--mono">
              <input
                id={id}
                value={f[campo]}
                inputMode="numeric"
                autoComplete="off"
                onChange={(e) => cambiar(campo, e.target.value)}
                onPaste={campo === 'confirma' ? (e) => e.preventDefault() : undefined}
                aria-invalid={errores[campo] ? true : undefined}
                aria-describedby={errores[campo] ? `${id}-error` : undefined}
              />
            </span>
            <ErrorBanco id={`${id}-error`} texto={errores[campo]} />
          </div>
        ))}
      </div>

      <div className={`cl-campo${errores.certificado ? ' is-error' : ''}`} style={{ marginTop: g }}>
        <span className="cl-campo__etiqueta" id="r5-cert">
          Certificación bancaria
        </span>
        <span className="cl-campo__ayuda">
          Expedida hace menos de <span className="w4-n">30</span> días, a nombre del titular. {textoArchivosPermitidos('certificacion_bancaria')}
        </span>
        <input id="r5-archivo" className="cl-oculto" type="file" accept="application/pdf,.pdf" onChange={archivo.alCambiar} tabIndex={-1} aria-labelledby="r5-cert" />
        {f.certificado ? (
          <div className={`cl-archivo${titular ? ' w4-archivo-error' : ''}`} style={{ marginTop: 4 }} {...archivo.soltar}>
            <span className="cl-icono-caja">
              <Icono nombre="documento" />
            </span>
            <div style={{ minWidth: 0 }}>
              <p className="cl-archivo__nombre">{f.certificado.nombre}</p>
              {leyendo ? (
                <div className="r4-leyendo" role="status">
                  <span className="cl-progreso cl-progreso--fina">
                    <span className="cl-progreso__barra">
                      <span style={{ ['--valor' as string]: '60%' }} />
                    </span>
                  </span>
                  <span className="w4-pie cl-texto-2">Subiendo la certificación…</span>
                </div>
              ) : (
                <p className="cl-dato cl-texto-2" style={{ fontSize: 12, lineHeight: '17px' }}>
                  {f.certificado.nota}
                </p>
              )}
            </div>
            <button className="w4-archivo-cambiar r4-boton-enlace" type="button" onClick={archivo.abrir} aria-label="Cambiar la certificación">
              Cambiar
            </button>
          </div>
        ) : (
          <div className={`cl-carga w4-carga-banco${archivo.encima ? ' r4-encima' : ''}`} style={{ marginTop: 4 }} {...archivo.soltar}>
            <Icono nombre="subir" tamano={32} className="r4-negro" />
            <strong>Sube la certificación</strong>
            <span>Arrastra el archivo aquí</span>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={archivo.abrir}>
              Elegir archivo
            </button>
            <span className="w4-pie">{textoArchivosPermitidos('certificacion_bancaria')}</span>
          </div>
        )}
        <ErrorBanco id="r5-cert-error" texto={errores.certificado} />
      </div>

      {titular ? (
        <div className="cl-aviso w4-aviso-error w4-aviso-titular" role="alert" style={{ marginTop: 12 }}>
          <Icono nombre="error-circulo" />
          <div className="w4-pila-12" style={{ gap: 8 }}>
            <p className="cl-cuerpo-fuerte cl-texto-error">{juridica ? `La cuenta no está a nombre de ${rifador.nombre}` : 'La cuenta no está a tu nombre.'}</p>
            <p style={{ marginTop: -4 }}>
              {juridica
                ? `La certificación dice que el titular es ${rifador.representante?.nombre ?? ''}. Por seguridad, solo desembolsamos a cuentas del titular verificado. Sube la certificación de una cuenta de la empresa.`
                : 'La certificación dice que el titular es otra persona. Solo desembolsamos a cuentas a tu nombre.'}
            </p>
            <button className="cl-btn cl-btn--secundario" type="button" style={{ alignSelf: 'flex-start' }} onClick={archivo.abrir}>
              Subir otra certificación
            </button>
          </div>
        </div>
      ) : alta ? (
        aviso
      ) : null}

      {errorRed ? (
        <div className="cl-aviso" role="alert" style={{ marginTop: 16 }}>
          <Icono nombre="alerta" />
          <p>No pudimos guardar. Revisa tu conexión; lo que escribiste sigue aquí.</p>
        </div>
      ) : null}

      <div className="w4-accion r4-accion-banco" style={{ marginTop: alta ? (titular ? 16 : 24) : 32 }}>
        <button className="cl-btn" type="button" disabled={titular || guardando || leyendo} onClick={() => void guardar()} aria-busy={guardando || undefined}>
          {guardando ? 'Guardando…' : errorRed ? 'Reintentar' : 'Guardar'}
        </button>
        {alta ? (
          <button className="w4-enlace r4-boton-enlace" type="button" onClick={() => setDespues(true)}>
            Lo hago después
          </button>
        ) : null}
      </div>
    </>
  );

  const capas = (
    <>
      <div className="r4-toast-zona" aria-live="polite">
        {toast ? (
          <p className="cl-toast">
            <Icono nombre="check-circulo" />
            {toast}
          </p>
        ) : null}
      </div>
      {despues ? (
        <Dialogo etiqueta="¿Lo dejas para después?" alCerrar={() => setDespues(false)} className="w4-dialogo">
          <h2 className="cl-h3">¿Lo dejas para después?</h2>
          <p className="cl-cuerpo">Puedes crear tu primera rifa, pero necesitas la cuenta antes de enviarla a revisión.</p>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => router.push('/inicio')}>
              Ir al inicio
            </button>
            <button className="cl-btn" type="button" data-foco-inicial onClick={() => setDespues(false)}>
              Registrar ahora
            </button>
          </div>
        </Dialogo>
      ) : null}
      {salir ? (
        <Dialogo etiqueta="¿Sales sin guardar?" alCerrar={() => setSalir(false)} className="w4-dialogo">
          <h2 className="cl-h3">¿Sales sin guardar?</h2>
          <p className="cl-cuerpo">Lo que escribiste se borra.</p>
          <div className="w-dialogo__botones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => router.push('/identidad/estado')}>
              Salir sin guardar
            </button>
            <button className="cl-btn" type="button" data-foco-inicial onClick={() => setSalir(false)}>
              Seguir aquí
            </button>
          </div>
        </Dialogo>
      ) : null}
    </>
  );

  if (modo === 'menu') {
    return (
      <>
        <div className="w-reticula r4-reticula-banco">
          <section className="w-c7 w4-form-menu" aria-label="Cuenta bancaria">
            {formulario}
          </section>
          <aside className="w4-col-9" aria-label="Cómo revisamos la cuenta">
            {aviso}
          </aside>
        </div>
        {capas}
      </>
    );
  }

  const volver = () => (sucio ? setSalir(true) : router.push('/identidad/estado'));
  return (
    <>
      <BarraAlta titulo="Cuenta bancaria" izquierda={<BotonBarra icono="atras" etiqueta="Volver" alPulsar={volver} />} />
      <header className="w-cabecera-movil r4-movil r4-cabecera-alta">
        <BotonBarra icono="atras" etiqueta="Volver" alPulsar={volver} />
        <p className="w4-barra__titulo">Cuenta bancaria</p>
      </header>
      <div className="w4-cuerpo r4-banco" style={{ paddingTop: 16, paddingBottom: titular ? 24 : undefined }}>
        {formulario}
      </div>
      {capas}
    </>
  );
}

function useBanco() {
  return useDatos((r) => r.obtenerRifador(), []);
}

export function DatosBancariosAlta() {
  const repo = useRepositorio();
  const variante = useVariante();
  const rifador = useBanco();
  const marca = <MarcaAlta paso={3} estados={['hecho', 'hecho', 'actual']} />;
  let contenido: ReactNode;
  if (rifador.estado === 'cargando') contenido = <div className="w4-cuerpo"><Cargando /></div>;
  else if (rifador.estado === 'error') contenido = <div className="w4-cuerpo"><ErrorCarga reintentar={rifador.recargar} /></div>;
  else {
    const inicial = repo.origen === 'ejemplo' ? llena(rifador.datos) : vacio();
    contenido = <FormularioBanco key={variante} rifador={rifador.datos} inicial={inicial} modo="alta" titularError={variante === 'titular'} conDialogo={variante === 'despues'} />;
  }
  return (
    <MarcoEntrada marca={marca} claseTrabajo="w4-trabajo r4-trabajo">
      {contenido}
    </MarcoEntrada>
  );
}

export function DatosBancariosMenu() {
  const rifador = useBanco();
  return (
    <MarcoEscritorio activo="banco" migas="Cuenta" titulo="Cuenta bancaria" avisos>
      {rifador.estado === 'cargando' ? (
        <Cargando />
      ) : rifador.estado === 'error' ? (
        <ErrorCarga reintentar={rifador.recargar} />
      ) : (
        <FormularioBanco rifador={rifador.datos} inicial={vacio()} modo="menu" titularError={false} conDialogo={false} />
      )}
    </MarcoEscritorio>
  );
}
