"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toPublicRole = toPublicRole;
exports.toStoredRole = toStoredRole;
exports.isAdminRole = isAdminRole;
exports.isEncadreurRole = isEncadreurRole;
exports.isStudentRole = isStudentRole;
exports.getStoredRolesForPublicRole = getStoredRolesForPublicRole;
const RH_STORED_ROLES = ["super_admin", "moderator"];
const ENCADREUR_STORED_ROLES = ["admin", "supervisor"];
const STUDENT_STORED_ROLES = ["user", "student"];
function toPublicRole(role) {
    if (role === "ADMIN_RH" || role === "STUDENT" || role === "ENCADREUR") {
        return role;
    }
    if (role && RH_STORED_ROLES.includes(role)) {
        return "ADMIN_RH";
    }
    if (role && ENCADREUR_STORED_ROLES.includes(role)) {
        return "ENCADREUR";
    }
    return "STUDENT";
}
function toStoredRole(role) {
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
function isAdminRole(role) {
    return toPublicRole(role) === "ADMIN_RH";
}
function isEncadreurRole(role) {
    return toPublicRole(role) === "ENCADREUR";
}
function isStudentRole(role) {
    return toPublicRole(role) === "STUDENT";
}
function getStoredRolesForPublicRole(role) {
    switch (role) {
        case "ADMIN_RH":
            return [...RH_STORED_ROLES];
        case "ENCADREUR":
            return [...ENCADREUR_STORED_ROLES];
        default:
            return [...STUDENT_STORED_ROLES];
    }
}
