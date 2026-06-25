import { renderHook, act } from "@testing-library/react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { AuthProvider, useAuth } from "@/lib/auth";
import { LoginPage } from "@/components/LoginPage";

describe("useAuth hook", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input, init) => {
        const body = init?.body ? JSON.parse(init.body as string) : {};
        if (String(input).endsWith("/api/auth/login")) {
          if (body.username === "user" && body.password === "password") {
            return new Response(
              JSON.stringify({
                access_token: "test-token",
                token_type: "bearer",
                username: "user",
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          return new Response(JSON.stringify({ detail: "Invalid username or password" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ message: "Logged out" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("initializes with unauthenticated state", async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    // Wait for hydration
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.username).toBe(null);
  });

  it("rejects invalid credentials", async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const success = await result.current.login("invalid", "wrong");
    expect(success).toBe(false);
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("accepts valid credentials (user/password)", async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    let success = false;
    await act(async () => {
      success = await result.current.login("user", "password");
    });

    expect(success).toBe(true);
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.username).toBe("user");
  });

  it("persists auth state to localStorage", async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      await result.current.login("user", "password");
    });

    const stored = localStorage.getItem("auth");
    expect(stored).toBeDefined();
    const parsed = JSON.parse(stored!);
    expect(parsed.isAuthenticated).toBe(true);
    expect(parsed.username).toBe("user");
    expect(parsed.token).toBe("test-token");
  });

  it("clears auth on logout", async () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      await result.current.login("user", "password");
    });

    expect(result.current.isAuthenticated).toBe(true);

    await act(async () => {
      await result.current.logout();
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.username).toBe(null);
    expect(localStorage.getItem("auth")).toBeNull();
  });

  it("restores auth state from localStorage on load", async () => {
    // Simulate stored auth state
    localStorage.setItem(
      "auth",
      JSON.stringify({ isAuthenticated: true, username: "user", token: "test-token" })
    );

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );

    const { result } = renderHook(() => useAuth(), { wrapper });

    // Wait for hydration
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.username).toBe("user");
  });
});

describe("LoginPage component", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input, init) => {
        const body = init?.body ? JSON.parse(init.body as string) : {};
        if (String(input).endsWith("/api/auth/login")) {
          if (body.username === "user" && body.password === "password") {
            return new Response(
              JSON.stringify({
                access_token: "test-token",
                token_type: "bearer",
                username: "user",
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          return new Response(JSON.stringify({ detail: "Invalid username or password" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ message: "Logged out" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders login form", async () => {
    const handleLoginSuccess = vi.fn();

    render(
      <AuthProvider>
        <LoginPage onLoginSuccess={handleLoginSuccess} />
      </AuthProvider>
    );

    expect(screen.getByText("Kanban Studio")).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in/i })).toBeInTheDocument();
  });

  it("shows error on empty fields", async () => {
    const handleLoginSuccess = vi.fn();
    const user = userEvent.setup();

    render(
      <AuthProvider>
        <LoginPage onLoginSuccess={handleLoginSuccess} />
      </AuthProvider>
    );

    const submitButton = screen.getByRole("button", { name: /sign in/i });
    await user.click(submitButton);

    expect(screen.getByText(/please enter both username and password/i)).toBeInTheDocument();
  });

  it("shows error on invalid credentials", async () => {
    const handleLoginSuccess = vi.fn();
    const user = userEvent.setup();

    render(
      <AuthProvider>
        <LoginPage onLoginSuccess={handleLoginSuccess} />
      </AuthProvider>
    );

    const usernameInput = screen.getByLabelText("Username");
    const passwordInput = screen.getByLabelText("Password");

    await user.type(usernameInput, "wrong");
    await user.type(passwordInput, "wrong");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      screen.getByText(/invalid username or password/i)
    ).toBeInTheDocument();
    expect(handleLoginSuccess).not.toHaveBeenCalled();
  });

  it("calls onLoginSuccess with valid credentials", async () => {
    const handleLoginSuccess = vi.fn();
    const user = userEvent.setup();

    render(
      <AuthProvider>
        <LoginPage onLoginSuccess={handleLoginSuccess} />
      </AuthProvider>
    );

    const usernameInput = screen.getByLabelText("Username");
    const passwordInput = screen.getByLabelText("Password");

    await user.type(usernameInput, "user");
    await user.type(passwordInput, "password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(handleLoginSuccess).toHaveBeenCalled();
  });

  it("toggles password visibility", async () => {
    const handleLoginSuccess = vi.fn();
    const user = userEvent.setup();

    render(
      <AuthProvider>
        <LoginPage onLoginSuccess={handleLoginSuccess} />
      </AuthProvider>
    );

    const passwordInput = screen.getByLabelText("Password") as HTMLInputElement;
    expect(passwordInput.type).toBe("password");

    const toggleButton = screen.getByLabelText(/show password/i);
    await user.click(toggleButton);

    expect(passwordInput.type).toBe("text");

    await user.click(toggleButton);
    expect(passwordInput.type).toBe("password");
  });

  it("displays demo credentials hint", () => {
    const handleLoginSuccess = vi.fn();

    render(
      <AuthProvider>
        <LoginPage onLoginSuccess={handleLoginSuccess} />
      </AuthProvider>
    );

    expect(screen.getByText(/demo credentials/i)).toBeInTheDocument();
  });

  it("clears password on error", async () => {
    const handleLoginSuccess = vi.fn();
    const user = userEvent.setup();

    render(
      <AuthProvider>
        <LoginPage onLoginSuccess={handleLoginSuccess} />
      </AuthProvider>
    );

    const usernameInput = screen.getByLabelText("Username") as HTMLInputElement;
    const passwordInput = screen.getByLabelText("Password") as HTMLInputElement;

    await user.type(usernameInput, "wrong");
    await user.type(passwordInput, "wrong");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(passwordInput.value).toBe("");
  });
});
