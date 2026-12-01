export type User = { username: string; role: 'admin' | 'lector' };
export type Check = {
  id: string; name: string; expected: string; observed: string;
  matches: boolean; severity: string | null; reason: string | null;
};
export type Evaluation = { rows: Check[]; alerts: { severity: string; reason: string }[]; risk: string; differences: number };
export type Account = {
  id: string; name: string; initials: string; area: string; version: number;
  role_id: number; department_id: number; actual_area: string; actual_title: string;
  enabled: boolean; area_member: boolean; member: boolean; extra: boolean; evaluation: Evaluation;
};
export type Department = { id: number; name: string };
export type Role = { id: number; department_id: number; name: string; department?: Department };
export type DirectoryData = { accounts: Account[]; departments: Department[]; roles: Role[]; user: User | null; setup_required: boolean };
export type AccountRequest = { id: number; username: string; name: string; requested_by: string; reason: string; status: string; decision_note: string; role: Role };
