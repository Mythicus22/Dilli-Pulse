"use client";

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Download, TrendingUp, AlertTriangle, Activity, Users, RefreshCw } from 'lucide-react';
import dynamic from 'next/dynamic';

const WardGeographicalMap = dynamic(() => import('@/components/maps/WardGeographicalMap'), {
  ssr: false,
  loading: () => <div className="h-[400px] bg-slate-100 animate-pulse rounded-xl flex items-center justify-center">Loading Map...</div>
});

interface Ward {
  wardId: string;
  wardName: string;
  zone: string;
  aqi: number;
  status: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  pollutants: {
    pm25: number;
    pm10: number;
    no2: number;
    so2: number;
    co: number;
    o3: number;
  };
  officer?: {
    name: string;
    designation: string;
    email: string;
    contact: string;
    address: string;
  };
  grapLevel: number;
  lastUpdated: string;
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5001';

export default function WardAnalysisPage() {
  const [selectedWard, setSelectedWard] = useState<Ward | null>(null);
  const [wards, setWards] = useState<Ward[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const getStatusFromAQI = (aqi: number): string => {
    if (aqi <= 50) return 'Good';
    if (aqi <= 100) return 'Moderate';
    if (aqi <= 200) return 'Poor';
    if (aqi <= 300) return 'Very Poor';
    return 'Severe';
  };

  const fetchWardData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`${BACKEND_URL}/api/pollution/wards`);
      if (!response.ok) {
        throw new Error(`Failed to fetch ward data (HTTP ${response.status})`);
      }

      const data = await response.json();
      if (!data.success || !data.data?.wards) {
        throw new Error('Invalid response format from backend');
      }

      const wardData: Ward[] = data.data.wards.map((w: any) => {
        const aqi = Number(w.aqi) || 0;
        return {
          wardId: String(w.ward_number),
          wardName: w.ward_name || `Ward ${w.ward_number}`,
          zone: w.zone || 'Unknown Zone',
          aqi,
          status: getStatusFromAQI(aqi),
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
            o3: Number(w.iaqi_o3) || 0
          },
          officer: w.officer,
          grapLevel: aqi > 400 ? 4 : aqi > 300 ? 3 : aqi > 200 ? 2 : aqi > 100 ? 1 : 0,
          lastUpdated: w.timestamp_ist_iso || w.generated_at_ist || ''
        };
      });

      setWards(wardData);
      if (wardData.length > 0) {
        setSelectedWard(wardData[0]);
      }
    } catch (err: any) {
      console.error('Error fetching ward data:', err);
      setError(err?.message || 'Unable to load ward analysis data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWardData();
  }, [fetchWardData]);

  const downloadWardReport = async (ward: Ward) => {
    const reportData = {
      wardId: ward.wardId,
      wardName: ward.wardName,
      zone: ward.zone,
      aqi: ward.aqi,
      status: ward.status,
      pollutants: ward.pollutants,
      grapLevel: ward.grapLevel,
      officer: ward.officer,
      lastReadingAt: ward.lastUpdated,
      generatedAt: new Date().toISOString()
    };

    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Ward_${ward.wardId}_${ward.wardName.replace(/\s+/g, '_')}_Report.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading Ward Analysis...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <AlertTriangle className="w-6 h-6 text-red-600" />
          <p className="text-red-800 text-sm">{error}</p>
        </div>
        <button
          onClick={fetchWardData}
          className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium flex items-center gap-2"
        >
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 min-h-screen">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Ward Selection */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">Select Ward ({wards.length})</h3>
          <select
            className="w-full p-3 border border-slate-300 rounded-lg text-sm"
            value={selectedWard?.wardId || ''}
            onChange={(e) => {
              const ward = wards.find(w => w.wardId === e.target.value);
              setSelectedWard(ward || null);
            }}
          >
            {wards.map(ward => (
              <option key={ward.wardId} value={ward.wardId}>
                #{ward.wardId} {ward.wardName} (AQI: {ward.aqi})
              </option>
            ))}
          </select>
        </div>

        {/* Ward Stats */}
        {selectedWard && (
          <>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium text-slate-600">Current AQI</p>
                <Activity className="w-5 h-5 text-red-600" />
              </div>
              <p className="text-3xl font-bold text-slate-900">{selectedWard.aqi}</p>
              <p className="text-sm text-red-600 mt-1">{selectedWard.status}</p>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium text-slate-600">GRAP Level</p>
                <AlertTriangle className="w-5 h-5 text-orange-600" />
              </div>
              <p className="text-3xl font-bold text-slate-900">{selectedWard.grapLevel}</p>
              <p className="text-sm text-orange-600 mt-1">
                {selectedWard.grapLevel > 0 ? `Stage ${selectedWard.grapLevel}` : 'No GRAP Stage'}
              </p>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium text-slate-600">Zone</p>
                <TrendingUp className="w-5 h-5 text-blue-600" />
              </div>
              <p className="text-xl font-bold text-slate-900">{selectedWard.zone}</p>
              <p className="text-xs text-slate-500 mt-1">
                {selectedWard.lastUpdated ? `Reading: ${new Date(selectedWard.lastUpdated).toLocaleDateString()}` : 'MCD Ward'}
              </p>
            </div>
          </>
        )}
      </div>

      {selectedWard && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Ward Map */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-white rounded-xl shadow-sm border border-slate-200 p-6"
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-slate-900">{selectedWard.wardName} Map</h3>
              <button
                onClick={() => downloadWardReport(selectedWard)}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
              >
                <Download size={16} />
                Download Report
              </button>
            </div>
            <WardGeographicalMap ward={selectedWard} />
          </motion.div>

          <div className="space-y-6">
            {/* Pollutant Details */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white rounded-xl shadow-sm border border-slate-200 p-6"
            >
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Pollutant Breakdown (IAQI)</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-red-50 rounded-lg">
                  <p className="text-sm text-slate-600">PM2.5</p>
                  <p className="text-2xl font-bold text-red-600">{selectedWard.pollutants.pm25}</p>
                </div>
                <div className="p-4 bg-orange-50 rounded-lg">
                  <p className="text-sm text-slate-600">PM10</p>
                  <p className="text-2xl font-bold text-orange-600">{selectedWard.pollutants.pm10}</p>
                </div>
                <div className="p-4 bg-yellow-50 rounded-lg">
                  <p className="text-sm text-slate-600">NO2</p>
                  <p className="text-2xl font-bold text-yellow-600">{selectedWard.pollutants.no2}</p>
                </div>
                <div className="p-4 bg-green-50 rounded-lg">
                  <p className="text-sm text-slate-600">SO2</p>
                  <p className="text-2xl font-bold text-green-600">{selectedWard.pollutants.so2}</p>
                </div>
                <div className="p-4 bg-blue-50 rounded-lg">
                  <p className="text-sm text-slate-600">CO</p>
                  <p className="text-2xl font-bold text-blue-600">{selectedWard.pollutants.co}</p>
                </div>
                <div className="p-4 bg-purple-50 rounded-lg">
                  <p className="text-sm text-slate-600">O3</p>
                  <p className="text-2xl font-bold text-purple-600">{selectedWard.pollutants.o3}</p>
                </div>
              </div>
            </motion.div>

            {/* Assigned Officer */}
            {selectedWard.officer && (
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                <h3 className="text-lg font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-600" />
                  Nodal Officer (MCD)
                </h3>
                <p className="font-semibold text-slate-900">{selectedWard.officer.name}</p>
                <p className="text-sm text-slate-600">{selectedWard.officer.designation}</p>
                <p className="text-sm text-slate-600 mt-2">Phone: {selectedWard.officer.contact}</p>
                <p className="text-sm text-slate-600">Email: {selectedWard.officer.email}</p>
                <p className="text-sm text-slate-500 mt-1">{selectedWard.officer.address}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
