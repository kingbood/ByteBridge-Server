CREATE TABLE `activity` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`ref` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`lot` text NOT NULL,
	`buyer` text NOT NULL,
	`body` text NOT NULL,
	`answer` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `gpu_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`lot` text NOT NULL,
	`orderId` text,
	`created` integer NOT NULL,
	`payload` text NOT NULL,
	`signature` text NOT NULL,
	`evidence` text NOT NULL,
	`comparison` text
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`orderId` text PRIMARY KEY NOT NULL,
	`stars` integer NOT NULL,
	`body` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `test_sessions` (
	`tokenHash` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`lot` text NOT NULL,
	`orderId` text,
	`created` integer NOT NULL,
	`expires` integer NOT NULL,
	`used` text
);
