import Express from "express";
import pkg from "jsonwebtoken";

const { verify } = pkg;

export type AuthUser = { userId: number; fullName: string };

/**
 * Require a valid "Authorization: Bearer <jwt>" header.
 * On success the verified identity is available as res.locals.user.
 */
export function requireAuth(req: Express.Request, res: Express.Response, next: Express.NextFunction) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error("JWT_SECRET is not set; refusing to verify tokens.");
    return res.status(500).json({ message: "Server configuration error." });
  }

  const [scheme, token] = (req.headers.authorization ?? "").split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    res.setHeader("WWW-Authenticate", "Bearer");
    return res.status(401).json({ message: "Authentication required." });
  }

  try {
    // Pin the algorithm so tokens signed with "none" or another algorithm are rejected.
    const decoded = verify(token, secret, { algorithms: ["HS256"] });
    if (typeof decoded === "string" || typeof decoded.userId !== "number") {
      throw new Error("Unexpected token payload");
    }
    const user: AuthUser = { userId: decoded.userId, fullName: decoded.fullName };
    res.locals.user = user;
    next();
  } catch {
    res.setHeader("WWW-Authenticate", 'Bearer error="invalid_token"');
    return res.status(401).json({ message: "Invalid or expired token." });
  }
}
