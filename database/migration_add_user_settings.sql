-- Migration: per-user LLM / TTS settings (Stage 1 provider layer)
-- Run against an existing database that already has Users.

CREATE TABLE IF NOT EXISTS `UserSettings` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned NOT NULL,
  `provider` varchar(32) DEFAULT 'xai',
  `base_url` varchar(255) DEFAULT NULL,
  `fast_model` varchar(128) DEFAULT NULL,
  `reasoning_model` varchar(128) DEFAULT NULL,
  `vision_model` varchar(128) DEFAULT NULL,
  `tts_provider` varchar(32) DEFAULT 'none',
  `emotional_attributes` text,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_settings_user_id` (`user_id`),
  CONSTRAINT `fk_user_settings_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users` (`id`)
);
