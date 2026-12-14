CREATE TABLE `decisions` (
	`orderId` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rule_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`model` text NOT NULL,
	`actor` text NOT NULL,
	`created` integer NOT NULL,
	`seconds` integer NOT NULL,
	`enabled` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `seller_status` (
	`seller` text PRIMARY KEY NOT NULL,
	`badge` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `support` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`body` text NOT NULL,
	`created` integer NOT NULL,
	`reply` text,
	`repliedAt` integer
);
