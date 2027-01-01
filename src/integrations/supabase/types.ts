export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      account_closures: {
        Row: {
          closed_at: string
          closed_by: string
          files_removed: boolean
          id: string
          stripe_customer_id: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          closed_by: string
          files_removed?: boolean
          id?: string
          stripe_customer_id?: string | null
        }
        Update: {
          closed_at?: string
          closed_by?: string
          files_removed?: boolean
          id?: string
          stripe_customer_id?: string | null
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          action: string
          admin_user_id: string
          after: Json | null
          before: Json | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_user_id: string
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
        }
        Update: {
          action?: string
          admin_user_id?: string
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["admin_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role?: Database["public"]["Enums"]["admin_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["admin_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      companies: {
        Row: {
          address: string | null
          bank_account_number: string | null
          bank_sort_code: string | null
          business_name: string
          created_at: string
          default_labour_rate: number | null
          email: string | null
          id: string
          logo_url: string | null
          materials_threshold: number
          phone: string | null
          quote_valid_days: number | null
          review_url: string | null
          stripe_account_id: string | null
          stripe_connect_status: Database["public"]["Enums"]["stripe_connect_status"]
          trade: Database["public"]["Enums"]["trade_type"]
          updated_at: string
          user_id: string
          vat_number: string | null
          vat_rate: number | null
          vat_registered: boolean | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bank_account_number?: string | null
          bank_sort_code?: string | null
          business_name: string
          created_at?: string
          default_labour_rate?: number | null
          email?: string | null
          id?: string
          logo_url?: string | null
          materials_threshold?: number
          phone?: string | null
          quote_valid_days?: number | null
          review_url?: string | null
          stripe_account_id?: string | null
          stripe_connect_status?: Database["public"]["Enums"]["stripe_connect_status"]
          trade: Database["public"]["Enums"]["trade_type"]
          updated_at?: string
          user_id: string
          vat_number?: string | null
          vat_rate?: number | null
          vat_registered?: boolean | null
        }
        Update: {
          address?: string | null
          bank_account_number?: string | null
          bank_sort_code?: string | null
          business_name?: string
          created_at?: string
          default_labour_rate?: number | null
          email?: string | null
          id?: string
          logo_url?: string | null
          materials_threshold?: number
          phone?: string | null
          quote_valid_days?: number | null
          review_url?: string | null
          stripe_account_id?: string | null
          stripe_connect_status?: Database["public"]["Enums"]["stripe_connect_status"]
          trade?: Database["public"]["Enums"]["trade_type"]
          updated_at?: string
          user_id?: string
          vat_number?: string | null
          vat_rate?: number | null
          vat_registered?: boolean | null
        }
        Relationships: []
      }
      company_flags: {
        Row: {
          company_id: string
          is_locked: boolean
          lock_reason: string | null
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          is_locked?: boolean
          lock_reason?: string | null
          notes?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          is_locked?: boolean
          lock_reason?: string | null
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_flags_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          company_id: string
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company_id: string
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
        }
        Update: {
          address?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      email_events: {
        Row: {
          company_id: string
          created_at: string
          error: string | null
          id: string
          provider: string
          provider_message_id: string | null
          quote_id: string | null
          status: string
          subject: string
          to_email: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          error?: string | null
          id?: string
          provider?: string
          provider_message_id?: string | null
          quote_id?: string | null
          status: string
          subject: string
          to_email: string
        }
        Update: {
          company_id?: string
          created_at?: string
          error?: string | null
          id?: string
          provider?: string
          provider_message_id?: string | null
          quote_id?: string | null
          status?: string
          subject?: string
          to_email?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_events_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "job_board"
            referencedColumns: ["quote_id"]
          },
          {
            foreignKeyName: "email_events_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_counters: {
        Row: {
          company_id: string
          last_number: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          last_number?: number
        }
        Update: {
          company_id?: string
          last_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_counters_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          description: string
          id: string
          invoice_id: string
          line_total: number
          quantity: number
          sort_order: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          description: string
          id?: string
          invoice_id: string
          line_total: number
          quantity: number
          sort_order?: number
          unit_price: number
        }
        Update: {
          description?: string
          id?: string
          invoice_id?: string
          line_total?: number
          quantity?: number
          sort_order?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "job_board"
            referencedColumns: ["invoice_id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_paid: number
          balance: number
          bank_account_number: string | null
          bank_sort_code: string | null
          business_address: string | null
          business_email: string | null
          business_name: string | null
          business_phone: string | null
          cancelled_at: string | null
          company_id: string
          created_at: string
          customer_address: string | null
          customer_email: string | null
          customer_name: string
          due_date: string
          id: string
          invoice_number: number | null
          issue_date: string | null
          job_address: string | null
          notes: string | null
          paid_at: string | null
          quote_id: string
          reference: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          subtotal: number
          supply_date: string
          total: number
          updated_at: string
          vat_amount: number
          vat_number: string | null
          vat_rate: number | null
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          balance: number
          bank_account_number?: string | null
          bank_sort_code?: string | null
          business_address?: string | null
          business_email?: string | null
          business_name?: string | null
          business_phone?: string | null
          cancelled_at?: string | null
          company_id: string
          created_at?: string
          customer_address?: string | null
          customer_email?: string | null
          customer_name: string
          due_date: string
          id?: string
          invoice_number?: number | null
          issue_date?: string | null
          job_address?: string | null
          notes?: string | null
          paid_at?: string | null
          quote_id: string
          reference?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal: number
          supply_date: string
          total: number
          updated_at?: string
          vat_amount?: number
          vat_number?: string | null
          vat_rate?: number | null
        }
        Update: {
          amount_paid?: number
          balance?: number
          bank_account_number?: string | null
          bank_sort_code?: string | null
          business_address?: string | null
          business_email?: string | null
          business_name?: string | null
          business_phone?: string | null
          cancelled_at?: string | null
          company_id?: string
          created_at?: string
          customer_address?: string | null
          customer_email?: string | null
          customer_name?: string
          due_date?: string
          id?: string
          invoice_number?: number | null
          issue_date?: string | null
          job_address?: string | null
          notes?: string | null
          paid_at?: string | null
          quote_id?: string
          reference?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          supply_date?: string
          total?: number
          updated_at?: string
          vat_amount?: number
          vat_number?: string | null
          vat_rate?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "job_board"
            referencedColumns: ["quote_id"]
          },
          {
            foreignKeyName: "invoices_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          company_id: string
          created_at: string
          customer_phone: string | null
          days: number
          finished_at: string | null
          last_chased_at: string | null
          quote_id: string
          start_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          customer_phone?: string | null
          days?: number
          finished_at?: string | null
          last_chased_at?: string | null
          quote_id: string
          start_date?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          customer_phone?: string | null
          days?: number
          finished_at?: string | null
          last_chased_at?: string | null
          quote_id?: string
          start_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: true
            referencedRelation: "job_board"
            referencedColumns: ["quote_id"]
          },
          {
            foreignKeyName: "jobs_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: true
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      price_items: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          sort_order: number
          type: Database["public"]["Enums"]["price_item_type"]
          unit: Database["public"]["Enums"]["price_item_unit"]
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          sort_order?: number
          type?: Database["public"]["Enums"]["price_item_type"]
          unit?: Database["public"]["Enums"]["price_item_unit"]
          unit_price?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          sort_order?: number
          type?: Database["public"]["Enums"]["price_item_type"]
          unit?: Database["public"]["Enums"]["price_item_unit"]
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_counters: {
        Row: {
          company_id: string
          last_number: number
        }
        ComputedFields: never
        Insert: {
          company_id: string
          last_number?: number
        }
        Update: {
          company_id?: string
          last_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_counters_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_events: {
        Row: {
          company_id: string
          created_at: string
          event_type: string
          id: string
          payload: Json | null
          quote_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          event_type: string
          id?: string
          payload?: Json | null
          quote_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          event_type?: string
          id?: string
          payload?: Json | null
          quote_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_events_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "job_board"
            referencedColumns: ["quote_id"]
          },
          {
            foreignKeyName: "quote_events_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_items: {
        Row: {
          created_at: string
          description: string
          id: string
          item_type: string
          line_total: number
          markup_percent: number | null
          needs_price: boolean
          quantity: number
          quote_id: string
          sort_order: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          item_type?: string
          line_total?: number
          markup_percent?: number | null
          needs_price?: boolean
          quantity?: number
          quote_id: string
          sort_order?: number
          unit_price?: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          item_type?: string
          line_total?: number
          markup_percent?: number | null
          needs_price?: boolean
          quantity?: number
          quote_id?: string
          sort_order?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_items_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "job_board"
            referencedColumns: ["quote_id"]
          },
          {
            foreignKeyName: "quote_items_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_payments: {
        Row: {
          amount: number
          company_id: string
          created_at: string
          currency: string
          id: string
          paid_at: string | null
          quote_id: string
          stage_label: string
          status: Database["public"]["Enums"]["quote_payment_status"]
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          company_id: string
          created_at?: string
          currency?: string
          id?: string
          paid_at?: string | null
          quote_id: string
          stage_label: string
          status?: Database["public"]["Enums"]["quote_payment_status"]
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          company_id?: string
          created_at?: string
          currency?: string
          id?: string
          paid_at?: string | null
          quote_id?: string
          stage_label?: string
          status?: Database["public"]["Enums"]["quote_payment_status"]
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_payments_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "job_board"
            referencedColumns: ["quote_id"]
          },
          {
            foreignKeyName: "quote_payments_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          quote_id: string
          revoked_at: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          quote_id: string
          revoked_at?: string | null
          token?: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          quote_id?: string
          revoked_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_tokens_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "job_board"
            referencedColumns: ["quote_id"]
          },
          {
            foreignKeyName: "quote_tokens_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          accepted_at: string | null
          booking_payment_amount: number | null
          booking_payment_type:
            | Database["public"]["Enums"]["booking_payment_type"]
            | null
          booking_payment_value: number | null
          company_id: string
          created_at: string
          customer_email: string | null
          customer_id: string | null
          customer_name: string
          declined_at: string | null
          id: string
          job_address: string | null
          notes: string | null
          payment_mode: Database["public"]["Enums"]["payment_mode"]
          payment_terms_days: number | null
          reference: string
          sent_at: string | null
          staged_payments: Json | null
          status: Database["public"]["Enums"]["quote_status"]
          subtotal: number
          total: number
          updated_at: string
          valid_until: string | null
          vat_amount: number
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          booking_payment_amount?: number | null
          booking_payment_type?:
            | Database["public"]["Enums"]["booking_payment_type"]
            | null
          booking_payment_value?: number | null
          company_id: string
          created_at?: string
          customer_email?: string | null
          customer_id?: string | null
          customer_name: string
          declined_at?: string | null
          id?: string
          job_address?: string | null
          notes?: string | null
          payment_mode?: Database["public"]["Enums"]["payment_mode"]
          payment_terms_days?: number | null
          reference: string
          sent_at?: string | null
          staged_payments?: Json | null
          status?: Database["public"]["Enums"]["quote_status"]
          subtotal?: number
          total?: number
          updated_at?: string
          valid_until?: string | null
          vat_amount?: number
          viewed_at?: string | null
        }
        Update: {
          accepted_at?: string | null
          booking_payment_amount?: number | null
          booking_payment_type?:
            | Database["public"]["Enums"]["booking_payment_type"]
            | null
          booking_payment_value?: number | null
          company_id?: string
          created_at?: string
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string
          declined_at?: string | null
          id?: string
          job_address?: string | null
          notes?: string | null
          payment_mode?: Database["public"]["Enums"]["payment_mode"]
          payment_terms_days?: number | null
          reference?: string
          sent_at?: string | null
          staged_payments?: Json | null
          status?: Database["public"]["Enums"]["quote_status"]
          subtotal?: number
          total?: number
          updated_at?: string
          valid_until?: string | null
          vat_amount?: number
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_counters: {
        Row: {
          count: number
          id: string
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          id?: string
          key: string
          window_start?: string
        }
        Update: {
          count?: number
          id?: string
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      stripe_events: {
        Row: {
          event_created: string | null
          event_id: string
          event_type: string
          received_at: string
          source: string
        }
        ComputedFields: never
        Insert: {
          event_created?: string | null
          event_id: string
          event_type: string
          received_at?: string
          source: string
        }
        Update: {
          event_created?: string | null
          event_id?: string
          event_type?: string
          received_at?: string
          source?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          billing_interval: string | null
          cancel_at_period_end: boolean
          canceled_at: string | null
          company_id: string
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          free_access: boolean
          free_access_until: string | null
          id: string
          past_due_since: string | null
          plan: Database["public"]["Enums"]["subscription_plan"]
          status: Database["public"]["Enums"]["subscription_status"]
          stripe_customer_id: string | null
          stripe_subscription_created: string | null
          stripe_subscription_id: string | null
          trial_ends_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_interval?: string | null
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          company_id: string
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          free_access?: boolean
          free_access_until?: string | null
          id?: string
          past_due_since?: string | null
          plan?: Database["public"]["Enums"]["subscription_plan"]
          status?: Database["public"]["Enums"]["subscription_status"]
          stripe_customer_id?: string | null
          stripe_subscription_created?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          billing_interval?: string | null
          cancel_at_period_end?: boolean
          canceled_at?: string | null
          company_id?: string
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          free_access?: boolean
          free_access_until?: string | null
          id?: string
          past_due_since?: string | null
          plan?: Database["public"]["Enums"]["subscription_plan"]
          status?: Database["public"]["Enums"]["subscription_status"]
          stripe_customer_id?: string | null
          stripe_subscription_created?: string | null
          stripe_subscription_id?: string | null
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      terms_agreements: {
        Row: {
          agreed_at: string
          company_id: string
          id: string
          user_id: string
          version: string
        }
        ComputedFields: never
        Insert: {
          agreed_at: string
          company_id: string
          id?: string
          user_id: string
          version: string
        }
        Update: {
          agreed_at?: string
          company_id?: string
          id?: string
          user_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "terms_agreements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_records: {
        Row: {
          company_id: string
          created_at: string
          id: string
          pdfs_generated_this_month: number
          period_start: string
          quotes_created_this_month: number
          quotes_sent_this_month: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          pdfs_generated_this_month?: number
          period_start?: string
          quotes_created_this_month?: number
          quotes_sent_this_month?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          pdfs_generated_this_month?: number
          period_start?: string
          quotes_created_this_month?: number
          quotes_sent_this_month?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_records_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      job_board: {
        Row: {
          accepted_at: string | null
          company_id: string | null
          created_at: string | null
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          days: number | null
          finished_at: string | null
          invoice_balance: number | null
          invoice_due_date: string | null
          invoice_id: string | null
          invoice_paid_at: string | null
          invoice_reference: string | null
          invoice_status: Database["public"]["Enums"]["invoice_status"] | null
          job_address: string | null
          last_chased_at: string | null
          needs_chase: boolean | null
          quote_id: string | null
          quote_status: Database["public"]["Enums"]["quote_status"] | null
          reference: string | null
          sent_at: string | null
          stage: string | null
          start_date: string | null
          title: string | null
          total: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "quotes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_can_modify: { Args: Record<PropertyKey, never>; Returns: boolean }
      admin_check_immutability: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_get_audit_log: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: {
          action: string
          admin_email: string
          admin_user_id: string
          after: Json
          before: Json
          created_at: string
          entity_id: string
          entity_type: string
          id: string
        }[]
      }
      admin_get_companies: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_name: string
          created_at: string
          email: string
          email_failure_rate: number
          id: string
          is_locked: boolean
          lock_reason: string
          notes: string
          phone: string
          quotes_accepted_30d: number
          quotes_sent_30d: number
          trade: string
        }[]
      }
      admin_get_company_detail: {
        Args: { p_company_id: string }
        Returns: Json
      }
      admin_get_events: {
        Args: {
          p_company_id?: string
          p_date_from?: string
          p_date_to?: string
          p_event_type?: string
          p_limit?: number
          p_offset?: number
          p_quote_id?: string
        }
        Returns: {
          company_id: string
          company_name: string
          created_at: string
          error: string
          event_source: string
          event_type: string
          id: string
          payload: Json
          quote_id: string
          quote_reference: string
        }[]
      }
      admin_get_metrics: {
        Args: { p_date_from: string; p_date_to: string }
        Returns: Json
      }
      admin_get_quote: { Args: { p_quote_id: string }; Returns: Json }
      admin_get_quotes: {
        Args: Record<PropertyKey, never>
        Returns: {
          accepted_at: string
          company_id: string
          company_name: string
          created_at: string
          customer_email: string
          customer_name: string
          declined_at: string
          id: string
          reference: string
          sent_at: string
          status: string
          total: number
          viewed_at: string
        }[]
      }
      admin_get_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_id: string
          company_name: string
          created_at: string
          email: string
          is_admin: boolean
          trade: string
          user_id: string
        }[]
      }
      admin_lock_company: {
        Args: { p_company_id: string; p_reason: string }
        Returns: boolean
      }
      admin_regenerate_quote_token: {
        Args: { p_quote_id: string }
        Returns: Json
      }
      admin_request_close_company: {
        Args: { p_company_id: string; p_confirm: string }
        Returns: undefined
      }
      admin_resend_quote: { Args: { p_quote_id: string }; Returns: Json }
      admin_set_company_note: {
        Args: { p_company_id: string; p_note: string }
        Returns: boolean
      }
      admin_set_free_access: {
        Args: { p_company_id: string; p_enabled: boolean; p_until: string }
        Returns: boolean
      }
      admin_unlock_company: { Args: { p_company_id: string }; Returns: boolean }
      admin_verify_tenant_isolation: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      can_modify_quotes: { Args: { _company_id: string }; Returns: boolean }
      cancel_invoice: { Args: { p_invoice_id: string }; Returns: undefined }
      close_company: {
        Args: { p_closed_by: string; p_company_id: string }
        Returns: Json
      }
      company_access: { Args: { _company_id: string }; Returns: Json }
      company_has_full_access: {
        Args: { _company_id: string }
        Returns: boolean
      }
      get_admin_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["admin_role"]
      }
      increment_rate_limit: {
        Args: { p_key: string; p_window: string }
        Returns: undefined
      }
      increment_usage: {
        Args: { p_company_id: string; p_metric: string }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_company_locked: { Args: { _company_id: string }; Returns: boolean }
      issue_invoice: { Args: { p_invoice_id: string }; Returns: string }
      make_invoice: { Args: { p_quote_id: string }; Returns: string }
      money_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      my_company_access: { Args: Record<PropertyKey, never>; Returns: Json }
      own_invoice_for_update: {
        Args: { p_invoice_id: string }
        Returns: {
          amount_paid: number
          balance: number
          bank_account_number: string | null
          bank_sort_code: string | null
          business_address: string | null
          business_email: string | null
          business_name: string | null
          business_phone: string | null
          cancelled_at: string | null
          company_id: string
          created_at: string
          customer_address: string | null
          customer_email: string | null
          customer_name: string
          due_date: string
          id: string
          invoice_number: number | null
          issue_date: string | null
          job_address: string | null
          notes: string | null
          paid_at: string | null
          quote_id: string
          reference: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          subtotal: number
          supply_date: string
          total: number
          updated_at: string
          vat_amount: number
          vat_number: string | null
          vat_rate: number | null
        }
        SetofOptions: {
          from: "*"
          to: "invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_invoice_paid: {
        Args: { p_invoice_id: string; p_paid: boolean }
        Returns: undefined
      }
      take_daily_allowance: {
        Args: { p_key: string; p_limit: number }
        Returns: boolean
      }
      update_invoice_draft: {
        Args: {
          p_customer_address: string
          p_customer_email: string
          p_customer_name: string
          p_due_date: string
          p_invoice_id: string
          p_notes: string
        }
        Returns: undefined
      }
    }
    Enums: {
      admin_role: "super_admin" | "admin" | "support"
      booking_payment_type: "percent" | "fixed"
      invoice_status: "draft" | "sent" | "paid" | "cancelled"
      payment_mode: "completion" | "booking" | "staged" | "account"
      price_item_type: "labour" | "material" | "service" | "uplift"
      price_item_unit: "each" | "hour" | "percent" | "metre" | "day"
      quote_payment_status: "pending" | "paid"
      quote_status: "draft" | "sent" | "viewed" | "accepted" | "declined"
      stripe_connect_status: "not_connected" | "pending" | "active"
      subscription_plan: "free" | "pro" | "business"
      subscription_status:
        | "trialing"
        | "active"
        | "past_due"
        | "canceled"
        | "expired"
      trade_type:
        | "builder"
        | "plumber"
        | "electrician"
        | "plasterer"
        | "painter"
        | "roofer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      admin_role: ["super_admin", "admin", "support"],
      booking_payment_type: ["percent", "fixed"],
      invoice_status: ["draft", "sent", "paid", "cancelled"],
      payment_mode: ["completion", "booking", "staged", "account"],
      price_item_type: ["labour", "material", "service", "uplift"],
      price_item_unit: ["each", "hour", "percent", "metre", "day"],
      quote_payment_status: ["pending", "paid"],
      quote_status: ["draft", "sent", "viewed", "accepted", "declined"],
      stripe_connect_status: ["not_connected", "pending", "active"],
      subscription_plan: ["free", "pro", "business"],
      subscription_status: [
        "trialing",
        "active",
        "past_due",
        "canceled",
        "expired",
      ],
      trade_type: [
        "builder",
        "plumber",
        "electrician",
        "plasterer",
        "painter",
        "roofer",
      ],
    },
  },
} as const
