/** Demo-request pipeline used by the staff kanban, in board order. */
export const DEMO_STATUSES = ["new", "contacted", "meeting", "pilot", "won", "lost"] as const;

export type DemoStatus = (typeof DEMO_STATUSES)[number];

export const DEMO_STATUS_LABELS: Record<DemoStatus, string> = {
  new: "New",
  contacted: "Contacted",
  meeting: "Meeting",
  pilot: "Pilot",
  won: "Won",
  lost: "Lost",
};

/** Board columns: closed deals are parked at the end rather than shown as stages. */
export const DEMO_BOARD_COLUMNS: DemoStatus[] = ["new", "contacted", "meeting", "pilot", "won", "lost"];

export const PLAN_LABELS: Record<string, string> = {
  pilot: "Pilot",
  standard: "Standard",
  enterprise: "Enterprise",
};

export const ORG_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  active: "Active",
  suspended: "Suspended",
};

export const ORG_TYPE_LABELS: Record<string, string> = {
  pipeline_contractor: "Pipeline contractor",
  oil_company: "Oil company",
  government: "Government",
  insurer: "Insurer",
  ngo: "NGO",
  other: "Other",
};

export const REVIEW_QUEUE_LIMIT = 20;
export const AUDIT_LOG_LIMIT = 100;
