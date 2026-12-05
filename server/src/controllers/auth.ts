import Express from "express";
import pkg from "jsonwebtoken";
import bcrypt from "bcryptjs";
import AuthModel from "../models/auth.ts";

const { sign, verify } = pkg;

const MAX_FAILED_ATTEMPTS = 10;

export function login(req: Express.Request, res: Express.Response) {
  // Express 5 leaves req.body undefined when no JSON body was sent.
  const body = req.body ?? {};
  if (typeof (body.username ?? "") !== "string" || typeof (body.password ?? "") !== "string") {
    return res.status(400).json({ message: "Username and password must be text." });
  }
  const username: string = (body.username ?? "").trim().toLowerCase();
  const password: string = body.password ?? "";

  if (!username || !password) {
    return res.status(400).json({ message: "Username and password are required." });
  }

  AuthModel.findByUsername(req.app.locals.db, username, async (err, row) => {
    if (err) {
      return res.status(500).json({ message: "Login error." });
    }

    if (!row) {
      // Don't reveal whether the account exists
      return res.status(401).json({ message: "Invalid login." });
    }

    if (row.failedLoginCount >= MAX_FAILED_ATTEMPTS) {
      console.warn(`Login blocked (too many failures) - ${username}`);
      return res.status(401).json({ message: "Account locked due to too many failed attempts." });
    }

    const passwordMatch = await bcrypt.compare(password, row.password);

    if (!passwordMatch) {
      AuthModel.recordLoginFailure(req.app.locals.db, row.userId);
      console.log(`Invalid login - ${username}`);
      return res.status(401).json({ message: "Invalid login." });
    }

    AuthModel.recordLoginSuccess(req.app.locals.db, row.userId);

    const fullName = [row.firstName, row.lastName].filter(Boolean).join(" ");
    const payload = { userId: row.userId, fullName };

    sign(
      payload,
      process.env.JWT_SECRET as string,
      { expiresIn: "1h" },
      (signErr, token) => {
        if (signErr) {
          console.error(`Token sign error - ${username}`, signErr);
          return res.status(500).json({ message: "Login error." });
        }
        console.log(`Login success - ${username}`);
        return res.status(200).json({
          userId:   String(row.userId),
          fullName,
          expiresIn: "1h",
          token,
        });
      }
    );
  });
}

export function verifyToken(req: Express.Request, res: Express.Response) {
  const token = req.params.token;
  verify(token, process.env.JWT_SECRET as string, (err, decoded: any) => {
    if (err) {
      return res.status(401).json({ message: "Invalid token." });
    }
    return res.status(200).json({ message: "Success", userId: decoded.userId });
  });
}

export function logout(req: Express.Request, res: Express.Response) {
  // Session state is client-side (JWT); nothing to invalidate server-side yet.
  // TODO: implement token blocklist if server-side revocation is needed.
  return res.status(200).send();
}
