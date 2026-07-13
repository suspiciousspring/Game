import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore, useApiBaseUrl } from '../../stores/authStore';
import axios from 'axios';
import toast from 'react-hot-toast';

const TREASURY_KEYS = ['credits', 'lumber', 'supplies', 'food', 'technology', 'essence'];
const TREASURY_LABELS = { credits: 'Credits', lumber: 'Lumber', supplies: 'Supplies', food: 'Food', technology: 'Technology', essence: 'Essence' };

const Alliance = () => {
  const apiBaseUrl = useApiBaseUrl();
  const { user, token, updateUser } = useAuthStore();
  const [alliance, setAlliance] = useState(null);
  const [alliances, setAlliances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createName, setCreateName] = useState('');
  const [createTag, setCreateTag] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createLoading, setCreateLoading] = useState(false);
  const [donateAmounts, setDonateAmounts] = useState({});
  const [withdrawAmounts, setWithdrawAmounts] = useState({});
  const [treasuryLoading, setTreasuryLoading] = useState(false);
  const [editDescription, setEditDescription] = useState('');
  const [descriptionSaving, setDescriptionSaving] = useState(false);
  const [flagUploading, setFlagUploading] = useState(false);

  const fetchMe = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await axios.get(`${apiBaseUrl}/game/alliance/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAlliance(data.alliance || null);
      if (data.alliance) {
        updateUser({ allianceId: data.alliance.id });
      } else {
        updateUser({ allianceId: null });
      }
    } catch {
      setAlliance(null);
    }
  }, [token, apiBaseUrl, updateUser]);

  const fetchList = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await axios.get(`${apiBaseUrl}/game/alliances`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAlliances(data.alliances || []);
    } catch {
      setAlliances([]);
    }
  }, [token, apiBaseUrl]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([fetchMe(), fetchList()]).finally(() => setLoading(false));
  }, [token, fetchMe, fetchList]);

  useEffect(() => {
    if (alliance && alliance.description != null) setEditDescription(alliance.description);
  }, [alliance && alliance.id, alliance && alliance.description]);

  const handleCreate = async () => {
    const name = (createName || '').trim();
    const tag = (createTag || '').trim().toUpperCase();
    if (name.length < 3 || name.length > 30 || tag.length < 2 || tag.length > 5) {
      toast.error('Name 3–30 chars, tag 2–5 chars');
      return;
    }
    if (createDescription.length > 1024) {
      toast.error('Description max 1024 characters');
      return;
    }
    setCreateLoading(true);
    try {
      const { data } = await axios.post(`${apiBaseUrl}/game/alliance/create`, {
        name,
        tag,
        description: createDescription.trim() || undefined
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (data.success) {
        if (data.newAchievement) {
          updateUser({ achievements: data.achievements });
          import('../../stores/gameStore').then(({ useGameStore }) => {
            useGameStore.getState().addNotification({ type: 'achievement', title: 'Achievement Unlocked', body: data.newAchievement.name, achievement: data.newAchievement });
          });
          toast.success('Achievement: ' + data.newAchievement.name, { icon: '🏆', duration: 5000 });
        }
        setAlliance({
          id: data.alliance.id,
          name: data.alliance.name,
          tag: data.alliance.tag,
          description: data.alliance.description || '',
          flagUrl: data.alliance.flagUrl || null,
          leaderId: user?.id,
          memberCount: data.alliance.memberCount,
          territoryCount: data.alliance.territoryCount,
          treasury: data.alliance.treasury || {},
          myDonated: {}
        });
        setCreateName('');
        setCreateTag('');
        setCreateDescription('');
        toast.success('Alliance created!');
        fetchList();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create alliance');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleJoin = async (allianceId) => {
    try {
      const { data } = await axios.post(`${apiBaseUrl}/game/alliance/join`, { allianceId }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (data.success) {
        if (data.newAchievement) {
          updateUser({ achievements: data.achievements });
          import('../../stores/gameStore').then(({ useGameStore }) => {
            useGameStore.getState().addNotification({ type: 'achievement', title: 'Achievement Unlocked', body: data.newAchievement.name, achievement: data.newAchievement });
          });
          toast.success('Achievement: ' + data.newAchievement.name, { icon: '🏆', duration: 5000 });
        }
        toast.success('Joined alliance!');
        fetchMe();
        fetchList();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to join');
    }
  };

  const isLeader = alliance && user && alliance.leaderId === user.id;

  const handleSaveDescription = async () => {
    if (!alliance || !isLeader) return;
    const d = (editDescription || '').trim().slice(0, 1024);
    setDescriptionSaving(true);
    try {
      const { data } = await axios.put(`${apiBaseUrl}/game/alliance/update`, { description: d }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (data.success) {
        setAlliance(prev => prev ? { ...prev, description: data.alliance?.description ?? d } : null);
        toast.success('Description updated');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update');
    } finally {
      setDescriptionSaving(false);
    }
  };

  const handleFlagUpload = (e) => {
    const file = e.target && e.target.files && e.target.files[0];
    if (!file || !alliance || !isLeader) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image (PNG or JPG)');
      return;
    }
    if (file.size > 300 * 1024) {
      toast.error('Image must be under 300KB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result && reader.result.split(',')[1];
      if (!base64) return;
      setFlagUploading(true);
      axios.put(`${apiBaseUrl}/game/alliance/update`, { flag: base64 }, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(({ data }) => {
          if (data.success && data.alliance && data.alliance.flagUrl) {
            setAlliance(prev => prev ? { ...prev, flagUrl: data.alliance.flagUrl } : null);
            toast.success('Flag updated');
          }
        })
        .catch(err => toast.error(err.response?.data?.message || 'Upload failed'))
        .finally(() => { setFlagUploading(false); e.target.value = ''; });
    };
    reader.readAsDataURL(file);
  };

  const handleLeave = async () => {
    if (!window.confirm('Leave this alliance?')) return;
    try {
      const { data } = await axios.post(`${apiBaseUrl}/game/alliance/leave`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (data.success) {
        setAlliance(null);
        updateUser({ allianceId: null });
        toast.success('Left alliance');
        fetchList();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to leave');
    }
  };

  const handleDonate = async () => {
    const hasAny = TREASURY_KEYS.some(k => (donateAmounts[k] || 0) > 0);
    if (!hasAny) {
      toast.error('Enter at least one amount to donate');
      return;
    }
    setTreasuryLoading(true);
    try {
      const { data } = await axios.post(`${apiBaseUrl}/game/alliance/treasury/donate`, donateAmounts, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (data.success) {
        updateUser({ resources: data.resources });
        setAlliance(prev => prev ? { ...prev, treasury: data.treasury || prev.treasury, myDonated: data.myDonated || prev.myDonated } : null);
        setDonateAmounts({});
        toast.success('Donated to treasury');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Donate failed');
    } finally {
      setTreasuryLoading(false);
    }
  };

  const handleWithdraw = async () => {
    const hasAny = TREASURY_KEYS.some(k => (withdrawAmounts[k] || 0) > 0);
    if (!hasAny) {
      toast.error('Enter at least one amount to withdraw');
      return;
    }
    setTreasuryLoading(true);
    try {
      const { data } = await axios.post(`${apiBaseUrl}/game/alliance/treasury/withdraw`, withdrawAmounts, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (data.success) {
        updateUser({ resources: data.resources });
        setAlliance(prev => prev ? { ...prev, treasury: data.treasury || prev.treasury, myDonated: data.myDonated || prev.myDonated } : null);
        setWithdrawAmounts({});
        toast.success('Withdrawn from treasury');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Withdraw failed');
    } finally {
      setTreasuryLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 16, color: '#00d4ff', textAlign: 'center' }}>Loading...</div>
    );
  }

  const box = {
    background: '#16213e',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    border: '1px solid #0f3460'
  };

  return (
    <div style={{ padding: '16px', height: '100%', overflowY: 'auto', boxSizing: 'border-box' }}>
      <h4 style={{ color: '#00d4ff', margin: '0 0 16px 0', fontSize: '16px' }}>Alliance</h4>

      {alliance ? (
        <>
          <div style={box}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
              {alliance.flagUrl && (
                <img src={alliance.flagUrl} alt="Flag" style={{ width: 48, height: 32, objectFit: 'cover', borderRadius: 4, border: '1px solid #0f3460' }} />
              )}
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '14px', color: '#fff', fontWeight: 'bold' }}>{alliance.name}</span>
                  <span style={{ fontSize: '12px', color: '#888' }}>[{alliance.tag}]</span>
                </div>
                <div style={{ fontSize: '12px', color: '#aaa', marginBottom: 2 }}>Members: {alliance.memberCount}</div>
                <div style={{ fontSize: '12px', color: '#aaa', marginBottom: 2 }}>Territories: {alliance.territoryCount}</div>
                <div style={{ fontSize: '12px', color: '#aaa', marginBottom: 4 }}>Level: {alliance.level || 1}</div>
              </div>
            </div>
            {alliance.description && (
              <div style={{ fontSize: 12, color: '#ccc', marginBottom: 8, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{alliance.description}</div>
            )}
            {isLeader && (
              <div style={{ marginBottom: 8 }}>
                <textarea
                  placeholder="Brief description (1024 chars max)"
                  value={editDescription}
                  onChange={e => setEditDescription(e.target.value.slice(0, 1024))}
                  rows={3}
                  style={{ width: '100%', background: '#0f3460', border: '1px solid #0f3460', borderRadius: 4, padding: 8, color: '#fff', fontSize: 12, resize: 'vertical', boxSizing: 'border-box' }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <button onClick={handleSaveDescription} disabled={descriptionSaving} style={{ background: '#00d4ff', color: '#fff', border: 'none', borderRadius: 4, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}>
                    {descriptionSaving ? '...' : 'Save description'}
                  </button>
                  <label style={{ background: '#666', color: '#fff', border: 'none', borderRadius: 4, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}>
                    {flagUploading ? '...' : 'Upload flag'}
                    <input type="file" accept="image/png,image/jpeg,image/jpg" onChange={handleFlagUpload} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>
            )}
            <button
              onClick={handleLeave}
              style={{ background: '#666', color: '#fff', border: 'none', borderRadius: 4, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}
            >
              Leave alliance
            </button>
          </div>

          <div style={box}>
            <h5 style={{ color: '#fff', margin: '0 0 12px 0', fontSize: '14px' }}>Alliance treasury</h5>
            {(alliance.myDonated && TREASURY_KEYS.some(k => (alliance.myDonated[k] || 0) > 0)) && (
              <div style={{ fontSize: 11, color: '#888', marginBottom: 8 }}>
                Your total donated: {TREASURY_KEYS.filter(k => (alliance.myDonated[k] || 0) > 0).map(k => `${TREASURY_LABELS[k]}: ${alliance.myDonated[k]}`).join(', ')}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12, fontSize: 12 }}>
              {TREASURY_KEYS.map(k => (
                <div key={k} style={{ color: '#ccc' }}>
                  {TREASURY_LABELS[k]}: <span style={{ color: '#4ecdc4' }}>{(alliance.treasury && alliance.treasury[k]) || 0}</span>
                </div>
              ))}
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11, color: '#888', marginBottom: 6 }}>Donate (from your inventory)</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                {TREASURY_KEYS.map(k => (
                  <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <label style={{ fontSize: 11, color: '#aaa', minWidth: 60 }}>{TREASURY_LABELS[k]}</label>
                    <input
                      type="number"
                      min="0"
                      value={donateAmounts[k] || ''}
                      onChange={e => setDonateAmounts(prev => ({ ...prev, [k]: e.target.value === '' ? '' : parseInt(e.target.value, 10) || 0 }))}
                      style={{ width: 70, background: '#0f3460', border: '1px solid #00d4ff', borderRadius: 4, padding: '4px 6px', color: '#fff', fontSize: 12 }}
                    />
                  </div>
                ))}
              </div>
              <button
                onClick={handleDonate}
                disabled={treasuryLoading}
                style={{ background: '#00d4ff', color: '#fff', border: 'none', borderRadius: 4, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}
              >
                {treasuryLoading ? '...' : 'Donate'}
              </button>
            </div>

            <div>
              <div style={{ fontSize: 11, color: '#888', marginBottom: 6 }}>Withdraw (to your inventory)</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                {TREASURY_KEYS.map(k => (
                  <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <label style={{ fontSize: 11, color: '#aaa', minWidth: 60 }}>{TREASURY_LABELS[k]}</label>
                    <input
                      type="number"
                      min="0"
                      value={withdrawAmounts[k] || ''}
                      onChange={e => setWithdrawAmounts(prev => ({ ...prev, [k]: e.target.value === '' ? '' : parseInt(e.target.value, 10) || 0 }))}
                      style={{ width: 70, background: '#0f3460', border: '1px solid #00d4ff', borderRadius: 4, padding: '4px 6px', color: '#fff', fontSize: 12 }}
                    />
                  </div>
                ))}
              </div>
              <button
                onClick={handleWithdraw}
                disabled={treasuryLoading}
                style={{ background: '#ffa726', color: '#fff', border: 'none', borderRadius: 4, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}
              >
                {treasuryLoading ? '...' : 'Withdraw'}
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div style={box}>
            <h5 style={{ color: '#fff', margin: '0 0 10px 0', fontSize: '14px' }}>Create alliance</h5>
            <div style={{ marginBottom: 8 }}>
              <input
                type="text"
                placeholder="Alliance name (3–30 chars)"
                value={createName}
                onChange={e => setCreateName(e.target.value)}
                maxLength={30}
                style={{ width: '100%', background: '#0f3460', border: '1px solid #0f3460', borderRadius: 4, padding: '8px 10px', color: '#fff', fontSize: 12, marginBottom: 6 }}
              />
              <input
                type="text"
                placeholder="Tag (2–5 chars)"
                value={createTag}
                onChange={e => setCreateTag(e.target.value.toUpperCase().slice(0, 5))}
                maxLength={5}
                style={{ width: '100%', background: '#0f3460', border: '1px solid #0f3460', borderRadius: 4, padding: '8px 10px', color: '#fff', fontSize: 12, marginBottom: 6 }}
              />
              <textarea
                placeholder="Brief description (optional, 1024 chars max)"
                value={createDescription}
                onChange={e => setCreateDescription(e.target.value.slice(0, 1024))}
                maxLength={1024}
                rows={2}
                style={{ width: '100%', background: '#0f3460', border: '1px solid #0f3460', borderRadius: 4, padding: '8px 10px', color: '#fff', fontSize: 12, resize: 'vertical', boxSizing: 'border-box' }}
              />
            </div>
            <button
              onClick={handleCreate}
              disabled={createLoading || createName.trim().length < 3 || createTag.trim().length < 2}
              style={{ background: '#00d4ff', color: '#fff', border: 'none', borderRadius: 4, padding: '8px 16px', fontSize: 12, cursor: 'pointer', width: '100%' }}
            >
              {createLoading ? 'Creating...' : 'Create alliance'}
            </button>
          </div>

          <div style={box}>
            <h5 style={{ color: '#fff', margin: '0 0 10px 0', fontSize: '14px' }}>Join an alliance</h5>
            {alliances.length === 0 ? (
              <div style={{ fontSize: 12, color: '#888' }}>No alliances yet. Create one above.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {alliances.map(a => (
                  <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #0f3460' }}>
                    <div>
                      <span style={{ color: '#fff', fontWeight: 'bold', fontSize: 13 }}>{a.name}</span>
                      <span style={{ color: '#888', marginLeft: 6 }}>[{a.tag}]</span>
                      <div style={{ fontSize: 11, color: '#888' }}>{a.memberCount} members, {a.territoryCount} territories</div>
                    </div>
                    <button
                      onClick={() => handleJoin(a.id)}
                      style={{ background: '#00d4ff', color: '#fff', border: 'none', borderRadius: 4, padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}
                    >
                      Join
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default Alliance;
