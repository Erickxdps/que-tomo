# syntax=docker/dockerfile:1

# La página (web/sitio) y el mapa (web/publico/ciudad.json) se arman antes, fuera de esta imagen.

FROM node:24-alpine AS dependencias
WORKDIR /app
COPY package.json package-lock.json ./
COPY motor/package.json motor/
COPY datos/package.json datos/
COPY api/package.json api/
COPY web/package.json web/
# Solo lo que necesita el servidor, sin las herramientas de desarrollo ni guiones de instalación.
RUN npm ci --omit=dev --ignore-scripts --workspace=@que-tomo/api --workspace=@que-tomo/motor

FROM node:24-alpine
# npm, npx, corepack y yarn no hacen falta para correr: menos cosas que puedan fallar.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
  /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
ENV NODE_ENV=production DIRECCION=0.0.0.0 PUERTO=3000
WORKDIR /app
COPY --from=dependencias /app/node_modules node_modules
COPY package.json ./
COPY motor motor
COPY api api
COPY web/publico/ciudad.json web/publico/
# El comodín hace que no falle si la página todavía no está armada.
COPY web/siti[o] web/sitio/
# Los archivos son de root: el servidor los lee, pero no los puede cambiar.
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD \
  ["node", "-e", "fetch('http://127.0.0.1:3000/api/salud').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Node directo, sin npm en el medio: así recibe el SIGTERM.
CMD ["node", "api/src/inicio.ts"]
