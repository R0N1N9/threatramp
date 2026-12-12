CREATE TABLE `documents` (
	`run_id` text NOT NULL,
	`key` text NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`run_id`, `key`),
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`run_id` text NOT NULL,
	`sim_day` integer NOT NULL,
	`type` text NOT NULL,
	`payload` text DEFAULT '{}' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `inject_state` (
	`run_id` text NOT NULL,
	`inject_id` text NOT NULL,
	`read` integer DEFAULT false NOT NULL,
	`flagged` integer DEFAULT false NOT NULL,
	`flag_note` text DEFAULT '' NOT NULL,
	PRIMARY KEY(`run_id`, `inject_id`),
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `judgments` (
	`run_id` text NOT NULL,
	`judgment_id` text NOT NULL,
	`probability` real NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`run_id`, `judgment_id`),
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `runs` (
	`id` text PRIMARY KEY NOT NULL,
	`scenario_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`current_day` integer DEFAULT 1 NOT NULL,
	`active_tab` text DEFAULT 'notebook' NOT NULL,
	`selected_inject_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`submitted_at` text
);
