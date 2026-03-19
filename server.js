const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

const users = new Map();
const rooms = new Map();

rooms.set('general', {
  id: 'general',
  name: 'General',
  members: new Set(),
  messages: []
});

function roomSummary(room) {
  return {
    id: room.id,
    name: room.name,
    memberCount: room.members.size,
    lastMessage: room.messages[room.messages.length - 1] || null
  };
}

function buildRoomPayload(roomId) {
  const room = rooms.get(roomId);
  if (!room) return null;

  return {
    room: roomSummary(room),
    messages: room.messages.slice(-200),
    onlineUsers: Array.from(room.members)
      .map((socketId) => users.get(socketId))
      .filter(Boolean)
      .map((user) => ({
        id: user.id,
        name: user.name
      }))
  };
}

function emitRoomList() {
  const payload = Array.from(rooms.values()).map(roomSummary);
  io.emit('room:list', payload);
}

function emitRoomPresence(roomId) {
  const payload = buildRoomPayload(roomId);
  if (!payload) return;

  io.to(roomId).emit('room:presence', {
    roomId,
    onlineUsers: payload.onlineUsers
  });
}

io.on('connection', (socket) => {
  socket.on('user:register', ({ name }) => {
    const cleanedName = String(name || '').trim().slice(0, 20);
    if (!cleanedName) {
      socket.emit('error:message', 'Please enter a valid name.');
      return;
    }

    users.set(socket.id, {
      id: socket.id,
      name: cleanedName,
      activeRoomId: 'general'
    });

    const general = rooms.get('general');
    general.members.add(socket.id);
    socket.join('general');

    socket.emit('init', {
      user: users.get(socket.id),
      rooms: Array.from(rooms.values()).map(roomSummary),
      activeRoom: buildRoomPayload('general')
    });

    socket.to('general').emit('system:message', {
      id: crypto.randomUUID(),
      roomId: 'general',
      text: `${cleanedName} joined the room.`,
      createdAt: new Date().toISOString()
    });

    emitRoomList();
    emitRoomPresence('general');
  });

  socket.on('room:create', ({ name }) => {
    const user = users.get(socket.id);
    if (!user) return;

    const cleanedName = String(name || '').trim().slice(0, 30);
    if (!cleanedName) {
      socket.emit('error:message', 'Room name cannot be empty.');
      return;
    }

    const roomId = cleanedName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    if (!roomId) {
      socket.emit('error:message', 'Use letters and numbers in the room name.');
      return;
    }

    if (rooms.has(roomId)) {
      socket.emit('error:message', 'Room already exists.');
      return;
    }

    rooms.set(roomId, {
      id: roomId,
      name: cleanedName,
      members: new Set(),
      messages: []
    });

    emitRoomList();
    socket.emit('room:created', roomId);
  });

  socket.on('room:join', ({ roomId }) => {
    const user = users.get(socket.id);
    const room = rooms.get(roomId);

    if (!user || !room) {
      socket.emit('error:message', 'Room not found.');
      return;
    }

    const previousRoomId = user.activeRoomId;
    if (previousRoomId && rooms.has(previousRoomId)) {
      rooms.get(previousRoomId).members.delete(socket.id);
      socket.leave(previousRoomId);
      emitRoomPresence(previousRoomId);
    }

    room.members.add(socket.id);
    user.activeRoomId = roomId;
    socket.join(roomId);

    socket.emit('room:joined', buildRoomPayload(roomId));

    socket.to(roomId).emit('system:message', {
      id: crypto.randomUUID(),
      roomId,
      text: `${user.name} joined ${room.name}.`,
      createdAt: new Date().toISOString()
    });

    emitRoomList();
    emitRoomPresence(roomId);
  });

  socket.on('message:send', ({ roomId, text }) => {
    const user = users.get(socket.id);
    const room = rooms.get(roomId);

    if (!user || !room) {
      socket.emit('error:message', 'Unable to send message.');
      return;
    }

    const messageText = String(text || '').trim().slice(0, 1000);
    if (!messageText) return;

    const message = {
      id: crypto.randomUUID(),
      roomId,
      senderId: user.id,
      senderName: user.name,
      text: messageText,
      createdAt: new Date().toISOString()
    };

    room.messages.push(message);
    if (room.messages.length > 400) {
      room.messages.shift();
    }

    io.to(roomId).emit('message:new', message);
    emitRoomList();
  });

  socket.on('typing:start', ({ roomId }) => {
    const user = users.get(socket.id);
    if (!user || !rooms.has(roomId)) return;

    socket.to(roomId).emit('typing:update', {
      roomId,
      userId: user.id,
      userName: user.name,
      isTyping: true
    });
  });

  socket.on('typing:stop', ({ roomId }) => {
    const user = users.get(socket.id);
    if (!user || !rooms.has(roomId)) return;

    socket.to(roomId).emit('typing:update', {
      roomId,
      userId: user.id,
      userName: user.name,
      isTyping: false
    });
  });

  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (!user) return;

    const roomId = user.activeRoomId;
    if (roomId && rooms.has(roomId)) {
      const room = rooms.get(roomId);
      room.members.delete(socket.id);

      socket.to(roomId).emit('system:message', {
        id: crypto.randomUUID(),
        roomId,
        text: `${user.name} left the room.`,
        createdAt: new Date().toISOString()
      });

      emitRoomPresence(roomId);
    }

    users.delete(socket.id);
    emitRoomList();
  });
});

server.listen(PORT, () => {
  console.log(`Chat app running on http://localhost:${PORT}`);
});
