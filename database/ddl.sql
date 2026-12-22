-- Users definition

CREATE TABLE `Users` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `username` varchar(64) NOT NULL,
  `email` varchar(128) NOT NULL,
  `password_hash` varchar(255) DEFAULT NULL,
  `google_id` varchar(255) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `uq_users_google_id` (`google_id`)
);

-- CharacterItems definition

CREATE TABLE `CharacterItems` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `character_id` int unsigned NOT NULL,
  `item_id` int unsigned NOT NULL,
  `quantity` int unsigned DEFAULT NULL,
  `condition` float DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`),
  FOREIGN KEY (`character_id`) REFERENCES `Characters`(`id`),
  FOREIGN KEY (`item_id`) REFERENCES `Items`(`id`)
); 

-- CharacterQuests definition

CREATE TABLE `CharacterQuests` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `character_id` int unsigned NOT NULL,
  `quest_id` int unsigned NOT NULL,
  `progress` float DEFAULT NULL,
  `current_step` smallint unsigned DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`),
  FOREIGN KEY (`character_id`) REFERENCES `Characters`(`id`),
  FOREIGN KEY (`quest_id`) REFERENCES `Quests`(`id`)
);

-- CharacterRelationships definition

CREATE TABLE `CharacterRelationships` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `character_id` int unsigned NOT NULL,
  `related_character_id` int unsigned NOT NULL,
  `relationship_type` varchar(64) DEFAULT NULL,
  `attraction` smallint DEFAULT 5,
  `respect` smallint DEFAULT 5,
  `trust` smallint DEFAULT 5,
  `familiarity` smallint DEFAULT 0,
  `anger` smallint DEFAULT 5,
  `fear` smallint DEFAULT 5,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`),
  FOREIGN KEY (`character_id`) REFERENCES `Characters`(`id`),
  FOREIGN KEY (`related_character_id`) REFERENCES `Characters`(`id`),
  CHECK (`attraction` BETWEEN 1 AND 10),
  CHECK (`respect` BETWEEN 1 AND 10),
  CHECK (`trust` BETWEEN 1 AND 10),
  CHECK (`familiarity` BETWEEN 1 AND 10),
  CHECK (`anger` BETWEEN 1 AND 10),
  CHECK (`fear` BETWEEN 1 AND 10)
);

-- CharacterSkills definition

CREATE TABLE `CharacterSkills` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `character_id` int unsigned NOT NULL,
  `skill_id` int unsigned NOT NULL,
  `level` smallint unsigned DEFAULT NULL,
  `exp_points` bigint unsigned DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`),
  FOREIGN KEY (`character_id`) REFERENCES `Characters`(`id`),
  FOREIGN KEY (`skill_id`) REFERENCES `Skills`(`id`)
); 

-- CharacterStatuses definition

CREATE TABLE `CharacterStatuses` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `character_id` int unsigned NOT NULL,
  `status_id` int unsigned NOT NULL,
  `active` tinyint(1) DEFAULT NULL,
  `end_date_time` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`),
  FOREIGN KEY (`character_id`) REFERENCES `Characters`(`id`),
  FOREIGN KEY (`status_id`) REFERENCES `Statuses`(`id`)
); 

-- Characters definition

CREATE TABLE `Characters` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `main_character` tinyint(1) DEFAULT NULL,
  `alive` tinyint(1) DEFAULT NULL,
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci DEFAULT NULL,
  `date_of_birth` datetime DEFAULT NULL,
  `race` varchar(64) DEFAULT NULL,
  `gender` tinyint(1) DEFAULT NULL,
  `level` smallint unsigned DEFAULT NULL,
  `exp_points` bigint unsigned DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `strength` smallint unsigned DEFAULT NULL,
  `speed` smallint unsigned DEFAULT NULL,
  `agility` smallint unsigned DEFAULT NULL,
  `intelligence` smallint unsigned DEFAULT NULL,
  `wisdom` smallint unsigned DEFAULT NULL,
  `charisma` smallint unsigned DEFAULT NULL,
  `current_health` int unsigned DEFAULT NULL,
  `max_health` int unsigned DEFAULT NULL,
  `current_currency` int unsigned DEFAULT NULL,
  `voice_id` varchar(64) DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`)
);

-- EventCharacters definition

CREATE TABLE `EventCharacters` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `character_id` int unsigned NOT NULL,
  `event_id` int unsigned NOT NULL,
  `role` varchar(64) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`),
  FOREIGN KEY (`character_id`) REFERENCES `Characters`(`id`),
  FOREIGN KEY (`event_id`) REFERENCES `Events`(`id`)
); 

-- Events definition

CREATE TABLE `Events` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci DEFAULT NULL,
  `description` text,
  `start_date_time` datetime DEFAULT NULL,
  `type` varchar(64) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `location_id` int unsigned NOT NULL,
  `end_date_time` datetime DEFAULT NULL,
  `start_turn` int unsigned DEFAULT NULL,
  `end_turn` int unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`),
  FOREIGN KEY (`location_id`) REFERENCES `Locations`(`id`)
); 

-- Items definition

CREATE TABLE `Items` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(64) DEFAULT NULL,
  `description` text,
  `type` varchar(64) DEFAULT NULL,
  `value` float DEFAULT NULL,
  `weight` float DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
); 

-- Locations definition

CREATE TABLE `Locations` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `name` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci DEFAULT NULL,
  `description` text,
  `longitude` float DEFAULT NULL,
  `latitude` float DEFAULT NULL,
  `type` varchar(64) DEFAULT NULL,
  `climate` varchar(32) DEFAULT NULL,
  `terrain` varchar(64) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `parent_id` int unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`),
  FOREIGN KEY (`parent_id`) REFERENCES `Locations`(`id`)
);

-- LocationConnections definition

CREATE TABLE `LocationConnections` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `from_location_id` int unsigned NOT NULL,
  `to_location_id` int unsigned NOT NULL,
  `name` varchar(128) DEFAULT NULL,
  `type` varchar(32) DEFAULT 'road',
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_locconn_seed_id` (`seed_id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`),
  FOREIGN KEY (`from_location_id`) REFERENCES `Locations`(`id`),
  FOREIGN KEY (`to_location_id`) REFERENCES `Locations`(`id`)
);

-- GeographicFeatures definition

CREATE TABLE `GeographicFeatures` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `name` varchar(128) DEFAULT NULL,
  `type` varchar(32) DEFAULT 'forest',
  `description` text,
  `geometry` text,
  `closed` tinyint(1) DEFAULT 1,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_geofeat_seed_id` (`seed_id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`)
);

-- QuestSteps definition

CREATE TABLE `QuestSteps` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `quest_id` int unsigned NOT NULL,
  `created_at` datetime NOT NULL,
  `updated_at` datetime DEFAULT NULL,
  `order` smallint unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`),
  FOREIGN KEY (`quest_id`) REFERENCES `Quests`(`id`)
); 

-- Quests definition

CREATE TABLE `Quests` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(128) DEFAULT NULL,
  `description` text,
  `start_date_time` datetime DEFAULT NULL,
  `end_date_time` datetime DEFAULT NULL,
  `start_turn` int unsigned DEFAULT NULL,
  `end_turn` int unsigned DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `seed_id` int unsigned NOT NULL,
  `currency_reward` int unsigned DEFAULT NULL,
  `exp_reward` int unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`)
); 

-- Seeds definition

CREATE TABLE `Seeds` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int unsigned DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `current_date_time` datetime DEFAULT NULL,
  `current_turn` int unsigned DEFAULT NULL,
  `naming_themes` text,
  PRIMARY KEY (`id`),
  KEY `idx_seeds_user_id` (`user_id`),
  CONSTRAINT `fk_seeds_user_id` FOREIGN KEY (`user_id`) REFERENCES `Users`(`id`)
);

-- NameLibrary definition

CREATE TABLE `NameLibrary` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `source` varchar(32) NOT NULL,
  `theme` varchar(64) NOT NULL,
  `gender` varchar(16) NOT NULL DEFAULT 'any',
  `category` varchar(16) NOT NULL DEFAULT 'first',
  `name` varchar(128) NOT NULL,
  `meaning` text,
  `origin` varchar(64) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_namelib_source` (`source`),
  KEY `idx_namelib_theme` (`theme`),
  KEY `idx_namelib_gender` (`gender`),
  KEY `idx_namelib_category` (`category`),
  KEY `idx_namelib_lookup` (`source`, `theme`, `gender`, `category`)
);

-- Skills definition

CREATE TABLE `Skills` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(64) DEFAULT NULL,
  `description` text,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`)
); 

-- Statuses definition

CREATE TABLE `Statuses` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(64) DEFAULT NULL,
  `description` text,
  `type` varchar(64) DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `duration` float DEFAULT NULL,
  PRIMARY KEY (`id`)
); 

-- Steps definition

CREATE TABLE `Steps` (
  `name` varchar(64) DEFAULT NULL,
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `description` text,
  `location_id` int unsigned DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  FOREIGN KEY (`location_id`) REFERENCES `Locations`(`id`)
);

-- UserSettings definition (per-user LLM / TTS provider configuration)

CREATE TABLE `UserSettings` (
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

-- TranscriptEntries definition

CREATE TABLE `TranscriptEntries` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `seed_id` int unsigned NOT NULL,
  `turn` int DEFAULT NULL,
  `kind` varchar(32) NOT NULL,
  `speaker` varchar(64) DEFAULT NULL,
  `text` text NOT NULL,
  `meta` text,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_transcript_seed_id` (`seed_id`, `id`),
  FOREIGN KEY (`seed_id`) REFERENCES `Seeds`(`id`)
);
