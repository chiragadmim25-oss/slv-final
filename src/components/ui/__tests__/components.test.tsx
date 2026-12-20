import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StatusBadge, resolveStatusTone } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress-bar";
import { GlassCard } from "@/components/ui/glass-card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { StatCard } from "@/components/ui/stat-card";
import { PageHeader } from "@/components/ui/page-header";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

describe("UI primitives", () => {
  it("maps statuses to green, amber, red, or indigo tones", () => {
    expect(resolveStatusTone("Active")).toBe("green");
    expect(resolveStatusTone("Confirmed")).toBe("green");
    expect(resolveStatusTone("Received")).toBe("green");
    expect(resolveStatusTone("Pending")).toBe("amber");
    expect(resolveStatusTone("On leave")).toBe("amber");
    expect(resolveStatusTone("Missing")).toBe("red");
    expect(resolveStatusTone("Cancelled")).toBe("red");
    expect(resolveStatusTone("In review")).toBe("indigo");
    expect(resolveStatusTone("Invited")).toBe("indigo");
    expect(resolveStatusTone("Unknown custom status")).toBe("indigo");
  });

  it("renders StatusBadge text", () => {
    render(<StatusBadge status="Active" />);
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("clamps ProgressBar values and sets aria attributes", () => {
    render(<ProgressBar value={140} max={100} label="Match score" />);
    const bar = screen.getByRole("progressbar", { name: "Match score" });
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
  });

  it("supports GlassCard default and inner variants", () => {
    const { rerender } = render(<GlassCard data-testid="card">Outer</GlassCard>);
    expect(screen.getByTestId("card")).toHaveClass("slv-glass-card");

    rerender(
      <GlassCard variant="inner" data-testid="card">
        Inner
      </GlassCard>,
    );
    expect(screen.getByTestId("card")).toHaveClass("slv-glass-inner");
  });

  it("renders EmptyState, ErrorState retry, StatCard, and PageHeader", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(
      <div>
        <PageHeader title="Properties" description="Listings overview" />
        <StatCard label="Total listings" value="0" helper="No data yet" trendLabel="Pending" trendTone="amber" />
        <EmptyState title="No listings" description="Coming in a later phase" />
        <ErrorState title="Load failed" description="Try again" onRetry={onRetry} />
      </div>,
    );

    expect(screen.getByRole("heading", { name: "Properties" })).toBeInTheDocument();
    expect(screen.getByText("Total listings")).toBeInTheDocument();
    expect(screen.getByText("No listings")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("calls onConfirm in ConfirmDialog", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Delete item?"
        description="This action cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={onConfirm}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
