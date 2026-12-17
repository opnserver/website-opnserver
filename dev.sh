#!/usr/bin/env bash
#
# OPNServer - Wrapper de Desenvolvimento (https://opnserver.com.br/dev.sh)
# Instala diretamente da branch 'develop' para testes rápidos em laboratório.
# NÃO UTILIZAR EM SERVIDORES DE PRODUÇÃO.
#
# Uso:
#   curl -fsSL https://opnserver.com.br/dev.sh | sudo bash
#
set -euo pipefail

GITHUB_REPO="andrelinooficial/opnserver-latest"
DEV_BRANCH="develop"
WORK_DIR=""

cleanup() {
    if [[ -n "${WORK_DIR}" && -d "${WORK_DIR}" ]]; then
        rm -rf "${WORK_DIR}"
    fi
}

main() {
    if [[ "${EUID}" -ne 0 ]]; then
        printf '[ERRO] Execute como root: curl -fsSL https://opnserver.com.br/dev.sh | sudo bash\n' >&2
        exit 1
    fi

    echo "=========================================================================="
    echo " [AVISO] INSTALADOR DE DESENVOLVIMENTO — OPNServer (branch: ${DEV_BRANCH})"
    echo " NÃO USE ESTE SCRIPT EM PRODUÇÃO! Para produção use install.sh."
    echo "=========================================================================="

    WORK_DIR="$(mktemp -d /run/opnserver-dev-bootstrap.XXXXXX)"
    chmod 0700 "${WORK_DIR}"
    trap cleanup EXIT

    local tarball="${WORK_DIR}/develop.tar.gz"
    local src_dir="${WORK_DIR}/src"
    mkdir -p "${src_dir}"

    printf '[OPNServer DEV] Baixando branch %s...\n' "${DEV_BRANCH}"
    curl -fsSL --retry 3 --retry-delay 2 --connect-timeout 15 --max-time 300 \
        -o "${tarball}" "https://github.com/${GITHUB_REPO}/archive/refs/heads/${DEV_BRANCH}.tar.gz"

    tar -xzf "${tarball}" -C "${src_dir}" --strip-components=1

    [[ -f "${src_dir}/scripts/install.sh" ]] || {
        printf '[ERRO] scripts/install.sh não encontrado na branch %s.\n' "${DEV_BRANCH}" >&2
        exit 1
    }

    bash "${src_dir}/scripts/install.sh" --source-dir "${src_dir}" "$@"
}

main "$@"
