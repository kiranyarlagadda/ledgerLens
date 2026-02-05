# LedgerLens (Local-Only Personal Finance Analyzer)

LedgerLens is a local-only finance analyzer that ingests exported statements, normalizes them, and provides spending, cashflow, net worth, and investing views. No live sync, no hosted services, no public exposure.

## Minimum Specs (MVP)
- 2 vCPU
- 2 GB RAM
- 10 GB disk + space for uploads (recommend 20–40 GB)

## Recommended Specs
- 4 vCPU
- 4–8 GB RAM
- 50 GB disk

## Load Profile Used For Estimates
- 5 accounts
- 50,000 transactions
- 12 imports/month
- Typical queries: last 90 days

## Expected Usage Targets (Rough)
- Idle: < 300 MB RAM (excluding Postgres cache)
- Under load: < 1.5 GB RAM peak, common charts < 1s

---

## 1) LXC Setup (Ubuntu on Proxmox)

### Create Container (example)
```bash
# On Proxmox host
pct create 110 local:vztmpl/ubuntu-22.04-standard_22.04-1_amd64.tar.zst \
  --hostname ledgerlens \
  --cores 2 \
  --memory 2048 \
  --rootfs local-lvm:10 \
  --net0 name=eth0,bridge=vmbr0,ip=dhcp

pct start 110
pct console 110
```

### Install Docker + Compose
```bash
sudo apt update
sudo apt install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
```

### Clone Repo
```bash
git clone <your-repo-url> ledgerlens
cd ledgerlens
```

### Environment File
Create `.env` (example):
```bash
LEDGERLENS_SESSION_SECRET=replace_with_32+_chars
LEDGERLENS_DATABASE_URL=postgres://ledgerlens:ledgerlens@127.0.0.1:5432/ledgerlens
LEDGERLENS_REDIS_URL=redis://127.0.0.1:6379
LEDGERLENS_BIND_ADDR=127.0.0.1
LEDGERLENS_ALLOW_PUBLIC_BIND=false
LEDGERLENS_ALLOW_LAN=false
LEDGERLENS_ALLOWED_CIDRS=
LEDGERLENS_TRUST_PROXY=false
LEDGERLENS_TRUST_PROXY_HOPS=
LEDGERLENS_TRUST_PROXY_CIDRS=
LEDGERLENS_SECURE_COOKIE=false
LEDGERLENS_UPLOAD_DIR=uploads
LEDGERLENS_STORE_RAW_ROWS=false
LEDGERLENS_UPLOAD_RETENTION_DAYS=0
```

### Start Services
```bash
docker compose up -d
npm install
npm -w apps/api run db:migrate
```

### Run Apps
```bash
# API
npm -w apps/api run dev

# Worker
npm -w apps/worker run dev

# Web
npm -w apps/web run dev
```

### Verify Health
```bash
curl -s http://127.0.0.1:3001/health
```

---

## 2) Running Locally Only

### Default: Bind to 127.0.0.1
- API and web bind to localhost only.
- The app refuses `0.0.0.0` unless explicitly allowed.
- `LEDGERLENS_TRUST_PROXY` is off by default.

### Access via SSH Tunnel
From your workstation:
```bash
ssh -L 3000:127.0.0.1:3000 user@lxc-ip
```
Then open `http://localhost:3000`.

### Optional LAN Mode (Explicit Opt-In)
Set:
- `LEDGERLENS_ALLOW_LAN=true`
- `LEDGERLENS_ALLOWED_CIDRS=192.168.1.0/24,10.0.0.0/24`

The API will reject requests outside the CIDR allowlist.

---

## 3) Performance Expectations

Under the load profile above:
- Idle memory: < 300 MB RAM (excluding Postgres cache)
- Dashboard queries: < 1s for common charts

What to tune first:
- Add/verify indexes on transaction filters
- Use pagination on large lists
- Reduce chart date range

---

## 4) Security Hardening Checklist

- Use a strong admin password; enable 2FA in future.
- File upload limits are enforced (25 MB default).
- Upload allowlist: `.csv`, `.ofx`, `.qfx`.
- CSV export sanitization prevents formula injection.
- No secrets in logs.
- If you enable `LEDGERLENS_TRUST_PROXY=true`, also set `LEDGERLENS_TRUST_PROXY_HOPS`
  or `LEDGERLENS_TRUST_PROXY_CIDRS` so the app only trusts known proxies.

### Backups
```bash
# Backup
pg_dump -U ledgerlens -d ledgerlens > backup.sql

# Restore
psql -U ledgerlens -d ledgerlens < backup.sql
```

### Update Routine
```bash
git pull
npm install
npm -w apps/api run db:migrate
# restart services
```

### Secret Rotation
- Update `LEDGERLENS_SESSION_SECRET`
- Restart API

---

## Privacy Mode

If you want to purge raw uploads:
- Set `LEDGERLENS_UPLOAD_RETENTION_DAYS` to a small value (for example `7`).
- The worker will delete old files from the uploads directory.
- Normalized rows and analytics remain intact.

Backups will include database data and any uploads still on disk.

---

## Local-Only Enforcement (Code-Level)

- Default bind is `127.0.0.1`.
- `0.0.0.0` is refused unless `LEDGERLENS_ALLOW_PUBLIC_BIND=true`.
- LAN bind requires `LEDGERLENS_ALLOW_LAN=true` and `LEDGERLENS_ALLOWED_CIDRS`.
- CIDR allowlist middleware rejects out-of-range requests.

---

## Notes

- For MVP, first-class CSV templates are built for:
  - Chase credit CSV
  - SoFi banking CSV
- Other institutions can use generic CSV mapping (future work).


---

## Tests

```bash
npm -w apps/worker run test
npm -w apps/api run test
```
