CREATE TABLE IF NOT EXISTS `workout_templates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`exercises` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `day_plan` (
	`date` text PRIMARY KEY NOT NULL,
	`day_key` text NOT NULL,
	`label` text NOT NULL,
	`exercises` text NOT NULL,
	`source_template_id` integer,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
