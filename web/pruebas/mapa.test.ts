import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Relieve } from "../../motor/src/tipos.ts";
import { luminancia, numeroDe, pintaDe, porLinea } from "../src/lineas/pinta.ts";
import { Rotulos } from "../src/mapa/rotulos.ts";
import { sombrear, type Color } from "../src/mapa/sombras.ts";
import { ciudadReal } from "./apoyo.ts";

const ciudad = ciudadReal();

describe("el relieve", () => {
  const bajo: Color = [100, 100, 100];
  const alto: Color = [200, 200, 200];
  const rampa = (altura: (f: number, c: number) => number): Relieve => ({
    paso: 75, columnas: 9, filas: 9, alturas: Int16Array.from({ length: 81 }, (_, i) => altura(Math.floor(i / 9), i % 9)),
  });
  /** El tono del punto del medio. */
  const medio = (relieve: Relieve) => sombrear(relieve, bajo, alto, 1)[4 * 40];

  it("la ladera que mira al noroeste queda más clara que la que mira al sureste", () => {
    const plano = medio(rampa(() => 3600));
    assert.ok(medio(rampa((f, c) => 3600 + 20 * (c - 4) - 20 * (f - 4))) > plano, "sube hacia el sureste: le da el sol");
    assert.ok(medio(rampa((f, c) => 3600 - 20 * (c - 4) + 20 * (f - 4))) < plano, "sube hacia el noroeste: está en sombra");
  });

  it("la meseta es más clara que el fondo del valle, y lo que se pasa no cambia más", () => {
    assert.ok(medio(rampa(() => 4100)) > medio(rampa(() => 3200)));
    assert.equal(medio(rampa(() => 5200)), medio(rampa(() => 4100)));
  });

  it("la primera fila de la imagen es la del norte", () => {
    const puntos = sombrear(rampa((f) => (f === 8 ? 4100 : 3150)), bajo, alto, 0);
    assert.equal(puntos[0], 200);
    assert.equal(puntos[4 * 80], 100);
    assert.equal(puntos[3], 255);
  });
});

describe("los nombres del mapa", () => {
  it("no se enciman entre sí ni sobre la ruta", () => {
    const rotulos = new Rotulos(ciudad);
    rotulos.empezar();
    assert.ok(rotulos.reservar(100, 100, 60, 17));
    assert.ok(!rotulos.reservar(150, 110, 60, 17));
    assert.ok(rotulos.reservar(100, 140, 60, 17), "abajo hay lugar");
    assert.ok(rotulos.reservar(20, 100, 60, 17), "a la izquierda también");
    assert.ok(rotulos.reservar(180, 100, 60, 17), "y a la derecha");
    rotulos.ocupar(Array.from({ length: 30 }, (_, i) => ({ x: 10 * i, y: 200 })));
    assert.ok(!rotulos.reservar(50, 195, 60, 17));
    rotulos.empezar();
    assert.ok(rotulos.reservar(50, 195, 60, 17));
  });

  it("de lejos salen pocos y conocidos; de cerca, más", () => {
    const rotulos = new Rotulos(ciudad);
    const nombres = (escala: number) => [...rotulos.visibles(escala)].map((r) => r.texto);
    const lejos = nombres(0.02);
    assert.ok(lejos.includes("Ceja") && lejos.length < 40, lejos.join());
    assert.ok(nombres(0.2).length > 3 * lejos.length);
    assert.deepEqual(nombres(0.2).slice(0, lejos.length), lejos);
    assert.deepEqual(nombres(1).filter((n) => /^(plan|uv) /i.test(n)), []);
  });
});

describe("los colores de las líneas", () => {
  const conColor = ciudad.recorridos.filter((r) => r.color);

  it("el número se lee sobre todos los colores, también en letra chica: contraste de 4,5 a 1 o más", () => {
    for (const r of conColor) {
      const { fondo, tinta } = pintaDe(r);
      const [clara, oscura] = tinta === "#fff" ? [1, luminancia(fondo)] : [luminancia(fondo), 0];
      const contraste = (clara + 0.05) / (oscura + 0.05);
      assert.ok(contraste >= 4.5, `${r.nombre}: ${contraste.toFixed(2)}`);
    }
  });

  it("minibuses, micros y trufis van sin color", () => {
    assert.deepEqual(pintaDe({ color: "" }), { fondo: "", tinta: "#000" });
    for (const r of conColor) assert.ok(["teleferico", "pumakatari"].includes(r.modo), r.nombre);
  });

  it("junta la ida con la vuelta y saca el número del nombre", () => {
    const lineas = porLinea(ciudad.recorridos);
    assert.equal([...lineas.values()].flat().length, ciudad.recorridos.length);
    for (const [linea, rs] of lineas) {
      assert.match(linea, /^[A-Za-z0-9-]+$/, "va en la dirección de la página");
      assert.equal(new Set(rs.map((r) => r.modo)).size, 1);
    }
    assert.equal(numeroDe({ nombre: "Minibús 212" }), "212");
    assert.equal(numeroDe({ nombre: "Línea Amarilla" }), "Amarilla");
    assert.equal(numeroDe({ nombre: "PumaKatari Villa Salomé" }), "Villa Salomé");
  });
});
