import type { LucideIcon } from "lucide-react";
import type { AppModule } from "@/lib/database.types";
import {
  BarChart3,
  Calendar,
  Clock,
  FileCheck2,
  Filter,
  Home,
  LayoutGrid,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  module?: AppModule;
  description: string;
  pageTitle: string;
  pageSubtitle: string;
  primaryActionLabel?: string;
}

export interface NavGroup {
  id: "workspace" | "administration";
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      {
        label: "Dashboard",
        href: "/dashboard",
        icon: LayoutGrid,
        pageTitle: "Dashboard",
        pageSubtitle: "Overview of properties, leads, appointments, and recent activity.",
        description:
          "Key metrics, business overview charts, upcoming appointments, recent listings, and quick actions will be connected here in a later phase.",
        primaryActionLabel: "Post property",
      },
      {
        label: "Properties",
        href: "/properties",
        icon: Home,
        module: "properties",
        pageTitle: "Properties",
        pageSubtitle: "Manage residential, plot, and commercial listings across Bangalore.",
        description:
          "Listing summaries, filters, and property management workflows will be connected here in a later phase.",
        primaryActionLabel: "Post property",
      },
      {
        label: "Leads",
        href: "/leads",
        icon: Filter,
        module: "leads",
        pageTitle: "Leads",
        pageSubtitle: "Track enquiries from website, WhatsApp, referral, and walk-in channels.",
        description:
          "The drag-and-drop pipeline board, list view, and unassigned queue will be connected here in a later phase.",
        primaryActionLabel: "Add lead",
      },
      {
        label: "Appointments",
        href: "/appointments",
        icon: Calendar,
        module: "appointments",
        pageTitle: "Appointments",
        pageSubtitle: "Schedule and track property site visits in Asia/Kolkata time.",
        description:
          "Week, day, and month calendars plus visit status summaries will be connected here in a later phase.",
        primaryActionLabel: "New appointment",
      },
      {
        label: "Customers",
        href: "/customers",
        icon: User,
        module: "customers",
        pageTitle: "Customers",
        pageSubtitle: "Directory of buyers, tenants, and property owners.",
        description:
          "Customer records, lifecycle stages, and the customer snapshot panel will be connected here in a later phase.",
        primaryActionLabel: "Add customer",
      },
      {
        label: "Matching AI",
        href: "/matching",
        icon: Sparkles,
        module: "matching",
        pageTitle: "Matching AI",
        pageSubtitle: "Best-fit property recommendations for customer requirements.",
        description:
          "Requirement profiles, match scoring, and visit scheduling will be connected here in a later phase.",
        primaryActionLabel: "Run matching",
      },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    items: [
      {
        label: "Users & roles",
        href: "/users-roles",
        icon: ShieldCheck,
        module: "users_roles",
        pageTitle: "Users & roles",
        pageSubtitle: "Control who can view, create, edit, and delete across modules.",
        description:
          "Role definitions and the module permissions matrix backed by Postgres RLS will be connected here in a later phase.",
        primaryActionLabel: "Add role",
      },
      {
        label: "Employees",
        href: "/employees",
        icon: UserPlus,
        module: "employees",
        pageTitle: "Employees",
        pageSubtitle: "Team directory, attendance status, and sales performance.",
        description:
          "Team metrics and per-employee performance tracking will be connected here in a later phase.",
        primaryActionLabel: "Add employee",
      },
      {
        label: "Verification",
        href: "/verification",
        icon: FileCheck2,
        module: "verification",
        pageTitle: "Verification",
        pageSubtitle: "Review submitted property documents before listings go live.",
        description:
          "The verification queue, document checklist, and approval workflow will be connected here in a later phase.",
        primaryActionLabel: "Verification rules",
      },
      {
        label: "Activity log",
        href: "/activity-log",
        icon: Clock,
        module: "activity_log",
        pageTitle: "Activity log",
        pageSubtitle: "Chronological record of changes, who made them, and when.",
        description:
          "Filterable audit entries and log export will be connected here in a later phase.",
        primaryActionLabel: "Export log",
      },
      {
        label: "Reports",
        href: "/reports",
        icon: BarChart3,
        module: "reports",
        pageTitle: "Reports",
        pageSubtitle: "Performance metrics, lead sources, and funnel conversion.",
        description:
          "Interactive charts, source breakdowns, and PDF/Excel exports will be connected here in a later phase.",
        primaryActionLabel: "Export PDF",
      },
      {
        label: "Settings",
        href: "/settings",
        icon: Settings,
        module: "settings",
        pageTitle: "Settings",
        pageSubtitle: "Company profile, branding, notifications, and security preferences.",
        description:
          "Company details, notification toggles, and security settings will be connected here in a later phase.",
        primaryActionLabel: "Save changes",
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);
