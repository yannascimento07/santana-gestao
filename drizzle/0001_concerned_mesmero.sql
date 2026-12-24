ALTER TABLE `staff` ADD `username` text;--> statement-breakpoint
ALTER TABLE `staff` ADD `recovery` text;--> statement-breakpoint
CREATE UNIQUE INDEX `staff_username_unique` ON `staff` (`username`);