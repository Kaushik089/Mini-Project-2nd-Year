USE resolvenow;

ALTER TABLE complaints
  ADD COLUMN upvotes_count INT NOT NULL DEFAULT 1 AFTER is_emergency;

CREATE TABLE IF NOT EXISTS complaint_upvotes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL,
  user_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_complaint_upvote (complaint_id, user_id),
  CONSTRAINT fk_upvotes_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_upvotes_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
);
