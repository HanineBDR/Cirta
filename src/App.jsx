import React, { useEffect, useState } from 'react';
import kgData from './data/constantine_kg.json';
import phrasebookData from './data/darija_phrasebook.json';
import historyData from './data/history_timeline.json';

import Navbar, { Footer } from './components/Navbar.jsx';
import HomeView from './components/HomeView.jsx';
import FoodStaysView from './components/FoodStaysView.jsx';
import VisionBridgesView from './components/VisionBridgesView.jsx';
import DarijaPassesView from './components/DarijaPassesView.jsx';
import EmergencyView from './components/EmergencyView.jsx';

const VALID_VIEWS = ['home', 'food', 'vision', 'darija', 'emergency'];

function getHashView() {
  const hash = (window.location.hash || '').replace(/^#\/?/, '').trim();
  return VALID_VIEWS.includes(hash) ? hash : 'home';
}

export default function App() {
  const [activeView, setActiveView] = useState(getHashView);
  const [anchorId, setAnchorId] = useState('hotel_cirta');

  useEffect(() => {
    const onHashChange = () => setActiveView(getHashView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = (view) => {
    if (!VALID_VIEWS.includes(view)) return;
    setActiveView(view);
    if (window.location.hash !== `#${view}`) {
      window.location.hash = view;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Placeholder hooks for wiring RCR backend / Whisper / multilingual-e5-base / Groq openai/gpt-oss-120b
  const handleAskAgent = null;
  const handleTranscribeAudio = null;

  if (activeView === 'emergency') {
    return <EmergencyView onBack={() => handleNavigate('home')} />;
  }

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body flex flex-col">
      <Navbar activeView={activeView} onNavigate={handleNavigate} />

      {activeView === 'home' && (
        <HomeView
          kgData={kgData}
          anchorId={anchorId}
          onAnchorChange={setAnchorId}
          onNavigate={handleNavigate}
          onAskAgent={handleAskAgent}
          onTranscribeAudio={handleTranscribeAudio}
        />
      )}

      {activeView === 'food' && (
        <FoodStaysView kgData={kgData} historyData={historyData} anchorId={anchorId} />
      )}

      {activeView === 'vision' && (
        <VisionBridgesView kgData={kgData} onAnchorChange={setAnchorId} />
      )}

      {activeView === 'darija' && (
        <DarijaPassesView phrasebookData={phrasebookData} kgData={kgData} />
      )}

      <Footer onNavigate={handleNavigate} />
    </div>
  );
}
