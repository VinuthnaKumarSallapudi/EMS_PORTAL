export type UserRole = "admin" | "employee";
export type ProjectStatus = "ongoing" | "completed";
export type NotificationType = "message" | "project_assignment" | "announcement" | "system";
export type LeaveStatus = "pending" | "approved" | "rejected";
export type LeaveType = "personal" | "emergency" | "trip" | "medical" | "other";

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface MessageResponse {
  detail: string;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  team_id: string | null;
}

export interface DirectoryUser extends SessionUser {
  is_active: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmployeeListResponse {
  items: DirectoryUser[];
  total: number;
  skip: number;
  limit: number;
}

export interface EmployeeCreatePayload {
  name: string;
  email: string;
  role?: "employee";
  team_id?: string | null;
}

export interface EmployeeUpdatePayload {
  name?: string;
  email?: string;
  team_id?: string | null;
  is_active?: boolean;
}

export interface EmployeeCreateResponse {
  employee: DirectoryUser;
  generated_password: string;
}

export interface Team {
  id: string;
  name: string;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

export interface TeamListResponse {
  items: Team[];
  total: number;
  skip: number;
  limit: number;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  team_id: string | null;
  progress: number;
  status: ProjectStatus;
  created_by: string | null;
  member_ids: string[];
  members: Array<{
    id: string;
    name: string;
    email: string;
    team_id: string | null;
  }>;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjectListResponse {
  items: Project[];
  total: number;
  skip: number;
  limit: number;
}

export interface ProjectPayload {
  name: string;
  description?: string | null;
  team_id?: string | null;
  member_ids?: string[];
  progress?: number;
  status?: ProjectStatus;
}

export interface AttendanceRecord {
  id: string;
  employee_id: string;
  check_in: string;
  check_out: string | null;
  total_hours: number | null;
  work_summary: string | null;
  completed: boolean | null;
  incomplete_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceListResponse {
  items: AttendanceRecord[];
}

export interface AttendanceAdminRecord extends AttendanceRecord {
  employee_name: string;
  employee_email: string;
}

export interface AttendanceAdminListResponse {
  items: AttendanceAdminRecord[];
}

export interface LeaveRequest {
  id: string;
  employee_id: string;
  start_date: string;
  end_date: string;
  planning_month: string | null;
  leave_type: LeaveType;
  reason: string;
  status: LeaveStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeaveAdminRequest extends LeaveRequest {
  employee_name: string;
  employee_email: string;
}

export interface LeaveListResponse {
  items: LeaveRequest[];
}

export interface LeaveAdminListResponse {
  items: LeaveAdminRequest[];
}

export interface LeavePlanningSheetDayInput {
  date: string;
  leave_type: LeaveType;
  reason: string;
}

export interface LeavePlanningSheetResponse {
  window_open: boolean;
  window_start: string;
  window_end: string;
  target_month: string;
  target_month_label: string;
  days_in_target_month: number;
  items: LeaveRequest[];
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  created_by: string;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

export interface AnnouncementListResponse {
  items: Announcement[];
  total: number;
  skip: number;
  limit: number;
}

export interface Notification {
  id: string;
  user_id: string;
  message: string;
  type: NotificationType;
  is_read: boolean;
  related_message_id: string | null;
  related_project_id: string | null;
  related_announcement_id: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  items: Notification[];
  total: number;
  skip: number;
  limit: number;
}

export interface ApiMessage {
  id: string;
  sender_id: string;
  receiver_id: string | null;
  project_id: string | null;
  message: string;
  created_at: string;
}

export interface MessageListResponse {
  items: ApiMessage[];
  total: number;
  skip: number;
  limit: number;
}

export interface SendMessagePayload {
  receiver_id?: string | null;
  project_id?: string | null;
  message: string;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const USER_STORAGE_KEY = "emp-portal-user";
const TOKEN_STORAGE_KEY = "emp-portal-tokens";

function getRequiredEnv(name: "VITE_API_BASE_URL" | "VITE_WS_BASE_URL"): string {
  const value = import.meta.env[name];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${name} is required in .env`);
  }
  return value.trim();
}

const API_BASE_URL = getRequiredEnv("VITE_API_BASE_URL").replace(/\/$/, "");
const WS_BASE_URL = getRequiredEnv("VITE_WS_BASE_URL").replace(/\/$/, "");

function readStorage<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStorage<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

function removeStorage(key: string) {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(key);
}

function getErrorMessage(detail: unknown): string {
  if (typeof detail === "string" && detail) return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => (typeof item === "object" && item && "msg" in item ? String(item.msg) : String(item)))
      .join(", ");
  }
  if (detail && typeof detail === "object" && "detail" in detail) {
    return getErrorMessage((detail as { detail: unknown }).detail);
  }
  return "Request failed";
}

async function parseResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json") ? await response.json().catch(() => null) : await response.text().catch(() => null);

  if (!response.ok) {
    throw new ApiError(getErrorMessage(body), response.status);
  }

  return body as T;
}

async function refreshAccessToken(refreshToken: string): Promise<TokenPair> {
  const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  return parseResponse<TokenPair>(response);
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  options: { auth?: boolean; retry?: boolean } = {},
): Promise<T> {
  const { auth = true, retry = true } = options;
  const headers = new Headers(init.headers);

  if (!headers.has("Content-Type") && init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (auth) {
    const tokens = getStoredTokens();
    if (tokens?.access_token) {
      headers.set("Authorization", `Bearer ${tokens.access_token}`);
    }
  }

  let response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });

  if (auth && retry && response.status === 401) {
    const tokens = getStoredTokens();
    if (tokens?.refresh_token) {
      try {
        const nextTokens = await refreshAccessToken(tokens.refresh_token);
        storeTokens(nextTokens);
        headers.set("Authorization", `Bearer ${nextTokens.access_token}`);
        response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
      } catch {
        clearStoredAuth();
      }
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return parseResponse<T>(response);
}

export function getStoredTokens(): TokenPair | null {
  return readStorage<TokenPair>(TOKEN_STORAGE_KEY);
}

export function storeTokens(tokens: TokenPair) {
  writeStorage(TOKEN_STORAGE_KEY, tokens);
}

export function getStoredSessionUser(): SessionUser | null {
  return readStorage<SessionUser>(USER_STORAGE_KEY);
}

export function storeSessionUser(user: SessionUser) {
  writeStorage(USER_STORAGE_KEY, user);
}

export function clearStoredAuth() {
  removeStorage(TOKEN_STORAGE_KEY);
  removeStorage(USER_STORAGE_KEY);
}

export function getAvatarLabel(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function getTeamName(teamId: string | null, teams: Team[]): string {
  if (!teamId) return "Unassigned";
  return teams.find((team) => team.id === teamId)?.name ?? "Unknown team";
}

export function getStatusLabel(status: ProjectStatus): string {
  return status === "ongoing" ? "Ongoing" : "Completed";
}

export function buildWebSocketUrl(accessToken: string): string {
  return `${WS_BASE_URL}/ws/chat?token=${encodeURIComponent(accessToken)}`;
}

function buildQuery(params: Record<string, string | number | undefined | null>) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.set(key, String(value));
    }
  });
  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

export const api = {
  login(email: string, password: string) {
    return request<TokenPair>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }, { auth: false, retry: false });
  },

  getMe() {
    return request<SessionUser>("/auth/me");
  },

  forgotPassword(email: string) {
    return request<MessageResponse>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }, { auth: false, retry: false });
  },

  changePassword(newPassword: string, confirmPassword: string) {
    return request<MessageResponse>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify({
        new_password: newPassword,
        confirm_password: confirmPassword,
      }),
    });
  },

  listDirectory() {
    return request<DirectoryUser[]>("/employees/directory");
  },

  listEmployees(search?: string) {
    return request<EmployeeListResponse>(`/employees${buildQuery({ search, skip: 0, limit: 100 })}`);
  },

  createEmployee(payload: EmployeeCreatePayload) {
    return request<EmployeeCreateResponse>("/employees", {
      method: "POST",
      body: JSON.stringify({ role: "employee", ...payload }),
    });
  },

  updateEmployee(employeeId: string, payload: EmployeeUpdatePayload) {
    return request<DirectoryUser>(`/employees/${employeeId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteEmployee(employeeId: string) {
    return request<DirectoryUser>(`/employees/${employeeId}`, { method: "DELETE" });
  },

  listTeams() {
    return request<TeamListResponse>("/teams?skip=0&limit=100");
  },

  createTeam(name: string) {
    return request<Team>("/teams", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
  },

  assignEmployeesToTeam(teamId: string, employeeIds: string[]) {
    return request<Team>(`/teams/${teamId}/assign-employees`, {
      method: "POST",
      body: JSON.stringify({ employee_ids: employeeIds }),
    });
  },

  listProjects() {
    return request<ProjectListResponse>("/projects?skip=0&limit=100");
  },

  createProject(payload: ProjectPayload) {
    return request<Project>("/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateProject(projectId: string, payload: Partial<ProjectPayload>) {
    return request<Project>(`/projects/${projectId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  getMyAttendance() {
    return request<AttendanceListResponse>("/attendance/me");
  },

  getAdminAttendance() {
    return request<AttendanceAdminListResponse>("/attendance/admin");
  },

  checkIn(workSummary: string) {
    return request<AttendanceRecord>("/attendance/check-in", {
      method: "POST",
      body: JSON.stringify({ work_summary: workSummary }),
    });
  },

  checkOut(completed: boolean, incompleteReason?: string) {
    return request<AttendanceRecord>("/attendance/check-out", {
      method: "POST",
      body: JSON.stringify({
        completed,
        incomplete_reason: completed ? null : incompleteReason ?? null,
      }),
    });
  },

  createLeave(payload: { start_date: string; end_date: string; leave_type: LeaveType; reason: string }) {
    return request<LeaveRequest>("/leaves", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  listMyLeaves() {
    return request<LeaveListResponse>("/leaves/me");
  },

  getLeavePlanningSheet() {
    return request<LeavePlanningSheetResponse>("/leaves/planning-sheet");
  },

  submitLeavePlanningSheet(days: LeavePlanningSheetDayInput[]) {
    return request<LeavePlanningSheetResponse>("/leaves/planning-sheet", {
      method: "POST",
      body: JSON.stringify({ days }),
    });
  },

  listLeaves() {
    return request<LeaveAdminListResponse>("/leaves");
  },

  approveLeave(leaveId: string, reviewComment?: string) {
    return request<LeaveRequest>(`/leaves/${leaveId}/approve`, {
      method: "POST",
      body: JSON.stringify({ review_comment: reviewComment ?? null }),
    });
  },

  rejectLeave(leaveId: string, reviewComment?: string) {
    return request<LeaveRequest>(`/leaves/${leaveId}/reject`, {
      method: "POST",
      body: JSON.stringify({ review_comment: reviewComment ?? null }),
    });
  },

  listAnnouncements() {
    return request<AnnouncementListResponse>("/announcements?skip=0&limit=100");
  },

  createAnnouncement(title: string, message: string) {
    return request<Announcement>("/announcements", {
      method: "POST",
      body: JSON.stringify({ title, message }),
    });
  },

  listNotifications() {
    return request<NotificationListResponse>("/notifications?skip=0&limit=10");
  },

  markNotificationRead(notificationId: string) {
    return request<Notification>(`/notifications/${notificationId}/read`, { method: "POST" });
  },

  markAllNotificationsRead() {
    return request<{ updated: number }>("/notifications/read-all", { method: "POST" });
  },

  listMessages(params: { otherUserId?: string; projectId?: string }) {
    return request<MessageListResponse>(`/messages${buildQuery({ other_user_id: params.otherUserId, project_id: params.projectId, skip: 0, limit: 100 })}`);
  },

  sendMessage(payload: SendMessagePayload) {
    return request<ApiMessage>("/messages", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};
