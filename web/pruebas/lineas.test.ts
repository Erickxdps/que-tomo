import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { simplificar } from "../../motor/src/buscar.ts";
import { preciosDe } from "../../motor/src/pasajes.ts";
import { buscarLineas, ficharLineas } from "../src/lineas/buscar.ts";
import { cuandoPasa } from "../src/lineas/horario.ts";
import { ciudadReal, viajes } from "./apoyo.ts";

const ciudad = ciudadReal();
const fichas = ficharLineas(ciudad);
const busca = (texto: string) => buscarLineas(fichas, texto).map((f) => f.linea);

describe("buscar una línea", () => {
  it("sin nada escrito están todas", () => {
    for (const nada of ["", "  ", "la"]) assert.equal(busca(nada).length, fichas.length);
  });

  it("por su número salen solo las que empiezan así, aunque otras paren en una calle con ese número", () => {
    assert.deepEqual(busca("212"), ["minibus-212"]);
    assert.ok(busca("21").length > 1);
    for (const f of buscarLineas(fichas, "21")) assert.match(f.recorridos[0].nombre, /\b21/);
  });

  const paraEn = (linea: string, lugar: string) =>
    fichas
      .find((f) => f.linea === linea)!
      .recorridos.flatMap((r) => [r.desde, r.hasta, ...r.por, ...[...r.paradas].map((p) => ciudad.paradas.get(p)!)])
      .some((donde) => ` ${simplificar(donde)}`.includes(` ${lugar}`));

  it("por un lugar donde para, con o sin artículo, mayúsculas o tildes", () => {
    const enLaCeja = busca("Ceja");
    assert.ok(enLaCeja.length > 5);
    assert.deepEqual(busca("la CEJA"), enLaCeja);
    assert.deepEqual(busca("la céja "), enLaCeja);
    assert.deepEqual(enLaCeja, fichas.map((f) => f.linea).filter((linea) => paraEn(linea, "ceja")));
    assert.deepEqual(busca("eja"), [], "se busca por el comienzo de las palabras");
  });

  it("cada línea sale buscando cualquiera de sus paradas", () => {
    for (const { linea, recorridos: [{ paradas }] } of fichas) {
      const parada = ciudad.paradas.get(paradas[paradas.length >> 1])!;
      assert.ok(busca(parada).includes(linea), `${linea} para en ${parada}`);
    }
  });

  it("por el transporte y por el color", () => {
    const de = (modo: string) => fichas.filter((f) => f.recorridos[0].modo === modo).map((f) => f.linea);
    const telefericos = de("teleferico");
    assert.deepEqual(busca("teleférico").filter((l) => telefericos.includes(l)), telefericos);
    for (const otra of busca("teleférico")) assert.ok(telefericos.includes(otra) || paraEn(otra, "teleferico"), otra);
    assert.deepEqual(busca("puma katari"), de("pumakatari"));
    assert.deepEqual(busca("pumakatari"), de("pumakatari"));
    assert.ok(busca("línea roja").includes("teleferico-roja"));
    assert.deepEqual(busca("teleférico de la línea roja"), ["teleferico-roja"]);
  });

  it("si no hay ninguna, no inventa", () => assert.deepEqual(busca("Cochabamba 999"), []));
});

describe("cuándo pasa una línea", () => {
  const [LARGA, CORTA]: [number, number][] = [[390, 1350], [422, 1260]];

  it("junta los días que tienen el mismo horario", () => {
    assert.equal(cuandoPasa([LARGA, LARGA, LARGA, LARGA]), "Pasa todos los días de 6:30 a 22:30.");
    assert.equal(cuandoPasa([LARGA, LARGA, LARGA, CORTA]), "De lunes a domingo pasa de 6:30 a 22:30; los feriados, de 7:00 a 21:00.");
    assert.equal(cuandoPasa([LARGA, LARGA, CORTA, CORTA]), "De lunes a sábado pasa de 6:30 a 22:30; los domingos y feriados, de 7:00 a 21:00.");
    assert.equal(cuandoPasa([LARGA, CORTA, LARGA, CORTA]), "De lunes a viernes y los domingos pasa de 6:30 a 22:30; los sábados y feriados, de 7:00 a 21:00.");
  });

  it("dice qué días no hay", () => {
    assert.equal(cuandoPasa([CORTA, null, null, null]), "De lunes a viernes pasa de 7:00 a 21:00; los sábados, domingos y feriados no pasa.");
    assert.equal(cuandoPasa([null, [1080, 1560], null, null]), "De lunes a viernes y los domingos y feriados no pasa; los sábados, de 18:00 a 2:00.");
    assert.equal(cuandoPasa([null, null, null, null]), "No se sabe a qué hora pasa.");
  });

  it("en la ciudad de verdad, el teleférico cierra antes los feriados", () => {
    const roja = fichas.find((f) => f.linea === "teleferico-roja")!.recorridos[0];
    assert.equal(cuandoPasa(roja.horario), "De lunes a domingo pasa de 6:30 a 22:30; los feriados, de 7:00 a 21:00.");
  });
});

describe("lo que cuesta cada línea", () => {
  it("todo lo que se paga en los viajes está entre los precios que se muestran", () => {
    const lugares = ["Ciudad Satélite", "Cota Cota", "Senkata", "Obrajes", "Villa Fátima", "Mallasa", "Ceja", "Pérez Velasco"];
    let mirados = 0;
    for (const desde of lugares) {
      for (const hasta of lugares) {
        if (desde === hasta) continue;
        for (const tramo of viajes(desde, hasta).viajes.flatMap((v) => v.tramos)) {
          if (tramo.tipo === "a-pie") continue;
          const recorrido = ciudad.recorridos[tramo.recorrido];
          const tarifa = ciudad.tarifas.get(recorrido.tarifa)!;
          const posibles = [...preciosDe(recorrido, tarifa), tarifa.transbordo];
          assert.ok(posibles.includes(tramo.centavos), `${recorrido.linea}: ${tramo.centavos} no está en ${posibles}`);
          mirados++;
        }
      }
    }
    assert.ok(mirados > 100);
  });
});
