"use client";

import { useState, FormEvent } from "react";
import { useAuth } from "@/lib/auth";

type LoginPageProps = {
  onLoginSuccess: () => void;
};

export const LoginPage = ({ onLoginSuccess }: LoginPageProps) => {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!username.trim() || !password.trim()) {
      setError("Please enter both username and password");
      return;
    }

    setIsSubmitting(true);
    const success = await login(username, password);
    setIsSubmitting(false);

    if (success) {
      setUsername("");
      setPassword("");
      onLoginSuccess();
    } else {
      setError("Invalid username or password");
      setPassword("");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[var(--navy-dark)] to-[var(--primary-blue)] px-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-3xl shadow-2xl p-8">
          <div className="text-center mb-8">
            <h1 className="font-display text-4xl font-bold text-[var(--navy-dark)] mb-2">
              Kanban Studio
            </h1>
            <p className="text-[var(--gray-text)] text-sm">
              Project Management Workspace
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-xs font-semibold uppercase tracking-widest text-[var(--gray-text)] mb-2">
                Username
              </label>
              <input
                id="username"
                type="text"
                value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="user"
                  className="w-full rounded-xl border border-[var(--stroke)] bg-white px-4 py-3 text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)] focus:ring-2 focus:ring-[var(--primary-blue)]/20"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-widest text-[var(--gray-text)] mb-2">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="password"
                  className="w-full rounded-xl border border-[var(--stroke)] bg-white px-4 py-3 pr-12 text-[var(--navy-dark)] outline-none transition focus:border-[var(--primary-blue)] focus:ring-2 focus:ring-[var(--primary-blue)]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--gray-text)] hover:text-[var(--navy-dark)] transition"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 border border-red-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-full bg-[var(--secondary-purple)] px-6 py-3 text-sm font-semibold uppercase tracking-wide text-white transition hover:brightness-110 active:brightness-95"
            >
              {isSubmitting ? "Signing In" : "Sign In"}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-[var(--stroke)]">
            <p className="text-center text-xs text-[var(--gray-text)]">
              Demo credentials:<br />
              <code className="font-mono text-xs">user</code> / <code className="font-mono text-xs">password</code>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
