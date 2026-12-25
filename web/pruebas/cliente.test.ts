import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Motor, Reemplazado, type Obrero } from "../src/motor/cliente.ts";
import type { Abrir, DelObrero, Pregunta } from "../src/motor/mensajes.ts";

/** Un obrero de mentira: guarda lo que le piden y responde cuando se le dice. */
class ObreroDeMentira implements Obrero {
  pedidos: Pregunta[] = [];
  archivo: ArrayBuffer | null = null;
  #oyen: Record<string, (evento: { data: DelObrero }) => void> = {};
  postMessage(mensaje: unknown): void {
    const m = mensaje as Pregunta | Abrir;
    if (m.tipo === "abrir") this.archivo = m.bytes;
    else this.pedidos.push(m);
  }
  addEventListener(tipo: string, oye: (evento: { data: DelObrero }) => void): void {
    this.#oyen[tipo] = oye;
  }
  decir(data: DelObrero): void {
    this.#oyen["message"]({ data });
  }
  romperse(): void {
    this.#oyen["error"]({ data: { tipo: "sin-ciudad", razon: "" } });
  }
}

const conectar = (obrero: Obrero, archivo = Promise.resolve(new ArrayBuffer(3))) => new Motor(obrero, archivo);
const buscar = (motor: Motor, texto: string) => motor.pedir("buscar", texto);

describe("la página y el obrero", () => {
  it("cada respuesta llega a quien la pidió", async () => {
    const obrero = new ObreroDeMentira();
    const motor = conectar(obrero);
    const [lugares, viajes] = [buscar(motor, "ceja"), motor.pedir("viajes", { desde: { x: 0, y: 0 }, hasta: { x: 1, y: 1 } })];
    const [uno, dos] = obrero.pedidos;
    obrero.decir({ tipo: "respuesta", id: dos.id, da: "los viajes" });
    obrero.decir({ tipo: "respuesta", id: uno.id, da: "los lugares" });
    assert.deepEqual([await lugares, await viajes], ["los lugares", "los viajes"]);
  });

  it("atiende uno después de otro", async () => {
    const obrero = new ObreroDeMentira();
    const motor = conectar(obrero);
    for (const texto of ["a", "b", "c"]) {
      const pedido = buscar(motor, texto);
      const { id, pide } = obrero.pedidos.at(-1)!;
      assert.equal(pide, texto);
      obrero.decir({ tipo: "respuesta", id, da: pide });
      assert.equal(await pedido, texto);
    }
  });

  it("si llegan muchos pedidos juntos, atiende el que está en curso y el último", { timeout: 2000 }, async () => {
    const obrero = new ObreroDeMentira();
    const motor = conectar(obrero);
    const pedidos = ["c", "ce", "cej", "ceja"].map((t) => buscar(motor, t));
    const saltados = Promise.all(pedidos.slice(1, 3).map((p) => assert.rejects(p, Reemplazado)));
    assert.deepEqual(obrero.pedidos.map((p) => p.pide), ["c"]);
    obrero.decir({ tipo: "respuesta", id: obrero.pedidos[0].id, da: "primero" });
    assert.deepEqual(obrero.pedidos.map((p) => p.pide), ["c", "ceja"]);
    obrero.decir({ tipo: "respuesta", id: obrero.pedidos[1].id, da: "último" });
    assert.deepEqual([await pedidos[0], await pedidos[3]], ["primero", "último"]);
    await saltados;
    assert.equal(obrero.pedidos.length, 2, "el que esperaba se manda una sola vez");
  });

  it("después de una falla sigue atendiendo", async () => {
    const obrero = new ObreroDeMentira();
    const motor = conectar(obrero);
    const malo = assert.rejects(buscar(motor, "a"), /se rompió/);
    const bueno = buscar(motor, "b");
    obrero.decir({ tipo: "error", id: obrero.pedidos[0].id, razon: "se rompió" });
    await malo;
    obrero.decir({ tipo: "respuesta", id: obrero.pedidos[1].id, da: "bien" });
    assert.equal(await bueno, "bien");
  });

  it("le pasa al obrero el archivo que bajó", async () => {
    const obrero = new ObreroDeMentira();
    conectar(obrero);
    await Promise.resolve();
    assert.equal(obrero.archivo?.byteLength, 3);
  });

  it("avisa si la ciudad no baja, si vino rota y si el obrero no arranca", { timeout: 2000 }, async () => {
    const [uno, dos, tres] = [new ObreroDeMentira(), new ObreroDeMentira(), new ObreroDeMentira()];
    const [sinRed, rota, sinObrero] = [conectar(uno, Promise.reject(new Error("El servidor respondió 404"))), conectar(dos), conectar(tres)];
    dos.decir({ tipo: "sin-ciudad", razon: "No es una ciudad" });
    tres.romperse();
    await assert.rejects(sinRed.ciudad, /404/);
    await assert.rejects(rota.ciudad, /No es una ciudad/);
    await assert.rejects(sinObrero.ciudad, /preparar el mapa/);
  });
});
