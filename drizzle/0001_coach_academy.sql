CREATE TABLE `lesson_progress` (
	`lesson_id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'started' NOT NULL,
	`section` integer DEFAULT 0 NOT NULL,
	`correct` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`answers` text DEFAULT '{}' NOT NULL,
	`updated_at` text NOT NULL,
	`completed_at` text
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `judgments` ADD `confidence` text;--> statement-breakpoint
ALTER TABLE `judgments` ADD `basis` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `runs` ADD `mode` text DEFAULT 'coach' NOT NULL;--> statement-breakpoint
ALTER TABLE `runs` ADD `tour_step` integer DEFAULT 0 NOT NULL;