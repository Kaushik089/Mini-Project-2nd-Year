USE resolvenow;

-- Clean up duplicate department names if added by an earlier run and ensure all 10 canonical departments exist
DELETE d FROM departments d
LEFT JOIN complaints c ON c.department_id = d.id
LEFT JOIN users u ON u.department_id = d.id
WHERE d.name IN ('Water Supply Department', 'Sanitation Department')
  AND c.id IS NULL AND u.id IS NULL;

INSERT IGNORE INTO departments (name, head_name) VALUES
  ('IT Department', 'Campus IT & Network Cell'),
  ('Electrical Department', 'Electrical Engineering & Power Cell'),
  ('Civil Department', 'Civil Works & Plumbing Office'),
  ('Mechanical Department', 'Mechanical, HVAC & Lifts Office'),
  ('Hostel Department', 'Hostel Warden Administration'),
  ('Library Department', 'Central Library Administration'),
  ('Transport Department', 'Campus Transport & Parking Cell'),
  ('Maintenance Department', 'General Estate & Furniture Maintenance'),
  ('Medical Department', 'College Medical Infirmary & Emergency Desk'),
  ('Sanitation & Cleanliness', 'Campus Housekeeping & Hygiene');

ALTER TABLE users
  MODIFY COLUMN role ENUM('student', 'teacher', 'department_worker', 'medical_staff', 'admin') NOT NULL DEFAULT 'student';

CREATE TABLE IF NOT EXISTS complaint_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  complaint_id INT NOT NULL,
  changed_by INT NULL,
  action_type VARCHAR(60) NOT NULL,
  old_value VARCHAR(255) NULL,
  new_value VARCHAR(255) NULL,
  notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_history_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_history_user
    FOREIGN KEY (changed_by) REFERENCES users(id)
    ON DELETE SET NULL,
  INDEX idx_history_complaint (complaint_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  complaint_id INT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  severity ENUM('info', 'high', 'critical') NOT NULL DEFAULT 'info',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_notifications_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(id)
    ON DELETE CASCADE,
  INDEX idx_notifications_user_read (user_id, is_read)
);
