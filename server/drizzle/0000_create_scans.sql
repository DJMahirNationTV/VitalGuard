CREATE TABLE `scans` (
	`id` text PRIMARY KEY NOT NULL,
	`url` text NOT NULL,
	`strategy` text NOT NULL,
	`created_at` text NOT NULL,
	`pagespeed` text,
	`ssl` text,
	`headers` text,
	`errors` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `scans_created_at` ON `scans` (`created_at`);