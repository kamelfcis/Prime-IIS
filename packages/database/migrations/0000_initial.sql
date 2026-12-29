CREATE TABLE `equipment_brands` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`scope_en` text DEFAULT '' NOT NULL,
	`scope_ar` text DEFAULT '' NOT NULL,
	`logo_media_id` text,
	`logo_permission_ref` text,
	`position` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`logo_media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_brands_status" CHECK("equipment_brands"."status" in ('draft', 'published')),
	CONSTRAINT "ck_brands_logo" CHECK("equipment_brands"."logo_media_id" is null or "equipment_brands"."logo_permission_ref" is not null)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_brands_name` ON `equipment_brands` (`name`) WHERE "equipment_brands"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `product_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name_en` text NOT NULL,
	`name_ar` text NOT NULL,
	`description_en` text DEFAULT '' NOT NULL,
	`description_ar` text DEFAULT '' NOT NULL,
	`quote_needs_en` text DEFAULT '[]' NOT NULL,
	`quote_needs_ar` text DEFAULT '[]' NOT NULL,
	`media_id` text,
	`position` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_categories_needs_en" CHECK("product_categories"."quote_needs_en" is null or json_valid("product_categories"."quote_needs_en")),
	CONSTRAINT "ck_categories_needs_ar" CHECK("product_categories"."quote_needs_ar" is null or json_valid("product_categories"."quote_needs_ar")),
	CONSTRAINT "ck_categories_status" CHECK("product_categories"."status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_categories_slug` ON `product_categories` (`slug`) WHERE "product_categories"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`category_id` text NOT NULL,
	`brand_id` text,
	`part_number` text,
	`name_en` text NOT NULL,
	`name_ar` text NOT NULL,
	`description_en` text DEFAULT '' NOT NULL,
	`description_ar` text DEFAULT '' NOT NULL,
	`specifications` text DEFAULT '[]' NOT NULL,
	`media_id` text,
	`position` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`category_id`) REFERENCES `product_categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`brand_id`) REFERENCES `equipment_brands`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_products_specifications" CHECK("products"."specifications" is null or json_valid("products"."specifications")),
	CONSTRAINT "ck_products_status" CHECK("products"."status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_products_slug` ON `products` (`slug`) WHERE "products"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX `ix_products_category` ON `products` (`category_id`,`position`);--> statement-breakpoint
CREATE INDEX `ix_products_brand` ON `products` (`brand_id`);--> statement-breakpoint
CREATE INDEX `ix_products_part` ON `products` (`part_number`);--> statement-breakpoint
CREATE TABLE `services` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name_en` text NOT NULL,
	`name_ar` text NOT NULL,
	`description_en` text DEFAULT '' NOT NULL,
	`description_ar` text DEFAULT '' NOT NULL,
	`availability` text NOT NULL,
	`media_id` text,
	`position` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_services_availability" CHECK("services"."availability" in ('core', 'on_request')),
	CONSTRAINT "ck_services_status" CHECK("services"."status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_services_slug` ON `services` (`slug`) WHERE "services"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX `ix_services_list` ON `services` (`status`,`position`) WHERE "services"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `document_links` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`media_id` text NOT NULL,
	`profile_request_id` text,
	`expires_at` integer NOT NULL,
	`max_downloads` integer DEFAULT 5 NOT NULL,
	`downloads` integer DEFAULT 0 NOT NULL,
	`revoked_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`profile_request_id`) REFERENCES `profile_requests`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ck_links_downloads" CHECK("document_links"."downloads" between 0 and "document_links"."max_downloads")
);
--> statement-breakpoint
CREATE INDEX `ix_links_request` ON `document_links` (`profile_request_id`);--> statement-breakpoint
CREATE TABLE `inquiries` (
	`id` text PRIMARY KEY NOT NULL,
	`reference` text NOT NULL,
	`need` text NOT NULL,
	`company` text NOT NULL,
	`contact_name` text NOT NULL,
	`phone` text,
	`email` text,
	`message` text NOT NULL,
	`language` text NOT NULL,
	`source_template` text,
	`status` text DEFAULT 'new' NOT NULL,
	`assigned_to` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`assigned_to`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ck_inquiries_need" CHECK("inquiries"."need" in ('part', 'motor_repair', 'drive_repair', 'contract', 'support')),
	CONSTRAINT "ck_inquiries_language" CHECK("inquiries"."language" in ('ar', 'en')),
	CONSTRAINT "ck_inquiries_template" CHECK("inquiries"."source_template" in ('a', 'b', 'c')),
	CONSTRAINT "ck_inquiries_status" CHECK("inquiries"."status" in ('new', 'in_progress', 'quoted', 'closed', 'spam')),
	CONSTRAINT "ck_inquiries_contact" CHECK("inquiries"."phone" is not null or "inquiries"."email" is not null)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inquiries_reference_unique` ON `inquiries` (`reference`);--> statement-breakpoint
CREATE INDEX `ix_inquiries_status` ON `inquiries` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `inquiry_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`inquiry_id` text NOT NULL,
	`author_id` text,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`inquiry_id`) REFERENCES `inquiries`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `ix_notes_inquiry` ON `inquiry_notes` (`inquiry_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `profile_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`company` text,
	`contact_name` text,
	`language` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`decided_by` text,
	`decided_at` integer,
	`decision_note` text,
	`profile_version_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`decided_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`profile_version_id`) REFERENCES `profile_versions`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_requests_language" CHECK("profile_requests"."language" in ('ar', 'en')),
	CONSTRAINT "ck_requests_status" CHECK("profile_requests"."status" in ('pending', 'approved', 'rejected')),
	CONSTRAINT "ck_requests_document" CHECK("profile_requests"."status" <> 'approved' or "profile_requests"."profile_version_id" is not null)
);
--> statement-breakpoint
CREATE INDEX `ix_profile_requests` ON `profile_requests` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `profile_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`language` text NOT NULL,
	`version` integer NOT NULL,
	`content` text NOT NULL,
	`pdf_media_id` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`is_active` integer DEFAULT false NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`pdf_media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ck_profile_language" CHECK("profile_versions"."language" in ('ar', 'en')),
	CONSTRAINT "ck_profile_status" CHECK("profile_versions"."status" in ('draft', 'approved', 'archived')),
	CONSTRAINT "ck_profile_content" CHECK("profile_versions"."content" is null or json_valid("profile_versions"."content")),
	CONSTRAINT "ck_profile_flag" CHECK("profile_versions"."is_active" in (0, 1)),
	CONSTRAINT "ck_profile_active" CHECK("profile_versions"."is_active" = 0 or ("profile_versions"."status" = 'approved' and "profile_versions"."pdf_media_id" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_profile_active` ON `profile_versions` (`language`) WHERE "profile_versions"."is_active" = 1;--> statement-breakpoint
CREATE UNIQUE INDEX `ux_profile_version` ON `profile_versions` (`language`,`version`);--> statement-breakpoint
CREATE TABLE `admin_users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`password_hash` text NOT NULL,
	`role_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`ui_language` text DEFAULT 'ar' NOT NULL,
	`ui_preferences` text DEFAULT '{}' NOT NULL,
	`last_login_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_users_status" CHECK("admin_users"."status" in ('active', 'disabled')),
	CONSTRAINT "ck_users_language" CHECK("admin_users"."ui_language" in ('ar', 'en')),
	CONSTRAINT "ck_users_preferences" CHECK("admin_users"."ui_preferences" is null or json_valid("admin_users"."ui_preferences"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_users_email` ON `admin_users` (lower("email"));--> statement-breakpoint
CREATE INDEX `ix_users_role` ON `admin_users` (`role_id`);--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`email_hash` text NOT NULL,
	`ip_hash` text NOT NULL,
	`success` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "ck_login_success" CHECK("login_attempts"."success" in (0, 1))
);
--> statement-breakpoint
CREATE INDEX `ix_login_email` ON `login_attempts` (`email_hash`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_login_ip` ON `login_attempts` (`ip_hash`,`created_at`);--> statement-breakpoint
CREATE TABLE `permissions` (
	`key` text PRIMARY KEY NOT NULL,
	`description` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`role_id` text NOT NULL,
	`permission_key` text NOT NULL,
	PRIMARY KEY(`role_id`, `permission_key`),
	FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`permission_key`) REFERENCES `permissions`(`key`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`name_en` text NOT NULL,
	`name_ar` text NOT NULL,
	`is_system` integer DEFAULT false NOT NULL,
	CONSTRAINT "ck_roles_system" CHECK("roles"."is_system" in (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roles_key_unique` ON `roles` (`key`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`ip_hash` text,
	`user_agent` text,
	FOREIGN KEY (`user_id`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ix_sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_sessions_expiry` ON `sessions` (`expires_at`);--> statement-breakpoint
CREATE TABLE `media_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`object_key` text NOT NULL,
	`thumb_key` text,
	`visibility` text NOT NULL,
	`original_filename` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`width` integer,
	`height` integer,
	`sha256` text NOT NULL,
	`alt_en` text DEFAULT '' NOT NULL,
	`alt_ar` text DEFAULT '' NOT NULL,
	`processing_status` text DEFAULT 'pending' NOT NULL,
	`uploaded_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`uploaded_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ck_media_visibility" CHECK("media_assets"."visibility" in ('public', 'private')),
	CONSTRAINT "ck_media_processing" CHECK("media_assets"."processing_status" in ('pending', 'ready', 'failed')),
	CONSTRAINT "ck_media_size" CHECK("media_assets"."size_bytes" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_assets_object_key_unique` ON `media_assets` (`object_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `ux_media_checksum` ON `media_assets` (`sha256`,`visibility`) WHERE "media_assets"."deleted_at" is null;--> statement-breakpoint
CREATE TABLE `media_usages` (
	`media_id` text NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`field` text NOT NULL,
	PRIMARY KEY(`media_id`, `entity_type`, `entity_id`, `field`),
	FOREIGN KEY (`media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `ix_usage_entity` ON `media_usages` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text,
	`action` text NOT NULL,
	`entity_type` text,
	`entity_id` text,
	`summary` text NOT NULL,
	`changes` text,
	`ip_hash` text,
	`request_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ck_audit_changes" CHECK("audit_logs"."changes" is null or json_valid("audit_logs"."changes"))
);
--> statement-breakpoint
CREATE INDEX `ix_audit_time` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_audit_entity` ON `audit_logs` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `ix_audit_actor` ON `audit_logs` (`actor_id`);--> statement-breakpoint
CREATE TABLE `email_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`idempotency_key` text NOT NULL,
	`template_key` text NOT NULL,
	`language` text NOT NULL,
	`recipient` text NOT NULL,
	`subject` text NOT NULL,
	`entity_type` text,
	`entity_id` text,
	`status` text DEFAULT 'queued' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer,
	`provider_id` text,
	`last_error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "ck_email_language" CHECK("email_messages"."language" in ('ar', 'en')),
	CONSTRAINT "ck_email_status" CHECK("email_messages"."status" in ('queued', 'sending', 'sent', 'delivered', 'bounced', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_messages_idempotency_key_unique` ON `email_messages` (`idempotency_key`);--> statement-breakpoint
CREATE INDEX `ix_email_queue` ON `email_messages` (`status`,`next_attempt_at`);--> statement-breakpoint
CREATE INDEX `ix_email_entity` ON `email_messages` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE TABLE `business_cards` (
	`id` text PRIMARY KEY NOT NULL,
	`employee_id` text NOT NULL,
	`slug` text NOT NULL,
	`is_public` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ck_cards_public" CHECK("business_cards"."is_public" in (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `business_cards_employee_id_unique` ON `business_cards` (`employee_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `business_cards_slug_unique` ON `business_cards` (`slug`);--> statement-breakpoint
CREATE TABLE `employees` (
	`id` text PRIMARY KEY NOT NULL,
	`name_en` text NOT NULL,
	`name_ar` text DEFAULT '' NOT NULL,
	`title_en` text NOT NULL,
	`title_ar` text DEFAULT '' NOT NULL,
	`phone` text,
	`whatsapp` text,
	`email` text,
	`photo_media_id` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`photo_media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_employees_active" CHECK("employees"."is_active" in (0, 1))
);
--> statement-breakpoint
CREATE TABLE `document_sequences` (
	`kind` text NOT NULL,
	`year` integer NOT NULL,
	`last_value` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`kind`, `year`)
);
--> statement-breakpoint
CREATE TABLE `quotation_items` (
	`id` text PRIMARY KEY NOT NULL,
	`quotation_id` text NOT NULL,
	`position` integer NOT NULL,
	`description` text NOT NULL,
	`part_number` text,
	`quantity_milli` integer NOT NULL,
	`unit_price_minor` integer NOT NULL,
	`line_total_minor` integer NOT NULL,
	FOREIGN KEY (`quotation_id`) REFERENCES `quotations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ck_items_quantity" CHECK("quotation_items"."quantity_milli" > 0),
	CONSTRAINT "ck_items_price" CHECK("quotation_items"."unit_price_minor" >= 0),
	CONSTRAINT "ck_items_total" CHECK("quotation_items"."line_total_minor" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_items_position` ON `quotation_items` (`quotation_id`,`position`);--> statement-breakpoint
CREATE TABLE `quotation_status_history` (
	`id` text PRIMARY KEY NOT NULL,
	`quotation_id` text NOT NULL,
	`from_status` text,
	`to_status` text NOT NULL,
	`changed_by` text,
	`note` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`quotation_id`) REFERENCES `quotations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`changed_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `ix_quote_history` ON `quotation_status_history` (`quotation_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `quotations` (
	`id` text PRIMARY KEY NOT NULL,
	`reference` text NOT NULL,
	`inquiry_id` text,
	`language` text NOT NULL,
	`customer_company` text NOT NULL,
	`customer_contact` text,
	`customer_phone` text,
	`customer_email` text,
	`customer_address` text,
	`currency` text NOT NULL,
	`discount_bp` integer DEFAULT 0 NOT NULL,
	`tax_bp` integer DEFAULT 0 NOT NULL,
	`subtotal_minor` integer DEFAULT 0 NOT NULL,
	`discount_minor` integer DEFAULT 0 NOT NULL,
	`tax_minor` integer DEFAULT 0 NOT NULL,
	`total_minor` integer DEFAULT 0 NOT NULL,
	`issue_date` text,
	`valid_until` text,
	`lead_time` text,
	`payment_terms` text,
	`conditions` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`issued_snapshot` text,
	`pdf_media_id` text,
	`revision_of` text,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`inquiry_id`) REFERENCES `inquiries`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`pdf_media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`revision_of`) REFERENCES `quotations`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ck_quotes_language" CHECK("quotations"."language" in ('ar', 'en')),
	CONSTRAINT "ck_quotes_status" CHECK("quotations"."status" in ('draft', 'issued', 'sent', 'accepted', 'declined', 'expired', 'cancelled')),
	CONSTRAINT "ck_quotes_currency" CHECK(length("quotations"."currency") = 3),
	CONSTRAINT "ck_quotes_discount" CHECK("quotations"."discount_bp" between 0 and 10000),
	CONSTRAINT "ck_quotes_tax" CHECK("quotations"."tax_bp" between 0 and 10000),
	CONSTRAINT "ck_quotes_total" CHECK("quotations"."total_minor" = "quotations"."subtotal_minor" - "quotations"."discount_minor" + "quotations"."tax_minor"),
	CONSTRAINT "ck_quotes_snapshot" CHECK("quotations"."issued_snapshot" is null or json_valid("quotations"."issued_snapshot")),
	CONSTRAINT "ck_quotes_issued" CHECK("quotations"."status" in ('draft', 'cancelled') or "quotations"."issued_snapshot" is not null)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quotations_reference_unique` ON `quotations` (`reference`);--> statement-breakpoint
CREATE INDEX `ix_quotes_status` ON `quotations` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_quotes_inquiry` ON `quotations` (`inquiry_id`);--> statement-breakpoint
CREATE TABLE `company_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`full_name_en` text NOT NULL,
	`full_name_ar` text,
	`phone` text,
	`whatsapp` text,
	`email` text,
	`sales_email` text,
	`website` text,
	`address_en` text,
	`address_ar` text,
	`logo_media_id` text,
	`logo_reversed_media_id` text,
	`card_qr_mode` text DEFAULT 'digital_card' NOT NULL,
	`quote_currency` text DEFAULT 'EGP' NOT NULL,
	`quote_tax_bp` integer DEFAULT 1400 NOT NULL,
	`quote_validity` text,
	`quote_payment_terms` text,
	`quote_conditions` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`logo_media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`logo_reversed_media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_company_single" CHECK("company_settings"."id" = 1),
	CONSTRAINT "ck_company_qr" CHECK("company_settings"."card_qr_mode" in ('linktree', 'digital_card')),
	CONSTRAINT "ck_company_currency" CHECK(length("company_settings"."quote_currency") = 3),
	CONSTRAINT "ck_company_tax" CHECK("company_settings"."quote_tax_bp" between 0 and 10000)
);
--> statement-breakpoint
CREATE TABLE `content_sections` (
	`id` text PRIMARY KEY NOT NULL,
	`page` text NOT NULL,
	`key` text NOT NULL,
	`position` integer NOT NULL,
	`is_visible` integer DEFAULT true NOT NULL,
	`media_id` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_section_visible" CHECK("content_sections"."is_visible" in (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_section_key` ON `content_sections` (`page`,`key`);--> statement-breakpoint
CREATE TABLE `content_translations` (
	`section_id` text NOT NULL,
	`field` text NOT NULL,
	`language` text NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`section_id`, `field`, `language`),
	FOREIGN KEY (`section_id`) REFERENCES `content_sections`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ck_translation_language" CHECK("content_translations"."language" in ('ar', 'en'))
);
--> statement-breakpoint
CREATE TABLE `published_snapshots` (
	`revision` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`content` text NOT NULL,
	`content_sha256` text NOT NULL,
	`published_by` text,
	`published_at` integer NOT NULL,
	FOREIGN KEY (`published_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ck_snapshot_content" CHECK("published_snapshots"."content" is null or json_valid("published_snapshots"."content"))
);
--> statement-breakpoint
CREATE TABLE `seo_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`path` text NOT NULL,
	`language` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`og_media_id` text,
	`noindex` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`og_media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_seo_language" CHECK("seo_settings"."language" in ('ar', 'en')),
	CONSTRAINT "ck_seo_noindex" CHECK("seo_settings"."noindex" in (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_seo_path` ON `seo_settings` (`path`,`language`);--> statement-breakpoint
CREATE TABLE `social_links` (
	`id` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`url` text NOT NULL,
	`label` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`is_visible` integer DEFAULT true NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "ck_social_visible" CHECK("social_links"."is_visible" in (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `social_links_platform_unique` ON `social_links` (`platform`);--> statement-breakpoint
CREATE TABLE `template_activations` (
	`id` text PRIMARY KEY NOT NULL,
	`from_template_id` text,
	`to_template_id` text NOT NULL,
	`reason` text NOT NULL,
	`activated_by` text,
	`activated_at` integer NOT NULL,
	FOREIGN KEY (`from_template_id`) REFERENCES `website_template_configs`(`template_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_template_id`) REFERENCES `website_template_configs`(`template_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`activated_by`) REFERENCES `admin_users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ck_activation_reason" CHECK("template_activations"."reason" in ('activate', 'restore'))
);
--> statement-breakpoint
CREATE INDEX `ix_activation_time` ON `template_activations` (`activated_at`);--> statement-breakpoint
CREATE TABLE `website_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`active_template_id` text NOT NULL,
	`published_revision` integer,
	`render_version` integer DEFAULT 0 NOT NULL,
	`default_language` text DEFAULT 'ar' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`active_template_id`) REFERENCES `website_template_configs`(`template_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`published_revision`) REFERENCES `published_snapshots`(`revision`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_website_single" CHECK("website_settings"."id" = 1),
	CONSTRAINT "ck_website_language" CHECK("website_settings"."default_language" in ('ar', 'en'))
);
--> statement-breakpoint
CREATE TABLE `website_template_configs` (
	`template_id` text PRIMARY KEY NOT NULL,
	`name_en` text NOT NULL,
	`name_ar` text NOT NULL,
	`description_en` text NOT NULL,
	`description_ar` text NOT NULL,
	`thumbnail_media_id` text,
	`presentation` text DEFAULT '{}' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`thumbnail_media_id`) REFERENCES `media_assets`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "ck_template_id" CHECK("website_template_configs"."template_id" in ('a', 'b', 'c')),
	CONSTRAINT "ck_template_presentation" CHECK("website_template_configs"."presentation" is null or json_valid("website_template_configs"."presentation"))
);
