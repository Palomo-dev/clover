'use client';

/**
 * Campos del registro del jugador con el marcado de C5 (`cl-campo`, `cl-entrada`): texto, lista, fecha en
 * tres campos (día, mes, año), buscador de municipios (combobox accesible) y lugar (municipio de Colombia
 * o texto para lugares fuera). Cada campo asocia su error o su «Revisa este dato» con `aria-describedby`.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { lugarDe, textoMunicipio, type FalloFoto, type Lugar, type Municipio } from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';

/** Texto del resaltado de los campos que el lector no pudo leer o leyó con poca confianza. */
export const REVISA = 'Revisa este dato';

/** Mensaje bajo el campo: el error manda; si no, «Revisa este dato»; si no, la ayuda. */
function Mensaje({ id, error, revisar, ayuda }: { id: string; error?: string; revisar?: boolean; ayuda?: ReactNode }) {
  if (error || revisar) {
    return (
      <p className="cl-campo__error" id={id}>
        <Icono nombre="alerta" tamano={16} />
        {error ?? REVISA}
      </p>
    );
  }
  if (!ayuda) return null;
  return (
    <p className="cl-campo__ayuda" id={id}>
      {ayuda}
    </p>
  );
}

interface BaseCampo {
  id: string;
  etiqueta: string;
  error?: string;
  revisar?: boolean;
  ayuda?: ReactNode;
  deshabilitado?: boolean;
}

function describe(id: string, p: Pick<BaseCampo, 'error' | 'revisar' | 'ayuda'>): string | undefined {
  return p.error || p.revisar || p.ayuda ? `${id}-nota` : undefined;
}

export function CampoTexto({
  id,
  etiqueta,
  valor,
  alCambiar,
  error,
  revisar,
  ayuda,
  deshabilitado,
  mono,
  prefijo,
  tipo = 'text',
  modo,
  autocompletar,
  soloLectura,
}: BaseCampo & {
  valor: string;
  alCambiar: (v: string) => void;
  mono?: boolean;
  prefijo?: string;
  tipo?: 'text' | 'tel' | 'email';
  modo?: 'text' | 'numeric' | 'tel' | 'email';
  autocompletar?: string;
  /** El correo de la cuenta: se ve y no se edita. */
  soloLectura?: boolean;
}) {
  const marcado = Boolean(error || revisar);
  return (
    <div className={`cl-campo${marcado ? ' is-error' : ''}${soloLectura ? ' is-deshabilitado' : ''}`}>
      <label className="cl-campo__etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <div className={`cl-entrada${mono ? ' cl-entrada--mono' : ''}`}>
        {prefijo && <span className="cl-entrada__prefijo">{prefijo}</span>}
        <input
          id={id}
          type={tipo}
          inputMode={modo}
          autoComplete={autocompletar ?? 'off'}
          spellCheck={false}
          value={valor}
          disabled={deshabilitado}
          readOnly={soloLectura}
          aria-invalid={marcado || undefined}
          aria-describedby={describe(id, { error, revisar, ayuda })}
          onChange={(e) => alCambiar(e.target.value)}
        />
      </div>
      <Mensaje id={`${id}-nota`} error={error} revisar={revisar} ayuda={ayuda} />
    </div>
  );
}

export function CampoLista<T extends string>({
  id,
  etiqueta,
  valor,
  opciones,
  alCambiar,
  error,
  revisar,
  ayuda,
  deshabilitado,
}: BaseCampo & { valor: T | ''; opciones: { valor: T; texto: string }[]; alCambiar: (v: T) => void }) {
  const marcado = Boolean(error || revisar);
  return (
    <div className={`cl-campo${marcado ? ' is-error' : ''}`}>
      <label className="cl-campo__etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <div className="cl-entrada cw-selector">
        <select
          id={id}
          value={valor}
          disabled={deshabilitado}
          aria-invalid={marcado || undefined}
          aria-describedby={describe(id, { error, revisar, ayuda })}
          onChange={(e) => alCambiar(e.target.value as T)}
        >
          {valor === '' && (
            <option value="" disabled>
              Elige una opción
            </option>
          )}
          {opciones.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.texto}
            </option>
          ))}
        </select>
        <Icono nombre="abajo" tamano={20} />
      </div>
      <Mensaje id={`${id}-nota`} error={error} revisar={revisar} ayuda={ayuda} />
    </div>
  );
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function partes(valor: string | undefined): { dia: string; mes: string; anio: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor ?? '');
  if (!m) return { dia: '', mes: '', anio: '' };
  const [, anio = '', mes = '', dia = ''] = m;
  return { anio, mes, dia: String(Number(dia)) };
}

/** «15/03/1990» a partir de AAAA-MM-DD (vacío si no hay fecha). */
export function fechaCorta(valor: string | undefined): string {
  const p = partes(valor);
  return p.anio ? `${p.dia.padStart(2, '0')}/${p.mes}/${p.anio}` : '';
}

/**
 * Fecha en tres campos (día, mes en lista, año) dentro de un grupo con su leyenda. Devuelve AAAA-MM-DD
 * cuando los tres están; mientras falta alguno, una cadena vacía. Si el valor cambia desde fuera, se
 * vuelven a leer las partes.
 */
export function CampoFecha({
  id,
  etiqueta,
  valor,
  alCambiar,
  error,
  revisar,
  ayuda,
  deshabilitado,
}: BaseCampo & { valor: string | undefined; alCambiar: (v: string) => void }) {
  const [p, setP] = useState(() => partes(valor));
  const [ultimo, setUltimo] = useState(valor);
  // Valor nuevo desde fuera (otra lectura del documento): se vuelven a leer las partes.
  if (valor !== ultimo) {
    setUltimo(valor);
    if (valor) setP(partes(valor));
  }
  const poner = (cambio: Partial<typeof p>) => {
    const n = { ...p, ...cambio };
    setP(n);
    const completo = n.dia && n.mes && /^\d{4}$/.test(n.anio);
    const compuesto = completo ? `${n.anio}-${n.mes}-${n.dia.padStart(2, '0')}` : '';
    setUltimo(compuesto);
    alCambiar(compuesto);
  };
  const marcado = Boolean(error || revisar);
  const nota = describe(id, { error, revisar, ayuda });
  return (
    <fieldset className={`cl-campo cw-reg-fecha${marcado ? ' is-error' : ''}`} aria-describedby={nota}>
      <legend className="cl-campo__etiqueta">{etiqueta}</legend>
      <div className="cw-reg-fecha__partes">
        <div className="cl-entrada cl-entrada--mono">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            maxLength={2}
            autoComplete="off"
            placeholder="DD"
            aria-label={`${etiqueta}: día`}
            aria-invalid={marcado || undefined}
            aria-describedby={nota}
            value={p.dia}
            disabled={deshabilitado}
            onChange={(e) => poner({ dia: e.target.value.replace(/\D/g, '').slice(0, 2) })}
          />
        </div>
        <div className="cl-entrada cw-selector">
          <select
            aria-label={`${etiqueta}: mes`}
            aria-invalid={marcado || undefined}
            aria-describedby={nota}
            value={p.mes}
            disabled={deshabilitado}
            onChange={(e) => poner({ mes: e.target.value })}
          >
            <option value="">Mes</option>
            {MESES.map((m, i) => (
              <option key={m} value={String(i + 1).padStart(2, '0')}>
                {m}
              </option>
            ))}
          </select>
          <Icono nombre="abajo" tamano={20} />
        </div>
        <div className="cl-entrada cl-entrada--mono">
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            placeholder="AAAA"
            aria-label={`${etiqueta}: año`}
            aria-invalid={marcado || undefined}
            aria-describedby={nota}
            value={p.anio}
            disabled={deshabilitado}
            onChange={(e) => poner({ anio: e.target.value.replace(/\D/g, '').slice(0, 4) })}
          />
        </div>
      </div>
      <Mensaje id={`${id}-nota`} error={error} revisar={revisar} ayuda={ayuda} />
    </fieldset>
  );
}

/**
 * Buscador de municipios: combobox con lista (patrón ARIA 1.2). Flechas para moverse, Enter para elegir,
 * Escape para cerrar. Busca en el repositorio (`buscarMunicipios`) mientras se escribe.
 */
export function BuscadorMunicipios({
  id,
  etiqueta,
  valor,
  alCambiar,
  error,
  revisar,
  ayuda,
  deshabilitado,
  enfocar,
}: BaseCampo & { valor: Municipio | null | undefined; alCambiar: (m: Municipio | null) => void; enfocar?: boolean }) {
  const repo = useRepositorio();
  const idLista = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const cierre = useRef<number | undefined>(undefined);
  const [texto, setTexto] = useState(valor ? textoMunicipio(valor) : '');
  const [ultimo, setUltimo] = useState(valor);
  const [opciones, setOpciones] = useState<Municipio[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);
  const [buscando, setBuscando] = useState(false);
  if (valor !== ultimo) {
    setUltimo(valor);
    if (valor) setTexto(textoMunicipio(valor));
  }

  useEffect(() => {
    if (enfocar) entrada.current?.focus();
  }, [enfocar]);

  // Busca mientras se escribe (con una pausa corta), salvo cuando el texto es el del municipio elegido.
  useEffect(() => {
    const q = texto.trim();
    if (!abierto || q.length < 2 || (valor && textoMunicipio(valor) === texto)) return;
    let vigente = true;
    const t = window.setTimeout(() => {
      setBuscando(true);
      repo
        .buscarMunicipios(q)
        .then((r) => vigente && (setOpciones(r.slice(0, 8)), setActivo(-1)))
        .catch(() => vigente && setOpciones([]))
        .finally(() => vigente && setBuscando(false));
    }, 200);
    return () => {
      vigente = false;
      window.clearTimeout(t);
    };
  }, [texto, abierto, repo, valor]);

  const elegir = (m: Municipio) => {
    setTexto(textoMunicipio(m));
    setUltimo(m);
    setAbierto(false);
    setOpciones([]);
    setActivo(-1);
    alCambiar(m);
  };

  const marcado = Boolean(error || revisar);
  const visibles = abierto && texto.trim().length >= 2;
  const sinResultados = visibles && !buscando && opciones.length === 0;
  const idOpcion = (i: number) => `${idLista}-op-${i}`;
  return (
    <div className={`cl-campo cw-reg-buscador${marcado ? ' is-error' : ''}`}>
      <label className="cl-campo__etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <div className="cw-reg-ancla">
      <div className="cl-entrada">
        <Icono nombre="buscar" tamano={20} />
        <input
          ref={entrada}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          placeholder="Escribe tu municipio"
          aria-autocomplete="list"
          aria-expanded={visibles && opciones.length > 0}
          aria-controls={idLista}
          aria-activedescendant={visibles && activo >= 0 ? idOpcion(activo) : undefined}
          aria-invalid={marcado || undefined}
          aria-describedby={describe(id, { error, revisar, ayuda })}
          value={texto}
          disabled={deshabilitado}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
            if (valor) {
              setUltimo(null);
              alCambiar(null);
            }
          }}
          onFocus={() => {
            // Tocar la etiqueta quita el foco y lo devuelve: sin esto, la lista se cerraba mientras se escribía.
            window.clearTimeout(cierre.current);
            setAbierto(true);
          }}
          onBlur={() => {
            cierre.current = window.setTimeout(() => setAbierto(false), 150);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && opciones.length) {
              e.preventDefault();
              setAbierto(true);
              setActivo((a) => (a + 1) % opciones.length);
            } else if (e.key === 'ArrowUp' && opciones.length) {
              e.preventDefault();
              setActivo((a) => (a <= 0 ? opciones.length - 1 : a - 1));
            } else if (e.key === 'Enter' && visibles && opciones[activo]) {
              e.preventDefault();
              elegir(opciones[activo]);
            } else if (e.key === 'Escape') {
              setAbierto(false);
            }
          }}
        />
      </div>
      <ul className="cw-menu cw-reg-opciones" id={idLista} role="listbox" aria-label={etiqueta} hidden={!visibles || opciones.length === 0}>
        {opciones.map((m, i) => (
          <li
            key={m.codigoDane}
            id={idOpcion(i)}
            role="option"
            aria-selected={i === activo}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => elegir(m)}
          >
            <span>{m.nombre}</span>
            <small>{m.departamento}</small>
          </li>
        ))}
      </ul>
      </div>
      <p className="cl-oculto" aria-live="polite">
        {visibles && !buscando ? (opciones.length ? `${opciones.length} ${opciones.length === 1 ? 'resultado' : 'resultados'}` : 'Sin resultados') : ''}
      </p>
      {sinResultados ? (
        <Mensaje id={`${id}-nota`} error={error} revisar={revisar} ayuda="No encontramos ese municipio. Revisa cómo lo escribiste." />
      ) : (
        <Mensaje id={`${id}-nota`} error={error} revisar={revisar} ayuda={ayuda} />
      )}
    </div>
  );
}

/**
 * Lugar de nacimiento o de expedición: un municipio de Colombia (buscador) o, con la casilla «Fuera de
 * Colombia», el texto tal cual («Caracas, Venezuela»).
 */
export function CampoLugar({
  id,
  etiqueta,
  valor,
  alCambiar,
  error,
  revisar,
  deshabilitado,
}: BaseCampo & { valor: Lugar | undefined; alCambiar: (l: Lugar | undefined) => void }) {
  const [fuera, setFuera] = useState(Boolean(valor && !valor.municipio && valor.texto));
  const [ultimo, setUltimo] = useState(valor);
  if (valor !== ultimo) {
    setUltimo(valor);
    if (valor?.municipio) setFuera(false);
    else if (valor?.texto) setFuera(true);
  }
  return (
    <div className="cw-reg-lugar">
      {fuera ? (
        <CampoTexto
          id={id}
          etiqueta={etiqueta}
          valor={valor?.texto ?? ''}
          alCambiar={(t) => alCambiar(t.trim() ? { texto: t } : undefined)}
          error={error}
          revisar={revisar}
          ayuda="Ciudad y país, por ejemplo Caracas, Venezuela."
          deshabilitado={deshabilitado}
        />
      ) : (
        <BuscadorMunicipios
          id={id}
          etiqueta={etiqueta}
          valor={valor?.municipio ?? null}
          alCambiar={(m) => alCambiar(m ? lugarDe(m) : undefined)}
          error={error}
          revisar={revisar}
          deshabilitado={deshabilitado}
        />
      )}
      <label className="cl-casilla cw-reg-casilla">
        <input
          type="checkbox"
          checked={fuera}
          disabled={deshabilitado}
          onChange={(e) => {
            setFuera(e.target.checked);
            alCambiar(undefined);
          }}
        />
        <span className="cl-casilla__texto">Fuera de Colombia</span>
      </label>
    </div>
  );
}

/** Una cara del documento: clic para elegir la foto o arrastrarla encima. Muestra la foto elegida. */
export function CampoFoto({
  titulo,
  foto,
  alElegir,
  descrita,
}: {
  titulo: string;
  /** Sin `ref` ni `fallo`: el servidor la está revisando. */
  foto?: { url: string; ref?: string; fallo?: FalloFoto } | undefined;
  alElegir: (f: File) => void;
  descrita?: string;
}) {
  const [encima, setEncima] = useState(false);
  return (
    <label
      className={`cw-reg-foto${encima ? ' is-encima' : ''}${foto ? ' is-lista' : ''}${foto?.fallo ? ' is-mala' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setEncima(true);
      }}
      onDragLeave={() => setEncima(false)}
      onDrop={(e) => {
        e.preventDefault();
        setEncima(false);
        const f = e.dataTransfer.files[0];
        if (f) alElegir(f);
      }}
    >
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto.url} alt="" />
      ) : (
        <span className="cl-icono-caja">
          <Icono nombre="subir" />
        </span>
      )}
      <b>{titulo}</b>
      <span role="status">
        {!foto ? 'JPG o PNG, máximo 10 MB' : foto.fallo ? `${foto.fallo.titulo}. ${foto.fallo.texto}` : foto.ref ? 'Se lee bien' : 'Revisando la foto…'}
      </span>
      {(foto?.ref || foto?.fallo) && <span className="cw-reg-foto__cambiar">Cambiar la foto</span>}
      <input
        className="cl-oculto"
        type="file"
        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
        aria-describedby={descrita}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (f) alElegir(f);
        }}
      />
    </label>
  );
}
