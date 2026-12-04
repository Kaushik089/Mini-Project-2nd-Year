CREATE DATABASE IF NOT EXISTS resolvenow
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE resolvenow;

CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  head_name VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  roll_no VARCHAR(40) NULL,
  role ENUM('student', 'teacher', 'department_worker', 'medical_staff', 'admin') NOT NULL DEFAULT 'student',
  department_id INT NULL,
  approval_status ENUM('approved', 'pending', 'rejected') NOT NULL DEFAULT 'approved',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_department
    FOREIGN KEY (department_id) REFERENCES departments(id)
    ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS complaints (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  department_id INT NULL,
  assigned_staff_id INT NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  location VARCHAR(150) NULL,
  photo_path VARCHAR(255) NULL,
  resolution_attachment_path VARCHAR(255) NULL,
  predicted_category VARCHAR(80) NOT NULL,
  category_confidence DECIMAL(5, 4) NULL,
  classification_source ENUM('ml', 'fallback', 'user_selected', 'user_emergency') NOT NULL DEFAULT 'ml',
  user_corrected_department TINYINT(1) NOT NULL DEFAULT 0,
  is_emergency TINYINT(1) NOT NULL DEFAULT 0,
  upvotes_count INT NOT NULL DEFAULT 1,
  predicted_priority ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
  priority_confidence DECIMAL(5, 4) NULL,
  priority_source ENUM('ml', 'rule_override', 'fallback', 'user_emergency', 'staff_manual') NOT NULL DEFAULT 'ml',
  status ENUM('Pending', 'In Progress', 'Resolved') NOT NULL DEFAULT 'Pending',
  admin_remarks TEXT NULL,
  treatment_details TEXT NULL,
  resolved_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_complaints_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_complaints_department
    FOREIGN KEY (department_id) REFERENCES departments(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_complaints_assigned_staff
    FOREIGN KEY (assigned_staff_id) REFERENCES users(id)
    ON DELETE SET NULL,
  INDEX idx_complaints_user (user_id),
  INDEX idx_complaints_dept (department_id),
  INDEX idx_complaints_status (status),
  INDEX idx_complaints_priority (predicted_priority),
  INDEX idx_complaints_category (predicted_category)
);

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
  ('Sanitation & Cleanliness', 'Campus Housekeeping & Hygiene'),
  ('Security Department', 'Campus Security & Gate Control'),
  ('Fire Department', 'Campus Fire & Safety Response Cell');
