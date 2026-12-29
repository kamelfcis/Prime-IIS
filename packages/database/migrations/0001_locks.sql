-- Rules that a schema file cannot express. Issued quotations and the audit log cannot be rewritten.
CREATE TRIGGER trg_quotations_locked BEFORE UPDATE OF id, reference, language, customer_company, customer_contact, customer_phone, customer_email, customer_address, currency, discount_bp, tax_bp, subtotal_minor, discount_minor, tax_minor, total_minor, issue_date, valid_until, lead_time, payment_terms, conditions, issued_snapshot, revision_of, created_at ON quotations
WHEN OLD.status <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'issued quotation is locked');
END;
--> statement-breakpoint
CREATE TRIGGER trg_quotations_no_reopen BEFORE UPDATE OF status ON quotations
WHEN OLD.status <> 'draft' AND NEW.status = 'draft'
BEGIN
  SELECT RAISE(ABORT, 'issued quotation is locked');
END;
--> statement-breakpoint
-- The PDF is made after issuing. It can be attached once
CREATE TRIGGER trg_quotations_pdf BEFORE UPDATE OF pdf_media_id ON quotations
WHEN OLD.status <> 'draft' AND OLD.pdf_media_id IS NOT NULL AND NEW.pdf_media_id IS NOT OLD.pdf_media_id
BEGIN
  SELECT RAISE(ABORT, 'issued quotation is locked');
END;
--> statement-breakpoint
CREATE TRIGGER trg_quotations_no_delete BEFORE DELETE ON quotations
WHEN OLD.status <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'issued quotation is locked');
END;
--> statement-breakpoint
-- INSERT OR REPLACE removes the old row without running delete triggers
CREATE TRIGGER trg_quotations_no_replace BEFORE INSERT ON quotations
WHEN EXISTS (SELECT 1 FROM quotations WHERE (id = NEW.id OR reference = NEW.reference) AND status <> 'draft')
BEGIN
  SELECT RAISE(ABORT, 'issued quotation is locked');
END;
--> statement-breakpoint
CREATE TRIGGER trg_items_no_insert BEFORE INSERT ON quotation_items
WHEN (SELECT status FROM quotations WHERE id = NEW.quotation_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'issued quotation is locked');
END;
--> statement-breakpoint
CREATE TRIGGER trg_items_no_update BEFORE UPDATE ON quotation_items
WHEN (SELECT status FROM quotations WHERE id = OLD.quotation_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'issued quotation is locked');
END;
--> statement-breakpoint
CREATE TRIGGER trg_items_no_delete BEFORE DELETE ON quotation_items
WHEN (SELECT status FROM quotations WHERE id = OLD.quotation_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'issued quotation is locked');
END;
--> statement-breakpoint
CREATE TRIGGER trg_items_no_move BEFORE UPDATE OF quotation_id ON quotation_items
WHEN (SELECT status FROM quotations WHERE id = NEW.quotation_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'issued quotation is locked');
END;
--> statement-breakpoint
CREATE TRIGGER trg_items_no_replace BEFORE INSERT ON quotation_items
WHEN EXISTS (SELECT 1 FROM quotation_items AS i JOIN quotations AS o ON o.id = i.quotation_id WHERE i.id = NEW.id AND o.status <> 'draft')
BEGIN
  SELECT RAISE(ABORT, 'issued quotation is locked');
END;
--> statement-breakpoint
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE OF id, action, entity_type, entity_id, summary, changes, ip_hash, request_id, created_at ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit log is append-only');
END;
--> statement-breakpoint
-- Deleting a user empties this column. Nothing else may touch it
CREATE TRIGGER trg_audit_actor BEFORE UPDATE OF actor_id ON audit_logs
WHEN NEW.actor_id IS NOT NULL OR EXISTS (SELECT 1 FROM admin_users WHERE id = OLD.actor_id)
BEGIN
  SELECT RAISE(ABORT, 'audit log is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit log is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER trg_audit_no_replace BEFORE INSERT ON audit_logs
WHEN EXISTS (SELECT 1 FROM audit_logs WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'audit log is append-only');
END;
