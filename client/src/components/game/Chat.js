import React, { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';

const Chat = () => {
  const { user } = useAuthStore();
  const { isConnected, sendChatMessage, chat } = useGameStore();
  const [activeChannel, setActiveChannel] = useState('territory');
  const [message, setMessage] = useState('');
  const [chatHistory, setChatHistory] = useState({
    territory: [],
    alliance: [],
    global: []
  });
  const messagesEndRef = useRef(null);

  // Sync chat history from store (single source of truth); gameStore receives socket 'chatMessage'
  useEffect(() => {
    if (!chat || Object.keys(chat).length === 0) return;
    const fmt = (m) => ({
      id: m.id || (m.userId != null && m.timestamp ? `${m.userId}-${new Date(m.timestamp).getTime()}` : `msg-${Date.now()}-${Math.random().toString(36).slice(2)}`),
      user: m.username || m.user || 'Unknown',
      message: m.message || m.text || '',
      timestamp: m.timestamp
        ? (typeof m.timestamp === 'string' ? new Date(m.timestamp) : m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
    setChatHistory({
      territory: (chat.territory || []).map(fmt),
      alliance: (chat.alliance || []).map(fmt),
      global: (chat.global || []).map(fmt)
    });
  }, [chat]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatHistory, activeChannel]);

  const sendMessage = () => {
    if (message.trim() && isConnected) {
      // Send via socket
      sendChatMessage(message.trim(), activeChannel);
      setMessage('');
    } else if (message.trim() && !isConnected) {
      // Fallback: add to local state if not connected
      const newMessage = {
        id: Date.now(),
        user: user?.username || 'You',
        message: message.trim(),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      
      setChatHistory(prev => ({
        ...prev,
        [activeChannel]: [...prev[activeChannel], newMessage]
      }));
      setMessage('');
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      sendMessage();
    }
  };

  const channels = [
    { id: 'territory', name: 'Territory', color: '#ffa726' },
    { id: 'alliance', name: 'Alliance', color: '#4ecdc4' },
    { id: 'global', name: 'Global', color: '#a259ff' }
  ];

  return (
    <div style={{ 
      padding: '16px', 
      height: '100%',
      overflowY: 'auto',
      width: '100%',
      boxSizing: 'border-box',
      overflowX: 'hidden',
      display: 'flex',
      flexDirection: 'column'
    }}>
      <div style={{ marginBottom: '16px' }}>
        <h4 style={{ color: '#ffa726', margin: '0 0 12px 0', fontSize: '16px' }}>Chat</h4>
        
        {/* Channel Tabs */}
        <div style={{ display: 'flex', marginBottom: '12px', borderBottom: '1px solid #0f3460' }}>
          {channels.map(channel => (
            <button
              key={channel.id}
              onClick={() => setActiveChannel(channel.id)}
              style={{
                background: activeChannel === channel.id ? channel.color : 'transparent',
                color: activeChannel === channel.id ? '#fff' : '#ccc',
                border: 'none',
                padding: '6px 12px',
                fontSize: '11px',
                cursor: 'pointer',
                borderRadius: '4px 4px 0 0',
                marginRight: '4px'
              }}
            >
              {channel.name}
            </button>
          ))}
        </div>

        {/* Connection Status */}
        {!isConnected && (
          <div style={{ 
            background: '#ff4444', 
            color: '#fff', 
            padding: '4px 8px', 
            borderRadius: '4px', 
            fontSize: '10px', 
            marginBottom: '8px',
            textAlign: 'center'
          }}>
            Not connected - messages are local only
          </div>
        )}

        {/* Messages */}
        <div style={{ 
          flex: 1, 
          maxHeight: '300px', 
          overflowY: 'auto', 
          marginBottom: '12px',
          background: '#16213e',
          borderRadius: '6px',
          padding: '8px'
        }}>
          {chatHistory[activeChannel] && chatHistory[activeChannel].length > 0 ? (
            chatHistory[activeChannel].map(msg => (
              <div key={msg.id} style={{ marginBottom: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                  <span style={{ 
                    fontSize: '11px', 
                    color: msg.user === user?.username ? '#ffa726' : '#4ecdc4',
                    fontWeight: 'bold'
                  }}>
                    {msg.user}
                  </span>
                  <span style={{ fontSize: '10px', color: '#666' }}>{msg.timestamp}</span>
                </div>
                <div style={{ fontSize: '12px', color: '#e0e0e0', wordWrap: 'break-word' }}>
                  {msg.message}
                </div>
              </div>
            ))
          ) : (
            <div style={{ color: '#666', fontSize: '11px', textAlign: 'center', padding: '20px' }}>
              No messages yet. Be the first to chat!
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Message Input */}
        <div style={{ display: 'flex', gap: '8px' }}>
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type your message..."
            style={{
              flex: 1,
              background: '#16213e',
              border: '1px solid #0f3460',
              borderRadius: '4px',
              padding: '6px 8px',
              color: '#fff',
              fontSize: '12px'
            }}
          />
          <button
            onClick={sendMessage}
            style={{
              background: '#ffa726',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              padding: '6px 12px',
              fontSize: '12px',
              cursor: 'pointer'
            }}
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
};

export default Chat; 