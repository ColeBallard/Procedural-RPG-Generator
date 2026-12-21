-- Migration: optional Google OAuth on Users
-- Run against an existing database that already has the Users table.
-- AUTO_MIGRATE=1 applies the same column / index adds on startup.
-- SQLite cannot drop NOT NULL from password_hash without rebuilding the
-- table; OAuth-only accounts store a non-usable sentinel hash there.

ALTER TABLE `Users`
  ADD COLUMN `google_id` varchar(255) DEFAULT NULL;

ALTER TABLE `Users`
  ADD UNIQUE KEY `uq_users_google_id` (`google_id`);

ALTER TABLE `Users`
  MODIFY `password_hash` varchar(255) DEFAULT NULL;
