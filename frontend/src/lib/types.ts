// Shapes returned by the PresenSync API. Kept in sync with backend/app/schemas.py.

export type Role = "student" | "teacher" | "admin";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  roll_no: string | null;
  is_active: boolean;
  created_at: string;
  has_face: boolean;
}

export type Me = User;

export interface Tokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  teacher_id: string;
  teacher_name: string;
  created_at: string;
  student_count: number;
  join_code: string | null;
}

export interface RosterEntry {
  student: User;
  enrolled_at: string;
}

export interface ClassSession {
  id: string;
  course_id: string;
  course_code: string;
  course_name: string;
  title: string;
  starts_at: string;
  ends_at: string;
  is_live: boolean;
  latitude: number | null;
  longitude: number | null;
  radius_m: number;
  require_face: boolean;
  present_count: number;
  enrolled_count: number;
}

export interface SessionInput {
  title: string;
  duration_minutes: number;
  latitude?: number | null;
  longitude?: number | null;
  radius_m?: number | null;
  require_face: boolean;
}

export interface QrToken {
  token: string;
  expires_in: number;
  rotation_seconds: number;
}

export interface AttendanceRow {
  student: User;
  present: boolean;
  method: "qr" | "manual" | null;
  marked_at: string | null;
  distance_m: number | null;
  face_distance: number | null;
}

export interface CheckInInput {
  token: string;
  latitude?: number;
  longitude?: number;
  accuracy_m?: number;
  face_descriptor?: number[];
}

export interface CheckInResult {
  session_id: string;
  course_code: string;
  course_name: string;
  session_title: string;
  marked_at: string;
  distance_m: number | null;
}

export interface CourseReport {
  course_id: string;
  total_sessions: number;
  average_percent: number;
  rows: { student: User; attended: number; total: number; percent: number; attended_session_ids: string[] }[];
  sessions: ClassSession[];
}

export interface MyAttendance {
  courses: {
    course_id: string;
    course_code: string;
    course_name: string;
    attended: number;
    total: number;
    percent: number;
  }[];
  recent: {
    session_id: string;
    course_code: string;
    session_title: string;
    starts_at: string;
    present: boolean;
    marked_at: string | null;
  }[];
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  course_id: string | null;
  course_code: string | null;
  author_id: string | null;
  author_name: string | null;
  created_at: string;
}

export interface AdminStats {
  students: number;
  teachers: number;
  admins: number;
  courses: number;
  sessions_last_7_days: number;
  checkins_last_7_days: number;
}

export interface AuditEntry {
  id: string;
  actor_name: string | null;
  action: string;
  target: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface UserPage {
  items: User[];
  total: number;
}
