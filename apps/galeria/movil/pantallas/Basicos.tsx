import { useState } from "react";
import { View } from "react-native";
import { espacio } from "@clover/tokens";
import {
  AreaTexto,
  Boton,
  Buscador,
  BotonIcono,
  CajaIcono,
  Campo,
  CargaArchivo,
  Casilla,
  CodigoVerificacion,
  Entrada,
  GrupoOpciones,
  Icono,
  Interruptor,
  Logo,
  Opcion,
  Selector,
  Texto,
} from "@clover/ui-movil";
import { EnNegativo, Estado, Seccion } from "./comun";

export function Tipografia() {
  return (
    <Seccion titulo="Tipografía" detalle="Plus Jakarta Sans para titulares y cifras; Inter para leer. La monoespaciada, solo en huellas técnicas.">
      <Texto nivel="display">Rifa</Texto>
      <Texto nivel="h1">Título 1</Texto>
      <Texto nivel="h2">Título 2</Texto>
      <Texto nivel="h3">Título 3</Texto>
      <Texto>Cuerpo. Tutea, con frases cortas.</Texto>
      <Texto nivel="cuerpo-fuerte">Cuerpo fuerte</Texto>
      <Texto nivel="pie">Pie y etiquetas</Texto>
      <Texto nivel="dato">Dato · $ 80.000 · 15/01/2027 23:00 · N.º 0427</Texto>
      <Texto nivel="h1" mono>
        0427
      </Texto>
      <Texto nivel="rotulo">Rótulo</Texto>
      <Texto tono="verde">Texto verde (#00804A)</Texto>
      <Texto tono="secundario">Texto secundario</Texto>
      <Estado nombre="Logos e íconos">
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4], flexWrap: "wrap" }}>
          <Logo alto={44} />
          <Logo variante="simbolo_positivo_sinfondo" alto={40} />
          <Icono nombre="boleto" />
          <Icono nombre="premio" />
          <Icono nombre="verificado" />
          <CajaIcono icono="cedula" />
          <CajaIcono icono="premio" tono="tinta" />
          <CajaIcono icono="ganador" tono="verde" />
        </View>
      </Estado>
    </Seccion>
  );
}

export function Botones() {
  const [cargando, setCargando] = useState(false);
  return (
    <Seccion titulo="Botones" detalle="Píldora de 56, o de 44 en compacto. La compra en Trébol con texto negro, una por pantalla. Verbo primero, sin exclamaciones.">
      <Estado nombre="Principal">
        <Boton onPress={() => undefined}>Ver la rifa</Boton>
        <Boton compacto>Seguir</Boton>
      </Estado>
      <Estado nombre="Compra">
        <Boton variante="compra">Elegir números</Boton>
      </Estado>
      <Estado nombre="Compra con total">
        <Boton variante="compra" dato="$ 160.000">
          Pagar
        </Boton>
      </Estado>
      <Estado nombre="Secundario">
        <Boton variante="secundario" icono="compartir">
          Compartir
        </Boton>
      </Estado>
      <Estado nombre="De texto">
        <Boton variante="texto">Ver las reglas</Boton>
      </Estado>
      <Estado nombre="Deshabilitado">
        <Boton deshabilitado>Reservar</Boton>
      </Estado>
      <Estado nombre="Cargando (toca para alternar)">
        <Boton cargando={cargando} variante="compra" onPress={() => setCargando(true)}>
          Pagar
        </Boton>
        {cargando ? (
          <Boton variante="texto" onPress={() => setCargando(false)}>
            Detener
          </Boton>
        ) : null}
      </Estado>
      <Estado nombre="Ícono">
        <View style={{ flexDirection: "row", gap: espacio[2] }}>
          <BotonIcono icono="atras" etiqueta="Volver" />
          <BotonIcono icono="guardar" etiqueta="Guardar" variante="relleno" />
          <BotonIcono icono="enviar" etiqueta="Enviar" variante="tinta" />
          <BotonIcono icono="enviar" etiqueta="Enviar mensaje" variante="compra" />
        </View>
      </Estado>
      <Estado nombre="De bloque, apilados">
        <View style={{ gap: espacio[3] }}>
          <Boton variante="compra" bloque>
            Reservar 2 números
          </Boton>
          <Boton variante="texto" bloque>
            Elegir al azar
          </Boton>
        </View>
      </Estado>
      <EnNegativo>
        <Texto nivel="rotulo">En negativo</Texto>
        <Boton>Crear cuenta</Boton>
        <Boton variante="compra">Elegir números</Boton>
        <Boton variante="secundario">Ya tengo cuenta</Boton>
        <Boton variante="texto">Ver requisitos</Boton>
        <Boton deshabilitado>Continuar</Boton>
      </EnNegativo>
    </Seccion>
  );
}

export function Formularios() {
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
  const [desc, setDesc] = useState("Moto Yamaha MT-03 modelo 2027, 0 km, color azul. Incluye SOAT y matrícula.");
  return (
    <Seccion titulo="Formularios" detalle="Campos de 56, blancos, con borde de 1. Al escribir, borde negro de 2. El error dice qué pasó y cómo arreglarlo, en rojo y con ícono.">
      <Campo etiqueta="Nombre completo">
        <Entrada valor={nombre} onChangeText={setNombre} autoComplete="name" />
      </Campo>
      <Campo etiqueta="Correo o celular" ayuda="Te enviamos un código para entrar.">
        <Entrada tipo="correo" valor={correo} onChangeText={setCorreo} marcador="nombre@correo.com o 300 000 0000" />
      </Campo>
      <Campo etiqueta="Número de cédula" error="Faltan cifras. La cédula tiene entre 8 y 10 números.">
        <Entrada tipo="numero" mono valor={cedula} onChangeText={setCedula} />
      </Campo>
      <Campo etiqueta="Valor del premio">
        <Entrada tipo="numero" mono prefijo="$" sufijo="COP" valor={valor} onChangeText={setValor} />
      </Campo>
      <Campo etiqueta="Lotería" ayuda="No se cambia después de radicar.">
        <Entrada valor="Lotería de Medellín" deshabilitado />
      </Campo>
      <Estado nombre="Buscador">
        <Buscador etiqueta="Buscar rifas o rifadores" ayuda="Buscar rifas" valor={buscar} alCambiar={setBuscar} alFiltrar={() => undefined} filtros={2} />
      </Estado>
      <Campo etiqueta="Categoría">
        <Selector
          valor={categoria}
          alCambiar={setCategoria}
          opciones={[
            { valor: "motos", etiqueta: "Motos" },
            { valor: "tecnologia", etiqueta: "Tecnología" },
            { valor: "hogar", etiqueta: "Hogar" },
          ]}
        />
      </Campo>
      <Campo etiqueta="Describe el premio" ayuda="Sin promesas ni frases como «gana seguro».">
        <AreaTexto valor={desc} onChangeText={setDesc} />
      </Campo>
      <Campo etiqueta="Código que te enviamos">
        <CodigoVerificacion valor={codigo} alCambiar={setCodigo} />
      </Campo>
      <View>
        <Casilla marcada={mayor} alCambiar={setMayor}>
          Declaro que soy mayor de 18 años.
        </Casilla>
        <Casilla marcada={datos} alCambiar={setDatos} error={datos ? undefined : "Necesitamos esta autorización para verificarte."}>
          Autorizo el tratamiento de mis datos biométricos.
        </Casilla>
      </View>
      <GrupoOpciones etiqueta="Tipo de persona">
        <Opcion seleccionada={persona === "natural"} alElegir={() => setPersona("natural")}>
          Persona natural
        </Opcion>
        <Opcion seleccionada={persona === "juridica"} alElegir={() => setPersona("juridica")} descripcion="Con NIT y RUT">
          Persona jurídica
        </Opcion>
      </GrupoOpciones>
      <Interruptor etiqueta="Avisarme el día del sorteo" activo={avisar} alCambiar={setAvisar} />
      <Estado nombre="Carga de archivos · vacío">
        <CargaArchivo titulo="Sube la cédula por ambas caras" ayuda="JPG o PDF, máximo 10 MB" icono="cedula" alElegir={() => undefined} />
      </Estado>
      <Estado nombre="Cargando">
        <CargaArchivo titulo="Factura" estado="cargando" nombreArchivo="factura_yamaha_mt03.pdf" alElegir={() => undefined} />
      </Estado>
      <Estado nombre="Listo">
        <CargaArchivo
          titulo="Factura"
          estado="listo"
          icono="factura"
          nombreArchivo="factura_yamaha_mt03.pdf"
          detalleArchivo="1,2 MB · subido 28/11/2026"
          alElegir={() => undefined}
          alEliminar={() => undefined}
        />
      </Estado>
      <Estado nombre="Error">
        <CargaArchivo
          titulo="Sube la póliza"
          ayuda="PDF, máximo 10 MB"
          estado="error"
          icono="poliza"
          error="El archivo pesa 14 MB. Súbelo de máximo 10 MB."
          alElegir={() => undefined}
        />
      </Estado>
    </Seccion>
  );
}
