"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { User, Lock, Eye, EyeOff, AlertCircle, Loader2, ArrowRight } from "lucide-react";

export default function AuthoritySignInPage() {
  const router = useRouter();
  const [authorityId, setAuthorityId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    localStorage.setItem("selectedRole", "authority");
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!authorityId.trim() || !password) {
      setError("Please enter your Authority ID (or email) and password.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/authority/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorityId: authorityId.trim(),
          password,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message || "Invalid Authority ID or password.");
        return;
      }

      if (data.token) {
        localStorage.setItem("authToken", data.token);
        localStorage.setItem("userRole", "authority");
        if (data.user) {
          localStorage.setItem("authorityUser", JSON.stringify(data.user));
          localStorage.setItem("myWardId", String(data.user.wardId ?? ""));
        }
      }

      router.push("/authority");
      router.refresh();
    } catch {
      setError("Unable to reach server. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-sky-50 via-blue-50 to-white px-4">
      <div className="absolute top-8 left-8">
        <Link href="/" className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <div className="w-10 h-10 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl flex items-center justify-center text-white font-bold shadow-lg">
            W
          </div>
          Dilli-Pulse
        </Link>
      </div>

      <div className="w-full max-w-md">
        <div className="relative">
          <div className="absolute inset-0 bg-gradient-to-br from-sky-700 via-blue-700 to-slate-500 rounded-3xl rotate-1 shadow-xl"></div>
          <div className="absolute inset-0 bg-gradient-to-tl from-blue-500 via-sky-500 to-white rounded-3xl -rotate-1 opacity-60"></div>

          <div className="relative bg-gradient-to-br from-sky-600 to-blue-600 rounded-3xl shadow-xl p-8 border border-blue-200/60">
            <div className="absolute top-0 right-0 w-32 h-32 bg-sky-400/30 rounded-bl-full"></div>

            <div className="relative z-10">
              <h1 className="text-2xl font-bold text-white text-center mb-1">Authority Sign In</h1>
              <p className="text-sm text-white/80 text-center mb-6">
                Sign in with your Authority ID or Email
              </p>

              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-sm text-red-700">
                  <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                    <User size={20} />
                  </div>
                  <input
                    type="text"
                    placeholder="Authority ID or Email"
                    value={authorityId}
                    onChange={(e) => {
                      setAuthorityId(e.target.value);
                      setError("");
                    }}
                    disabled={isLoading}
                    className="w-full bg-white text-slate-800 placeholder-slate-400 rounded-xl py-3.5 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-sky-300"
                  />
                </div>

                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                    <Lock size={20} />
                  </div>
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError("");
                    }}
                    disabled={isLoading}
                    className="w-full bg-white text-slate-800 placeholder-slate-400 rounded-xl py-3.5 pl-12 pr-12 focus:outline-none focus:ring-2 focus:ring-sky-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>

                <div className="flex items-center justify-between text-sm text-white/90">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="accent-sky-300"
                    />
                    <span>Remember me</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-white hover:bg-sky-50 text-blue-700 font-bold py-3.5 rounded-xl transition-all hover:shadow-lg uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="animate-spin" size={18} /> Signing In...
                    </>
                  ) : (
                    <>
                      Login <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </form>
            </div>

            <div className="absolute bottom-0 left-0 w-24 h-24 bg-blue-400/30 rounded-tr-full"></div>
          </div>
        </div>

        <div className="text-center mt-6 space-y-2">
          <p className="text-slate-600">
            Don&apos;t have an account?{" "}
            <Link href="/auth/authority/sign-up" className="text-blue-600 hover:text-blue-700 font-semibold">
              Sign up
            </Link>
          </p>
          <p className="text-sm text-slate-500">
            Are you a citizen?{" "}
            <Link href="/citizen" className="text-blue-600 hover:underline font-medium">
              Open Citizen Dashboard (no login needed)
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
