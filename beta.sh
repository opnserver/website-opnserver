#!/usr/bin/env bash
#
# OPNServer - Wrapper do Canal Beta / Homologação (https://opnserver.com.br/beta.sh)
#
# Uso:
#   curl -fsSL https://opnserver.com.br/beta.sh | sudo bash
#
set -euo pipefail

main() {
    if [[ "${EUID}" -ne 0 ]]; then
        printf '[ERRO] Execute como root: curl -fsSL https://opnserver.com.br/beta.sh | sudo bash\n' >&2
        exit 1
    fi

    printf '[OPNServer] Canal BETA selecionado (pré-releases de homologação).\n'
    local tmp_wrapper
    tmp_wrapper="$(mktemp /run/opnserver-beta-wrapper.XXXXXX.sh)"
    trap 'rm -f "${tmp_wrapper}"' EXIT
    chmod 0700 "${tmp_wrapper}"

    curl -fsSL --retry 3 --retry-delay 2 --connect-timeout 15 \
        -o "${tmp_wrapper}" "https://opnserver.com.br/install.sh"
    bash "${tmp_wrapper}" --channel beta "$@"
}

main "$@"
