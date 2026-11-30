import { Pool, RowDataPacket } from "mysql2";

export type UserLoginRow = RowDataPacket & {
  userId: number;
  userName: string;
  password: string;
  firstName: string | null;
  lastName: string;
  failedLoginCount: number;
  requirePasswordChange: number;
};

export default class Auth {
  /**
   * Look up a user's login record by username, joining User for display name.
   */
  static findByUsername(
    db: Pool,
    userName: string,
    result: (err: Error | null, row?: UserLoginRow) => void
  ) {
    db.query<UserLoginRow[]>(
      `SELECT ul.userId, ul.userName, ul.password,
              u.firstName, u.lastName,
              ul.failedLoginCount, ul.requirePasswordChange
       FROM   FalconData.UserLogin ul
       JOIN   FalconData.User      u  ON u.id = ul.userId
       WHERE  ul.userName = ?
       LIMIT  1`,
      [userName],
      (err, rows) => {
        if (err) {
          console.error(err);
          result(err);
          return;
        }
        result(null, rows[0]);
      }
    );
  }

  /**
   * Record a successful login: clear failed-attempt counter, update timestamp.
   */
  static recordLoginSuccess(db: Pool, userId: number) {
    db.query(
      `UPDATE FalconData.UserLogin
       SET    lastLoginSuccess  = NOW(3),
              lastLoginAttempt  = NOW(3),
              failedLoginCount  = 0
       WHERE  userId = ?`,
      [userId],
      (err) => { if (err) console.error("recordLoginSuccess:", err); }
    );
  }

  /**
   * Record a failed login attempt: increment counter, update timestamp.
   */
  static recordLoginFailure(db: Pool, userId: number) {
    db.query(
      `UPDATE FalconData.UserLogin
       SET    lastLoginAttempt = NOW(3),
              failedLoginCount = failedLoginCount + 1
       WHERE  userId = ?`,
      [userId],
      (err) => { if (err) console.error("recordLoginFailure:", err); }
    );
  }
}
