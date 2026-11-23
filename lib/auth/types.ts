export type UserRole = "super_admin" | "oline_analyst" | "org_admin" | "analyst" | "field" | "viewer";

export type OrgStatus = "pending" | "active" | "suspended";

export type OrgPlan = "pilot" | "standard" | "enterprise";

export type OrgType = "pipeline_contractor" | "oil_company" | "government" | "insurer" | "ngo" | "other";

export type ProfileRow = {
  id: string;
  org_id: string | null;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
};

export type OrganisationRow = {
  id: string;
  name: string;
  slug: string;
  type: OrgType;
  status: OrgStatus;
  plan: OrgPlan;
  km_quota: number;
  country: string;
  created_at: string;
};

export type SessionUser = {
  id: string;
  email: string | null;
};

export type SessionContext = {
  user: SessionUser;
  profile: ProfileRow | null;
  organisation: OrganisationRow | null;
};
