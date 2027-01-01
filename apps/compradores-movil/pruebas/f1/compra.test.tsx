import { DURACION_RESERVA_MS, ErrorDatos, MAXIMO_NUMEROS, type FormularioCobro, type ResultadoPago } from "@clover/datos-compradores";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable } from "react-native";
import { useApp } from "@/estado/app";
import C4Numeros from "@/pantallas/f1/C4Numeros";
import C5Ingreso from "@/pantallas/f1/C5Ingreso";
import C6Pago from "@/pantallas/f1/C6Pago";
import C7Boleto from "@/pantallas/f1/C7Boleto";
import C8Fallo from "@/pantallas/f1/C8Fallo";
import { compra } from "@/pantallas/f1/comun/compra";
import { crearRepoPrueba } from "../utilidades";
import { CARRO, conParametros, limpiar, MOTO, pintar, rutas } from "./ayuda";

jest.mock("expo-router", () => (jest.requireActual("./routerSimulado") as { fabricaRouter: () => unknown }).fabricaRouter());
jest.mock("react-native-view-shot", () => ({ captureRef: jest.fn(async () => "file:///boleto.png") }));
jest.mock("@/permisos/permisos", () => ({
  usePermiso: () => ({ estado: "concedido", solicitar: jest.fn(async () => "concedido"), refrescar: jest.fn() }),
  PermisoNegado: () => null,
  obtenerUbicacion: jest.fn(async () => null),
  abrirAjustesTelefono: jest.fn(),
}));

/** Abre C5 cuando la app ya leyó la sesión, como al tocar «Reservar». */
function Retomar() {
  const { sesion, porTerminar } = useApp();
  const [abierta, setAbierta] = useState(false);
  if (abierta) return <C5Ingreso />;
  return porTerminar && !sesion ? <Pressable accessibilityLabel="por terminar" onPress={() => setAbierta(true)} /> : null;
}

beforeEach(limpiar);

const disponibles = () => screen.getAllByRole("button", { name: /, disponible$/ });

describe("C4 · Selector de números", () => {
  it("lo que reservaste sin pagar no se dice tuyo: se dice que falta pagarlo y lleva al pago", async () => {
    const repo = crearRepoPrueba();
    const [libre] = (await repo.numeros(MOTO, { desde: 0, hasta: 99 })).filter((n) => n.estado === "disponible");
    const numero = libre?.numero ?? "";
    const reserva = await repo.reservar(MOTO, [numero]);
    conParametros({ rifaId: MOTO });
    await pintar(<C4Numeros />, { repositorio: repo });
    await fireEvent.press(await screen.findByRole("button", { name: `${numero}, guardado para ti, falta pagarlo` }));
    expect(await screen.findByText(`El ${numero} está guardado para ti. Falta pagarlo.`)).toBeTruthy();
    await fireEvent.press(screen.getByText("Ir a pagar"));
    expect(router.push).toHaveBeenCalledWith(`/compra/${reserva.id}`);
  });

  it("rifa de 1.000: tira de rangos y cuadrícula; elegir y reservar lleva al pago", async () => {
    conParametros({ rifaId: MOTO });
    const repo = await pintar(<C4Numeros />);
    expect(await screen.findByText("Elige tus números")).toBeTruthy();
    expect(await screen.findByText("0000–0099")).toBeTruthy();
    expect(screen.getByText("0900–0999")).toBeTruthy();
    expect(await screen.findByTestId("celda-0000")).toBeTruthy();
    expect(screen.getByText("Toca los números que quieras")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Reservar/ })).toBeDisabled();

    const celda = disponibles()[0]!;
    await fireEvent.press(celda);
    expect(screen.getAllByText("$ 80.000").length).toBeGreaterThan(0);
    const espia = jest.spyOn(repo, "reservar");
    await fireEvent.press(screen.getByRole("button", { name: /^Reservar/ }));
    await waitFor(() => expect(rutas.push).toHaveBeenCalledWith(expect.stringMatching(/^\/compra\/reserva-/)));
    expect(espia).toHaveBeenCalledWith(MOTO, [expect.stringMatching(/^\d{4}$/)]);
    expect(screen.getByText("Juega con responsabilidad · +18 · Aplican condiciones")).toBeTruthy();
  });

  it("no deja elegir más del máximo por compra", async () => {
    /* Son 100: la selección guardada llega llena y se toca uno más. */
    const repo = crearRepoPrueba();
    compra.guardarSeleccion(MOTO, await repo.alAzar(MOTO, MAXIMO_NUMEROS));
    conParametros({ rifaId: MOTO });
    await pintar(<C4Numeros />, { repositorio: repo });
    await screen.findByRole("button", { name: new RegExp(`^Reservar ${MAXIMO_NUMEROS} números`) });
    await fireEvent.press(disponibles()[0]!);
    expect(screen.getByRole("button", { name: new RegExp(`^Reservar ${MAXIMO_NUMEROS} números`) })).toBeTruthy();
    expect(screen.getByText(`Puedes elegir hasta ${MAXIMO_NUMEROS} números por compra.`)).toBeTruthy();
  });

  it("si la rifa pide un mínimo de boletos o no se vende donde está la persona, dice la razón", async () => {
    const repo = crearRepoPrueba();
    jest.spyOn(repo, "reservar").mockRejectedValue(new ErrorDatos("compra_minima", "En esta rifa la compra mínima es de 5 boletos."));
    conParametros({ rifaId: MOTO });
    await pintar(<C4Numeros />, { repositorio: repo });
    await screen.findByTestId("celda-0000");
    await fireEvent.press(disponibles()[0]!);
    await fireEvent.press(screen.getByRole("button", { name: /^Reservar/ }));
    expect(await screen.findByText("En esta rifa la compra mínima es de 5 boletos.")).toBeTruthy();
  });

  it("el buscador avisa si el número está fuera de la rifa", async () => {
    conParametros({ rifaId: MOTO });
    await pintar(<C4Numeros />);
    await screen.findByTestId("celda-0000");
    await fireEvent.changeText(screen.getByLabelText("Busca un número, por ejemplo 0427"), "1500");
    expect(await screen.findByText("Esta rifa va de 0000 a 0999.", {}, { timeout: 3000 })).toBeTruthy();
  });

  it("rifa de 100.000: primero el bloque, luego sus números con cinco cifras", async () => {
    conParametros({ rifaId: CARRO });
    const repo = await pintar(<C4Numeros />);
    const espia = jest.spyOn(repo, "numeros");
    expect(await screen.findByText("Escribe tu número o entra a un bloque.")).toBeTruthy();
    await fireEvent.press(await screen.findByRole("button", { name: /^Bloque 04000 a 04999/ }));
    expect(await screen.findByTestId("celda-04000")).toBeTruthy();
    expect(screen.getByText("04000–04099")).toBeTruthy();
    for (const [, rango] of espia.mock.calls) expect(rango.hasta - rango.desde + 1).toBeLessThanOrEqual(1000);
  });

  it("sin sesión, «Reservar» deja la reserva lista y lleva a /ingreso", async () => {
    conParametros({ rifaId: MOTO });
    await pintar(<C4Numeros />, { repositorio: crearRepoPrueba({ sesionIniciada: false }) });
    await screen.findByTestId("celda-0000");
    await fireEvent.press(disponibles()[0]!);
    await fireEvent.press(screen.getByRole("button", { name: /^Reservar/ }));
    await waitFor(() => expect(rutas.push).toHaveBeenCalledWith("/ingreso"));
    expect(compra.enCurso()?.rifaId).toBe(MOTO);
  });
});

describe("C5 · Registro o ingreso", () => {
  it("cuenta nueva: celular, código y datos; al final reserva y sigue al pago", async () => {
    const repo = crearRepoPrueba({ sesionIniciada: false });
    const [numero] = await repo.alAzar(MOTO, 1);
    compra.setEnCurso({ rifaId: MOTO, numeros: [numero!], vence: new Date(Date.now() + DURACION_RESERVA_MS).toISOString(), reservaId: null });
    await pintar(<C5Ingreso />, { repositorio: repo });

    expect(screen.getByText("¿A dónde te enviamos el código?")).toBeTruthy();
    expect(screen.getByLabelText(new RegExp(`^Guardamos .*${numero!}.* por `))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Enviar código" }));
    expect(await screen.findByText("Escribe un celular de 10 cifras que empiece por 3.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Número de celular"), "311 222 3333");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar código" }));

    expect(await screen.findByText("Escribe el código")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Código de 6 cifras"), "000000");
    expect(await screen.findByText("El código no es correcto. Te quedan 2 intentos.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Código de 6 cifras"), "123456");

    expect(await screen.findByText("¿A nombre de quién?")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Continuar al pago" }));
    expect(await screen.findByText("Escribe tus nombres como aparecen en tu documento.")).toBeTruthy();
    expect(screen.getByText("Para comprar debes ser mayor de 18 años.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Nombres"), "Laura");
    await fireEvent.changeText(screen.getByLabelText("Apellidos"), "Restrepo");
    await fireEvent.changeText(screen.getByLabelText("Número de documento"), "1000004821");
    for (const casilla of screen.getAllByRole("checkbox")) await fireEvent.press(casilla);
    await fireEvent.press(screen.getByRole("button", { name: "Continuar al pago" }));
    await waitFor(() => expect(rutas.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/compra\/reserva-/)));
  });

  it("si cerró la app después del código, vuelve a sus datos y no a un pago que no puede hacer", async () => {
    const repo = crearRepoPrueba({ sesionIniciada: false });
    const aMedias = { id: "u-1", nombre: "", apellido: "", alias: "", ciudad: "", correo: "nueva@ejemplo.com", celular: "", documentoTerminaEn: "", intereses: [], siguiendo: [], mayorDeEdad: false, porCompletar: true as const };
    const original = repo.sesion.bind(repo);
    let primera = true;
    repo.sesion = async () => {
      if (!primera) return original();
      primera = false;
      return aMedias;
    };
    const registrar = jest.spyOn(repo, "registrar");
    await pintar(<Retomar />, { repositorio: repo });
    await fireEvent.press(await screen.findByLabelText("por terminar"));
    expect(await screen.findByText("Crea tu cuenta")).toBeTruthy();
    // Los textos legales se leen antes de aceptar: abrirlos no marca la casilla.
    Object.assign(repo, { modo: "api" });
    const descargar = jest.spyOn(repo, "descargar").mockRejectedValue(new Error("sin red"));
    await fireEvent.press(screen.getByText("Términos y condiciones"));
    await waitFor(() => expect(descargar).toHaveBeenLastCalledWith("/legales/terminos.pdf"));
    await fireEvent.press(screen.getByText("Política de datos"));
    await waitFor(() => expect(descargar).toHaveBeenLastCalledWith("/legales/politica-datos.pdf"));
    for (const casilla of screen.getAllByRole("checkbox")) expect(casilla.props.accessibilityState.checked).toBe(false);
    await fireEvent.changeText(screen.getByLabelText("Nombres"), "Laura");
    await fireEvent.changeText(screen.getByLabelText("Apellidos"), "Restrepo");
    await fireEvent.changeText(screen.getByLabelText("Número de documento"), "1000004821");
    for (const casilla of screen.getAllByRole("checkbox")) await fireEvent.press(casilla);
    await fireEvent.press(screen.getByRole("button", { name: /Crear mi cuenta|Continuar al pago/ }));
    await waitFor(() => expect(registrar).toHaveBeenCalledWith(expect.objectContaining({ contacto: "nueva@ejemplo.com", nombre: "Laura" })));
  });

  it("un nombre con números no pasa, y si el servidor rechaza un dato se marca ese campo", async () => {
    const repo = crearRepoPrueba({ sesionIniciada: false });
    const registrar = jest.spyOn(repo, "registrar").mockRejectedValue(
      new ErrorDatos("desconocido", "Este documento ya tiene una cuenta.", { codigoApi: "DOCUMENTO_YA_REGISTRADO", campos: { documento: "Este documento ya tiene una cuenta." } }),
    );
    await pintar(<C5Ingreso />, { repositorio: repo });
    await fireEvent.changeText(screen.getByLabelText("Número de celular"), "311 222 3333");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar código" }));
    await fireEvent.changeText(await screen.findByLabelText("Código de 6 cifras"), "123456");
    await fireEvent.changeText(await screen.findByLabelText("Nombres"), "Laura 2");
    await fireEvent.changeText(screen.getByLabelText("Apellidos"), "Restrepo");
    await fireEvent.changeText(screen.getByLabelText("Número de documento"), "1000004821");
    for (const casilla of screen.getAllByRole("checkbox")) await fireEvent.press(casilla);
    const crear = () => fireEvent.press(screen.getByRole("button", { name: /Crear mi cuenta|Continuar al pago/ }));
    await crear();
    expect(await screen.findByText("Escribe tus nombres como aparecen en tu documento.")).toBeTruthy();
    expect(registrar).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Nombres"), "Laura");
    await crear();
    expect(await screen.findByText("Este documento ya tiene una cuenta.")).toBeTruthy();
    expect(screen.queryByText(/conexión/)).toBeNull();
  });

  it("si ya pidió muchos códigos dice eso, y no que revise la conexión", async () => {
    const repo = crearRepoPrueba();
    repo.enviarCodigo = () => Promise.reject(new ErrorDatos("demasiadas_consultas", "Hoy ya te enviamos muchos códigos. Usa el último que te llegó o inténtalo mañana."));
    await pintar(<C5Ingreso />, { repositorio: repo });
    await fireEvent.changeText(screen.getByLabelText("Número de celular"), "311 222 3333");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar código" }));
    expect(await screen.findByText("Hoy ya te enviamos muchos códigos. Usa el último que te llegó o inténtalo mañana.")).toBeTruthy();
    expect(screen.queryByText(/Revisa tu conexión/)).toBeNull();
  });

  it("si el proveedor rechaza el SMS dice qué hacer, y no que revise la conexión", async () => {
    const repo = crearRepoPrueba();
    repo.enviarCodigo = () => Promise.reject(new ErrorDatos("codigo_no_enviado", "No pudimos enviar el mensaje a ese celular. Revisa el número o usa tu correo."));
    await pintar(<C5Ingreso />, { repositorio: repo });
    await fireEvent.changeText(screen.getByLabelText("Número de celular"), "311 222 3333");
    await fireEvent.press(screen.getByRole("button", { name: "Enviar código" }));
    expect(await screen.findByText("No pudimos enviar el mensaje a ese celular. Revisa el número o usa tu correo.")).toBeTruthy();
    expect(screen.queryByText(/Revisa tu conexión/)).toBeNull();
  });
});

describe("C6 · Resumen y pago", () => {
  async function conReserva(opciones: Parameters<typeof crearRepoPrueba>[0] = {}) {
    const repo = crearRepoPrueba(opciones);
    const numeros = await repo.alAzar(MOTO, 1);
    const reserva = await repo.reservar(MOTO, numeros);
    conParametros({ reserva: reserva.id });
    return { repo, reserva };
  }

  it("muestra el temporizador, el resumen y paga con la pasarela simulada: aprobado va al boleto", async () => {
    const { repo, reserva } = await conReserva();
    await pintar(<C6Pago />, { repositorio: repo });
    expect(await screen.findByLabelText(/^Tu reserva vence en .*Después, el número queda libre\.$/)).toBeTruthy();
    expect(screen.getByLabelText("Total por 1 boleto: $ 80.000")).toBeTruthy();
    expect(screen.getByText("A nombre de Laura Restrepo · C.C. *4821")).toBeTruthy();
    // Antes de pagar nadie ha ganado: el lector de pantalla no puede decir «número ganador».
    expect(screen.getByLabelText(/^Número \d{4}, reservado para ti$/)).toBeTruthy();
    expect(screen.queryByLabelText(/ganador/)).toBeNull();
    expect(screen.getByText("PSE")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Pagar $ 80.000" }));
    const botones = await screen.findAllByRole("button", { name: "Pagar $ 80.000" });
    await fireEvent.press(botones[botones.length - 1]!);
    await waitFor(() => expect(rutas.replace).toHaveBeenCalledWith(`/compra/${reserva.id}/boleto`));
  });

  it("si se paga en la página de la pasarela, no pide datos: espera el resultado y se puede volver a intentar", async () => {
    const { repo, reserva } = await conReserva();
    const responder: ((r: ResultadoPago) => void)[] = [];
    const pagar = jest.fn(() => new Promise<ResultadoPago>((resolver) => responder.push(resolver)));
    await pintar(<C6Pago />, { repositorio: { ...repo, pagoExterno: async () => true, pagar } });
    await fireEvent.press(await screen.findByRole("button", { name: "Pagar $ 80.000" }));
    expect(await screen.findByText("Estamos confirmando tu pago", {}, { timeout: 4000 })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Volver a intentar" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Pagar $ 80.000" }));
    await waitFor(() => expect(pagar).toHaveBeenCalledTimes(2));
    /* Pagó en la primera página que se abrió. */
    await act(async () => responder.forEach((r) => r({ estado: "aprobado", boletos: [], referencia: "PG-1" })));
    await waitFor(() => expect(rutas.replace).toHaveBeenCalledWith(`/compra/${reserva.id}/boleto`));
    expect(rutas.replace).toHaveBeenCalledTimes(1);
  });

  describe("si la pasarela deja pagar aquí mismo", () => {
    const formulario: FormularioCobro = {
      pasarela: "wompi",
      terminosUrl: "https://ejemplo.test/terminos.pdf",
      datosUrl: "https://ejemplo.test/datos.pdf",
      llavePublica: "pub_test",
      tarjetasUrl: "https://sandbox.wompi.co/v1/tokens/cards",
      bancos: [
        { codigo: "1007", nombre: "BANCOLOMBIA" },
        { codigo: "1001", nombre: "BANCO DE BOGOTÁ" },
      ],
    };
    async function abrir(medio: RegExp | null, pagar: jest.Mock, mas: object = {}) {
      const { repo, reserva } = await conReserva();
      await pintar(<C6Pago />, { repositorio: { ...repo, pagoExterno: async () => true, formularioPago: async () => formulario, pagar, ...mas } });
      await screen.findByRole("button", { name: "Pagar $ 80.000" });
      if (medio) {
        await fireEvent.press(screen.getByRole("button", { name: /Cambiar/ }));
        await fireEvent.press(await screen.findByRole("radio", { name: medio }));
        await fireEvent.press(screen.getByRole("button", { name: /^Usar / }));
      }
      await fireEvent.press(screen.getByRole("button", { name: "Pagar $ 80.000" }));
      await screen.findByText("Formulario de la pasarela de pagos");
      return reserva;
    }
    const pagarEnLaHoja = async () => {
      const botones = screen.getAllByRole("button", { name: "Pagar $ 80.000" });
      await fireEvent.press(botones[botones.length - 1]!);
    };

    it("Daviplata: se escribe el código aquí mismo; dice si no es y deja pedir otro", async () => {
      const pagar = jest.fn(async () => ({ estado: "codigo", referencia: "PG-1" }));
      const entregarCodigoPago = jest.fn().mockRejectedValueOnce(new ErrorDatos("codigo_invalido", "Ese no es. Te queda 1 intento.")).mockResolvedValue({ estado: "aprobado", boletos: [], referencia: "PG-1" });
      const pedirOtroCodigoPago = jest.fn(async () => undefined);
      const reserva = await abrir(/Daviplata/, pagar, { formularioPago: async () => ({ ...formulario, documento: "C.C. *4821" }), entregarCodigoPago, pedirOtroCodigoPago });
      expect(screen.getByText("C.C. *4821")).toBeTruthy();
      await fireEvent.press(screen.getByRole("checkbox"));
      await fireEvent.press(screen.getByRole("button", { name: "Recibir el código" }));
      const casillas = () => screen.getByLabelText("Código de 6 cifras");
      await waitFor(() => expect(casillas()).toBeTruthy());
      await pagarEnLaHoja();
      expect(screen.getByText("Escribe las 6 cifras.")).toBeTruthy();
      await fireEvent.changeText(casillas(), "123456");
      await pagarEnLaHoja();
      expect(await screen.findByText("Ese no es. Te queda 1 intento.")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Pedir otro código" }));
      expect(await screen.findByText("Te enviamos otro código.")).toBeTruthy();
      expect(casillas().props.value).toBe("");
      await fireEvent.changeText(casillas(), "574829");
      await pagarEnLaHoja();
      await waitFor(() => expect(rutas.replace).toHaveBeenCalledWith(`/compra/${reserva.id}/boleto`));
      expect(entregarCodigoPago.mock.calls).toEqual([
        [reserva.id, "123456"],
        [reserva.id, "574829"],
      ]);
    });

    it("PSE: dice lo que falta, busca el banco y paga sin abrir otra página", async () => {
      const pagar = jest.fn(async () => ({ estado: "aprobado", boletos: [], referencia: "PG-1" }));
      const reserva = await abrir(null, pagar);
      expect(screen.getByText("Paga con PSE")).toBeTruthy();
      await pagarEnLaHoja();
      expect(screen.getByText("Elige tu banco.")).toBeTruthy();
      expect(screen.getByText("Acéptalos para pagar.")).toBeTruthy();
      expect(pagar).not.toHaveBeenCalled();
      await fireEvent.changeText(screen.getByPlaceholderText("Busca tu banco"), "bogota");
      expect(screen.queryByRole("button", { name: "BANCOLOMBIA" })).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "BANCO DE BOGOTÁ" }));
      await fireEvent.press(screen.getByRole("checkbox"));
      await pagarEnLaHoja();
      await waitFor(() => expect(rutas.replace).toHaveBeenCalledWith(`/compra/${reserva.id}/boleto`));
      expect(pagar).toHaveBeenCalledWith(reserva.id, "pse", { cobro: { formulario, campos: expect.objectContaining({ banco: "1001", acepta: true }) } });
    });

    it("tarjeta: si la pasarela no acepta el número, se corrige en la misma hoja", async () => {
      const pagar = jest.fn().mockRejectedValueOnce(new ErrorDatos("datos_invalidos", "Revisa los datos de tu tarjeta."));
      await abrir(/Tarjeta/, pagar);
      await fireEvent.changeText(screen.getByLabelText("Número de la tarjeta"), "4242424242424242");
      await fireEvent.changeText(screen.getByLabelText("Vence"), "1239");
      await fireEvent.changeText(screen.getByLabelText("CVV"), "123");
      await fireEvent.changeText(screen.getByLabelText("Nombre como aparece en la tarjeta"), "Laura Prueba");
      await fireEvent.press(screen.getByRole("checkbox"));
      await pagarEnLaHoja();
      expect(await screen.findByText("Revisa los datos de tu tarjeta.")).toBeTruthy();
      expect(screen.getByLabelText("Número de la tarjeta").props.value).toBe("4242 4242 4242 4242");
      expect(rutas.replace).not.toHaveBeenCalled();
    });

    it("Nequi: la espera dice que se aprueba en la otra app y no ofrece repetir el cobro", async () => {
      await abrir(/Nequi/, jest.fn(() => new Promise(() => undefined)));
      await fireEvent.changeText(screen.getByLabelText("Celular Nequi"), "3991111111");
      await fireEvent.press(screen.getByRole("checkbox"));
      await pagarEnLaHoja();
      expect(await screen.findByText("Aprueba el pago en Nequi", {}, { timeout: 4000 })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Volver a intentar" })).toBeNull();
    });
  });

  it("pago rechazado va a C8 con motivo «pago»", async () => {
    const { repo, reserva } = await conReserva({ pagoRechazado: true });
    await pintar(<C6Pago />, { repositorio: repo });
    await fireEvent.press(await screen.findByRole("button", { name: "Pagar $ 80.000" }));
    const botones = await screen.findAllByRole("button", { name: "Pagar $ 80.000" });
    await fireEvent.press(botones[botones.length - 1]!);
    await waitFor(() => expect(rutas.replace).toHaveBeenCalledWith(expect.stringMatching(`^/compra/${reserva.id}/fallo\\?motivo=pago&referencia=.+`)));
  });

  it("con el dato de prueba que rechaza, el pago no pasa; con otro sí", async () => {
    const { repo, reserva } = await conReserva();
    const pagar = jest.spyOn(repo, "pagar");
    await pintar(<C6Pago />, { repositorio: repo });
    await fireEvent.press(await screen.findByRole("button", { name: "Pagar $ 80.000" }));
    await fireEvent.changeText(await screen.findByPlaceholderText("Busca tu banco"), "banco que rechaza");
    const botones = await screen.findAllByRole("button", { name: "Pagar $ 80.000" });
    await fireEvent.press(botones[botones.length - 1]!);
    await waitFor(() => expect(rutas.replace).toHaveBeenCalledWith(expect.stringMatching(`^/compra/${reserva.id}/fallo\\?motivo=pago&referencia=.+`)));
    expect(screen.queryByText(/de prueba|no cobra|tarjeta real/i)).toBeNull();
    /* Lo escrito no sale del formulario: solo el resultado que se pidió. */
    expect(pagar).toHaveBeenCalledWith(reserva.id, "pse", { simularRechazo: true });
  });
});

describe("C6 · si «Tu control» no deja pagar", () => {
  it("dice que no se cobró, suelta los números y no manda a «la reserva venció»", async () => {
    const repo = crearRepoPrueba();
    const reserva = await repo.reservar(MOTO, await repo.alAzar(MOTO, 1));
    conParametros({ reserva: reserva.id });
    jest.spyOn(repo, "pagar").mockRejectedValue(
      new ErrorDatos("limite_de_gasto", "Elegiste 1 boleto: $ 80.000. Esta semana te quedan $ 40.000 de tu límite.", { detalles: { titulo: "Esta compra pasa tu límite", periodo: "semana", limite: 200_000, lleva: 160_000, queda: 40_000, alcanzan: 0, precio: 80_000, moneda: "COP", renueva_en: "2026-12-28T05:00:00Z" } }),
    );
    const soltar = jest.spyOn(repo, "liberarReserva");
    await pintar(<C6Pago />, { repositorio: repo });
    await fireEvent.press(await screen.findByRole("button", { name: "Pagar $ 80.000" }));
    const botones = await screen.findAllByRole("button", { name: "Pagar $ 80.000" });
    await fireEvent.press(botones[botones.length - 1]!);
    expect(await screen.findByText(/No se cobró nada\./)).toBeTruthy();
    expect(soltar).toHaveBeenCalledWith(reserva.id);
    expect(rutas.replace).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Volver a la rifa" })).toBeTruthy();
  });
});

describe("C7 · Boleto", () => {
  it("muestra el boleto con su número y código, y «Ver mis boletos» va a Boletos", async () => {
    const repo = crearRepoPrueba();
    const numeros = await repo.alAzar(MOTO, 1);
    const reserva = await repo.reservar(MOTO, numeros);
    await repo.pagar(reserva.id, "pse");
    conParametros({ reserva: reserva.id });
    await pintar(<C7Boleto />, { repositorio: repo });
    expect(await screen.findByText("Ya estás jugando")).toBeTruthy();
    expect(screen.getByText(numeros[0]!)).toBeTruthy();
    expect(screen.getByText(/^CLV-/)).toBeTruthy();
    expect(screen.getByText(/^Pagaste \$/)).toBeTruthy();
    expect(screen.queryByText(/ensayo/i)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Ver mis boletos" }));
    expect(rutas.dismissAll).toHaveBeenCalled();
    expect(rutas.navigate).toHaveBeenCalledWith("/boletos");
  });
});

describe("C8 · Pago fallido o reserva vencida", () => {
  it("pago rechazado con la reserva viva: los números siguen reservados e «Intentar de nuevo» vuelve al pago", async () => {
    const repo = crearRepoPrueba({ pagoRechazado: true });
    const reserva = await repo.reservar(MOTO, await repo.alAzar(MOTO, 1));
    await repo.pagar(reserva.id, "pse");
    const soltar = jest.spyOn(repo, "liberarReserva");
    conParametros({ reserva: reserva.id, motivo: "pago" });
    await pintar(<C8Fallo />, { repositorio: repo });
    expect(await screen.findByText("Reservado para ti")).toBeTruthy();
    expect(screen.getByText("La pasarela lo rechazó. No se hizo ningún cobro. Tu número sigue reservado mientras se acaba el tiempo.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Intentar de nuevo" }));
    expect(rutas.replace).toHaveBeenCalledWith(`/compra/${reserva.id}`);
    expect(soltar).not.toHaveBeenCalled();
  });

  it("pago fallido con la reserva ya cancelada: «Volver a elegir» propone los números de nuevo", async () => {
    const repo = crearRepoPrueba({ pagoRechazado: true });
    const numeros = await repo.alAzar(MOTO, 1);
    const reserva = await repo.reservar(MOTO, numeros);
    await repo.liberarReserva(reserva.id);
    conParametros({ reserva: reserva.id, motivo: "pago" });
    await pintar(<C8Fallo />, { repositorio: repo });
    expect(screen.getByText("El pago no pasó")).toBeTruthy();
    expect(screen.getByText("La pasarela lo rechazó. No se hizo ningún cobro.")).toBeTruthy();
    expect(await screen.findByText("Disponible")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Volver a elegir" }));
    expect(rutas.replace).toHaveBeenCalledWith(`/numeros/${MOTO}?numeros=${numeros[0]!}`);
  });

  it("reserva vencida: dice que pasaron los 10 minutos, sin botón de reclamo", async () => {
    const repo = crearRepoPrueba();
    compra.setEnCurso({ rifaId: MOTO, numeros: ["0428"], vence: new Date().toISOString(), reservaId: null });
    conParametros({ reserva: "pendiente", motivo: "vencida" });
    await pintar(<C8Fallo />, { repositorio: repo });
    expect(screen.getByText("Se acabó el tiempo")).toBeTruthy();
    expect(await screen.findByText("0428")).toBeTruthy();
    expect(screen.queryByText("¿Ves un cobro en tu cuenta? Abre un reclamo")).toBeNull();
  });
});
