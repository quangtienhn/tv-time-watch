#!/bin/sh
# Run as a foreground job. FD 9 stays locked in the supervisor AND watcher.
umask 077
PATH=/usr/bin:/bin:/usr/sbin:/sbin
export PATH
cd "$(dirname "$0")" || exit 78
[ "$(id -u)" = 0 ] && [ -x /usr/bin/node ] || exit 78
for tool in setsid flock luna-send; do command -v "$tool" >/dev/null || exit 78; done
exec 9>>../data/monitor.lock
flock -n 9 || exit 75
. ./backoff.sh
quit=0
worker=
stopped() { [ "$quit" = 1 ] || [ -e ../data/STOP ]; }
uptime_seconds() { read -r up rest </proc/uptime || return 1; echo "${up%%.*}"; }
pause() {
    left=$1
    while [ "$left" -gt 0 ]; do
        stopped && return 1
        sleep 1 9>&-
        left=$((left - 1))
    done
    return 0
}
terminate() {
    quit=1
    if [ -n "$worker" ]; then kill -TERM "$worker" 2>/dev/null || :; fi
}
trap terminate HUP INT TERM
run_worker() {
    stopped && return 0
    setsid /usr/bin/node ./run.cjs "$$" </dev/null &
    worker=$!
    wait "$worker"
    rc=$?
    if [ "$quit" = 1 ]; then wait "$worker" 2>/dev/null || :; fi
    # Only this worker's private process group; it may still contain orphaned
    # readers if the watcher was killed. Never signal by process name.
    if kill -TERM "-$worker" 2>/dev/null; then
        sleep 1 9>&-
        kill -KILL "-$worker" 2>/dev/null || :
        if kill -0 "-$worker" 2>/dev/null; then rc=78; fi
    fi
    worker=
    return "$rc"
}
watchdog
exit $?
