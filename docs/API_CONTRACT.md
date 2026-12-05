# ResolveNow API Contract (v2)

Base Backend URL: `http://localhost:5000`
Base ML Service URL: `http://127.0.0.1:8000`

## Departments
`IT Department`, `Electrical Department`, `Civil Department`, `Mechanical Department`, `Hostel Department`, `Library Department`, `Transport Department`, `Maintenance Department`, `Medical Department`, `Sanitation & Cleanliness`

## Priority Levels
`Critical` (Medical emergencies), `High`, `Medium`, `Low`

## Auth & Roles
- `POST /api/auth/register` (`student` | `teacher`)
- `POST /api/auth/login` (`student` | `teacher` | `department_worker` | `medical_staff` | `admin`)
- `GET /api/auth/me`

## ML Service (FastAPI)
- `GET /health`
- `GET /metrics` — real held-out test metrics for Department, Medical Urgency (`critical_recall`), and General Priority classifiers
- `POST /predict` — `{ title, description, is_emergency }` → `{ department, category, category_confidence, classification_source, department_confident, priority, priority_confidence, priority_source }`

## Student / Teacher Endpoints
- `GET /api/complaints/departments`
- `POST /api/complaints/preview` — AI department & priority suggestion before submission
- `POST /api/complaints` — `multipart/form-data` (`title`, `description`, `location`, `department_id`, `is_emergency`, `photo`)
- `GET /api/complaints/my`
- `GET /api/complaints/:id` and `GET /api/complaints/:id/history`

## Medical Staff & Department Worker Endpoints
- `GET /api/department/complaints`
- `PATCH /api/department/complaints/:id` — `multipart/form-data` (`status`, `priority`, `priority_reason`, `admin_remarks`, `treatment_details`, `attachment`)

## Notifications
- `GET /api/notifications/my`
- `PATCH /api/notifications/read-all`
- `PATCH /api/notifications/:id/read`

## Admin Endpoints
- `GET /api/admin/departments` and `GET /api/admin/staff`
- `GET /api/admin/complaints` and `PATCH /api/admin/complaints/:id`
- `GET /api/admin/analytics`
- `GET /api/admin/medical-monitoring`
- `GET /api/admin/ai-metrics`
