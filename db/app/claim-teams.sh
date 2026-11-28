#!/usr/bin/env bash
# Give the teams that belong to nobody, made before there were accounts, to one
# person, who must have signed in once. Nobody else's teams are touched.
#
#   ./db/app/claim-teams.sh --db cricintell_app --email you@example.com
#
# Requires the "postgres" service from docker-compose.yml to be up.
set -euo pipefail

die() { echo "error: $*" >&2; exit 1; }
usage="usage: $0 --db NAME --email ADDRESS"

TARGET="" EMAIL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --db)    [ $# -ge 2 ] || die "--db needs a name"; TARGET="$2"; shift ;;
    --email) [ $# -ge 2 ] || die "--email needs an address"; EMAIL="$2"; shift ;;
    *)       die "$usage" ;;
  esac
  shift
done
[ -n "$TARGET" ] && [ -n "$EMAIL" ] || die "$usage"

cd "$(dirname "$0")/../.."
set -a; . ./.env; set +a
PGUSER="${POSTGRES_USER:-cricket}"
[[ "$TARGET" =~ ^cricintell_app[a-z0-9_]*$ ]] || die "the name must start with cricintell_app"

# one statement, read from standard input so that psql quotes the values itself
sql() {
  docker compose exec -T postgres psql -X -q -At -v ON_ERROR_STOP=1 \
    -v email="$EMAIL" -v owner="${owner:-}" -U "$PGUSER" -d "$TARGET"
}

owner="$(sql <<< "SELECT id FROM \"user\" WHERE email = lower(:'email');")"
[ -n "$owner" ] || die "nobody with that address has signed in to $TARGET yet"

clashes="$(sql <<'SQL'
SELECT o.name FROM teams o
 WHERE o.owner_id IS NULL
   AND EXISTS (SELECT 1 FROM teams t
                WHERE t.owner_id = :'owner' AND t.competition = o.competition
                  AND t.gender = o.gender AND lower(t.name) = lower(o.name));
SQL
)"
[ -z "$clashes" ] || die "rename these teams of yours first, then run this again:
$clashes"

claimed="$(sql <<'SQL'
UPDATE teams SET owner_id = :'owner' WHERE owner_id IS NULL RETURNING name;
SQL
)"
if [ -z "$claimed" ]; then
  echo "no team was without an owner"
else
  printf 'now yours:\n%s\n' "$claimed"
fi
