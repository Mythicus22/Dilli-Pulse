"use client";

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Users, Mail, Phone, MapPin, Search, AlertTriangle, RefreshCw } from 'lucide-react';

interface OfficerRecord {
  key: string;
  name: string;
  designation: string;
  email: string;
  phone: string;
  address: string;
  zones: string[];
  wards: Array<{ wardId: string; wardName: string; aqi: number }>;
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5001';

export default function OfficersPage() {
  const [officers, setOfficers] = useState<OfficerRecord[]>([]);
  const [selectedOfficer, setSelectedOfficer] = useState<OfficerRecord | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOfficersData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`${BACKEND_URL}/api/pollution/wards`);
      if (!response.ok) {
        throw new Error(`Failed to fetch officer data (HTTP ${response.status})`);
      }

      const data = await response.json();
      if (!data.success || !data.data?.wards) {
        throw new Error('Invalid response format from backend');
      }

      // Group wards by real MCD officer (email/name)
      const officerMap = new Map<string, OfficerRecord>();
      for (const w of data.data.wards) {
        const officer = w.officer;
        if (!officer || (!officer.name && !officer.email)) continue;

        const key = (officer.email && officer.email !== 'N/A' ? officer.email : officer.name).toLowerCase();
        if (!officerMap.has(key)) {
          officerMap.set(key, {
            key,
            name: officer.name || 'N/A',
            designation: officer.designation || 'Nodal Officer',
            email: officer.email || 'N/A',
            phone: officer.contact || 'N/A',
            address: officer.address || 'N/A',
            zones: [],
            wards: []
          });
        }

        const record = officerMap.get(key)!;
        if (w.zone && !record.zones.includes(w.zone)) {
          record.zones.push(w.zone);
        }
        record.wards.push({
          wardId: String(w.ward_number),
          wardName: w.ward_name || `Ward ${w.ward_number}`,
          aqi: Number(w.aqi) || 0
        });
      }

      const list = Array.from(officerMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      setOfficers(list);
      if (list.length > 0) {
        setSelectedOfficer(list[0]);
      }
    } catch (err: any) {
      console.error('Error fetching officers data:', err);
      setError(err?.message || 'Unable to load officers data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOfficersData();
  }, [fetchOfficersData]);

  const filteredOfficers = officers.filter((o) => {
    const q = searchTerm.toLowerCase();
    return (
      o.name.toLowerCase().includes(q) ||
      o.designation.toLowerCase().includes(q) ||
      o.email.toLowerCase().includes(q) ||
      o.zones.some(z => z.toLowerCase().includes(q)) ||
      o.wards.some(w => w.wardName.toLowerCase().includes(q) || w.wardId === q)
    );
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600 mx-auto mb-4"></div>
          <p className="text-slate-600">Loading MCD Officers Data...</p>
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
          onClick={fetchOfficersData}
          className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium flex items-center gap-2"
        >
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 min-h-screen">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Officers List */}
        <div className="lg:col-span-1 bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <h3 className="text-lg font-semibold text-slate-900 mb-3">
            MCD Ward Officers ({filteredOfficers.length})
          </h3>
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Search officer, ward, or zone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="space-y-3 max-h-[600px] overflow-y-auto">
            {filteredOfficers.map((officer) => (
              <div
                key={officer.key}
                onClick={() => setSelectedOfficer(officer)}
                className={`p-4 rounded-lg border cursor-pointer transition-colors ${
                  selectedOfficer?.key === officer.key
                    ? 'border-blue-200 bg-blue-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <h4 className="font-medium text-slate-900 text-sm">{officer.name}</h4>
                  <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full">
                    {officer.wards.length} wards
                  </span>
                </div>
                <p className="text-xs text-slate-500 line-clamp-2">{officer.designation}</p>
                <p className="text-xs text-blue-600 mt-1">{officer.zones.join(', ')}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Officer Details */}
        <div className="lg:col-span-2 space-y-6">
          {selectedOfficer && (
            <>
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white rounded-xl shadow-sm border border-slate-200 p-6"
              >
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
                    <Users className="w-8 h-8 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-slate-900">{selectedOfficer.name}</h3>
                    <p className="text-slate-600 text-sm">{selectedOfficer.designation}</p>
                    <p className="text-xs text-blue-600 mt-1">Zone(s): {selectedOfficer.zones.join(', ')}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex items-start gap-3">
                    <Mail className="w-5 h-5 text-slate-400 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs text-slate-500">Email</p>
                      {selectedOfficer.email !== 'N/A' ? (
                        <a href={`mailto:${selectedOfficer.email}`} className="font-medium text-blue-600 hover:underline text-sm break-all">
                          {selectedOfficer.email}
                        </a>
                      ) : (
                        <p className="font-medium text-slate-900 text-sm">Not available</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Phone className="w-5 h-5 text-slate-400 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs text-slate-500">Phone</p>
                      {selectedOfficer.phone !== 'N/A' ? (
                        <a href={`tel:${selectedOfficer.phone.replace(/\s+/g, '')}`} className="font-medium text-blue-600 hover:underline text-sm">
                          {selectedOfficer.phone}
                        </a>
                      ) : (
                        <p className="font-medium text-slate-900 text-sm">Not available</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3 mt-6 pt-6 border-t border-slate-100">
                  <MapPin className="w-5 h-5 text-slate-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500">Office Address</p>
                    <p className="text-sm text-slate-800">{selectedOfficer.address}</p>
                  </div>
                </div>
              </motion.div>

              {/* Assigned Wards */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="bg-white rounded-xl shadow-sm border border-slate-200 p-6"
              >
                <h3 className="text-lg font-semibold text-slate-900 mb-4">
                  Assigned Wards ({selectedOfficer.wards.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedOfficer.wards.map((w) => (
                    <div key={w.wardId} className="p-4 border border-slate-200 rounded-lg flex items-center justify-between">
                      <div>
                        <p className="font-medium text-slate-900 text-sm">{w.wardName}</p>
                        <p className="text-xs text-slate-500">Ward #{w.wardId}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-slate-900">{w.aqi}</p>
                        <p className="text-[11px] text-slate-500">AQI</p>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
