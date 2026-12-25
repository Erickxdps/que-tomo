#!/usr/bin/env bash
# PostgreSQL solo para este proyecto, guardado en .postgres/ y sin sudo.
#
#   api/herramientas/base.sh            lo crea si falta y lo arranca
#   api/herramientas/base.sh detener
#   api/herramientas/base.sh estado
#
# No abre ningún puerto de red: se entra por un socket dentro de .postgres/, y esa carpeta solo la
# puede abrir quien la creó. Por eso no hace falta contraseña.
set -euo pipefail

programas="${PROGRAMAS_PG:-/usr/lib/postgresql/16/bin}"
proyecto="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
carpeta="$proyecto/.postgres"
datos="$carpeta/datos"
puerto=5434

crear() {
  mkdir -p "$carpeta"
  chmod 700 "$carpeta"
  "$programas/initdb" --pgdata="$datos" --username=quetomo --encoding=UTF8 --locale=C.UTF-8 \
    --auth-local=trust --auth-host=reject >/dev/null
  cat >>"$datos/postgresql.conf" <<CONF

# Puesto por api/herramientas/base.sh
listen_addresses = ''
unix_socket_directories = '$carpeta'
port = $puerto
shared_buffers = 32MB
max_connections = 40
CONF
}

arrancar() {
  [ -f "$datos/PG_VERSION" ] || crear
  if ! "$programas/pg_ctl" --pgdata="$datos" status >/dev/null; then
    "$programas/pg_ctl" --pgdata="$datos" --log="$carpeta/postgres.log" --wait start >/dev/null
  fi
  existe="$("$programas/psql" -h "$carpeta" -p "$puerto" -U quetomo -d postgres -Atc \
    "select 1 from pg_database where datname = 'quetomo'")"
  if [ -z "$existe" ]; then
    "$programas/createdb" -h "$carpeta" -p "$puerto" -U quetomo quetomo
  fi
  echo "Lista: BASE_DE_DATOS=postgresql://quetomo@/quetomo?host=$carpeta&port=$puerto"
}

case "${1:-arrancar}" in
  arrancar) arrancar ;;
  detener) "$programas/pg_ctl" --pgdata="$datos" --mode=fast --wait stop ;;
  estado) "$programas/pg_ctl" --pgdata="$datos" status ;;
  *)
    echo "Uso: $0 [arrancar|detener|estado]" >&2
    exit 2
    ;;
esac
