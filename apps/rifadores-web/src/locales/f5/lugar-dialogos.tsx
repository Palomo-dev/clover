'use client';

/** Los diálogos de «¿Dónde se vende?»: buscar municipios, elegir departamentos y por qué todavía no es internacional. */
import { useEffect, useRef, useState } from 'react';
import type { Departamento, Municipio } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Cargando, Dialogo, Esqueleto } from '@/locales/kit';

const cuantos = (n: number) => `${n} ${n === 1 ? 'municipio' : 'municipios'}`;
export const textoDepartamentos = (lista: readonly Departamento[]) => cuantos(lista.reduce((s, d) => s + d.municipios, 0));

function Falla({ texto, alReintentar }: { texto: string; alReintentar: () => void }) {
  return (
    <div className="rw-lu-falla" role="alert">
      <Icono nombre="sin-red" tamano={24} />
      <p>{texto}</p>
      <Boton compacto variante="secundario" onClick={alReintentar}>
        Reintentar
      </Boton>
    </div>
  );
}

function Filas() {
  return (
    <Cargando etiqueta="Cargando los municipios">
      <div className="rw-lu-esqueleto">
        {[0, 1, 2, 3].map((i) => (
          <Esqueleto key={i} ancho="100%" alto={44} />
        ))}
      </div>
    </Cargando>
  );
}

/**
 * Uno solo (se elige y cierra) o varios de un departamento (casillas y «Usar 3 municipios»).
 * Con `departamento` solo busca dentro de él.
 */
export function DialogoMunicipio({
  varios,
  departamento,
  elegidos,
  buscar = '',
  alCerrar,
  alElegir,
}: {
  varios?: boolean;
  departamento?: Departamento | undefined;
  elegidos: readonly Municipio[];
  buscar?: string;
  alCerrar: () => void;
  alElegir: (m: Municipio[]) => void;
}) {
  const repo = useRepositorio();
  const [texto, setTexto] = useState(buscar);
  const [marcados, setMarcados] = useState<Municipio[]>([...elegidos]);
  const [estado, setEstado] = useState<{ para: string; lista: Municipio[] | null; fallo: boolean }>({ para: '', lista: null, fallo: false });
  const [vuelta, setVuelta] = useState(0);
  const campo = useRef<HTMLInputElement>(null);
  const codigoDepto = departamento?.codigo;

  useEffect(() => campo.current?.focus(), []);
  useEffect(() => {
    let vivo = true;
    const espera = setTimeout(
      () => {
        repo.buscarMunicipios(texto, codigoDepto).then(
          (lista) => vivo && setEstado({ para: texto, lista, fallo: false }),
          () => vivo && setEstado({ para: texto, lista: null, fallo: true }),
        );
      },
      texto ? 220 : 0,
    );
    return () => {
      vivo = false;
      clearTimeout(espera);
    };
  }, [repo, texto, codigoDepto, vuelta]);

  const lista = estado.lista;
  const nombres = lista?.map((m) => m.nombre) ?? [];
  const repetidos = !codigoDepto && new Set(nombres).size < nombres.length;
  const alternar = (m: Municipio) => setMarcados((x) => (x.some((y) => y.codigo === m.codigo) ? x.filter((y) => y.codigo !== m.codigo) : [...x, m]));

  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={varios ? '¿En qué municipios?' : '¿En qué municipio?'}
      className="rw-lu-dialogo"
      {...(varios
        ? {
            pie: (
              <Boton deshabilitado={!marcados.length} onClick={() => alElegir(marcados)}>
                {marcados.length ? `Usar ${marcados.length === 1 ? (marcados[0]?.nombre ?? '') : cuantos(marcados.length)}` : 'Elige al menos uno'}
              </Boton>
            ),
          }
        : {})}
    >
      <label className="rw-lu-buscar">
        <Icono nombre="buscar" tamano={20} />
        <span className="cl-solo-lector">Busca el municipio</span>
        <input ref={campo} type="text" autoComplete="off" placeholder={departamento ? `Busca en ${departamento.nombre}` : 'Escribe el municipio'} value={texto} onChange={(e) => setTexto(e.target.value)} />
        {texto ? (
          <button
            type="button"
            aria-label="Borrar"
            onClick={() => {
              setTexto('');
              campo.current?.focus();
            }}
          >
            <Icono nombre="cerrar" tamano={16} />
          </button>
        ) : null}
      </label>
      <div className="rw-lu-lista" aria-busy={estado.para !== texto}>
        {estado.fallo ? (
          <Falla texto="No pudimos cargar los municipios. Revisa tu conexión." alReintentar={() => { setEstado({ para: '', lista: null, fallo: false }); setVuelta((v) => v + 1); }} />
        ) : !lista ? (
          <Filas />
        ) : lista.length === 0 ? (
          <p className="rw-lu-nada" role="status">
            No encontramos «{estado.para}»{departamento ? ` en ${departamento.nombre}` : ''}. Revisa cómo lo escribiste.
          </p>
        ) : (
          <div {...(varios ? { role: 'group' } : { role: 'radiogroup' })} aria-label="Municipios" className="rw-c-opciones">
            {lista.map((m) => (
              <label key={m.codigo} className="rw-c-opciones__fila">
                <span className="rw-c-fila__texto">
                  <b>{m.nombre}</b>
                  {departamento ? null : <small>{m.departamento}</small>}
                </span>
                {varios ? (
                  <input type="checkbox" className="rw-caja" checked={marcados.some((x) => x.codigo === m.codigo)} onChange={() => alternar(m)} />
                ) : (
                  <input type="radio" className="rw-radio" name="lugar-municipio" checked={elegidos.some((x) => x.codigo === m.codigo)} onChange={() => alElegir([m])} onClick={() => elegidos.some((x) => x.codigo === m.codigo) && alElegir([m])} />
                )}
              </label>
            ))}
          </div>
        )}
      </div>
      {repetidos ? <p className="rw-c-pequeno">Hay municipios con el mismo nombre. Mira el departamento.</p> : null}
    </Dialogo>
  );
}

export function DialogoDepartamentos({ elegidos, conAutoridad, alCerrar, alElegir }: { elegidos: readonly string[]; conAutoridad: boolean; alCerrar: () => void; alElegir: (d: Departamento[]) => void }) {
  const datos = useDatos((r) => r.listarDepartamentos(), []);
  const [marcados, setMarcados] = useState<string[]>([...elegidos]);
  const lista = datos.estado === 'listo' ? datos.datos : [];
  const suyos = lista.filter((d) => marcados.includes(d.codigo));
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="¿En qué departamento?"
      className="rw-lu-dialogo"
      pie={
        <Boton deshabilitado={!suyos.length} onClick={() => alElegir(suyos)}>
          {suyos.length > 1 ? `Usar ${suyos.length} departamentos` : suyos[0] ? `Usar ${suyos[0].nombre}` : 'Elige al menos uno'}
        </Boton>
      }
    >
      <div className="rw-lu-lista">
        {datos.estado === 'error' ? (
          <Falla texto="No pudimos cargar los departamentos. Revisa tu conexión." alReintentar={datos.recargar} />
        ) : datos.estado !== 'listo' ? (
          <Filas />
        ) : (
          <div role="group" aria-label="Departamentos" className="rw-c-opciones">
            {lista.map((d) => (
              <label key={d.codigo} className="rw-c-opciones__fila">
                <span className="rw-c-fila__texto">
                  <b>{d.nombre}</b>
                  <small>{cuantos(d.municipios)}</small>
                </span>
                <input type="checkbox" className="rw-caja" checked={marcados.includes(d.codigo)} onChange={() => setMarcados((x) => (x.includes(d.codigo) ? x.filter((y) => y !== d.codigo) : [...x, d.codigo]))} />
              </label>
            ))}
          </div>
        )}
      </div>
      {conAutoridad ? <p className="rw-c-pequeno">Si eliges dos o más, a la rifa le corresponde la autorización de Coljuegos, igual que a las de todo el país.</p> : null}
    </Dialogo>
  );
}

/** «Internacional»: la lista de países, con los que ya venden y los que no. */
export function DialogoPaises({ alCerrar, alAvisar }: { alCerrar: () => void; alAvisar?: (() => void) | undefined }) {
  const datos = useDatos((r) => r.listarPaises(), []);
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Vender en otros países" pie={alAvisar ? <Boton onClick={alAvisar}>Avísame cuando se pueda</Boton> : <Boton onClick={alCerrar}>Entendido</Boton>}>
      <p>Cada país pide su propio permiso para vender rifas. Clover hoy solo vende en Colombia.</p>
      {datos.estado === 'error' ? (
        <Falla texto="No pudimos cargar los países. Revisa tu conexión." alReintentar={datos.recargar} />
      ) : datos.estado !== 'listo' ? (
        <Filas />
      ) : (
        <ul className="rw-lu-paises">
          {datos.datos.map((p) => (
            <li key={p.codigo}>
              <span className="cl-icono-caja">
                <Icono nombre="ubicacion" />
              </span>
              <span className="rw-c-fila__texto">
                <b>{p.nombre}</b>
                <small>{p.activo ? 'Disponible' : 'Todavía no'}</small>
              </span>
              {p.activo ? <Icono nombre="check" tamano={20} /> : null}
            </li>
          ))}
        </ul>
      )}
      <p className="rw-c-pequeno">Cuando abramos un país, podrás sumarlo en una rifa nueva.</p>
    </Dialogo>
  );
}
