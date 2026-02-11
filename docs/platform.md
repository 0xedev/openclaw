---
title: Managed Platform
---

# ClawdBot Managed Platform

The ClawdBot Managed Platform enables non-technical users to deploy and manage ClawdBot instances through a web interface with social login. No command-line experience or VPS management required.

## What is the Managed Platform?

The Managed Platform is a wrapper service that:

- **Provides social authentication** (GitHub, Discord, Google)
- **Automates Docker container provisioning** on a shared VPS or dedicated servers
- **Manages instance lifecycle** (create, monitor, delete)
- **Offers a user dashboard** to view and control all your bot instances

## Architecture

The platform uses **Docker containers** to isolate each user's bot instance on a shared infrastructure:

```
┌─────────────────────────────────────────────┐
│           Platform Server                    │
│  ┌────────────────────────────────────────┐ │
│  │ OAuth + JWT Auth                       │ │
│  │ REST API + Dashboard                   │ │
│  └────────────────────────────────────────┘ │
└─────────────┬───────────────────────────────┘
              │
              ▼
┌─────────────────────────────────────────────┐
│           Docker Host (VPS)                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│  │Container │  │Container │  │Container │  │
│  │ User 1   │  │ User 2   │  │ User 3   │  │
│  │ Bot      │  │ Bot      │  │ Bot      │  │
│  └──────────┘  └──────────┘  └──────────┘  │
│                                             │
│  Resource limits: 512MB RAM, CPU shares    │
│  Isolated networks, auto-restart           │
└─────────────────────────────────────────────┘
```

**Benefits of this approach:**
- ✅ Much cheaper than separate VPS per user
- ✅ Easier to manage and scale
- ✅ Better resource utilization
- ✅ Isolated execution environment per user
- ✅ Automatic restart policies

## Key Features

### For End Users

- ✅ **No Technical Skills Required** - Simple web UI for everything
- ✅ **Social Login** - Sign in with GitHub, Discord, or Google
- ✅ **One-Click Deploy** - Launch bot instances with a button click
- ✅ **Instance Management** - View status, domains, and credentials
- ✅ **Multiple Instances** - Run several bots under one account

### For Platform Operators

- ✅ **OAuth Integration** - Built-in support for GitHub, Discord, Google
- ✅ **VPS Automation** - Docker container orchestration + Hetzner Cloud API
- ✅ **JWT Authentication** - Secure API access for dashboard
- ✅ **Instance Isolation** - Each user gets separate bot instances
- ✅ **Simple Deployment** - Run as a standalone service

## Architecture

```
┌──────────────┐
│   Browser    │
│  (End User)  │
└──────┬───────┘
       │
       │ HTTPS
       ▼
┌──────────────────────┐
│  Platform Server     │
│  ┌────────────────┐  │
│  │ OAuth Handlers │  │
│  │ JWT Auth       │  │
│  │ REST API       │  │
│  │ Dashboard UI   │  │
│  └────────────────┘  │
└──────┬───────────────┘
       │
       │ API Calls
       ▼
┌──────────────────────┐
│  VPS Provider API    │
│  (Railway, etc.)     │
└──────┬───────────────┘
       │
       │ Provisions
       ▼
┌──────────────────────┐
│  ClawdBot Instances  │
│  ┌────────────────┐  │
│  │ Instance #1    │  │
│  │ Instance #2    │  │
│  │ Instance #3    │  │
│  └────────────────┘  │
└──────────────────────┘
```

## Setup Guide

### Prerequisites

1. **OAuth App Credentials** (at least one):
   - GitHub OAuth App: https://github.com/settings/developers
   - Discord OAuth2: https://discord.com/developers/applications
   - Google OAuth2: https://console.cloud.google.com/apis/credentials

2. **VPS Provider API Token**:
   - Railway: https://railway.app/account/tokens

### Environment Variables

Set these environment variables to configure the platform:

```bash
# OAuth Providers (configure at least one)
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret
GITHUB_CALLBACK_URL=http://localhost:3000/api/auth/callback/github

DISCORD_CLIENT_ID=your_discord_client_id
DISCORD_CLIENT_SECRET=your_discord_client_secret
DISCORD_CALLBACK_URL=http://localhost:3000/api/auth/callback/discord

GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/callback/google

# VPS Providers (configure at least one)
RAILWAY_API_TOKEN=your_railway_api_token
RAILWAY_TEMPLATE_ID=optional_template_id

# Server Configuration
PLATFORM_PORT=3000
JWT_SECRET=your_random_secret_key
JWT_EXPIRES_IN=7d

# Database (optional, uses in-memory by default)
DATABASE_URL=postgresql://user:pass@host:5432/dbname
```

### Quick Start

1. **Install Dependencies**

```bash
pnpm install
```

2. **Configure OAuth Apps**

For GitHub:
- Go to https://github.com/settings/developers
- Click "New OAuth App"
- Set callback URL to `http://localhost:3000/api/auth/callback/github`
- Copy Client ID and Secret

For Discord:
- Go to https://discord.com/developers/applications
- Click "New Application"
- Go to OAuth2 → Add Redirect: `http://localhost:3000/api/auth/callback/discord`
- Copy Client ID and Secret

3. **Set Environment Variables**

```bash
export GITHUB_CLIENT_ID=<your-client-id>
export GITHUB_CLIENT_SECRET=<your-client-secret>
export DOCKER_HOST=tcp://localhost:2375
```

4. **Start the Platform Server**

```bash
openclaw platform start
```

5. **Open in Browser**

Visit `http://localhost:3000` to see the landing page.

## User Flow

### 1. Login

- User visits the platform landing page
- Clicks "Continue with GitHub" (or Discord/Google)
- Completes OAuth flow
- Gets redirected to dashboard with JWT token

### 2. Create Instance

- User clicks "Create New Instance" button
- Enters instance name (e.g., "my-bot")
- Selects VPS provider (Railway)
- Selects region
- Clicks "Create Instance"

### 3. Instance Provisioning

Behind the scenes, the platform:
- Calls Railway API to create a new project
- Sets environment variables (SETUP_PASSWORD, OPENCLAW_GATEWAY_TOKEN)
- Attaches volume for persistence
- Returns instance details to user

### 4. Setup Bot

- User waits for instance to provision (status: "provisioning" → "running")
- Platform shows instance domain (e.g., `https://xyz.up.railway.app`)
- User clicks "Setup" to open `/setup` wizard
- Enters tokens for Telegram/Discord/WhatsApp
- Bot is ready!

### 5. Manage Instances

- Dashboard shows all user's instances
- Click "Open Control UI" to access the bot
- Click "Refresh Status" to update health check
- Monitor multiple bots from one dashboard

## API Reference

### Authentication

All API endpoints (except `/api/auth/*` and `/health`) require a JWT token:

```
Authorization: Bearer <jwt-token>
```

### Endpoints

#### `GET /api/auth/login/:provider`

Initiates OAuth flow for the specified provider.

**Parameters:**
- `provider`: `github`, `discord`, or `google`

**Response:**
- Redirects to OAuth provider

#### `GET /api/auth/callback/:provider`

Handles OAuth callback and issues JWT token.

**Parameters:**
- `provider`: `github`, `discord`, or `google`
- `code`: OAuth authorization code
- `state`: OAuth state parameter

**Response:**
- Redirects to `/dashboard?token=<jwt>`

#### `POST /api/instances`

Creates a new ClawdBot instance.

**Request Body:**
```json
{
  "name": "my-bot",
  "provider": "railway",
  "region": "us-west1"
}
```

**Response:**
```json
{
  "id": "abc123",
  "name": "my-bot",
  "status": "provisioning",
  "vpsProvider": "railway",
  "domain": null,
  "setupPassword": "generated-password",
  "gatewayToken": "generated-token",
  "createdAt": "2026-02-11T17:00:00Z"
}
```

#### `GET /api/instances`

Lists all instances for the authenticated user.

**Response:**
```json
{
  "instances": [
    {
      "id": "abc123",
      "name": "my-bot",
      "status": "running",
      "domain": "https://xyz.up.railway.app",
      ...
    }
  ]
}
```

#### `GET /api/instances/:id`

Gets details for a specific instance.

#### `POST /api/instances/:id/refresh`

Refreshes instance status by querying the VPS provider.

#### `GET /api/user`

Returns current user information.

## Deployment

### Production Deployment

1. **Use HTTPS** - Enable TLS for the platform server
2. **Secure JWT Secret** - Use a strong random secret
3. **Database** - Use PostgreSQL instead of in-memory storage
4. **Domain Names** - Set proper callback URLs for OAuth
5. **Rate Limiting** - Add rate limits to API endpoints

### Docker Example

```dockerfile
FROM node:22-alpine

WORKDIR /app

COPY package.json pnpm-lock.yaml ./
RUN npm install -g pnpm && pnpm install

COPY . .
RUN pnpm build

ENV PLATFORM_PORT=3000
EXPOSE 3000

CMD ["node", "dist/commands/platform.js"]
```

### Railway Deployment

The platform itself can run on Railway:

```yaml
# railway.toml
[build]
builder = "nixpacks"

[deploy]
startCommand = "openclaw platform start"

[variables]
PLATFORM_PORT = "3000"
# Add OAuth and VPS credentials as environment variables
```

## Security Considerations

1. **OAuth Security**
   - Use HTTPS for production
   - Set strict callback URLs
   - Rotate client secrets regularly

2. **JWT Tokens**
   - Use strong random secret
   - Set reasonable expiration (7d default)
   - Implement token refresh if needed

3. **VPS API Tokens**
   - Store securely (env vars or secrets manager)
   - Use scoped tokens when possible
   - Rotate regularly

4. **Instance Isolation**
   - Each user gets separate instances
   - No cross-user access
   - Validate ownership on all operations

## Troubleshooting

### OAuth Login Fails

- Check OAuth app callback URL matches platform URL
- Verify client ID and secret are correct
- Check OAuth app is enabled

### Instance Provisioning Fails

- Verify VPS provider API token is valid
- Check account has sufficient quota/credits
- Review VPS provider API logs

### Instance Not Accessible

- Wait for provisioning to complete (can take 2-5 minutes)
- Click "Refresh Status" to update
- Check VPS provider dashboard for errors

## Roadmap

- [x] GitHub OAuth
- [x] Railway provisioning
- [ ] Discord OAuth
- [ ] Google OAuth
- [ ] Northflank provisioning
- [ ] Fly.io provisioning
- [ ] PostgreSQL storage
- [ ] Instance deletion
- [ ] Usage analytics
- [ ] Billing integration
- [ ] Team accounts
- [ ] Custom domains

## Support

- Documentation: https://docs.openclaw.ai
- GitHub Issues: https://github.com/openclaw/openclaw/issues
- Discord: https://discord.gg/openclaw
