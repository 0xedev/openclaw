---
title: Platform Deployment Guide
---

# Deploying the OpenClaw Managed Platform

This guide covers deploying the OpenClaw Managed Platform for production use.

## Quick Start (Local Development)

1. **Clone and Install**

```bash
git clone https://github.com/openclaw/openclaw.git
cd openclaw
pnpm install
```

2. **Configure OAuth**

Copy the example config:
```bash
cp .env.platform.example .env.platform
```

Edit `.env.platform` and add your OAuth credentials (see [OAuth Setup](#oauth-setup) below).

3. **Start the Platform**

```bash
source .env.platform
openclaw platform start
```

4. **Visit**

Open http://localhost:3000 in your browser.

## OAuth Setup

### GitHub OAuth

1. Go to https://github.com/settings/developers
2. Click **New OAuth App**
3. Fill in:
   - **Application name**: OpenClaw Platform
   - **Homepage URL**: `http://localhost:3000` (or your production URL)
   - **Authorization callback URL**: `http://localhost:3000/api/auth/callback/github`
4. Click **Register application**
5. Copy **Client ID** and generate a **Client secret**
6. Add to `.env.platform`:
   ```bash
   GITHUB_CLIENT_ID=your_client_id
   GITHUB_CLIENT_SECRET=your_client_secret
   ```

### Discord OAuth

1. Go to https://discord.com/developers/applications
2. Click **New Application**
3. Go to **OAuth2** → **General**
4. Add redirect URL: `http://localhost:3000/api/auth/callback/discord`
5. Copy **Client ID** and **Client Secret**
6. Add to `.env.platform`:
   ```bash
   DISCORD_CLIENT_ID=your_client_id
   DISCORD_CLIENT_SECRET=your_client_secret
   ```

### Google OAuth

1. Go to https://console.cloud.google.com/apis/credentials
2. Click **Create Credentials** → **OAuth client ID**
3. Choose **Web application**
4. Add authorized redirect URI: `http://localhost:3000/api/auth/callback/google`
5. Copy **Client ID** and **Client secret**
6. Add to `.env.platform`:
   ```bash
   GOOGLE_CLIENT_ID=your_client_id
   GOOGLE_CLIENT_SECRET=your_client_secret
   ```

## VPS Provider Setup

### Railway

1. Go to https://railway.app/account/tokens
2. Click **Create Token**
3. Copy the token
4. Add to `.env.platform`:
   ```bash
   RAILWAY_API_TOKEN=your_token
   ```

## Production Deployment

### Option 1: Docker

Create `Dockerfile.platform`:

```dockerfile
FROM node:22-alpine

WORKDIR /app

# Install pnpm
RUN npm install -g pnpm

# Copy package files
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Copy source
COPY . .

# Build
RUN pnpm build

# Expose port
EXPOSE 3000

# Start platform
CMD ["node", "dist/commands/platform.js"]
```

Build and run:

```bash
docker build -f Dockerfile.platform -t openclaw-platform .
docker run -p 3000:3000 --env-file .env.platform openclaw-platform
```

### Option 2: Railway (Deploy the Platform Itself)

Create `railway.toml`:

```toml
[build]
builder = "nixpacks"

[deploy]
startCommand = "openclaw platform start"

[variables]
PLATFORM_PORT = "3000"
```

Deploy:

```bash
railway up
```

Then set environment variables in Railway dashboard:
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `RAILWAY_API_TOKEN`
- `JWT_SECRET`

### Option 3: VPS (Ubuntu/Debian)

1. **Install Node.js 22+**

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
npm install -g pnpm
```

2. **Clone and Build**

```bash
git clone https://github.com/openclaw/openclaw.git
cd openclaw
pnpm install
pnpm build
```

3. **Configure Environment**

```bash
sudo nano /etc/openclaw-platform.env
```

Add all your environment variables.

4. **Create systemd Service**

```bash
sudo nano /etc/systemd/system/openclaw-platform.service
```

```ini
[Unit]
Description=OpenClaw Managed Platform
After=network.target

[Service]
Type=simple
User=openclaw
WorkingDirectory=/opt/openclaw
EnvironmentFile=/etc/openclaw-platform.env
ExecStart=/usr/bin/node dist/commands/platform.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

5. **Start Service**

```bash
sudo systemctl enable openclaw-platform
sudo systemctl start openclaw-platform
sudo systemctl status openclaw-platform
```

### Option 4: Reverse Proxy (Nginx + SSL)

```nginx
server {
    listen 443 ssl http2;
    server_name platform.openclaw.ai;

    ssl_certificate /etc/letsencrypt/live/platform.openclaw.ai/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/platform.openclaw.ai/privkey.pem;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name platform.openclaw.ai;
    return 301 https://$server_name$request_uri;
}
```

## Security Checklist

- [ ] Use HTTPS in production
- [ ] Set strong `JWT_SECRET` (32+ random characters)
- [ ] Update all OAuth callback URLs to production domain
- [ ] Enable database encryption if using PostgreSQL
- [ ] Add rate limiting (e.g., nginx limit_req)
- [ ] Configure firewall (allow only 80/443)
- [ ] Set up monitoring and logging
- [ ] Regular security updates
- [ ] Backup user database regularly
- [ ] Use environment secrets management (not .env files in production)

## Database Migration

For production, migrate from in-memory to PostgreSQL:

1. **Install PostgreSQL**

```bash
sudo apt install postgresql postgresql-contrib
```

2. **Create Database**

```bash
sudo -u postgres createdb openclaw_platform
sudo -u postgres psql -c "CREATE USER openclaw WITH PASSWORD 'secure_password';"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE openclaw_platform TO openclaw;"
```

3. **Update Config**

```bash
DATABASE_URL=postgresql://openclaw:secure_password@localhost:5432/openclaw_platform
```

4. **Implement Migrations**

(Future enhancement - currently uses in-memory storage)

## Monitoring

### Health Check

```bash
curl http://localhost:3000/health
```

Expected response:
```json
{"status":"healthy"}
```

### Logs

Check application logs:

```bash
# systemd
sudo journalctl -u openclaw-platform -f

# Docker
docker logs -f openclaw-platform

# PM2
pm2 logs openclaw-platform
```

## Troubleshooting

### OAuth Login Fails

1. Check callback URL matches exactly
2. Verify client ID and secret
3. Check OAuth app is enabled
4. Look at browser console for errors

### Instance Provisioning Fails

1. Verify VPS provider API token is valid
2. Check account has sufficient quota
3. Review VPS provider dashboard for errors
4. Check platform logs for detailed error messages

### Server Won't Start

1. Check all required env vars are set
2. Verify port 3000 is not in use
3. Check Node.js version (22+ required)
4. Review error logs

## Support

- Documentation: https://docs.openclaw.ai/platform
- GitHub Issues: https://github.com/openclaw/openclaw/issues
- Discord: https://discord.gg/openclaw
