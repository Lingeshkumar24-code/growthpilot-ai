export const STAGES = ["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

export type PipelineCard = {
  id: string;
  name: string;
  company: string | null;
  score: number | null;
  classification: string | null;
  updated_at: string;
};

export type PipelineStage = { stage: Stage; count: number; leads: PipelineCard[] };
export type Pipeline = { stages: PipelineStage[]; total: number };

export type Lead = {
  id: string;
  name: string;
  email: string | null;
  company: string | null;
  source: string | null;
  stage: Stage;
  notes: string | null;
  profile_fit: number | null;
  engagement: number | null;
  purchase_intent: number | null;
  budget_suitability: number | null;
  recent_activity: number | null;
  score: number | null;
  classification: string | null;
  created_at: string;
  updated_at: string;
};

export type Activity = {
  id: string;
  type: string;
  body: string | null;
  from_stage: string | null;
  to_stage: string | null;
  actor_id: string | null;
  created_at: string;
};

export type Task = {
  id: string;
  title: string;
  due_at: string | null;
  lead_id: string | null;
  assignee_id: string | null;
  completed_at: string | null;
  status: "open" | "overdue" | "completed";
};

export type Reminders = { overdue: Task[]; due_soon: Task[]; window_hours: number };

import type { FactorKey } from "@/lib/leadForm";

export const ROLES = ["owner", "admin", "marketing_manager", "sales_rep", "analyst"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  marketing_manager: "Marketing manager",
  sales_rep: "Sales rep",
  analyst: "Analyst",
};

export type Member = {
  membership_id: string;
  user_id: string;
  name: string;
  email: string;
  role: Role;
};

export type Invitation = {
  id: string;
  email: string;
  role: Role;
  expires_at: string;
};

export type CreatedInvitation = Invitation & { token: string };

export type ScoreExplanation = {
  score: number | null;
  classification: string | null;
  method: string;
  factors: Record<FactorKey, number | null>;
  contributions: Partial<Record<FactorKey, number>>;
  missing_factors: string[];
  positive_signals: string[];
  negative_signals: string[];
  calibrated_probability: null;
};

export type ContentVersion = { version: number; source: string; body: string; created_at: string };
