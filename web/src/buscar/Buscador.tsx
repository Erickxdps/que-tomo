/** La ventana para elegir de dónde se sale o a dónde se va. */
import { useEffect, useEffectEvent, useId, useRef, useState, type KeyboardEvent } from "react";
import type { Hallado } from "../../../motor/src/buscar.ts";
import type { Ciudad, Punto } from "../../../motor/src/tipos.ts";
import type { Sitio } from "../estado.ts";
import type { Punta } from "../mapa/gestos.ts";
import { Reemplazado, type Motor } from "../motor/cliente.ts";
import { sePuedeUbicar, ubicar } from "./ubicacion.ts";

interface Props {
  motor: Motor;
  ciudad: Ciudad;
  /** Qué punta se está eligiendo; `null` con la ventana cerrada. */
  punta: Punta | null;
  alElegir(punta: Punta, sitio: Sitio): void;
  alUbicar(punta: Punta, aqui: Punto): void;
  alTocarElMapa(punta: Punta): void;
  alCerrar(): void;
}

const PREGUNTA: Record<Punta, string> = { desde: "¿De dónde sales?", hasta: "¿A dónde vas?" };
/** Para quien abre la ventana y todavía no escribe nada. */
const DE_ENTRADA = ["Ceja", "Pérez Velasco", "El Prado", "Estadio", "San Miguel", "Cementerio", "Terminal", "UPEA"];

export function Buscador({ motor, ciudad, punta, alElegir, alUbicar, alTocarElMapa, alCerrar }: Props) {
  const ventana = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState("");
  const [hallados, setHallados] = useState<Hallado[] | null>(null);
  const [marcado, setMarcado] = useState(0);
  const [aviso, setAviso] = useState("");
  /** Lo que se escribió y todavía no tiene respuesta. */
  const pendiente = useRef("");
  /** Se apretó «Ir» antes de que llegara lo buscado. */
  const conApuro = useRef(false);
  /** El ratón se apretó fuera de la hoja: no alcanza con soltarlo ahí, porque se puede venir de seleccionar texto. */
  const desdeAfuera = useRef(false);
  const ubicando = useRef(0);
  const lista = useId();

  useEffect(() => {
    if (punta === null) ventana.current?.close();
    else {
      setTexto("");
      setHallados(null);
      setMarcado(0);
      ventana.current?.showModal();
      // Al abrirse, la ventana pone el cursor en el primer botón. Aquí se viene a escribir.
      campo.current?.focus();
    }
  }, [punta]);

  const alLlegar = useEffectEvent((nuevos: Hallado[]) => {
    pendiente.current = "";
    setHallados(nuevos);
    setMarcado(0);
    if (conApuro.current && nuevos[0]) elegir(nuevos[0]);
    conApuro.current = false;
  });
  useEffect(() => {
    conApuro.current = false;
    pendiente.current = texto.trim();
    if (!pendiente.current) {
      setHallados(null);
      setMarcado(0);
      return;
    }
    let vale = true;
    motor.pedir("buscar", texto).then(
      (nuevos) => {
        if (vale) alLlegar(nuevos);
      },
      (error: unknown) => {
        if (!(error instanceof Reemplazado)) throw error;
      },
    );
    return () => {
      vale = false;
    };
  }, [motor, texto]);

  // Si mientras llega la ubicación se cierra la ventana o se escribe otra cosa, ya no se usa.
  useEffect(() => {
    setAviso("");
    return () => void ubicando.current++;
  }, [punta, texto]);
  const dondeEstoy = () => {
    const esta = ++ubicando.current;
    setAviso("Buscando dónde estás…");
    ubicar(ciudad.marco).then(
      (aqui) => esta === ubicando.current && alUbicar("desde", aqui),
      (error: Error) => esta === ubicando.current && setAviso(error.message),
    );
  };

  const sugeridos = DE_ENTRADA.flatMap((nombre) => ciudad.lugares.find((l) => l.nombre === nombre) ?? []);
  const opciones: Hallado[] = hallados ?? sugeridos.map(({ nombre, x, y }) => ({ nombre, x, y, detalle: "" }));
  const elegir = ({ nombre, x, y }: Hallado) => punta && alElegir(punta, { nombre, x, y });

  const marcar = (i: number) => {
    if (opciones.length === 0) return;
    const nuevo = (i + opciones.length) % opciones.length;
    setMarcado(nuevo);
    document.getElementById(`${lista}-${nuevo}`)?.scrollIntoView({ block: "nearest" });
  };
  const conTeclas = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") marcar(marcado + 1);
    else if (e.key === "ArrowUp") marcar(marcado - 1);
    else if (e.key !== "Enter") return;
    // Lo que se ve es de antes: se elige cuando llegue lo que se escribió.
    else if (pendiente.current) conApuro.current = true;
    else if (opciones[marcado]) elegir(opciones[marcado]);
    e.preventDefault();
  };

  return (
    <dialog
      className="buscador"
      ref={ventana}
      aria-label={punta ? PREGUNTA[punta] : undefined}
      onClose={alCerrar}
      onPointerDown={(e) => (desdeAfuera.current = e.target === e.currentTarget)}
      onClick={(e) => desdeAfuera.current && e.target === e.currentTarget && alCerrar()}
    >
      {punta && (
        <div className="buscador-hoja">
          <div className="buscador-arriba">
            <label htmlFor={`${lista}-campo`}>{PREGUNTA[punta]}</label>
            <button type="button" onClick={alCerrar}>
              Cerrar
            </button>
          </div>
          <input
            ref={campo}
            id={`${lista}-campo`}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={lista}
            aria-activedescendant={opciones[marcado] ? `${lista}-${marcado}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            enterKeyHint="go"
            placeholder="Un lugar o una esquina: Arce y Goitia"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={conTeclas}
          />
          {punta === "desde" && sePuedeUbicar() && (
            <button type="button" className="con-dibujo" onClick={dondeEstoy}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path fillRule="evenodd" d="M10 1a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 2.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
              </svg>
              Donde estoy
            </button>
          )}
          <p className="nota" role="status">
            {aviso}
          </p>
          <button type="button" className="con-dibujo" onClick={() => alTocarElMapa(punta)}>
            <svg viewBox="0 0 20 24" aria-hidden="true">
              <path d="M10 23C9 18 2 15 2 9a8 8 0 0 1 16 0c0 6-7 9-8 14Z" />
              <circle cx="10" cy="9" r="3" />
            </svg>
            Marcar en el mapa
          </button>
          <ul id={lista} role="listbox" aria-label="Lugares">
            {opciones.map((h, i) => (
              <li
                key={`${h.nombre} ${h.x} ${h.y}`}
                id={`${lista}-${i}`}
                role="option"
                aria-selected={i === marcado}
                onClick={() => elegir(h)}
              >
                <span>{h.nombre}</span>
                {h.detalle && <span className="detalle">{h.detalle}</span>}
              </li>
            ))}
          </ul>
          {hallados?.length === 0 && (
            <p className="nota">No conozco «{texto.trim()}». Prueba con las dos calles de la esquina, o márcalo en el mapa.</p>
          )}
        </div>
      )}
    </dialog>
  );
}
