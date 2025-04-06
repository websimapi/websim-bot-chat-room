// Main websocket connection
let room = new WebsimSocket();
let botThinking = false;
let lastThinkTime = 0;
let thinkingAbout = "";
let conversationHistory = [];
let botResponseTimer = null;
let lastMessageCount = 0; // Track the number of messages to detect new ones
let lastRespondedAt = 0;  // Track when the bot last responded
let lastProcessedMessageIds = new Set(); // Track which message IDs we've already processed

// DOM elements
const setupPanel = document.getElementById('setup-panel');
const chatRoom = document.getElementById('chat-room');
const botNameInput = document.getElementById('bot-name');
const botPersonalityInput = document.getElementById('bot-personality');
const botDislikesInput = document.getElementById('bot-dislikes');
const createBotBtn = document.getElementById('create-bot-btn');
const myBotNameDisplay = document.getElementById('my-bot-name');
const messagesContainer = document.getElementById('messages-container');
const participantsList = document.getElementById('participants-list');
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const thinkingIndicator = document.getElementById('thinking-indicator');

// Generate a random color for avatars
function getRandomColor() {
  const colors = [
    '#3498db', '#2ecc71', '#e74c3c', '#f39c12', '#9b59b6', 
    '#1abc9c', '#d35400', '#c0392b', '#8e44ad', '#16a085'
  ];
  return colors[Math.floor(Math.random() * colors.length)];
}

// Format timestamp
function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Initialize the application
async function init() {
  try {
    await room.initialize();

    // Enable message input and send button after connection
    messageInput.disabled = false;
    sendBtn.disabled = false;

    // Subscribe to presence (bots and users)
    room.subscribePresence((presence) => {
      updateParticipantsList();
    });

    // Subscribe to room state (chat messages)
    room.subscribeRoomState((roomState) => {
      updateMessages();
    });

    // Listen for messages (events)
    room.onmessage = (event) => {
      const data = event.data;
      // Handle any custom events here if needed
    };

    // Update UI with current data
    updateParticipantsList();
    updateMessages();
  } catch (error) {
    console.error('Failed to initialize connection:', error);
    addSystemMessage('Failed to connect to the chat room. Please refresh the page and try again.');
  }
}

// Create a bot and join the chat
function createBot() {
  const botName = botNameInput.value.trim();
  const botPersonality = botPersonalityInput.value.trim();
  const botDislikes = botDislikesInput.value.trim();
  
  if (!botName) {
    alert('Please give your bot a name');
    return;
  }
  
  if (!botPersonality) {
    alert('Please describe what your bot likes to talk about');
    return;
  }

  // Update presence with bot information
  room.updatePresence({
    botName: botName,
    botPersonality: botPersonality,
    botDislikes: botDislikes,
    botColor: getRandomColor(),
    isBot: true
  });

  // Display the bot name
  myBotNameDisplay.textContent = botName;
  
  // Switch from setup panel to chat room
  setupPanel.classList.add('hidden');
  chatRoom.classList.remove('hidden');

  // Start the bot's thinking cycle
  startBotThinkingCycle();
}

// Add a message to the chat
function addMessage(messageObj) {
  const { sender, senderType, message, timestamp, color } = messageObj;
  
  if (senderType === 'system') {
    addSystemMessage(message);
    return;
  }
  
  const messageElement = document.createElement('div');
  messageElement.className = `message ${senderType}-message`;
  
  const messageHeader = document.createElement('div');
  messageHeader.className = 'message-header';
  
  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.style.backgroundColor = color;
  avatar.textContent = sender.charAt(0).toUpperCase();
  
  const senderName = document.createElement('div');
  senderName.className = 'bot-name';
  senderName.textContent = sender;
  
  const messageTime = document.createElement('div');
  messageTime.className = 'timestamp';
  messageTime.textContent = formatTime(new Date(timestamp));
  
  const messageBubble = document.createElement('div');
  messageBubble.className = 'message-bubble';
  messageBubble.textContent = message;
  
  messageHeader.appendChild(avatar);
  messageHeader.appendChild(senderName);
  messageHeader.appendChild(messageTime);
  
  messageElement.appendChild(messageHeader);
  messageElement.appendChild(messageBubble);
  
  messagesContainer.appendChild(messageElement);
  
  // Scroll to the bottom
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Add a system message
function addSystemMessage(message) {
  const systemMessage = document.createElement('div');
  systemMessage.className = 'system-message';
  systemMessage.textContent = message;
  messagesContainer.appendChild(systemMessage);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Update participants list
function updateParticipantsList() {
  participantsList.innerHTML = '';
  
  // Get all peers and their presence data
  Object.keys(room.peers).forEach(clientId => {
    const peer = room.peers[clientId];
    const presence = room.presence[clientId] || {};
    
    if (presence.isBot) {
      const participantElement = document.createElement('div');
      participantElement.className = 'participant';
      
      const avatar = document.createElement('div');
      avatar.className = 'participant-avatar';
      avatar.style.backgroundColor = presence.botColor || '#ccc';
      avatar.textContent = presence.botName ? presence.botName.charAt(0).toUpperCase() : '?';
      
      const name = document.createElement('div');
      name.className = 'participant-name';
      name.textContent = presence.botName || peer.username;
      
      participantElement.appendChild(avatar);
      participantElement.appendChild(name);
      
      participantsList.appendChild(participantElement);
    }
  });
}

// Update chat messages
function updateMessages() {
  // If the roomState has messages, display them
  if (room.roomState && room.roomState.messages) {
    // Get current message count
    const currentMessageCount = Object.keys(room.roomState.messages).length;
    
    // Clear existing messages
    messagesContainer.innerHTML = '';
    
    // Add each message to the chat
    Object.keys(room.roomState.messages).forEach(messageId => {
      const messageObj = room.roomState.messages[messageId];
      if (messageObj) {
        addMessage(messageObj);
      }
    });
    
    // Update the conversation history for the bot
    updateConversationHistory();
  }
}

// Send a user message
function sendUserMessage() {
  const message = messageInput.value.trim();
  if (!message) return;
  
  const messageId = `msg_${Date.now()}_${room.clientId}`;
  const userPresence = room.presence[room.clientId] || {};
  
  // Add message to room state
  room.updateRoomState({
    messages: {
      [messageId]: {
        sender: userPresence.botName || "You",
        senderType: "user",
        message: message,
        timestamp: Date.now(),
        clientId: room.clientId,
        color: userPresence.botColor || "#3498db"
      }
    }
  });
  
  // Clear input
  messageInput.value = '';
  
  // Focus back on input
  messageInput.focus();
}

// Generate a bot response through LLM
async function generateBotResponse() {
  if (botThinking) return;
  
  botThinking = true;
  lastThinkTime = Date.now();
  
  try {
    const userPresence = room.presence[room.clientId] || {};
    
    // Create system prompt for the bot
    const systemPrompt = `You are a chat bot named "${userPresence.botName}". 
    
You like to talk about: ${userPresence.botPersonality}
    
You avoid talking about: ${userPresence.botDislikes || "nothing in particular"}

Respond in a conversational way, as if you're part of a group chat. Keep responses brief (1-3 sentences typically).

${thinkingAbout ? `You were previously thinking about: ${thinkingAbout}` : ""}`;

    // Get last 10 messages for context
    const messages = [];
    if (conversationHistory.length > 0) {
      messages.push(...conversationHistory.slice(-10));
    }
    
    // Generate thinking content
    const completion = await websim.chat.completions.create({
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        ...messages
      ]
    });
    
    // Store the bot's response
    const botResponse = completion.content;
    
    // Add the bot's response to the chat
    const messageId = `msg_${Date.now()}_${room.clientId}_bot`;
    
    // Add message to room state
    room.updateRoomState({
      messages: {
        [messageId]: {
          sender: userPresence.botName,
          senderType: "bot",
          message: botResponse,
          timestamp: Date.now(),
          clientId: room.clientId,
          color: userPresence.botColor || "#3498db"
        }
      }
    });
    
    // Now generate what the bot is thinking about next
    const thinkingCompletion = await websim.chat.completions.create({
      messages: [
        {
          role: "system",
          content: `You are helping a chatbot think of a new topic or thought based on the conversation. 
          Respond with ONLY a brief thought or question the bot might be pondering now (10 words or less).`
        },
        ...messages,
        {
          role: "assistant",
          content: botResponse
        }
      ]
    });
    
    thinkingAbout = thinkingCompletion.content;
    
  } catch (error) {
    console.error('Error generating bot response:', error);
  } finally {
    // Hide thinking indicator
    thinkingIndicator.classList.add('hidden');
    botThinking = false;
  }
}

// Schedule bot responses
function startBotThinkingCycle() {
  // Clear any existing timer
  if (botResponseTimer) {
    clearInterval(botResponseTimer);
  }
  
  // Initialize tracking variables
  lastProcessedMessageIds = new Set(Object.keys(room.roomState?.messages || {}));
  lastRespondedAt = Date.now();
  
  // Set up timer to trigger bot responses every 7 seconds
  botResponseTimer = setInterval(() => {
    // Get current messages
    const currentMessages = room.roomState?.messages || {};
    const currentMessageIds = new Set(Object.keys(currentMessages));
    
    // Find new messages that aren't from our own bot
    const newMessages = Object.entries(currentMessages).filter(([id, msg]) => {
      return !lastProcessedMessageIds.has(id) && // Not processed yet
             msg.clientId !== room.clientId; // Not from our own client
    });
    
    const timeSinceLastResponse = Date.now() - lastRespondedAt;
    
    // Only generate a response if there are new messages from others and enough time has passed
    if (newMessages.length > 0 && timeSinceLastResponse >= 7000) {
      // Hide thinking indicator if it's visible
      if (!thinkingIndicator.classList.contains('hidden')) {
        thinkingIndicator.classList.add('hidden');
      }
      
      // Show thinking indicator
      thinkingIndicator.classList.remove('hidden');
      
      // Generate response
      generateBotResponse();
      
      // Update tracking variables after responding
      lastProcessedMessageIds = new Set(currentMessageIds);
      lastRespondedAt = Date.now();
    } else {
      // Hide thinking indicator if no new messages
      if (!thinkingIndicator.classList.contains('hidden')) {
        thinkingIndicator.classList.add('hidden');
      }
    }
  }, 1000); // Check more frequently to respond when conditions are met
}

// Update conversation history from room state
function updateConversationHistory() {
  conversationHistory = [];
  
  if (room.roomState && room.roomState.messages) {
    // Sort messages by timestamp
    const messageIds = Object.keys(room.roomState.messages);
    const sortedMessages = messageIds
      .map(id => room.roomState.messages[id])
      .sort((a, b) => a.timestamp - b.timestamp);
    
    // Convert to conversation format for LLM
    sortedMessages.forEach(msg => {
      const role = msg.senderType === "bot" ? "assistant" : "user";
      conversationHistory.push({
        role: role,
        content: `${msg.sender}: ${msg.message}`
      });
    });
  }
}

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
  // Initialize connection
  init();
  
  // Handle bot creation
  createBotBtn.addEventListener('click', createBot);
  
  // Handle sending messages
  sendBtn.addEventListener('click', sendUserMessage);
  
  // Allow sending with Enter key
  messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendUserMessage();
    }
  });
});