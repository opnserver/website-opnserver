#!/usr/bin/env bash
#
# OPNServer - Wrapper Oficial de Produção (https://opnserver.com.br/install.sh)
#
# Uso:
#   curl -fsSL https://opnserver.com.br/install.sh | sudo bash
#   curl -fsSL https://opnserver.com.br/install.sh | sudo bash -s -- --version v1.0.0
#   curl -fsSL https://opnserver.com.br/install.sh | sudo bash -s -- --channel beta
#   curl -fsSL https://opnserver.com.br/install.sh | sudo bash -s -- --dry-run
#
set -euo pipefail

MANIFEST_BASE="https://opnserver.com.br/releases"
GITHUB_REPO="andrelinooficial/opnserver-latest"
GITHUB_API="https://api.github.com/repos/${GITHUB_REPO}"
GITHUB_WEB="https://github.com/${GITHUB_REPO}"

WORK_DIR=""

cleanup() {
    if [[ -n "${WORK_DIR}" && -d "${WORK_DIR}" ]]; then
        rm -rf "${WORK_DIR}"
    fi
}

download() {
    curl -fsSL --retry 3 --retry-delay 2 --connect-timeout 15 --max-time 300 -o "$2" "$1"
}

main() {
    if [[ "${EUID}" -ne 0 ]]; then
        printf '[ERRO] Execute como root: curl -fsSL https://opnserver.com.br/install.sh | sudo bash\n' >&2
        exit 1
    fi

    local channel="stable"
    local version=""
    local pass_args=("$@")

    local i=0
    while [[ "${i}" -lt "${#pass_args[@]}" ]]; do
        case "${pass_args[$i]}" in
            --channel)
                if [[ $((i + 1)) -lt "${#pass_args[@]}" ]]; then
                    channel="${pass_args[$((i + 1))]}"
                fi
                i=$((i + 2))
                ;;
            --version)
                if [[ $((i + 1)) -lt "${#pass_args[@]}" ]]; then
                    version="${pass_args[$((i + 1))]}"
                fi
                i=$((i + 2))
                ;;
            -h|--help)
                cat <<'EOF'
OPNServer - Instalador Oficial

Uso:
  curl -fsSL https://opnserver.com.br/install.sh | sudo bash
  curl -fsSL https://opnserver.com.br/install.sh | sudo bash -s -- --version v1.0.0
  curl -fsSL https://opnserver.com.br/install.sh | sudo bash -s -- --channel beta
  curl -fsSL https://opnserver.com.br/install.sh | sudo bash -s -- --dry-run
  curl -fsSL https://opnserver.com.br/install.sh | sudo bash -s -- --reset-admin-password
EOF
                exit 0
                ;;
            *)
                i=$((i + 1))
                ;;
        esac
    done

    WORK_DIR="$(mktemp -d /run/opnserver-bootstrap.XXXXXX)"
    chmod 0700 "${WORK_DIR}"
    trap cleanup EXIT

    local artifact_url=""
    local expected_sha=""

    if [[ -z "${version}" ]]; then
        local manifest_file="${WORK_DIR}/manifest.json"
        if download "${MANIFEST_BASE}/${channel}.json" "${manifest_file}" 2>/dev/null; then
            version="$(grep -oE '"version"[[:space:]]*:[[:space:]]*"[^"]+"' "${manifest_file}" | head -n1 | cut -d'"' -f4 || true)"
            artifact_url="$(grep -oE '"url"[[:space:]]*:[[:space:]]*"[^"]+"' "${manifest_file}" | head -n1 | cut -d'"' -f4 || true)"
            expected_sha="$(grep -oE '"sha256"[[:space:]]*:[[:space:]]*"[^"]+"' "${manifest_file}" | head -n1 | cut -d'"' -f4 || true)"
        fi
    fi

    if [[ -z "${version}" ]]; then
        local gh_file="${WORK_DIR}/gh.json"
        if [[ "${channel}" == "stable" ]]; then
            download "${GITHUB_API}/releases/latest" "${gh_file}" || {
                printf '[ERRO] Nenhuma release estável publicada ainda. Para testes, use beta.sh ou dev.sh.\n' >&2
                exit 1
            }
        else
            download "${GITHUB_API}/releases" "${gh_file}" || {
                printf '[ERRO] Não foi possível consultar as releases no GitHub.\n' >&2
                exit 1
            }
        fi
        version="$(grep -oE '"tag_name"[[:space:]]*:[[:space:]]*"[^"]+"' "${gh_file}" | head -n1 | cut -d'"' -f4 || true)"
    fi

    if [[ -z "${version}" ]]; then
        printf '[ERRO] Não foi possível resolver a versão do OPNServer.\n' >&2
        exit 1
    fi

    local tarball_name="opnserver-${version}.tar.gz"
    if [[ -z "${artifact_url}" ]]; then
        artifact_url="${GITHUB_WEB}/releases/download/${version}/${tarball_name}"
    fi

    printf '[OPNServer] Baixando release %s...\n' "${version}"
    local tarball_path="${WORK_DIR}/${tarball_name}"
    download "${artifact_url}" "${tarball_path}"

    if [[ -n "${expected_sha}" ]]; then
        local actual_sha
        actual_sha="$(sha256sum "${tarball_path}" | awk '{print $1}')"
        if [[ "${actual_sha}" != "${expected_sha}" ]]; then
            printf '[ERRO] Falha de integridade SHA-256! Esperado: %s | Obtido: %s\n' "${expected_sha}" "${actual_sha}" >&2
            exit 1
        fi
        printf '[OPNServer] Integridade SHA-256 validada com sucesso.\n'
    else
        local sums_path="${WORK_DIR}/SHA256SUMS"
        download "${artifact_url%/*}/SHA256SUMS" "${sums_path}" || {
            printf '[ERRO] Arquivo SHA256SUMS ausente para a release %s. Instalação abortada.\n' "${version}" >&2
            exit 1
        }
        (cd "${WORK_DIR}" && grep " ${tarball_name}\$" "${sums_path}" | sha256sum -c -) || {
            printf '[ERRO] Falha na verificação de integridade SHA256SUMS.\n' >&2
            exit 1
        }
    fi

    local extract_dir="${WORK_DIR}/release"
    mkdir -p "${extract_dir}"
    tar -xzf "${tarball_path}" -C "${extract_dir}"

    local release_root="${extract_dir}"
    local installer="${release_root}/scripts/install.sh"
    if [[ ! -f "${installer}" ]]; then
        local nested
        nested="$(find "${extract_dir}" -mindepth 1 -maxdepth 1 -type d | head -n1)"
        release_root="${nested}"
        installer="${release_root}/scripts/install.sh"
    fi

    [[ -f "${installer}" ]] || {
        printf '[ERRO] Instalador interno scripts/install.sh não encontrado no pacote %s.\n' "${tarball_name}" >&2
        exit 1
    }

    bash "${installer}" --source-dir "${release_root}" "${pass_args[@]}"
}

main "$@"
