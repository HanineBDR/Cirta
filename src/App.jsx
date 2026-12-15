import React, { useState, useEffect, useRef } from 'react';
import {
  Compass,
  Clock,
  Activity,
  Map as MapIcon,
  Languages,
  Camera,
  KeyRound,
  MapPin,
  CheckCircle2,
} from 'lucide-react';
import {
  getCurrentDayCode,
  getNodeById,
  generateOfflinePass,
} from './engine/rcrEngine';
import TabConcierge from './components/TabConcierge';
import TabChronoEscapade from './components/TabChronoEscapade';
import TabBridgePulse from './components/TabBridgePulse';
import TabMap from './components/TabMap';
import TabDarijaHistory from './components/TabDarijaHistory';
import CirtaLensModal from './components/CirtaLensModal';
import OfflinePassModal from './components/OfflinePassModal';
import GroqKeyModal from './components/GroqKeyModal';

const TABS = [
  { id: 'concierge', label: 'Concierge IA', shortLabel: 'Concierge', icon: Compass },
  { id: 'chrono', label: 'Chrono-Escapade', shortLabel: 'Chrono', icon: Clock },
  { id: 'pulse', label: 'BridgePulse Live', shortLabel: 'BridgePulse', icon: Activity },
  { id: 'map', label: 'Carte & Lieux', shortLabel: 'Carte', icon: MapIcon },
  { id: 'culture', label: 'Darija & Histoire', shortLabel: 'Darija', icon: Languages },
];

export default function App() {
  const [activeTab, setActiveTab] = useState('concierge');
  const [startNodeId, setStartNodeId] = useState('place_breche');
  const [dayCode, setDayCode] = useState(() => getCurrentDayCode());
  const [focusedMapNodeId, setFocusedMapNodeId] = useState(null);

  const [cirtaLensOpen, setCirtaLensOpen] = useState(false);
  const [groqModalOpen, setGroqModalOpen] = useState(false);
  const [activePass, setActivePass] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [externalQueryTrigger, setExternalQueryTrigger] = useState(null);
  const [activeRoute, setActiveRoute] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 4500);
  };

  useEffect(() => {
    const onTtsNotice = (ev) => {
      if (ev?.detail) showToast(ev.detail);
    };
    window.addEventListener('cirta:tts-notice', onTtsNotice);
    return () => {
      window.removeEventListener('cirta:tts-notice', onTtsNotice);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleOpenPass = (node) => {
    const pass = generateOfflinePass(node, { dayLabel: dayCode });
    setActivePass(pass);
  };

  const handleLocationUpdatedFromLens = (matchedNode) => {
    setStartNodeId(matchedNode.id);
    showToast(`Position mise à jour : Vous êtes devant ${matchedNode.name} ✓`);
  };

  const handleExploreAroundFromLens = (matchedNode) => {
    setStartNodeId(matchedNode.id);
    setActiveTab('concierge');
    setExternalQueryTrigger({
      query: `Je suis devant ${matchedNode.name}, que visiter et où manger autour à pied ?`,
      startNodeId: matchedNode.id,
      ts: Date.now(),
    });
  };

  const handleJumpToMapSpot = (nodeId) => {
    setFocusedMapNodeId(nodeId);
    setActiveTab('map');
  };

  const handleExploreEraWithAgent = (agentQuery) => {
    setActiveTab('concierge');
    setExternalQueryTrigger({
      query: agentQuery,
      startNodeId,
      ts: Date.now(),
    });
  };

  const currentStartNode = getNodeById(startNodeId);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-stone-900">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#064E3B] text-white shadow-md">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-stone-950 font-black text-lg flex items-center justify-center shadow shrink-0">
              C
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                  CirtaAI
                </h1>
                <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 text-amber-200">
                  Constantine
                </span>
              </div>
              <p className="text-[11px] text-emerald-100 truncate flex items-center gap-1">
                <MapPin className="w-3 h-3 text-amber-300 shrink-0" />
                <span className="truncate">
                  Ana rani hna : <strong className="text-white">{currentStartNode.name}</strong>
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setCirtaLensOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-[#D97706] hover:bg-amber-600 text-white text-xs font-extrabold shadow transition"
            >
              <Camera className="w-4 h-4" />
              <span className="hidden xs:inline sm:inline">Scanner un lieu</span>
              <span className="sm:hidden">Photo</span>
            </button>

            <button
              onClick={() => setGroqModalOpen(true)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-200 transition"
              title="Configurer clé API Groq"
              aria-label="Configuration Groq"
            >
              <KeyRound className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Desktop / Tablet Top Navigation */}
        <nav className="hidden md:block bg-[#053F30] border-t border-white/10">
          <div className="max-w-5xl mx-auto px-6 flex items-center gap-1">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition ${
                    active
                      ? 'border-amber-400 text-amber-300 bg-white/5'
                      : 'border-transparent text-emerald-100 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Live Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 max-w-md w-[92%] bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-amber-400/50 flex items-center gap-2.5 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3.5 sm:px-6 pt-4 pb-24 md:pb-8">
        {activeTab === 'concierge' && (
          <TabConcierge
            startNodeId={startNodeId}
            onChangeStartNode={setStartNodeId}
            dayCode={dayCode}
            onChangeDayCode={setDayCode}
            onOpenCirtaLens={() => setCirtaLensOpen(true)}
            onOpenPass={handleOpenPass}
            onPlanGenerated={(planResult) => setActiveRoute(planResult)}
            onViewOnMap={() => setActiveTab('map')}
            externalQueryTrigger={externalQueryTrigger}
            onConsumedExternalQuery={() => setExternalQueryTrigger(null)}
          />
        )}

        {activeTab === 'chrono' && (
          <TabChronoEscapade dayCode={dayCode} onOpenPass={handleOpenPass} />
        )}

        {activeTab === 'pulse' && (
          <TabBridgePulse onJumpToSpot={handleJumpToMapSpot} />
        )}

        {activeTab === 'map' && (
          <TabMap
            startNodeId={startNodeId}
            onChangeStartNode={setStartNodeId}
            focusedNodeId={focusedMapNodeId}
            onOpenPass={handleOpenPass}
            dayCode={dayCode}
            activeRoute={activeRoute}
            onClearRoute={() => setActiveRoute(null)}
          />
        )}

        {activeTab === 'culture' && (
          <TabDarijaHistory onExploreEraWithAgent={handleExploreEraWithAgent} />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        <div className="grid grid-cols-5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center py-2 px-1 gap-0.5 text-[10px] font-bold transition ${
                  active ? 'text-[#064E3B]' : 'text-stone-500'
                }`}
              >
                <div
                  className={`p-1.5 rounded-xl transition ${
                    active ? 'bg-[#FEF3C7] text-[#064E3B]' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="truncate max-w-full">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Modals */}
      <CirtaLensModal
        isOpen={cirtaLensOpen}
        onClose={() => setCirtaLensOpen(false)}
        onLocationUpdated={handleLocationUpdatedFromLens}
        onExploreAround={handleExploreAroundFromLens}
        onOpenPass={handleOpenPass}
      />

      <OfflinePassModal
        passData={activePass}
        onClose={() => setActivePass(null)}
      />

      <GroqKeyModal
        isOpen={groqModalOpen}
        onClose={() => setGroqModalOpen(false)}
        onSaved={() => showToast('Clé API Groq mise à jour ✓')}
      />
    </div>
  );
}
