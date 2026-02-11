# OpenClaw Managed Platform

This directory contains the managed platform implementation for deploying ClawdBot instances for non-technical users.

## Overview

The managed platform provides:

- **OAuth Authentication** - Social login via GitHub, Discord, Google
- **VPS Provisioning** - Automated deployment on Railway, Northflank, etc.
- **Instance Management** - Dashboard to create and monitor bot instances
- **User Isolation** - Each user gets their own separate instances

## Architecture

```
src/platform/
├── types.ts          # TypeScript type definitions
├── store.ts          # In-memory data store (users, instances, sessions)
├── oauth.ts          # OAuth provider implementations
├── provisioner.ts    # VPS provisioning (Railway API)
├── service.ts        # Core platform service logic
├── server.ts         # HTTP server and REST API
├── landing.html      # User-facing landing page
├── dashboard.html    # Instance management dashboard
├── index.ts          # Module exports
└── store.test.ts     # Unit tests
```

## Quick Start

### 1. Configure OAuth

Create OAuth applications:

- **GitHub**: https://github.com/settings/developers
- **Discord**: https://discord.com/developers/applications
- **Google**: https://console.cloud.google.com/apis/credentials

### 2. Set Environment Variables

```bash
# GitHub OAuth
export GITHUB_CLIENT_ID=your_client_id
export GITHUB_CLIENT_SECRET=your_client_secret

# Railway API (for provisioning)
export RAILWAY_API_TOKEN=your_railway_token

# Server config
export PLATFORM_PORT=3000
```

### 3. Start the Server

```bash
pnpm openclaw platform start
```

### 4. Open in Browser

Visit http://localhost:3000

## API Endpoints

### Authentication

- `GET /api/auth/login/:provider` - Start OAuth flow
- `GET /api/auth/callback/:provider` - OAuth callback handler

### Instance Management

- `POST /api/instances` - Create new instance
- `GET /api/instances` - List user's instances
- `GET /api/instances/:id` - Get instance details
- `POST /api/instances/:id/refresh` - Refresh instance status

### User

- `GET /api/user` - Get current user info

### Health

- `GET /health` - Health check

## Testing

Run unit tests:

```bash
pnpm test src/platform/store.test.ts
```

## Documentation

Full documentation: [docs/platform.md](../../docs/platform.md)

## Security

- JWT tokens for API authentication
- OAuth state parameter for CSRF protection
- Instance ownership validation
- Secure credential generation

## Future Enhancements

- [ ] PostgreSQL storage (replace in-memory store)
- [ ] Additional VPS providers (Northflank, Fly.io)
- [ ] Instance deletion
- [ ] Team accounts
- [ ] Usage analytics
- [ ] Billing integration
