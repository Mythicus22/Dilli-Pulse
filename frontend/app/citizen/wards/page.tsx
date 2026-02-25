"use client";

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Search, MapPin, Phone, Mail, Users, Activity, Building, Car, Factory, Construction, Map, Globe, List, AlertTriangle, RefreshCw } from 'lucide-react';
import dynamic from 'next/dynamic';

const DelhiGeographicalMap = dynamic(() => import('@/components/maps/DelhiGeographicalMap'), {
  ssr: false,
  loading: () => <div className="h-[400px] bg-slate-100 animate-pulse rounded-xl flex items-center justify-center">Loading Delhi Map...</div>
});

const WardGeographicalMap = dynamic(() => import('@/components/maps/WardGeographicalMap'), {
  ssr: false,
  loading: () => <div className="h-[400px] bg-slate-100 animate-pulse rounded-xl flex items-center justify-center">Loading Ward Map...</div>
});

interface OfficerInfo {
  name: string;
  designation?: string;
  email?: string;
  contact: string;
  address: string;
}

interface Ward {
  wardId: string;
  wardName: string;
  aqi: number;
  status: string;
  sourceStation: string;
  zone: string;
  ranking: number;
  coordinates: {
    lat: number;
    lng: number;
  };
  officer?: OfficerInfo;
  pollutionSources?: {
    vehicular: number;
    industrial: number;
    construction: number;
    residential: number;
  };
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5001';

export default function EnhancedWardsPage() {
  const [wards, setWards] = useState<Ward[]>([]);
  const [selectedWard, setSelectedWard] = useState<Ward | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedZone, setSelectedZone] = useState('All Zones');
  const [viewMode, setViewMode] = useState<'map' | 'directory'>('map');
  const [showDelhiMap, setShowDelhiMap] = useState(true);

  const getStatusFromAQI = (aqi: number): string => {
    if (aqi <= 50) return 'Good';
    if (aqi <= 100) return 'Moderate';
    if (aqi <= 200) return 'Poor';
    if (aqi <= 300) return 'Very Poor';
    return 'Severe';
  };

  const fetchWards = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`${BACKEND_URL}/api/pollution/wards`);
      if (!response.ok) {
        throw new Error(`Failed to fetch ward data (HTTP ${response.status}). Make sure the backend server is running on ${BACKEND_URL}.`);
      }

      const data = await response.json();
      if (!data.success || !data.data?.wards) {
        throw new Error('Invalid response format from backend');
      }

      const wardsData: Ward[] = data.data.wards.map((wardData: any) => {
        const wardNumber = String(wardData.ward_number || '');
        const wardName = wardData.ward_name || `Ward ${wardNumber}`;
        const aqi = Number(wardData.aqi) || 0;

        const coordinates =
          Array.isArray(wardData.city_geo) && wardData.city_geo.length >= 2
            ? { lat: Number(wardData.city_geo[0]), lng: Number(wardData.city_geo[1]) }
            : { lat: 28.6139, lng: 77.2090 };

        // Normalized indicative source shares from pollutant ratios
        const rawV = Math.max(0, (Number(wardData.iaqi_no2) || 0) * 1.5);
        const rawI = Math.max(0, (Number(wardData.iaqi_so2) || 0) * 3.0);
        const rawC = Math.max(0, (Number(wardData.iaqi_pm10) || 0) * 0.4);
        const rawR = Math.max(0, (Number(wardData.iaqi_co) || 0) * 3.0);
        const totalRaw = rawV + rawI + rawC + rawR || 1;

        return {
          wardId: wardNumber,
          wardName,
          aqi,
          status: getStatusFromAQI(aqi),
          sourceStation: wardData.city_name || `${wardName} Monitoring Station`,
          zone: wardData.zone || 'Unknown Zone',
          ranking: 0,
          coordinates,
          officer: wardData.officer
            ? {
                name: wardData.officer.name || 'N/A',
                designation: wardData.officer.designation || 'Nodal Officer',
                email: wardData.officer.email || 'N/A',
                contact: wardData.officer.contact || 'N/A',
                address: wardData.officer.address || 'N/A'
              }
            : undefined,
          pollutionSources: {
            vehicular: Math.round((rawV / totalRaw) * 100),
            industrial: Math.round((rawI / totalRaw) * 100),
            construction: Math.round((rawC / totalRaw) * 100),
            residential: Math.round((rawR / totalRaw) * 100)
          }
        };
      });

      const sortedWards = wardsData.sort((a, b) => a.aqi - b.aqi);
      sortedWards.forEach((ward, index) => {
        ward.ranking = index + 1;
      });

      setWards(sortedWards);
    } catch (err: any) {
      console.error('Error fetching wards:', err);
      setError(err?.message || 'Unable to load Delhi ward data.');
      setWards([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWards();
  }, [fetchWards]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Good': return 'text-green-600';
      case 'Moderate': return 'text-yellow-600';
      case 'Poor': return 'text-orange-600';
      case 'Very Poor': return 'text-red-500';
      case 'Severe': return 'text-red-700';
      default: return 'text-slate-600';
    }
  };

  const getRankingColor = (ranking: number) => {
    if (ranking <= 50) return 'text-green-600 bg-green-50';
    if (ranking <= 125) return 'text-yellow-600 bg-yellow-50';
    if (ranking <= 200) return 'text-orange-600 bg-orange-50';
    return 'text-red-600 bg-red-50';
  };

  const zones = ['All Zones', ...Array.from(new Set(wards.map(w => w.zone))).sort()];

  const filteredWards = wards.filter(ward => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      ward.wardName.toLowerCase().includes(q) ||
      ward.wardId.toLowerCase().includes(q) ||
      ward.zone.toLowerCase().includes(q) ||
      (ward.officer?.name || '').toLowerCase().includes(q);
    const matchesZone = selectedZone === 'All Zones' || ward.zone === selectedZone;
    return matchesSearch && matchesZone;
  });

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-center justify-center min-h-[50vh]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-slate-600">Loading Delhi wards and officer details...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4"
      >
        <div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight mb-2">Delhi Wards</h1>
          <p className="text-slate-500 font-medium">
            Explore pollution data and nodal officer details across {wards.length || 250} wards of Delhi
          </p>
        </div>

        {/* View Toggle */}
        <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-slate-200 shadow-sm w-fit">
          <button
            onClick={() => setViewMode('map')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors ${
              viewMode === 'map' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Globe size={16} />
            Map & Details
          </button>
          <button
            onClick={() => setViewMode('directory')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors ${
              viewMode === 'directory' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <List size={16} />
            All Wards & Officers ({filteredWards.length})
          </button>
        </div>
      </motion.div>

      {/* Error State */}
      {error && (
        <div className="mb-8 p-6 bg-red-50 border border-red-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-red-900">Unable to load ward data</h3>
              <p className="text-sm text-red-700 mt-1">{error}</p>
            </div>
          </div>
          <button
            onClick={fetchWards}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-medium flex items-center gap-2"
          >
            <RefreshCw size={14} />
            Retry
          </button>
        </div>
      )}

      {viewMode === 'directory' ? (
        /* Full Searchable Directory of All Wards & Officers */
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                placeholder="Search by ward name, number, zone, or officer name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <select
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {zones.map(z => (
                <option key={z} value={z}>{z}</option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Ward</th>
                  <th className="px-4 py-3">Zone</th>
                  <th className="px-4 py-3">AQI</th>
                  <th className="px-4 py-3">Officer Name & Designation</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Office Address</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredWards.map((ward) => (
                  <tr key={ward.wardId} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full font-bold ${getRankingColor(ward.ranking)}`}>
                        #{ward.ranking}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{ward.wardName}</div>
                      <div className="text-xs text-slate-500">Ward #{ward.wardId}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{ward.zone}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{ward.aqi}</div>
                      <div className={`text-xs font-medium ${getStatusColor(ward.status)}`}>{ward.status}</div>
                    </td>
                    <td className="px-4 py-3 min-w-[200px]">
                      <div className="font-medium text-slate-900">{ward.officer?.name || 'N/A'}</div>
                      <div className="text-xs text-slate-500">{ward.officer?.designation || 'Nodal Officer'}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {ward.officer?.contact && ward.officer.contact !== 'N/A' ? (
                        <a href={`tel:${ward.officer.contact.replace(/\s+/g, '')}`} className="text-blue-600 hover:underline flex items-center gap-1 text-xs">
                          <Phone size={12} /> {ward.officer.contact}
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">Phone N/A</span>
                      )}
                      {ward.officer?.email && ward.officer.email !== 'N/A' && (
                        <a href={`mailto:${ward.officer.email}`} className="text-slate-600 hover:text-blue-600 hover:underline flex items-center gap-1 text-xs mt-1">
                          <Mail size={12} /> {ward.officer.email}
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-[220px]">
                      {ward.officer?.address || 'N/A'}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => {
                          setSelectedWard(ward);
                          setShowDelhiMap(false);
                          setViewMode('map');
                        }}
                        className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-medium whitespace-nowrap"
                      >
                        View Map
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredWards.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                      No wards match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Map & Ward Details View */
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Left Sidebar - Ward List */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-1"
          >
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-100 space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="text"
                    placeholder="Search wards or officers..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <select
                  value={selectedZone}
                  onChange={(e) => setSelectedZone(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {zones.map(z => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
              </div>

              <div className="max-h-[600px] overflow-y-auto">
                {filteredWards.map((ward) => (
                  <div
                    key={ward.wardId}
                    onClick={() => {
                      setSelectedWard(ward);
                      setShowDelhiMap(false);
                    }}
                    className={`p-4 border-b border-slate-50 cursor-pointer hover:bg-slate-50 transition-colors ${
                      selectedWard?.wardId === ward.wardId ? 'bg-blue-50 border-blue-100' : ''
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1 min-w-0 pr-2">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${getRankingColor(ward.ranking)}`}>
                            #{ward.ranking}
                          </span>
                        </div>
                        <h4 className="font-medium text-slate-900 text-sm truncate">{ward.wardName}</h4>
                        <p className="text-xs text-slate-500 mt-0.5">Ward #{ward.wardId} • {ward.zone}</p>
                        {ward.officer?.name && ward.officer.name !== 'N/A' && (
                          <p className="text-[11px] text-blue-700 mt-1 truncate">
                            {ward.officer.name}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold text-slate-900">{ward.aqi}</div>
                        <div className={`text-xs font-medium ${getStatusColor(ward.status)}`}>
                          {ward.status}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
                {filteredWards.length === 0 && !error && (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No wards found.
                  </div>
                )}
              </div>
            </div>
          </motion.div>

          {/* Right Content - Map and Details */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="lg:col-span-3 space-y-6"
          >
            {showDelhiMap || !selectedWard ? (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
                  <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                    <Globe className="w-6 h-6 text-blue-600" />
                    Delhi Geographical Heatmap
                  </h2>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <Activity size={16} />
                      <span>{filteredWards.length} Wards</span>
                    </div>
                    {selectedWard && (
                      <button
                        onClick={() => setShowDelhiMap(false)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium flex items-center gap-2"
                      >
                        <MapPin size={16} />
                        View {selectedWard.wardName}
                      </button>
                    )}
                  </div>
                </div>
                <DelhiGeographicalMap
                  wards={filteredWards}
                  onWardSelect={(ward) => {
                    setSelectedWard(ward as Ward);
                    setShowDelhiMap(false);
                  }}
                />
              </div>
            ) : (
              <>
                {/* Ward Header */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        <span className={`text-sm px-3 py-1 rounded-full font-bold ${getRankingColor(selectedWard.ranking)}`}>
                          Rank #{selectedWard.ranking}
                        </span>
                        <button
                          onClick={() => setShowDelhiMap(true)}
                          className="px-3 py-1 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-200 transition-colors text-sm font-medium flex items-center gap-1"
                        >
                          <Globe size={14} />
                          Delhi Heatmap
                        </button>
                      </div>
                      <h2 className="text-2xl font-bold text-slate-900">{selectedWard.wardName}</h2>
                      <p className="text-slate-500 mt-1">Ward #{selectedWard.wardId} • {selectedWard.zone}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-3xl font-bold text-slate-900">{selectedWard.aqi}</div>
                      <div className={`text-sm font-medium ${getStatusColor(selectedWard.status)}`}>
                        {selectedWard.status}
                      </div>
                    </div>
                  </div>

                  {/* Quick Stats */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="text-center p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center justify-center mb-2">
                        <Car className="w-5 h-5 text-blue-600" />
                      </div>
                      <div className="text-lg font-bold text-slate-900">{selectedWard.pollutionSources?.vehicular ?? 0}%</div>
                      <div className="text-xs text-slate-500">Vehicular (est.)</div>
                    </div>
                    <div className="text-center p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center justify-center mb-2">
                        <Factory className="w-5 h-5 text-red-600" />
                      </div>
                      <div className="text-lg font-bold text-slate-900">{selectedWard.pollutionSources?.industrial ?? 0}%</div>
                      <div className="text-xs text-slate-500">Industrial (est.)</div>
                    </div>
                    <div className="text-center p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center justify-center mb-2">
                        <Construction className="w-5 h-5 text-orange-600" />
                      </div>
                      <div className="text-lg font-bold text-slate-900">{selectedWard.pollutionSources?.construction ?? 0}%</div>
                      <div className="text-xs text-slate-500">Construction (est.)</div>
                    </div>
                    <div className="text-center p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center justify-center mb-2">
                        <Building className="w-5 h-5 text-green-600" />
                      </div>
                      <div className="text-lg font-bold text-slate-900">{selectedWard.pollutionSources?.residential ?? 0}%</div>
                      <div className="text-xs text-slate-500">Residential (est.)</div>
                    </div>
                  </div>
                </div>

                {/* Ward Geographical Map */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                  <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    <Map className="w-5 h-5 text-blue-600" />
                    Pollution Sources & Locations
                  </h3>
                  <WardGeographicalMap ward={selectedWard} />
                </div>

                {/* Officer & Station Info */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Officer Info */}
                  <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="p-2 bg-blue-50 rounded-lg">
                        <Users className="w-5 h-5 text-blue-600" />
                      </div>
                      <h3 className="text-lg font-semibold text-slate-900">Ward Officer (MCD)</h3>
                    </div>

                    {selectedWard.officer ? (
                      <div className="space-y-3">
                        <div>
                          <p className="font-semibold text-slate-900">{selectedWard.officer.name}</p>
                          <p className="text-sm text-slate-500">{selectedWard.officer.designation || 'Nodal Officer'}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Phone size={16} className="text-slate-400 flex-shrink-0" />
                          {selectedWard.officer.contact !== 'N/A' ? (
                            <a href={`tel:${selectedWard.officer.contact.replace(/\s+/g, '')}`} className="text-sm text-blue-600 hover:underline">
                              {selectedWard.officer.contact}
                            </a>
                          ) : (
                            <span className="text-sm text-slate-500">Not available</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Mail size={16} className="text-slate-400 flex-shrink-0" />
                          {selectedWard.officer.email && selectedWard.officer.email !== 'N/A' ? (
                            <a href={`mailto:${selectedWard.officer.email}`} className="text-sm text-blue-600 hover:underline break-all">
                              {selectedWard.officer.email}
                            </a>
                          ) : (
                            <span className="text-sm text-slate-500">Not available</span>
                          )}
                        </div>
                        <div className="flex items-start gap-2">
                          <MapPin size={16} className="text-slate-400 mt-0.5 flex-shrink-0" />
                          <span className="text-sm text-slate-600">{selectedWard.officer.address}</span>
                        </div>
                        <div className="flex gap-2 mt-4">
                          {selectedWard.officer.contact !== 'N/A' && (
                            <a
                              href={`tel:${selectedWard.officer.contact.replace(/\s+/g, '')}`}
                              className="flex-1 text-center py-2 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                            >
                              Call Officer
                            </a>
                          )}
                          {selectedWard.officer.email && selectedWard.officer.email !== 'N/A' && (
                            <a
                              href={`mailto:${selectedWard.officer.email}`}
                              className="flex-1 text-center py-2 px-4 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors text-sm font-medium"
                            >
                              Email Officer
                            </a>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">Officer details not available for this ward.</p>
                    )}
                  </div>

                  {/* Monitoring Station */}
                  <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="p-2 bg-green-50 rounded-lg">
                        <Activity className="w-5 h-5 text-green-600" />
                      </div>
                      <h3 className="text-lg font-semibold text-slate-900">Monitoring Station</h3>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <p className="font-medium text-slate-900">{selectedWard.sourceStation}</p>
                        <p className="text-sm text-slate-500">Assigned WAQI/CPCB monitoring station</p>
                      </div>
                      <div className="grid grid-cols-2 gap-4 mt-4">
                        <div className="text-center p-3 bg-slate-50 rounded-lg">
                          <div className="text-lg font-bold text-slate-900">{selectedWard.aqi}</div>
                          <div className="text-xs text-slate-500">AQI Reading</div>
                        </div>
                        <div className="text-center p-3 bg-slate-50 rounded-lg">
                          <div className="text-lg font-bold text-green-600">Station</div>
                          <div className="text-xs text-slate-500">Source</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </div>
      )}
    </div>
  );
}
