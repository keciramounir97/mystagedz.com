export type PublicRole = "ADMIN_RH" | "STUDENT" | "ENCADREUR";
export type StoredRole =
  | "super_admin"
  | "admin"
  | "supervisor"
  | "student"
  | "user"
  | "moderator";

const RH_STORED_ROLES: StoredRole[] = ["super_admin", "moderator"];
const ENCADREUR_STORED_ROLES: StoredRole[] = ["admin", "supervisor"];
const STUDENT_STORED_ROLES: StoredRole[] = ["user", "student"];

export function toPublicRole(role?: string): PublicRole {
  if (role === "ADMIN_RH" || role === "STUDENT" || role === "ENCADREUR") {
    return role;
  }

  if (role && RH_STORED_ROLES.includes(role as StoredRole)) {
    return "ADMIN_RH";
  }

  if (role && ENCADREUR_STORED_ROLES.includes(role as StoredRole)) {
    return "ENCADREUR";
  }

  return "STUDENT";
}

export function toStoredRole(role?: string): StoredRole {
  switch (role) {
    case "ADMIN_RH":
      return "super_admin";
    case "ENCADREUR":
      return "admin";
    case "STUDENT":
      return "user";
    case "super_admin":
    case "admin":
    case "supervisor":
    case "student":
    case "user":
    case "moderator":
      return role;
    default:
      return "user";
  }
}

export function isAdminRole(role?: string) {
  return toPublicRole(role) === "ADMIN_RH";
}

export function isEncadreurRole(role?: string) {
  return toPublicRole(role) === "ENCADREUR";
}

export function isStudentRole(role?: string) {
  return toPublicRole(role) === "STUDENT";
}

export function getStoredRolesForPublicRole(role: PublicRole): StoredRole[] {
  switch (role) {
    case "ADMIN_RH":
      return [...RH_STORED_ROLES];
    case "ENCADREUR":
      return [...ENCADREUR_STORED_ROLES];
    default:
      return [...STUDENT_STORED_ROLES];
  }
}
