USE resolvenow;

INSERT INTO users (name, email, password_hash, roll_no, role)
SELECT 'Demo Student', 'student@college.edu', '$2b$10$8K1p/a0dL1LXMIgoEDFrwOfMQ5F0i1sG6bO0lQ1l4N3d6r8w0H5iK', '0123456789', 'student'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'student@college.edu');

INSERT INTO complaints (
  user_id, department_id, title, description, location,
  predicted_category, category_confidence, classification_source,
  is_emergency, predicted_priority, priority_confidence, priority_source, status
)
SELECT
  u.id,
  d.id,
  seed.title,
  seed.description,
  seed.location,
  seed.category,
  seed.cat_conf,
  seed.cls_src,
  seed.is_emerg,
  seed.priority,
  seed.pri_conf,
  seed.pri_src,
  seed.status
FROM (
  SELECT 'Student fainted in Academic Block 2' AS title,
         'Student became unconscious near corridor staircase and needs immediate medical aid' AS description,
         'Academic Block 2' AS location,
         'Medical Department' AS category, 0.9400 AS cat_conf, 'ml' AS cls_src, 1 AS is_emerg,
         'Critical' AS priority, 0.9800 AS pri_conf, 'rule_override' AS pri_src, 'Pending' AS status
  UNION ALL
  SELECT 'High fever and dizziness in Hostel B',
         'Student has 103F fever since morning and requires urgent doctor consultation',
         'Hostel B, Room 108',
         'Medical Department', 0.9100, 'ml', 0, 'High', 0.8900, 'ml', 'In Progress'
  UNION ALL
  SELECT 'Routine first aid bandage request',
         'Need fresh dressing and antiseptic ointment for minor paper cut',
         'Medical Infirmary',
         'Medical Department', 0.8800, 'ml', 0, 'Low', 0.8500, 'ml', 'Pending'
  UNION ALL
  SELECT 'College bus tire puncture on Route 3',
         'Morning shuttle bus stuck near gate 2 with flat front tire',
         'Campus Gate 2',
         'Transport Department', 0.9000, 'ml', 0, 'High', 0.8200, 'ml', 'Pending'
  UNION ALL
  SELECT 'Elevator stuck on 3rd floor',
         'Main academic block lift stopped working with door jammed',
         'Academic Block 1',
         'Mechanical Department', 0.8700, 'ml', 0, 'High', 0.8800, 'rule_override', 'In Progress'
) AS seed
JOIN users u ON u.email = 'student@college.edu'
JOIN departments d ON d.name = seed.category
WHERE NOT EXISTS (
  SELECT 1 FROM complaints c WHERE c.title = seed.title AND c.user_id = u.id
);
