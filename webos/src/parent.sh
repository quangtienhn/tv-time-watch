#!/bin/sh
set -eu
umask 077
PATH=/usr/bin:/bin:/usr/sbin:/sbin
export PATH
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || exit 77
exec 8>>../data/parent.lock
flock -n 8 || exit 75
case "${1-}" in
  init|resume|backup|restore)
    exec 9>>../data/monitor.lock
    flock -n 9 || exit 75 ;;
esac
exec /usr/bin/node ./ctl.cjs "$@"
