import { useState } from "react";
import { View } from "react-native";
import { espacio, temas } from "@clover/tokens";
import {
  Aviso,
  Avatar,
  AvisoBloqueo,
  BandaEnsayo,
  Boton,
  Burbuja,
  Cargando,
  Chat,
  Chip,
  Chips,
  Cuenta,
  DiaChat,
  Redactar,
  ContextoChat,
  DatoOculto,
  Dialogo,
  ElementoLista,
  EstadoError,
  EstadoVacio,
  Esqueleto,
  HojaInferior,
  Interruptor,
  LineaResponsable,
  Lista,
  Negativo,
  Notificacion,
  Perfil,
  Resumen,
  TarjetaRifa,
  Texto,
} from "@clover/ui-movil";
import { Estado, RIFA, Seccion } from "./comun";

export function Conversacion() {
  const [mensaje, setMensaje] = useState("");
  return (
    <Seccion titulo="Chat" detalle="Propia en Trébol; ajena en blanco; el asistente siempre se identifica como IA; la respuesta automática va marcada.">
      <View style={{ borderWidth: 1, borderColor: temas.claro.linea, borderRadius: 16, overflow: "hidden" }}>
        <ContextoChat titulo={RIFA.titulo} detalle={`${RIFA.precio} · ${RIFA.fecha}`} onPress={() => undefined} />
        <Chat etiqueta={`Conversación con ${RIFA.rifador}`} style={{ padding: espacio[4] }}>
          <DiaChat>Hoy</DiaChat>
          <Burbuja tipo="propia" hora="10:41">
            Hola. ¿La moto viene con SOAT?
          </Burbuja>
          <Burbuja tipo="automatica" hora="10:41">
            Sí. Se entrega con SOAT y matrícula a nombre de quien gane.
          </Burbuja>
          <Burbuja tipo="ajena" hora="10:44">
            Y si quieres la recoges en Cali o te la llevamos. Escríbeme al <DatoOculto>número oculto</DatoOculto>
          </Burbuja>
          <AvisoBloqueo titulo="Ocultamos un número de teléfono.">Por tu seguridad, habla y paga solo dentro de Clover.</AvisoBloqueo>
          <Burbuja tipo="asistente" hora="10:45">
            Te quedan 360 boletos por elegir. El sorteo es el 15/01/2027 con la Lotería de Medellín.
            <TarjetaRifa titulo={RIFA.titulo} precio={RIFA.precio} fechaSorteo={RIFA.fecha} boletos={RIFA.boletos} onPress={() => undefined} />
          </Burbuja>
        </Chat>
        <Chips sugerencias contentContainerStyle={{ paddingHorizontal: espacio[4] }}>
          <Chip>¿Cuándo es el sorteo?</Chip>
          <Chip>Ver garantías</Chip>
        </Chips>
        <Redactar valor={mensaje} alCambiar={setMensaje} alEnviar={() => setMensaje("")} alAdjuntar={() => undefined} />
      </View>
    </Seccion>
  );
}

export function Perfiles() {
  const [siguiendo, setSiguiendo] = useState(true);
  return (
    <Seccion titulo="Perfil" detalle="La insignia la pone el sistema. Rifadores con esquina ganadora; personas redondas. Cifras completas, sin abreviar.">
      <Estado nombre="Rifador">
        <Perfil
          nombre={RIFA.rifador}
          verificado="Rifador verificado"
          usuario="@motosdelvalle · Cali"
          rifador
          cifras={[
            { valor: "12", etiqueta: "Rifas realizadas" },
            { valor: "12", etiqueta: "Premios entregados" },
            { valor: "3.480", etiqueta: "Seguidores" },
          ]}
          acciones={
            <>
              <Boton icono="seguir" style={{ flex: 1 }}>
                Seguir
              </Boton>
              <Boton variante="secundario" icono="mensajes" style={{ flex: 1 }}>
                Escribirle
              </Boton>
            </>
          }
        />
      </Estado>
      <Estado nombre="Compradora">
        <Perfil nombre={RIFA.compradora} usuario={RIFA.usuario} detalle="Sigue 8 rifadores. Prefiere tecnología y motos." />
      </Estado>
      <Estado nombre="Fila de lista">
        <Perfil
          variante="fila"
          nombre={RIFA.rifador}
          verificado
          rifador
          acciones={
            <Boton variante="secundario" onPress={() => setSiguiendo((s) => !s)}>
              {siguiendo ? "Siguiendo" : "Seguir"}
            </Boton>
          }
        />
      </Estado>
      <Estado nombre="Avatares · 32, 40, 48, 64 y 72">
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
          <Avatar nombre={RIFA.compradora} tamano={32} />
          <Avatar nombre={RIFA.compradora} />
          <Avatar nombre={RIFA.rifador} tamano={48} rifador />
          <Avatar nombre={RIFA.rifador} tamano={64} rifador />
          <Avatar nombre={RIFA.compradora} tamano={72} />
        </View>
      </Estado>
    </Seccion>
  );
}

export function Estados() {
  return (
    <Seccion titulo="Estados" detalle="Vacío, cargando y error. El símbolo gira 12° en 600 ms y vuelve; con «reducir movimiento» solo aparece. El error no usa rojo.">
      <EstadoVacio
        icono="boleto"
        titulo="Aún no tienes boletos"
        detalle="Cuando compres, tus boletos aparecen aquí con la fecha del sorteo."
        accion={<Boton>Ver rifas</Boton>}
      />
      <Cargando texto="Cargando rifas" />
      <Estado nombre="Esqueleto">
        <View style={{ gap: espacio[4] }}>
          <Esqueleto forma="tarjeta" />
          <Esqueleto forma="linea" ancho="60%" />
          <Esqueleto forma="bloque" alto={64} />
        </View>
      </Estado>
      <EstadoError
        titulo="No pudimos cargar la rifa"
        detalle="Revisa tu conexión e intenta de nuevo. Tus boletos y tu reserva siguen guardados."
        accion={<Boton>Intentar de nuevo</Boton>}
        codigo="Código: RED-408"
      />
      <Estado nombre="Carga en negativo · entrada">
        <Negativo style={{ height: 320, alignItems: "center", justifyContent: "center", borderRadius: 24 }}>
          <Cargando tamano={96} />
          <Texto nivel="rotulo" style={{ position: "absolute", bottom: 24 }}>
            Juega con responsabilidad · +18
          </Texto>
        </Negativo>
      </Estado>
    </Seccion>
  );
}

export function Avisos() {
  const [hoja, setHoja] = useState(false);
  const [dialogo, setDialogo] = useState(false);
  const [notificar, setNotificar] = useState(true);
  return (
    <Seccion titulo="Avisos, capas y listas" detalle="La banda de ensayo va arriba de todo. Toda pantalla donde se compra lleva la línea de juego responsable.">
      <Estado nombre="Banda de ensayo">
        <BandaEnsayo>Ninguna compra es real. Los pagos son de prueba.</BandaEnsayo>
      </Estado>
      <Estado nombre="Juego responsable">
        <LineaResponsable />
        <Negativo style={{ padding: espacio[3] }}>
          <LineaResponsable />
        </Negativo>
      </Estado>
      <Estado nombre="Avisos">
        <View style={{ gap: espacio[3] }}>
          <Aviso icono="reloj">Tu reserva vence en 09:42. Después, los números quedan libres.</Aviso>
          <Cuenta icono="reloj" etiqueta="Faltan 9 minutos y 42 segundos">
            09:42
          </Cuenta>
          <Aviso tono="exito" titulo="Pago aprobado.">
            Tu boleto N.º 0427 ya está a tu nombre.
          </Aviso>
          <Aviso tono="alerta" titulo="El premio vale menos del 40 %.">
            Con 1.000 boletos a ${"\u00a0"}80.000 el premio debe valer al menos ${"\u00a0"}32.000.000.
          </Aviso>
          <Aviso tono="tinta">Te quedan 1 de 2 rifas este mes.</Aviso>
          {notificar ? (
            <Notificacion alCerrar={() => setNotificar(false)}>Enlace copiado</Notificacion>
          ) : (
            <Boton variante="texto" onPress={() => setNotificar(true)}>
              Mostrar la notificación
            </Boton>
          )}
        </View>
      </Estado>
      <Estado nombre="Resumen de compra">
        <Resumen
          filas={[
            { etiqueta: "Números", valor: "0427 · 0428" },
            { etiqueta: "2 boletos × $ 80.000", valor: "$ 160.000" },
            { etiqueta: "Costo de la pasarela", valor: "$ 0" },
          ]}
          total={{ etiqueta: "Total", valor: "$ 160.000" }}
        />
      </Estado>
      <Estado nombre="Hoja inferior y diálogo">
        <View style={{ gap: espacio[3] }}>
          <Boton variante="compra" onPress={() => setHoja(true)}>
            Abrir la hoja de compra
          </Boton>
          <Boton variante="secundario" onPress={() => setDialogo(true)}>
            Abrir un diálogo
          </Boton>
        </View>
        <HojaInferior
          abierta={hoja}
          alCerrar={() => setHoja(false)}
          titulo="Confirma tu compra"
          extra={<Cuenta icono="reloj">09:42</Cuenta>}
          acciones={
            <>
              <Boton variante="compra" bloque dato="$ 160.000" onPress={() => setHoja(false)}>
                Pagar
              </Boton>
              <LineaResponsable />
            </>
          }
        >
          <Resumen
            filas={[
              { etiqueta: "Números", valor: "0427 · 0428" },
              { etiqueta: "2 boletos × $ 80.000", valor: "$ 160.000" },
              { etiqueta: "Costo de la pasarela", valor: "$ 0" },
            ]}
            total={{ etiqueta: "Total", valor: "$ 160.000" }}
          />
        </HojaInferior>
        <Dialogo
          abierto={dialogo}
          alCerrar={() => setDialogo(false)}
          titulo="¿Liberar tus números?"
          descripcion="Los números 0427 y 0428 quedan libres para otras personas."
          acciones={
            <>
              <Boton bloque onPress={() => setDialogo(false)}>
                Liberar números
              </Boton>
              <Boton variante="texto" bloque onPress={() => setDialogo(false)}>
                Seguir con la compra
              </Boton>
            </>
          }
        />
      </Estado>
      <Estado nombre="Lista">
        <Lista sinLineaFinal>
          <ElementoLista icono="perfil" titulo="Datos personales" detalle="Laura Restrepo · laura.r" onPress={() => undefined} />
          <ElementoLista icono="notificaciones" titulo="Notificaciones" detalle="Sorteos y mensajes" onPress={() => undefined} />
          <ElementoLista icono="boleto" titulo="Último pago" detalle="2 boletos" dato="$ 160.000" />
          <ElementoLista
            icono="ojo"
            titulo="Perfil público"
            final={<Interruptor etiqueta="Perfil público" etiquetaVisible={false} activo={notificar} alCambiar={setNotificar} />}
          />
          <ElementoLista icono="reportar" titulo="Reclamos" detalle="Ningún caso abierto" onPress={() => undefined} />
        </Lista>
      </Estado>
    </Seccion>
  );
}
