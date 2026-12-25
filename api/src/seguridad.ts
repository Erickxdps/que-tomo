/** Cabeceras que le dicen al navegador qué no debe hacer con lo que mandamos. */
export const CABECERAS_DE_SEGURIDAD = {
  // Todo sale del mismo sitio: ni guiones, ni letras, ni imágenes, ni pedidos a otra parte.
  "content-security-policy": [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; "),
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  // La dirección de la página puede llevar origen y destino: que no se la pase a nadie.
  "referrer-policy": "no-referrer",
  "permissions-policy": "geolocation=(self), camera=(), microphone=()",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  // Lo que se puede guardar (la página y el mapa) lo cambia en su propia respuesta.
  "cache-control": "no-store",
};
