"use client";
import { useState } from "react";
import {
  Aviso,
  AvisoBloqueo,
  BandaEnsayo,
  BarraPestanas,
  Boton,
  BotonIcono,
  Burbuja,
  Cabecera,
  Cargando,
  Chat,
  Chip,
  Chips,
  ContextoChat,
  Cuenta,
  DatoOculto,
  DiaChat,
  Dialogo,
  ElementoLista,
  FotoPremio,
  Esqueleto,
  EstadoError,
  EstadoVacio,
  HojaInferior,
  LineaResponsable,
  Lista,
  Logo,
  Negativo,
  Notificacion,
  Perfil,
  Redactar,
  Resumen,
  TarjetaRifa,
  Avatar,
  Video,
} from "@clover/ui-web";
import { C, Escenario, Item, Nota, Seccion } from "./Seccion";

/** Barra de estado del sistema (solo maqueta, como en el diseño). */
function EstadoSistema({ encima }: { encima?: boolean }) {
  return (
    <div className="cl-estado-sistema" style={encima ? { position: "relative", zIndex: 3 } : undefined}>
      <span>9:41</span>
      <span className="cl-estado-sistema__iconos">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}

const nada = () => undefined;

export function SeccionVideo() {
  const [seguido, setSeguido] = useState(false);
  const [guardado, setGuardado] = useState(true);
  return (
    <Seccion
      id="video"
      titulo="Video vertical"
      texto="Pantalla completa, ligado a una rifa en venta. Encima: rifador con insignia, premio, precio por boleto, porcentaje vendido, sello, autorización visible y la línea de juego responsable. A la derecha: seguir, guardar, compartir y preguntar. El velo oscuro solo existe para que el texto se lea."
      clases={
        <>
          <C>Video</C> (<C>arriba</C>, <C>seguido</C>, <C>guardado</C>, <C>alSeguir</C>, <C>alGuardar</C>, <C>alCompartir</C>, <C>alPreguntar</C>)
        </>
      }
    >
      <Escenario>
        <div className="g-mesa">
          <Negativo className="cl-mesa-movil">
            <Video
              titulo="Moto Yamaha MT-03 2027"
              rifador="Motos del Valle S.A.S."
              precio="$ 80.000"
              fechaSorteo="15/01/2027 23:00"
              vendidos={640}
              total={1000}
              loteria="Lotería de Medellín"
              resolucion="Res. 0000 de 2026"
              estadoSistema={<EstadoSistema encima />}
              arriba={
                <>
                  <Logo variante="horizontal_negativo_sinfondo" alto={41} style={{ width: 104, height: "auto", marginLeft: -10 }} />
                  <div className="cl-fila" style={{ gap: 0 }}>
                    <BotonIcono icono="silencio" etiqueta="Sin sonido" variante="sobre-video" />
                    <BotonIcono icono="buscar" etiqueta="Buscar" variante="sobre-video" />
                  </div>
                </>
              }
              seguido={seguido}
              alSeguir={() => setSeguido((s) => !s)}
              guardado={guardado}
              alGuardar={() => setGuardado((g) => !g)}
              alCompartir={nada}
              alPreguntar={nada}
              guardados={1204}
              compartidos={318}
              preguntas={47}
              alElegir={nada}
            />
            <BarraPestanas conjunto="compradores" activa="descubrir" negativo alCambiar={nada} />
          </Negativo>
        </div>
      </Escenario>
    </Seccion>
  );
}

export function SeccionChat() {
  const [mensaje, setMensaje] = useState("");
  return (
    <Seccion
      id="chat"
      titulo="Chat"
      texto="Propia en negro; ajena en gris 100; el asistente siempre se identifica como inteligencia artificial; la respuesta automática del rifador va marcada y con borde discontinuo; cuando se bloquea un teléfono o un enlace de pago aparece un aviso en la conversación."
      clases={
        <>
          <C>Chat</C> · <C>Burbuja tipo=&quot;propia | ajena | asistente | automatica&quot;</C> · <C>DiaChat</C> · <C>AvisoBloqueo</C> · <C>DatoOculto</C> ·{" "}
          <C>ContextoChat</C> · <C>Chips sugerencias</C> · <C>Redactar</C>
        </>
      }
    >
      <Escenario>
        <div className="g-mesa">
          <div className="cl-mesa-movil cl-mesa-movil--libre">
            <EstadoSistema />
            <Cabecera
              titulo="Motos del Valle S.A.S."
              subtitulo="Rifador verificado"
              alVolver={nada}
              inicio={<Avatar nombre="Motos del Valle S.A.S." rifador decorativo />}
              acciones={<BotonIcono icono="mas-opciones" etiqueta="Reportar o bloquear" />}
            />
            <ContextoChat titulo="Moto Yamaha MT-03 2027" detalle="$ 80.000 · 15/01/2027" href="#chat" />
            <div className="cl-contenido" style={{ paddingTop: 8 }}>
              <Chat etiqueta="Conversación con Motos del Valle S.A.S.">
                <DiaChat>HOY</DiaChat>
                <Burbuja tipo="propia" hora="10:41">
                  Hola. ¿La moto viene con SOAT?
                </Burbuja>
                <Burbuja tipo="automatica" hora="10:41">
                  Sí. Se entrega con SOAT y matrícula a nombre de quien gane.
                </Burbuja>
                <Burbuja tipo="ajena" hora="10:44">
                  Y si quieres la recoges en Cali o te la llevamos. Escríbeme al <DatoOculto />
                </Burbuja>
                <AvisoBloqueo>
                  <b>Ocultamos un número de teléfono.</b> Por tu seguridad, habla y paga solo dentro de Clover.
                </AvisoBloqueo>
                <Burbuja tipo="asistente" hora="10:45">
                  Te quedan 360 boletos por elegir. El sorteo es el 15/01/2027 con la Lotería de Medellín.
                  <TarjetaRifa
                    titulo="Moto Yamaha MT-03 2027"
                    precio="$ 80.000"
                    fechaSorteo="64 %"
                    href="#chat"
                    sello={null}
                    nivelTitulo={4}
                    foto={<FotoPremio tamanoIcono={20} />}
                  />
                </Burbuja>
              </Chat>
            </div>
            <Chips sugerencias etiqueta="Sugerencias">
              <Chip>¿Cuándo es el sorteo?</Chip>
              <Chip>Ver garantías</Chip>
            </Chips>
            <Redactar valor={mensaje} alCambiar={setMensaje} alEnviar={() => setMensaje("")} alAdjuntar={nada} />
          </div>
        </div>
      </Escenario>
    </Seccion>
  );
}

export function SeccionPerfil() {
  return (
    <Seccion
      id="perfil"
      titulo="Tarjeta de perfil"
      texto="La insignia de verificado la pone el sistema. Rifadores y empresas con avatar de esquina ganadora; personas con avatar redondo. Cifras en mono, sin abreviar."
      clases={
        <>
          <C>Perfil</C> (<C>variante=&quot;fila&quot;</C>) · <C>Avatar</C> (<C>tamano=32 | 40 | 72</C>, <C>rifador</C>) · <C>Verificado</C>
        </>
      }
    >
      <Escenario>
        <Item nota="Rifador" movil>
          <Perfil
            nombre="Motos del Valle S.A.S."
            rifador
            verificado
            usuario="@motosdelvalle · Cali"
            cifras={[
              { valor: 12, etiqueta: "Rifas realizadas" },
              { valor: 12, etiqueta: "Premios entregados" },
              { valor: 3480, etiqueta: "Seguidores" },
            ]}
            acciones={
              <>
                <Boton icono="seguir">Seguir</Boton>
                <Boton variante="secundario" icono="mensajes">
                  Escribirle
                </Boton>
              </>
            }
          />
        </Item>
        <Item nota="Comprador y fila de lista" movil>
          <Perfil nombre="Laura Restrepo" usuario="laura.r" detalle="Sigue 8 rifadores. Prefiere tecnología y motos." />
          <Perfil
            variante="fila"
            nombre="Motos del Valle S.A.S."
            rifador
            verificado
            acciones={<Boton variante="secundario">Siguiendo</Boton>}
          />
        </Item>
      </Escenario>
    </Seccion>
  );
}

const fondoBlanco = { background: "#fff", borderRadius: "var(--cl-forma-esquina-m)" };
const notaArriba = { padding: "12px 16px 0" };

export function SeccionEstados() {
  return (
    <Seccion
      id="estados"
      titulo="Estados"
      texto="Vacío, cargando y error. Al cargar, el símbolo gira 12° en 600 ms y vuelve; con «reducir movimiento» solo aparece. El error de pantalla no usa rojo: el rojo es solo para formularios."
      clases={
        <>
          <C>EstadoVacio</C> · <C>EstadoError</C> · <C>Cargando</C> (<C>negativo</C>) · <C>Esqueleto</C> (<C>forma=&quot;linea | titulo | bloque | tarjeta&quot;</C>)
        </>
      }
    >
      <Escenario>
        <Item nota="Vacío" movil style={fondoBlanco} estiloNota={notaArriba}>
          <EstadoVacio
            icono="boleto"
            titulo="Aún no tienes boletos"
            detalle="Cuando compres, tus boletos aparecen aquí con la fecha del sorteo."
            accion={<Boton>Ver rifas</Boton>}
          />
        </Item>
        <Item nota="Cargando" movil style={fondoBlanco} estiloNota={notaArriba}>
          <Cargando texto="Cargando rifas" />
          <div className="cl-pila" style={{ padding: "0 16px 24px" }}>
            <Esqueleto forma="tarjeta" />
          </div>
        </Item>
        <Item nota="Error" movil style={fondoBlanco} estiloNota={notaArriba}>
          <EstadoError
            titulo="No pudimos cargar la rifa"
            detalle="Revisa tu conexión e intenta de nuevo. Tus boletos y tu reserva siguen guardados."
            accion={<Boton>Intentar de nuevo</Boton>}
            codigo="Código E-503 · 30/11/2026 18:40"
          />
        </Item>
        <Item nota="Carga en negativo · entrada">
          <div className="g-mesa" style={{ borderRadius: 28 }}>
            <Negativo
              className="cl-mesa-movil"
              style={{ height: 520, width: 260, alignItems: "center", justifyContent: "center", gap: 24 }}
            >
              <Cargando negativo texto="" tamano={96} style={{ padding: 0 }} />
              <span className="cl-rotulo" style={{ position: "absolute", bottom: 24 }}>
                Juega con responsabilidad · +18
              </span>
            </Negativo>
          </div>
        </Item>
      </Escenario>
    </Seccion>
  );
}

export function SeccionAvisos() {
  return (
    <Seccion
      id="avisos"
      titulo="Avisos, ensayo y legales"
      texto="La banda de ensayo va fija arriba, sobre todo lo demás, y dice que ninguna compra es real. Toda pantalla donde se compra lleva la línea de juego responsable."
      clases={
        <>
          <C>BandaEnsayo</C> · <C>LineaResponsable</C> · <C>Aviso</C> (<C>tono=&quot;exito | alerta | tinta&quot;</C>) · <C>Cuenta</C> · <C>Notificacion</C> ·{" "}
          <C>Resumen</C> · <C>HojaInferior</C> · <C>Lista</C> · <C>ElementoLista</C>
        </>
      }
    >
      <Escenario>
        <Item nota="Banda de entorno de ensayo" style={{ width: 390 }}>
          <BandaEnsayo />
          <Nota arriba={16}>Juego responsable</Nota>
          <LineaResponsable />
          <Negativo style={{ padding: 12 }}>
            <LineaResponsable />
          </Negativo>
          <Nota arriba={16}>Avisos</Nota>
          <div className="cl-pila">
            <Aviso icono="reloj">
              Tu reserva vence en <Cuenta>09:42</Cuenta>. Después, los números quedan libres.
            </Aviso>
            <Aviso tono="exito" titulo="Pago aprobado.">
              Tu boleto N.º 0427 ya está a tu nombre.
            </Aviso>
            <Aviso tono="alerta" titulo="El premio vale menos del 40 %.">
              Con 1.000 boletos a $ 80.000 el premio debe valer al menos $ 32.000.000.
            </Aviso>
            <Aviso tono="tinta">Te quedan 1 de 2 rifas este mes.</Aviso>
            <Notificacion>Enlace copiado</Notificacion>
            <Notificacion alCerrar={nada} accion={<Boton variante="texto">Deshacer</Boton>}>
              Número soltado
            </Notificacion>
          </div>
        </Item>
        <Item nota="Resumen de compra y hoja inferior" style={{ width: 390 }}>
          <div style={{ position: "relative", height: 560, borderRadius: 28, overflow: "hidden", background: "#fff" }}>
            <div style={{ padding: 16 }}>
              <p className="cl-h3">Moto Yamaha MT-03 2027</p>
            </div>
            <HojaInferior
              enLinea
              abierta
              alCerrar={nada}
              titulo="Confirma tu compra"
              extra={<Cuenta icono="reloj">09:42</Cuenta>}
            >
              <Resumen
                filas={[
                  { etiqueta: "Números", valor: "0427 · 0428" },
                  { etiqueta: "2 boletos × $ 80.000", valor: "$ 160.000" },
                  { etiqueta: "Costo de la pasarela", valor: "$ 0" },
                ]}
                total={{ etiqueta: "Total", valor: "$ 160.000" }}
              />
              <Boton variante="compra" bloque dato="$ 160.000">
                Pagar
              </Boton>
              <LineaResponsable />
            </HojaInferior>
          </div>
        </Item>
        <Item nota="Lista" style={{ width: 358 }}>
          <Lista sinLineaFinal style={{ background: "#fff", padding: "0 16px", borderRadius: "var(--cl-forma-esquina-m)" }}>
            <ElementoLista icono="perfil" titulo="Datos personales" detalle="Laura Restrepo · laura.r" href="#avisos" />
            <ElementoLista icono="notificaciones" titulo="Notificaciones" detalle="Sorteos y mensajes" href="#avisos" />
            <ElementoLista icono="ojo" titulo="Privacidad" detalle="Quién ve tu perfil" href="#avisos" />
            <ElementoLista icono="reportar" titulo="Reclamos" detalle="Ningún caso abierto" href="#avisos" />
          </Lista>
        </Item>
      </Escenario>
    </Seccion>
  );
}

export function SeccionCapas() {
  const [dialogo, setDialogo] = useState(false);
  const [hoja, setHoja] = useState(false);
  return (
    <Seccion
      id="capas"
      titulo="Diálogo y hoja inferior"
      texto="Solo en código: capas modales sobre toda la ventana. Atrapan el foco, cierran con Escape o tocando el velo y devuelven el foco al botón que las abrió."
      clases={
        <>
          <C>Dialogo</C> · <C>HojaInferior</C> · <C>role=&quot;dialog&quot;</C> · <C>aria-modal</C>
        </>
      }
    >
      <Escenario>
        <Item nota="Diálogo">
          <Boton variante="secundario" onClick={() => setDialogo(true)}>
            Abrir el diálogo
          </Boton>
        </Item>
        <Item nota="Hoja inferior">
          <Boton variante="secundario" onClick={() => setHoja(true)}>
            Abrir la hoja
          </Boton>
        </Item>
      </Escenario>
      <Dialogo
        abierto={dialogo}
        alCerrar={() => setDialogo(false)}
        titulo="¿Soltar tus números?"
        descripcion="Los números 0427 y 0428 quedan libres para otras personas."
        acciones={
          <>
            <Boton onClick={() => setDialogo(false)}>Soltar números</Boton>
            <Boton variante="texto" onClick={() => setDialogo(false)}>
              Seguir eligiendo
            </Boton>
          </>
        }
      />
      <HojaInferior
        abierta={hoja}
        alCerrar={() => setHoja(false)}
        titulo="Confirma tu compra"
        extra={<Cuenta icono="reloj">09:42</Cuenta>}
      >
        <Resumen
          filas={[
            { etiqueta: "Números", valor: "0427 · 0428" },
            { etiqueta: "2 boletos × $ 80.000", valor: "$ 160.000" },
          ]}
          total={{ etiqueta: "Total", valor: "$ 160.000" }}
        />
        <Boton variante="compra" bloque dato="$ 160.000" onClick={() => setHoja(false)}>
          Pagar
        </Boton>
        <LineaResponsable />
      </HojaInferior>
    </Seccion>
  );
}
