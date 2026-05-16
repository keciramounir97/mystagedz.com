import { useEffect, useState, useCallback } from "react";
import { useAuth } from "../contexts/AuthContext";

interface SecurityConfig {
  maxLoginAttempts: number;
  lockoutDuration: number;
  sessionTimeout: number;
  inactivityTimeout: number;
  passwordMinLength: number;
  requireSpecialChars: boolean;
  enableTwoFactor: boolean;
}

interface SecurityState {
  isLocked: boolean;
  lockoutRemaining: number;
  loginAttempts: number;
  lastActivity: number;
  sessionExpiry: number;
  securityLevel: "low" | "medium" | "high";
}

interface SecurityEvent {
  type:
    | "login_attempt"
    | "login_success"
    | "login_failure"
    | "session_expired"
    | "suspicious_activity";
  timestamp: number;
  ip: string;
  userAgent: string;
  details?: Record<string, any>;
}

export const useSecurity = (config: Partial<SecurityConfig> = {}) => {
  const { user, logout } = useAuth();

  const defaultConfig: SecurityConfig = {
    maxLoginAttempts: 9999, // Disabled - effectively unlimited attempts
    lockoutDuration: 0, // Disabled - no lockout
    sessionTimeout: 10 * 365 * 24 * 60 * 60 * 1000, // 10 years - effectively no session timeout
    inactivityTimeout: 10 * 365 * 24 * 60 * 60 * 1000, // 10 years - effectively no inactivity timeout
    passwordMinLength: 8,
    requireSpecialChars: true,
    enableTwoFactor: false,
    ...config,
  };

  const [securityState, setSecurityState] = useState<SecurityState>({
    isLocked: false,
    lockoutRemaining: 0,
    loginAttempts: 0,
    lastActivity: Date.now(),
    sessionExpiry: Date.now() + defaultConfig.sessionTimeout,
    securityLevel: "medium",
  });

  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([]);

  // Get client IP (in production, this should come from server)
  const getClientIP = (): string => {
    return window.clientIP || "unknown";
  };

  // Get user agent
  const getUserAgent = (): string => {
    return navigator.userAgent;
  };

  // Validate password strength
  const validatePassword = useCallback(
    (
      password: string,
    ): { isValid: boolean; strength: number; issues: string[] } => {
      const issues: string[] = [];
      let strength = 0;

      // Length check
      if (password.length < defaultConfig.passwordMinLength) {
        issues.push(
          `Password must be at least ${defaultConfig.passwordMinLength} characters`,
        );
      } else {
        strength += 25;
      }

      // Uppercase check
      if (!/[A-Z]/.test(password)) {
        issues.push("Password must contain at least one uppercase letter");
      } else {
        strength += 15;
      }

      // Lowercase check
      if (!/[a-z]/.test(password)) {
        issues.push("Password must contain at least one lowercase letter");
      } else {
        strength += 15;
      }

      // Number check
      if (!/\d/.test(password)) {
        issues.push("Password must contain at least one number");
      } else {
        strength += 15;
      }

      // Special character check
      if (
        defaultConfig.requireSpecialChars &&
        !/[!@#$%^&*(),.?":{}|<>]/.test(password)
      ) {
        issues.push("Password must contain at least one special character");
      } else {
        strength += 15;
      }

      // Common patterns check
      const commonPatterns = [
        /password/i,
        /123456/,
        /qwerty/i,
        /admin/i,
        /user/i,
      ];

      if (commonPatterns.some((pattern) => pattern.test(password))) {
        issues.push("Password contains common patterns");
        strength = Math.max(0, strength - 20);
      }

      return {
        isValid: issues.length === 0,
        strength,
        issues,
      };
    },
    [defaultConfig],
  );

  // Detect suspicious activity
  const detectSuspiciousActivity = useCallback((): boolean => {
    const events = securityEvents.slice(-10); // Check last 10 events
    const recentFailures = events.filter(
      (e) =>
        e.type === "login_failure" && Date.now() - e.timestamp < 5 * 60 * 1000, // Last 5 minutes
    );

    // Too many failed login attempts
    if (recentFailures.length >= 3) {
      return true;
    }

    // Unusual user agent changes
    const uniqueUserAgents = new Set(events.map((e) => e.userAgent));
    if (uniqueUserAgents.size > 2) {
      return true;
    }

    // Unusual IP changes
    const uniqueIPs = new Set(events.map((e) => e.ip));
    if (uniqueIPs.size > 2) {
      return true;
    }

    return false;
  }, [securityEvents]);

  // Log security event
  const logSecurityEvent = useCallback(
    (event: Omit<SecurityEvent, "timestamp" | "ip" | "userAgent">) => {
      const securityEvent: SecurityEvent = {
        ...event,
        timestamp: Date.now(),
        ip: getClientIP(),
        userAgent: getUserAgent(),
      };

      setSecurityEvents((prev) => [...prev, securityEvent]);

      // Keep only last 100 events
      if (securityEvents.length > 100) {
        setSecurityEvents((prev) => prev.slice(-100));
      }

      // Send to server in production
      if (process.env.NODE_ENV === "production") {
        fetch("/api/security/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(securityEvent),
        }).catch(console.error);
      }
    },
    [],
  );

  // Handle login attempt
  const handleLoginAttempt = useCallback(
    (success: boolean, email?: string) => {
      if (success) {
        logSecurityEvent({
          type: "login_success",
          details: { email },
        });

        setSecurityState((prev) => ({
          ...prev,
          loginAttempts: 0,
          isLocked: false,
          lockoutRemaining: 0,
          lastActivity: Date.now(),
          sessionExpiry: Date.now() + defaultConfig.sessionTimeout,
        }));
      } else {
        const newAttempts = securityState.loginAttempts + 1;
        const shouldLockout = newAttempts >= defaultConfig.maxLoginAttempts;

        logSecurityEvent({
          type: "login_failure",
          details: {
            email,
            attempt: newAttempts,
            locked: shouldLockout,
          },
        });

        if (shouldLockout) {
          setSecurityState((prev) => ({
            ...prev,
            isLocked: true,
            lockoutRemaining: defaultConfig.lockoutDuration,
            loginAttempts: newAttempts,
          }));

          // Auto-unlock after lockout duration
          setTimeout(() => {
            setSecurityState((prev) => ({
              ...prev,
              isLocked: false,
              lockoutRemaining: 0,
              loginAttempts: 0,
            }));
          }, defaultConfig.lockoutDuration);
        } else {
          setSecurityState((prev) => ({
            ...prev,
            loginAttempts: newAttempts,
          }));
        }
      }
    },
    [securityState, defaultConfig, logSecurityEvent],
  );

  // Update activity
  const updateActivity = useCallback(() => {
    const now = Date.now();
    setSecurityState((prev) => ({
      ...prev,
      lastActivity: now,
      sessionExpiry: now + defaultConfig.sessionTimeout,
    }));
  }, [defaultConfig.sessionTimeout]);

  // Check session expiry
  const checkSessionExpiry = useCallback((): boolean => {
    const now = Date.now();
    if (now > securityState.sessionExpiry) {
      logSecurityEvent({
        type: "session_expired",
        details: { expiredAt: securityState.sessionExpiry },
      });
      return true;
    }
    return false;
  }, [securityState.sessionExpiry, logSecurityEvent]);

  // Check inactivity timeout
  const checkInactivity = useCallback((): boolean => {
    const now = Date.now();
    const inactiveTime = now - securityState.lastActivity;

    if (inactiveTime > defaultConfig.inactivityTimeout) {
      logSecurityEvent({
        type: "suspicious_activity",
        details: {
          inactiveTime,
          reason: "Inactivity timeout",
        },
      });
      return true;
    }
    return false;
  }, [
    securityState.lastActivity,
    defaultConfig.inactivityTimeout,
    logSecurityEvent,
  ]);

  // Generate security token
  const generateSecurityToken = useCallback((): string => {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    );
  }, []);

  // Encrypt sensitive data
  const encryptData = useCallback(
    async (data: string, key: string): Promise<string> => {
      try {
        const encoder = new TextEncoder();
        const dataBuffer = encoder.encode(data);
        const keyBuffer = await crypto.subtle.importKey(
          "raw",
          new TextEncoder().encode(key),
          { name: "AES-GCM" },
          false,
          ["encrypt"],
        );

        const iv = crypto.getRandomValues(new Uint8Array(12));
        const encrypted = await crypto.subtle.encrypt(
          { name: "AES-GCM", iv },
          keyBuffer,
          dataBuffer,
        );

        const combined = new Uint8Array(iv.length + encrypted.byteLength);
        combined.set(iv);
        combined.set(new Uint8Array(encrypted), iv.length);

        return btoa(String.fromCharCode(...combined));
      } catch (error) {
        console.error("Encryption failed:", error);
        throw error;
      }
    },
    [],
  );

  // Decrypt sensitive data
  const decryptData = useCallback(
    async (encryptedData: string, key: string): Promise<string> => {
      try {
        const combined = new Uint8Array(
          atob(encryptedData)
            .split("")
            .map((char) => char.charCodeAt(0)),
        );

        const iv = combined.slice(0, 12);
        const encrypted = combined.slice(12);

        const keyBuffer = await crypto.subtle.importKey(
          "raw",
          new TextEncoder().encode(key),
          { name: "AES-GCM" },
          false,
          ["decrypt"],
        );

        const decrypted = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv },
          keyBuffer,
          encrypted,
        );

        return new TextDecoder().decode(decrypted);
      } catch (error) {
        console.error("Decryption failed:", error);
        throw error;
      }
    },
    [],
  );

  // Sanitize input
  const sanitizeInput = useCallback((input: string): string => {
    return input
      .replace(/[<>]/g, "") // Remove HTML tags
      .replace(/javascript:/gi, "") // Remove JavaScript protocols
      .replace(/on\w+=/gi, "") // Remove event handlers
      .trim();
  }, []);

  // Validate CSRF token
  const validateCSRFToken = useCallback((token: string): boolean => {
    // In production, validate against server-side token
    const storedToken = sessionStorage.getItem("csrf_token");
    return token === storedToken;
  }, []);

  // Check security level
  const assessSecurityLevel = useCallback((): "low" | "medium" | "high" => {
    let score = 50; // Base score

    // Password strength
    if (user?.passwordStrength) {
      score += user.passwordStrength / 2;
    }

    // Two-factor authentication
    if (defaultConfig.enableTwoFactor) {
      score += 20;
    }

    // Recent suspicious activity
    if (detectSuspiciousActivity()) {
      score -= 30;
    }

    // Session age
    const sessionAge = Date.now() - securityState.lastActivity;
    if (sessionAge > defaultConfig.sessionTimeout / 2) {
      score -= 10;
    }

    if (score >= 80) return "high";
    if (score >= 60) return "medium";
    return "low";
  }, [
    user,
    defaultConfig,
    detectSuspiciousActivity,
    securityState.lastActivity,
  ]);

  // Auto-lock on suspicious activity
  useEffect(() => {
    if (detectSuspiciousActivity() && !securityState.isLocked) {
      logSecurityEvent({
        type: "suspicious_activity",
        details: { reason: "Auto-lock due to suspicious activity" },
      });

      setSecurityState((prev) => ({
        ...prev,
        isLocked: true,
        lockoutRemaining: defaultConfig.lockoutDuration,
        securityLevel: "low",
      }));

      // Force logout for security
      setTimeout(() => {
        logout();
      }, 5000);
    }
  }, [
    detectSuspiciousActivity,
    securityState.isLocked,
    defaultConfig.lockoutDuration,
    logout,
    logSecurityEvent,
  ]);

  // Monitor session and activity
  useEffect(() => {
    const interval = setInterval(() => {
      if (checkSessionExpiry() || checkInactivity()) {
        logout();
      }
    }, 60000); // Check every minute

    return () => clearInterval(interval);
  }, [checkSessionExpiry, checkInactivity, logout]);

  return {
    securityState,
    securityEvents,
    validatePassword,
    handleLoginAttempt,
    updateActivity,
    checkSessionExpiry,
    checkInactivity,
    generateSecurityToken,
    encryptData,
    decryptData,
    sanitizeInput,
    validateCSRFToken,
    assessSecurityLevel,
    detectSuspiciousActivity,
  };
};

export default useSecurity;
