import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useAuthStore, useApiBaseUrl } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import toast from 'react-hot-toast';

const WEAPON_SHOP = [
  { type: 'rifle', label: 'Rifle', damage: 28, price: 250 },
  { type: 'artillery', label: 'Artillery', damage: 52, price: 600 },
  { type: 'missile', label: 'Missile', damage: 85, price: 1500 }
];

const War = () => {
  const apiBaseUrl = useApiBaseUrl();
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const invalidateProvinces = useGameStore((s) => s.invalidateProvinces);

  const [wars, setWars] = useState([]);
  const [allianceWars, setAllianceWars] = useState([]);
  const [alliances, setAlliances] = useState([]);
  const [myAlliance, setMyAlliance] = useState(null);
  const [targetUsername, setTargetUsername] = useState('');
  const [targetAllianceId, setTargetAllianceId] = useState('');
  const [declareLoading, setDeclareLoading] = useState(false);
  const [allianceDeclareLoading, setAllianceDeclareLoading] = useState(false);
  const [peaceLoading, setPeaceLoading] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [buyLoading, setBuyLoading] = useState(null);

  const headers = { Authorization: `Bearer ${token}` };
  const isAllianceLeader = myAlliance && user && myAlliance.leaderId === user.id;

  const refreshWars = useCallback(async () => {
    if (!token) return;
    setStatusLoading(true);
    try {
      const [statusRes, alRes, meRes] = await Promise.all([
        axios.get(`${apiBaseUrl}/game/war/status`, { headers }),
        axios.get(`${apiBaseUrl}/game/alliances`, { headers }),
        axios.get(`${apiBaseUrl}/game/alliance/me`, { headers })
      ]);
      setWars(statusRes.data.wars || []);
      setAllianceWars(statusRes.data.allianceWars || []);
      setMyAlliance(meRes.data.alliance || null);
      const mine = meRes.data.alliance?.id;
      setAlliances((alRes.data.alliances || []).filter((a) => a.id !== mine));
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to load war status');
    } finally {
      setStatusLoading(false);
    }
  }, [apiBaseUrl, token]);

  useEffect(() => {
    refreshWars();
  }, [refreshWars]);

  const handleDeclare = async () => {
    const u = targetUsername.trim();
    if (!u) {
      toast.error('Enter a username');
      return;
    }
    setDeclareLoading(true);
    try {
      const { data } = await axios.post(
        `${apiBaseUrl}/game/war/declare`,
        { targetUsername: u },
        { headers }
      );
      toast.success(data.message || 'War declared');
      setTargetUsername('');
      refreshWars();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to declare war');
    } finally {
      setDeclareLoading(false);
    }
  };

  const handleAllianceDeclare = async () => {
    const id = parseInt(targetAllianceId, 10);
    if (Number.isNaN(id)) {
      toast.error('Select an alliance');
      return;
    }
    setAllianceDeclareLoading(true);
    try {
      const { data } = await axios.post(
        `${apiBaseUrl}/game/war/alliance/declare`,
        { targetAllianceId: id },
        { headers }
      );
      toast.success(data.message || 'Alliance war declared');
      setTargetAllianceId('');
      refreshWars();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to declare alliance war');
    } finally {
      setAllianceDeclareLoading(false);
    }
  };

  const acceptPeace = async (warId) => {
    setPeaceLoading(warId);
    try {
      const { data } = await axios.post(
        `${apiBaseUrl}/game/war/peace/accept`,
        { warId },
        { headers }
      );
      toast.success(data.message || 'Peace updated');
      if (data.peaceComplete) invalidateProvinces();
      refreshWars();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Peace action failed');
    } finally {
      setPeaceLoading(null);
    }
  };

  const buyWeapon = async (weaponType) => {
    setBuyLoading(weaponType);
    try {
      const { data } = await axios.post(
        `${apiBaseUrl}/game/weapons/buy`,
        { weaponType, quantity: 1 },
        { headers }
      );
      if (data.resources) updateUser({ resources: data.resources });
      if (data.weapons) updateUser({ weapons: data.weapons });
      toast.success(data.message || 'Purchased');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Purchase failed');
    } finally {
      setBuyLoading(null);
    }
  };

  const w = user?.weapons || { rifle: 0, artillery: 0, missile: 0 };

  const peaceLabelAlliance = (war) => {
    const myAttacker = war.myAllianceIsAttacker;
    const mine = myAttacker ? war.attackerPeaceAccepted : war.defenderPeaceAccepted;
    const theirs = myAttacker ? war.defenderPeaceAccepted : war.attackerPeaceAccepted;
    if (mine && theirs) return 'Peace complete';
    if (mine) return 'Waiting for enemy leader…';
    return 'Accept peace (leader)';
  };

  return (
    <div>
      <h4 style={{ color: '#00d4ff', margin: '0 0 16px 0', fontSize: '16px' }}>War</h4>
      <p style={{ fontSize: 12, color: '#aaa', marginBottom: 16, lineHeight: 1.5 }}>
        <strong>Player war:</strong> declare on another user (not in your alliance). There is <strong>no in-game peace</strong>{' '}
        treaty for player wars — fighting stops when both agree to ignore it or when one side loses interest.{' '}
        <strong>Alliance war:</strong> your <strong>leader</strong> declares on an enemy alliance; both alliances can siege
        territories held by members. <strong>Peace</strong> is only for alliances:{' '}
        <strong>both leaders</strong> must accept before the war ends (active sieges then resolve).
      </p>

      <h5 style={{ color: '#fff', margin: '0 0 10px 0', fontSize: '14px' }}>Weapons (inventory)</h5>
      <div style={{ fontSize: 12, color: '#ccc', marginBottom: 8 }}>
        Rifle: {w.rifle || 0} · Artillery: {w.artillery || 0} · Missile: {w.missile || 0}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
        {WEAPON_SHOP.map((item) => (
          <div
            key={item.type}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '8px 10px',
              background: 'rgba(15,52,96,0.4)',
              borderRadius: 6,
              border: '1px solid rgba(0,212,255,0.2)'
            }}
          >
            <span style={{ fontSize: 12, color: '#ddd' }}>
              {item.label} — {item.damage} dmg · {item.price} cr
            </span>
            <button
              type="button"
              onClick={() => buyWeapon(item.type)}
              disabled={buyLoading === item.type}
              style={{
                padding: '6px 12px',
                background: '#0f3460',
                color: '#4ecdc4',
                border: '1px solid #00d4ff',
                borderRadius: 4,
                cursor: buyLoading === item.type ? 'wait' : 'pointer',
                fontSize: 11
              }}
            >
              {buyLoading === item.type ? '...' : 'Buy'}
            </button>
          </div>
        ))}
      </div>

      <h5 style={{ color: '#fff', margin: '0 0 10px 0', fontSize: '14px' }}>Declare war (player)</h5>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
        <input
          value={targetUsername}
          onChange={(e) => setTargetUsername(e.target.value)}
          placeholder="Enemy username"
          style={{
            flex: 1,
            minWidth: 140,
            padding: '8px 10px',
            borderRadius: 6,
            border: '1px solid #333',
            background: '#111',
            color: '#fff'
          }}
        />
        <button
          type="button"
          onClick={handleDeclare}
          disabled={declareLoading}
          style={{
            padding: '8px 16px',
            background: '#8b2942',
            color: '#fff',
            border: 'none',
            borderRadius: 6,
            cursor: declareLoading ? 'wait' : 'pointer',
            fontWeight: 600
          }}
        >
          {declareLoading ? '...' : 'Declare war'}
        </button>
      </div>

      {myAlliance && (
        <>
          <h5 style={{ color: '#fff', margin: '0 0 10px 0', fontSize: '14px' }}>Alliance war (leader only)</h5>
          {!isAllianceLeader ? (
            <p style={{ fontSize: 12, color: '#888', marginBottom: 16 }}>Only your alliance leader can declare alliance war.</p>
          ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20, alignItems: 'center' }}>
              <select
                value={targetAllianceId}
                onChange={(e) => setTargetAllianceId(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 180,
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid #333',
                  background: '#111',
                  color: '#fff'
                }}
              >
                <option value="">Select enemy alliance…</option>
                {alliances.map((a) => (
                  <option key={a.id} value={a.id}>
                    [{a.tag}] {a.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAllianceDeclare}
                disabled={allianceDeclareLoading || !targetAllianceId}
                style={{
                  padding: '8px 16px',
                  background: '#6b1a2e',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 6,
                  cursor: allianceDeclareLoading || !targetAllianceId ? 'not-allowed' : 'pointer',
                  fontWeight: 600
                }}
              >
                {allianceDeclareLoading ? '...' : 'Declare alliance war'}
              </button>
            </div>
          )}
        </>
      )}

      <h5 style={{ color: '#fff', margin: '0 0 10px 0', fontSize: '14px' }}>Active player wars</h5>
      {statusLoading ? (
        <div style={{ fontSize: 12, color: '#888' }}>Loading…</div>
      ) : wars.length === 0 ? (
        <div style={{ fontSize: 12, color: '#888', marginBottom: 16 }}>No active player wars.</div>
      ) : (
        <ul style={{ margin: '0 0 20px 0', paddingLeft: 18, color: '#ccc', fontSize: 13, listStyle: 'none' }}>
          {wars.map((war) => (
              <li
                key={war.id}
                style={{
                  marginBottom: 10,
                  padding: 10,
                  background: 'rgba(0,0,0,0.25)',
                  borderRadius: 8,
                  border: '1px solid rgba(255,107,107,0.2)'
                }}
              >
                vs <strong style={{ color: '#ff6b6b' }}>{war.opponentUsername}</strong>
                <span style={{ color: '#666', fontSize: 11, marginLeft: 8 }}>(id {war.opponentId})</span>
                <div style={{ fontSize: 11, color: '#888', marginTop: 6 }}>
                  Active — open the map on their provinces to siege (no peace treaty for player wars).
                </div>
              </li>
            ))}
        </ul>
      )}

      <h5 style={{ color: '#fff', margin: '0 0 10px 0', fontSize: '14px' }}>Active alliance wars</h5>
      {statusLoading ? null : allianceWars.length === 0 ? (
        <div style={{ fontSize: 12, color: '#888' }}>No active alliance wars.</div>
      ) : (
        <ul style={{ margin: 0, paddingLeft: 0, color: '#ccc', fontSize: 13, listStyle: 'none' }}>
          {allianceWars.map((war) => {
            const myAttacker = war.myAllianceIsAttacker;
            const mine = myAttacker ? war.attackerPeaceAccepted : war.defenderPeaceAccepted;
            const done = war.attackerPeaceAccepted && war.defenderPeaceAccepted;
            return (
              <li
                key={war.id}
                style={{
                  marginBottom: 10,
                  padding: 10,
                  background: 'rgba(0,0,0,0.25)',
                  borderRadius: 8,
                  border: '1px solid rgba(78,205,196,0.25)'
                }}
              >
                vs <strong style={{ color: '#4ecdc4' }}>[{war.enemyAllianceTag}] {war.enemyAllianceName}</strong>
                <div style={{ fontSize: 11, color: '#888', marginTop: 6 }}>
                  Your side: {myAttacker ? 'attacker' : 'defender'} · Peace flags (attacker / defender):{' '}
                  {war.attackerPeaceAccepted ? '✓' : '—'} / {war.defenderPeaceAccepted ? '✓' : '—'}
                </div>
                {!done && isAllianceLeader && (
                  <button
                    type="button"
                    onClick={() => acceptPeace(war.id)}
                    disabled={peaceLoading === war.id || mine}
                    style={{
                      marginTop: 8,
                      padding: '6px 12px',
                      fontSize: 11,
                      background: mine ? '#333' : '#1a4d2e',
                      color: '#a8e6a8',
                      border: '1px solid #4ecdc4',
                      borderRadius: 4,
                      cursor: peaceLoading === war.id || mine ? 'default' : 'pointer'
                    }}
                  >
                    {peaceLoading === war.id ? '…' : peaceLabelAlliance(war)}
                  </button>
                )}
                {!done && !isAllianceLeader && (
                  <div style={{ fontSize: 11, color: '#666', marginTop: 6 }}>Your leader must accept peace.</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default War;
