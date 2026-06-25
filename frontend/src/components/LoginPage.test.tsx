import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { AuthProvider } from "@/lib/auth";
import { LoginPage } from "@/components/LoginPage";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

describe("LoginPage Integration", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("shows login page when not authenticated", () => {
    render(
      <AuthProvider>
        <LoginPage onLoginSuccess={() => {}} />
      </AuthProvider>
    );

    expect(screen.getByText("Kanban Studio")).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).toBeInTheDocument();
  });

  it("displays demo credentials hint", () => {
    render(
      <AuthProvider>
        <LoginPage onLoginSuccess={() => {}} />
      </AuthProvider>
    );

    expect(screen.getByText(/demo credentials/i)).toBeInTheDocument();
  });
});
