import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ajustar, ANCHA, ANGOSTA, INTERLINEA, type Medir } from "../src/letrero/ajustar.ts";

/** Una letra de mentira: cuánto mide cada signo a 100 px. Como en la de verdad, no crece parejo con el estiramiento. */
const SIGNO = { 62: 37, 100: 60, 125: 86 };
const medir: Medir = (texto, estirada) => texto.length * SIGNO[estirada];
const anchoDe = (texto: string, estirada: number, letra: number) => {
  const signo = estirada <= 100 ? 37 + ((estirada - 62) / 38) * 23 : 60 + ((estirada - 100) / 25) * 26;
  return (texto.length * signo * letra) / 100;
};

describe("ajustar el texto al letrero", () => {
  it("nunca se sale, ni a lo ancho ni a lo alto", () => {
    for (const texto of ["CEJA", "SAN MIGUEL", "CIUDADELA EX PARADA 17", "PLAZA ISABEL LA CATÓLICA", "X"]) {
      for (const [ancho, alto] of [[120, 50], [70, 34], [300, 30]]) {
        const { letra, renglones } = ajustar(texto, ancho, alto, medir);
        assert.ok(renglones.length * INTERLINEA * letra <= alto + 0.01, `${texto} es más alto que ${alto}`);
        for (const r of renglones) assert.ok(anchoDe(r.texto, r.estirada, letra) <= ancho * 1.002, `${r.texto} pasa de ${ancho}`);
      }
    }
  });

  it("parte en dos renglones cuando así la letra sale más grande", () => {
    assert.deepEqual(ajustar("VILLA FÁTIMA", 120, 70, medir).renglones.map((r) => r.texto), ["VILLA", "FÁTIMA"]);
    assert.deepEqual(ajustar("VILLA FÁTIMA", 120, 40, medir).renglones.map((r) => r.texto), ["VILLA FÁTIMA"]);
    assert.deepEqual(ajustar("CEJA", 120, 50, medir).renglones.map((r) => r.texto), ["CEJA"]);
  });

  it("no parte si se pide un solo renglón, y no pierde palabras", () => {
    assert.equal(ajustar("INCA LLOJETA NORTE", 90, 50, medir, 1).renglones.length, 1);
    const { renglones } = ajustar("CIUDADELA EX PARADA 17", 90, 60, medir, 3);
    assert.equal(renglones.map((r) => r.texto).join(" "), "CIUDADELA EX PARADA 17");
  });

  it("estira cada renglón hasta el borde, sin pasarse de lo que la letra permite", () => {
    const { letra, renglones } = ajustar("PLAZA VILLARROEL", 120, 50, medir);
    const [corto, largo] = renglones;
    assert.ok(corto.estirada > largo.estirada);
    assert.ok(Math.abs(anchoDe(largo.texto, largo.estirada, letra) - 120) < 1);
    for (const r of renglones) assert.ok(r.estirada >= ANGOSTA && r.estirada <= ANCHA);
  });
});
