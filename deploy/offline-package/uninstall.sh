#!/usr/bin/env bash
set -euo pipefail

INSTALL_DIR="${INSTALL_DIR:-/opt/litellm}"
PURGE=0
REMOVE_IMAGES=0
REMOVE_INSTALL_DIR=0
ASSUME_YES=0

log() { printf '%s\n' "$*"; }
warn() { printf '警告: %s\n' "$*" >&2; }
die() { printf '错误: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
用法: ./uninstall.sh [选项]

  默认        停止并移除容器，保留数据目录与镜像
  --purge     同时删除数据与 .env（不可恢复），保留安装目录
  --remove-images  删除编排文件引用的全部镜像
  --all       完全卸载：数据、.env、镜像与安装目录一并清除
  --yes       非交互确认
  -h, --help  显示帮助
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dir) INSTALL_DIR="$2"; shift 2 ;;
    --purge) PURGE=1; shift ;;
    --remove-images) REMOVE_IMAGES=1; shift ;;
    --all) PURGE=1; REMOVE_IMAGES=1; REMOVE_INSTALL_DIR=1; shift ;;
    --yes) ASSUME_YES=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "未知参数: $1（-h 查看帮助）" ;;
  esac
done

[[ "${EUID}" -eq 0 ]] || die "请使用 root 运行"
cd "${INSTALL_DIR}" 2>/dev/null || die "安装目录不存在: ${INSTALL_DIR}"

source "${INSTALL_DIR}/scripts/_lib.sh"

if [[ "${ASSUME_YES}" -eq 0 && ( "${PURGE}" -eq 1 || "${REMOVE_INSTALL_DIR}" -eq 1 ) ]]; then
  if [[ "${REMOVE_INSTALL_DIR}" -eq 1 ]]; then
    read -r -p "将删除 ${INSTALL_DIR} 下的数据、.env、镜像与整个安装目录，确认继续？[y/N] " reply
  else
    read -r -p "将删除 ${INSTALL_DIR}/data 与 .env，确认继续？[y/N] " reply
  fi
  [[ "${reply}" == "y" || "${reply}" == "Y" ]] || die "已取消"
fi

log "==> 停止并移除容器"
if litellm_compose_is_available; then
  litellm_compose down --remove-orphans || warn "容器移除失败，可能已不存在"
fi

if [[ "${REMOVE_IMAGES}" -eq 1 ]]; then
  log "==> 删除镜像"
  if litellm_compose_is_available; then
    mapfile -t images < <(litellm_compose config --images 2>/dev/null || true)
  else
    mapfile -t images < <(grep -E '^[[:space:]]*image:' "${INSTALL_DIR}/docker-compose.yml" | awk '{print $2}' | tr -d '"' || true)
  fi
  for image in "${images[@]}"; do
    [[ -n "${image}" ]] && docker rmi "${image}" >/dev/null 2>&1 || true
  done
fi

if [[ "${PURGE}" -eq 1 ]]; then
  log "==> 删除数据与配置"
  rm -rf "${INSTALL_DIR}/data" "${INSTALL_DIR}/.env" "${INSTALL_DIR}/images"
fi

log "已卸载（数据目录保留: $([[ "${PURGE}" -eq 1 ]] && echo 否 || echo 是)）"

if [[ "${REMOVE_INSTALL_DIR}" -eq 1 ]]; then
  [[ -n "${INSTALL_DIR}" && "${INSTALL_DIR}" != "/" ]] || die "拒绝删除安装目录: ${INSTALL_DIR}"
  log "==> 删除安装目录 ${INSTALL_DIR}"
  cd /
  rm -rf -- "${INSTALL_DIR}"
fi
