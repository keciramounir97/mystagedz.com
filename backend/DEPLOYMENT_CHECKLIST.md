# Backend Deployment Checklist for cPanel

## Files to Upload to /home/cqsbyktk/newbackend/backend

### Required Files (✓ = Present)

- ✓ `.htaccess` - Phusion Passenger configuration
- ✓ `server.js` - Entry point for Node.js app
- ✓ `package.json` - Dependencies list
- ✓ `package-lock.json` - Locked dependency versions
- ✓ `dist/` - Compiled TypeScript (16 items)
  - ✓ `dist/index.js` - Main application file
  - ✓ `dist/auth/` - Authentication module
  - ✓ `dist/data/` - Data module
  - ✓ `dist/middleware/` - Express middleware
  - ✓ `dist/routes/` - API routes
  - ✓ `dist/services/` - Business logic services
  - ✓ `dist/types/` - TypeScript types
  - ✓ `dist/utils/` - Utility functions
- ✓ `uploads/` - File upload directory (22 items)
- ✓ `logs/` - Log files directory
- ✓ `Passenger.json` - Passenger configuration
- ✓ `.env` - Environment variables (update with production values)

### Files NOT Required (development only)

- `src/` - TypeScript source code (not needed in production)
- `tsconfig.json` - TypeScript config (not needed in production)
- `build-production.js` - Build script (not needed in production)
- `create-missing-tables.js` - Database setup (not needed in production)
- `create-persistence-tables.js` - Database setup (not needed in production)
- `update-schema.js` - Database update (not needed in production)
- `production-server.js` - Alternative server (not needed)
- `backend.zip` - Archive (not needed)
- `env.production.template` - Template (use ENV_PRODUCTION_TEMPLATE.txt)
- `public/` - Empty directory (not needed)
- `scripts/` - Build scripts (not needed)

## Pre-Deployment Steps

### 1. Update .env with Production Values

Copy values from `ENV_PRODUCTION_TEMPLATE.txt` to `.env` and update:

**Database Credentials:**
- Get from cPanel → MySQL Databases
- Update DB_USER, DB_PASSWORD, DB_NAME

**JWT Secrets:**
- Generate secure random strings (minimum 32 characters)
- Update JWT_SECRET and JWT_REFRESH_SECRET

**SMTP Credentials:**
- Already provided: adminrh@mystagedz.com / admin2026$
- Update if needed

**CORS:**
- Set CORS_ORIGIN=https://mystagedz.com

### 2. Build TypeScript (if not already built)

```bash
cd backend
npm run build
```

### 3. Install Dependencies on Server

SSH into server and run:
```bash
cd /home/cqsbyktk/newbackend/backend
npm install --production
```

### 4. Set File Permissions

```bash
chmod 755 /home/cqsbyktk/newbackend/backend
chmod 644 /home/cqsbyktk/newbackend/backend/.htaccess
chmod 600 /home/cqsbyktk/newbackend/backend/.env
chmod 755 /home/cqsbyktk/newbackend/backend/server.js
```

### 5. Create Required Directories

```bash
mkdir -p /home/cqsbyktk/newbackend/backend/tmp
mkdir -p /home/cqsbyktk/newbackend/backend/logs
mkdir -p /home/cqsbyktk/newbackend/backend/uploads
```

### 6. Restart Passenger

Create restart file:
```bash
touch /home/cqsbyktk/newbackend/backend/tmp/restart.txt
```

Or restart via cPanel → Setup Node.js App → Restart

## Post-Deployment Verification

### 1. Check Health Endpoint

Test in browser:
- `https://backend.mystagedz.com/health`
- `https://backend.mystagedz.com/api/health`

Expected response:
```json
{
  "success": true,
  "status": "ok",
  "database": "connected"
}
```

### 2. Check Error Logs

```bash
tail -f /home/cqsbyktk/newbackend/backend/logs/error.log
tail -f /home/cqsbyktk/newbackend/backend/logs/passenger-error.log
```

### 3. Check Passenger Logs

Via cPanel:
- Setup Node.js App → View Logs

### 4. Test API Endpoint

Test: `https://backend.mystagedz.com/api/auth/me`
Expected: 401 Unauthorized (if not logged in) or 200 with user data

## Troubleshooting

### 500 Internal Server Error

1. **Check PassengerAppRoot path**
   - Verify `/home/cqsbyktk/newbackend/backend` matches actual server path
   - Update .htaccess if needed

2. **Check error logs**
   - Look for specific error messages
   - Common errors: database connection, missing modules, syntax errors

3. **Verify database credentials**
   - Test database connection from cPanel
   - Check DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME

4. **Check Node.js version**
   - Ensure server has Node.js 18+
   - Update via cPanel if needed

5. **Verify dependencies installed**
   - Run `npm install --production` on server
   - Check node_modules folder exists

### Health Returns 503 Degraded

**Cause:** Database not connected
- Check database credentials in .env
- Ensure database exists in cPanel
- Verify database is accessible from server
- Check MySQL service is running

### CORS Errors

**Cause:** Frontend can't access backend
- Update CORS_ORIGIN in .env to `https://mystagedz.com`
- Ensure backend .htaccess has CORS headers
- Check frontend .htaccess redirects to backend correctly

## Deployment Summary

**Server Path:** `/home/cqsbyktk/newbackend/backend`
**Subdomain:** `backend.mystagedz.com`
**Frontend Domain:** `mystagedz.com`

**Files to Upload:**
1. `.htaccess`
2. `server.js`
3. `package.json`
4. `package-lock.json`
5. `dist/` (entire folder)
6. `uploads/` (entire folder)
7. `.env` (with production values)
8. `logs/` (create if not exists)
9. `Passenger.json`

**After Upload:**
1. Run `npm install --production` on server
2. Set file permissions
3. Create tmp directory
4. Restart Passenger
5. Test health endpoint
6. Check error logs if issues
