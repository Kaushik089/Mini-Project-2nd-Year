# ResolveNow API Contract (Shared Across Teams)

Base Backend URL: `http://localhost:5000`
Base ML Service URL: `http://127.0.0.1:8000`

---

## 1. Auth Endpoints (Express)

### `POST /api/auth/register`
Request JSON:
```json
{
  "name": "Aryan Yadav",
  "email": "aryan@college.edu",
  "password": "password123",
  "roll_no": "12515500100"
}
```
Response `201`:
```json
{
  "token": "<jwt>",
  "user": { "id": 1, "name": "Aryan Yadav", "email": "aryan@college.edu", "roll_no": "12515500100", "role": "student" }
}
```

### `POST /api/auth/login`
Request JSON:
```json
{
  "email": "aryan@college.edu",
  "password": "password123"
}
```
Response `200`: `{ "token": "<jwt>", "user": { ... } }`

### `GET /api/auth/me`
Header: `Authorization: Bearer <jwt>`
Response `200`: `{ "user": { "id": 1, "name": "...", "email": "...", "roll_no": "...", "role": "student" } }`

---

## 2. ML Service Endpoint (FastAPI — Surendra)

### `POST /predict`
Request JSON:
```json
{
  "title": "Sparking switchboard in Hostel Block B",
  "description": "Electric sparks coming out of 2nd floor corridor switchboard"
}
```
Response `200`:
```json
{
  "category": "Electricity",
  "category_confidence": 0.91,
  "priority": "High",
  "priority_confidence": 0.95,
  "priority_source": "rule_override"
}
```
Valid categories: `Hostel`, `Wi-Fi`, `Electricity`, `Water`, `Library`, `Cleanliness`
Valid priorities: `Low`, `Medium`, `High`

---

## 3. Student Complaint Endpoints (Express — Day 2)

### `POST /api/complaints`
Header: `Authorization: Bearer <jwt>`
Content-Type: `multipart/form-data`
Fields: `title` (string), `description` (string), `location` (optional string), `photo` (optional file)
Response `201`:
```json
{
  "complaint": {
    "id": 10,
    "title": "...",
    "description": "...",
    "location": "Block D",
    "photo_path": "/uploads/1732888000-photo.jpg",
    "predicted_category": "Wi-Fi",
    "category_confidence": 0.89,
    "predicted_priority": "Medium",
    "priority_confidence": 0.84,
    "priority_source": "ml",
    "department_name": "Wi-Fi",
    "status": "Pending",
    "created_at": "..."
  }
}
```

### `GET /api/complaints/my`
Header: `Authorization: Bearer <jwt>`
Response `200`: `{ "complaints": [ ... ] }`

---

## 4. Admin Endpoints (Express — Day 3)

### `GET /api/admin/complaints?category=&priority=&status=`
Header: `Authorization: Bearer <admin-jwt>`
Sorted by priority (`High` → `Medium` → `Low`), then newest first.

### `PATCH /api/admin/complaints/:id`
Header: `Authorization: Bearer <admin-jwt>`
Request JSON:
```json
{
  "status": "In Progress",
  "department_id": 3,
  "admin_remarks": "Electrician dispatched"
}
```

### `GET /api/admin/analytics`
Header: `Authorization: Bearer <admin-jwt>`
Response `200`:
```json
{
  "summary": { "total": 24, "pending": 8, "in_progress": 6, "resolved": 10, "high_priority": 5 },
  "by_category": [{ "category": "Wi-Fi", "count": 7 }],
  "by_priority": [{ "priority": "High", "count": 5 }]
}
```
