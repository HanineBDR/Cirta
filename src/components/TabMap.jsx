import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Ticket,
  ExternalLink,
  Footprints,
  Car,
  Layers,
  Navigation,
} from 'lucide-react';
import {
  getAllNodes,
  getNodeById,
  haversineKm,
  estimateTransit,
  STARTING_POINT_IDS,
} from '../engine/rcrEngine';

const CATEGORY_FILTERS = [
  { id: 'all', label: 'Tous', color: '#064E3B' },
  { id: 'monument', label: 'Monuments', color: '#059669' },
  { id: 'hotel', label: 'Hôtels', color: '#4F46E5' },
  { id: 'food', label: 'Makla', color: '#D97706' },
  { id: 'artisan_culture', label: 'Artisans & Culture', color: '#E11D48' },
];

const CAT_COLORS = {
  monument: '#059669',
  hotel: '#4F46E5',
  food: '#D97706',
  artisan_culture: '#E11D48',
};

export default function TabMap({
  startNodeId,
  onChangeStartNode,
  focusedNodeId,
  onOpenPass,
  dayCode,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedNode, setSelectedNode] = useState(() =>
    getNodeById(focusedNodeId || 'pont_sidi_mcid')
  );
  const [showGraphEdges, setShowGraphEdges] = useState(true);

  const allNodes = getAllNodes();
  const startNode = getNodeById(startNodeId);
  const selectableStarts = allNodes.filter(
    (n) => STARTING_POINT_IDS.includes(n.id) || n.id === startNodeId
  );

  useEffect(() => {
    if (focusedNodeId) {
      setSelectedNode(getNodeById(focusedNodeId));
    }
  }, [focusedNodeId]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [36.365, 6.6147],
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-render markers and dashed polylines when filter, startNode, or selectedNode changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const visibleNodes =
      categoryFilter === 'all'
        ? allNodes
        : allNodes.filter((n) => n.category === categoryFilter || n.id === startNodeId);

    // 1. Dashed polylines for nearby_ids graph edges
    if (showGraphEdges) {
      const drawnPairs = new Set();
      visibleNodes.forEach((node) => {
        (node.nearby_ids || []).forEach((targetId) => {
          const target = visibleNodes.find((x) => x.id === targetId);
          if (!target) return;
          const key = [node.id, target.id].sort().join('--');
          if (drawnPairs.has(key)) return;
          drawnPairs.add(key);

          L.polyline(
            [
              [node.lat, node.lng],
              [target.lat, target.lng],
            ],
            {
              color: '#064E3B',
              weight: 1.8,
              opacity: 0.45,
              dashArray: '5, 6',
            }
          ).addTo(group);
        });
      });
    }

    // Active route line between Ana rani hna and selectedNode
    if (selectedNode && selectedNode.id !== startNode.id) {
      L.polyline(
        [
          [startNode.lat, startNode.lng],
          [selectedNode.lat, selectedNode.lng],
        ],
        {
          color: '#D97706',
          weight: 3.5,
          opacity: 0.9,
          dashArray: '8, 6',
        }
      ).addTo(group);
    }

    // 2. Category markers
    visibleNodes.forEach((node) => {
      const isStart = node.id === startNode.id;
      const isSelected = selectedNode?.id === node.id;
      const color = CAT_COLORS[node.category] || '#064E3B';
      const distKm = haversineKm(startNode.lat, startNode.lng, node.lat, node.lng);
      const transit = estimateTransit(distKm);

      if (isStart) {
        const userIcon = L.divIcon({
          className: 'cirta-user-pin',
          html: `<div style="display:flex;align-items:center;gap:4px;background:#064E3B;color:#FEF3C7;padding:4px 9px;border-radius:9999px;font-size:11px;font-weight:800;border:2px solid #F59E0B;box-shadow:0 4px 12px rgba(0,0,0,0.3);white-space:nowrap;">📍 Ana rani hna</div>`,
          iconSize: [110, 28],
          iconAnchor: [55, 14],
        });
        const marker = L.marker([node.lat, node.lng], { icon: userIcon, zIndexOffset: 900 }).addTo(
          group
        );
        marker.bindPopup(
          `<div style="font-family:Inter,sans-serif;font-size:12px;">
            <strong style="color:#064E3B;">📍 Position simulée : ${node.name}</strong><br/>
            <span>Aucun GPS requis (Haversine actif)</span>
          </div>`
        );
        marker.on('click', () => setSelectedNode(node));
        return;
      }

      const circle = L.circleMarker([node.lat, node.lng], {
        radius: isSelected ? 10 : 7.5,
        color: isSelected ? '#1C1917' : '#FFFFFF',
        weight: isSelected ? 3 : 2,
        fillColor: color,
        fillOpacity: 0.95,
      }).addTo(group);

      const priceText = node.price_da === 0 ? 'Gratuit' : `${node.price_da} DA`;
      circle.bindPopup(
        `<div style="font-family:Inter,sans-serif;font-size:12px;max-width:210px;">
          <strong style="color:#064E3B;">${node.name}</strong><br/>
          <span style="color:#D97706;font-weight:700;">${priceText}</span> · ${transit.distanceKm} km (${transit.walkMin} min à pied)<br/>
          <p style="margin:4px 0 0;color:#44403C;font-size:11px;">${node.visual_cue}</p>
        </div>`
      );
      circle.on('click', () => setSelectedNode(node));
    });
  }, [allNodes, categoryFilter, startNode, startNodeId, selectedNode, showGraphEdges]);

  useEffect(() => {
    if (mapInstanceRef.current && focusedNodeId) {
      const target = getNodeById(focusedNodeId);
      mapInstanceRef.current.setView([target.lat, target.lng], 15, { animate: true });
    }
  }, [focusedNodeId]);

  const activeTransit = selectedNode
    ? estimateTransit(haversineKm(startNode.lat, startNode.lng, selectedNode.lat, selectedNode.lng))
    : null;

  return (
    <div className="space-y-3">
      {/* Top Bar: Ana rani hna + Filter Pills */}
      <div className="bg-white rounded-2xl border border-stone-200 p-3.5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <Navigation className="w-4 h-4 text-[#064E3B] shrink-0" />
            <span className="text-xs font-extrabold text-[#064E3B] shrink-0">Ana rani hna :</span>
            <select
              value={startNodeId}
              onChange={(e) => onChangeStartNode(e.target.value)}
              className="flex-1 rounded-xl border border-stone-300 bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-bold text-stone-900"
            >
              {selectableStarts.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setShowGraphEdges((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
              showGraphEdges
                ? 'bg-emerald-50 border-[#064E3B] text-[#064E3B]'
                : 'bg-stone-50 border-stone-200 text-stone-600'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Graphe nearby_ids
          </button>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_FILTERS.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategoryFilter(cat.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                categoryFilter === cat.id
                  ? 'bg-[#064E3B] text-white border-[#064E3B]'
                  : 'bg-[#FAF8F5] text-stone-700 border-stone-200 hover:bg-stone-100'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: cat.color }}
              />
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Leaflet Map Canvas */}
      <div className="relative rounded-2xl overflow-hidden border border-stone-300 shadow-sm bg-stone-200">
        <div ref={mapContainerRef} className="w-full h-[380px] sm:h-[440px]" />
      </div>

      {/* Selected Node Detail Card */}
      {selectedNode && activeTransit && (
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200">
                  {selectedNode.open_days.includes(dayCode)
                    ? `Ouvert (${dayCode})`
                    : `Fermé (${dayCode})`}
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700">
                  {selectedNode.source_name}
                </span>
              </div>
              <h4 className="text-base font-extrabold text-stone-900">{selectedNode.name}</h4>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-[#FEF3C7] text-amber-950 text-xs font-extrabold border border-amber-300 shrink-0">
              {selectedNode.price_da === 0 ? 'Gratuit' : `${selectedNode.price_da} DA`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs bg-[#FAF8F5] rounded-xl px-3 py-2 border border-stone-200">
            <span className="font-bold text-stone-900">
              Depuis {startNode.name} : {activeTransit.distanceKm} km
            </span>
            <span className="inline-flex items-center gap-1 text-[#064E3B] font-semibold">
              <Footprints className="w-3.5 h-3.5" /> {activeTransit.walkMin} min à pied
            </span>
            <span className="inline-flex items-center gap-1 text-[#D97706] font-semibold">
              <Car className="w-3.5 h-3.5" /> {activeTransit.taxiMin} min taxi
            </span>
          </div>

          <p className="text-xs text-stone-700 leading-relaxed">
            <strong className="text-[#064E3B] inline-flex items-center gap-1 mr-1">
              <MapPin className="w-3.5 h-3.5 text-[#D97706]" /> Repère visuel :
            </strong>
            {selectedNode.visual_cue}
          </p>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${selectedNode.lat},${selectedNode.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-stone-300 text-stone-800 text-xs font-bold hover:bg-stone-50"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Google Maps
            </a>
            <button
              onClick={() => onOpenPass(selectedNode)}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#064E3B] text-white text-xs font-bold hover:bg-[#065F46]"
            >
              <Ticket className="w-3.5 h-3.5 text-amber-300" /> Chid Blassa (Pass)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
