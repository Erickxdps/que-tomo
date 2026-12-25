import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { acercar, aMundo, aPantalla, cajaDe, correr, encuadrar, limitar, type Camara } from "../src/mapa/camara.ts";

const vista = { ancho: 390, alto: 300 };
const camara: Camara = { x: 12000, y: 9000, escala: 0.08 };
const marco = { lat0: 0, lon0: 0, metrosPorLat: 1, metrosPorLon: 1, ancho: 25000, alto: 21000 };
const cerca = (a: number, b: number, que: string) => assert.ok(Math.abs(a - b) < 1e-6, `${que}: ${a} y ${b}`);

describe("cámara", () => {
  it("va del mundo a la pantalla y vuelve", () => {
    const p = { x: 12345, y: 8765 };
    const vuelta = aMundo(camara, vista, aPantalla(camara, vista, p));
    cerca(vuelta.x, p.x, "x");
    cerca(vuelta.y, p.y, "y");
    assert.ok(aPantalla(camara, vista, { x: 12000, y: 9500 }).y < 150, "el norte va arriba");
  });

  it("al acercar, lo que está bajo el dedo no se mueve", () => {
    const dedo = { x: 60, y: 220 };
    const antes = aMundo(camara, vista, dedo);
    const despues = aMundo(acercar(camara, vista, 2.5, dedo), vista, dedo);
    cerca(antes.x, despues.x, "x");
    cerca(antes.y, despues.y, "y");
  });

  it("al arrastrar, el mapa sigue al dedo", () => {
    const antes = aPantalla(camara, vista, { x: 12000, y: 9000 });
    const despues = aPantalla(correr(camara, 30, -12), vista, { x: 12000, y: 9000 });
    cerca(despues.x - antes.x, 30, "x");
    cerca(despues.y - antes.y, -12, "y");
  });

  it("encuadra dejando libres los márgenes, que no son iguales", () => {
    const margen = { arriba: 46, derecha: 66, abajo: 60, izquierda: 26 };
    const caja = cajaDe([[3000, 4000, 9000, 5000], [6000, 8000]]);
    assert.deepEqual(caja, { oeste: 3000, sur: 4000, este: 9000, norte: 8000 });
    const c = encuadrar(vista, caja, margen);
    const so = aPantalla(c, vista, { x: caja.oeste, y: caja.sur });
    const ne = aPantalla(c, vista, { x: caja.este, y: caja.norte });
    assert.ok(so.x >= margen.izquierda - 1e-6 && ne.x <= vista.ancho - margen.derecha + 1e-6);
    assert.ok(ne.y >= margen.arriba - 1e-6 && so.y <= vista.alto - margen.abajo + 1e-6);
  });

  it("nunca muestra lo que hay más allá del borde, sea ancha o alta la ventana", () => {
    for (const v of [vista, { ancho: 390, alto: 844 }]) {
      for (const c of [{ x: -5000, y: 30000, escala: 0.001 }, { x: 25000, y: 0, escala: 0.2 }, { x: 0, y: 0, escala: 99 }]) {
        const lista = limitar(c, v, marco);
        const arriba = aMundo(lista, v, { x: 0, y: 0 });
        const abajo = aMundo(lista, v, { x: v.ancho, y: v.alto });
        assert.ok(arriba.x >= -1e-6 && arriba.y <= marco.alto + 1e-6);
        assert.ok(abajo.x <= marco.ancho + 1e-6 && abajo.y >= -1e-6);
      }
    }
  });
});
