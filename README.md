# WhatsApp-like Realtime Chat App

A production-style starter chat app with a WhatsApp-inspired UI and real-time messaging.

## Features

- Real-time messaging using Socket.IO
- Name-based user onboarding
- Room-based chat (`General` by default + create your own rooms)
- Live online member count per room
- Typing indicators
- System join/leave messages
- Search rooms from the left sidebar
- Responsive mobile layout

## Tech stack

- Node.js + Express (server)
- Socket.IO (bidirectional real-time communication)
- Vanilla HTML/CSS/JavaScript (frontend)

## Run locally

```bash
npm install
npm start
```

Then open `http://localhost:3000` in one or more tabs to simulate multiple users.

## Project structure

```txt
.
├── public
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── server.js
└── package.json
```

## Notes

- Messages and users are kept in memory for simplicity.
- For production, add persistent storage, authentication, and message delivery receipts.
