#!/usr/bin/env bash
# Nightly Postgres backup for the Machine Observatory. Dumps the running
# postgres container and ships the gzip off-box. Run from the deploy directory,
# e.g. via cron on the host:
#   0 3 * * *  cd /opt/observatory && ./deploy/backup.sh >> /var/log/mo-backup.log 2>&1
#
# Pick ONE off-box transport via env (a lost server must be recoverable):
#   BACKUP_SSH="u123456@u123456.your-storagebox.de"   # Hetzner Storage Box (SFTP)
#   BACKUP_S3="s3://your-bucket/observatory"           # S3-compatible (aws cli)
# RETAIN = how many dumps to keep on the Storage Box (default 14). For S3, use a
# bucket lifecycle rule (documented in the runbook).
set -euo pipefail

COMPOSE="docker compose -f docker-compose.prod.yml"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="observatory-${STAMP}.sql.gz"
OUT="/tmp/${FILE}"
RETAIN="${RETAIN:-14}"

echo "[$(date -u)] dumping observatory → ${FILE}"
$COMPOSE exec -T postgres pg_dump -U observatory observatory | gzip >"${OUT}"

if [ -n "${BACKUP_SSH:-}" ]; then
  echo "shipping to Storage Box ${BACKUP_SSH}"
  scp -q "${OUT}" "${BACKUP_SSH}:backups/${FILE}"
  # Keep the newest RETAIN dumps; prune the rest.
  ssh "${BACKUP_SSH}" \
    "ls -1t backups/observatory-*.sql.gz 2>/dev/null | tail -n +$((RETAIN + 1)) | xargs -r rm --" || true
elif [ -n "${BACKUP_S3:-}" ]; then
  echo "shipping to ${BACKUP_S3}"
  aws s3 cp "${OUT}" "${BACKUP_S3}/${FILE}"
  # Retention: configure an S3 lifecycle rule on the bucket (see runbook).
else
  echo "WARN: no BACKUP_SSH or BACKUP_S3 set — dump left at ${OUT}" >&2
  exit 0
fi

rm -f "${OUT}"
echo "[$(date -u)] backup ${STAMP} complete"
