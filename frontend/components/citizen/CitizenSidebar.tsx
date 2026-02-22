"use client";

import { LayoutDashboard, MapPin, Bell, LogOut, HelpCircle, MessageSquarePlus, MessageSquare, LogIn, Heart, Coins, Mail, Waves } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { useUser, useClerk } from "@clerk/nextjs";
import Image from "next/image";

const MENU_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/citizen" },
  { icon: MapPin, label: "Wards", href: "/citizen/wards" },
  { icon: Bell, label: "Alerts", href: "/citizen/alerts" },
  { icon: Heart, label: "Health Calculator", href: "/citizen/health" },
  { icon: Coins, label: "Pollution Credits", href: "/citizen/credits" },
  { icon: Waves, label: "Waterlogging", href: "/citizen/waterlogging" },
  { icon: Mail, label: "Email Alerts", href: "/citizen/alerts-manage" },
  { icon: MessageSquarePlus, label: "Raise Complaint", href: "/citizen/complaints" },
  { icon: MessageSquare, label: "Support", href: "/citizen/support" },
];

export default function CitizenSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isSignedIn, isLoaded } = useUser();
  const { signOut } = useClerk();

  const handleSignIn = () => {
    localStorage.setItem("selectedRole", "citizen");
    router.push("/sign-in");
  };

  const handleLogout = async () => {
    localStorage.removeItem("selectedRole");
    await signOut(() => router.push("/"));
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
                  layoutId="citizen-active-pill"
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

        {isLoaded && isSignedIn ? (
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-4 p-3.5 rounded-2xl text-red-600 hover:bg-red-50 transition-all group cursor-pointer"
          >
            <LogOut className="w-5 h-5 flex-shrink-0" />
            <span className="hidden lg:block font-bold text-sm tracking-tight">Logout</span>
          </button>
        ) : (
          <button
            onClick={handleSignIn}
            className="w-full flex items-center gap-4 p-3.5 rounded-2xl text-blue-600 hover:bg-blue-50 transition-all group cursor-pointer"
          >
            <LogIn className="w-5 h-5 flex-shrink-0" />
            <span className="hidden lg:block font-bold text-sm tracking-tight">Sign In</span>
          </button>
        )}
      </div>
    </div>
  );
}
