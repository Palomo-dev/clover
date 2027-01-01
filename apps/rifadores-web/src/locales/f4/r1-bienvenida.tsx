'use client';

/** R1 · Bienvenida: qué es Clover para quien rifa, las reglas y qué tener a mano. Las cifras salen de `obtenerReglas()`. */
import Link from 'next/link';
import { useState } from 'react';
import type { ReglasRifa } from '@clover/datos-rifadores';
import { Boton, ElementoLista, FotoPremio, Icono, Lista, Logo } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { useCelular } from '@/locales/kit';
import { DialogoTerminos, Pie } from '@/locales/marcos';
import { textoMayores } from '@/locales/reglas';
import { useVariante } from '@/locales/variante';
import { CargandoAlta, EjemploMoto, EnlaceAlta, NOTA_AUTORIZACION, NotaAlta, RejillaReglas, SIN_OPERADOR, TenAMano } from './piezas-alta';

export const RUTA_INGRESAR = '/registro?paso=ingresar';

/** La web de compradores se publica aparte: el enlace solo sale si se sabe dónde está. */
const URL_COMPRADORES = process.env.NEXT_PUBLIC_CLOVER_COMPRADORES;

export function Bienvenida() {
  const variante = useVariante();
  const pedido = useDatos((r) => r.obtenerReglas(), []);
  const [terminos, setTerminos] = useState(false);
  const reglas = pedido.estado === 'listo' ? pedido.datos : undefined;
  const fallo = pedido.estado === 'error' || variante === 'sin-red';
  const celular = useCelular();

  return (
    <div className="rw-raiz rw-bien rw-alta">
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

      {celular ? (
        <BienvenidaCelular reglas={reglas} fallo={fallo} recargar={pedido.recargar} alLeer={() => setTerminos(true)} />
      ) : (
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
      )}
      <Pie sinAyuda />
      <div className="rw-bien__dock">
        <Boton variante="compra" href="/registro" comoEnlace={Link}>
          Crear cuenta
        </Boton>
        <EnlaceAlta href={RUTA_INGRESAR}>¿Ya tienes cuenta? Ingresar</EnlaceAlta>
      </div>
      <DialogoTerminos abierto={terminos} alCerrar={() => setTerminos(false)} />
    </div>
  );
}

/** En celular, la bienvenida de la app: el título solo, las reglas en lista y «Ten a mano» en tarjeta. */
function BienvenidaCelular({ reglas, fallo, recargar, alLeer }: { reglas: ReglasRifa | undefined; fallo: boolean; recargar: () => void; alLeer: () => void }) {
  return (
    <main id="contenido" className="rw-bien-app">
      <div className="rw-bien-app__titulo">
        <h1>
          Rifas revisadas.
          <br /> Reglas claras.
        </h1>
        {fallo ? null : <p>Conoce qué revisa Clover y qué te pedimos. Estas reglas te protegen a ti y a quienes te compran.</p>}
      </div>
      {fallo ? (
        <section className="rw-bien-app__red" role="alert">
          <Icono nombre="sin-red" tamano={24} />
          <h2>No pudimos cargar las reglas</h2>
          <p>Revisa tu conexión. Puedes crear tu cuenta y leerlas después.</p>
          <Boton variante="secundario" compacto onClick={recargar}>
            Reintentar
          </Boton>
        </section>
      ) : reglas ? (
        <>
          <section>
            <h2>4 reglas para cada rifa</h2>
            <RejillaReglas reglas={reglas} />
            <NotaAlta>{NOTA_AUTORIZACION}</NotaAlta>
          </section>
          <EjemploMoto reglas={reglas} />
          <section className="rw-bien-app__mano">
            <h2>Ten a mano</h2>
            <Lista className="rw-al-tarjeta" sinLineaFinal>
              <ElementoLista icono="perfil" titulo="Tu cédula original" />
              <ElementoLista icono="empresa" titulo="NIT y certificado de Cámara" detalle="Si rifas como empresa" />
              <ElementoLista icono="banco" titulo="Certificación bancaria" detalle="De menos de 30 días" />
              <ElementoLista icono="reloj" titulo="Unos 10 minutos y buena luz" />
            </Lista>
          </section>
          <EnlaceAlta alPresionar={alLeer}>Lee las reglas completas</EnlaceAlta>
          <p className="rw-al-pie">Solo mayores de 18 años pueden crear rifas o comprar boletos.</p>
        </>
      ) : (
        <CargandoAlta etiqueta="Cargando las reglas" />
      )}
    </main>
  );
}
