import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aGrados } from "../../motor/src/marco.ts";
import { ubicar } from "../src/buscar/ubicacion.ts";
import { ciudadReal, lugar } from "./apoyo.ts";

const { marco } = ciudadReal();
const estando = (lat: number, lon: number, accuracy = 20) => ({
  getCurrentPosition: (da: PositionCallback) => da({ coords: { latitude: lat, longitude: lon, accuracy } } as GeolocationPosition),
});
const fallando = (code: number) => ({
  getCurrentPosition: (_da: PositionCallback, falla?: PositionErrorCallback | null) =>
    falla!({ code, PERMISSION_DENIED: 1 } as GeolocationPositionError),
});

describe("donde estoy", () => {
  it("da el punto del mapa", async () => {
    const ceja = lugar("Ceja");
    const { lat, lon } = aGrados(marco, ceja);
    const { x, y } = await ubicar(marco, estando(lat, lon));
    assert.ok(Math.hypot(x - ceja.x, y - ceja.y) < 1);
  });

  it("si está en otra ciudad lo dice, por cualquiera de los cuatro lados", async () => {
    for (const [lat, lon] of [[-17.39, -68.13], [-16.2, -68.13], [-16.5, -69], [-16.5, -66.16]]) {
      await assert.rejects(ubicar(marco, estando(lat, lon)), /fuera del mapa/);
    }
  });

  it("si el celular no sabe bien dónde está, no muestra una esquina cualquiera", async () => {
    const { lat, lon } = aGrados(marco, lugar("Ceja"));
    await ubicar(marco, estando(lat, lon, 300));
    await assert.rejects(ubicar(marco, estando(lat, lon, 3000)), /3,0 km de error.*márcalo en el mapa/);
  });

  it("distingue si no dio permiso o si no se pudo, y siempre dice qué hacer", async () => {
    await assert.rejects(ubicar(marco, fallando(1)), /permiso.*márcalo en el mapa/);
    for (const code of [2, 3]) await assert.rejects(ubicar(marco, fallando(code)), /No se pudo.*márcalo en el mapa/);
  });
});
