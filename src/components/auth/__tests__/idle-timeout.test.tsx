import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/components/auth/auth-context";
import { IdleTimeoutGuard } from "@/components/auth/idle-timeout-guard";
import type { CurrentUserSnapshot } from "@/lib/auth/permissions";

const mockReplace = vi.fn();
const mockRefresh = vi.fn();
const mockSignOut = vi.fn().mockResolvedValue({ error: null });

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mockReplace,
    refresh: mockRefresh,
  }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      signOut: mockSignOut,
    },
  }),
}));

const MOCK_USER: CurrentUserSnapshot = {
  userId: "11111111-1111-4111-8111-111111111111",
  email: "sales@slv-dev.local",
  profile: {
    id: "11111111-1111-4111-8111-111111111111",
    fullName: "Rohan Sharma",
    email: "sales@slv-dev.local",
    phone: "+919800000103",
    jobTitle: "Sales manager",
    status: "active",
    roleId: "22222222-2222-4222-8222-222222222222",
  },
  role: {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Sales manager",
    description: null,
    seesAll: true,
    isSystem: false,
  },
  permissions: {},
  security: {
    require2faAdmins: true,
    sessionTimeoutMinutes: 30,
  },
  mfa: {
    currentLevel: "aal1",
    nextLevel: "aal1",
    hasVerifiedTotp: false,
  },
};

describe("IdleTimeoutGuard", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockReplace.mockClear();
    mockRefresh.mockClear();
    mockSignOut.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows inactivity warning before 30m and signs out at 30m", async () => {
    render(
      <AuthProvider initialUser={MOCK_USER}>
        <IdleTimeoutGuard timeoutMinutes={30} warningSeconds={60}>
          <div>Workspace content</div>
        </IdleTimeoutGuard>
      </AuthProvider>,
    );

    expect(screen.queryByText("Still there?")).not.toBeInTheDocument();

    // Advance 29 minutes + 5 seconds -> warning dialog must appear
    await act(async () => {
      vi.advanceTimersByTime(29 * 60_000 + 5_000);
    });

    expect(screen.getByText("Still there?")).toBeInTheDocument();
    expect(mockSignOut).not.toHaveBeenCalled();

    // Advance remaining 60 seconds -> triggers signOut("idle")
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/login?reason=idle");
  });
});
