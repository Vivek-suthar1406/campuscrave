export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "STUDENT" | "HALL_ADMIN" | "SUPER_ADMIN";
export type MealType = "BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER";
export type RsvpStatus = "OPT_IN" | "OPT_OUT";

export interface Database {
  public: {
    Tables: {
      dining_halls: {
        Row: {
          id: string;
          name: string;
          code: string;
          location: string | null;
          capacity: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          code: string;
          location?: string | null;
          capacity?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          code?: string;
          location?: string | null;
          capacity?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      users: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          roll_number: string | null;
          role: UserRole;
          default_hall_id: string | null;
          managed_hall_id: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          roll_number?: string | null;
          role?: UserRole;
          default_hall_id?: string | null;
          managed_hall_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          roll_number?: string | null;
          role?: UserRole;
          default_hall_id?: string | null;
          managed_hall_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "users_default_hall_id_fkey";
            columns: ["default_hall_id"];
            isOneToOne: false;
            referencedRelation: "dining_halls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "users_managed_hall_id_fkey";
            columns: ["managed_hall_id"];
            isOneToOne: false;
            referencedRelation: "dining_halls";
            referencedColumns: ["id"];
          },
        ];
      };
      meals: {
        Row: {
          id: string;
          hall_id: string;
          meal_date: string;
          meal_type: MealType;
          main_course: string;
          sides: string;
          dietary_tags: string[];
          cutoff_at: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          hall_id: string;
          meal_date: string;
          meal_type: MealType;
          main_course: string;
          sides?: string;
          dietary_tags?: string[];
          cutoff_at: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          hall_id?: string;
          meal_date?: string;
          meal_type?: MealType;
          main_course?: string;
          sides?: string;
          dietary_tags?: string[];
          cutoff_at?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meals_hall_id_fkey";
            columns: ["hall_id"];
            isOneToOne: false;
            referencedRelation: "dining_halls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meals_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      meal_rsvps: {
        Row: {
          id: string;
          student_id: string;
          meal_id: string;
          hall_id: string;
          meal_date: string;
          meal_type: MealType;
          status: RsvpStatus;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          meal_id: string;
          hall_id: string;
          meal_date: string;
          meal_type: MealType;
          status: RsvpStatus;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          meal_id?: string;
          hall_id?: string;
          meal_date?: string;
          meal_type?: MealType;
          status?: RsvpStatus;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meal_rsvps_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meal_rsvps_meal_id_fkey";
            columns: ["meal_id"];
            isOneToOne: false;
            referencedRelation: "meals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "meal_rsvps_hall_id_fkey";
            columns: ["hall_id"];
            isOneToOne: false;
            referencedRelation: "dining_halls";
            referencedColumns: ["id"];
          },
        ];
      };
      waste_logs: {
        Row: {
          id: string;
          meal_id: string;
          hall_id: string;
          prepared_kg: number;
          wasted_kg: number;
          waste_pct: number;
          notes: string | null;
          logged_by: string | null;
          logged_at: string;
        };
        Insert: {
          id?: string;
          meal_id: string;
          hall_id: string;
          prepared_kg: number;
          wasted_kg: number;
          notes?: string | null;
          logged_by?: string | null;
          logged_at?: string;
        };
        Update: {
          id?: string;
          meal_id?: string;
          hall_id?: string;
          prepared_kg?: number;
          wasted_kg?: number;
          notes?: string | null;
          logged_by?: string | null;
          logged_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "waste_logs_meal_id_fkey";
            columns: ["meal_id"];
            isOneToOne: true;
            referencedRelation: "meals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_logs_hall_id_fkey";
            columns: ["hall_id"];
            isOneToOne: false;
            referencedRelation: "dining_halls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "waste_logs_logged_by_fkey";
            columns: ["logged_by"];
            isOneToOne: false;
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      meal_headcounts: {
        Row: {
          meal_id: string;
          hall_id: string;
          meal_date: string;
          meal_type: MealType;
          cutoff_at: string;
          is_locked: boolean;
          opt_in_total: number;
          resident_opt_in: number;
          guest_opt_in: number;
          opt_out_total: number;
        };
        Relationships: [];
      };
    };
    Functions: {
      current_user_role: {
        Args: Record<string, never>;
        Returns: UserRole;
      };
      current_managed_hall_id: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      upsert_meal_rsvp: {
        Args: {
          p_meal_id: string;
          p_status: RsvpStatus;
        };
        Returns: Database["public"]["Tables"]["meal_rsvps"]["Row"];
      };
      get_meal_headcounts: {
        Args: {
          p_hall_id?: string | null;
          p_date_from?: string | null;
          p_date_to?: string | null;
        };
        Returns: Database["public"]["Views"]["meal_headcounts"]["Row"][];
      };
    };
    Enums: {
      user_role: UserRole;
      meal_type: MealType;
      rsvp_status: RsvpStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}

export type DiningHall = Database["public"]["Tables"]["dining_halls"]["Row"];
export type UserProfile = Database["public"]["Tables"]["users"]["Row"];
export type Meal = Database["public"]["Tables"]["meals"]["Row"];
export type MealRsvp = Database["public"]["Tables"]["meal_rsvps"]["Row"];
export type WasteLog = Database["public"]["Tables"]["waste_logs"]["Row"];
export type MealHeadcount = Database["public"]["Views"]["meal_headcounts"]["Row"];
