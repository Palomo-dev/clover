"use client";
import { useState, type ReactNode } from "react";
import {
  BarraPestanas,
  Bloque,
  Boleto,
  Boton,
  BotonIcono,
  Cabecera,
  Chip,
  Chips,
  CifraMonumental,
  CuadriculaNumeros,
  cx,
  DockAccion,
  Entrada,
  Etiqueta,
  Icono,
  LeyendaNumeros,
  LineaResponsable,
  Numero,
  Pestanas,
  TarjetaRifa,
  Texto,
  Video,
  type EstadoNumero,
  type NumeroCuadricula,
} from "@clover/ui-web";
import { FotoPrueba } from "./FotoPrueba";

const RIFA = "Moto Yamaha MT-03 2027";
const RIFADOR = "Motos del Valle S.A.S.";

function Mesa({ id, nombre, clase, children }: { id: string; nombre: string; clase?: string; children: ReactNode }) {
  return (
    <figure className="g-pantalla">
      <div id={id} className={cx("cl-mesa-movil g-mesa", clase)}>
        {children}
      </div>
      <figcaption>{nombre}</figcaption>
    </figure>
  );
}

const EstadoSistema = () => (
  <div className="cl-estado-sistema" aria-hidden="true">
    9:41
    <span className="cl-estado-sistema__iconos">
      <i />
      <i />
    </span>
  </div>
);

export function PantallaDescubrir({ id = "descubrir" }: { id?: string }) {
  const [vista, setVista] = useState<"para-ti" | "siguiendo">("para-ti");
  const [guardado, setGuardado] = useState(false);
  const [seguido, setSeguido] = useState(true);
  const [sonido, setSonido] = useState(false);
  return (
    <Mesa id={id} nombre="Descubrir" clase="cl-negativo">
      <Video
        titulo={RIFA}
        rifador={RIFADOR}
        precio="$ 80.000"
        fechaSorteo="15/01/2027"
        vendidos={658}
        total={1000}
        estadoSistema={<EstadoSistema />}
        arriba={
          <>
            <Pestanas
              etiqueta="Videos"
              activa={vista}
              alCambiar={setVista}
              pestanas={[
                { clave: "para-ti", etiqueta: "Para ti" },
                { clave: "siguiendo", etiqueta: "Siguiendo" },
              ]}
            />
            <BotonIcono
              icono={sonido ? "volumen" : "silencio"}
              etiqueta="Sonido"
              variante="sobre-video"
              presionado={sonido}
              onClick={() => setSonido(!sonido)}
            />
          </>
        }
        seguido={seguido}
        alSeguir={() => setSeguido(!seguido)}
        guardado={guardado}
        alGuardar={() => setGuardado(!guardado)}
        alCompartir={() => undefined}
        alPreguntar={() => undefined}
        alElegir={() => undefined}
      >
        <FotoPrueba alt="Moto negra en un garaje, vista de lado" />
      </Video>
      <BarraPestanas conjunto="compradores" activa="descubrir" negativo insignias={{ mensajes: 2 }} className="g-flota" />
    </Mesa>
  );
}

export function PantallaCatalogo({ id = "catalogo" }: { id?: string }) {
  const [categoria, setCategoria] = useState("Todas");
  const [guardadas, setGuardadas] = useState<readonly string[]>([]);
  const guardar = (clave: string) => (
    <BotonIcono
      icono="guardar"
      etiqueta="Guardar"
      variante="sobre-video"
      presionado={guardadas.includes(clave)}
      onClick={() => setGuardadas((g) => (g.includes(clave) ? g.filter((x) => x !== clave) : [...g, clave]))}
    />
  );
  return (
    <Mesa id={id} nombre="Rifas" clase="g-superficie">
      <EstadoSistema />
      <Cabecera variante="logo" acciones={<BotonIcono icono="buscar" etiqueta="Buscar" />} />
      <div className="cl-contenido g-con-barra">
        <div className="cl-fila cl-fila--entre g-titular">
          <div>
            <Texto nivel="h1">Rifas</Texto>
            <Texto nivel="compacto" tono="secundario">4 rifas en venta</Texto>
          </div>
          <Chip iconoFinal="abajo">Para ti</Chip>
        </div>
        <Chips etiqueta="Categorías" className="g-chips">
          <Chip icono="filtro">Filtros</Chip>
          {["Todas", "Motos", "Tecnología", "Hogar"].map((c) => (
            <Chip key={c} seleccionado={categoria === c} alPresionar={() => setCategoria(c)}>
              {c}
            </Chip>
          ))}
        </Chips>
        <div className="cl-pila cl-pila--4">
          <TarjetaRifa
            formato="vertical"
            titulo={RIFA}
            rifador={RIFADOR}
            verificado
            precio="$ 80.000"
            fechaSorteo="15/01/2027"
            boletos="1.000 boletos"
            vendidos={658}
            total={1000}
            foto={<FotoPrueba alt="Moto negra en un garaje, vista de lado" />}
            guardar={guardar("moto")}
            alPresionar={() => undefined}
          />
          <TarjetaRifa
            formato="vertical"
            titulo="Nevera Samsung 400 L"
            rifador="Electro Hogar Cali S.A.S."
            verificado
            precio="$ 25.000"
            fechaSorteo="22/01/2027"
            boletos="100 boletos"
            vendidos={31}
            total={100}
            guardar={guardar("nevera")}
            alPresionar={() => undefined}
          />
          <LineaResponsable />
        </div>
      </div>
      <BarraPestanas conjunto="compradores" activa="rifas" insignias={{ mensajes: 2 }} className="g-flota" />
    </Mesa>
  );
}

const fijos: Readonly<Record<string, EstadoNumero>> = {
  "0015": "mio",
  "0019": "libre",
  "0024": "libre",
  "0003": "libre",
  "0007": "libre",
  "0011": "libre",
  "0022": "reservado",
  "0028": "libre",
  "0033": "libre",
  "0034": "reservado",
};
const bloques = [
  ["0000 a 0099", 20],
  ["0100 a 0199", 45],
  ["0200 a 0299", 32],
] as const;

export function PantallaNumeros({ id = "numeros" }: { id?: string }) {
  const [elegidos, setElegidos] = useState<readonly string[]>(["0003", "0007"]);
  const [bloque, setBloque] = useState<string>(bloques[0][0]);
  const alternar = (n: string) => setElegidos((e) => (e.includes(n) ? e.filter((x) => x !== n) : [...e, n].sort()));
  const numeros: NumeroCuadricula[] = Array.from({ length: 50 }, (_, i) => {
    const numero = String(i).padStart(4, "0");
    return { numero, estado: elegidos.includes(numero) ? "seleccionado" : (fijos[numero] ?? "vendido") };
  });
  return (
    <Mesa id={id} nombre="Elegir números">
      <EstadoSistema />
      <Cabecera
        variante="titulo"
        titulo="Elige tus números"
        subtitulo={`${RIFA}, $ 80.000`}
        alVolver={() => undefined}
        acciones={<BotonIcono icono="info" etiqueta="Cómo funciona" />}
      />
      <div className="cl-contenido g-con-dock">
        <div className="cl-pila cl-pila--4">
          <div className="cl-fila g-buscar">
            <Entrada tipo="buscar" aria-label="Buscar un número" icono="buscar" inputMode="numeric" placeholder="Ej.: 0427" />
            <Boton variante="suave" icono="azar">
              Al azar
            </Boton>
          </div>
          <Chips etiqueta="Bloques de cien" className="g-chips">
            {bloques.map(([b, libres]) => (
              <Chip key={b} seleccionado={bloque === b} cuenta={libres} alPresionar={() => setBloque(b)}>
                {b}
              </Chip>
            ))}
          </Chips>
          <LeyendaNumeros />
          <CuadriculaNumeros etiqueta={`Números de la rifa ${RIFA}`} numeros={numeros} alAlternar={alternar} />
        </div>
      </div>
      <DockAccion
        className="g-flota g-flota--dock"
        fichas={elegidos.map((n) => ({ clave: n, texto: n }))}
        alQuitarFicha={alternar}
        nota="Te los guardamos 10 minutos"
        total={`$ ${(elegidos.length * 80000).toLocaleString("es-CO")}`}
        detalle={`${elegidos.length} de $ 80.000`}
        legal={<LineaResponsable />}
      >
        <Boton variante="compra" grande deshabilitado={elegidos.length === 0}>
          {elegidos.length > 0 ? `Reservar ${elegidos.length}` : "Elige un número"}
        </Boton>
      </DockAccion>
    </Mesa>
  );
}

export function PantallaBoleto({ id = "boleto-pantalla" }: { id?: string }) {
  return (
    <Mesa id={id} nombre="Boleto" clase="g-superficie">
      <EstadoSistema />
      <Cabecera variante="titulo" titulo="Tu boleto" alVolver={() => undefined} />
      <div className="cl-contenido g-con-barra">
        <Boleto
          numero="0427"
          rifa={RIFA}
          sorteo="15/01/2027 23:00"
          valor="$ 80.000"
          titular="Laura Restrepo"
          loteria="Medellín"
          codigo="CLV-7F3K-0427"
          rifador="Motos del Valle S.A.S."
          nivel="verificada"
          acciones={
            <>
              <Boton icono="compartir">Compartir</Boton>
              <Boton variante="secundario">Ver la rifa</Boton>
            </>
          }
        />
      </div>
      <BarraPestanas conjunto="compradores" activa="boletos" className="g-flota" />
    </Mesa>
  );
}

export function PantallaGanador({ id = "ganador" }: { id?: string }) {
  return (
    <Mesa id={id} nombre="Resultado: ganaste" clase="g-ganador">
      <div className="cl-contenido g-con-dock g-sin-margen">
        <Bloque tono="trebol" aSangre className="g-heroe">
          <EstadoSistema />
          <Cabecera variante="titulo" titulo="Resultado del sorteo" alVolver={() => undefined} transparente />
          <div className="g-heroe__cifra">
            <span className="cl-icono-caja cl-icono-caja--l cl-icono-caja--tinta">
              <Icono nombre="ganador" tamano={32} />
            </span>
            <Texto nivel="h1">Ganaste</Texto>
            <CifraMonumental tamano="numero" valor="0427" />
            <Texto nivel="compacto" tono="secundario">Tu boleto coincide con el número ganador.</Texto>
          </div>
        </Bloque>
        <div className="g-hoja">
          <div className="g-comprobante">
            <div className="cl-fila cl-fila--entre">
              <Texto nivel="h2">{RIFA}</Texto>
              <Etiqueta tono="ganador" icono="ganador">Ganador</Etiqueta>
            </div>
            <dl>
              <dt>Lotería</dt>
              <dd>Medellín, 15/01/2027</dd>
              <dt>Premio mayor</dt>
              <dd className="cl-fila">
                8 <Numero numero="0427" estado="ganador" estatico />
              </dd>
            </dl>
            <Boton variante="secundario" bloque icono="autorizacion">
              Ver la evidencia
            </Boton>
          </div>
          <Texto nivel="h2">Cómo se eligió</Texto>
          <Texto>El ganador sale de las cuatro últimas cifras del premio mayor de la Lotería de Medellín. La serie no cuenta.</Texto>
        </div>
      </div>
      <DockAccion className="g-flota g-flota--dock" nota="Reclamar no tiene costo">
        <Boton grande>Reclamar mi premio</Boton>
        <Boton variante="suave" grande icono="compartir" aria-label="Compartir el resultado, sin tus datos">
          Compartir
        </Boton>
      </DockAccion>
    </Mesa>
  );
}
