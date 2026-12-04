const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

async function getDeptId(name) {
  const [rows] = await pool.query('SELECT id FROM departments WHERE name = ? LIMIT 1', [name]);
  return rows[0]?.id || null;
}

async function upsertUser(name, email, password, rollNo, role, departmentId = null) {
  const hash = await bcrypt.hash(password, 10);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, roll_no, role, department_id)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       password_hash = VALUES(password_hash),
       role = VALUES(role),
       department_id = VALUES(department_id)`,
    [name, email, hash, rollNo, role, departmentId]
  );
}

const DEPARTMENT_STAFF = [
  ['IT Department', 'IT Support Staff', 'itworker@college.edu', 'department_worker'],
  ['Electrical Department', 'Electrical Staff', 'elecworker@college.edu', 'department_worker'],
  ['Civil Department', 'Civil Works Staff', 'civilworker@college.edu', 'department_worker'],
  ['Mechanical Department', 'Mechanical Staff', 'mechworker@college.edu', 'department_worker'],
  ['Hostel Department', 'Hostel Warden Staff', 'hostelworker@college.edu', 'department_worker'],
  ['Library Department', 'Library Staff', 'libraryworker@college.edu', 'department_worker'],
  ['Transport Department', 'Transport Staff', 'transportworker@college.edu', 'department_worker'],
  ['Maintenance Department', 'Maintenance Staff', 'maintworker@college.edu', 'department_worker'],
  ['Medical Department', 'Dr. Meera', 'medical@college.edu', 'medical_staff'],
  ['Sanitation & Cleanliness', 'Sanitation Staff', 'sanitationworker@college.edu', 'department_worker'],
  ['Security Department', 'Campus Security Staff', 'securityworker@college.edu', 'department_worker'],
  ['Fire Department', 'Fire Safety Officer', 'fireworker@college.edu', 'department_worker'],
];

async function seedUsers() {
  await upsertUser('Campus Admin', 'admin@college.edu', 'admin123', null, 'admin', null);
  await upsertUser('Demo Student', 'student@college.edu', 'student123', '0123456789', 'student', null);
  await upsertUser('Demo Teacher', 'teacher@college.edu', 'teacher123', 'FAC-101', 'teacher', null);

  for (const [deptName, staffName, email, role] of DEPARTMENT_STAFF) {
    const deptId = await getDeptId(deptName);
    const pwd = role === 'medical_staff' ? 'medical123' : 'worker123';
    await upsertUser(staffName, email, pwd, null, role, deptId);
  }

  console.log('Seeded accounts for Admin, Student, Teacher, Medical Staff, and all 12 department workers.');
}

seedUsers()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
  });
