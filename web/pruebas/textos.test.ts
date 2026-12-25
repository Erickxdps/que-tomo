import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { altura, bolivianos, conPuntos, cuantos, distancia, duracion, enumerar, hora } from "../src/textos.ts";

describe("textos", () => {
  it("escribe minutos hasta 99 y después horas", () => {
    assert.equal(duracion(0), "1 min");
    assert.equal(duracion(76 * 60), "76 min");
    assert.equal(duracion(99 * 60 + 29), "99 min");
    assert.equal(duracion(99 * 60 + 30), "1 h 40 min");
    assert.equal(duracion(120 * 60), "2 h");
  });

  it("pone los centavos solo cuando hay, con coma", () => {
    assert.equal(bolivianos(300), "Bs 3");
    assert.equal(bolivianos(350), "Bs 3,50");
    assert.equal(bolivianos(80), "Bs 0,80");
    assert.equal(bolivianos(605), "Bs 6,05");
  });

  it("redondea las distancias como las diría una persona", () => {
    assert.equal(distancia(3), "10 m");
    assert.equal(distancia(64), "60 m");
    assert.equal(distancia(347), "350 m");
    assert.equal(distancia(994), "1000 m");
    assert.equal(distancia(995), "1,0 km");
    assert.equal(distancia(1240), "1,2 km");
  });

  it("separa los miles con punto", () => {
    assert.equal(conPuntos(999), "999");
    assert.equal(conPuntos(4077), "4.077");
    assert.equal(conPuntos(1234567), "1.234.567");
    assert.equal(altura(4077), "4.080 m");
  });

  it("da la vuelta a la medianoche", () => {
    assert.equal(hora(8 * 60 + 5), "8:05");
    assert.equal(hora(23 * 60 + 59 + 6), "0:05");
    assert.equal(hora(-10), "23:50");
  });

  it("enumera con «y», o con «e» si lo que sigue suena a i", () => {
    assert.equal(enumerar([]), "");
    assert.equal(enumerar(["212"]), "212");
    assert.equal(enumerar(["212", "217"]), "212 y 217");
    assert.equal(enumerar(["Obrajes", "Calacoto", "Irpavi"]), "Obrajes, Calacoto e Irpavi");
    assert.equal(enumerar(["agua", "hielo"]), "agua y hielo");
  });

  it("concuerda el número", () => {
    assert.equal(cuantos(1, "línea", "líneas"), "1 línea");
    assert.equal(cuantos(1200, "línea", "líneas"), "1.200 líneas");
  });
});
