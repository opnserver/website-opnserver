#!/usr/bin/env bash
#
# OPNServer - Bootstrap Wrapper (https://opnserver.com.br/install.sh)
# Uso: curl -fsSL https://opnserver.com.br/install.sh | sudo bash
#
set -euo pipefail

RAW_INSTALLER_URL="https://raw.githubusercontent.com/andrelinooficial/opnserver-latest/main/installer/install.sh"

if [[ "${EUID}" -ne 0 ]]; then
    printf '[ERRO] Execute como root: curl -fsSL https://opnserver.com.br/install.sh | sudo bash\n' >&2
    exit 1
fi

command -v curl >/dev/null 2>&1 || {
    printf '[ERRO] curl não encontrado. Instale com: sudo apt-get update && sudo apt-get install -y curl\n' >&2
    exit 1
}

TMP_INSTALLER="$(mktemp /tmp/opnserver-install.XXXXXX.sh)"
trap 'rm -f "${TMP_INSTALLER}"' EXIT

printf '[OPNServer] Baixando instalador oficial...\n'
curl -fsSL "${RAW_INSTALLER_URL}" -o "${TMP_INSTALLER}"
chmod 700 "${TMP_INSTALLER}"

bash "${TMP_INSTALLER}"
