import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { Avisos, guardarVotos, leerVotos, type BloqueoAvisado, type Conexion } from "../src/bloqueos/avisos.ts";

const bloqueo = (id: number, cambios: Partial<BloqueoAvisado> = {}): BloqueoAvisado => ({
  id, tipo: "bloqueo", lat: -16.5, lon: -68.1, radio: 80, estado: "sin-confirmar", aFavor: 1, enContra: 0, ...cambios,
});

class ConexionDeMentira implements Conexion {
  onerror: (() => void) | null = null;
  readyState = 1;
  cerrada = false;
  #oyen: Record<string, (evento: { data: string }) => void> = {};
  addEventListener(tipo: string, oye: (evento: { data: string }) => void): void {
    this.#oyen[tipo] = oye;
  }
  close(): void {
    this.cerrada = true;
  }
  llega(tipo: string, dato: unknown): void {
    this.#oyen[tipo]({ data: JSON.stringify(dato) });
  }
  cortarse(readyState: number): void {
    this.readyState = readyState;
    this.onerror?.();
  }
}

function preparar() {
  const conexiones: ConexionDeMentira[] = [];
  const avisos = new Avisos("/api", "0".repeat(32), (url) => {
    assert.equal(url, "/api/bloqueos/flujo");
    conexiones.push(new ConexionDeMentira());
    return conexiones.at(-1)!;
  });
  let lista: BloqueoAvisado[] = [];
  const responder = (cuerpo: unknown, status = 200) =>
    mock.method(globalThis, "fetch", async () => new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status }));
  const dejar = avisos.oir((nueva) => (lista = nueva));
  return { avisos, conexiones, dejar, responder, ids: () => lista.map((b) => b.id), lista: () => lista };
}

afterEach(() => mock.reset());

describe("los bloqueos que avisa la gente", () => {
  it("arma la lista con la foto y la va cambiando", () => {
    const { conexiones: [conexion], ids, lista } = preparar();
    conexion.llega("foto", { bloqueos: [bloqueo(1), bloqueo(2)] });
    conexion.llega("cambio", bloqueo(3));
    conexion.llega("cambio", bloqueo(1, { estado: "confirmado", aFavor: 2 }));
    conexion.llega("fuera", { id: 2 });
    assert.deepEqual(ids(), [1, 3]);
    assert.equal(lista()[0].estado, "confirmado");
  });

  it("al reconectarse, la foto nueva reemplaza a la vieja", () => {
    const { conexiones: [conexion], ids } = preparar();
    conexion.llega("foto", { bloqueos: [bloqueo(1)] });
    conexion.llega("foto", { bloqueos: [bloqueo(7)] });
    assert.deepEqual(ids(), [7]);
  });

  it("si el servidor la rechaza vuelve a intentar; si solo se cortó, deja que insista el navegador", () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const { conexiones, dejar } = preparar();
    conexiones[0].cortarse(0);
    mock.timers.tick(60_000);
    assert.equal(conexiones.length, 1);
    conexiones[0].cortarse(2);
    mock.timers.tick(20_000);
    assert.equal(conexiones.length, 2);
    conexiones[1].cortarse(2);
    dejar();
    mock.timers.tick(60_000);
    assert.equal(conexiones.length, 2, "después de dejar de oír no se conecta más");
    assert.ok(conexiones[1].cerrada);
  });

  it("manda el voto con el número del celular y muestra lo que responde el servidor", async () => {
    const { avisos, responder } = preparar();
    const pedido = responder(bloqueo(5));
    await avisos.votar(5, false);
    const [url, opciones] = pedido.mock.calls[0].arguments as unknown as [string, RequestInit];
    assert.equal(url, "/api/bloqueos/5/votos");
    assert.equal(opciones.body, '{"sigue":false}');
    assert.equal((opciones.headers as Record<string, string>)["x-celular"], "0".repeat(32));

    responder({ error: { codigo: "limite", mensaje: "Ya avisaste cinco en esta hora." } }, 429);
    await assert.rejects(avisos.avisar("marcha", { lat: 1, lon: 2 }), /Ya avisaste cinco/);
    responder("<html>", 502);
    await assert.rejects(avisos.avisar("marcha", { lat: 1, lon: 2 }), /no respondió bien/);
  });

  it("sin señal lo dice con palabras, y no espera para siempre", async () => {
    const { avisos } = preparar();
    const pedido = mock.method(globalThis, "fetch", async () => Promise.reject(new TypeError("Failed to fetch")));
    await assert.rejects(avisos.votar(5, true), /Revisa tu señal/);
    const [, opciones] = pedido.mock.calls[0].arguments as unknown as [string, RequestInit];
    assert.ok(opciones.signal instanceof AbortSignal);
  });

  it("quien avisa lo ve al momento, sin esperar a la otra conexión", async () => {
    const { avisos, responder, ids } = preparar();
    responder(bloqueo(9), 201);
    assert.equal((await avisos.avisar("marcha", { lat: 1, lon: 2 })).id, 9);
    assert.deepEqual(ids(), [9]);
    responder(bloqueo(9, { estado: "levantado", enContra: 1 }));
    await avisos.votar(9, false);
    assert.deepEqual(ids(), [], "un bloqueo levantado sale de la lista");
  });
});

describe("lo que esta persona ya dijo de cada bloqueo", () => {
  const conCajon = (cajon: Partial<Storage>) => Object.defineProperty(globalThis, "localStorage", { value: cajon, configurable: true });
  const guardado = new Map<string, string>();
  const cajon = { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) };

  it("se recuerda al recargar, y de los viejos se olvida", () => {
    conCajon(cajon);
    assert.equal(leerVotos().size, 0);
    guardarVotos(new Map([[7, true], [8, false]]));
    assert.deepEqual([...leerVotos()], [[7, true], [8, false]]);
    guardarVotos(new Map(Array.from({ length: 200 }, (_, id) => [id, true])));
    const quedan = [...leerVotos().keys()];
    assert.ok(quedan.length < 100 && quedan.at(-1) === 199);
  });

  it("si está roto o el navegador no deja guardar, se empieza de cero", () => {
    for (const roto of ["{", "5", "null"]) {
      conCajon({ ...cajon, getItem: () => roto });
      assert.equal(leerVotos().size, 0, roto);
    }
    const noDeja = () => {
      throw new Error("prohibido");
    };
    conCajon({ getItem: noDeja, setItem: noDeja });
    assert.equal(leerVotos().size, 0);
    guardarVotos(new Map([[1, true]]));
  });
});
