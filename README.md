# Digital Campus Notice and Event Aggregator (ASTU)

A secure, centralized, and verified web-based university information management system implemented from the project proposal.

## Architecture & Tech Stack
- **Frontend**: React + Vite (`client/`)
- **Backend**: Node.js + Express.js (`server/`)
- **Database**: **Neon PostgreSQL** (via `pg` and `DATABASE_URL` in `server/.env`), with an automatic local SQLite fallback (`node:sqlite`) when `DATABASE_URL` is not yet configured.

## Connecting Your Online Neon Database
1. Create a project in [Neon](https://neon.tech) and copy your PostgreSQL connection string (`postgresql://USER:PASSWORD@HOST/neondb?sslmode=require`).
2. Copy `server/.env.example` to `server/.env` and paste your `DATABASE_URL`:
   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@ep-your-host.aws.neon.tech/neondb?sslmode=require
   PORT=5000
   JWT_SECRET=your-secret-key
   ```
3. Start the backend server — it will automatically execute `server/src/db/neon_schema.sql` and seed initial ASTU departments, categories, demo accounts, and sample notices on your Neon database.

## Running Locally
In one terminal (Backend API on port `5000`):
```powershell
cd server
npm run dev
```

In a second terminal (React Frontend on port `5173`):
```powershell
cd client
npm run dev
```

## Running Automated API Tests
```powershell
cd server
npm test
```

## Demo Accounts (Password: `Password123!`)
| Role | Email | University ID |
|---|---|---|
| Student | `student@astu.edu.et` | `UGR/30645/15` |
| Publisher | `publisher@astu.edu.et` | `STF/1042/14` |
| Admin | `admin@astu.edu.et` | `ADM/0001/10` |

The system has three account roles: students browse verified notices, publishers submit and manage
their own notices, and administrators review submissions and manage portal settings. 
