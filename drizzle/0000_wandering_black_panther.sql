CREATE TABLE `checks` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`ref` text NOT NULL,
	`created` integer NOT NULL,
	`result` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `lots` (
	`id` text PRIMARY KEY NOT NULL,
	`seller` text NOT NULL,
	`data` text NOT NULL,
	`state` text NOT NULL,
	`created` integer NOT NULL,
	`photo` text
);
--> statement-breakpoint
CREATE TABLE `members` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`blocked` integer DEFAULT 0,
	`prefs` text DEFAULT '{}'
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`buyer` text NOT NULL,
	`lot` text NOT NULL,
	`state` text NOT NULL,
	`created` integer NOT NULL,
	`note` text,
	`result` text
);
