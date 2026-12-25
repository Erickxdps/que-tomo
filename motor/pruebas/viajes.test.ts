import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aporta, buscarAlternativas, completar, elegirRazonables, esRazonable, MAXIMO_VIAJES, sentido, tope,
} from "../src/elegir.ts";
import { buscar, planear } from "../src/planear.ts";
import { consultasAlAzar } from "./comparar.ts";
import { verificarViaje } from "./verificar.ts";

const VARIANTES = [
  { conHorario: false, conBloqueos: false, conModos: false },
  { conHorario: true, conBloqueos: true, conModos: false },
  { conHorario: false, conBloqueos: true, conModos: true },
];

test("cada viaje se sostiene solo al volver a contarlo tramo por tramo", () => {
  let viajes = 0;
  let conOtrasLineas = 0;
  let conCaminataEnMedio = 0;
  VARIANTES.forEach((variante, i) => {
    for (const { ciudad, consulta, cual } of consultasAlAzar([600_000 + 1000 * i, 600_250 + 1000 * i], variante)) {
      for (const viaje of planear(ciudad, consulta)) {
        try {
          verificarViaje(ciudad, consulta, viaje);
        } catch (error) {
          throw new Error(cual, { cause: error });
        }
        viajes++;
        if (viaje.tramos.some((t) => t.tipo === "en-vehiculo" && t.tambien.length > 0)) conOtrasLineas++;
        if (viaje.tramos.slice(1, -1).some((t) => t.tipo === "a-pie")) conCaminataEnMedio++;
      }
    }
  });
  assert.ok(viajes > 3000 && conOtrasLineas > 100 && conCaminataEnMedio > 50, `${viajes}, ${conOtrasLineas}, ${conCaminataEnMedio}`);
});

test("los viajes van del más rápido al más lento, son cinco como mucho y ninguno tarda demasiado", () => {
  let llenos = 0;
  for (const { ciudad, consulta, cual } of consultasAlAzar([610_000, 610_300], VARIANTES[0])) {
    const viajes = planear(ciudad, consulta);
    assert.ok(viajes.length <= MAXIMO_VIAJES, cual);
    if (viajes.length === MAXIMO_VIAJES) llenos++;
    viajes.forEach((v, i) => {
      assert.ok(i === 0 || viajes[i - 1].segundos <= v.segundos, `${cual}: desordenados`);
      assert.ok(v.segundos <= tope(viajes[0].segundos), `${cual}: demasiado lento`);
    });
  }
  assert.ok(llenos > 0);
});

test("los razonables aportan y se justifican entre sí; las alternativas empiezan distinto y no son mucho peores", () => {
  let conAlternativas = 0;
  for (const { ciudad, consulta, cual } of consultasAlAzar([615_000, 615_400], VARIANTES[0])) {
    const { preparada, pedido, planes } = buscar(ciudad, consulta)!;
    const quedan = planes.map((plan) => completar(preparada.red, pedido, plan)).sort((p, q) => sentido(p) - sentido(q));
    const razonables = elegirRazonables(quedan);
    if (quedan.length > 0) assert.equal(razonables[0], quedan[0], `${cual}: falta el mejor en total`);
    razonables.forEach((p, i) => {
      for (const q of razonables.slice(0, i)) {
        // El orden en que se eligieron no se sabe, pero de cada par al menos uno tuvo que aportar frente al otro.
        assert.ok(aporta(p, q) || aporta(q, p), `${cual}: dos viajes casi iguales`);
        assert.ok(esRazonable(p, q) && esRazonable(q, p), `${cual}: un viaje absurdo al lado de otro`);
      }
    });

    const alternativas = buscarAlternativas(quedan, razonables);
    if (alternativas.length > 0) conAlternativas++;
    assert.ok(alternativas.length === 0 || razonables.length + alternativas.length <= 3, cual);
    alternativas.forEach((p, i) => {
      assert.ok(sentido(p) <= 1.3 * sentido(quedan[0]), `${cual}: alternativa mucho peor`);
      const primero = p.vehiculos[0]?.recorrido;
      for (const otra of [...razonables, ...alternativas.slice(0, i)]) {
        const suyo = otra.vehiculos[0];
        assert.ok(primero !== suyo?.recorrido && !suyo?.tambien.includes(primero), `${cual}: empieza igual que otra`);
      }
    });
  }
  assert.ok(conAlternativas > 50, `Solo ${conAlternativas} consultas con alternativas`);
});

test("la misma consulta da siempre los mismos viajes, con la ciudad fría o caliente", () => {
  const primera = [...consultasAlAzar([620_000, 620_040], VARIANTES[1])].map((c) => planear(c.ciudad, c.consulta));
  const otra = [...consultasAlAzar([620_000, 620_040], VARIANTES[1])].reverse().map((c) => planear(c.ciudad, c.consulta));
  assert.deepEqual(primera, otra.reverse());
});
