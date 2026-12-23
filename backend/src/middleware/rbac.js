/**
 * Role-Based Access Control (RBAC) & Sliding-Window Rate Limiter Middleware
 */

import { verifyJwt, verifyAdminStepUpToken } from "../auth/authService.js";
import { PROTOCOL_VERSIONS } from "../../../shared/protocol.js";

export const ROLES = Object.freeze({
  VISITOR: "visitor",
  ADMIN: "admin",
  SECURITY: "security_officer",
  CONSERVATION: "conservation_officer",
  MAINTENANCE: "maintenance_officer",
});

export const AUTHORITY_ROLES = Object.freeze([
  ROLES.ADMIN,
  ROLES.SECURITY,
  ROLES.CONSERVATION,
  ROLES.MAINTENANCE,
]);

export function optionalAuth(req, _res, next) {
  const authHeader = req.get("authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const check = verifyJwt(authHeader.slice(7));
    if (check.valid) {
      req.user = check.payload;
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  const authHeader = req.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      ok: false,
      protocol: PROTOCOL_VERSIONS.api,
      error: { code: "HP_ERR_UNAUTHORIZED", message: "Authentication required" },
    });
  }
  const check = verifyJwt(authHeader.slice(7));
  if (!check.valid) {
    return res.status(401).json({
      ok: false,
      protocol: PROTOCOL_VERSIONS.api,
      error: { code: "HP_ERR_UNAUTHORIZED", message: check.reason || "Invalid token" },
    });
  }
  req.user = check.payload;
  return next();
}

export function requireRoles(allowedRoles, onDenied) {
  const allowed = new Set(allowedRoles);
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        ok: false,
        protocol: PROTOCOL_VERSIONS.api,
        error: { code: "HP_ERR_UNAUTHORIZED", message: "Authentication required" },
      });
    }
    if (!allowed.has(req.user.role)) {
      onDenied?.(req);
      return res.status(403).json({
        ok: false,
        protocol: PROTOCOL_VERSIONS.api,
        error: {
          code: "HP_ERR_FORBIDDEN",
          message: `Role '${req.user.role}' is not authorized for this operation`,
        },
      });
    }
    return next();
  };
}

export function requireAdminStepUp(onDenied) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        ok: false,
        protocol: PROTOCOL_VERSIONS.api,
        error: { code: "HP_ERR_UNAUTHORIZED", message: "Authentication required" },
      });
    }
    const headerToken = req.get("x-hp-admin-stepup") || "";
    const check = verifyAdminStepUpToken(headerToken, req.user.sub);
    if (!check.valid) {
      onDenied?.(req, check.reason);
      return res.status(403).json({
        ok: false,
        protocol: PROTOCOL_VERSIONS.api,
        error: {
          code: "HP_ERR_STEPUP_REQUIRED",
          message: `Secondary Admin Security Clearance required (${check.reason || "missing token"})`,
        },
      });
    }
    req.adminStepUp = check.payload;
    return next();
  };
}

export function createRateLimiter({ windowMs = 60_000, max = 60 } = {}) {
  const buckets = new Map();
  return (req, res, next) => {
    const key = `${req.ip || "local"}:${req.baseUrl || ""}${req.path}`;
    const now = Date.now();
    const record = buckets.get(key);
    if (!record || now - record.start > windowMs) {
      buckets.set(key, { start: now, count: 1 });
      return next();
    }
    record.count += 1;
    if (record.count > max) {
      return res.status(429).json({
        ok: false,
        protocol: PROTOCOL_VERSIONS.api,
        error: {
          code: "HP_ERR_RATE_LIMIT",
          message: "Too many requests; please retry shortly",
        },
      });
    }
    return next();
  };
}
