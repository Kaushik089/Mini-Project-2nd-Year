const PRIORITY_ITEMS = [
  {
    level: 'Critical',
    rule: 'Medical emergencies: unconsciousness, severe breathing difficulty, heavy bleeding, serious injuries.',
  },
  {
    level: 'High',
    rule: 'Urgent medical cases (high fever, severe pain) or campus outages, live wires, pipe bursts.',
  },
  {
    level: 'Medium',
    rule: 'Moderate medical consultation, slow Wi-Fi, faulty ACs, or recurring maintenance.',
  },
  {
    level: 'Low',
    rule: 'Routine medical queries, fitness certificates, minor furniture fixes, or general upkeep.',
  },
];

export default function PriorityLegend() {
  return (
    <div className="card legend-card">
      <h3 className="card-title">Priority &amp; Medical Triage Levels</h3>
      <p className="card-sub">
        AI assigns the department automatically and scores urgency separately for medical cases.
      </p>
      <div className="legend-list">
        {PRIORITY_ITEMS.map((item) => (
          <div key={item.level} className="legend-row">
            <span className={`badge badge-${item.level.toLowerCase()}`}>{item.level}</span>
            <span>{item.rule}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
