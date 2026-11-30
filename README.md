# PlaceBack

PlaceBack is a memory system for physical objects. It helps users remember where they put their belongings and why they put them there.

## Project Structure

```text
PlaceBack/
├── frontend/    # React + Vite frontend
├── backend/     # Node.js + Express backend
├── README.md
└── .gitignore
```

## Technologies

- React
- Vite
- Node.js
- Express
- PostgreSQL (planned)

## Getting Started

### Prerequisites

Before running PlaceBack, make sure you have the following installed:

- Node.js
- npm
- Git

You can check that they are installed by opening a terminal and running:

```bash
node --version
npm --version
git --version
```

Each command should return a version number.

---

## 1. Clone the Repository

Open a terminal and navigate to the location where you want to store the project.

Clone the repository:

```bash
git clone https://github.com/GabrielsWings/PlaceBack.git
```

Enter the project folder:

```bash
cd PlaceBack
```

---

## 2. Set Up the Frontend

Navigate to the frontend folder:

```bash
cd frontend
```

Install the frontend dependencies:

```bash
npm install
```

Start the React development server:

```bash
npm run dev
```

The frontend should be available at:

```text
http://localhost:5173
```

Keep this terminal running while working on the frontend.

---

## 3. Set Up the Backend

Open a **second terminal**.

From the PlaceBack project folder, navigate to the backend:

```bash
cd PlaceBack/backend
```

Install the backend dependencies:

```bash
npm install
```

Start the Express server:

```bash
node server.js
```

The backend should be available at:

```text
http://localhost:3000
```

You should see:

```text
PlaceBack backend running at http://localhost:3000
```

Keep this terminal running while working on the backend.

---

## Running PlaceBack

During development, you will normally have two terminals running.

### Terminal 1 - Frontend

```bash
cd PlaceBack/frontend
npm run dev
```

Frontend:

```text
http://localhost:5173
```

### Terminal 2 - Backend

```bash
cd PlaceBack/backend
node server.js
```

Backend:

```text
http://localhost:3000
```

---

## Current Progress

- React/Vite frontend set up
- Basic PlaceBack dashboard
- Add Object page prototype
- Node/Express backend set up
- Basic Express server running
- GitHub repository set up
- Initial project structure established

## Reminder Feature

PlaceBack reminders are persisted in `backend/data/placeback.sqlite`. Reminders remain associated with a saved object and are validated in the backend.

### Run the reminder feature

Terminal 1:

```bash
cd backend
node server.js
```

Terminal 2:

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173`, choose **Set Reminder** on an object, and select a future date and time. Open **Reminders** in the sidebar to edit, complete, mark as read, or delete reminders.

Browser notifications are requested on the first pointer interaction. This is browser-required behavior. In-app notifications continue to poll every 15 seconds while the application is open.

### API

- `GET /api/objects`
- `POST /api/objects`
- `GET /api/reminders`
- `POST /api/reminders`
- `PATCH /api/reminders/:id`
- `DELETE /api/reminders/:id`
- `POST /api/reminders/:id/read`
- `POST /api/reminders/read-all`
- `GET /api/reminders/unread/count`

### Tests

```bash
cd backend
node --test server.test.js
```

The tests cover creating, editing, completing, deleting, past-date rejection, unknown objects, and duplicate triggering behavior.

### Notifications while PlaceBack is closed

Frontend timers cannot notify users after the browser or website closes. For notifications outside an open session, this project needs a persistent backend scheduler (for example, cron/Agenda/Bull), push notification subscriptions (Web Push or Firebase), and HTTPS. Push delivery should be deduplicated with `triggered_at` and subscription records. Email/SMS delivery would additionally require an email or SMS provider and user opt-in settings.

## Planned Features

- PostgreSQL migration
- Image uploads
- User authentication
- Editing and deleting objects
- Additional UI improvements

## Sprint 1 Goal

The initial goal is to create the foundation of PlaceBack and begin implementing the core functionality for adding and tracking physical objects.