export const ROLES = ["SUPER_ADMIN", "ADMIN", "EMPLOYEE"] as const;
export type UserRole = (typeof ROLES)[number];

export const VERIFICATION_MODES = [
  "WIFI_OR_GPS",
  "WIFI_AND_GPS",
  "WIFI_ONLY",
  "GPS_ONLY",
] as const;
export type VerificationMode = (typeof VERIFICATION_MODES)[number];

export const ATTENDANCE_STATUSES = [
  "ON_TIME",
  "LATE",
  "INCOMPLETE",
  "ON_LEAVE",
  "ABSENT",
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const LEAVE_TYPES = ["ANNUAL", "SICK", "CASUAL", "UNPAID"] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export const LEAVE_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

export const PAYROLL_STATUSES = ["DRAFT", "FINALIZED", "PAID"] as const;
export type PayrollStatus = (typeof PAYROLL_STATUSES)[number];

export const REVIEW_STATUSES = ["DRAFT", "SHARED"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_CRITERIA = [
  { key: "quality", label: "Work Quality" },
  { key: "punctuality", label: "Punctuality & Reliability" },
  { key: "teamwork", label: "Teamwork & Collaboration" },
  { key: "communication", label: "Communication" },
  { key: "initiative", label: "Ownership & Initiative" },
] as const;

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  EMPLOYEE: "Employee",
};

export const VERIFICATION_MODE_LABELS: Record<VerificationMode, string> = {
  WIFI_OR_GPS: "Office Wi-Fi OR GPS Geofence",
  WIFI_AND_GPS: "Office Wi-Fi AND GPS Geofence",
  WIFI_ONLY: "Office Wi-Fi IP Only",
  GPS_ONLY: "GPS Geofence Only",
};

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  ANNUAL: "Annual Leave",
  SICK: "Sick Leave",
  CASUAL: "Casual Leave",
  UNPAID: "Unpaid Leave",
};

export const STATUS_LABELS: Record<string, string> = {
  ON_TIME: "On Time",
  LATE: "Late",
  INCOMPLETE: "Incomplete",
  ON_LEAVE: "On Leave",
  ABSENT: "Absent",
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  DRAFT: "Draft",
  FINALIZED: "Finalized",
  PAID: "Paid",
  SHARED: "Shared",
};
