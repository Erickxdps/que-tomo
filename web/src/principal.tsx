import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Ciudad } from "../../motor/src/tipos.ts";
import { App } from "./App.tsx";
import { cargarLetra } from "./letrero/medir.ts";
import { crearMotor } from "./motor/cliente.ts";
import "./estilos/base.css";
import "./estilos/letrero.css";
import "./estilos/mapa.css";
import "./estilos/viaje.css";
import "./estilos/secciones.css";

const motor = crearMotor();
const letra = cargarLetra();

function Pagina() {
  const [ciudad, setCiudad] = useState<Ciudad | null>(null);
  const [falla, setFalla] = useState(false);
  useEffect(() => {
    // La letra va antes: con otra, los letreros saldrían mal medidos.
    Promise.all([motor.ciudad, letra]).then(([lista]) => setCiudad(lista), () => setFalla(true));
  }, []);

  if (ciudad) return <App motor={motor} ciudad={ciudad} />;
  return (
    <div className="entrada">
      <h1>¿Qué tomo?</h1>
      {falla ? (
        <>
          <p>No se pudo bajar el mapa. Revisa tu conexión y vuelve a intentar.</p>
          <button type="button" onClick={() => location.reload()}>
            Volver a intentar
          </button>
        </>
      ) : (
        <p role="status">Bajando las calles y las líneas de La Paz y El Alto…</p>
      )}
    </div>
  );
}

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <Pagina />
  </StrictMode>,
);
