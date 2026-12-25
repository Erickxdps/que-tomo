import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cambiar, consultaDe, guardarEstado, INICIAL, leerEstado, MODOS, type Estado } from "../src/estado.ts";
import { vistaDe } from "../src/usarVista.ts";

const ceja = { nombre: "Ceja", x: 1, y: 2 };
const sopocachi = { nombre: "Sopocachi", x: 3, y: 4 };
const viaje: Estado = { ...INICIAL, desde: ceja, hasta: sopocachi, elegido: "3 0 5", ejemplo: true };

describe("el estado de la página", () => {
  it("voltear cambia el origen por el destino y vuelve al primer viaje", () => {
    const vuelta = cambiar(viaje, { hace: "voltear" });
    assert.deepEqual([vuelta.desde, vuelta.hasta, vuelta.elegido], [sopocachi, ceja, null]);
  });

  it("marcar un bloqueo o cambiar la hora no saca del viaje que se mira; cambiar una punta, sí", () => {
    const mirado = (accion: Parameters<typeof cambiar>[1]) => cambiar(viaje, accion).elegido;
    assert.equal(mirado({ hace: "bloquear", sitio: ceja }), viaje.elegido);
    assert.equal(mirado({ hace: "salir", salida: { minutos: 600, dia: 0 } }), viaje.elegido);
    assert.equal(mirado({ hace: "elegir", clave: "7 1 2" }), "7 1 2");
    assert.equal(mirado({ hace: "poner", punta: "desde", sitio: sopocachi }), null);
  });

  it("deja de ser un ejemplo cuando la persona pone su lugar", () => {
    assert.equal(cambiar(viaje, { hace: "poner", punta: "hasta", sitio: ceja }).ejemplo, false);
    assert.equal(cambiar(viaje, { hace: "elegir", clave: "7 1 2" }).ejemplo, true);
  });

  it("no deja quitar el último transporte", () => {
    let estado = viaje;
    for (const modo of MODOS) estado = cambiar(estado, { hace: "modo", modo, va: false });
    assert.equal(estado.sin.length, MODOS.length - 1);
    estado = cambiar(estado, { hace: "modo", modo: "teleferico", va: true });
    assert.ok(!estado.sin.includes("teleferico"));
  });

  it("quita el bloqueo que se pidió, aunque mientras tanto se haya quitado otro", () => {
    let estado = viaje;
    for (const sitio of [ceja, sopocachi, { ...ceja, nombre: "Pérez" }]) estado = cambiar(estado, { hace: "bloquear", sitio });
    const [primero, segundo] = estado.bloqueos;
    // Es lo que pasa al avisar uno: se quita recién cuando el servidor responde.
    estado = cambiar(estado, { hace: "desbloquear", bloqueo: primero });
    for (let vez = 0; vez < 2; vez++) estado = cambiar(estado, { hace: "desbloquear", bloqueo: segundo });
    assert.deepEqual(estado.bloqueos.map((b) => b.nombre), ["Pérez"]);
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
    assert.deepEqual([leido.bloqueos, leido.salida, leido.elegido], [[], null, null]);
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

describe("la dirección de la página", () => {
  it("dice qué parte se ve, y lo que no conoce es el viaje", () => {
    for (const vista of ["lineas", "datos", "linea-minibus-212"]) assert.equal(vistaDe(`#${vista}`), vista);
    for (const hash of ["", "#", "#inicio", "#linea-", "#datos2", "#cualquiera"]) assert.equal(vistaDe(hash), "", hash);
  });
});
