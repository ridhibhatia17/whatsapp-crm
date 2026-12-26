# WhatsApp CRM — Service Reminders + Deal Campaigns

A full-stack starter for a showroom/customer communication system using React, Express and MongoDB. It supports simulation mode first and provides the backend structure needed for Meta WhatsApp Cloud API integration.

## Features
- JWT admin authentication
- Customer CRUD + CSV import
- Separate service/marketing opt-in and opt-out
- Service reminder rules and manual reminder run
- Marketing campaigns with audience filters
- Message templates with {{variables}}
- Simulation mode (no real WhatsApp messages)
- Message history and statuses
- WhatsApp webhook endpoint
- Dashboard analytics

## Prerequisites
- Node.js 20+
- MongoDB local or MongoDB Atlas

## Run
### Backend
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
Backend: http://localhost:5000

### Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend: http://localhost:5173

For a new database, set a unique `JWT_SECRET`, `ADMIN_EMAIL`, a private
`ADMIN_PASSWORD` of at least 15 characters, and `SEED_ADMIN=true` in
`backend/.env`. Run `npm run seed` from the backend folder once. Then
set `SEED_ADMIN=false` and remove the password from the environment file.
Skip seeding when connecting to an existing CRM database.

## CSV format
```csv
name,phone,vehicleModel,registrationNumber,purchaseDate,lastServiceDate,nextServiceDate,serviceOptIn,marketingOptIn
```

## WhatsApp modes
`WHATSAPP_MODE=simulation` is the default and records messages without sending them.

For Meta Cloud API, set:
- WHATSAPP_MODE=cloud
- WHATSAPP_ACCESS_TOKEN
- WHATSAPP_PHONE_NUMBER_ID
- WHATSAPP_API_VERSION
- WHATSAPP_VERIFY_TOKEN
- META_APP_SECRET

## Render deployment

Create a Docker Web Service from the repository root using the included
Dockerfile. The same service serves the React dashboard and Express API.
Set credentials in the host environment, including `MONGODB_URI`, a private
`JWT_SECRET` of at least 32 characters, and the WhatsApp settings above.
Use `/api/health` for the health check and the public HTTPS URL followed by
`/api/whatsapp/webhook` for the Meta callback. Set `FRONTEND_URL` to the
public origin. Keep `PAUSE_REMINDERS=true` until delivery and consent are
verified. Only one always-on instance should run scheduled reminders.

Templates used for business-initiated messages must exist/meet Meta's current WhatsApp Business requirements. Do not use browser automation or unofficial bulk senders.
