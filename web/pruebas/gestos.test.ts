/** Dedos de mentira sobre un lienzo de mentira. Las posiciones van en píxeles del mapa. */
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import type { Punto } from "../../motor/src/tipos.ts";
import { aMundo, aPantalla, correr, type Camara } from "../src/mapa/camara.ts";
import { oirGestos, type Agarrada, type Punta } from "../src/mapa/gestos.ts";
import type { Pintor } from "../src/mapa/pintor.ts";

const VISTA = { ancho: 400, alto: 300 };
const INICIO: Camara = { x: 12000, y: 9000, escala: 0.1 };
/** Dónde está el mapa en la ventana. */
const ESQUINA = { left: 10, top: 100 };

class Lienzo extends EventTarget {
  style = { cursor: "" };
  getBoundingClientRect = () => ESQUINA;
  setPointerCapture(): void {}
}

let dejarDeOir: () => void;
afterEach(() => dejarDeOir());

function preparar(tip: Agarrada | null = null) {
  const lienzo = new Lienzo();
  const pintor = {
    camara: INICIO,
    vista: VISTA,
    mover: (camara: Camara) => void (pintor.camara = camara),
    acercarAlCentro: (veces: number) => void (pintor.camara = { ...pintor.camara, escala: pintor.camara.escala * veces }),
    soltar: () => {},
  };
  const toques: Punto[] = [];
  const arrastres: { punta: Punta; en: Punto; termino: boolean }[] = [];
  let movidas = 0;
  dejarDeOir = oirGestos(lienzo as unknown as HTMLCanvasElement, pintor as unknown as Pintor, {
    tocar(donde, en) {
      assert.deepEqual(redondo(aPantalla(pintor.camara, VISTA, donde)), redondo(en), "el lugar del mapa es el que se tocó");
      toques.push(redondo(en));
    },
    puntaEn: (en) => (tip && Math.hypot(tip.en.x - en.x, tip.en.y - en.y) < 24 ? tip : null),
    arrastrar: (punta, donde, termino) => arrastres.push({ punta, en: redondo(aPantalla(pintor.camara, VISTA, donde)), termino }),
    mover: () => movidas++,
  });
  const mandar = (tipo: string, datos: object) => {
    const evento = Object.assign(new Event(tipo, { cancelable: true }), datos);
    lienzo.dispatchEvent(evento);
    return evento.defaultPrevented;
  };
  const dedo = (tipo: "down" | "move" | "up" | "cancel", x: number, y: number, pointerId = 1) =>
    mandar(`pointer${tipo}`, { pointerId, button: 0, clientX: x + ESQUINA.left, clientY: y + ESQUINA.top });
  return { pintor, toques, arrastres, dedo, mandar, movidas: () => movidas };
}

const redondo = ({ x, y }: Punto): Punto => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
/** Qué lugar de la ciudad se veía ahí al empezar. */
const debajo = (x: number, y: number) => aMundo(INICIO, VISTA, { x, y });

describe("los dedos en el mapa", () => {
  it("un toque con el dedo tembloroso sigue siendo un toque", () => {
    const { dedo, toques, movidas } = preparar();
    dedo("down", 100, 50);
    dedo("move", 105, 53);
    dedo("up", 105, 53);
    assert.deepEqual(toques, [{ x: 105, y: 53 }]);
    assert.equal(movidas(), 0);
  });

  it("al arrastrar, lo que está debajo del dedo lo sigue", () => {
    const { dedo, toques, pintor } = preparar();
    const lugar = debajo(100, 50);
    dedo("down", 100, 50);
    dedo("move", 104, 50);
    dedo("move", 150, 80);
    dedo("move", 210, 60);
    dedo("up", 210, 60);
    assert.deepEqual(redondo(aPantalla(pintor.camara, VISTA, lugar)), { x: 210, y: 60 });
    assert.deepEqual(toques, []);
  });

  it("con dos dedos se acerca, y cada dedo sigue sobre su lugar", () => {
    const { dedo, toques, pintor } = preparar();
    const [uno, otro] = [debajo(100, 100), debajo(200, 120)];
    dedo("down", 100, 100, 1);
    dedo("down", 200, 120, 2);
    dedo("move", 50, 90, 1);
    dedo("move", 250, 130, 2);
    assert.ok(pintor.camara.escala > 1.9 * INICIO.escala);
    assert.deepEqual(redondo(aPantalla(pintor.camara, VISTA, uno)), { x: 50, y: 90 });
    assert.deepEqual(redondo(aPantalla(pintor.camara, VISTA, otro)), { x: 250, y: 130 });
    dedo("up", 50, 90, 1);
    dedo("up", 250, 130, 2);
    assert.deepEqual(toques, [], "soltar un pellizco no es tocar");
  });

  it("una punta agarrada por un costado se corre lo mismo que el dedo, sin saltar hasta él", () => {
    const { dedo, arrastres, pintor } = preparar({ punta: "hasta", en: { x: 200, y: 150 } });
    dedo("down", 190, 135);
    dedo("move", 210, 155);
    dedo("up", 240, 125);
    assert.deepEqual(arrastres, [
      { punta: "hasta", en: { x: 220, y: 170 }, termino: false },
      { punta: "hasta", en: { x: 250, y: 140 }, termino: true },
    ]);
    assert.equal(pintor.camara, INICIO, "el mapa no se mueve");
  });

  it("si baja otro dedo, lo que se arrastraba queda ahí y termina", () => {
    const { dedo, arrastres, toques, pintor } = preparar({ punta: "desde", en: { x: 200, y: 150 } });
    dedo("down", 200, 150, 1);
    dedo("move", 260, 150, 1);
    dedo("down", 300, 250, 2);
    assert.deepEqual(arrastres.at(-1), { punta: "desde", en: { x: 260, y: 150 }, termino: true });
    dedo("move", 320, 280, 2);
    dedo("up", 260, 150, 1);
    dedo("up", 320, 280, 2);
    assert.equal(arrastres.length, 2, "lo que sigue es un pellizco");
    assert.notEqual(pintor.camara, INICIO);
    assert.deepEqual(toques, []);
  });

  it("apoyar dos dedos sin moverlos no es un toque ni mueve una punta", () => {
    const { dedo, toques, arrastres } = preparar({ punta: "desde", en: { x: 200, y: 150 } });
    dedo("down", 200, 150, 1);
    dedo("down", 300, 250, 2);
    dedo("up", 200, 150, 1);
    dedo("up", 300, 250, 2);
    assert.deepEqual([toques, arrastres], [[], []]);
  });

  it("si el sistema corta el gesto sin decir dónde, vale el último lugar", () => {
    const { dedo, arrastres } = preparar({ punta: "hasta", en: { x: 200, y: 150 } });
    dedo("down", 200, 150);
    dedo("move", 260, 170);
    dedo("cancel", -ESQUINA.left, -ESQUINA.top);
    assert.deepEqual(arrastres.at(-1), { punta: "hasta", en: { x: 260, y: 170 }, termino: true });
  });

  it("un gesto cortado antes de moverse no es un toque", () => {
    const { dedo, toques, arrastres } = preparar({ punta: "hasta", en: { x: 200, y: 150 } });
    dedo("down", 200, 150);
    dedo("cancel", 200, 150);
    assert.deepEqual([toques, arrastres], [[], []]);
  });
});

describe("el teclado en el mapa", () => {
  it("las flechas lo mueven y Enter toca el centro", () => {
    const { mandar, toques, pintor } = preparar();
    assert.ok(mandar("keydown", { key: "ArrowRight" }), "la página no se corre");
    assert.deepEqual(redondo(pintor.camara), redondo(correr(INICIO, -70, 0)));
    assert.ok(mandar("keydown", { key: "Enter" }));
    assert.deepEqual(toques, [{ x: VISTA.ancho / 2, y: VISTA.alto / 2 }]);
  });

  it("no se queda con los atajos del navegador ni con las teclas que no usa", () => {
    const { mandar, pintor } = preparar();
    for (const tecla of [{ key: "ArrowLeft", altKey: true }, { key: "+", ctrlKey: true }, { key: "-", metaKey: true }, { key: "Tab" }]) {
      assert.equal(mandar("keydown", tecla), false, JSON.stringify(tecla));
    }
    assert.equal(pintor.camara, INICIO);
  });

  it("deja de oír cuando el mapa se va", () => {
    const { dedo, mandar, toques, pintor } = preparar();
    dejarDeOir();
    dedo("down", 100, 50);
    dedo("up", 100, 50);
    mandar("keydown", { key: "ArrowRight" });
    assert.deepEqual([toques, pintor.camara], [[], INICIO]);
  });
});
