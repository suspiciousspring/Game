import React, { useState, useEffect } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion } from 'framer-motion';
import { FiZap, FiTrendingUp, FiActivity, FiGlobe, FiTarget } from 'react-icons/fi';
import { useGameStore } from '../../stores/gameStore';
import { useAuthStore } from '../../stores/authStore';
import toast from 'react-hot-toast';

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.7; }
`;

const glow = keyframes`
  0%, 100% { box-shadow: 0 0 5px #00d4ff; }
  50% { box-shadow: 0 0 20px #00d4ff, 0 0 30px #00d4ff; }
`;

const rotate = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const NexusContainer = styled.div`
  height: 100%;
  padding: 2rem;
  display: flex;
  flex-direction: column;
  gap: 2rem;
  overflow-y: auto;
`;

const NexusHeader = styled.div`
  text-align: center;
  margin-bottom: 2rem;
`;

const NexusTitle = styled.h1`
  color: #00d4ff;
  font-size: 3rem;
  font-weight: 700;
  margin-bottom: 1rem;
  text-shadow: 0 0 20px rgba(0, 212, 255, 0.5);
`;

const NexusSubtitle = styled.p`
  color: #a0a0a0;
  font-size: 1.1rem;
  max-width: 600px;
  margin: 0 auto;
  line-height: 1.6;
`;

const CoreGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2rem;
  margin-bottom: 2rem;
`;

const CoreSection = styled(motion.div)`
  background: rgba(26, 26, 46, 0.8);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 20px;
  padding: 2rem;
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: linear-gradient(45deg, transparent, rgba(0, 212, 255, 0.05), transparent);
    animation: ${glow} 4s ease-in-out infinite;
  }
`;

const SectionTitle = styled.h2`
  color: #00d4ff;
  font-size: 1.5rem;
  font-weight: 600;
  margin-bottom: 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

const EnergyMeter = styled.div`
  background: rgba(0, 0, 0, 0.3);
  border-radius: 10px;
  padding: 1rem;
  margin-bottom: 1rem;
`;

const EnergyBar = styled.div`
  width: 100%;
  height: 20px;
  background: rgba(0, 0, 0, 0.5);
  border-radius: 10px;
  overflow: hidden;
  position: relative;
  margin-bottom: 0.5rem;
`;

const EnergyFill = styled.div`
  height: 100%;
  background: linear-gradient(90deg, #00d4ff, #00ff88);
  width: ${props => (props.value / props.max) * 100}%;
  transition: width 0.5s ease;
  position: relative;

  &::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.3), transparent);
    animation: ${pulse} 2s infinite;
  }
`;

const EnergyText = styled.div`
  display: flex;
  justify-content: space-between;
  color: #a0a0a0;
  font-size: 0.9rem;
`;

const ActionButton = styled(motion.button)`
  background: linear-gradient(45deg, #00d4ff, #00ff88);
  color: #000;
  border: none;
  padding: 1rem 2rem;
  border-radius: 10px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
  margin: 0.5rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 10px 20px rgba(0, 212, 255, 0.3);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    transform: none;
  }
`;

const InputGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
  margin: 1rem 0;
`;

const Input = styled.input`
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 8px;
  padding: 0.75rem;
  color: #e0e0e0;
  font-size: 1rem;
  width: 120px;

  &:focus {
    outline: none;
    border-color: #00d4ff;
    box-shadow: 0 0 10px rgba(0, 212, 255, 0.3);
  }
`;

const GlobalEvents = styled.div`
  background: rgba(26, 26, 46, 0.8);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(0, 212, 255, 0.3);
  border-radius: 20px;
  padding: 2rem;
`;

const EventCard = styled(motion.div)`
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(0, 212, 255, 0.2);
  border-radius: 15px;
  padding: 1.5rem;
  margin-bottom: 1rem;
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    width: 4px;
    height: 100%;
    background: linear-gradient(180deg, #00d4ff, #00ff88);
  }
`;

const EventTitle = styled.h3`
  color: #00d4ff;
  font-size: 1.2rem;
  font-weight: 600;
  margin-bottom: 0.5rem;
`;

const EventDescription = styled.p`
  color: #a0a0a0;
  font-size: 0.9rem;
  line-height: 1.5;
  margin-bottom: 1rem;
`;

const EventEffects = styled.div`
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
`;

const EffectTag = styled.span`
  background: rgba(0, 212, 255, 0.1);
  color: #00d4ff;
  padding: 0.25rem 0.75rem;
  border-radius: 15px;
  font-size: 0.8rem;
  border: 1px solid rgba(0, 212, 255, 0.3);
`;

const RotatingCore = styled.div`
  width: 200px;
  height: 200px;
  margin: 2rem auto;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const CoreRing = styled.div`
  position: absolute;
  border: 2px solid rgba(0, 212, 255, 0.3);
  border-radius: 50%;
  animation: ${rotate} 20s linear infinite;

  &.outer {
    width: 200px;
    height: 200px;
    border-color: rgba(0, 212, 255, 0.5);
  }

  &.middle {
    width: 150px;
    height: 150px;
    border-color: rgba(0, 255, 136, 0.5);
    animation-direction: reverse;
    animation-duration: 15s;
  }

  &.inner {
    width: 100px;
    height: 100px;
    border-color: rgba(255, 0, 102, 0.5);
    animation-duration: 10s;
  }
`;

const CoreCenter = styled.div`
  width: 60px;
  height: 60px;
  background: radial-gradient(circle, #00d4ff, #00ff88);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  color: #000;
  font-weight: 700;
  animation: ${pulse} 2s ease-in-out infinite;
`;

const NexusCore = () => {
  const [donationAmount, setDonationAmount] = useState(10);
  const [extractionAmount, setExtractionAmount] = useState(10);
  const [influenceAmount, setInfluenceAmount] = useState(5);
  const { user } = useAuthStore();
  const { nexusCoreAction, gameState } = useGameStore();

  const nexusCore = gameState.nexusCore;
  const activeEvents = gameState.gameState.activeEvents;

  const handleDonateEnergy = () => {
    if (user.resources.energy < donationAmount) {
      toast.error('Insufficient energy');
      return;
    }
    nexusCoreAction('donate_energy', donationAmount);
  };

  const handleExtractEnergy = () => {
    if (nexusCore.energy < extractionAmount) {
      toast.error('Insufficient energy in Nexus Core');
      return;
    }
    nexusCoreAction('extract_energy', extractionAmount);
  };

  const handleInfluenceEvent = () => {
    if (user.resources.influence < influenceAmount) {
      toast.error('Insufficient influence');
      return;
    }
    nexusCoreAction('influence_global_event', influenceAmount);
  };

  return (
    <NexusContainer>
      <NexusHeader>
        <NexusTitle>NEXUS CORE</NexusTitle>
        <NexusSubtitle>
          The heart of the post-apocalyptic world. Control the global energy grid and influence world events.
          Your actions here affect all territories and players across the wasteland.
        </NexusSubtitle>
      </NexusHeader>

      <RotatingCore>
        <CoreRing className="outer" />
        <CoreRing className="middle" />
        <CoreRing className="inner" />
        <CoreCenter>
          <FiZap />
        </CoreCenter>
      </RotatingCore>

      <CoreGrid>
        <CoreSection
          initial={{ opacity: 0, x: -50 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
        >
          <SectionTitle>
            <FiZap />
            Energy Management
          </SectionTitle>
          
          <EnergyMeter>
            <EnergyBar>
              <EnergyFill 
                value={nexusCore.energy} 
                max={nexusCore.maxEnergy} 
              />
            </EnergyBar>
            <EnergyText>
              <span>Current Energy</span>
              <span>{nexusCore.energy} / {nexusCore.maxEnergy}</span>
            </EnergyText>
          </EnergyMeter>

          <div>
            <h4 style={{ color: '#00d4ff', marginBottom: '1rem' }}>Donate Energy</h4>
            <InputGroup>
              <Input
                type="number"
                value={donationAmount}
                onChange={(e) => setDonationAmount(parseInt(e.target.value) || 0)}
                min="1"
                max={user.resources.energy}
              />
              <ActionButton
                onClick={handleDonateEnergy}
                disabled={user.resources.energy < donationAmount}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <FiTrendingUp />
                Donate
              </ActionButton>
            </InputGroup>
          </div>

          <div>
            <h4 style={{ color: '#00d4ff', marginBottom: '1rem' }}>Extract Energy</h4>
            <InputGroup>
              <Input
                type="number"
                value={extractionAmount}
                onChange={(e) => setExtractionAmount(parseInt(e.target.value) || 0)}
                min="1"
                max={nexusCore.energy}
              />
              <ActionButton
                onClick={handleExtractEnergy}
                disabled={nexusCore.energy < extractionAmount}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <FiActivity />
                Extract
              </ActionButton>
            </InputGroup>
          </div>
        </CoreSection>

        <CoreSection
          initial={{ opacity: 0, x: 50 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          <SectionTitle>
            <FiGlobe />
            Global Influence
          </SectionTitle>
          
          <div style={{ marginBottom: '2rem' }}>
            <h4 style={{ color: '#00d4ff', marginBottom: '1rem' }}>Core Influence</h4>
            <div style={{ fontSize: '2rem', color: '#00d4ff', fontWeight: '700' }}>
              {nexusCore.influence}
            </div>
            <p style={{ color: '#a0a0a0', fontSize: '0.9rem' }}>
              Your influence points in the Nexus Core
            </p>
          </div>

          <div>
            <h4 style={{ color: '#00d4ff', marginBottom: '1rem' }}>Influence Events</h4>
            <InputGroup>
              <Input
                type="number"
                value={influenceAmount}
                onChange={(e) => setInfluenceAmount(parseInt(e.target.value) || 0)}
                min="1"
                max={user.resources.influence}
              />
              <ActionButton
                onClick={handleInfluenceEvent}
                disabled={user.resources.influence < influenceAmount}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                <FiTarget />
                Influence
              </ActionButton>
            </InputGroup>
            <p style={{ color: '#a0a0a0', fontSize: '0.8rem', marginTop: '0.5rem' }}>
              Use influence to affect global events and world conditions
            </p>
          </div>
        </CoreSection>
      </CoreGrid>

      <GlobalEvents>
        <SectionTitle>
          <FiActivity />
          Active Global Events
        </SectionTitle>
        
        {activeEvents.length === 0 ? (
          <p style={{ color: '#a0a0a0', textAlign: 'center', padding: '2rem' }}>
            No active global events at the moment. The wasteland is quiet...
          </p>
        ) : (
          activeEvents.map((event, index) => (
            <EventCard
              key={index}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
            >
              <EventTitle>{event.name}</EventTitle>
              <EventDescription>{event.description}</EventDescription>
              <EventEffects>
                {Object.entries(event.effects).map(([key, value]) => (
                  <EffectTag key={key}>
                    {key}: {value > 0 ? '+' : ''}{value}
                  </EffectTag>
                ))}
              </EventEffects>
            </EventCard>
          ))
        )}
      </GlobalEvents>
    </NexusContainer>
  );
};

export default NexusCore; 