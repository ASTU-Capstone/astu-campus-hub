<h1 align="center">ASTU Pulse</h1>

<p align="center">
  <strong>Campus notices, academic deadlines, and events at Adama Science and Technology University</strong>
</p>

<p align="center">
  English &nbsp;·&nbsp; Afaan Oromoo &nbsp;·&nbsp; አማርኛ
</p>

<p align="center">
  <a href="#product-tour">Product tour</a> &nbsp;·&nbsp;
  <a href="#quick-start">Quick start</a> &nbsp;·&nbsp;
  <a href="#database-setup">Database setup</a> &nbsp;·&nbsp;
  <a href="#development">Development</a>
</p>

![ASTU Pulse homepage with campus search, department filters, and priority announcements](doc/screenshots/home.jpg)

ASTU Pulse helps students find official university updates and see what needs their attention next. Visitors can browse published notices without signing in. University staff can publish announcements, manage corrections, and review activity from dedicated workspaces.

## Product tour

| Explore | What you can do |
| --- | --- |
| **Notice feed** | Search by keyword, department, or issuing office. Filter by category and sort by priority or publication date. |
| **Campus calendar** | Select a marked date, browse upcoming and past events, and open the original announcement. |
| **Student dashboard** | Check unread notifications, recent notices, and upcoming deadlines alongside your profile. |
| **Publisher workspace** | Publish directly, mark important notices, and search, edit, or withdraw your own announcements. |
| **Administrator workspace** | Review pending submissions, manage accounts and roles, organize departments and categories, and inspect activity logs. |

| [Campus calendar](doc/screenshots/events.jpg) | [Student dashboard](doc/screenshots/student.jpg) |
| :---: | :---: |
| [![Monthly calendar and dated event list](doc/screenshots/events.jpg)](doc/screenshots/events.jpg) | [![Student overview with recent notices and a personal agenda](doc/screenshots/student.jpg)](doc/screenshots/student.jpg) |
| **[Publisher workspace](doc/screenshots/publisher.jpg)** | **[Administrator workspace](doc/screenshots/admin.jpg)** |
| [![Publisher tools for searching and managing notices](doc/screenshots/publisher.jpg)](doc/screenshots/publisher.jpg) | [![Administrator overview with review queue and activity log](doc/screenshots/admin.jpg)](doc/screenshots/admin.jpg) |

*Select a screenshot to view it at full size. The previews show sample data.*

### Student participation

Open a published notice to save it, rate it from one to five stars, or send a private comment to its publisher. You can edit feedback until the publisher replies. Find responses under **My campus → Your feedback**.

- **For you** ranks upcoming events using your department, bookmarks, past registrations and ratings.
- **Notification preferences** controls in-app event reminders, important notices and deadline alerts. The API checks for reminders at startup, every 15 minutes and when you load the inbox. A reminder arrives the day before the event or on the day for late registrations.
- **Student activity** lets publishers respond to feedback and confirm attendance for their own events from the event day onward. Students with issued certificates can download them under **Certificates**, even after an event is archived.

The API applies [the participation schema](server/src/db/engagement.sql) on startup for SQLite and PostgreSQL. Production requires a persistent `JWT_SECRET`. Without one, local development sessions expire when the API restarts.

### Ask Pulse AI

Sign in and open the chat bubble in the bottom-right corner and try a question in any supported language.

| Language | Example |
| --- | --- |
| English | When is the scholarship deadline? |
| Afaan Oromoo | Taateewwan naaf filadhu. |
| አማርኛ | የሬጅስትራር ቢሮ ምን አገልግሎት ይሰጣል? |

Pulse AI matches questions to published notices and department records. It can prioritize events based on a signed-in user's department and interests mentioned in the conversation. Open a source card to check the original notice. The assistant runs on the project server without an external AI API key.

**Chat history** is stored in the database. Signed-in users can return to their history across sessions. Guests can browse published notices and events. Chat requires sign-in, and personalized recommendations require a student account. Closing the panel preserves saved messages. Use **Delete history** to remove them, especially on a shared device.

**Language preferences** are saved in the browser. The interface supports all three languages. Newly published text stays in its original language unless a translation is available.

## Quick start

Use **Node.js 24**, npm, and Git. The default local setup uses SQLite and requires no cloud account.

### 1. Clone and install

~~~sh
git clone https://github.com/ASTU-Capstone/astu-campus-hub.git
cd astu-campus-hub
npm ci --prefix server
npm ci --prefix client
~~~

### 2. Start the API

From the repository root, run the following command in the first terminal.

~~~sh
npm run dev --prefix server
~~~

Open the [API health check](http://localhost:5000/api/health) and look for `"status":"ok"`.

### 3. Start the website

Open a second terminal in the repository root.

~~~sh
npm run dev --prefix client
~~~

Visit **[ASTU Pulse](http://localhost:5173)** or jump to the [events calendar](http://localhost:5173/#events). To create a student account, select **Sign In / Register → Student Register**. An administrator can assign publisher or administrator access.

## Deploy to Vercel

Import [ASTU Pulse](https://github.com/ASTU-Capstone/astu-campus-hub) into Vercel as one project.
Choose **Other** for the framework preset and keep the repository root as the root directory.
Leave build and output overrides off. The checked-in `vercel.json` installs both packages,
builds the React site, prepares PostgreSQL, and routes `/api/*` to the Node.js 24 function.

Use an empty Neon database for the first deployment. Back up any existing database before
running the build because it applies schema changes. Use a separate database and secrets
for preview deployments. Never expose production credentials to preview builds.

| Vercel environment variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon pooled PostgreSQL connection string with TLS enabled |
| `JWT_SECRET` | A unique random secret of at least 32 characters |
| `CRON_SECRET` | A different random secret of at least 32 characters for the daily reminder job |
| `ADMIN_EMAIL` | Email for the first administrator |
| `ADMIN_UNIVERSITY_ID` | Optional first administrator ID. Defaults to `ASTU-ADMIN` |
| `ADMIN_PASSWORD` | A unique password of at least 16 characters for the first administrator |

Set the variables in Vercel before deploying. Keep them server-side and out of Git.
Generate each secret separately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
Keep `JWT_SECRET` stable across deployments.

After deploying, check `/api/health` for `"status":"ok"`, sign in with the administrator email,
refresh the page, and create a publisher account under **Users & Roles**. Remove the
bootstrap admin variables once an active administrator exists. Redeploying never resets
an existing administrator's password. The daily reminder job runs at 03:00 UTC and
students also receive due reminders when their inbox refreshes.

## Database setup

| Option | Configuration |
| --- | --- |
| **SQLite** | Leave `DATABASE_URL` unset. The server creates `server/data/campus_notices.sqlite` on first launch. Use `DB_PATH` to choose a different file. |
| **Neon PostgreSQL** | Set `DATABASE_URL` in `server/.env`. The API applies the [PostgreSQL schema](server/src/db/neon_schema.sql) at startup. |

> [!IMPORTANT]
> Local development populates an empty database with sample notices and privileged demo accounts. Production skips demo data and stops setup if known demo accounts still use the default password. Before exposing the app publicly, review the [seed logic](server/src/db/database.js), disable or replace demo accounts, and set a unique `JWT_SECRET`. Keep `server/.env` out of version control.

### Optional Neon configuration

For a fresh setup, copy [server/.env.example](server/.env.example) to `server/.env`. If the file already exists, edit it in place. Replace the placeholders with your own values and restart the API.

~~~dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST/neondb?sslmode=require
PORT=5000
JWT_SECRET=replace-with-a-random-secret
~~~

The [Vite development proxy](client/vite.config.js) forwards `/api` requests to port `5000`. Update its target if you change the API port.

## Development

Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm test --prefix server` | Run API, permissions, database migration, and chat history tests against isolated SQLite databases. |
| `node client/src/assistant/engine.test.js` | Check multilingual queries, date handling, recommendations, and follow-up questions. |
| `npm run build --prefix client` | Build the React application into `client/dist/`. |
| `npm start --prefix server` | Start the Express API without file watching. |

### Project structure

| Path | Responsibility |
| --- | --- |
| [client/src/pages](client/src/pages) | React landing page, notice feed, profiles, and role dashboards |
| [client/src/components](client/src/components) | Shared navigation, calendar, notice cards, and dialogs |
| [client/src/assistant](client/src/assistant) | Chat interface, history client, and question-matching engine |
| [client/src/translations.json](client/src/translations.json) | Afaan Oromoo and Amharic translations keyed by English text |
| [server/src/routes](server/src/routes) | Express endpoints for authentication, publishing, notifications, chat, and administration |
| [server/src/db](server/src/db) | SQLite and PostgreSQL adapters, schemas, and seed data |

The [chat route](server/src/routes/chat.js) imports the matching engine from the client source tree. Keep both directories together when deploying the API. Serve the client build separately and route `/api` requests to Express.

[Software requirements specification (.docx)](doc/Modified_SRS_Digital_Campus_Notice_Event_Aggregator.docx)

## Development team

| # | Developer | Student ID |
| --- | --- | --- |
| 1 | Segni Nadew | ugr/31205/15 |
| 2 | Helen Demeke | ugr/30645/15 |
| 3 | Tsegereda Mulugeta | ugr/31324/15 |
| 4 | Mehalet Zena | ugr/30851/15 |
| 5 | Deressa Fufa | ugr/30410/15 |
| 6 | Kalikidan Tadesse | ugr/30750/15 |
| 7 | Hilina Ashenafi | ugr/30686/15 |
| 8 | Yoseph Ayalew | ugr/31462/15 |
| 9 | Tinbite Ermiyas | ugr/31309/15 |
