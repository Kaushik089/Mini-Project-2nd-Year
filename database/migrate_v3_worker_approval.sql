USE resolvenow;

ALTER TABLE users
  ADD COLUMN approval_status ENUM('approved', 'pending', 'rejected') NOT NULL DEFAULT 'approved'
  AFTER department_id;
