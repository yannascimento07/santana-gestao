ALTER TABLE `staff` ADD `invite` text;--> statement-breakpoint
ALTER TABLE `staff` ADD `invite_expires` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `staff_invite_unique` ON `staff` (`invite`);