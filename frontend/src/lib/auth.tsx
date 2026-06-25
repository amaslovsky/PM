"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { loginRequest, logoutRequest } from "@/lib/api";

interface AuthContextType {
  isAuthenticated: boolean;
  username: string | null;
  token: string | null;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  // Load from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem("auth");
    if (stored) {
      const { isAuthenticated: auth, username: user, token: storedToken } = JSON.parse(stored);
      setIsAuthenticated(auth);
      setUsername(user);
      setToken(storedToken ?? null);
    }
    setIsHydrated(true);
  }, []);

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const response = await loginRequest(username, password);
      setIsAuthenticated(true);
      setUsername(response.username);
      setToken(response.access_token);
      localStorage.setItem(
        "auth",
        JSON.stringify({
          isAuthenticated: true,
          username: response.username,
          token: response.access_token,
        })
      );
      return true;
    } catch {
      return false;
    }
  };

  const logout = async () => {
    try {
      await logoutRequest(token);
    } catch {
      // Local logout should still succeed if the session is already invalid.
    }
    setIsAuthenticated(false);
    setUsername(null);
    setToken(null);
    localStorage.removeItem("auth");
  };

  // Don't render children until localStorage is loaded
  if (!isHydrated) {
    return null;
  }

  return (
    <AuthContext.Provider value={{ isAuthenticated, username, token, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
