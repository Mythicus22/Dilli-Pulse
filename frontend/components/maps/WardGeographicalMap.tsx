"use client";

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Car, Factory, Construction, MapPin } from 'lucide-react';

interface Ward {
  wardId: string;
  wardName: string;
  aqi: number;
  coordinates?: {
    lat: number;
    lng: number;
  };
  pollutionSources?: {
    vehicular: number;
    industrial: number;
    construction: number;
    residential: number;
  };
}

interface WardGeographicalMapProps {
  ward: Ward;
}

// Deterministic pseudo-random offset based on seed so markers don't jump on re-render
function seededOffset(seed: number, span: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return ((x - Math.floor(x)) - 0.5) * span;
}

const generatePollutionSources = (ward: Ward, center: { lat: number; lng: number }) => {
  const sources = [];
  const baseSeed = parseInt(ward.wardId, 10) || ward.wardName.length;

  if (ward.pollutionSources) {
    const trafficCount = Math.min(5, Math.floor(ward.pollutionSources.vehicular / 10));
    for (let i = 0; i < trafficCount; i++) {
      sources.push({
        type: 'traffic',
        lat: center.lat + seededOffset(baseSeed * 10 + i + 1, 0.02),
        lng: center.lng + seededOffset(baseSeed * 20 + i + 1, 0.02),
        intensity: ward.pollutionSources.vehicular,
        name: `Estimated Traffic Zone ${i + 1}`,
        description: `Model-estimated traffic area (${ward.pollutionSources.vehicular}% indicative share)`
      });
    }

    const industrialCount = Math.min(5, Math.floor(ward.pollutionSources.industrial / 15));
    for (let i = 0; i < industrialCount; i++) {
      sources.push({
        type: 'industrial',
        lat: center.lat + seededOffset(baseSeed * 30 + i + 2, 0.03),
        lng: center.lng + seededOffset(baseSeed * 40 + i + 2, 0.03),
        intensity: ward.pollutionSources.industrial,
        name: `Estimated Industrial Zone ${i + 1}`,
        description: `Model-estimated industrial influence (${ward.pollutionSources.industrial}% indicative share)`
      });
    }

    const constructionCount = Math.min(5, Math.floor(ward.pollutionSources.construction / 12));
    for (let i = 0; i < constructionCount; i++) {
      sources.push({
        type: 'construction',
        lat: center.lat + seededOffset(baseSeed * 50 + i + 3, 0.025),
        lng: center.lng + seededOffset(baseSeed * 60 + i + 3, 0.025),
        intensity: ward.pollutionSources.construction,
        name: `Estimated Dust/Construction Zone ${i + 1}`,
        description: `Model-estimated coarse dust zone (${ward.pollutionSources.construction}% indicative share)`
      });
    }
  }

  sources.push({
    type: 'monitoring',
    lat: center.lat,
    lng: center.lng,
    intensity: ward.aqi,
    name: `${ward.wardName} AQI Station`,
    description: `Assigned Monitoring Station - AQI: ${ward.aqi}`
  });

  return sources;
};

export default function WardGeographicalMap({ ward }: WardGeographicalMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapRef.current) return;

    const hasValidCoords =
      ward.coordinates &&
      Number.isFinite(ward.coordinates.lat) &&
      Number.isFinite(ward.coordinates.lng) &&
      ward.coordinates.lat !== 0 &&
      ward.coordinates.lng !== 0;

    const center = hasValidCoords
      ? ward.coordinates!
      : { lat: 28.6139, lng: 77.2090 };

    const map = L.map(mapRef.current).setView([center.lat, center.lng], 13);
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors'
    }).addTo(map);

    const sources = generatePollutionSources(ward, center);

    sources.forEach(source => {
      let iconHtml = '';
      let color = '';

      switch (source.type) {
        case 'traffic':
          color = '#3b82f6';
          iconHtml = `<div style="background-color:${color};width:25px;height:25px;border-radius:50%;border:2px solid white;display:flex;align-items:center;justify-content:center;color:white;font-size:12px;box-shadow:0 2px 4px rgba(0,0,0,0.3);">🚗</div>`;
          break;
        case 'industrial':
          color = '#ef4444';
          iconHtml = `<div style="background-color:${color};width:25px;height:25px;border-radius:50%;border:2px solid white;display:flex;align-items:center;justify-content:center;color:white;font-size:12px;box-shadow:0 2px 4px rgba(0,0,0,0.3);">🏭</div>`;
          break;
        case 'construction':
          color = '#f97316';
          iconHtml = `<div style="background-color:${color};width:25px;height:25px;border-radius:50%;border:2px solid white;display:flex;align-items:center;justify-content:center;color:white;font-size:12px;box-shadow:0 2px 4px rgba(0,0,0,0.3);">🏗️</div>`;
          break;
        case 'monitoring':
          color = '#10b981';
          iconHtml = `<div style="background-color:${color};width:30px;height:30px;border-radius:50%;border:3px solid white;display:flex;align-items:center;justify-content:center;color:white;font-size:14px;box-shadow:0 2px 6px rgba(0,0,0,0.4);">📡</div>`;
          break;
      }

      const customIcon = L.divIcon({
        className: 'custom-pollution-marker',
        html: iconHtml,
        iconSize: [25, 25],
        iconAnchor: [12.5, 12.5]
      });

      L.marker([source.lat, source.lng], { icon: customIcon })
        .addTo(map)
        .bindPopup(`
          <div style="min-width: 200px;">
            <h3 style="margin: 0 0 8px 0; font-weight: bold;">${source.name}</h3>
            <p style="margin: 4px 0; font-size: 13px;">${source.description}</p>
          </div>
        `);
    });

    L.circle([center.lat, center.lng], {
      color: '#6366f1',
      fillColor: '#6366f1',
      fillOpacity: 0.1,
      radius: 1000
    }).addTo(map);

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [ward]);

  return (
    <div className="w-full relative z-0 isolate">
      <div ref={mapRef} className="h-[400px] w-full rounded-xl border border-slate-200 relative z-0" />

      {/* Pollution Sources Summary */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="flex items-center gap-2 p-3 bg-blue-50 rounded-lg border border-blue-200">
          <Car size={20} className="text-blue-600" />
          <div>
            <div className="text-lg font-bold text-blue-900">{ward.pollutionSources?.vehicular ?? 0}%</div>
            <div className="text-sm text-blue-700 font-medium">Traffic</div>
            <div className="text-xs text-blue-600">Estimated share</div>
          </div>
        </div>
        <div className="flex items-center gap-2 p-3 bg-red-50 rounded-lg border border-red-200">
          <Factory size={20} className="text-red-600" />
          <div>
            <div className="text-lg font-bold text-red-900">{ward.pollutionSources?.industrial ?? 0}%</div>
            <div className="text-sm text-red-700 font-medium">Industrial</div>
            <div className="text-xs text-red-600">Estimated share</div>
          </div>
        </div>
        <div className="flex items-center gap-2 p-3 bg-orange-50 rounded-lg border border-orange-200">
          <Construction size={20} className="text-orange-600" />
          <div>
            <div className="text-lg font-bold text-orange-900">{ward.pollutionSources?.construction ?? 0}%</div>
            <div className="text-sm text-orange-700 font-medium">Construction</div>
            <div className="text-xs text-orange-600">Estimated share</div>
          </div>
        </div>
        <div className="flex items-center gap-2 p-3 bg-green-50 rounded-lg border border-green-200">
          <MapPin size={20} className="text-green-600" />
          <div>
            <div className="text-lg font-bold text-green-900">{ward.aqi}</div>
            <div className="text-sm text-green-700 font-medium">AQI Station</div>
            <div className="text-xs text-green-600">Station reading</div>
          </div>
        </div>
      </div>
    </div>
  );
}
