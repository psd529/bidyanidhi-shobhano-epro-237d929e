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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          created_at: string
          historical_cut_off_date: string | null
          historical_mode: boolean
          historical_mode_activated_at: string | null
          historical_mode_activated_by: string | null
          historical_status: string | null
          id: string
          notes: string | null
          opening_cash_in_hand: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          historical_cut_off_date?: string | null
          historical_mode?: boolean
          historical_mode_activated_at?: string | null
          historical_mode_activated_by?: string | null
          historical_status?: string | null
          id?: string
          notes?: string | null
          opening_cash_in_hand?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          historical_cut_off_date?: string | null
          historical_mode?: boolean
          historical_mode_activated_at?: string | null
          historical_mode_activated_by?: string | null
          historical_status?: string | null
          id?: string
          notes?: string | null
          opening_cash_in_hand?: number
          updated_at?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          changes: Json | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          ip_address: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          changes?: Json | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          ip_address?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          changes?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          ip_address?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      capital_contributions: {
        Row: {
          amount: number
          contribution_date: string
          created_at: string
          created_by: string | null
          id: string
          is_historical: boolean
          note: string | null
          owner_name: string
          updated_at: string
        }
        Insert: {
          amount: number
          contribution_date?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_historical?: boolean
          note?: string | null
          owner_name: string
          updated_at?: string
        }
        Update: {
          amount?: number
          contribution_date?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_historical?: boolean
          note?: string | null
          owner_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      chart_of_accounts: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"]
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          updated_at: string
        }
        Insert: {
          account_type: Database["public"]["Enums"]["account_type"]
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          account_type?: Database["public"]["Enums"]["account_type"]
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chart_of_accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      closing_periods: {
        Row: {
          closed_at: string
          closed_by: string | null
          closing_cash: number
          created_at: string
          id: string
          is_locked: boolean
          note: string | null
          opening_cash: number
          period_end: string
          period_start: string
          period_type: string
          total_collection: number
          total_expense: number
          total_income: number
          total_loan_disbursed: number
          updated_at: string
        }
        Insert: {
          closed_at?: string
          closed_by?: string | null
          closing_cash?: number
          created_at?: string
          id?: string
          is_locked?: boolean
          note?: string | null
          opening_cash?: number
          period_end: string
          period_start: string
          period_type: string
          total_collection?: number
          total_expense?: number
          total_income?: number
          total_loan_disbursed?: number
          updated_at?: string
        }
        Update: {
          closed_at?: string
          closed_by?: string | null
          closing_cash?: number
          created_at?: string
          id?: string
          is_locked?: boolean
          note?: string | null
          opening_cash?: number
          period_end?: string
          period_start?: string
          period_type?: string
          total_collection?: number
          total_expense?: number
          total_income?: number
          total_loan_disbursed?: number
          updated_at?: string
        }
        Relationships: []
      }
      dividends: {
        Row: {
          amount: number
          created_at: string
          distributed_date: string | null
          fiscal_year: number
          id: string
          is_paid: boolean
          member_id: string
          remarks: string | null
          updated_at: string
        }
        Insert: {
          amount?: number
          created_at?: string
          distributed_date?: string | null
          fiscal_year: number
          id?: string
          is_paid?: boolean
          member_id: string
          remarks?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          distributed_date?: string | null
          fiscal_year?: number
          id?: string
          is_paid?: boolean
          member_id?: string
          remarks?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dividends_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_entries: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          entry_date: string
          expense_type: Database["public"]["Enums"]["expense_type"]
          id: string
          is_historical: boolean
          paid_to: string | null
          remarks: string | null
          updated_at: string
          voucher_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          entry_date?: string
          expense_type: Database["public"]["Enums"]["expense_type"]
          id?: string
          is_historical?: boolean
          paid_to?: string | null
          remarks?: string | null
          updated_at?: string
          voucher_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          entry_date?: string
          expense_type?: Database["public"]["Enums"]["expense_type"]
          id?: string
          is_historical?: boolean
          paid_to?: string | null
          remarks?: string | null
          updated_at?: string
          voucher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_entries_voucher_id_fkey"
            columns: ["voucher_id"]
            isOneToOne: false
            referencedRelation: "vouchers"
            referencedColumns: ["id"]
          },
        ]
      }
      external_loan_installments: {
        Row: {
          created_at: string
          due_date: string
          external_loan_id: string
          id: string
          installment_no: number
          interest_due: number
          is_paid: boolean
          paid_amount: number
          paid_date: string | null
          principal_due: number
          total_due: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          due_date: string
          external_loan_id: string
          id?: string
          installment_no: number
          interest_due?: number
          is_paid?: boolean
          paid_amount?: number
          paid_date?: string | null
          principal_due?: number
          total_due?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          due_date?: string
          external_loan_id?: string
          id?: string
          installment_no?: number
          interest_due?: number
          is_paid?: boolean
          paid_amount?: number
          paid_date?: string | null
          principal_due?: number
          total_due?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_loan_installments_external_loan_id_fkey"
            columns: ["external_loan_id"]
            isOneToOne: false
            referencedRelation: "external_loans"
            referencedColumns: ["id"]
          },
        ]
      }
      external_loans: {
        Row: {
          created_at: string
          created_by: string | null
          disburse_date: string
          first_installment_date: string
          frequency: Database["public"]["Enums"]["loan_frequency"]
          id: string
          interest_rate: number
          is_historical: boolean
          note: string | null
          principal: number
          source_name: string
          source_type: string
          status: string
          total_installments: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          disburse_date?: string
          first_installment_date?: string
          frequency?: Database["public"]["Enums"]["loan_frequency"]
          id?: string
          interest_rate?: number
          is_historical?: boolean
          note?: string | null
          principal: number
          source_name: string
          source_type: string
          status?: string
          total_installments?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          disburse_date?: string
          first_installment_date?: string
          frequency?: Database["public"]["Enums"]["loan_frequency"]
          id?: string
          interest_rate?: number
          is_historical?: boolean
          note?: string | null
          principal?: number
          source_name?: string
          source_type?: string
          status?: string
          total_installments?: number
          updated_at?: string
        }
        Relationships: []
      }
      historical_mode_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          affected_counts: Json
          created_at: string
          id: string
          reason: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          affected_counts?: Json
          created_at?: string
          id?: string
          reason?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          affected_counts?: Json
          created_at?: string
          id?: string
          reason?: string | null
        }
        Relationships: []
      }
      income_entries: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          entry_date: string
          id: string
          income_type: Database["public"]["Enums"]["income_type"]
          is_historical: boolean
          loan_id: string | null
          member_id: string | null
          remarks: string | null
          updated_at: string
          voucher_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          income_type: Database["public"]["Enums"]["income_type"]
          is_historical?: boolean
          loan_id?: string | null
          member_id?: string | null
          remarks?: string | null
          updated_at?: string
          voucher_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          entry_date?: string
          id?: string
          income_type?: Database["public"]["Enums"]["income_type"]
          is_historical?: boolean
          loan_id?: string | null
          member_id?: string | null
          remarks?: string | null
          updated_at?: string
          voucher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "income_entries_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "income_entries_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "income_entries_voucher_id_fkey"
            columns: ["voucher_id"]
            isOneToOne: false
            referencedRelation: "vouchers"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_installments: {
        Row: {
          created_at: string
          due_date: string
          id: string
          installment_no: number
          insurance_due: number
          is_historical: boolean
          is_paid: boolean
          loan_id: string
          paid_amount: number
          paid_date: string | null
          principal_due: number
          profit_due: number
          total_due: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          due_date: string
          id?: string
          installment_no: number
          insurance_due?: number
          is_historical?: boolean
          is_paid?: boolean
          loan_id: string
          paid_amount?: number
          paid_date?: string | null
          principal_due?: number
          profit_due?: number
          total_due?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          due_date?: string
          id?: string
          installment_no?: number
          insurance_due?: number
          is_historical?: boolean
          is_paid?: boolean
          loan_id?: string
          paid_amount?: number
          paid_date?: string | null
          principal_due?: number
          profit_due?: number
          total_due?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_installments_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      loans: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          disburse_date: string | null
          first_installment_date: string | null
          frequency: Database["public"]["Enums"]["loan_frequency"]
          guarantor_name: string | null
          guarantor_phone: string | null
          id: string
          installment_amount: number
          insurance_rate: number
          is_historical: boolean
          loan_no: string
          loan_sequence: number
          member_id: string
          principal: number
          profit_rate: number
          purpose: string | null
          status: Database["public"]["Enums"]["loan_status"]
          term_months: number
          total_installments: number
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          disburse_date?: string | null
          first_installment_date?: string | null
          frequency?: Database["public"]["Enums"]["loan_frequency"]
          guarantor_name?: string | null
          guarantor_phone?: string | null
          id?: string
          installment_amount?: number
          insurance_rate?: number
          is_historical?: boolean
          loan_no: string
          loan_sequence?: number
          member_id: string
          principal: number
          profit_rate?: number
          purpose?: string | null
          status?: Database["public"]["Enums"]["loan_status"]
          term_months: number
          total_installments?: number
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          disburse_date?: string | null
          first_installment_date?: string | null
          frequency?: Database["public"]["Enums"]["loan_frequency"]
          guarantor_name?: string | null
          guarantor_phone?: string | null
          id?: string
          installment_amount?: number
          insurance_rate?: number
          is_historical?: boolean
          loan_no?: string
          loan_sequence?: number
          member_id?: string
          principal?: number
          profit_rate?: number
          purpose?: string | null
          status?: Database["public"]["Enums"]["loan_status"]
          term_months?: number
          total_installments?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loans_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      manager_permissions: {
        Row: {
          can_delete: boolean
          can_edit: boolean
          can_view: boolean
          created_at: string
          granted_by: string | null
          id: string
          module: string
          updated_at: string
          user_id: string
        }
        Insert: {
          can_delete?: boolean
          can_edit?: boolean
          can_view?: boolean
          created_at?: string
          granted_by?: string | null
          id?: string
          module: string
          updated_at?: string
          user_id: string
        }
        Update: {
          can_delete?: boolean
          can_edit?: boolean
          can_view?: boolean
          created_at?: string
          granted_by?: string | null
          id?: string
          module?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      member_opening_balances: {
        Row: {
          as_of_date: string
          created_at: string
          created_by: string | null
          dps_opening: number
          dps_withdrawal: number
          fdr_opening: number
          fdr_profit_amount: number
          fdr_profit_count: number
          fdr_withdrawal: number
          id: string
          installment_amount: number
          installment_type: string
          installments_paid_count: number
          is_historical: boolean
          loan_interest_opening: number
          loan_outstanding: number
          loan_paid_total: number
          loan_principal_opening: number
          loan_profit_total: number
          loan_serial: number
          loan_total_payable: number
          member_id: string
          note: string | null
          savings_opening: number
          savings_withdrawal: number
          status: string | null
          total_installments: number
          updated_at: string
          withdrawal_total: number
        }
        Insert: {
          as_of_date: string
          created_at?: string
          created_by?: string | null
          dps_opening?: number
          dps_withdrawal?: number
          fdr_opening?: number
          fdr_profit_amount?: number
          fdr_profit_count?: number
          fdr_withdrawal?: number
          id?: string
          installment_amount?: number
          installment_type?: string
          installments_paid_count?: number
          is_historical?: boolean
          loan_interest_opening?: number
          loan_outstanding?: number
          loan_paid_total?: number
          loan_principal_opening?: number
          loan_profit_total?: number
          loan_serial?: number
          loan_total_payable?: number
          member_id: string
          note?: string | null
          savings_opening?: number
          savings_withdrawal?: number
          status?: string | null
          total_installments?: number
          updated_at?: string
          withdrawal_total?: number
        }
        Update: {
          as_of_date?: string
          created_at?: string
          created_by?: string | null
          dps_opening?: number
          dps_withdrawal?: number
          fdr_opening?: number
          fdr_profit_amount?: number
          fdr_profit_count?: number
          fdr_withdrawal?: number
          id?: string
          installment_amount?: number
          installment_type?: string
          installments_paid_count?: number
          is_historical?: boolean
          loan_interest_opening?: number
          loan_outstanding?: number
          loan_paid_total?: number
          loan_principal_opening?: number
          loan_profit_total?: number
          loan_serial?: number
          loan_total_payable?: number
          member_id?: string
          note?: string | null
          savings_opening?: number
          savings_withdrawal?: number
          status?: string | null
          total_installments?: number
          updated_at?: string
          withdrawal_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "member_opening_balances_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          address: string | null
          created_at: string
          created_by: string | null
          date_of_birth: string | null
          email: string | null
          father_name: string | null
          full_name: string
          gender: string | null
          id: string
          is_historical: boolean
          join_date: string
          member_no: string
          mother_name: string | null
          nid: string | null
          nominee_name: string | null
          nominee_phone: string | null
          nominee_relation: string | null
          notes: string | null
          occupation: string | null
          phone: string | null
          photo_url: string | null
          spouse_name: string | null
          status: Database["public"]["Enums"]["member_status"]
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          email?: string | null
          father_name?: string | null
          full_name: string
          gender?: string | null
          id?: string
          is_historical?: boolean
          join_date?: string
          member_no: string
          mother_name?: string | null
          nid?: string | null
          nominee_name?: string | null
          nominee_phone?: string | null
          nominee_relation?: string | null
          notes?: string | null
          occupation?: string | null
          phone?: string | null
          photo_url?: string | null
          spouse_name?: string | null
          status?: Database["public"]["Enums"]["member_status"]
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          date_of_birth?: string | null
          email?: string | null
          father_name?: string | null
          full_name?: string
          gender?: string | null
          id?: string
          is_historical?: boolean
          join_date?: string
          member_no?: string
          mother_name?: string | null
          nid?: string | null
          nominee_name?: string | null
          nominee_phone?: string | null
          nominee_relation?: string | null
          notes?: string | null
          occupation?: string | null
          phone?: string | null
          photo_url?: string | null
          spouse_name?: string | null
          status?: Database["public"]["Enums"]["member_status"]
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          designation: string | null
          full_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          designation?: string | null
          full_name: string
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          designation?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      savings_accounts: {
        Row: {
          account_no: string
          balance: number
          created_at: string
          id: string
          interest_rate: number
          is_active: boolean
          is_historical: boolean
          maturity_date: string | null
          member_id: string
          monthly_installment: number | null
          opened_date: string
          principal: number | null
          product_type: Database["public"]["Enums"]["savings_product_type"]
          tenure_months: number | null
          updated_at: string
        }
        Insert: {
          account_no: string
          balance?: number
          created_at?: string
          id?: string
          interest_rate?: number
          is_active?: boolean
          is_historical?: boolean
          maturity_date?: string | null
          member_id: string
          monthly_installment?: number | null
          opened_date?: string
          principal?: number | null
          product_type?: Database["public"]["Enums"]["savings_product_type"]
          tenure_months?: number | null
          updated_at?: string
        }
        Update: {
          account_no?: string
          balance?: number
          created_at?: string
          id?: string
          interest_rate?: number
          is_active?: boolean
          is_historical?: boolean
          maturity_date?: string | null
          member_id?: string
          monthly_installment?: number | null
          opened_date?: string
          principal?: number | null
          product_type?: Database["public"]["Enums"]["savings_product_type"]
          tenure_months?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "savings_accounts_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
        ]
      }
      savings_transactions: {
        Row: {
          account_id: string
          amount: number
          balance_after: number
          created_at: string
          created_by: string | null
          id: string
          is_historical: boolean
          reference: string | null
          remarks: string | null
          txn_date: string
          txn_type: Database["public"]["Enums"]["savings_txn_type"]
          updated_at: string
        }
        Insert: {
          account_id: string
          amount: number
          balance_after?: number
          created_at?: string
          created_by?: string | null
          id?: string
          is_historical?: boolean
          reference?: string | null
          remarks?: string | null
          txn_date?: string
          txn_type: Database["public"]["Enums"]["savings_txn_type"]
          updated_at?: string
        }
        Update: {
          account_id?: string
          amount?: number
          balance_after?: number
          created_at?: string
          created_by?: string | null
          id?: string
          is_historical?: boolean
          reference?: string | null
          remarks?: string | null
          txn_date?: string
          txn_type?: Database["public"]["Enums"]["savings_txn_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "savings_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "savings_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      voucher_entries: {
        Row: {
          account_id: string
          created_at: string
          credit: number
          debit: number
          id: string
          narration: string | null
          voucher_id: string
        }
        Insert: {
          account_id: string
          created_at?: string
          credit?: number
          debit?: number
          id?: string
          narration?: string | null
          voucher_id: string
        }
        Update: {
          account_id?: string
          created_at?: string
          credit?: number
          debit?: number
          id?: string
          narration?: string | null
          voucher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voucher_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "chart_of_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voucher_entries_voucher_id_fkey"
            columns: ["voucher_id"]
            isOneToOne: false
            referencedRelation: "vouchers"
            referencedColumns: ["id"]
          },
        ]
      }
      vouchers: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_historical: boolean
          narration: string | null
          reference: string | null
          total_amount: number
          updated_at: string
          voucher_date: string
          voucher_no: string
          voucher_type: Database["public"]["Enums"]["voucher_type"]
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_historical?: boolean
          narration?: string | null
          reference?: string | null
          total_amount?: number
          updated_at?: string
          voucher_date?: string
          voucher_no: string
          voucher_type: Database["public"]["Enums"]["voucher_type"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_historical?: boolean
          narration?: string | null
          reference?: string | null
          total_amount?: number
          updated_at?: string
          voucher_date?: string
          voucher_no?: string
          voucher_type?: Database["public"]["Enums"]["voucher_type"]
        }
        Relationships: []
      }
    }
    Views: {
      admin_historical_mode_control: {
        Row: {
          historical_cut_off_date: string | null
          historical_mode: boolean | null
          historical_mode_activated_at: string | null
          historical_mode_activated_by: string | null
          historical_status: string | null
          id: string | null
          notes: string | null
        }
        Insert: {
          historical_cut_off_date?: string | null
          historical_mode?: boolean | null
          historical_mode_activated_at?: string | null
          historical_mode_activated_by?: string | null
          historical_status?: string | null
          id?: string | null
          notes?: string | null
        }
        Update: {
          historical_cut_off_date?: string | null
          historical_mode?: boolean | null
          historical_mode_activated_at?: string | null
          historical_mode_activated_by?: string | null
          historical_status?: string | null
          id?: string | null
          notes?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      activate_historical_opening: { Args: { actor_id: string }; Returns: Json }
      has_permission: {
        Args: { _action: string; _module: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_date_locked: { Args: { _d: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      ping_historical_mode: { Args: never; Returns: Json }
      save_member_opening: {
        Args: {
          p_actor_id?: string
          p_as_of_date: string
          p_dps_opening?: number
          p_dps_withdrawal?: number
          p_fdr_opening?: number
          p_fdr_profit_amount?: number
          p_fdr_profit_count?: number
          p_fdr_withdrawal?: number
          p_installment_amount?: number
          p_installment_type?: string
          p_installments_paid_count?: number
          p_loan_interest_opening?: number
          p_loan_outstanding?: number
          p_loan_paid_total?: number
          p_loan_principal_opening?: number
          p_loan_profit_total?: number
          p_loan_serial?: number
          p_member_id: string
          p_note?: string
          p_savings_opening?: number
          p_savings_withdrawal?: number
          p_total_installments?: number
        }
        Returns: Json
      }
      set_historical_mode: {
        Args: {
          p_actor_id: string
          p_cut_off_date?: string
          p_enabled: boolean
          p_notes?: string
        }
        Returns: Json
      }
    }
    Enums: {
      account_type: "asset" | "liability" | "equity" | "income" | "expense"
      app_role: "admin" | "manager" | "cashier"
      expense_type:
        | "office_rent"
        | "staff_salary"
        | "meeting"
        | "audit_fee"
        | "stationery"
        | "other"
        | "interest_expense"
        | "savings_interest"
        | "dps_interest"
        | "fdr_interest"
      income_type:
        | "admission_fee"
        | "insurance"
        | "late_fee"
        | "other"
        | "loan_profit"
        | "loan_interest"
      loan_frequency: "daily" | "weekly" | "monthly"
      loan_status:
        | "pending"
        | "approved"
        | "active"
        | "closed"
        | "defaulted"
        | "rejected"
      member_status: "active" | "inactive" | "suspended" | "closed"
      savings_product_type: "savings" | "dps" | "fdr"
      savings_txn_type: "deposit" | "withdrawal" | "interest" | "adjustment"
      voucher_type: "receipt" | "payment" | "journal" | "contra"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      account_type: ["asset", "liability", "equity", "income", "expense"],
      app_role: ["admin", "manager", "cashier"],
      expense_type: [
        "office_rent",
        "staff_salary",
        "meeting",
        "audit_fee",
        "stationery",
        "other",
        "interest_expense",
        "savings_interest",
        "dps_interest",
        "fdr_interest",
      ],
      income_type: [
        "admission_fee",
        "insurance",
        "late_fee",
        "other",
        "loan_profit",
        "loan_interest",
      ],
      loan_frequency: ["daily", "weekly", "monthly"],
      loan_status: [
        "pending",
        "approved",
        "active",
        "closed",
        "defaulted",
        "rejected",
      ],
      member_status: ["active", "inactive", "suspended", "closed"],
      savings_product_type: ["savings", "dps", "fdr"],
      savings_txn_type: ["deposit", "withdrawal", "interest", "adjustment"],
      voucher_type: ["receipt", "payment", "journal", "contra"],
    },
  },
} as const
