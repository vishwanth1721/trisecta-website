# TriSecta Corporate Portfolio Website

Professional multi-page corporate website for **TriSecta** with a secure admin dashboard and editable content.

## Features
- Premium handcrafted dark + light tech design
- Pages: Home, About, Services, Portfolio, Process, Contact
- Responsive layout for desktop/tablet/mobile
- SEO-friendly semantic structure + meta tags + robots/sitemap
- WhatsApp floating action button and contact links
- Instagram placeholder icon link (editable)
- Contact form with spam protection:
  - Honeypot field
  - Minimum fill-time validation
  - IP-based rate limiting
- Security headers and HTTPS compatibility
- Fast static asset delivery and browser caching

## Admin Dashboard
- URL: `/admin`
- Default credentials:
  - Username: `admin`
  - Password: `TriSecta@2026`
- Admin can edit full site content (services, portfolio, text blocks, process, contact) through JSON editor.

## Production Security Setup
Set secure environment variables in production:
- `ADMIN_USER`
- `ADMIN_SALT`
- `ADMIN_PASS_HASH`

Generate hash using Node REPL:
```js
const crypto=require('crypto');
crypto.pbkdf2Sync('YOUR_PASSWORD','YOUR_SALT',120000,32,'sha256').toString('hex')
```

## Run
1. Install Node.js (18+ recommended).
2. From project root, run:
```bash
node server.js
```
3. Open:
- `http://localhost:3000/`
- `http://localhost:3000/admin`

## Content Storage
- Editable content: `public/content.json`
- Contact submissions: `public/messages.json`
