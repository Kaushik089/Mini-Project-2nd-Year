export default function LoadingSkeleton({ rows = 3, compact = false }) {
  return (
    <div className={`skeleton-list ${compact ? 'is-compact' : ''}`} role="status" aria-label="Loading content">
      {Array.from({ length: rows }, (_, idx) => (
        <div key={idx} className="skeleton-card">
          <div className="skeleton-row-top">
            <span className="skeleton-bar skeleton-title" />
            <span className="skeleton-bar skeleton-pill" />
          </div>
          <span className="skeleton-bar skeleton-line" />
          {!compact && <span className="skeleton-bar skeleton-line-short" />}
        </div>
      ))}
    </div>
  );
}
