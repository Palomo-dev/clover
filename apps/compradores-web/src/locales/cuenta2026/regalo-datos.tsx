'use client';

/**
 * A dónde le envían el regalo (tableros RegaloDatos, RegaloDatosMedio, RegaloDatosBono, RegaloDatosProducto,
 * RegaloDatosError y RegaloDatosRevisar). Cada tipo pide solo lo suyo; el dinero sale únicamente si el servidor lo ofrece.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import {
  ErrorDatos,
  celularLegible,
  fecha,
  limpiarDatosRegalo,
  nombreMedioRegalo,
  pesos,
  validarDatosRegalo,
  type CampoRegalo,
  type DatosRegalo,
  type MedioRegalo,
  type Regalo,
} from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Campo, Casilla, Entrada, Icono, Selector } from '@clover/ui-web';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Marco, Migas, Pagina } from '@/locales';
import { avisarAlLlegar } from '../marco';
import { DatosCelular, DockCelular, NotaCelular, TituloGrande, useCelular } from '../f2/celular';
import { Modal } from '../f3/comunes';
import { BarraAccion, Columnas, Encabezado, EstadoCentrado } from '../kit';
import { EsperaRegalo, Fallo, useRegalo } from './regalo';
import { CentradoCelular, MediosCelular, PantallaRegalo, QueRecibe } from './regalo-celular';
import { NotaRegalo, mensajeError, nombreCorto, rutaRegalo, tituloMio } from './regalo-piezas';

const MEDIOS: [MedioRegalo, NombreIcono][] = [
  ['nequi', 'celular'],
  ['daviplata', 'celular'],
  ['llave', 'escanear'],
  ['cuenta', 'banco'],
];
const BANCOS = ['Bancolombia', 'Banco de Bogotá', 'Davivienda', 'BBVA Colombia', 'Banco de Occidente', 'Banco Popular', 'Banco AV Villas', 'Banco Caja Social', 'Banco Agrario', 'Scotiabank Colpatria', 'Banco Falabella', 'Itaú', 'Nu', 'Lulo Bank'];
const TITULO = { dinero: '¿A dónde te lo envían?', bono: '¿A qué correo te lo envían?', producto: '¿A dónde te lo llevan?' } as const;
const TIPO = { dinero: 'Dinero', bono: 'Bono de compra', producto: 'Producto' } as const;

/** Lo que se revisa antes de enviar, en pares. */
export function resumenDatos(r: Regalo, d: DatosRegalo): [string, string][] {
  if (r.tipo === 'bono') return [['Correo', d.correo ?? ''], ['Valor', pesos(r.valor)]];
  if (r.tipo === 'producto') return [['Dirección', d.direccion ?? ''], ['Ciudad', d.ciudad ?? ''], ...(d.talla ? ([['Talla', d.talla]] as [string, string][]) : []), ['Regalo', tituloMio(r.mio?.que ?? r.que)]];
  const medio = d.medio ?? 'nequi';
  return [
    ['Lo recibes en', medio === 'cuenta' ? (d.banco ?? '') : nombreMedioRegalo(medio)],
    medio === 'llave' ? ['Llave', d.llave ?? ''] : ['Número', medio === 'cuenta' ? (d.numero ?? '') : celularLegible(d.numero ?? '')],
    ...(medio === 'cuenta' && d.tipoCuenta ? ([['Tipo de cuenta', d.tipoCuenta === 'ahorros' ? 'Ahorros' : 'Corriente']] as [string, string][]) : []),
    ['A nombre de', d.titular ?? ''],
    ...(medio === 'cuenta' ? ([['Documento', d.documento ?? '']] as [string, string][]) : []),
    ['Valor', pesos(r.valor)],
  ];
}

function Formulario({ regalo }: { regalo: Regalo }) {
  const repo = useRepositorio();
  const router = useRouter();
  const { comprador } = useSesion();
  const celular = useCelular();
  const form = useRef<HTMLFormElement>(null);
  const quien = nombreCorto(regalo.rifador);
  const m = regalo.mio;
  const [d, setD] = useState<DatosRegalo>(() => ({
    ...(regalo.tipo === 'dinero' ? { medio: 'nequi' as const, titular: comprador ? `${comprador.nombre} ${comprador.apellido}` : '' } : {}),
    ...(regalo.tipo === 'bono' ? { correo: comprador?.correo ?? '' } : {}),
    ...m?.datos,
  }));
  const [errores, setErrores] = useState<Partial<Record<CampoRegalo, string>>>({});
  const [revisando, setRevisando] = useState(false);
  const [acepta, setAcepta] = useState(false);
  const [faltaAceptar, setFaltaAceptar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const cambiar = (c: Partial<DatosRegalo>) => {
    setD((x) => ({ ...x, ...c }));
    setErrores((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in c))));
  };
  const error = (c: CampoRegalo) => (errores[c] ? { error: errores[c] } : {});

  const revisar = () => {
    const e = validarDatosRegalo(regalo.tipo, d);
    setErrores(e);
    if (Object.keys(e).length === 0) {
      setFallo(null);
      setRevisando(true);
      return;
    }
    window.setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
  };
  const enviar = async () => {
    if (!acepta) return setFaltaAceptar(true);
    setOcupado(true);
    setFallo(null);
    try {
      await repo.dejarDatosRegalo(regalo.id, limpiarDatosRegalo(regalo.tipo, d));
      avisarAlLlegar(`Listo. ${quien} ya tiene tus datos.`);
      router.replace(rutaRegalo(regalo.id));
    } catch (e) {
      const campo = e instanceof ErrorDatos ? (e.detalle as { campo?: string } | undefined)?.campo : undefined;
      if (campo && campo in d) {
        setErrores({ [campo as CampoRegalo]: mensajeError(e, 'Revisa este dato.') });
        setRevisando(false);
      } else setFallo(mensajeError(e, 'No pudimos enviar tus datos. Intenta otra vez.'));
      setOcupado(false);
    }
  };

  let campos: ReactNode;
  if (regalo.tipo === 'bono')
    campos = (
      <Campo etiqueta="Correo" ayuda="El bono llega aquí y queda guardado en Tus regalos." {...error('correo')}>
        <Entrada tipo="correo" valor={d.correo ?? ''} alCambiar={(correo) => cambiar({ correo })} autoComplete="email" />
      </Campo>
    );
  else if (regalo.tipo === 'producto')
    campos = (
      <>
        <Campo etiqueta="Dirección" ayuda="Con barrio, torre y apartamento." {...error('direccion')}>
          <Entrada valor={d.direccion ?? ''} alCambiar={(direccion) => cambiar({ direccion })} autoComplete="street-address" />
        </Campo>
        <div className="cw-dos26">
          <Campo etiqueta="Ciudad" {...error('ciudad')}>
            <Entrada valor={d.ciudad ?? ''} alCambiar={(ciudad) => cambiar({ ciudad })} autoComplete="address-level2" />
          </Campo>
          {(!m || m.pide.includes('talla')) && (
            <Campo etiqueta="Talla" opcional {...error('talla')}>
              <Entrada valor={d.talla ?? ''} alCambiar={(talla) => cambiar({ talla })} />
            </Campo>
          )}
        </div>
      </>
    );
  else {
    const medio = d.medio ?? 'nequi';
    campos = (
      <>
        {celular ? (
          <MediosCelular valor={medio} alCambiar={(id) => cambiar({ medio: id, numero: '' })} />
        ) : (
          <div className="cw-medios26" role="radiogroup" aria-label="Dónde lo recibes">
            {MEDIOS.map(([id, icono]) => (
              <label key={id} className={medio === id ? 'is-elegido' : undefined}>
                <input type="radio" name="medio" value={id} checked={medio === id} onChange={() => cambiar({ medio: id, numero: '' })} />
                <Icono nombre={icono} tamano={24} />
                <span>{nombreMedioRegalo(id)}</span>
              </label>
            ))}
          </div>
        )}
        {medio === 'llave' ? (
          <Campo etiqueta="Tu llave" ayuda="Sirve la de cualquier banco." {...error('llave')}>
            <Entrada valor={d.llave ?? ''} alCambiar={(llave) => cambiar({ llave })} placeholder="Celular, cédula, correo o @alias" />
          </Campo>
        ) : medio === 'cuenta' ? (
          <>
            <div className="cw-dos26">
              <Campo etiqueta="Banco" {...error('banco')}>
                <Selector marcador="Elige el banco" valor={d.banco ?? ''} alCambiar={(banco) => cambiar({ banco })} opciones={BANCOS.map((b) => ({ valor: b, etiqueta: b }))} />
              </Campo>
              <Campo etiqueta="Tipo de cuenta" {...error('tipoCuenta')}>
                <Selector
                  marcador="Elige una"
                  valor={d.tipoCuenta ?? ''}
                  alCambiar={(v) => cambiar({ tipoCuenta: v === 'corriente' ? 'corriente' : 'ahorros' })}
                  opciones={[
                    { valor: 'ahorros', etiqueta: 'Ahorros' },
                    { valor: 'corriente', etiqueta: 'Corriente' },
                  ]}
                />
              </Campo>
            </div>
            <Campo etiqueta="Número de cuenta" {...error('numero')}>
              <Entrada inputMode="numeric" valor={d.numero ?? ''} alCambiar={(numero) => cambiar({ numero })} />
            </Campo>
          </>
        ) : (
          <Campo etiqueta={`Número de ${nombreMedioRegalo(medio)}`} {...error('numero')}>
            <Entrada inputMode="numeric" valor={d.numero ?? ''} alCambiar={(numero) => cambiar({ numero })} autoComplete="tel-national" />
          </Campo>
        )}
        <Campo etiqueta="A nombre de" ayuda="Tiene que ser tuya." {...error('titular')}>
          <Entrada valor={d.titular ?? ''} alCambiar={(titular) => cambiar({ titular })} iconoFinal="candado" autoComplete="name" />
        </Campo>
        {medio === 'cuenta' && (
          <Campo etiqueta="Documento del titular" ayuda="El banco lo pide para pasarte la plata." {...error('documento')}>
            <Entrada valor={d.documento ?? ''} alCambiar={(documento) => cambiar({ documento })} autoComplete="off" />
          </Campo>
        )}
      </>
    );
  }

  const boton = (
    <button type="button" className="cl-btn" onClick={revisar}>
      Revisar
    </button>
  );
  const valor = regalo.tipo === 'producto' ? tituloMio(m?.que ?? regalo.que) : pesos(regalo.valor);
  const resumen = resumenDatos(regalo, limpiarDatosRegalo(regalo.tipo, d));
  const hoja = (
    <Modal
      abierto={revisando}
      alCerrar={() => setRevisando(false)}
      titulo="¿Está bien así?"
      pie={
        <div className="cw-pie26">
          <button type="button" className="cl-btn" disabled={ocupado} onClick={() => void enviar()}>
            Enviar mis datos
          </button>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setRevisando(false)}>
            Corregir
          </button>
        </div>
      }
    >
      {celular ? (
        <DatosCelular pares={resumen.map(([rotulo, valor]) => ({ rotulo, valor }))} />
      ) : (
        <dl className="cw-datos26">
          {resumen.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <Casilla
        marcada={acepta}
        alCambiar={(v) => {
          setAcepta(v);
          setFaltaAceptar(false);
        }}
        {...(faltaAceptar ? { error: 'Márcala para poder enviarlos.' } : {})}
      >
        Le doy estos datos a {quien} solo para recibir el regalo.
      </Casilla>
      {fallo && <Fallo>{fallo}</Fallo>}
    </Modal>
  );
  if (celular)
    return (
      <PantallaRegalo
        titulo="Tu regalo"
        atras={rutaRegalo(regalo.id)}
        conDock
        fuera={
          <>
            <DockCelular etiqueta="Revisar los datos">{boton}</DockCelular>
            {hoja}
          </>
        }
      >
        <TituloGrande nivel={2} detalle={`Solo lo ve ${quien} y se borra 30 días después.`}>
          {TITULO[regalo.tipo]}
        </TituloGrande>
        <QueRecibe regalo={regalo} />
        <form
          ref={form}
          className="cb-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            revisar();
          }}
        >
          {campos}
          <button type="submit" hidden />
        </form>
        <NotaCelular menta>Con esto basta. No des claves, códigos ni el número de tu tarjeta.</NotaCelular>
      </PantallaRegalo>
    );
  return (
    <Marco activa="boletos" pie sinPestanas celular={{ atras: rutaRegalo(regalo.id) }}>
      <Pagina className="cw-regalo cw-regalo--datos">
        <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: regalo.nombre, href: rutaRegalo(regalo.id) }, { texto: 'Tus datos' }]} />
        <Columnas
          className="cw-columnas--360"
          etiquetaLateral="Tu regalo"
          lateral={
            <div className="cw-pila26">
              <div className="cw-regalo__resumen cl-bloque cl-bloque--menta">
                <span className="cw-rgl__icono" aria-hidden="true">
                  <Icono nombre="regalo" tamano={24} />
                </span>
                <p>{TIPO[regalo.tipo]}</p>
                <b>{valor}</b>
                <span>
                  {regalo.nombre} de {quien}
                </span>
                {regalo.descripcion && regalo.tipo !== 'dinero' && (
                  <small>
                    {regalo.descripcion}
                    {regalo.tipo === 'bono' && regalo.bonoVence ? ` Vence el ${fecha(regalo.bonoVence)}.` : ''}
                  </small>
                )}
              </div>
              <NotaRegalo>Con esto basta. No des claves, códigos ni el número de tu tarjeta.</NotaRegalo>
              {m && m.estado === 'por_datos' && <NotaRegalo icono="reloj">{`Tienes hasta el ${fecha(m.datosHasta)} para dejar tus datos.`}</NotaRegalo>}
            </div>
          }
        >
          <Encabezado titulo={TITULO[regalo.tipo]} apoyo={`Solo lo ve ${quien} y se borra 30 días después.`} />
          <form
            ref={form}
            className="cw-form26"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              revisar();
            }}
          >
            {campos}
            {regalo.tipo === 'producto' && <p className="cw-regalo__aparte">El envío lo paga {quien}.</p>}
            <button type="submit" hidden />
          </form>
          <div className="cw-botones26 cw-solo-escritorio">
            {boton}
            <Link className="cl-btn cl-btn--secundario" href={rutaRegalo(regalo.id)}>
              Después
            </Link>
          </div>
        </Columnas>
      </Pagina>
      <div className="cw-barra26">
        <BarraAccion etiqueta="Revisar los datos" accion={boton} />
      </div>
      {hoja}
    </Marco>
  );
}

export function PaginaDatosRegalo() {
  const c = useRegalo();
  const celular = useCelular();
  if (c.estado !== 'listo') return <EsperaRegalo consulta={c} invita="Entra con la cuenta que compró para dejar tus datos." />;
  if (c.datos.mio?.puede.dejarDatos) return <Formulario regalo={c.datos} />;
  if (celular)
    return (
      <PantallaRegalo centrada>
        <CentradoCelular icono="candado" tono="gris" titulo="Tus datos ya no se pueden cambiar" texto="Este regalo ya se envió o ya se cerró.">
          <Link className="cl-btn" href={rutaRegalo(c.datos.id)}>
            Ver el regalo
          </Link>
        </CentradoCelular>
      </PantallaRegalo>
    );
  return (
    <Marco activa="boletos" pie celular={{ atras: rutaRegalo(c.datos.id) }}>
      <Pagina className="cw-llena">
        <EstadoCentrado
          tono="error"
          icono="candado"
          titulo="Tus datos ya no se pueden cambiar"
          texto="Este regalo ya se envió o ya se cerró."
          acciones={
            <Link className="cl-btn" href={rutaRegalo(c.datos.id)}>
              Ver el regalo
            </Link>
          }
        />
      </Pagina>
    </Marco>
  );
}
