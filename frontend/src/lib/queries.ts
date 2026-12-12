import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type {
  AdminStats,
  Announcement,
  AttendanceRow,
  AuditEntry,
  CheckInInput,
  CheckInResult,
  ClassSession,
  Course,
  CourseReport,
  Me,
  MyAttendance,
  QrToken,
  Role,
  RosterEntry,
  SessionInput,
  User,
  UserPage,
} from "./types";

export const keys = {
  courses: ["courses"] as const,
  course: (id: string) => ["courses", id] as const,
  roster: (id: string) => ["courses", id, "students"] as const,
  sessions: (courseId: string) => ["courses", courseId, "sessions"] as const,
  report: (courseId: string) => ["courses", courseId, "report"] as const,
  live: ["sessions", "live"] as const,
  session: (id: string) => ["sessions", id] as const,
  sessionRows: (id: string) => ["sessions", id, "attendance"] as const,
  qr: (id: string) => ["sessions", id, "qr"] as const,
  myAttendance: ["me", "attendance"] as const,
  announcements: ["announcements"] as const,
  adminStats: ["admin", "stats"] as const,
  adminUsers: (params: object) => ["admin", "users", params] as const,
  audit: ["admin", "audit"] as const,
};

// ---------- courses ----------

export const useCourses = () => useQuery({ queryKey: keys.courses, queryFn: () => api.get<Course[]>("/courses") });

export const useCourse = (id: string) =>
  useQuery({ queryKey: keys.course(id), queryFn: () => api.get<Course>(`/courses/${id}`) });

export const useRoster = (id: string) =>
  useQuery({ queryKey: keys.roster(id), queryFn: () => api.get<RosterEntry[]>(`/courses/${id}/students`) });

export const useCourseSessions = (id: string) =>
  useQuery({ queryKey: keys.sessions(id), queryFn: () => api.get<ClassSession[]>(`/courses/${id}/sessions`) });

export const useReport = (id: string) =>
  useQuery({ queryKey: keys.report(id), queryFn: () => api.get<CourseReport>(`/courses/${id}/report`) });

export function useCreateCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { code: string; name: string }) => api.post<Course>("/courses", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.courses }),
  });
}

export function useUpdateCourse(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { code: string; name: string }) => api.patch<Course>(`/courses/${id}`, body),
    onSuccess: (c) => {
      qc.setQueryData(keys.course(id), c);
      qc.invalidateQueries({ queryKey: keys.courses, exact: true });
    },
  });
}

export function useDeleteCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/courses/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.courses }),
  });
}

export function useRotateJoinCode(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<Course>(`/courses/${id}/join-code`),
    onSuccess: (c) => qc.setQueryData(keys.course(id), c),
  });
}

export function useRemoveStudent(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (studentId: string) => api.del(`/courses/${courseId}/students/${studentId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.course(courseId) }),
  });
}

export function useJoinCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (join_code: string) => api.post<Course>("/courses/join", { join_code }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.courses });
      qc.invalidateQueries({ queryKey: keys.myAttendance });
      qc.invalidateQueries({ queryKey: keys.live });
    },
  });
}

export function useLeaveCourse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (courseId: string) => api.del(`/courses/${courseId}/enrollment`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.courses });
      qc.invalidateQueries({ queryKey: keys.myAttendance });
    },
  });
}

// ---------- sessions ----------

export const useLiveSessions = (refetchInterval: number | false = 30_000) =>
  useQuery({ queryKey: keys.live, queryFn: () => api.get<ClassSession[]>("/sessions/live"), refetchInterval });

export const useSession = (id: string, refetchInterval: number | false = false) =>
  useQuery({ queryKey: keys.session(id), queryFn: () => api.get<ClassSession>(`/sessions/${id}`), refetchInterval });

export const useSessionRows = (id: string, refetchInterval: number | false = false) =>
  useQuery({
    queryKey: keys.sessionRows(id),
    queryFn: () => api.get<AttendanceRow[]>(`/sessions/${id}/attendance`),
    refetchInterval,
  });

export function useQr(id: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.qr(id),
    queryFn: () => api.get<QrToken>(`/sessions/${id}/qr`),
    enabled,
    // Ask for a fresh code right as the current one rotates.
    refetchInterval: (q) => (q.state.data ? Math.max(1, q.state.data.expires_in) * 1000 + 150 : false),
    refetchIntervalInBackground: true,
    staleTime: 0,
    gcTime: 0,
  });
}

export function useStartSession(courseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SessionInput) => api.post<ClassSession>(`/courses/${courseId}/sessions`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.sessions(courseId) });
      qc.invalidateQueries({ queryKey: keys.live });
    },
  });
}

export function useCloseSession(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<ClassSession>(`/sessions/${id}/close`),
    onSuccess: (s) => {
      qc.setQueryData(keys.session(id), s);
      qc.invalidateQueries({ queryKey: keys.live });
      qc.invalidateQueries({ queryKey: keys.sessions(s.course_id) });
      qc.invalidateQueries({ queryKey: keys.report(s.course_id) });
    },
  });
}

export function useMarkStudent(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ studentId, present }: { studentId: string; present: boolean }) =>
      present
        ? api.put(`/sessions/${sessionId}/attendance/${studentId}`)
        : api.del(`/sessions/${sessionId}/attendance/${studentId}`),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.sessionRows(sessionId) });
      qc.invalidateQueries({ queryKey: keys.session(sessionId) });
    },
  });
}

// ---------- student ----------

export const useMyAttendance = () =>
  useQuery({ queryKey: keys.myAttendance, queryFn: () => api.get<MyAttendance>("/me/attendance") });

export function useCheckIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CheckInInput) => api.post<CheckInResult>("/attendance/check-in", body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.myAttendance });
      qc.invalidateQueries({ queryKey: keys.live });
    },
  });
}

export function useEnrollFace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (descriptor: number[]) => api.put<Me>("/me/face", { descriptor }),
    onSuccess: (me) => qc.setQueryData(["me"], me),
  });
}

// ---------- profile ----------

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { full_name?: string; roll_no?: string | null }) => api.patch<Me>("/me", body),
    onSuccess: (me) => qc.setQueryData(["me"], me),
  });
}

export const useChangePassword = () =>
  useMutation({
    mutationFn: (body: { current_password: string; new_password: string }) => api.post("/me/password", body),
  });

// ---------- announcements ----------

export const useAnnouncements = () =>
  useQuery({ queryKey: keys.announcements, queryFn: () => api.get<Announcement[]>("/announcements") });

export function usePostAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { title: string; body: string; course_id: string | null }) =>
      api.post<Announcement>("/announcements", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.announcements }),
  });
}

export function useDeleteAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/announcements/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.announcements }),
  });
}

// ---------- admin ----------

export const useAdminStats = () =>
  useQuery({ queryKey: keys.adminStats, queryFn: () => api.get<AdminStats>("/admin/stats") });

export function useAdminUsers(params: { q: string; role: Role | ""; offset: number }) {
  const search = new URLSearchParams({ offset: String(params.offset), limit: "25" });
  if (params.q) search.set("q", params.q);
  if (params.role) search.set("role", params.role);
  return useQuery({
    queryKey: keys.adminUsers(params),
    queryFn: () => api.get<UserPage>(`/admin/users?${search}`),
    placeholderData: (prev) => prev,
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; role?: Role; is_active?: boolean }) =>
      api.patch<User>(`/admin/users/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin"] });
    },
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; full_name: string; password: string; role: Role; roll_no: string | null }) =>
      api.post<User>("/admin/users", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin"] }),
  });
}

export function useResetFace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del(`/admin/users/${id}/face`),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.audit }),
  });
}

export const useAudit = () =>
  useQuery({ queryKey: keys.audit, queryFn: () => api.get<AuditEntry[]>("/admin/audit?limit=100") });
