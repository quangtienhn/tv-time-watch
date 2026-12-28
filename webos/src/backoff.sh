# POSIX sh. The caller supplies run_worker, uptime_seconds, pause and stopped.
watchdog() {
    failures=0
    while ! stopped; do
        start=$(uptime_seconds) || return 78
        run_worker
        result=$?
        case $result in 0|78) return "$result" ;; esac
        stopped && return 0
        end=$(uptime_seconds) || return 78
        if [ "$((end - start))" -ge 300 ]; then failures=0; fi
        failures=$((failures + 1))
        case $failures in
            1) delay=2 ;; 2) delay=5 ;; 3) delay=15 ;; 4) delay=60 ;;
            *) return 70 ;;
        esac
        pause "$delay" || return 0
    done
    return 0
}
