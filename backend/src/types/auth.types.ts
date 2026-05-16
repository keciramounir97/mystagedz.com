export interface User {
  id: number;
  email: string;
  username: string;
  passwordHash?: string;
  password_hash?: string;
  firstName: string;
  first_name?: string;
  lastName: string;
  last_name?: string;
  role: 'ADMIN_RH' | 'STUDENT' | 'ENCADREUR';
  isActive: boolean;
  is_active?: boolean | number;
  emailVerified?: boolean;
  email_verified?: boolean | number;
  createdAt: Date;
  created_at?: Date;
  updatedAt: Date;
  updated_at?: Date;
  lastLogin?: Date;
  last_login?: Date;
}

export interface JWTPayload {
  userId: number;
  email: string;
  username: string;
  role: string;
  iat: number;
  exp: number;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  password: string;
  confirmPassword: string;
  role?: 'ADMIN_RH' | 'STUDENT' | 'ENCADREUR' | 'super_admin' | 'admin' | 'supervisor' | 'student';
}

export interface AuthResponse {
  success: boolean;
  message: string;
  user?: User;
  accessToken?: string;
  refreshToken?: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface UpdateProfileRequest {
  firstName?: string;
  lastName?: string;
  username?: string;
}

export interface ResetPasswordRequest {
  email: string;
}

export interface ConfirmResetPasswordRequest {
  token: string;
  newPassword: string;
  confirmNewPassword: string;
}
