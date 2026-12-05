import HowItWorks from '../components/HowItWorks';
import PriorityLegend from '../components/PriorityLegend';

const DEPARTMENTS = [
  'IT Department',
  'Electrical Department',
  'Civil Department',
  'Mechanical Department',
  'Hostel Department',
  'Library Department',
  'Transport Department',
  'Maintenance Department',
  'Medical Department',
  'Sanitation & Cleanliness',
  'Security Department',
  'Fire Department',
];

const ROLES = [
  {
    title: 'Students & Faculty',
    detail:
      'Submit campus or medical issues with optional photos, review AI routing suggestions, and track live status and history.',
  },
  {
    title: 'Department Workers',
    detail:
      'View queue items routed to their specific department, update progress, add resolution remarks, and upload proof.',
  },
  {
    title: 'Medical Staff',
    detail:
      'Dedicated Medical Desk prioritizing Critical emergencies first, with triage priority overrides, treatment notes, and attachments.',
  },
  {
    title: 'Campus Admin',
    detail:
      'Full campus monitoring, medical SLA tracking, staff reassignment, analytics, and ML classification accuracy metrics.',
  },
];

export default function AboutPage() {
  return (
    <div className="admin-stack">
      <div className="card">
        <HowItWorks />
      </div>

      <div className="portal-grid about-grid">
        <div className="card">
          <h2 className="card-title">12 Campus Departments Covered</h2>
          <p className="card-sub">
            Complaints are automatically routed using calibrated NLP classification with rule-based
            safety fallbacks.
          </p>
          <div className="dept-chip-grid">
            {DEPARTMENTS.map((dept) => (
              <span key={dept} className="dept-tag">
                {dept}
              </span>
            ))}
          </div>
        </div>

        <PriorityLegend />
      </div>

      <section className="card">
        <h2 className="card-title">Roles &amp; Dashboards</h2>
        <p className="card-sub">
          Each user role gets a focused workspace while keeping complaint history transparent
          end-to-end.
        </p>
        <div className="steps-grid">
          {ROLES.map((role) => (
            <div key={role.title} className="step-card">
              <h3>{role.title}</h3>
              <p>{role.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
