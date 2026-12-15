CREATE TABLE `subscriptions` (
  `subscriber` text NOT NULL,
  `seller` text NOT NULL,
  `created` integer NOT NULL,
  PRIMARY KEY (`subscriber`, `seller`)
);
