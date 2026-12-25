import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from "react";
import { nombrarPunto } from "../../motor/src/buscar.ts";
import { momentoEnLaPaz } from "../../motor/src/calendario.ts";
import { aMetros } from "../../motor/src/marco.ts";
import type { Ciudad, Momento, Punto } from "../../motor/src/tipos.ts";
import { Ajustes } from "./Ajustes.tsx";
import type { BloqueoEnElMapa } from "./bloqueos/avisos.ts";
import { Bloqueos, esSeguro } from "./bloqueos/Bloqueos.tsx";
import { usarAvisos } from "./bloqueos/usarAvisos.ts";
import { Buscador } from "./buscar/Buscador.tsx";
import { Datos } from "./datos/Datos.tsx";
import { cambiar, consultaDe, guardarEstado, INICIAL, leerEstado, type Estado, type Sitio } from "./estado.ts";
import { LetreroDelViaje } from "./letrero/LetreroDelViaje.tsx";
import { Lineas } from "./lineas/Lineas.tsx";
import type { Punta } from "./mapa/gestos.ts";
import { Mapa, type ManejoDelMapa } from "./mapa/Mapa.tsx";
import type { Motor } from "./motor/cliente.ts";
import { cuantos, enumerar, hora } from "./textos.ts";
import { usarViajes } from "./usarViajes.ts";
import { usarVista, volverAlViaje } from "./usarVista.ts";
import { enLaRuta, lineasCortadas } from "./viaje/cortadas.ts";
import { escalaDe } from "./viaje/dibujo.ts";
import { Opciones } from "./viaje/Opciones.tsx";
import { claveDe, queToma } from "./viaje/pasos.ts";
import { Perfil } from "./viaje/Perfil.tsx";
import { posicionEn } from "./viaje/posicion.ts";

const CAJON = "que-tomo";
/** El primer viaje que ve quien entra por primera vez: baja 650 metros en dos teleféricos y un minibús. */
const EJEMPLO = { desde: "Ciudad Satélite", hasta: "Cota Cota" };

/** Para qué es el próximo toque en el mapa. */
type Toque = Punta | "bloqueo";
const PIDE_TOCAR: Record<Toque, string> = {
  desde: "Toca en el mapa de dónde sales",
  hasta: "Toca en el mapa a dónde vas",
  bloqueo: "Toca en el mapa la calle bloqueada",
};

export function App({ motor, ciudad }: { motor: Motor; ciudad: Ciudad }) {
  const [estado, hacer] = useReducer(cambiar, ciudad, alEmpezar);
  const [esLaPrimeraVez] = useState(estado.ejemplo);
  const vista = usarVista();
  const [buscando, setBuscando] = useState<Punta | null>(null);
  const [toque, setToque] = useState<Toque | null>(null);
  const [burbuja, setBurbuja] = useState<{ sitio: Sitio; en: Punto; alcance: number } | null>(null);
  const [conAjustes, setConAjustes] = useState(false);
  const [vuelta, voltear] = useReducer((n: number) => n + 1, 0);
  const [encuadre, encuadrar] = useReducer((n: number) => n + 1, 0);
  const mapa = useRef<ManejoDelMapa>(null);
  /** Hay que mostrar entero el próximo viaje que llegue. Al arrastrar una punta, no: el mapa se iría de debajo del dedo. */
  const porEncuadrar = useRef(true);

  const ahora = usarAhora();
  const momento = estado.salida ?? ahora;
  const { avisados, compartir } = usarAvisos();
  const bloqueos = useMemo(
    (): BloqueoEnElMapa[] => [
      ...estado.bloqueos,
      ...avisados.map((b) => ({ ...aMetros(ciudad.marco, b.lat, b.lon), radio: b.radio, dudoso: !esSeguro(b) })),
    ],
    [ciudad, estado.bloqueos, avisados],
  );
  const consulta = useMemo(() => consultaDe(estado, momento, bloqueos.filter((b) => !b.dudoso)), [estado, momento, bloqueos]);
  const { resultado, falla } = usarViajes(motor, consulta);
  const respuesta = resultado?.respuesta;
  // Si el que se miraba ya no está, porque lo cortó un bloqueo, se muestra el primero.
  const elegido = Math.max(0, respuesta?.viajes.findIndex((v) => claveDe(v) === estado.elegido) ?? 0);
  const viaje = respuesta?.viajes[elegido] ?? null;
  const escala = useMemo(() => respuesta && respuesta.viajes.length > 0 ? escalaDe(respuesta.viajes, respuesta.perfiles) : null, [respuesta]);

  useEffect(() => guardar(estado), [estado]);
  useEffect(() => {
    if (!respuesta || !porEncuadrar.current) return;
    porEncuadrar.current = false;
    encuadrar();
  }, [respuesta]);
  useEffect(() => {
    if (toque) mapa.current?.enfocar();
  }, [toque]);

  const linea = vista.startsWith("linea-") ? vista.slice("linea-".length) : null;
  const recorridos = useMemo(
    () => (linea ? ciudad.recorridos.flatMap((r, i) => (r.linea === linea ? [i] : [])) : []),
    [ciudad, linea],
  );
  const enViaje = vista === "";
  const escena = useMemo(
    () => ({
      viaje: enViaje ? viaje : null,
      recorridos,
      desde: enViaje ? estado.desde : null,
      hasta: enViaje ? estado.hasta : null,
      bloqueos,
    }),
    [enViaje, viaje, recorridos, estado.desde, estado.hasta, bloqueos],
  );

  /** Quien usa el teclado sigue en el mapa, no en un botón que ya no está. */
  const cerrarBurbuja = () => {
    if (burbuja) mapa.current?.enfocar();
    setBurbuja(null);
  };
  const poner = (punta: Punta, sitio: Sitio) => {
    porEncuadrar.current = true;
    hacer({ hace: "poner", punta, sitio });
    cerrarBurbuja();
    setBuscando(null);
    setToque(null);
    volverAlViaje();
  };
  const sitioEn = ({ x, y }: Punto): Sitio => ({ x: Math.round(x), y: Math.round(y), nombre: nombrarPunto(ciudad, { x, y }) });
  const bloquear = (donde: Punto, alcance: number) => {
    hacer({ hace: "bloquear", sitio: sitioEn((enViaje && viaje && enLaRuta(ciudad, viaje, donde, alcance)) || donde) });
    cerrarBurbuja();
    setToque(null);
  };
  const alTocar = (donde: Punto, en: Punto, alcance: number) => {
    if (toque === "bloqueo") bloquear(donde, alcance);
    else if (toque) poner(toque, sitioEn(donde));
    else setBurbuja(burbuja ? null : { sitio: sitioEn(donde), en, alcance });
  };
  const alArrastrar = (punta: Punta, donde: Punto, termino: boolean) => {
    porEncuadrar.current = false;
    // Mientras se arrastra se deja el nombre de antes: buscar el nuevo a cada paso no sirve de nada.
    hacer({ hace: "poner", punta, sitio: termino ? sitioEn(donde) : { ...donde, nombre: estado[punta]!.nombre } });
  };
  const alMirar = useCallback(
    (segundo: number | null) => mapa.current?.viajero(segundo === null || !viaje ? null : posicionEn(ciudad, viaje, segundo)),
    [ciudad, viaje],
  );
  const alMover = useCallback(() => setBurbuja(null), []);

  const primera = viaje ? queToma(viaje)[0] : undefined;
  const toma = !viaje ? null : primera === undefined ? "a-pie" : ciudad.recorridos[primera];
  const cortadas = useMemo(() => lineasCortadas(ciudad, bloqueos), [ciudad, bloqueos]);
  const destino = estado.hasta?.nombre ?? "tu destino";
  const loQueSeOye =
    toque ? PIDE_TOCAR[toque]
    : !enViaje || !respuesta ? ""
    : toma === null ? "No encontré cómo llegar"
    : `${cuantos(respuesta.viajes.length, "manera", "maneras")} de llegar a ${destino}. ${toma === "a-pie" ? "Conviene ir a pie" : `Toma ${toma.nombre}`}`;

  return (
    <div className={enViaje ? "pagina" : "pagina sin-viaje"} data-vista={vista}>
      <header>
        <h1>
          <a href="#inicio">¿Qué tomo?</a>
        </h1>
        <nav aria-label="Secciones">
          <a href="#lineas" aria-current={vista === "lineas" || linea ? "page" : undefined}>
            Líneas
          </a>
          <a href="#datos" aria-current={vista === "datos" ? "page" : undefined}>
            Datos
          </a>
        </nav>
      </header>

      {enViaje && (
        <section className="consulta" aria-label="Tu viaje">
          <LetreroDelViaje desde={estado.desde} hasta={estado.hasta} toma={toma} vuelta={vuelta} alCambiar={setBuscando} />
          <div className="controles">
            <button
              type="button"
              disabled={!estado.desde && !estado.hasta}
              onClick={() => {
                porEncuadrar.current = true;
                hacer({ hace: "voltear" });
                voltear();
              }}
            >
              Voltear
            </button>
            <button type="button" aria-expanded={conAjustes} aria-controls="ajustes" onClick={() => setConAjustes(!conAjustes)}>
              {estado.salida ? `Sales a las ${hora(momento.minutos)}` : "Sales ahora"}
            </button>
          </div>
          {conAjustes && <Ajustes estado={estado} ahora={ahora} hacer={hacer} />}
          {esLaPrimeraVez && (
            // Un renglón en los dos casos: si desapareciera, el mapa saltaría debajo del dedo que arrastra.
            <p className="nota">
              {estado.ejemplo ? "Es un ejemplo. Toca el letrero para cambiarlo." : "También puedes arrastrar los puntos en el mapa."}
            </p>
          )}
        </section>
      )}
      <p className="solo-lector" role="status">
        {loQueSeOye}
      </p>

      <Mapa
        ref={mapa}
        ciudad={ciudad}
        escena={escena}
        encuadre={`${encuadre} ${vista}`}
        alTocar={alTocar}
        alArrastrar={alArrastrar}
        alMover={alMover}
        pie={
          // En la página de una línea taparía su final: las más largas llegan hasta el borde del mapa.
          !toque && !linea && (
            <button type="button" onClick={() => setToque("bloqueo")}>
              Marcar bloqueo
            </button>
          )
        }
      >
        {toque && (
          <div className="mapa-aviso">
            <p>{PIDE_TOCAR[toque]}</p>
            <button type="button" onClick={() => setToque(null)}>
              Cancelar
            </button>
          </div>
        )}
        {burbuja && <span className="burbuja-punto" style={{ left: burbuja.en.x, top: burbuja.en.y }} />}
        {burbuja && (
          <div
            className="burbuja"
            role="dialog"
            aria-label={burbuja.sitio.nombre}
            style={{ "--x": `${burbuja.en.x}px`, "--y": `${burbuja.en.y}px` } as CSSProperties}
            data-abajo={burbuja.en.y < 200 || undefined}
            onKeyDown={(e) => e.key === "Escape" && cerrarBurbuja()}
          >
            <div className="burbuja-arriba">
              <p>{burbuja.sitio.nombre}</p>
              <button type="button" className="burbuja-cerrar" aria-label="Cerrar" onClick={cerrarBurbuja}>
                ×
              </button>
            </div>
            <button type="button" autoFocus onClick={() => poner("desde", burbuja.sitio)}>
              Salir de aquí
            </button>
            <button type="button" onClick={() => poner("hasta", burbuja.sitio)}>
              Ir aquí
            </button>
            <button type="button" onClick={() => bloquear(burbuja.sitio, burbuja.alcance)}>
              Hay un bloqueo
            </button>
          </div>
        )}
      </Mapa>

      {enViaje && viaje && escala && respuesta && (
        <Perfil
          key={claveDe(viaje)}
          ciudad={ciudad}
          viaje={viaje}
          perfil={respuesta.perfiles[elegido]}
          escala={escala}
          sale={(resultado.otraHora ?? momento).minutos}
          pasearAlEntrar={estado.ejemplo && estado.elegido === null}
          alMirar={alMirar}
        />
      )}

      <main>
        {enViaje && (
          <>
            <Bloqueos
              ciudad={ciudad}
              propios={estado.bloqueos}
              avisados={avisados}
              compartir={compartir}
              cortadas={cortadas.length}
              alQuitar={(bloqueo) => hacer({ hace: "desbloquear", bloqueo })}
            />
            {falla && <p className="nota">No se pudo armar el viaje: {falla}</p>}
            {resultado?.otraHora && (
              <p className="nota">
                A las {hora(momento.minutos)} no conozco ninguna línea que te lleve. Así sería un día de semana a las {hora(resultado.otraHora.minutos)}.
              </p>
            )}
            {respuesta && respuesta.viajes.length === 0 && <SinViaje estado={estado} />}
            {respuesta && escala && (
              <>
                <h2>{cuantos(respuesta.viajes.length, "manera de llegar", "maneras de llegar")}</h2>
                <Opciones
                  ciudad={ciudad}
                  respuesta={respuesta}
                  escala={escala}
                  elegido={elegido}
                  destino={destino}
                  alElegir={(clave) => {
                    hacer({ hace: "elegir", clave });
                    encuadrar();
                  }}
                />
              </>
            )}
          </>
        )}
        {(vista === "lineas" || linea) && <Lineas ciudad={ciudad} elegida={linea} />}
        {vista === "datos" && <Datos ciudad={ciudad} />}
      </main>

      <Buscador
        motor={motor}
        ciudad={ciudad}
        punta={buscando}
        alElegir={poner}
        alUbicar={(punta, aqui) => poner(punta, sitioEn(aqui))}
        alTocarElMapa={(punta) => {
          setBuscando(null);
          setToque(punta);
        }}
        alCerrar={() => setBuscando(null)}
      />
    </div>
  );
}

function SinViaje({ estado }: { estado: Estado }) {
  const consejos = [
    estado.sin.length > 0 && "permite más transportes en el botón de la hora de salida",
    estado.bloqueos.length > 0 && "quita algún bloqueo",
    "mueve el origen o el destino a una avenida",
  ].filter((c) => typeof c === "string");
  return (
    <p className="nota">
      No encontré cómo llegar con las líneas que conozco. Prueba esto: {enumerar(consejos)}.
    </p>
  );
}

function alEmpezar(ciudad: Ciudad): Estado {
  let guardado: string | null = null;
  try {
    guardado = localStorage.getItem(CAJON);
  } catch {
    // Hay navegadores que no dejan guardar nada. Se empieza de cero.
  }
  const antes = leerEstado(guardado);
  if (antes?.desde && antes.hasta) return antes;
  const lugar = (nombre: string): Sitio | null => {
    const l = ciudad.lugares.find((x) => x.nombre === nombre);
    return l ? { nombre, x: l.x, y: l.y } : null;
  };
  return { ...INICIAL, desde: lugar(EJEMPLO.desde), hasta: lugar(EJEMPLO.hasta), ejemplo: true };
}

function guardar(estado: Estado): void {
  if (estado.ejemplo) return;
  try {
    localStorage.setItem(CAJON, guardarEstado(estado));
  } catch {
    // Sin permiso para guardar, la próxima vez se vuelve a escribir el viaje.
  }
}

/** La hora de La Paz, al día cada minuto. */
function usarAhora(): Momento {
  const [ahora, setAhora] = useState(() => momentoEnLaPaz(new Date()));
  useEffect(() => {
    const reloj = setInterval(() => {
      const nuevo = momentoEnLaPaz(new Date());
      setAhora((viejo) => (viejo.minutos === nuevo.minutos && viejo.dia === nuevo.dia ? viejo : nuevo));
    }, 5000);
    return () => clearInterval(reloj);
  }, []);
  return ahora;
}
