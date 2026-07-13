import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuthStore, useApiBaseUrl } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import axios from 'axios';

const Chat = () => {
  const apiBaseUrl = useApiBaseUrl();
  const { user, token } = useAuthStore();
  const { isConnected, sendChatMessage, chat } = useGameStore();
  const [activeChannel, setActiveChannel] = useState('dm');
  const [message, setMessage] = useState('');
  const [chatHistory, setChatHistory] = useState({
    alliance: [],
    global: []
  });
  const [dmPartners, setDmPartners] = useState([]);
  const [dmTarget, setDmTarget] = useState(null);
  const [dmUsernameInput, setDmUsernameInput] = useState('');
  const [dmMessages, setDmMessages] = useState([]);
  const [dmUserError, setDmUserError] = useState('');
  const [dmLoading, setDmLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const fetchDmPartners = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await axios.get(`${apiBaseUrl}/game/chat/dm-partners`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDmPartners(data.partners || []);
    } catch {
      setDmPartners([]);
    }
  }, [token, apiBaseUrl]);

  const fetchDmConversation = useCallback(async (userId) => {
    if (!token || !userId) return;
    setDmLoading(true);
    setDmUserError('');
    try {
      const { data } = await axios.get(`${apiBaseUrl}/game/chat/dm/${userId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDmMessages(data.messages || []);
    } catch {
      setDmMessages([]);
    } finally {
      setDmLoading(false);
    }
  }, [token, apiBaseUrl]);

  useEffect(() => {
    if (activeChannel === 'dm') fetchDmPartners();
  }, [activeChannel, fetchDmPartners]);

  useEffect(() => {
    if (dmTarget) fetchDmConversation(dmTarget.id);
    const t = dmTarget ? setInterval(() => fetchDmConversation(dmTarget.id), 4000) : null;
    return () => { if (t) clearInterval(t); };
  }, [dmTarget, fetchDmConversation]);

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
    setChatHistory(prev => ({
      ...prev,
      alliance: (chat.alliance || []).map(fmt),
      global: (chat.global || []).map(fmt)
    }));
  }, [chat]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatHistory, dmMessages, activeChannel, dmTarget]);

  const sendMessage = () => {
    if (activeChannel === 'dm' && dmTarget) {
      if (!message.trim()) return;
      setDmUserError('');
      axios.post(`${apiBaseUrl}/game/chat/dm`, { toUsername: dmTarget.username, text: message.trim() }, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(({ data }) => {
          setDmMessages(prev => [...prev, {
            fromUserId: data.message.fromUserId,
            fromUsername: data.message.fromUsername,
            text: data.message.text,
            timestamp: data.message.timestamp
          }]);
          setMessage('');
          fetchDmPartners();
        })
        .catch(err => {
          setDmUserError(err.response?.data?.message || 'Failed to send');
        });
      return;
    }
    if ((activeChannel === 'alliance' || activeChannel === 'global') && message.trim() && isConnected) {
      sendChatMessage(message.trim(), activeChannel);
      setMessage('');
    } else if ((activeChannel === 'alliance' || activeChannel === 'global') && message.trim() && !isConnected) {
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

  const openDmByUsername = () => {
    const username = (dmUsernameInput || '').trim();
    if (!username) return;
    setDmUserError('');
    axios.get(`${apiBaseUrl}/game/users/by-username/${encodeURIComponent(username)}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(res => {
        const u = res.data.user;
        if (u && u.id !== user?.id) {
          setDmTarget({ id: u.id, username: u.username });
          setDmUsernameInput('');
        } else if (u && u.id === user?.id) {
          setDmUserError('Cannot message yourself');
        } else {
          setDmUserError('User does not exist');
        }
      })
      .catch(err => {
        if (err.response?.status === 404 || (err.response?.data?.message && String(err.response?.data?.message).toLowerCase().includes('not exist'))) {
          setDmUserError('User does not exist');
        } else {
          setDmUserError(err.response?.data?.message || 'User does not exist');
        }
      });
  };

  const channels = [
    { id: 'dm', name: 'Direct message', color: '#ffa726' },
    { id: 'alliance', name: 'Alliance', color: '#4ecdc4' },
    { id: 'global', name: 'Global', color: '#a259ff' }
  ];

  const displayMessages = activeChannel === 'dm' && dmTarget
    ? dmMessages.map((m, i) => ({
      id: `dm-${i}-${m.timestamp}`,
      user: m.fromUserId === user?.id ? 'You' : (m.fromUsername || 'Unknown'),
      message: m.text || '',
      timestamp: m.timestamp ? new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
    }))
    : (chatHistory[activeChannel] || []);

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

        <div style={{ display: 'flex', marginBottom: '12px', borderBottom: '1px solid #0f3460' }}>
          {channels.map(channel => (
            <button
              key={channel.id}
              onClick={() => { setActiveChannel(channel.id); setDmUserError(''); }}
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

        {activeChannel === 'dm' && (
          <>
            <div style={{ marginBottom: 10 }}>
              <label style={{ fontSize: 11, color: '#888', display: 'block', marginBottom: 4 }}>Chat with user</label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  value={dmTarget ? dmTarget.id : ''}
                  onChange={e => {
                    const id = parseInt(e.target.value, 10);
                    const p = dmPartners.find(x => x.id === id);
                    setDmTarget(p || null);
                    setDmUserError('');
                  }}
                  style={{
                    flex: 1,
                    minWidth: 120,
                    background: '#16213e',
                    border: '1px solid #0f3460',
                    borderRadius: 4,
                    padding: '6px 8px',
                    color: '#fff',
                    fontSize: 12
                  }}
                >
                  <option value="">Select or type below</option>
                  {dmPartners.map(p => (
                    <option key={p.id} value={p.id}>{p.username}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Username"
                  value={dmUsernameInput}
                  onChange={e => setDmUsernameInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && openDmByUsername()}
                  style={{
                    width: 100,
                    background: '#16213e',
                    border: '1px solid #0f3460',
                    borderRadius: 4,
                    padding: '6px 8px',
                    color: '#fff',
                    fontSize: 12
                  }}
                />
                <button
                  onClick={openDmByUsername}
                  style={{ background: '#ffa726', color: '#fff', border: 'none', borderRadius: 4, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}
                >
                  Open chat
                </button>
              </div>
              {dmUserError && <div style={{ fontSize: 12, color: '#ff4444', marginTop: 6 }}>{dmUserError}</div>}
            </div>
            {dmTarget && <div style={{ fontSize: 12, color: '#4ecdc4', marginBottom: 8 }}>Chatting with {dmTarget.username}</div>}
          </>
        )}

        {!isConnected && activeChannel !== 'dm' && (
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

        <div style={{
          flex: 1,
          maxHeight: '300px',
          overflowY: 'auto',
          marginBottom: '12px',
          background: '#16213e',
          borderRadius: '6px',
          padding: '8px'
        }}>
          {activeChannel === 'dm' && !dmTarget ? (
            <div style={{ color: '#666', fontSize: '11px', textAlign: 'center', padding: '20px' }}>
              Select a user from the dropdown or type a username and click Open chat.
            </div>
          ) : activeChannel === 'dm' && dmLoading ? (
            <div style={{ color: '#888', fontSize: 12, textAlign: 'center', padding: 20 }}>Loading...</div>
          ) : displayMessages.length > 0 ? (
            displayMessages.map(msg => (
              <div key={msg.id} style={{ marginBottom: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                  <span style={{
                    fontSize: '11px',
                    color: msg.user === 'You' || msg.user === user?.username ? '#ffa726' : '#4ecdc4',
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

        <div style={{ display: 'flex', gap: '8px' }}>
          <input
            type="text"
            value={message}
            onChange={e => setMessage(e.target.value)}
            onKeyPress={e => e.key === 'Enter' && sendMessage()}
            placeholder={activeChannel === 'dm' && dmTarget ? `Message ${dmTarget.username}...` : 'Type your message...'}
            disabled={activeChannel === 'dm' && !dmTarget}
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
