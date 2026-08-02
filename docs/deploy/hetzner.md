# Deploying the Machine Observatory on Hetzner

The whole backend runs on **one box** via `docker-compose.prod.yml` — Postgres +
indexer + worker + API, with Caddy terminating TLS. The Next.js frontend ships
separately to **Cloudflare**. This implements the architecture spec's "Cost and
hosting envelope" (single EU root server, Postgres colocated with the indexer,
Cloudflare frontend, under $100/month, RPC swappable via env).

The compose is host-agnostic; only the steps below are Hetzner-specific.

```
                 Cloudflare (frontend, OpenNext)  ─┐
                                                   │ HTTPS
  Hetzner box ──────────────────────────────────  ▼
   caddy :80/:443  ──►  api :3001 (read-only)
   postgres  ◄──  indexer (chain facts)  ,  worker (enrichment + migrations)
   (internal network only; nothing else publishes ports)
```

---

## 0. Credentials checklist (obtain before you start)

| Need | Where | ~Cost/mo |
|---|---|---|
| **Base archive RPC** (`PONDER_RPC_URL_8453`) | dRPC / Alchemy / Chainstack / Ankr, or Envio **HyperRPC** to speed the agent backfill | $0–49 |
| **Envio HyperSync token** (`HYPERSYNC_URL`) | envio.dev — required since 2025-11; for the one-shot x402 seed | ~$0 (one-shot) |
| **IPFS gateway** (`IPFS_GATEWAY`) | ipfs.io (default) / Pinata / Cloudflare | $0 |
| **x402scan totals endpoint** (`X402SCAN_TOTAL_URL`) | x402scan public API (optional; monitor no-ops if unset) | $0 |
| **Cloudflare account + domain** | frontend + DNS | ~$0 + ~$12/yr domain |
| **Hetzner server + Storage Box** | CPX31 (~€16) + BX11 Storage Box (~€4) | ~€20 |

**Total ≈ $25–70/mo**, comfortably under the <$100 envelope. The RPC is the only
real variable; the agent backfill (block 41663783 → head, ~7.7M blocks) is a
one-time RPC burst — budget for a paid tier or HyperRPC for that step.

---

## 1. Provision the server

- Create a **CPX31** (4 vCPU / 8 GB / 160 GB, EU region e.g. Falkenstein or
  Helsinki) in the Hetzner Cloud console. Ubuntu 24.04 LTS.
- Add your SSH public key during creation.
- Create a **Storage Box (BX11)** for backups; note its SFTP host/user.
- SSH in and create a non-root sudo user:

```bash
adduser observatory && usermod -aG sudo observatory
rsync --archive --chown=observatory:observatory ~/.ssh /home/observatory
```

## 2. Harden

```bash
# SSH: keys only
sudo sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
sudo sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config
sudo systemctl restart ssh

# Firewall: only SSH + HTTP + HTTPS
sudo ufw default deny incoming && sudo ufw default allow outgoing
sudo ufw allow 22/tcp && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp
sudo ufw enable

# fail2ban
sudo apt-get update && sudo apt-get install -y fail2ban
```

Postgres publishes **no** host port, so it is never reachable from the internet
regardless of the firewall — the firewall is defence in depth.

## 3. Install Docker & deploy the stack

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker observatory   # re-login to take effect

git clone <your-repo-url> /opt/observatory
cd /opt/observatory
cp .env.prod.example .env
chmod 600 .env
$EDITOR .env                          # fill in real values (see the example's comments)

docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps      # postgres healthy; api healthy
```

Verify only Caddy is exposed and the API answers through it:

```bash
sudo ss -tlnp | grep -E ':80|:443'     # only caddy
curl -s https://<API_PUBLIC_HOST>/health   # {"status":"ok"}
```

For updates later, just run `./deploy.sh` (git pull → build → up -d).

## 4. Frontend → Cloudflare

The web app is **not** on the box. From your workstation (or CI):

```bash
pnpm --filter @observatory/web deploy   # opennextjs-cloudflare build && deploy
```

- Point the site's DNS at Cloudflare (Pages/Workers).
- Set the web's API base to `https://<API_PUBLIC_HOST>`.
- **ACME vs Cloudflare proxy:** Caddy needs to answer the ACME challenge on the
  API host. Either **grey-cloud** the `<API_PUBLIC_HOST>` DNS record (DNS-only, so
  Caddy gets a real cert via HTTP-01), or give Caddy a **Cloudflare DNS-challenge**
  token. Grey-clouding the API host is the simplest.

## 5. Go-live run order (first light)

On a fresh box, in order:

1. **Postgres up** — `docker compose -f docker-compose.prod.yml up -d postgres`.
   The `enrichment` schema is created by the init mount.
2. **Worker** — starting it applies all migrations (`facilitator_wallets`,
   `archive`/`views` schemas, `commerce_class`, the classification/stats views,
   and the agent views). Confirm: `docker compose ... logs worker | grep "worker up"`.
3. **Seed x402 history** (one-shot, HyperSync):
   ```bash
   docker compose -f docker-compose.prod.yml exec worker \
     node_modules/.bin/tsx src/backfill/seed.ts
   ```
   Fills `archive.payments_archive` with pre-head Base history.
4. **Indexer** — `up -d indexer`. Ponder backfills the **agent identities from
   block 41663783** and **settlements from 48509900** to head. This is the
   RPC-heavy step; a public RPC will rate-limit (429) — use the paid/HyperRPC
   endpoint here. Watch: `docker compose ... logs -f indexer`.
5. **Daily jobs** run on the worker's cron (06:00 UTC): facilitator sync, commerce
   classification, x402scan reconciliation.

**Watch progress & verify before announcing:**

```bash
# row counts climbing
docker compose -f docker-compose.prod.yml exec postgres \
  psql -U observatory -d observatory -c \
  "select count(*) settlements from public.settlements; select count(*) agents from public.agents;"

# classified headline vs the raw superset
curl -s https://<API_PUBLIC_HOST>/stats | jq
```

Cross-check `x402Payments` / `x402VolumeUsd` against **x402scan** public totals
(agrees-with-reality bar). When they line up within ~1%, announce first light.

## 6. Backups & restore

Schedule the nightly dump (host cron), shipping off-box to the Storage Box:

```bash
# choose the transport in the environment the cron runs with:
export BACKUP_SSH="uXXXXXX@uXXXXXX.your-storagebox.de"   # or BACKUP_S3="s3://bucket/observatory"
export RETAIN=14
# crontab -e:
0 3 * * * cd /opt/observatory && BACKUP_SSH=... RETAIN=14 ./deploy/backup.sh >> /var/log/mo-backup.log 2>&1
```

**Restore** (from a chosen dump):

```bash
# 1. stop the writers so the DB is quiescent
docker compose -f docker-compose.prod.yml stop indexer worker api
# 2. fetch + restore into a fresh database
scp "$BACKUP_SSH:backups/observatory-<STAMP>.sql.gz" /tmp/
docker compose -f docker-compose.prod.yml exec -T postgres \
  psql -U observatory -d postgres -c "DROP DATABASE IF EXISTS observatory; CREATE DATABASE observatory;"
gunzip -c /tmp/observatory-<STAMP>.sql.gz | \
  docker compose -f docker-compose.prod.yml exec -T postgres psql -U observatory -d observatory
# 3. restart
docker compose -f docker-compose.prod.yml start indexer worker api
```

The dump/restore round-trip is verified to preserve row counts exactly.

## 7. Operations quick reference

| Task | Command |
|---|---|
| Status | `docker compose -f docker-compose.prod.yml ps` |
| Logs | `docker compose -f docker-compose.prod.yml logs -f <service>` |
| Deploy an update | `./deploy.sh` |
| Swap the RPC | edit `PONDER_RPC_URL_8453` in `.env` → `docker compose -f docker-compose.prod.yml up -d indexer` |
| Re-run classification | `docker compose ... exec worker node_modules/.bin/tsx -e "import('./src/jobs/commerce-class.js').then(m=>m.classifyCommerce())"` |

**Single box = single point of failure** by design at this scale; the mitigation
is the off-box nightly backup and this runbook — a lost server is rebuilt from
scratch here plus the latest dump. The API keeps serving from Postgres while the
indexer restarts (architecture: "API decoupled from indexer").
