import { Role } from "../contexts/AuthContext";

export const roleLabels: Record<Role, string> = {
  ADMIN_RH: "Admin RH",
  STUDENT: "Student",
  ENCADREUR: "Encadreur",
};

export const roleHome: Record<Role, string> = {
  ADMIN_RH: "/admin/dashboard",
  STUDENT: "/student/dashboard",
  ENCADREUR: "/encadreur/dashboard",
};
