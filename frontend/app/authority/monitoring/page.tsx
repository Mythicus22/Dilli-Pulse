"use client";

import { useState, useEffect, useCallback } from 'react';
import { Activity, Radio, AlertTriangle, RefreshCw, MapPin } from 'lucide-react';
import { fetchBackendJson } from '@/lib/api';

interface StationRecord {
  uid: number;
  name: string;
  aqi: number;
  status: string;
  dominantPollutant: string;
  pm25: number;
  pm10: number;
  no2: number;
  so2: number;
  co: number;
  o3: number;
  lastUpdated: string;
  wardsCount: number;
  zones: string[];
}

function getStatus(aqi: number): string {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 200) return 'Poor';
  if (aqi <= 300) return 'Very Poor';
  return 'Severe';
}

export default function MonitoringStationsPage() {
  const [stations, setStations] = useState<StationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<any>(null);

  const loadStations = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [wardsRes, healthRes] = await Promise.all([
        fetchBackendJson('/api/pollution/wards'),
        fetchBackendJson('/api/pollution/health').catch(() => null),
      ]);

      if (healthRes?.data) setHealth(healthRes.data);

      const rawWards: any[] = wardsRes?.data?.wards || [];
      const stationMap = new Map<number, StationRecord>();

      for (const w of rawWards) {
        const uid = Number(w.station_uid) || Number(w.idx);
        if (!uid) continue;

        if (!stationMap.has(uid)) {
          const aqi = Number(w.aqi) || 0;
          stationMap.set(uid, {
            uid,
            name: w.city_name || `Station #${uid}`,
            aqi,
            status: getStatus(aqi),
            dominantPollutant: String(w.dominentpol || 'pm25').toUpperCase(),
            pm25: Number(w.iaqi_pm25) || 0,
            pm10: Number(w.iaqi_pm10) || 0,
            no2: Number(w.iaqi_no2) || 0,
            so2: Number(w.iaqi_so2) || 0,
            co: Number(w.iaqi_co) || 0,
            o3: Number(w.iaqi_o3) || 0,
            lastUpdated: w.timestamp_ist_iso || w.generated_at_ist || '',
            wardsCount: 0,
            zones: [],
          });
        }

        const st = stationMap.get(uid)!;
        st.wardsCount += 1;
        if (w.zone && !st.zones.includes(w.zone)) {
          st.zones.push(w.zone);
        }
      }

      setStations(Array.from(stationMap.values()).sort((a, b) => b.aqi - a.aqi));
    } catch (err: any) {
      setError(err?.message || 'Unable to load monitoring stations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStations();
  }, [loadStations]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-2 text-red-700 text-sm">
            <AlertTriangle size={18} /> {error}
          </div>
          <button onClick={loadStations} className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold">
            Retry
          </button>
        </div>
      )}

      {/* Scheduler Health Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase mb-1">
            <Radio size={14} className="text-emerald-600" /> Unique Stations
          </div>
          <p className="text-3xl font-black text-slate-900">{stations.length}</p>
          <p className="text-xs text-slate-500 mt-1">Deduplicated across 250 wards</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase mb-1">
            <Activity size={14} className="text-blue-600" /> Scheduler Status
          </div>
          <p className="text-2xl font-black text-slate-900 capitalize">
            {health?.scheduler?.status || 'Unknown'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Every {health?.scheduler?.intervalMinutes || 15} min (WAQI live)
          </p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase mb-1">WAQI API</p>
            <p className="text-2xl font-black text-slate-900 capitalize">
              {health?.apiConnectivity?.status || 'Checking'}
            </p>
          </div>
          <button
            onClick={loadStations}
            className="p-2.5 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700"
            aria-label="Reload stations"
          >
            <RefreshCw size={18} />
          </button>
        </div>
      </div>

      {/* Stations Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Station</th>
                <th className="px-4 py-3">AQI</th>
                <th className="px-4 py-3">Dominant</th>
                <th className="px-4 py-3">PM2.5 / PM10</th>
                <th className="px-4 py-3">NO2 / SO2 / CO / O3</th>
                <th className="px-4 py-3">Wards Mapped</th>
                <th className="px-4 py-3">Last Reading</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stations.map((s) => (
                <tr key={s.uid} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <MapPin size={14} className="text-blue-500 flex-shrink-0" />
                      {s.name}
                    </div>
                    <div className="text-xs text-slate-500">UID #{s.uid} • {s.zones.join(', ')}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-black text-slate-900 text-base">{s.aqi}</span>
                    <span className="block text-xs text-slate-500">{s.status}</span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700">{s.dominantPollutant}</td>
                  <td className="px-4 py-3 text-slate-700">{s.pm25} / {s.pm10}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{s.no2} / {s.so2} / {s.co} / {s.o3}</td>
                  <td className="px-4 py-3 font-medium text-slate-700">{s.wardsCount}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                    {s.lastUpdated ? new Date(s.lastUpdated).toLocaleString() : 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
