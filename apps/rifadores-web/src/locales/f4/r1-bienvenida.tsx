'use client';

/** R1 · Bienvenida: qué es Clover para quien rifa, las reglas y qué tener a mano. Las cifras salen de `obtenerReglas()`. */
import Link from 'next/link';
import { useState } from 'react';
import { Boton, FotoPremio, Icono, Logo } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { DialogoTerminos, Pie } from '@/locales/marcos';
import { textoMayores } from '@/locales/reglas';
import { useVariante } from '@/locales/variante';
import { EjemploMoto, EnlaceAlta, RejillaReglas, SIN_OPERADOR, TenAMano } from './piezas-alta';

export const RUTA_INGRESAR = '/registro?paso=ingresar';

/** La web de compradores se publica aparte: el enlace solo sale si se sabe dónde está. */
const URL_COMPRADORES = process.env.NEXT_PUBLIC_CLOVER_COMPRADORES;

export function Bienvenida() {
  const variante = useVariante();
  const pedido = useDatos((r) => r.obtenerReglas(), []);
  const [terminos, setTerminos] = useState(false);
  const reglas = pedido.estado === 'listo' ? pedido.datos : undefined;
  const fallo = pedido.estado === 'error' || variante === 'sin-red';

  return (
    <div className="rw-raiz rw-bien">
      <header className="rw-bien__cabeza">
        <Link className="rw-bien__marca" href="/bienvenida" aria-label="Clover para rifadores">
          <Logo alto={48} alt="" />
        </Link>
        <span>Rifadores</span>
        <div className="rw-bien__lado">
          {URL_COMPRADORES ? (
            <a className="rw-al-enlace rw-bien__compra" href={URL_COMPRADORES}>
              Quiero comprar boletos
            </a>
          ) : null}
          <Boton className="rw-bien__entrar" variante="secundario" href={RUTA_INGRESAR} comoEnlace={Link}>
            Ingresar
          </Boton>
          <Boton href="/registro" comoEnlace={Link}>
            Crear cuenta
          </Boton>
        </div>
      </header>

      <main id="contenido">
        <section className="rw-heroe">
          <div className="rw-heroe__texto">
            <h1>
              <span>Rifas revisadas.</span> <span>Reglas claras.</span>
            </h1>
            <p>Publica tu rifa, vende en todo el país y recibe tu plata cuando entregues el premio.</p>
            <div className="rw-heroe__botones">
              <Boton iconoFinal="adelante" href="/registro" comoEnlace={Link}>
                Crear mi cuenta
              </Boton>
              <Boton variante="secundario" href="#reglas">
                Ver las reglas
              </Boton>
            </div>
          </div>
          <FotoPremio className="rw-heroe__foto" categoria="motos" />
        </section>

        {fallo ? (
          <section className="rw-bien__red" id="reglas" role="alert">
            <span className="rw-al-caja">
              <Icono nombre="sin-red" />
            </span>
            <div>
              <h2>No pudimos cargar las reglas</h2>
              <p>Revisa tu conexión. Puedes crear tu cuenta y leerlas después.</p>
            </div>
            <Boton variante="secundario" onClick={pedido.recargar}>
              Reintentar
            </Boton>
          </section>
        ) : (
          <>
            <h2 className="rw-bien__titulo" id="reglas">
              4 reglas para cada rifa
            </h2>
            <RejillaReglas reglas={reglas} />
            <div className="rw-bien__dos">
              <EjemploMoto reglas={reglas} />
              <TenAMano corto />
            </div>
          </>
        )}
        <p className="rw-bien__nota">
          {SIN_OPERADOR} {textoMayores(reglas)}
        </p>
        <EnlaceAlta alPresionar={() => setTerminos(true)}>Lee las reglas completas</EnlaceAlta>
      </main>
      <Pie sinAyuda />
      <div className="rw-bien__dock">
        <Boton variante="compra" href="/registro" comoEnlace={Link}>
          Crear cuenta
        </Boton>
        <p className="rw-al-otra">
          ¿Ya tienes cuenta? <EnlaceAlta href={RUTA_INGRESAR}>Ingresar</EnlaceAlta>
        </p>
      </div>
      <DialogoTerminos abierto={terminos} alCerrar={() => setTerminos(false)} />
    </div>
  );
}
