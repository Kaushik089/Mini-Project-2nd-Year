CREATE DATABASE IF NOT EXISTS resolvenow
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE resolvenow;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  roll_no VARCHAR(40) NULL,
  role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  head_name VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS complaints (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  department_id INT NULL,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  location VARCHAR(150) NULL,
  photo_path VARCHAR(255) NULL,
  predicted_category VARCHAR(80) NOT NULL,
  category_confidence DECIMAL(5, 4) NULL,
  predicted_priority ENUM('Low', 'Medium', 'High') NOT NULL DEFAULT 'Medium',
  priority_confidence DECIMAL(5, 4) NULL,
  priority_source ENUM('ml', 'rule_override', 'fallback') NOT NULL DEFAULT 'ml',
  status ENUM('Pending', 'In Progress', 'Resolved') NOT NULL DEFAULT 'Pending',
  admin_remarks TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_complaints_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_complaints_department
    FOREIGN KEY (department_id) REFERENCES departments(id)
    ON DELETE SET NULL,
  INDEX idx_complaints_user (user_id),
  INDEX idx_complaints_status (status),
  INDEX idx_complaints_priority (predicted_priority),
  INDEX idx_complaints_category (predicted_category)
);

INSERT IGNORE INTO departments (name, head_name) VALUES
  ('Hostel', 'Hostel Warden Office'),
  ('Wi-Fi', 'Campus IT & Network Cell'),
  ('Electricity', 'Electrical Maintenance Dept'),
  ('Water', 'Plumbing & Water Supply Dept'),
  ('Library', 'Central Library Administration'),
  ('Cleanliness', 'Campus Sanitation & Housekeeping');
