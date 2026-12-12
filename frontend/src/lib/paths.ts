import type { Role } from "./types";

export const homePath: Record<Role, string> = {
  student: "/student",
  teacher: "/teacher",
  admin: "/admin",
};
