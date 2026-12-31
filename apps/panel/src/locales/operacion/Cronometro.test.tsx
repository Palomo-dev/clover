// @vitest-environment jsdom
/** El reloj de la cabina: con una cifra nueva empieza de cero, sin arrastrar lo que ya había corrido. */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { Cronometro } from "./Cronometro";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("al pasar de lo que falta a lo que lleva, no suma lo que corrió antes", () => {
  const { rerender } = render(<Cronometro segundos={60} sentido="baja" />);
  act(() => void vi.advanceTimersByTime(40_000));
  expect(screen.getByRole("timer").textContent).toBe("00:00:20");
  rerender(<Cronometro segundos={3} sentido="sube" />);
  expect(screen.getByRole("timer").textContent).toBe("00:00:03");
  act(() => void vi.advanceTimersByTime(2_000));
  expect(screen.getByRole("timer").textContent).toBe("00:00:05");
});
