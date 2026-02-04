// server.js - главный сервер мессенджера
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// База данных в памяти (потом заменим на реальную)
let users = {};      // { phone: {id, name, phone, online} }
let contacts = {};   // { userId: [contactIds] }
let chats = {};      // { chatId: {id, type, participants, messages} }
let messages = {};   // { messageId: {id, chatId, text, sender, status} }

// Тестовые данные
users['79123456789'] = {
  id: '79123456789',
  phone: '79123456789',
  name: 'Иван',
  online: true,
  lastSeen: Date.now()
};

users['79234567890'] = {
  id: '79234567890',
  phone: '79234567890',
  name: 'Мария',
  online: true,
  lastSeen: Date.now()
};

chats['chat_1'] = {
  id: 'chat_1',
  type: 'private',
  participants: ['79123456789', '79234567890'],
  title: null,
  lastMessage: 'Привет! Как дела?',
  lastMessageTime: Date.now(),
  unreadCount: 0
};

messages['msg_1'] = {
  id: 'msg_1',
  chatId: 'chat_1',
  senderId: '79123456789',
  text: 'Привет!',
  type: 'text',
  timestamp: Date.now() - 3600000,
  status: 'read'
};

messages['msg_2'] = {
  id: 'msg_2',
  chatId: 'chat_1',
  senderId: '79234567890',
  text: 'Привет! Как дела?',
  type: 'text',
  timestamp: Date.now() - 1800000,
  status: 'read'
};

// 1. РЕГИСТРАЦИЯ ПО НОМЕРУ ТЕЛЕФОНА
app.post('/api/register', (req, res) => {
  const { phone, name } = req.body;
  
  if (!phone) {
    return res.json({ success: false, error: 'Номер телефона обязателен' });
  }
  
  if (users[phone]) {
    return res.json({ success: false, error: 'Пользователь уже существует' });
  }
  
  const userId = phone;
  users[userId] = {
    id: userId,
    phone: phone,
    name: name || phone,
    online: true,
    lastSeen: Date.now(),
    registered: Date.now()
  };
  
  contacts[userId] = [];
  
  res.json({ 
    success: true, 
    user: users[userId],
    message: 'Регистрация успешна'
  });
});

// 2. ПОИСК ПОЛЬЗОВАТЕЛЯ ПО НОМЕРУ
app.post('/api/find-user', (req, res) => {
  const { phone } = req.body;
  
  const user = users[phone];
  if (user) {
    res.json({ success: true, user: user });
  } else {
    res.json({ success: false, error: 'Пользователь не найден' });
  }
});

// 3. ДОБАВЛЕНИЕ КОНТАКТА
app.post('/api/add-contact', (req, res) => {
  const { userId, contactPhone } = req.body;
  
  if (!users[userId] || !users[contactPhone]) {
    return res.json({ success: false, error: 'Пользователь не найден' });
  }
  
  const userContacts = contacts[userId] || [];
  if (!userContacts.includes(contactPhone)) {
    userContacts.push(contactPhone);
    contacts[userId] = userContacts;
    
    // Создаем чат автоматически
    const chatId = `chat_${Date.now()}`;
    chats[chatId] = {
      id: chatId,
      type: 'private',
      participants: [userId, contactPhone],
      title: null,
      lastMessage: null,
      lastMessageTime: Date.now(),
      unreadCount: 0,
      created: Date.now()
    };
    
    res.json({ 
      success: true, 
      contact: users[contactPhone],
      chatId: chatId
    });
  } else {
    res.json({ success: false, error: 'Контакт уже добавлен' });
  }
});

// 4. ПОЛУЧЕНИЕ СПИСКА КОНТАКТОВ
app.get('/api/contacts/:userId', (req, res) => {
  const userId = req.params.userId;
  const userContacts = contacts[userId] || [];
  
  const contactsList = userContacts.map(phone => users[phone]).filter(Boolean);
  
  res.json({ success: true, contacts: contactsList });
});

// 5. ПОЛУЧЕНИЕ СПИСКА ЧАТОВ (как в WhatsApp)
app.get('/api/chats/:userId', (req, res) => {
  const userId = req.params.userId;
  const userChats = [];
  
  for (const chatId in chats) {
    const chat = chats[chatId];
    if (chat.participants.includes(userId)) {
      
      // Находим собеседника для приватного чата
      let chatTitle = chat.title;
      let chatPhoto = null;
      
      if (chat.type === 'private') {
        const otherUserId = chat.participants.find(id => id !== userId);
        if (users[otherUserId]) {
          chatTitle = users[otherUserId].name;
        }
      }
      
      // Находим последнее сообщение
      const chatMessages = Object.values(messages)
        .filter(msg => msg.chatId === chat.id)
        .sort((a, b) => b.timestamp - a.timestamp);
      
      const lastMessage = chatMessages[0] || null;
      
      userChats.push({
        ...chat,
        title: chatTitle,
        lastMessage: lastMessage?.text || 'Нет сообщений',
        lastMessageTime: lastMessage?.timestamp || chat.created
      });
    }
  }
  
  // Сортируем по времени последнего сообщения (новые сверху)
  userChats.sort((a, b) => b.lastMessageTime - a.lastMessageTime);
  
  res.json({ success: true, chats: userChats });
});

// 6. ПОЛУЧЕНИЕ СООБЩЕНИЙ ЧАТА
app.get('/api/messages/:chatId', (req, res) => {
  const chatId = req.params.chatId;
  
  const chatMessages = Object.values(messages)
    .filter(msg => msg.chatId === chatId)
    .sort((a, b) => a.timestamp - b.timestamp); // Старые снизу
  
  res.json({ success: true, messages: chatMessages });
});

// 7. ОТПРАВКА СООБЩЕНИЯ
app.post('/api/send-message', (req, res) => {
  const { chatId, senderId, text, type = 'text' } = req.body;
  
  if (!chats[chatId]) {
    return res.json({ success: false, error: 'Чат не найден' });
  }
  
  const messageId = `msg_${Date.now()}`;
  const message = {
    id: messageId,
    chatId: chatId,
    senderId: senderId,
    text: text,
    type: type,
    timestamp: Date.now(),
    status: 'sent' // sent, delivered, read
  };
  
  messages[messageId] = message;
  
  // Обновляем последнее сообщение в чате
  chats[chatId].lastMessage = text;
  chats[chatId].lastMessageTime = Date.now();
  
  res.json({ success: true, message: message });
});

// 8. ОТМЕТКА СООБЩЕНИЙ КАК ПРОЧИТАННЫХ
app.post('/api/mark-read', (req, res) => {
  const { chatId, userId } = req.body;
  
  // Помечаем все сообщения не от этого пользователя как прочитанные
  for (const msgId in messages) {
    const msg = messages[msgId];
    if (msg.chatId === chatId && msg.senderId !== userId && msg.status !== 'read') {
      msg.status = 'read';
    }
  }
  
  // Сбрасываем счетчик непрочитанных
  if (chats[chatId]) {
    chats[chatId].unreadCount = 0;
  }
  
  res.json({ success: true });
});

// 9. СТАТУС ONLINE
app.post('/api/update-status', (req, res) => {
  const { userId, online } = req.body;
  
  if (users[userId]) {
    users[userId].online = online;
    users[userId].lastSeen = Date.now();
    res.json({ success: true });
  } else {
    res.json({ success: false, error: 'Пользователь не найден' });
  }
});

// Главная страница
app.get('/', (req, res) => {
  res.send(`
    <html>
      <head><title>Messenger Server</title></head>
      <body>
        <h1>✅ Сервер мессенджера работает!</h1>
        <p>Всего пользователей: ${Object.keys(users).length}</p>
        <p>Всего чатов: ${Object.keys(chats).length}</p>
        <p>Всего сообщений: ${Object.keys(messages).length}</p>
      </body>
    </html>
  `);
});

// Запуск сервера
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Сервер запущен: http://localhost:${PORT}`);
  console.log(`📞 API готов к работе`);
});
