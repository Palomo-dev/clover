// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Aviso } from "./Aviso";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Aviso de éxito", () => {
  it("sale apenas llega, sin recargar, y se va solo a los 6 segundos", () => {
    const { rerender } = render(<Aviso texto={null} />);
    expect(screen.getByRole("status").textContent).toBe("");
    rerender(<Aviso texto="abc1~Listo. Queda en la bitácora." />);
    expect(screen.getByRole("status").textContent).toBe("Listo. Queda en la bitácora.");
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("dos avisos seguidos con el mismo texto salen los dos", () => {
    const { rerender } = render(<Aviso texto="abc1~Guardado." />);
    act(() => vi.advanceTimersByTime(6000));
    rerender(<Aviso texto="abc2~Guardado." />);
    expect(screen.getByRole("status").textContent).toBe("Guardado.");
  });
});
