# ClarityAI Backend

This repository contains the backend API for the ClarityAI application.

## Setup (Development)

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Create environment file**
   At the project root create a `.env` file with the following variables:
   ```env
   MONGODB_URI=mongodb://localhost:27017/clarityai
   PORT=5001
   NODE_ENV=development
   FRONTEND_URL=http://localhost:5173
   ```
   Adjust values as needed for your environment or remote database.

3. **Run the server**
   ```bash
   npm run dev
   ```

The server will log the environment and any connection warnings. A default local URI is used if `MONGODB_URI` is missing, but you should still define it explicitly.
