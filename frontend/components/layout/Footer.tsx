"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { X, Shield, FileText, Mail, MapPin, Phone } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

type DialogKey = "privacy" | "terms" | "contact" | null;

const DIALOG_CONTENT: Record<Exclude<DialogKey, null>, { title: string; subtitle: string }> = {
  privacy: {
    title: "Privacy Policy",
    subtitle: "How Dilli-Pulse handles your data",
  },
  terms: {
    title: "Terms of Use",
    subtitle: "Guidelines for using the Dilli-Pulse platform",
  },
  contact: {
    title: "Contact Dilli-Pulse",
    subtitle: "Support, data inquiries & ward coordination",
  },
};

export default function Footer() {
  const [activeDialog, setActiveDialog] = useState<DialogKey>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveDialog(null);
    };
    if (activeDialog) {
      document.addEventListener("keydown", onKeyDown);
    }
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [activeDialog]);

  return (
    <>
      <footer className="bg-slate-50 border-t border-slate-200 pt-10 pb-28 md:pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 md:pr-44 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2">
            <Image
              src="/logo.png"
              alt="Dilli-Pulse Logo"
              width={24}
              height={24}
              className="rounded-md"
            />
            <span className="font-semibold text-slate-900">Dilli-Pulse</span>
          </div>

          <div className="text-sm text-slate-500 text-center">
            © {new Date().getFullYear()} Dilli-Pulse • Ward-Wise Pollution Action Dashboard. GovTech Initiative.
          </div>

          <div className="flex gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveDialog("privacy")}
              className="hover:text-blue-600 transition-colors cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => setActiveDialog("terms")}
              className="hover:text-blue-600 transition-colors cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => setActiveDialog("contact")}
              className="hover:text-blue-600 transition-colors cursor-pointer"
            >
              Contact
            </button>
          </div>
        </div>
      </footer>

      <AnimatePresence>
        {activeDialog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveDialog(null)}
            className="fixed inset-0 z-[1200] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
            >
              <div className="px-6 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {activeDialog === "privacy" && <Shield size={20} />}
                  {activeDialog === "terms" && <FileText size={20} />}
                  {activeDialog === "contact" && <Mail size={20} />}
                  <div>
                    <h3 className="font-bold text-base leading-tight">{DIALOG_CONTENT[activeDialog].title}</h3>
                    <p className="text-xs text-blue-100">{DIALOG_CONTENT[activeDialog].subtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDialog(null)}
                  aria-label="Close dialog"
                  className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 text-sm text-slate-600 space-y-3 leading-relaxed">
                {activeDialog === "privacy" && (
                  <>
                    <p>
                      <strong className="text-slate-900">Location Data:</strong> Used solely to match you with the nearest official CPCB/DPCC or WAQI air quality station. GPS coordinates are never sold or shared with third parties.
                    </p>
                    <p>
                      <strong className="text-slate-900">Account & Alerts:</strong> Citizens can browse Dilli-Pulse without signing in. Emails submitted for alerts or complaints are used only for notification delivery and issue tracking.
                    </p>
                    <p>
                      <strong className="text-slate-900">Uploads:</strong> Photos attached to pollution or waterlogging reports are stored securely via Cloudinary for verification by ward officers.
                    </p>
                  </>
                )}

                {activeDialog === "terms" && (
                  <>
                    <p>
                      <strong className="text-slate-900">Air Quality Data:</strong> Readings are aggregated from official CPCB/DPCC (`data.gov.in`) and WAQI station feeds. Source attribution percentages are indicative estimates derived from pollutant ratios.
                    </p>
                    <p>
                      <strong className="text-slate-900">Health Advisories:</strong> AI-generated guidance and risk calculators are informational tools and do not replace professional medical advice during emergencies.
                    </p>
                    <p>
                      <strong className="text-slate-900">Responsible Reporting:</strong> False or abusive pollution/waterlogging submissions may result in revocation of Dilli-Pulse Pollution Credits.
                    </p>
                  </>
                )}

                {activeDialog === "contact" && (
                  <div className="space-y-3">
                    <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <Mail size={16} className="text-blue-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs font-bold uppercase text-slate-400">Email</p>
                        <a href="mailto:support@dilli-pulse.in" className="text-blue-600 font-medium hover:underline">
                          support@dilli-pulse.in
                        </a>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <Phone size={16} className="text-blue-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs font-bold uppercase text-slate-400">Delhi Control Room</p>
                        <p className="text-slate-800 font-medium">MCD Helpline: 155305</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                      <MapPin size={16} className="text-blue-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs font-bold uppercase text-slate-400">Project Hub</p>
                        <p className="text-slate-800 font-medium">NSUT, Sector 3, Dwarka, New Delhi</p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveDialog(null)}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
