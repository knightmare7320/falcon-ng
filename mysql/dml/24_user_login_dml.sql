-- Seed a UserLogin row so DB-backed auth has an account to verify against.
-- Password is 'demo123$' (bcrypt, cost 12). Replace with a real credential
-- before any real deployment.
USE FalconData;
SET FOREIGN_KEY_CHECKS=0;
LOCK TABLES `UserLogin` WRITE;
INSERT INTO `UserLogin`
  (`userId`,`userName`,`password`,`lastLoginSuccess`,`lastLoginAttempt`,`lastPasswordChange`,`failedLoginCount`,`requirePasswordChange`)
VALUES
  (3,'test@test.com','$2b$12$HtD72Z03oQRMeZv17aeoG.7buynqhgAyFfRLty26NFpeta/SDvLzS',NULL,NULL,NOW(3),0,0)
ON DUPLICATE KEY UPDATE `password` = VALUES(`password`);
UNLOCK TABLES;
SET FOREIGN_KEY_CHECKS=1;
