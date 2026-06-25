"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { LoginPage } from "@/components/LoginPage";
import { KanbanBoard } from "@/components/KanbanBoard";

export default function Home() {
  const { isAuthenticated } = useAuth();
  const [showBoard, setShowBoard] = useState(false);

  // Only show board after hydration to avoid hydration mismatch
  useEffect(() => {
    setShowBoard(isAuthenticated);
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return <LoginPage onLoginSuccess={() => setShowBoard(true)} />;
  }

  return showBoard ? <KanbanBoard /> : null;
}
