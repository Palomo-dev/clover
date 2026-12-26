"use client";
import { useState } from "react";
import {
  Buscador,
  AreaTexto,
  BarraPasos,
  BarraPestanas,
  BotonIcono,
  Cabecera,
  Campo,
  CargaArchivo,
  Casilla,
  CodigoVerificacion,
  Entrada,
  GrupoOpciones,
  Interruptor,
  Negativo,
  Opcion,
  Pasos,
  Selector,
} from "@clover/ui-web";
import { C, Escenario, Item, Nota, Seccion } from "./Seccion";

export function SeccionFormularios() {
  const [nombre, setNombre] = useState("Laura Restrepo");
  const [correo, setCorreo] = useState("");
  const [cedula, setCedula] = useState("1.036.12");
  const [valor, setValor] = useState("32.000.000");
  const [buscar, setBuscar] = useState("");
  const [categoria, setCategoria] = useState("motos");
  const [codigo, setCodigo] = useState("481");
  const [mayor, setMayor] = useState(true);
  const [datos, setDatos] = useState(false);
  const [persona, setPersona] = useState("natural");
  const [avisar, setAvisar] = useState(true);
  const [descripcion, setDescripcion] = useState(
    "Moto Yamaha MT-03 modelo 2027, 0 km, color azul. Incluye SOAT y matrícula.",
  );
  return (
    <Seccion
      id="formularios"
      titulo="Formularios"
      texto="Campos de 56 px, radio 16. El buscador es una píldora con su botón de filtros al lado, igual en todas las apps. El error dice qué pasó y cómo arreglarlo, en rojo funcional y con ícono. El texto de la entrada va a 16 px para que el celular no haga zoom."
      clases={
        <>
          <C>Campo</C> (<C>ayuda</C>, <C>error</C>, <C>deshabilitado</C>) · <C>Entrada</C> (<C>mono</C>, <C>prefijo</C>, <C>sufijo</C>) ·{" "}
          <C>AreaTexto</C> · <C>Selector</C> · <C>CodigoVerificacion</C> · <C>Casilla</C> · <C>GrupoOpciones</C> · <C>Opcion</C> ·{" "}
          <C>Interruptor</C> · <C>CargaArchivo</C>
        </>
      }
    >
      <Escenario tono="blanco">
        <Item movil>
          <div className="cl-pila cl-pila--5">
            <Campo etiqueta="Nombre completo">
              <Entrada valor={nombre} alCambiar={setNombre} autoComplete="name" />
            </Campo>
            <Campo etiqueta="Correo o celular" ayuda="Te enviamos un código para entrar.">
              <Entrada valor={correo} alCambiar={setCorreo} placeholder="nombre@correo.com o 300 000 0000" />
            </Campo>
            <Campo etiqueta="Número de cédula" error="Faltan cifras. La cédula tiene entre 8 y 10 números.">
              <Entrada mono tipo="numero" valor={cedula} alCambiar={setCedula} />
            </Campo>
            <Campo etiqueta="Valor del premio">
              <Entrada mono tipo="numero" prefijo="$" sufijo="COP" valor={valor} alCambiar={setValor} />
            </Campo>
            <Campo etiqueta="Lotería" deshabilitado ayuda="No se cambia después de radicar.">
              <Entrada valor="Lotería de Medellín" readOnly />
            </Campo>
          </div>
        </Item>
        <Item movil>
          <div className="cl-pila cl-pila--5">
            <Buscador etiqueta="Buscar rifas o rifadores" valor={buscar} alCambiar={setBuscar} alFiltrar={() => undefined} filtros={2} />
            <Campo etiqueta="Categoría">
              <Selector
                opciones={[
                  { valor: "motos", etiqueta: "Motos" },
                  { valor: "tecnologia", etiqueta: "Tecnología" },
                ]}
                valor={categoria}
                alCambiar={setCategoria}
              />
            </Campo>
            <Campo etiqueta="Código que te enviamos" como="grupo">
              <CodigoVerificacion valor={codigo} alCambiar={setCodigo} />
            </Campo>
            <Casilla marcada={mayor} alCambiar={setMayor}>
              Declaro que soy mayor de 18 años.
            </Casilla>
            <Casilla marcada={datos} alCambiar={setDatos} error={datos ? undefined : "Necesitamos esta autorización para verificarte."}>
              Autorizo el tratamiento de mis datos biométricos.
            </Casilla>
            <GrupoOpciones etiqueta="Tipo de persona">
              <Opcion seleccionada={persona === "natural"} alElegir={() => setPersona("natural")}>
                Persona natural
              </Opcion>
              <Opcion seleccionada={persona === "juridica"} alElegir={() => setPersona("juridica")} descripcion="Con NIT y certificado de existencia">
                Persona jurídica
              </Opcion>
            </GrupoOpciones>
            <Interruptor etiqueta="Avisarme el día del sorteo" activo={avisar} alCambiar={setAvisar} />
          </div>
        </Item>
        <Item movil>
          <div className="cl-pila cl-pila--5">
            <Campo etiqueta="Describe el premio" ayuda="Sin promesas ni frases como «gana seguro».">
              <AreaTexto valor={descripcion} alCambiar={setDescripcion} />
            </Campo>
            <CargaArchivo titulo="Sube la cédula por ambas caras" ayuda="JPG o PDF, máximo 10 MB" alElegir={() => undefined} />
            <CargaArchivo
              titulo="Factura del premio"
              estado="listo"
              icono="factura"
              nombreArchivo="factura_yamaha_mt03.pdf"
              detalleArchivo="1,2 MB · subido 28/11/2026"
              alElegir={() => undefined}
              alEliminar={() => undefined}
            />
            <Nota arriba={0}>Cargando y error (código)</Nota>
            <CargaArchivo titulo="Sube la factura" icono="factura" estado="cargando" alElegir={() => undefined} />
            <CargaArchivo
              titulo="Sube la cédula por ambas caras"
              estado="error"
              error="La foto salió borrosa. Tómala de nuevo con buena luz."
              alElegir={() => undefined}
            />
          </div>
        </Item>
      </Escenario>
    </Seccion>
  );
}

export function SeccionPasos() {
  return (
    <Seccion
      id="pasos"
      titulo="Pasos"
      texto="Línea de tiempo para la revisión de una rifa, la vida de un boleto y la entrega del premio. Barra segmentada para el asistente de creación."
      clases={
        <>
          <C>Pasos</C> · <C>estado=&quot;hecho | actual | observacion | pendiente&quot;</C> · <C>BarraPasos</C>
        </>
      }
    >
      <Escenario>
        <Item nota="Estado de la revisión" movil>
          <Pasos
            pasos={[
              { titulo: "Enviada a revisión", fecha: "28/11/2026 10:42", estado: "hecho" },
              {
                titulo: "Con observaciones",
                fecha: "29/11/2026 16:05",
                detalle: "La factura no muestra el serial del motor. Súbela de nuevo.",
                estado: "observacion",
              },
              { titulo: "Radicada ante el operador", fecha: "En curso", estado: "actual" },
              { titulo: "Autorizada", fecha: "—", estado: "pendiente" },
            ]}
          />
        </Item>
        <Item nota="Barra de pasos · crear rifa" movil>
          <BarraPasos actual={2} total={6} titulo="Números y precio" />
          <Nota arriba={24}>Ganaste · tres pasos</Nota>
          <Pasos
            pasos={[
              { titulo: "Verificar identidad", fecha: "16/01/2027", estado: "hecho" },
              { titulo: "Coordinar la entrega", detalle: "Motos del Valle S.A.S. te propone fecha y lugar.", estado: "actual" },
              { titulo: "Firmar la declaración", estado: "pendiente" },
            ]}
          />
        </Item>
      </Escenario>
    </Seccion>
  );
}

export function SeccionNavegacion() {
  const [compradores, setCompradores] = useState<string>("rifas");
  const [rifadores, setRifadores] = useState<string>("inicio");
  const nada = () => undefined;
  return (
    <Seccion
      id="navegacion"
      titulo="Navegación móvil"
      texto="Cabeceras de 56 px con botones de 48. Barra inferior de cinco pestañas: compradores (Descubrir, Rifas, Boletos, Mensajes, Perfil) y rifadores (Inicio, Mis rifas, Crear, Mensajes, Perfil). La activa es una píldora negra; sobre video, Trébol."
      clases={
        <>
          <C>Cabecera</C> (<C>variante=&quot;logo | titulo | grande&quot;</C>, <C>linea</C>, <C>transparente</C>) · <C>BarraPestanas</C> (
          <C>conjunto</C>, <C>negativo</C>)
        </>
      }
    >
      <Escenario>
        <Item nota="Cabeceras · 390 px">
          <div className="cl-pila" style={{ width: 390 }}>
            <div style={{ border: "1px solid var(--cl-linea)" }}>
              <Cabecera
                variante="logo"
                acciones={
                  <>
                    <BotonIcono icono="buscar" etiqueta="Buscar" />
                    <BotonIcono icono="notificaciones" etiqueta="Notificaciones" />
                  </>
                }
              />
            </div>
            <div style={{ border: "1px solid var(--cl-linea)" }}>
              <Cabecera
                linea
                titulo="Elige tus números"
                subtitulo="Moto Yamaha MT-03 2027"
                alVolver={nada}
                acciones={<BotonIcono icono="compartir" etiqueta="Compartir" />}
              />
            </div>
            <div style={{ border: "1px solid var(--cl-linea)" }}>
              <Cabecera
                variante="grande"
                rotulo="Boletos"
                titulo="Tus boletos"
                alVolver={nada}
                acciones={<BotonIcono icono="mas-opciones" etiqueta="Más opciones" />}
              />
            </div>
            <Negativo>
              <Cabecera
                titulo="Boleto N.º 0427"
                alVolver={nada}
                iconoVolver="cerrar"
                acciones={<BotonIcono icono="descargar" etiqueta="Descargar" />}
              />
            </Negativo>
          </div>
        </Item>
        <Item nota="Barra inferior · compradores">
          <div style={{ width: 390, border: "1px solid var(--cl-linea)", background: "#fff" }}>
            <BarraPestanas
              conjunto="compradores"
              activa={compradores as "rifas"}
              alCambiar={setCompradores}
              insignias={{ mensajes: 3 }}
            />
          </div>
          <Nota>Rifadores</Nota>
          <div style={{ width: 390, border: "1px solid var(--cl-linea)", background: "#fff" }}>
            <BarraPestanas conjunto="rifadores" activa={rifadores as "inicio"} alCambiar={setRifadores} />
          </div>
          <Nota>En negativo · sobre video</Nota>
          <div style={{ width: 390, padding: "12px 0", background: "#000" }}>
            <BarraPestanas conjunto="compradores" activa="descubrir" negativo alCambiar={nada} />
          </div>
        </Item>
      </Escenario>
    </Seccion>
  );
}
