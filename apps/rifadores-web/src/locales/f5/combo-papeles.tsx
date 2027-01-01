'use client';

/**
 * R10 en un combo: «Papeles de cada premio» y, en `/crear/evidencias/<premio>`, los de uno. Cada archivo se sube al
 * elegirlo y «Guardar» manda cada papel con sus datos. Estados de la lista: `listos` va con `?combo=listo`.
 */
import { useParams, useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { agruparMiles, falloDePapel, formatearFecha, formatearPesos, datosDeFactura, notaDeSerial, resumenDeFactura, serialPorEscribir, type DatosPapel, type FalloPapel, type LecturaSerial, type PremioCombo, type PruebaPremio, type TipoPruebaPremio } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Casilla, Etiqueta, Icono, Logo } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { EstadoCentrado, horaAhora, useCelular } from '@/locales/kit';
import { AsistentePasos } from './asistente-pasos';
import { leerPesos, mensajeSubida, revisarArchivo, sinCortar } from './comun';
import { conArticulo, deEse, detalleDe, enumerar, incluyeDe, plazoDe, textoSitio } from './combo';
import { DibujoPremio, FilasIcono } from './combo-piezas';
import { useAsistente } from './contexto';
import { CargaPdf, TarjetaDocumento, type ArchivoConError } from './documento';
import { nuevaClave } from './ejemplo';
import { Trazo } from './iconos-tanda2';
import { CampoForm, describe } from './piezas';

const CORTO: Record<TipoPruebaPremio, string> = { factura: 'factura', serial: 'serial', propiedad: 'propiedad', tradicion: 'certificado de tradición', avaluo: 'avalúo', paz_y_salvo: 'paz y salvo' };
const LARGO_CHASIS = 17;
const cortoDe = (p: PremioCombo, t: TipoPruebaPremio) => (t === 'serial' && p.tipo === 'vehiculo' ? 'chasis' : CORTO[t]);
const primeraMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** «Falta el paz y salvo», «Factura y chasis». */
export function resumenPapeles(p: PremioCombo): string {
  const faltan = p.pruebas.filter((x) => !x.lista);
  if (faltan.length) return `${faltan.length === 1 ? 'Falta' : 'Faltan'} ${enumerar(faltan.map((x) => `${x.tipo === 'factura' ? 'la' : 'el'} ${cortoDe(p, x.tipo)}`))}`;
  return primeraMayuscula(enumerar(p.pruebas.map((x) => cortoDe(p, x.tipo))));
}
const papelesListos = (p: PremioCombo) => p.pruebas.every((x) => x.lista);

export function PapelesDelCombo() {
  const a = useAsistente();
  const router = useRouter();
  const celular = useCelular();
  const premios = a.borrador.combo?.premios ?? [];
  const falta = premios.find((p) => !papelesListos(p));
  const listos = premios.filter(papelesListos).length;
  return (
    <AsistentePasos
      paso={5}
      titulo="Papeles de cada premio"
      apoyo="Los revisamos uno por uno."
      celular={{ nombre: 'Evidencias' }}
      etiquetaLateral="Qué pedimos"
      {...(falta ? { accion: { texto: `Completar ${conArticulo(falta)}`, variante: 'principal' as const, alPresionar: () => router.push(`/crear/evidencias/${encodeURIComponent(falta.id)}`) } } : {})}
      lateral={celular ? null : (
        <section>
          <h2 className="rw-co-titulo">Qué pedimos</h2>
          <FilasIcono
            filas={[
              { icono: 'documento', titulo: 'Vivienda', detalle: 'Certificado de tradición, avalúo y paz y salvo' },
              { icono: 'factura', titulo: 'Carros y motos', detalle: 'Factura y número de chasis' },
              { icono: 'etiqueta', titulo: 'Todo lo demás', detalle: 'Factura y serial' },
            ]}
          />
          <p className="rw-c-pequeno rw-co-contador">Lo que se lee bien se aprueba solo. Si algo no cuadra, te decimos qué premio y qué papel.</p>
        </section>
      )}
    >
      <p className="rw-c-listas" aria-live="polite">
        <b>
          {listos} de {premios.length}
        </b>{' '}
        premios con todo listo
      </p>
      <div className="rw-c-tarjeta rw-r-lista rw-co-papeles">
        {premios.map((p) => {
          const listo = papelesListos(p);
          return (
            <button key={p.id} type="button" onClick={() => router.push(`/crear/evidencias/${encodeURIComponent(p.id)}`)}>
              <DibujoPremio premio={p} className="rw-co-foto rw-co-foto--64" />
              <span className="rw-co-fila__texto">
                <span className="rw-co-nombre">{p.nombre || 'Sin nombre'}</span>
                <span className="rw-co-detalle">{resumenPapeles(p)}</span>
                {listo ? (
                  <Etiqueta tono="exito" icono="check">
                    Listo
                  </Etiqueta>
                ) : (
                  <Etiqueta tono="activa" icono="reloj">
                    {p.pruebas.filter((x) => x.lista).length} de {p.pruebas.length}
                  </Etiqueta>
                )}
              </span>
              <Icono nombre="adelante" tamano={20} />
            </button>
          );
        })}
      </div>
    </AsistentePasos>
  );
}

interface Papel {
  archivo: ArchivoConError | null;
  /** Lo escrito: fecha, valor, registro, chasis o serial. */
  texto: Record<string, string>;
  cubre: string[];
  limpio: boolean;
  cambio: boolean;
}

const aTexto = (d: DatosPapel | undefined, k: string) => (d?.[k] === undefined ? '' : String(d[k]));
const fechaTexto = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? formatearFecha(iso) : iso);
const fechaIso = (t: string): string | null => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return Number.isNaN(Date.parse(iso)) || new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) !== iso ? null : iso;
};
/** Una fecha que se escribe: pone las barras sola. */
const conBarras = (t: string) => {
  const n = t.replace(/\D/g, '').slice(0, 8);
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/');
};

const papelDe = (x: PruebaPremio, p: PremioCombo): Papel => ({
  archivo: x.archivo ? { nombre: /^ARC-/.test(x.archivo) ? x.nombre : x.archivo, bytes: 0, referencia: x.archivo } : null,
  texto: {
    fecha: fechaTexto(aTexto(x.datos, 'fecha')),
    valor: aTexto(x.datos, 'valor') || (x.tipo === 'avaluo' ? '' : String(p.valor || '')),
    registro: aTexto(x.datos, 'registro_avaluador'),
    numero: aTexto(x.datos, 'vin') || aTexto(x.datos, 'serial') || aTexto(x.datos, 'imei'),
  },
  cubre: Array.isArray(x.datos?.cubre) ? x.datos.cubre : ['administracion', 'predial'],
  limpio: x.datos?.sin_limitaciones === true || (x.lista && x.tipo === 'tradicion'),
  cambio: false,
});

type ErroresPapel = Partial<Record<TipoPruebaPremio | 'numero' | 'fecha-tradicion' | 'fecha-avaluo' | 'valor' | 'registro' | 'limpio' | 'cubre', string>>;

/** Lo que se manda con cada papel, con las claves del contrato. */
export function datosDelPapel(tipo: TipoPruebaPremio, papel: Pick<Papel, 'texto' | 'cubre' | 'limpio'>, p: Pick<PremioCombo, 'tipo' | 'categoria'>): DatosPapel | undefined {
  const { texto } = papel;
  if (tipo === 'serial') return p.tipo === 'vehiculo' ? { vin: texto.numero ?? '' } : /celular/i.test(p.categoria) ? { imei: texto.numero ?? '' } : { serial: texto.numero ?? '' };
  if (tipo === 'tradicion') return { fecha: fechaIso(texto.fecha ?? '') ?? '', sin_limitaciones: papel.limpio };
  if (tipo === 'avaluo') return { fecha: fechaIso(texto.fecha ?? '') ?? '', valor: leerPesos(texto.valor ?? '') ?? 0, ...(texto.registro?.trim() ? { registro_avaluador: texto.registro.trim() } : {}) };
  if (tipo === 'paz_y_salvo') return { cubre: papel.cubre };
  return undefined;
}

/** Lo que se comprobó de un papel, en una franja. */
function Franja({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <div className="rw-c-lee">
      <span className="rw-c-lee__sello" aria-hidden="true">
        <Logo variante="simbolo_negativo_sinfondo" alto={16} alt="" />
      </span>
      <p>
        <b>{sinCortar(titulo)}</b>
        <span>{sinCortar(detalle)}</span>
      </p>
    </div>
  );
}

export function PapelesDelPremio() {
  const a = useAsistente();
  const router = useRouter();
  const { premioId } = useParams<{ premioId: string }>();
  const premio = a.borrador.combo?.premios.find((p) => p.id === decodeURIComponent(premioId));
  if (a.estado !== 'listo' || !premio)
    return (
      <AsistentePasos paso={5} titulo={a.estado === 'listo' ? 'No encontramos ese premio' : 'Papeles'} lateral={null} accion={{ texto: 'Ver los papeles', variante: 'principal', alPresionar: () => router.push('/crear/evidencias') }}>
        <EstadoCentrado titulo="Puede que ya no esté en el combo" texto="Vuelve a la lista para ver los premios que tienes." />
      </AsistentePasos>
    );
  return <Papeles key={premio.id} premio={premio} />;
}

interface OpcionesPapeles {
  rifaId: string;
  premio: PremioCombo;
  titular: string;
  /** Hoy, para no aceptar fechas futuras. */
  hoy: string;
  /** El papel que pidió cambiar el equipo: hay que subir otro. */
  observado?: TipoPruebaPremio | undefined;
  /** Manda un papel con sus datos; devuelve qué falló o `null`. */
  mandar: (prueba: { tipo: TipoPruebaPremio; archivo: string; datos?: DatosPapel }) => Promise<FalloPapel | null>;
}

/** Las tarjetas de los papeles de un premio y cómo se guardan: las usan el asistente y la corrección. */
export function useFormPapeles({ rifaId, premio, titular, hoy, observado, mandar }: OpcionesPapeles) {
  const repo = useRepositorio();
  const conLectura = repo.origen === 'ejemplo';
  const [papeles, setPapeles] = useState(() => Object.fromEntries(premio.pruebas.map((x) => [x.tipo, papelDe(x, premio)])) as Partial<Record<TipoPruebaPremio, Papel>>);
  const ultimos = useRef(papeles);
  const [errores, setErrores] = useState<ErroresPapel>({});
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [serialLeido, setSerialLeido] = useState<LecturaSerial>(null);
  const vehiculo = premio.tipo === 'vehiculo';
  const celular = useCelular();

  const poner = (t: TipoPruebaPremio, fn: (x: Papel) => Papel) => {
    const x = ultimos.current[t];
    if (!x) return;
    ultimos.current = { ...ultimos.current, [t]: { ...fn(x), cambio: true } };
    setPapeles(ultimos.current);
  };
  const limpiar = (...k: (keyof ErroresPapel)[]) => setErrores((e) => Object.fromEntries(Object.entries(e).filter(([c]) => !k.includes(c as keyof ErroresPapel))));
  const escribir = (t: TipoPruebaPremio, campo: string, valor: string, error: keyof ErroresPapel) => {
    poner(t, (x) => ({ ...x, texto: { ...x.texto, [campo]: valor } }));
    limpiar(error);
  };

  const subir = (t: TipoPruebaPremio, f: File) => {
    const proposito = t === 'serial' ? 'evidencia_foto' : 'evidencia';
    limpiar(t);
    const error = revisarArchivo(proposito, f);
    if (error) return poner(t, (x) => ({ ...x, archivo: { nombre: f.name, bytes: f.size, error } }));
    const clave = nuevaClave();
    if (t === 'serial') setSerialLeido(null);
    poner(t, (x) => ({ ...x, archivo: { nombre: f.name, bytes: f.size, url: URL.createObjectURL(f), subiendo: true, clave } }));
    const siVigente = (fn: (x: ArchivoConError) => ArchivoConError) => poner(t, (x) => (x.archivo?.clave === clave ? { ...x, archivo: fn(x.archivo) } : x));
    repo.subirArchivo(proposito, f, f.name).then(
      (s) => {
        siVigente((x) => ({ ...x, subiendo: false, referencia: s.referencia, subida: horaAhora() }));
        if (t === 'serial') void leerDeFoto(s.referencia, clave);
      },
      (e: unknown) => siVigente(() => ({ nombre: f.name, bytes: f.size, error: mensajeSubida(e) })),
    );
  };

  /** Lee el número en su foto y lo escribe si el campo está vacío. Es una ayuda: si no sale, no pasa nada. */
  const leerDeFoto = async (referencia: string, clave: string) => {
    const sigue = () => ultimos.current.serial?.archivo?.clave === clave;
    if (conLectura || !sigue()) return;
    setSerialLeido('leyendo');
    const factura = ultimos.current.factura?.archivo?.referencia;
    const leido = await repo.leerSerial(rifaId, referencia, { premioId: premio.id, ...(factura ? { factura } : {}) }).catch(() => null);
    if (!sigue()) return;
    setSerialLeido(leido);
    const { serial } = serialPorEscribir(leido, { serial: ultimos.current.serial?.texto.numero ?? '', motor: '' });
    if (serial) escribir('serial', 'numero', serial, 'numero');
  };

  /** Lo que hay sin archivo se puede dejar para después; lo que se subió va con sus datos. */
  const revisar = (): ErroresPapel => {
    const e: ErroresPapel = {};
    for (const { tipo } of premio.pruebas) {
      const x = papeles[tipo];
      if (!x?.archivo) {
        if (tipo === 'serial' && x?.cambio && x.texto.numero) e.serial = vehiculo ? 'Agrega la foto del chasis.' : 'Agrega la foto del serial.';
        continue;
      }
      if (x.archivo.subiendo) e[tipo] = 'Espera a que termine de subir el archivo.';
      if (x.archivo.error) e[tipo] = x.archivo.error;
      const numero = x.texto.numero ?? '';
      if (tipo === 'serial' && !numero.trim()) e.numero = vehiculo ? 'Escribe el número de chasis.' : 'Escribe el serial.';
      else if (tipo === 'serial' && vehiculo && numero.length !== LARGO_CHASIS) e.numero = `El chasis tiene ${LARGO_CHASIS} caracteres. Van ${numero.length}.`;
      if ((tipo === 'tradicion' || tipo === 'avaluo') && x.cambio) {
        const iso = fechaIso(x.texto.fecha ?? '');
        const k = `fecha-${tipo}` as const;
        if (!iso) e[k] = 'Escribe la fecha del documento: DD/MM/AAAA.';
        else if (hoy && iso > hoy && repo.origen === 'api') e[k] = 'La fecha del documento no puede ser futura.';
      }
      if (tipo === 'tradicion' && x.cambio && !x.limpio) e.limpio = 'Un inmueble con hipoteca, embargo u otra limitación no se puede rifar.';
      if (tipo === 'avaluo' && x.cambio) {
        const valor = leerPesos(x.texto.valor ?? '') ?? 0;
        if (!valor) e.valor = 'Escribe el valor que dice el avalúo.';
        else if (valor !== premio.valor) e.valor = `El avalúo dice ${formatearPesos(valor)} y escribiste ${formatearPesos(premio.valor)}. Deben ser iguales.`;
        if (!x.texto.registro?.trim()) e.registro = 'Escribe el registro del avaluador.';
      }
      if (tipo === 'paz_y_salvo' && !x.cubre.length) e.cubre = 'Marca de qué es este paz y salvo.';
    }
    return e;
  };

  /** Guarda lo que cambió; `true` si todo quedó. */
  const guardar = async (): Promise<boolean> => {
    const e = revisar();
    setErrores(e);
    const primero = Object.keys(e)[0];
    if (primero) {
      document.getElementById(`papel-${primero}`)?.focus();
      return false;
    }
    setErrorServidor(null);
    for (const { tipo } of premio.pruebas) {
      const x = ultimos.current[tipo];
      const archivo = x?.archivo?.referencia;
      if (!x?.cambio || !archivo) continue;
      const datos = datosDelPapel(tipo, x, premio);
      const fallo = await mandar({ tipo, archivo, ...(datos ? { datos } : {}) });
      if (fallo) {
        // Si el que no sirve es el archivo, queda en rojo con el motivo y sin referencia: hay que subir otro.
        const id = fallo.de === 'numero' ? 'numero' : tipo;
        if (fallo.de === 'archivo') poner(tipo, (y) => ({ ...y, archivo: { nombre: y.archivo?.nombre ?? '', bytes: y.archivo?.bytes ?? 0, error: fallo.texto } }));
        if (fallo.de) {
          setErrores({ [id]: fallo.texto });
          document.getElementById(`papel-${id}`)?.focus();
        } else setErrorServidor(fallo.texto);
        return false;
      }
      ultimos.current = { ...ultimos.current, [tipo]: { ...x, cambio: false } };
      setPapeles(ultimos.current);
    }
    return true;
  };

  const porCambiar = (t: TipoPruebaPremio) => observado === t && !papeles[t]?.cambio;
  const carga = (t: TipoPruebaPremio, texto: string, extra: { titulo?: string; foto?: string } = {}) => {
    const x = papeles[t];
    return (
      <CargaPdf
        id={`papel-${t}-archivo`}
        nombre={cortoDe(premio, t)}
        archivo={x?.archivo && porCambiar(t) ? { ...x.archivo, error: 'Es el que te pedimos cambiar.' } : x?.archivo}
        textoAgregar={texto}
        error={x?.archivo?.subiendo ? undefined : errores[t]}
        alElegir={(f) => subir(t, f)}
        alCancelar={() => {
          poner(t, (y) => ({ ...y, archivo: null }));
          if (t === 'serial') setSerialLeido(null);
        }}
        {...extra}
      />
    );
  };
  const campo = (t: TipoPruebaPremio, clave: string, id: keyof ErroresPapel, etiqueta: string, extra: { ayuda?: string; marcador?: string; pesos?: boolean; limpia?: (v: string) => string; largo?: number } = {}) => {
    const valor = papeles[t]?.texto[clave] ?? '';
    return (
      <CampoForm id={`papel-${id}`} etiqueta={etiqueta} error={errores[id]} {...(extra.ayuda ? { ayuda: extra.ayuda } : {})}>
        <span className="cl-entrada">
          {extra.pesos ? <span className="cl-entrada__apoyo">$</span> : null}
          <input
            id={`papel-${id}`}
            autoComplete="off"
            spellCheck={false}
            {...(extra.marcador ? { placeholder: extra.marcador } : {})}
            {...(extra.pesos || clave === 'fecha' ? { inputMode: 'numeric' as const } : {})}
            maxLength={extra.largo ?? 60}
            value={extra.pesos && valor ? agruparMiles(leerPesos(valor) ?? 0) : valor}
            onChange={(e) => escribir(t, clave, extra.limpia ? extra.limpia(e.target.value) : e.target.value, id)}
            {...describe(`papel-${id}`, errores[id], !!extra.ayuda)}
          />
          {extra.largo && clave === 'numero' ? (
            <span className="rw-c-contador" aria-label={`${valor.length} de ${extra.largo} caracteres`}>
              {valor.length}/{extra.largo}
            </span>
          ) : null}
        </span>
      </CampoForm>
    );
  };
  const guardada = (t: TipoPruebaPremio) => premio.pruebas.find((x) => x.tipo === t && x.lista) && !papeles[t]?.cambio && !porCambiar(t);
  const conArchivo = (t: TipoPruebaPremio) => !!papeles[t]?.archivo && !papeles[t]?.archivo?.error && !porCambiar(t);
  const facturaLeida = guardada('factura') ? premio.pruebas.find((x) => x.tipo === 'factura')?.leida : undefined;
  const deFactura = facturaLeida
    ? resumenDeFactura(datosDeFactura(facturaLeida, { titular, premio: premio.nombre, valorPremio: premio.valor, esMoto: vehiculo, serial: papeles.serial?.texto.numero ?? '', motor: '' }), facturaLeida.total ?? premio.valor, premio.valor)
    : null;
  const notaSerial = notaDeSerial(serialLeido, papeles.serial?.texto.numero ?? '');
  const valorAvaluo = leerPesos(papeles.avaluo?.texto.valor ?? '') ?? 0;
  const cambio = Object.values(papeles).some((x) => x.cambio && x.archivo);

  const tarjetas = (
    <>
      <div className="rw-c-docs">
        {papeles.factura ? (
          <TarjetaDocumento id="papel-factura" icono="factura" titulo="Factura de compra" detalle={`A nombre de ${titular}`} alSoltar={(f) => subir('factura', f)}>
            {carga('factura', 'Subir PDF')}
            {conLectura && guardada('factura') ? <Franja titulo={vehiculo ? 'Coinciden los 6 datos' : 'Coinciden los 5 datos'} detalle={vehiculo ? 'Nombre, NIT, modelo, valor, chasis y fecha' : 'Nombre, NIT, artículo, valor y fecha'} /> : null}
            {deFactura ? <Franja {...deFactura} /> : null}
          </TarjetaDocumento>
        ) : null}
        {papeles.serial ? (
          <TarjetaDocumento id="papel-serial" icono="etiqueta" {...(celular ? { dibujo: <Trazo nombre="en-vivo" /> } : {})} titulo={vehiculo ? 'Número de chasis' : 'Serial'} detalle="Como está grabado" alSoltar={(f) => subir('serial', f)}>
            {campo('serial', 'numero', 'numero', vehiculo ? 'Chasis' : /celular/i.test(premio.categoria) ? 'IMEI' : 'Número de serie', {
              ...(vehiculo ? { largo: LARGO_CHASIS, marcador: `${LARGO_CHASIS} caracteres` } : { marcador: 'Como sale en la factura' }),
              ...(notaSerial ? { ayuda: notaSerial } : {}),
              limpia: (v) => v.toUpperCase().replace(/[^0-9A-Z]/g, ''),
            })}
            {carga('serial', vehiculo ? 'Agregar foto del chasis' : 'Agregar foto del serial', { titulo: vehiculo ? 'Foto del chasis' : 'Foto del serial', foto: vehiculo ? 'Foto del chasis' : 'Foto del serial' })}
          </TarjetaDocumento>
        ) : null}
        {papeles.tradicion ? (
          <TarjetaDocumento id="papel-tradicion" icono="documento" titulo="Certificado de tradición" detalle="De los últimos 30 días" alSoltar={(f) => subir('tradicion', f)}>
            {carga('tradicion', 'Subir PDF')}
            {guardada('tradicion') ? (
              <Franja titulo={conLectura ? 'Está a nombre de tu empresa' : `Es del ${papeles.tradicion.texto.fecha ?? ''}`} detalle={conLectura ? 'Sin hipoteca ni embargos' : 'Declaraste que no tiene hipoteca ni embargos'} />
            ) : conArchivo('tradicion') ? (
              <>
                {campo('tradicion', 'fecha', 'fecha-tradicion', 'Fecha del certificado', { marcador: 'DD/MM/AAAA', largo: 10, limpia: conBarras })}
                <Casilla
                  id="papel-limpio"
                  marcada={papeles.tradicion.limpio}
                  alCambiar={(v) => {
                    poner('tradicion', (x) => ({ ...x, limpio: v }));
                    limpiar('limpio');
                  }}
                  {...(errores.limpio ? { error: errores.limpio } : {})}
                >
                  Dice que no tiene hipoteca, embargos ni otra limitación.
                </Casilla>
              </>
            ) : null}
          </TarjetaDocumento>
        ) : null}
        {papeles.avaluo ? (
          <TarjetaDocumento id="papel-avaluo" icono={celular ? 'inicio' : 'finanzas'} titulo="Avalúo comercial" detalle="Firmado por un avaluador inscrito" alSoltar={(f) => subir('avaluo', f)}>
            {carga('avaluo', 'Subir PDF')}
            {guardada('avaluo') ? (
              <Franja titulo={`Dice ${formatearPesos(valorAvaluo)}`} detalle={valorAvaluo === premio.valor ? 'Igual al valor que escribiste' : `Escribiste ${formatearPesos(premio.valor)}: deben ser iguales`} />
            ) : conArchivo('avaluo') ? (
              <>
                <div className="rw-co-dos">
                  {campo('avaluo', 'fecha', 'fecha-avaluo', 'Fecha del avalúo', { marcador: 'DD/MM/AAAA', largo: 10, limpia: conBarras })}
                  {campo('avaluo', 'valor', 'valor', 'Valor que dice', { pesos: true })}
                </div>
                {campo('avaluo', 'registro', 'registro', 'Registro del avaluador', { ayuda: 'El número del Registro Abierto de Avaluadores, junto a la firma.' })}
              </>
            ) : null}
          </TarjetaDocumento>
        ) : null}
        {papeles.paz_y_salvo ? (
          <TarjetaDocumento id="papel-paz_y_salvo" icono={celular ? 'factura' : 'check-circulo'} titulo="Paz y salvo" detalle={premio.datos?.sin_administracion ? 'Del impuesto predial' : 'De administración y del impuesto predial'} alSoltar={(f) => subir('paz_y_salvo', f)}>
            {carga('paz_y_salvo', 'Subir PDF')}
            {conArchivo('paz_y_salvo') && !guardada('paz_y_salvo') && !premio.datos?.sin_administracion ? (
              <fieldset id="papel-cubre" tabIndex={-1} className="rw-co-incluye">
                <legend className="cl-campo__etiqueta">De qué es</legend>
                {(
                  [
                    ['administracion', 'De administración'],
                    ['predial', 'Del impuesto predial'],
                  ] as const
                ).map(([k, t], i) => (
                  <Casilla
                    key={k}
                    marcada={papeles.paz_y_salvo?.cubre.includes(k) ?? false}
                    alCambiar={(v) => {
                      poner('paz_y_salvo', (x) => ({ ...x, cubre: v ? [...x.cubre, k] : x.cubre.filter((y) => y !== k) }));
                      limpiar('cubre');
                    }}
                    {...(i === 1 && errores.cubre ? { error: errores.cubre } : {})}
                  >
                    {t}
                  </Casilla>
                ))}
                <p className="cl-campo__ayuda">Si vienen en archivos distintos, guarda uno y después sube el otro.</p>
              </fieldset>
            ) : null}
          </TarjetaDocumento>
        ) : null}
      </div>
      {errorServidor ? (
        <p className="rw-c-tarjeta rw-c-fallo" role="alert">
          <Icono nombre="alerta" tamano={24} />
          <span>{errorServidor}</span>
        </p>
      ) : null}
    </>
  );
  return { tarjetas, guardar, cambio };
}

/** Lo que se sabe del premio, al lado de sus papeles. */
export function FichaDelPremio({ premio }: { premio: PremioCombo }) {
  const icono: Record<PremioCombo['tipo'], NombreIcono> = { vivienda: 'ubicacion', vehiculo: 'check-circulo', articulo: 'check-circulo' };
  return (
    <section aria-label={premio.nombre}>
      <DibujoPremio premio={premio} className="rw-co-lateral" />
      <FilasIcono
        filas={[
          { icono: 'etiqueta', titulo: formatearPesos(premio.valor), detalle: 'El valor que escribiste' },
          {
            icono: icono[premio.tipo],
            titulo: premio.tipo === 'vivienda' ? textoSitio(premio.datos) || premio.nombre : detalleDe(premio),
            detalle: premio.tipo === 'vivienda' ? (premio.detalle ?? '') : incluyeDe(premio.datos) || premio.nombre,
          },
          { icono: 'fecha', titulo: `${plazoDe(premio)} días para entregarlo`, detalle: premio.tipo === 'vivienda' ? 'Por la escritura y el registro' : 'Desde que se verifica a quien ganó' },
        ]}
      />
    </section>
  );
}

function Papeles({ premio }: { premio: PremioCombo }) {
  const a = useAsistente();
  const router = useRouter();
  const celular = useCelular();
  const mandar: OpcionesPapeles['mandar'] = async (prueba) => {
    let causa: unknown;
    const texto = await a.enCombo((r, id) =>
      r.guardarPruebaPremio(id, premio.id, prueba).catch((e: unknown) => {
        causa = e;
        throw e;
      }),
    );
    return texto === null ? null : falloDePapel(causa, texto);
  };
  const { tarjetas, guardar } = useFormPapeles({ rifaId: a.borrador.id, premio, titular: a.titular.nombre, hoy: a.hoy, mandar });
  return (
    <AsistentePasos
      paso={5}
      titulo={`Papeles ${deEse(premio)}`}
      figura={<DibujoPremio premio={premio} className="rw-co-foto rw-co-foto--64" />}
      alAtras={() => router.push('/crear/evidencias')}
      accion={{ texto: 'Guardar', variante: 'principal', alPresionar: () => void guardar().then((bien) => bien && router.push('/crear/evidencias')), cargando: a.guardando, deshabilitada: !premio.puedeEditar }}
      etiquetaLateral={premio.nombre}
      celular={{ suelta: true }}
      lateral={celular ? null : <FichaDelPremio premio={premio} />}
    >
      {tarjetas}
    </AsistentePasos>
  );
}
