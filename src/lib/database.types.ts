/**
 * SLV Properties — Supabase Database TypeScript Types
 *
 * Mirrors migrations 0001_init.sql through 0006_plot_and_khata_rules.sql.
 * Once Docker + Supabase CLI are installed locally (or linked in CI), regenerate with:
 *   supabase gen types typescript --local > src/lib/database.types.ts
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AppModule =
  | "properties"
  | "leads"
  | "appointments"
  | "customers"
  | "matching"
  | "verification"
  | "reports"
  | "employees"
  | "users_roles"
  | "activity_log"
  | "settings";

export type UserStatus = "invited" | "active" | "suspended";
export type CustomerType = "buyer" | "tenant" | "owner";
export type ListingType = "sale" | "rent";
export type PropertyType = "apartment" | "villa" | "house" | "plot" | "commercial";
export type PossessionStatus = "ready" | "under_construction";
export type PropertyStatus =
  | "draft"
  | "pending_verification"
  | "in_review"
  | "active"
  | "on_hold"
  | "sold"
  | "rented"
  | "rejected";
export type DocType =
  | "title_deed"
  | "tax_receipt"
  | "encumbrance_certificate"
  | "approved_plan"
  | "owner_id_proof"
  | "sale_agreement"
  | "khata_certificate";
export type DocStatus = "missing" | "received" | "verified" | "rejected";
export type LeadSource = "website" | "whatsapp" | "referral" | "walk_in" | "other";
export type LeadStage =
  | "new"
  | "contacted"
  | "site_visit"
  | "negotiation"
  | "closed_won"
  | "closed_lost";
export type AppointmentStatus = "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
export type MatchStatus = "suggested" | "sent" | "dismissed" | "visit_booked";
export type AttendanceStatus = "present" | "on_leave" | "absent";
export type NotificationKind =
  | "new_lead"
  | "appointment_assigned"
  | "verification"
  | "access_request"
  | "system";
export type AccessRequestStatus = "pending" | "approved" | "rejected";

export interface Database {
  public: {
    Tables: {
      roles: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          sees_all: boolean;
          is_system: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          sees_all?: boolean;
          is_system?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          sees_all?: boolean;
          is_system?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      role_permissions: {
        Row: {
          role_id: string;
          module: AppModule;
          can_view: boolean;
          can_create: boolean;
          can_edit: boolean;
          can_delete: boolean;
        };
        Insert: {
          role_id: string;
          module: AppModule;
          can_view?: boolean;
          can_create?: boolean;
          can_edit?: boolean;
          can_delete?: boolean;
        };
        Update: {
          role_id?: string;
          module?: AppModule;
          can_view?: boolean;
          can_create?: boolean;
          can_edit?: boolean;
          can_delete?: boolean;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string | null;
          phone: string | null;
          job_title: string | null;
          role_id: string | null;
          status: UserStatus;
          last_active_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          email?: string | null;
          phone?: string | null;
          job_title?: string | null;
          role_id?: string | null;
          status?: UserStatus;
          last_active_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          email?: string | null;
          phone?: string | null;
          job_title?: string | null;
          role_id?: string | null;
          status?: UserStatus;
          last_active_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      customers: {
        Row: {
          id: string;
          type: CustomerType;
          full_name: string;
          phone: string | null;
          email: string | null;
          notes: string | null;
          assigned_to: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          type?: CustomerType;
          full_name: string;
          phone?: string | null;
          email?: string | null;
          notes?: string | null;
          assigned_to?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          type?: CustomerType;
          full_name?: string;
          phone?: string | null;
          email?: string | null;
          notes?: string | null;
          assigned_to?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      properties: {
        Row: {
          id: string;
          title: string;
          listing_type: ListingType;
          property_type: PropertyType;
          bhk: number | null;
          price: number;
          area_sqft: number | null;
          locality: string;
          city: string;
          address: string | null;
          latitude: number | null;
          longitude: number | null;
          description: string | null;
          amenities: string[];
          possession: PossessionStatus | null;
          status: PropertyStatus;
          owner_id: string | null;
          assigned_to: string | null;
          view_count: number;
          published_at: string | null;
          sold_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          listing_type: ListingType;
          property_type: PropertyType;
          bhk?: number | null;
          price: number;
          area_sqft?: number | null;
          locality: string;
          city?: string;
          address?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          description?: string | null;
          amenities?: string[];
          possession?: PossessionStatus | null;
          status?: PropertyStatus;
          owner_id?: string | null;
          assigned_to?: string | null;
          view_count?: number;
          published_at?: string | null;
          sold_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          listing_type?: ListingType;
          property_type?: PropertyType;
          bhk?: number | null;
          price?: number;
          area_sqft?: number | null;
          locality?: string;
          city?: string;
          address?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          description?: string | null;
          amenities?: string[];
          possession?: PossessionStatus | null;
          status?: PropertyStatus;
          owner_id?: string | null;
          assigned_to?: string | null;
          view_count?: number;
          published_at?: string | null;
          sold_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      property_media: {
        Row: {
          id: string;
          property_id: string;
          storage_path: string;
          kind: "photo" | "video" | "floorplan";
          sort_order: number;
          is_cover: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          storage_path: string;
          kind?: "photo" | "video" | "floorplan";
          sort_order?: number;
          is_cover?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          property_id?: string;
          storage_path?: string;
          kind?: "photo" | "video" | "floorplan";
          sort_order?: number;
          is_cover?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      required_documents: {
        Row: {
          property_type: PropertyType;
          doc_type: DocType;
          label: string;
          is_required: boolean;
          sort_order: number;
        };
        Insert: {
          property_type: PropertyType;
          doc_type: DocType;
          label: string;
          is_required?: boolean;
          sort_order?: number;
        };
        Update: {
          property_type?: PropertyType;
          doc_type?: DocType;
          label?: string;
          is_required?: boolean;
          sort_order?: number;
        };
        Relationships: [];
      };
      property_documents: {
        Row: {
          id: string;
          property_id: string;
          doc_type: DocType;
          status: DocStatus;
          storage_path: string | null;
          expires_at: string | null;
          verified_by: string | null;
          verified_at: string | null;
          note: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          doc_type: DocType;
          status?: DocStatus;
          storage_path?: string | null;
          expires_at?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
          note?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: string;
          property_id?: string;
          doc_type?: DocType;
          status?: DocStatus;
          storage_path?: string | null;
          expires_at?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
          note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      leads: {
        Row: {
          id: string;
          customer_id: string;
          property_id: string | null;
          source: LeadSource;
          stage: LeadStage;
          listing_type: ListingType;
          property_type: PropertyType | null;
          bhk: number | null;
          budget_min: number | null;
          budget_max: number | null;
          preferred_localities: string[];
          possession: PossessionStatus | null;
          assigned_to: string | null;
          next_follow_up_at: string | null;
          notes: string | null;
          closed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          customer_id: string;
          property_id?: string | null;
          source?: LeadSource;
          stage?: LeadStage;
          listing_type?: ListingType;
          property_type?: PropertyType | null;
          bhk?: number | null;
          budget_min?: number | null;
          budget_max?: number | null;
          preferred_localities?: string[];
          possession?: PossessionStatus | null;
          assigned_to?: string | null;
          next_follow_up_at?: string | null;
          notes?: string | null;
          closed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          customer_id?: string;
          property_id?: string | null;
          source?: LeadSource;
          stage?: LeadStage;
          listing_type?: ListingType;
          property_type?: PropertyType | null;
          bhk?: number | null;
          budget_min?: number | null;
          budget_max?: number | null;
          preferred_localities?: string[];
          possession?: PossessionStatus | null;
          assigned_to?: string | null;
          next_follow_up_at?: string | null;
          notes?: string | null;
          closed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      lead_activities: {
        Row: {
          id: string;
          lead_id: string;
          kind: "note" | "call" | "whatsapp" | "stage_change" | "visit";
          body: string | null;
          from_stage: LeadStage | null;
          to_stage: LeadStage | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          lead_id: string;
          kind: "note" | "call" | "whatsapp" | "stage_change" | "visit";
          body?: string | null;
          from_stage?: LeadStage | null;
          to_stage?: LeadStage | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          lead_id?: string;
          kind?: "note" | "call" | "whatsapp" | "stage_change" | "visit";
          body?: string | null;
          from_stage?: LeadStage | null;
          to_stage?: LeadStage | null;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      deals: {
        Row: {
          id: string;
          lead_id: string;
          property_id: string | null;
          customer_id: string | null;
          assigned_to: string | null;
          final_price: number | null;
          commission: number | null;
          closed_at: string;
          notes: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          lead_id: string;
          property_id?: string | null;
          customer_id?: string | null;
          assigned_to?: string | null;
          final_price?: number | null;
          commission?: number | null;
          closed_at?: string;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          lead_id?: string;
          property_id?: string | null;
          customer_id?: string | null;
          assigned_to?: string | null;
          final_price?: number | null;
          commission?: number | null;
          closed_at?: string;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      appointments: {
        Row: {
          id: string;
          property_id: string;
          lead_id: string | null;
          customer_id: string | null;
          assigned_to: string | null;
          scheduled_at: string;
          duration_minutes: number;
          ends_at: string;
          status: AppointmentStatus;
          notes: string | null;
          reminder_sent_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          lead_id?: string | null;
          customer_id?: string | null;
          assigned_to?: string | null;
          scheduled_at: string;
          duration_minutes?: number;
          ends_at?: string;
          status?: AppointmentStatus;
          notes?: string | null;
          reminder_sent_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          property_id?: string;
          lead_id?: string | null;
          customer_id?: string | null;
          assigned_to?: string | null;
          scheduled_at?: string;
          duration_minutes?: number;
          ends_at?: string;
          status?: AppointmentStatus;
          notes?: string | null;
          reminder_sent_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      matches: {
        Row: {
          id: string;
          lead_id: string;
          property_id: string;
          score: number;
          reasons: string[];
          status: MatchStatus;
          computed_at: string;
        };
        Insert: {
          id?: string;
          lead_id: string;
          property_id: string;
          score: number;
          reasons?: string[];
          status?: MatchStatus;
          computed_at?: string;
        };
        Update: {
          id?: string;
          lead_id?: string;
          property_id?: string;
          score?: number;
          reasons?: string[];
          status?: MatchStatus;
          computed_at?: string;
        };
        Relationships: [];
      };
      attendance: {
        Row: {
          id: string;
          user_id: string;
          work_date: string;
          checked_in_at: string | null;
          checked_out_at: string | null;
          status: AttendanceStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          kind: NotificationKind;
          title: string;
          body: string | null;
          entity_table: string | null;
          entity_id: string | null;
          is_read: boolean;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: NotificationKind;
          title: string;
          body?: string | null;
          entity_table?: string | null;
          entity_id?: string | null;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          is_read?: boolean;
          read_at?: string | null;
        };
        Relationships: [];
      };
      access_requests: {
        Row: {
          id: string;
          user_id: string;
          module: AppModule;
          reason: string;
          status: AccessRequestStatus;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          module: AppModule;
          reason: string;
          status?: AccessRequestStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: AccessRequestStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      activity_log: {
        Row: {
          id: number;
          actor_id: string | null;
          module: AppModule;
          action: string;
          entity_table: string;
          entity_id: string | null;
          label: string | null;
          changes: Json;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      app_settings: {
        Row: {
          key: string;
          value: Json;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          key: string;
          value: Json;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          key?: string;
          value?: Json;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      verification_queue: {
        Row: {
          property_id: string;
          title: string;
          property_type: PropertyType;
          locality: string;
          status: PropertyStatus;
          owner_id: string | null;
          owner_name: string | null;
          created_at: string;
          docs_verified: number;
          docs_received: number;
          docs_missing: number;
          docs_required: number;
        };
        Relationships: [];
      };
      employee_performance: {
        Row: {
          user_id: string;
          full_name: string;
          email: string | null;
          job_title: string | null;
          user_status: UserStatus;
          role_name: string | null;
          active_leads: number;
          visits: number;
          closed_deals: number;
          conversion_rate: number;
          attendance_status: string;
          checked_in_at: string | null;
          checked_out_at: string | null;
        };
        Relationships: [];
      };
      customer_overview: {
        Row: {
          customer_id: string;
          full_name: string;
          type: CustomerType;
          phone: string | null;
          email: string | null;
          assigned_to: string | null;
          created_at: string;
          open_lead_count: number;
          latest_lead_id: string | null;
          latest_lead_stage: LeadStage | null;
          latest_lead_listing_type: ListingType | null;
          latest_lead_property_type: PropertyType | null;
          latest_lead_bhk: number | null;
          latest_lead_budget_min: number | null;
          latest_lead_budget_max: number | null;
          latest_lead_localities: string[] | null;
          latest_lead_possession: PossessionStatus | null;
          latest_lead_assigned_to: string | null;
          latest_lead_created_at: string | null;
        };
        Relationships: [];
      };
      public_properties: {
        Row: {
          id: string;
          title: string;
          listing_type: ListingType;
          property_type: PropertyType;
          bhk: number | null;
          price: number;
          area_sqft: number | null;
          locality: string;
          city: string;
          description: string | null;
          amenities: string[];
          possession: PossessionStatus | null;
          published_at: string | null;
          latitude: number | null;
          longitude: number | null;
          cover_path: string | null;
        };
        Relationships: [];
      };
      public_property_media: {
        Row: {
          property_id: string;
          storage_path: string;
          kind: "photo" | "video" | "floorplan";
          sort_order: number;
        };
        Relationships: [];
      };
      public_company: {
        Row: {
          key: string;
          value: Json;
        };
        Relationships: [];
      };
    };
    Functions: {
      has_perm: {
        Args: { m: AppModule; a: string };
        Returns: boolean;
      };
      sees_all: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      check_in: {
        Args: { p_notes?: string | null };
        Returns: Database["public"]["Tables"]["attendance"]["Row"];
      };
      check_out: {
        Args: { p_notes?: string | null };
        Returns: Database["public"]["Tables"]["attendance"]["Row"];
      };
      attendance_summary: {
        Args: { p_date?: string };
        Returns: Json;
      };
      match_properties: {
        Args: { p_lead: string; p_limit?: number };
        Returns: Array<{ property_id: string; score: number; reasons: string[] }>;
      };
      refresh_matches: {
        Args: { p_lead: string };
        Returns: number;
      };
      schedule_visit: {
        Args: {
          p_match: string;
          p_scheduled_at: string;
          p_assigned_to?: string | null;
          p_duration_minutes?: number;
          p_notes?: string | null;
        };
        Returns: Database["public"]["Tables"]["appointments"]["Row"];
      };
      set_role_permissions: {
        Args: {
          p_role_id: string;
          p_grid: Array<{
            module: AppModule;
            can_view: boolean;
            can_create: boolean;
            can_edit: boolean;
            can_delete: boolean;
          }>;
        };
        Returns: void;
      };
      global_search: {
        Args: { p_query: string; p_limit?: number };
        Returns: Array<{
          kind: "property" | "lead" | "customer" | "employee";
          id: string;
          title: string;
          subtitle: string;
          href: string;
        }>;
      };
      dashboard_summary: {
        Args: { p_days?: number };
        Returns: Json;
      };
      dashboard_series: {
        Args: { p_days?: number };
        Returns: Array<{
          day: string;
          leads: number;
          appointments: number;
          deals: number;
        }>;
      };
      report_overview: {
        Args: { p_days?: number };
        Returns: Json;
      };
      track_property_view: {
        Args: { p_id: string };
        Returns: void;
      };
      send_due_appointment_reminders: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
    };
    Enums: {
      app_module: AppModule;
      user_status: UserStatus;
      customer_type: CustomerType;
      listing_type: ListingType;
      property_type: PropertyType;
      possession_status: PossessionStatus;
      property_status: PropertyStatus;
      doc_type: DocType;
      doc_status: DocStatus;
      lead_source: LeadSource;
      lead_stage: LeadStage;
      appointment_status: AppointmentStatus;
      match_status: MatchStatus;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
