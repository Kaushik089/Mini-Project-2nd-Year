const STEPS = [
  {
    step: 'Step 1 · Report',
    title: 'Submit Complaint',
    detail: 'Describe the campus issue and optionally attach a photo from your phone or laptop.',
  },
  {
    step: 'Step 2 · Classify',
    title: 'AI Department & Priority',
    detail: 'NLP routes across 12 campus departments and scores Medical urgency (Critical to Low).',
  },
  {
    step: 'Step 3 · Route',
    title: 'Assigned to Department',
    detail: 'High-priority issues rise to the top of the admin queue for faster action.',
  },
  {
    step: 'Step 4 · Track',
    title: 'Live Status Updates',
    detail: 'Follow progress from Pending to In Progress and Resolved in one dashboard.',
  },
];

export default function HowItWorks() {
  return (
    <section>
      <h1 className="hero-title">Report campus issues in seconds. Track them until resolved.</h1>
      <p className="hero-sub">
        ResolveNow replaces scattered messages and paper slips with automatic department routing
        and transparent status tracking.
      </p>
      <div className="steps-grid">
        {STEPS.map((item) => (
          <div key={item.step} className="step-card">
            <div className="step-num">{item.step}</div>
            <h3>{item.title}</h3>
            <p>{item.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
