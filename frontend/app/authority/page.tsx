"use client";

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, TrendingUp, Activity, MapPin, RefreshCw, Shield, Users } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { fetchBackendJson } from '@/lib/api';

const DelhiGeographicalMap = dynamic(() => import('@/components/maps/DelhiGeographicalMap'), {
  ssr: false,
  loading: () => <div className="h-[400px] bg-slate-100 animate-pulse rounded-xl flex items-center justify-center">Loading Delhi Map...</div>
});

interface Ward {
  wardId: string;
  wardName: string;
  zone: string;
  aqi: number;
  status: string;
  ranking: number;
  coordinates: { lat: number; lng: number };
  pollutants: { pm25: number; pm10: number; no2: number; so2: number; co: number; o3: number };
  officer?: { name: string; contact: string; email: string };
}

function getStatus(aqi: number): string {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 200) return 'Poor';
  if (aqi <= 300) return 'Very Poor';
  return 'Severe';
}

export default function AuthorityDashboardPage() {
  const [wards, setWards] = useState<Ward[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const data = await fetchBackendJson('/api/pollution/wards');
      const rawWards: any[] = data?.data?.wards || [];

      const mapped: Ward[] = rawWards.map((w) => {
        const aqi = Number(w.aqi) || 0;
        return {
          wardId: String(w.ward_number),
          wardName: w.ward_name || `Ward ${w.ward_number}`,
          zone: w.zone || 'Unknown',
          aqi,
          status: getStatus(aqi),
          ranking: 0,
          coordinates:
            Array.isArray(w.city_geo) && w.city_geo.length >= 2
              ? { lat: Number(w.city_geo[0]), lng: Number(w.city_geo[1]) }
              : { lat: 28.6139, lng: 77.2090 },
          pollutants: {
            pm25: Number(w.iaqi_pm25) || 0,
            pm10: Number(w.iaqi_pm10) || 0,
            no2: Number(w.iaqi_no2) || 0,
            so2: Number(w.iaqi_so2) || 0,
            co: Number(w.iaqi_co) || 0,
            o3: Number(w.iaqi_o3) || 0,
          },
          officer: w.officer,
        };
      });

      // Rank worst first for authority action triage
      const sorted = mapped.sort((a, b) => b.aqi - a.aqi);
      sorted.forEach((w, idx) => (w.ranking = idx + 1));
      setWards(sorted);
    } catch (err: any) {
      setError(err?.message || 'Unable to fetch dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleManualSync = async () => {
    setRefreshing(true);
    try {
      await fetchBackendJson('/api/pollution/update', { method: 'POST' });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to trigger WAQI refresh.');
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading real-time Delhi authority metrics...</p>
        </div>
      </div>
    );
  }

  const avgAqi = wards.length > 0 ? Math.round(wards.reduce((sum, w) => sum + w.aqi, 0) / wards.length) : 0;
  const severeCount = wards.filter(w => w.aqi > 300).length;
  const poorCount = wards.filter(w => w.aqi > 200 && w.aqi <= 300).length;
  const uniqueOfficers = new Set(wards.map(w => w.officer?.email).filter(Boolean)).size;
  const topCritical = wards.slice(0, 8);

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-red-700 text-sm">
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
          <button onClick={loadData} className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold">
            Retry
          </button>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase text-slate-500">City Avg AQI</span>
            <Activity className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-3xl font-black text-slate-900">{avgAqi}</p>
          <p className="text-xs text-slate-500 mt-1">{getStatus(avgAqi)} • {wards.length} wards</p>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase text-slate-500">Severe Wards (&gt;300)</span>
            <AlertTriangle className="w-5 h-5 text-red-600" />
          </div>
          <p className="text-3xl font-black text-red-600">{severeCount}</p>
          <p className="text-xs text-slate-500 mt-1">GRAP Stage III / IV alert</p>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase text-slate-500">Very Poor (201–300)</span>
            <Shield className="w-5 h-5 text-orange-500" />
          </div>
          <p className="text-3xl font-black text-orange-600">{poorCount}</p>
          <p className="text-xs text-slate-500 mt-1">GRAP Stage II watch</p>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase text-slate-500">MCD Nodal Officers</span>
            <Users className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-3xl font-black text-slate-900">{uniqueOfficers}</p>
          <p className="text-xs text-slate-500 mt-1">Across 12 MCD zones</p>
        </div>
      </div>

      {/* Map + Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-slate-200"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-blue-600" />
              Delhi Live Ward Heatmap
            </h3>
            <button
              onClick={handleManualSync}
              disabled={refreshing}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 disabled:opacity-60"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? 'Syncing Stations...' : 'Refresh WAQI Now'}
            </button>
          </div>
          <DelhiGeographicalMap wards={wards} onWardSelect={() => {}} />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col"
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-red-600" />
              Critical Wards
            </h3>
            <Link href="/authority/wards" className="text-xs font-bold text-blue-600 hover:underline">
              View All
            </Link>
          </div>
          <div className="space-y-3 overflow-y-auto max-h-[420px]">
            {topCritical.map((w) => (
              <div key={w.wardId} className="p-3 rounded-xl border border-slate-100 bg-slate-50 flex items-center justify-between">
                <div className="min-w-0 pr-2">
                  <p className="font-semibold text-slate-900 text-sm truncate">{w.wardName}</p>
                  <p className="text-xs text-slate-500">Ward #{w.wardId} • {w.zone}</p>
                  {w.officer?.name && (
                    <p className="text-[11px] text-blue-700 truncate">{w.officer.name}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-xl font-black text-red-600">{w.aqi}</p>
                  <p className="text-[10px] font-bold uppercase text-slate-500">{w.status}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
