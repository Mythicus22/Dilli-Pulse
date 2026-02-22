"use client";

import { LayoutDashboard, MapPin, Users, FileText, LogOut, HelpCircle, MessageSquare, Shield, CheckCircle, Activity } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import Image from "next/image";
import { useState } from "react";

const MENU_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/authority" },
  { icon: MapPin, label: "Wards", href: "/authority/wards" },
  { icon: Activity, label: "Monitoring", href: "/authority/monitoring" },
  { icon: Users, label: "Officers", href: "/authority/officers" },
  { icon: FileText, label: "Reports", href: "/authority/reports" },
  { icon: MessageSquare, label: "Complaints", href: "/authority/complaints" },
  { icon: Shield, label: "GRAP Actions", href: "/authority/grap" },
  { icon: CheckCircle, label: "Credit Approvals", href: "/authority/credits" },
];

export default function AuthoritySidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/authority/logout", { method: "POST" });
    } catch {
      // ignore network error and clear client state anyway
    } finally {
      localStorage.removeItem("authToken");
      localStorage.removeItem("userRole");
      localStorage.removeItem("authorityUser");
      localStorage.removeItem("myWardId");
      router.replace("/auth/authority/sign-in");
      router.refresh();
    }
  };

  return (
    <div className="w-24 lg:w-64 h-screen fixed left-0 top-0 bg-white/40 backdrop-blur-xl border-r border-white/20 flex flex-col p-6 z-[60]">
      <Link href="/" className="flex items-center gap-3 mb-10 px-2 hover:opacity-80 transition-opacity">
        <Image
          src="/logo.png"
          alt="Dilli-Pulse Logo"
          width={40}
          height={40}
          className="rounded-xl shadow-lg shadow-blue-600/30"
        />
        <span className="hidden lg:block text-xl font-black text-slate-900 tracking-tight">Dilli-Pulse</span>
      </Link>

      <nav className="flex-1 space-y-1.5 overflow-y-auto">
        {MENU_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                "flex items-center gap-4 p-3.5 rounded-2xl transition-all duration-300 group relative",
                isActive
                  ? "bg-blue-600 text-white shadow-xl shadow-blue-600/20"
                  : "text-slate-500 hover:bg-white/60 hover:text-slate-900"
              )}
            >
              <item.icon className={cn("w-5 h-5 flex-shrink-0", isActive ? "text-white" : "group-hover:text-blue-600")} />
              <span className="hidden lg:block font-bold text-sm tracking-tight">{item.label}</span>
              {isActive && (
                <motion.div
                  layoutId="authority-active-pill"
                  className="absolute left-0 w-1 h-6 bg-white rounded-full lg:hidden"
                />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="pt-6 border-t border-slate-200/60 space-y-2">
        <Link
          href="/citizen/support"
          className="w-full flex items-center gap-4 p-3.5 rounded-2xl text-slate-500 hover:bg-white/60 hover:text-slate-900 transition-all group"
        >
          <HelpCircle className="w-5 h-5 flex-shrink-0 group-hover:text-blue-600" />
          <span className="hidden lg:block font-bold text-sm tracking-tight">Help Center</span>
        </Link>

        <button
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full flex items-center gap-4 p-3.5 rounded-2xl text-red-600 hover:bg-red-50 transition-all group cursor-pointer disabled:opacity-60"
        >
          <LogOut className="w-5 h-5 flex-shrink-0" />
          <span className="hidden lg:block font-bold text-sm tracking-tight">
            {loggingOut ? "Logging out..." : "Logout"}
          </span>
        </button>
      </div>
    </div>
  );
}
