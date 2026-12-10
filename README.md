# PlaceBack

PlaceBack is a memory system for physical objects. It helps users remember where they put their belongings and why they put them there. Users can save object information, record locations and notes, upload images, search their belongings, and create reminders.

**Project Status:** Final project implementation  
**Course:** CSCI 4830 – Introduction to Software Engineering

## Features

PlaceBack currently supports:

- User registration and login with password security.
- Secure user sessions and account-specific data access.
- Adding, viewing, editing, and deleting objects.
- Saving object names, locations, categories, and notes.
- Uploading and displaying images associated with objects.
- Searching objects by name, location, or notes.
- Filtering saved objects by category.
- Viewing object details and locations.
- Creating, editing, completing, and deleting reminders.
- In app and browser notifications for reminders.
- Persistent object and reminder storage using SQLite.

## Technologies Used

**Frontend:**
- JavaScript
- React
- Vite
- CSS

**Backend:**
- Node.js
- Express
- SQLite
- REST API

**Testing:**
- Vitest for frontend unit testing.
- Node.js built-in test runner for backend testing.

## Prerequisites

Before running PlaceBack, install:

- Git
- Node.js (version 20.19+ or 22.12+)
- npm (included with Node.js)
- A modern web browser, such as Google Chrome or Microsoft Edge.

Verify that Git, Node.js, and npm are installed by running:

`git --version`

`node --version`

`npm --version`

## Installation and Setup

**Step 1: Clone the repository**

Open PowerShell or another terminal and enter:

`git clone https://github.com/UNO-CSCI4830/PlaceBack.git`

**Step 2: Navigate to the project directory**

`cd PlaceBack`

## Running the Backend

The backend uses Node.js and Express to handle authentication, object information, reminders, and database operations.

**Step 1: Open a terminal in the backend directory**

`cd backend`

**Step 2: Install dependencies**

`npm ci`

**Step 3: Start the backend server**

`node server.js`

The backend will display its local address in the terminal when it starts successfully.

Keep this terminal running while using the application.

## Running the Frontend

Open a second terminal while keeping the backend running.

**Step 1: Navigate to the frontend directory**

From the project root, enter:

`cd frontend`

**Step 2: Install dependencies**

`npm ci`

**Step 3: Start the development server**

`npm run dev`

**Step 4: Open the application**

Open the local URL displayed in the terminal, usually:

`http://localhost:5173/`

The frontend communicates with the backend API, so both servers must be running when using the application.

Press Ctrl+C in each terminal to stop the respective server.

## Using PlaceBack

**Creating an Account and Logging In**

Users must register for an account or log in before accessing the application. Each account has access to its own saved objects and reminders.

**Managing Objects**

From the dashboard, users can add objects by entering a name, location, category, and optional notes. Users can also upload an image to help identify an object.

Saved objects can be viewed, searched, edited, and deleted.

**Locations and Search**

Users can browse their saved belongings and search by object name, location, or notes. Objects can also be filtered by category.

**Reminders**

Users can create reminders for saved objects, manage existing reminders, mark them as completed, and receive notifications when reminders are due.

## Image Uploads

PlaceBack supports image uploads for saved objects.

Supported image formats include:
- PNG
- JPEG
- WebP
- GIF

Image uploads have a maximum file size of 4 MB. Uploaded images are stored by the backend and associated with their respective objects.

## Database and Data Storage

PlaceBack uses SQLite for persistent database storage. User accounts, objects, and reminders are stored through the backend.

Uploaded object images are stored separately in the backend uploads directory.

The database and uploaded files are maintained locally when running the application in the development environment.

## Testing

**Frontend Testing**

The frontend uses Vitest for automated unit testing.

Navigate to the frontend directory and install dependencies if you have not already done so:

`npm ci`

Run the tests using:

`npm run test:run`

To run tests in watch mode:

`npm run test`

To generate a coverage report:

`npm run test:coverage`

Frontend tests cover areas including:
- Search and object management.
- Forms and input handling.
- Storage and navigation.
- Reminder functionality.

**Backend Testing**

The backend uses Node.js's built-in test runner.

Navigate to the backend directory and run:

`node --test`

Backend tests cover server functionality, authentication, authorization, and session management.

## Troubleshooting

**Node.js or npm isn't recognized:** Verify that Node.js is installed. Close and reopen the terminal after installation.

**The frontend won't start:** Make sure the terminal is inside the frontend directory. Run `npm ci` before `npm run dev`.

**The backend won't start:** Make sure the terminal is inside the backend directory, dependencies are installed, and the backend server is running.

**Connection unavailable or session verification errors:** Verify that the backend server is running before refreshing the frontend.

**Port 5173 is unavailable:** Check the terminal for the actual local URL. Vite may select another available port.

**Images are not displaying:** Verify that the backend is running and that uploaded image files are available in the backend uploads directory.

**Account or login problems:** Make sure you have registered an account and are using the correct login credentials.

## Known Limitations

- The application is designed for local development and has not been deployed publicly.
- SQLite and uploaded images are stored locally in the development environment.
- Mobile and browser compatibility may require additional testing.
- Some performance and response time requirements still require formal verification.

- **Software Requirements Specification:** PlaceBack_SRS.docx
- **Project Issues:** https://github.com/UNO-CSCI4830/PlaceBack/issues
- **Pull Requests:** https://github.com/UNO-CSCI4830/PlaceBack/pulls
- **Project Wiki:** https://github.com/UNO-CSCI4830/PlaceBack/wiki
- **Repository:** https://github.com/UNO-CSCI4830/PlaceBack
