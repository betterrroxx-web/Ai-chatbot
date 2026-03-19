const socket = io();

const state = {
  user: null,
  rooms: [],
  activeRoomId: 'general',
  typingUsers: new Map()
};

const app = document.getElementById('app');
const welcomeModal = document.getElementById('welcomeModal');
const nameForm = document.getElementById('nameForm');
const nameInput = document.getElementById('nameInput');
const roomList = document.getElementById('roomList');
const roomSearch = document.getElementById('roomSearch');
const newRoomBtn = document.getElementById('newRoomBtn');
const chatTitle = document.getElementById('chatTitle');
const chatPresence = document.getElementById('chatPresence');
const messages = document.getElementById('messages');
const messageForm = document.getElementById('messageForm');
const messageInput = document.getElementById('messageInput');
const typingIndicator = document.getElementById('typingIndicator');
const messageTemplate = document.getElementById('messageTemplate');

let typingTimeout;

nameForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = nameInput.value.trim();
  if (!name) return;

  socket.emit('user:register', { name });
});

newRoomBtn.addEventListener('click', () => {
  const roomName = window.prompt('Room name');
  if (!roomName) return;
  socket.emit('room:create', { name: roomName });
});

roomSearch.addEventListener('input', renderRooms);

messageForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !state.activeRoomId) return;

  socket.emit('message:send', {
    roomId: state.activeRoomId,
    text
  });

  messageInput.value = '';
  stopTyping();
});

messageInput.addEventListener('input', () => {
  if (!state.activeRoomId) return;
  socket.emit('typing:start', { roomId: state.activeRoomId });

  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(stopTyping, 900);
});

function stopTyping() {
  if (!state.activeRoomId) return;
  socket.emit('typing:stop', { roomId: state.activeRoomId });
}

function formatTime(isoDate) {
  return new Date(isoDate).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function renderRooms() {
  const term = roomSearch.value.toLowerCase().trim();
  roomList.innerHTML = '';

  const filtered = state.rooms.filter((room) => room.name.toLowerCase().includes(term));

  filtered.forEach((room) => {
    const btn = document.createElement('button');
    btn.className = `room-item ${room.id === state.activeRoomId ? 'active' : ''}`;
    const lastPreview = room.lastMessage
      ? `${room.lastMessage.senderName || 'System'}: ${room.lastMessage.text.slice(0, 28)}`
      : 'No messages yet';

    btn.innerHTML = `<strong>${room.name}</strong><div class="preview">${room.memberCount} online • ${lastPreview}</div>`;

    btn.addEventListener('click', () => {
      if (room.id === state.activeRoomId) return;
      socket.emit('room:join', { roomId: room.id });
    });

    roomList.appendChild(btn);
  });
}

function renderMessages(messageList = []) {
  messages.innerHTML = '';
  messageList.forEach(appendMessage);
  messages.scrollTop = messages.scrollHeight;
}

function appendMessage(message, isSystem = false) {
  const node = messageTemplate.content.firstElementChild.cloneNode(true);
  const mine = message.senderId === state.user?.id;

  if (mine) {
    node.classList.add('mine');
  }

  const meta = node.querySelector('.meta');
  const text = node.querySelector('.text');

  if (isSystem) {
    meta.textContent = `System • ${formatTime(message.createdAt)}`;
    text.textContent = message.text;
    node.style.opacity = 0.75;
  } else {
    meta.textContent = `${mine ? 'You' : message.senderName} • ${formatTime(message.createdAt)}`;
    text.textContent = message.text;
  }

  messages.appendChild(node);
  messages.scrollTop = messages.scrollHeight;
}

function updateTypingIndicator() {
  const names = Array.from(state.typingUsers.values());
  if (!names.length) {
    typingIndicator.textContent = '';
    return;
  }

  typingIndicator.textContent =
    names.length === 1 ? `${names[0]} is typing...` : `${names.slice(0, 2).join(', ')} are typing...`;
}

socket.on('init', ({ user, rooms, activeRoom }) => {
  state.user = user;
  state.rooms = rooms;
  state.activeRoomId = activeRoom.room.id;

  welcomeModal.classList.add('hidden');
  app.classList.remove('hidden');

  chatTitle.textContent = activeRoom.room.name;
  chatPresence.textContent = `${activeRoom.onlineUsers.length} online`;
  renderRooms();
  renderMessages(activeRoom.messages);
  messageInput.focus();
});

socket.on('room:list', (rooms) => {
  state.rooms = rooms;
  renderRooms();
});

socket.on('room:created', (roomId) => {
  socket.emit('room:join', { roomId });
});

socket.on('room:joined', ({ room, messages: messageList, onlineUsers }) => {
  state.activeRoomId = room.id;
  state.typingUsers.clear();
  updateTypingIndicator();

  chatTitle.textContent = room.name;
  chatPresence.textContent = `${onlineUsers.length} online`;

  renderRooms();
  renderMessages(messageList);
});

socket.on('room:presence', ({ roomId, onlineUsers }) => {
  if (roomId !== state.activeRoomId) return;
  chatPresence.textContent = `${onlineUsers.length} online`;
});

socket.on('message:new', (message) => {
  if (message.roomId !== state.activeRoomId) return;
  appendMessage(message);
});

socket.on('system:message', (message) => {
  if (message.roomId !== state.activeRoomId) return;
  appendMessage(message, true);
});

socket.on('typing:update', ({ roomId, userId, userName, isTyping }) => {
  if (roomId !== state.activeRoomId || userId === state.user?.id) return;

  if (isTyping) {
    state.typingUsers.set(userId, userName);
  } else {
    state.typingUsers.delete(userId);
  }

  updateTypingIndicator();
});

socket.on('error:message', (msg) => {
  window.alert(msg);
});
