import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import kgData from './data/constantine_kg.json';
import phrasebookData from './data/darija_phrasebook.json';
import historyData from './data/history_timeline.json';

import Navbar, { Footer } from './components/Navbar.jsx';
import HomeView from './components/HomeView.jsx';
import FoodStaysView from './components/FoodStaysView.jsx';
import VisionBridgesView from './components/VisionBridgesView.jsx';
import DarijaPassesView from './components/DarijaPassesView.jsx';
import EmergencyView from './components/EmergencyView.jsx';
import GroqKeyModal from './components/GroqKeyModal.jsx';
import OfflinePassModal from './components/OfflinePassModal.jsx';
import { generateOfflinePass, getCurrentDayCode } from './engine/rcrEngine.js';

const VALID_VIEWS = ['home', 'food', 'vision', 'darija', 'emergency'];

function getHashView() {
  const hash = (window.location.hash || '').replace(/^#\/?/, '').trim();
  return VALID_VIEWS.includes(hash) ? hash : 'home';
}

export default function App() {
  const [activeView, setActiveView] = useState(getHashView);
  const [anchorId, setAnchorId] = useState('hotel_cirta');
  const [groqModalOpen, setGroqModalOpen] = useState(false);
  const [activePass, setActivePass] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 4500);
  };

  useEffect(() => {
    const onHashChange = () => setActiveView(getHashView());
    const onTtsNotice = (ev) => {
      if (ev?.detail) showToast(ev.detail);
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('cirta:tts-notice', onTtsNotice);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('cirta:tts-notice', onTtsNotice);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleNavigate = (view) => {
    if (!VALID_VIEWS.includes(view)) return;
    setActiveView(view);
    if (window.location.hash !== `#${view}`) {
      window.location.hash = view;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPass = (node) => {
    if (!node) return;
    setActivePass(generateOfflinePass(node, { dayLabel: getCurrentDayCode() }));
  };

  if (activeView === 'emergency') {
    return <EmergencyView onBack={() => handleNavigate('home')} />;
  }

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body flex flex-col">
      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        onOpenGroqModal={() => setGroqModalOpen(true)}
      />

      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-amber-400/50 flex items-center gap-2.5 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {activeView === 'home' && (
        <HomeView
          kgData={kgData}
          anchorId={anchorId}
          onAnchorChange={setAnchorId}
          onNavigate={handleNavigate}
          onOpenPass={handleOpenPass}
          onOpenGroqModal={() => setGroqModalOpen(true)}
        />
      )}

      {activeView === 'food' && (
        <FoodStaysView kgData={kgData} historyData={historyData} anchorId={anchorId} />
      )}

      {activeView === 'vision' && (
        <VisionBridgesView
          kgData={kgData}
          onAnchorChange={(id) => {
            setAnchorId(id);
            const node = kgData.find((n) => n.id === id);
            if (node) showToast(`Position mise à jour : ${node.name} ✓`);
          }}
        />
      )}

      {activeView === 'darija' && (
        <DarijaPassesView phrasebookData={phrasebookData} kgData={kgData} />
      )}

      <Footer onNavigate={handleNavigate} />

      <OfflinePassModal passData={activePass} onClose={() => setActivePass(null)} />
      <GroqKeyModal
        isOpen={groqModalOpen}
        onClose={() => setGroqModalOpen(false)}
        onSaved={() => showToast('Clé API Groq mise à jour ✓')}
      />
    </div>
  );
}
