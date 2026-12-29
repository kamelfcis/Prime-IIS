-- Rules that a schema file cannot express. Issued quotations and the audit log cannot be rewritten.
CREATE TRIGGER trg_quotations_locked BEFORE UPDATE OF reference, language, customer_company, customer_contact, customer_phone, customer_email, customer_address, currency, discount_bp, tax_bp, subtotal_minor, discount_minor, tax_minor, total_minor, issue_date, valid_until, lead_time, payment_terms, conditions, issued_snapshot, revision_of ON quotations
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
CREATE TRIGGER trg_quotations_no_delete BEFORE DELETE ON quotations
WHEN OLD.status <> 'draft'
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
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE OF id, action, entity_type, entity_id, summary, changes, ip_hash, request_id, created_at ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit log is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit log is append-only');
END;
