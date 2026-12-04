# ResolveNow End-to-End Test Checklist (v2)

| ID | Feature | Steps | Expected Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| TC-01 | Student & Teacher Registration | Register as `Student` and `Teacher` at `/register` | Accounts saved in `users`, JWT issued, redirected to `/student` | Passed |
| TC-02 | Role-Based Login | Sign in as `admin`, `medical_staff`, `department_worker`, `teacher`, `student` | Redirects to `/admin`, `/medical`, `/worker`, `/student` | Passed |
| TC-03 | Dual ML Classification | Run `train.py` & `test_predict.py` across 10 departments + 4 medical levels | 10-dept `calibrated_linear_svc` (`0.7471` acc) & Medical `critical_recall` (`0.875`); 14 smoke tests pass | Passed |
| TC-04 | AI Routing & User Correction | Type complaint -> preview suggested dept -> override dropdown -> submit | Routed to selected dept; `user_corrected_department` tracked for AI metrics | Passed |
| TC-05 | Medical Safety Note & Emergency | Select `Medical Department` & check emergency box | Displays mandatory emergency ambulance notice & saves as `Critical` | Passed |
| TC-06 | Department Worker Notifications | Submit complaint for `IT Department`, log in as `itworker@college.edu` | Worker receives unread notification & sees complaint in `/worker` | Passed |
| TC-07 | Medical Dashboard & History | Log in as `medical@college.edu`, update status/priority/treatment + upload file | Priority changes logged in `complaint_history`; `Critical` stays pinned at top | Passed |
| TC-08 | Admin Medical Monitoring | Log in as `admin@college.edu`, inspect Medical Monitoring & AI Performance | Displays unresolved emergencies, avg resolution time, priority changes, & ML metrics | Passed |
| TC-09 | UI Craft & Production Build | Run `impeccable.exe detect` and `npm run build` in `frontend/` | `[]` zero detector findings; Vite production build succeeds (`926ms`) | Passed |
