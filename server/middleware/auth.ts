import type { Request, Response, NextFunction } from "express";

declare module "express-session" {
  interface SessionData {
    userId?: string;
    username?: string;
    isAdmin?: boolean;
  }
}

export interface AuthenticatedRequest extends Request {
  session: {
    userId?: string;
    username?: string;
    isAdmin?: boolean;
    destroy(callback?: (err?: any) => void): void;
    regenerate(callback?: (err?: any) => void): void;
  };
}

/**
 * Middleware to check if user is authenticated
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (req.session?.isAdmin) {
    next();
  } else {
    res.status(401).json({ error: "Unauthorized" });
  }
}

/**
 * Middleware to check if user is authenticated (returns null instead of error)
 */
export function optionalAuth(req: Request, res: Response, next: NextFunction): void {
  // Just pass through - authentication is optional
  next();
}

