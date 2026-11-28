#!/usr/bin/env bash
# Save a copy of the teams database: accounts and saved teams. Keeps 30 days of
# copies, readable by their owner only.
#
#   ./db/app/backup.sh DIRECTORY [--db NAME]              # default: cricintell_app
#       [--copy DIRECTORY2 --passphrase FILE]
#
# --copy also puts an encrypted copy on another disk, in a directory that must
# already be there, so that nothing is written where a disk failed to mount. A
# disk's own permissions are not relied on. FILE holds the passphrase; keep it
# somewhere else as well, as without it the copies cannot be read.
#
# Restore into an empty database (createdb -U cricket NAME):
#   docker compose exec -T postgres pg_restore -U cricket -d NAME < FILE
#   gpg --batch --passphrase-file FILE -d COPY.gpg |
#     docker compose exec -T postgres pg_restore -U cricket -d NAME
# If the app has a role of its own (web-role.sh), make it first on a new server.
set -euo pipefail
umask 077

die() { echo "error: $*" >&2; exit 1; }

DIR="" TARGET=cricintell_app COPY="" PASS=""
while [ $# -gt 0 ]; do
  case "$1" in
    --db)         [ $# -ge 2 ] || die "--db needs a name"; TARGET="$2"; shift ;;
    --copy)       [ $# -ge 2 ] || die "--copy needs a directory"; COPY="$(realpath -m -- "$2")"; shift ;;
    --passphrase) [ $# -ge 2 ] || die "--passphrase needs a file"; PASS="$(realpath -m -- "$2")"; shift ;;
    -*)           die "unknown option: $1" ;;
    *)            [ -z "$DIR" ] || die "one directory only"; DIR="$(realpath -m -- "$1")" ;;
  esac
  shift
done
[ -n "$DIR" ] || die "usage: $0 DIRECTORY [--db NAME] [--copy DIRECTORY2 --passphrase FILE]"
[ -z "$COPY" ] || [ -n "$PASS" ] || die "--copy needs --passphrase"

cd "$(dirname "$0")/../.."
set -a; . ./.env; set +a
PGUSER="${POSTGRES_USER:-cricket}"
[[ "$TARGET" =~ ^cricintell_app[a-z0-9_]*$ ]] || die "the name must start with cricintell_app"

mkdir -p "$DIR"
# copies made before this script kept them private
find "$DIR" -maxdepth 1 -type f -name "$TARGET-*.dump" -perm /077 -exec chmod 600 {} +
file="$DIR/$TARGET-$(date -u +%Y%m%d-%H%M%S).dump"
# written under another name first, so a failed run leaves nothing that looks complete
partial="$file.partial" partial2=""
trap 'rm -f -- "$partial" ${partial2:+"$partial2"}' EXIT
docker compose exec -T postgres pg_dump -U "$PGUSER" -Fc "$TARGET" </dev/null > "$partial"
mv "$partial" "$file"
find "$DIR" -maxdepth 1 -name "$TARGET-*.dump" -mtime +30 -delete
echo "saved $file"

[ -n "$COPY" ] || exit 0
[ -s "$PASS" ] || die "no passphrase in $PASS"
[ -d "$COPY" ] || die "$COPY is not there; is the disk mounted?"
[ "$(stat -c %d -- "$COPY")" != "$(stat -c %d -- "$DIR")" ] ||
  die "$COPY is on the same disk as $DIR; is the other disk mounted?"
second="$COPY/$(basename "$file").gpg"
partial2="$second.partial"
encrypt() { gpg --batch --quiet --no-symkey-cache --pinentry-mode loopback --passphrase-file "$PASS" "$@"; }
encrypt --yes --symmetric --cipher-algo AES256 -o "$partial2" "$file"
# read back and compared, so a copy that cannot be opened is noticed now
cmp -s <(encrypt --decrypt "$partial2") "$file" || die "the encrypted copy does not match"
mv "$partial2" "$second"
find "$COPY" -maxdepth 1 -name "$TARGET-*.dump.gpg" -mtime +30 -delete
echo "saved $second"
