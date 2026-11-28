#!/usr/bin/env bash
# Make the role the app signs in to the database as, or bring it up to date. It
# can read the match data named, and read and change the rows of the teams
# database named. It cannot create or drop anything, or change match data.
#
#   ./db/app/web-role.sh --data cricket --db cricintell_app
#
# Either option may be given several times. The name and password are
# WEB_DB_LOGIN in .env, as name:password. Run it after setup.sh. Safe to run
# again, and after changing the password. Data loads keep what it grants; a
# database newly made or put in another's place needs it run on it again.
# Requires the "postgres" service from docker-compose.yml to be up.
set -euo pipefail

die() { echo "error: $*" >&2; exit 1; }
usage="usage: $0 [--data NAME ...] [--db NAME ...]"

TARGETS=() DATA=()
while [ $# -gt 0 ]; do
  case "$1" in
    --db)   [ $# -ge 2 ] || die "--db needs a name"; TARGETS+=("$2"); shift ;;
    --data) [ $# -ge 2 ] || die "--data needs a name"; DATA+=("$2"); shift ;;
    *)      die "$usage" ;;
  esac
  shift
done
[ $((${#TARGETS[@]} + ${#DATA[@]})) -gt 0 ] || die "$usage"

cd "$(dirname "$0")/../.."
# a value given on the command line wins over the one in .env
given="${WEB_DB_LOGIN:-}"
set -a; . ./.env; set +a
export WEB_DB_LOGIN="${given:-${WEB_DB_LOGIN:-}}"
PGUSER="${POSTGRES_USER:-cricket}"

[ -n "$WEB_DB_LOGIN" ] || die "set WEB_DB_LOGIN in .env (see .env.example)"
# the password goes into an address, so it is kept to characters that need no escaping
[[ "$WEB_DB_LOGIN" =~ ^(cricintell_web[a-z0-9_]*):[A-Za-z0-9]{24,}$ ]] ||
  die "WEB_DB_LOGIN must be cricintell_web...:<24 or more letters and digits>"
ROLE="${BASH_REMATCH[1]}"
for t in "${TARGETS[@]}"; do
  [[ "$t" =~ ^cricintell_app[a-z0-9_]*$ ]] || die "the name after --db must start with cricintell_app"
done
for d in "${DATA[@]}"; do
  [[ "$d" =~ ^cricket[a-z0-9_]*$ ]] || die "the name after --data must start with cricket"
done

# the password is read from the environment, so it appears in no command line
sql() {
  local db="$1"
  docker compose exec -T -e WEB_DB_LOGIN postgres \
    psql -X -q -v ON_ERROR_STOP=1 -1 -v role="$ROLE" -U "$PGUSER" -d "$db"
}

sql postgres <<'SQL'
\getenv login WEB_DB_LOGIN
SELECT format('CREATE ROLE %I', :'role')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'role') \gexec
ALTER ROLE :"role" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
  CONNECTION LIMIT 60;
SELECT format('ALTER ROLE %I PASSWORD %L', :'role',
              substr(:'login', position(':' in :'login') + 1)) \gexec
-- the app asks for less; this holds if it ever does not
ALTER ROLE :"role" SET statement_timeout = '60s';
SQL

for d in "${DATA[@]}"; do
  sql "$d" <<SQL
GRANT USAGE ON SCHEMA public TO :"role";
GRANT SELECT ON ALL TABLES IN SCHEMA public TO :"role";
-- in every schema: a load builds its tables in one of its own, then moves them
ALTER DEFAULT PRIVILEGES FOR ROLE "$PGUSER" GRANT SELECT ON TABLES TO :"role";
SQL
  echo "$ROLE can read $d"
done

for t in "${TARGETS[@]}"; do
  # --set owner: tables setup.sh adds later are the owner's, and are covered too
  sql "$t" <<SQL
GRANT USAGE ON SCHEMA public TO :"role";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"role";
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO :"role";
ALTER DEFAULT PRIVILEGES FOR ROLE "$PGUSER" IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"role";
ALTER DEFAULT PRIVILEGES FOR ROLE "$PGUSER" IN SCHEMA public
  GRANT USAGE ON SEQUENCES TO :"role";
SQL
  echo "$ROLE can use $t"
done
