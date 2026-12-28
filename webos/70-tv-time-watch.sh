#!/bin/sh
# TV Time Watch 1.2.0. Install once as init.d/70-tv-time-watch.
umask 077
PATH=/usr/bin:/bin:/usr/sbin:/sbin
export PATH
base=/var/lib/webosbrew/tv-time-watch
ui=/media/developer/apps/usr/palm/applications/com.local.tvtimewatch
[ -d "$base" ] && [ ! -L "$base" ] && [ -d "$base/data" ] && [ ! -L "$base/data" ] || exit 0
[ -f "$base/data/provisioned" ] && [ ! -e "$base/data/STOP" ] || exit 0
(
    cd "$base" || exit 78
    printf '%s  SHA256SUMS\n' '@MANIFEST_SHA256@' | sha256sum -c - >/dev/null || exit 78
    sha256sum -c SHA256SUMS >/dev/null || exit 78
    tries=60
    while [ "$tries" -gt 0 ]; do
        [ ! -e data/STOP ] || exit 0
        if [ -x /usr/bin/node ] && [ -f "$ui/appinfo.json" ] && [ -f /var/run/nyx/os_info.json ]; then
            /usr/bin/node src/installed-ui.cjs || exit 78
            (cd "$ui" && sha256sum -c "$base/UI.SHA256SUMS" >/dev/null) || exit 78
            [ ! -e data/STOP ] || exit 0
            exec /bin/sh src/supervise.sh
        fi
        tries=$((tries - 1))
        sleep 2
    done
    exit 78
) </dev/null >/dev/null 2>&1 &
exit 0
