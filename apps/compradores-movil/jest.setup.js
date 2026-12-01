process.env.EXPO_PUBLIC_DATOS = "ejemplo";
process.env.EXPO_PUBLIC_ENTORNO = "ensayo";
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
