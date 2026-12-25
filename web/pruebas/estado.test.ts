import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cambiar, consultaDe, guardarEstado, INICIAL, leerEstado, MODOS, type Estado } from "../src/estado.ts";

const ceja = { nombre: "Ceja", x: 1, y: 2 };
const sopocachi = { nombre: "Sopocachi", x: 3, y: 4 };
const viaje: Estado = { ...INICIAL, desde: ceja, hasta: sopocachi, elegido: 2, ejemplo: true };

describe("el estado de la página", () => {
  it("voltear cambia el origen por el destino y vuelve al primer viaje", () => {
    const vuelta = cambiar(viaje, { hace: "voltear" });
    assert.deepEqual([vuelta.desde, vuelta.hasta, vuelta.elegido], [sopocachi, ceja, 0]);
  });

  it("deja de ser un ejemplo cuando la persona pone su lugar", () => {
    assert.equal(cambiar(viaje, { hace: "poner", punta: "hasta", sitio: ceja }).ejemplo, false);
    assert.equal(cambiar(viaje, { hace: "elegir", numero: 1 }).ejemplo, true);
  });

  it("no deja quitar el último transporte", () => {
    let estado = viaje;
    for (const modo of MODOS) estado = cambiar(estado, { hace: "modo", modo, va: false });
    assert.equal(estado.sin.length, MODOS.length - 1);
    estado = cambiar(estado, { hace: "modo", modo: "teleferico", va: true });
    assert.ok(!estado.sin.includes("teleferico"));
  });

  it("pone y quita bloqueos por su número", () => {
    let estado = cambiar(viaje, { hace: "bloquear", sitio: ceja });
    estado = cambiar(estado, { hace: "bloquear", sitio: sopocachi });
    estado = cambiar(estado, { hace: "desbloquear", numero: 0 });
    assert.deepEqual(estado.bloqueos.map((b) => b.nombre), ["Sopocachi"]);
  });

  it("pregunta solo lo necesario", () => {
    assert.equal(consultaDe({ ...viaje, hasta: null }, null, []), null);
    assert.deepEqual(consultaDe(viaje, null, []), { desde: { x: 1, y: 2 }, hasta: { x: 3, y: 4 }, bloqueos: [] });
    const completa = consultaDe({ ...viaje, sin: ["micro"], despacio: true }, { minutos: 480, dia: 0 }, [{ x: 5, y: 6, radio: 90 }]);
    assert.deepEqual(completa?.modos, ["teleferico", "pumakatari", "minibus", "trufi"]);
    assert.ok(completa!.paso! > 1);
    assert.deepEqual(completa?.momento, { minutos: 480, dia: 0 });
    assert.deepEqual(completa?.bloqueos, [{ x: 5, y: 6, radio: 90 }]);
  });

  it("recuerda el viaje, pero no los bloqueos ni la hora", () => {
    const usado: Estado = { ...viaje, ejemplo: false, sin: ["trufi"], despacio: true, salida: { minutos: 1, dia: 1 }, bloqueos: [{ ...ceja, radio: 90 }] };
    const leido = leerEstado(guardarEstado(usado))!;
    assert.deepEqual([leido.desde, leido.hasta, leido.sin, leido.despacio], [ceja, sopocachi, ["trufi"], true]);
    assert.deepEqual([leido.bloqueos, leido.salida, leido.elegido], [[], null, 0]);
  });

  it("ignora lo guardado si está roto o es de otra versión", () => {
    for (const roto of [null, "", "{", "null", "[]", "{}", '{"desde":{"x":"1","y":2,"nombre":"a"},"hasta":null,"sin":[]}', '{"desde":null,"hasta":null}']) {
      assert.equal(leerEstado(roto), null, String(roto));
    }
    const raro = leerEstado(JSON.stringify({ desde: ceja, hasta: ceja, sin: [...MODOS, "avion"], despacio: "sí" }))!;
    assert.equal(raro.sin.length, MODOS.length - 1);
    assert.equal(raro.despacio, false);
  });
});
