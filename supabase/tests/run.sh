#!/usr/bin/env bash
# Corre las pruebas SQL (seguridad entre espacios, libro, lecturas) contra un Postgres
# desechable. Variables PG* estándar (en CI, un servicio postgres:16).
set -euo pipefail
cd "$(dirname "$0")/.."

DB="koontar_test"
# "Hoy" es el de la zona de los espacios de prueba: de noche, el día en UTC ya es otro.
export PGTZ="America/Santo_Domingo"
export PGDATABASE=postgres
psql -v ON_ERROR_STOP=1 -q -c "drop database if exists $DB" -c "create database $DB"
export PGDATABASE=$DB

run() { psql -v ON_ERROR_STOP=1 -q -X -f "$1"; }

run tests/00_supabase_stub.sql
for f in migrations/*.sql; do run "$f"; done
run tests/10_fixtures.sql
out=$(mktemp)
for t in tests/[2-9]*_test.sql; do
  echo "# $t"
  if run "$t" >"$out" 2>&1; then
    sed -n 's/^.*NOTICE:  //p' "$out"
  else
    sed -e 's/^.*NOTICE:  //' "$out"
    echo "Las pruebas SQL fallaron en $t." >&2
    exit 1
  fi
done
echo "Pruebas SQL en verde."
