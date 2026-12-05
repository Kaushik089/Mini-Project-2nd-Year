import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api/client';
import LoadingSkeleton from '../components/LoadingSkeleton';
import SaveConfirm, { useSaveFeedback } from '../components/SaveConfirm';
import PhotoDialog from '../components/PhotoDialog';

const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
const STATUSES = ['Pending', 'In Progress', 'Resolved'];

const MEDICAL_SAFETY_NOTE =
  'In case of a medical emergency, immediately contact the college medical department and call an ambulance. Do not rely solely on the complaint management system for emergency medical assistance.';

export default function MedicalDashboardPage() {
  const [complaints, setComplaints] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [filters, setFilters] = useState({ priority: '', status: '' });
  const [drafts, setDrafts] = useState({});
  const [files, setFiles] = useState({});
  const fileInputRefs = useRef({});
  const [historyMap, setHistoryMap] = useState({});
  const [openHistoryId, setOpenHistoryId] = useState(null);
  const [historyLoadingId, setHistoryLoadingId] = useState(null);
  const [activePhoto, setActivePhoto] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const { savedId, savedLabel, savedTone, markSaved } = useSaveFeedback();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadMedicalData(activeFilters = filters) {
    setError('');
    try {
      const qs = new URLSearchParams();
      qs.set('scope', 'medical');
      if (activeFilters.priority) qs.set('priority', activeFilters.priority);
      if (activeFilters.status) qs.set('status', activeFilters.status);
      const query = qs.toString() ? `?${qs.toString()}` : '';

      const [compData, notifData] = await Promise.all([
        apiRequest(`/api/department/complaints${query}`),
        apiRequest('/api/notifications/my'),
      ]);

      const rows = compData.complaints || [];
      setComplaints(rows);
      setNotifications(notifData.notifications || []);

      const nextDrafts = {};
      for (const row of rows) {
        nextDrafts[row.id] = {
          status: row.status,
          priority: row.predicted_priority,
          priority_reason: '',
          admin_remarks: row.admin_remarks || '',
          treatment_details: row.treatment_details || '',
        };
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMedicalData(filters);
  }, [filters.priority, filters.status]);

  function updateDraft(id, key, val) {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], [key]: val },
    }));
  }

  async function handleSave(id) {
    const draft = drafts[id];
    const row = complaints.find((c) => c.id === id);
    if (!draft) return;

    const changed =
      !row ||
      draft.status !== row.status ||
      draft.priority !== row.predicted_priority ||
      Boolean(draft.priority_reason?.trim()) ||
      (draft.admin_remarks || '') !== (row.admin_remarks || '') ||
      (draft.treatment_details || '') !== (row.treatment_details || '') ||
      Boolean(files[id]);

    if (!changed) {
      markSaved(id, 'No changes', 'neutral');
      return;
    }

    setSavingId(id);
    setError('');

    try {
      const formData = new FormData();
      formData.append('status', draft.status);
      formData.append('priority', draft.priority);
      if (draft.priority_reason.trim()) {
        formData.append('priority_reason', draft.priority_reason.trim());
      }
      formData.append('admin_remarks', draft.admin_remarks);
      formData.append('treatment_details', draft.treatment_details);
      if (files[id]) {
        formData.append('attachment', files[id]);
      }

      await apiRequest(`/api/department/complaints/${id}`, {
        method: 'PATCH',
        body: formData,
      });

      setFiles((prev) => ({ ...prev, [id]: null }));
      if (fileInputRefs.current[id]) {
        fileInputRefs.current[id].value = '';
      }
      if (openHistoryId === id) {
        const hist = await apiRequest(`/api/complaints/${id}/history`);
        setHistoryMap((prev) => ({ ...prev, [id]: hist.history || [] }));
      }
      await loadMedicalData(filters);
      markSaved(id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  }

  async function toggleHistory(id) {
    if (openHistoryId === id) {
      setOpenHistoryId(null);
      return;
    }
    setOpenHistoryId(id);
    setHistoryLoadingId(id);
    try {
      const hist = await apiRequest(`/api/complaints/${id}/history`);
      setHistoryMap((prev) => ({ ...prev, [id]: hist.history || [] }));
    } catch (err) {
      setOpenHistoryId((prev) => (prev === id ? null : prev));
      setError(err.message);
    } finally {
      setHistoryLoadingId((prev) => (prev === id ? null : prev));
    }
  }

  async function markAllRead() {
    setError('');
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch (err) {
      setError(err.message);
    }
  }

  const criticalCount = complaints.filter((c) => c.predicted_priority === 'Critical').length;
  const highCount = complaints.filter((c) => c.predicted_priority === 'High').length;
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;
  const unreadNotifs = notifications.filter((n) => !n.is_read);

  return (
    <div className="admin-stack">
      <div>
        <h1 className="page-title">Medical Department Dashboard</h1>
        <p className="form-sub">
          Critical emergencies are prioritized first. Manage triage, treatment notes, attachments, and history.
        </p>
      </div>

      <div className="medical-safety-banner" role="alert">
        <strong>Medical Safety Note:</strong> {MEDICAL_SAFETY_NOTE}
      </div>

      {error && <div className="error-box" role="alert">{error}</div>}

      <section className="kpi-grid" aria-label="Medical metrics">
        <div className="kpi-box">
          <span className="kpi-label">Total Medical Cases</span>
          <strong className="kpi-value">{complaints.length}</strong>
        </div>
        <div className="kpi-box kpi-box-critical">
          <span className="kpi-label">Critical / Emergency</span>
          <strong className="kpi-value kpi-critical">{criticalCount}</strong>
        </div>
        <div className="kpi-box">
          <span className="kpi-label">High Priority</span>
          <strong className="kpi-value kpi-danger">{highCount}</strong>
        </div>
        <div className="kpi-box">
          <span className="kpi-label">Resolved</span>
          <strong className="kpi-value kpi-success">{resolvedCount}</strong>
        </div>
      </section>

      {unreadNotifs.length > 0 && (
        <section className="card">
          <div className="toolbar" style={{ marginBottom: '0.6rem' }}>
            <h2 className="card-title">Alerts &amp; Notifications ({unreadNotifs.length} unread)</h2>
            <button type="button" className="btn btn-outline" onClick={markAllRead}>
              Mark All Read
            </button>
          </div>
          <div className="notif-list">
            {unreadNotifs.slice(0, 5).map((n) => (
              <div key={n.id} className={`notif-item notif-${n.severity || 'info'}`}>
                <strong>{n.title}</strong>
                <span>{n.message}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <div className="toolbar">
          <h2 className="card-title">Medical Triage Queue</h2>
          <div className="filter-group">
            <select
              aria-label="Filter medical complaints by priority"
              value={filters.priority}
              onChange={(e) => setFilters((prev) => ({ ...prev, priority: e.target.value }))}
            >
              <option value="">All Priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter medical complaints by status"
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
            >
              <option value="">All Statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : complaints.length === 0 ? (
          <div className="empty-state-inline">
            <strong>No medical complaints match these filters</strong>
            <p className="muted-text">Adjust priority or status filters to inspect other cases.</p>
          </div>
        ) : (
          <div className="complaint-list">
            {complaints.map((row) => {
              const draft = drafts[row.id] || {};
              const isCritical = row.predicted_priority === 'Critical';
              return (
                <div
                  key={row.id}
                  className={`complaint-item complaint-status-${row.status.toLowerCase().replace(/\s+/g, '-')} ${
                    isCritical && row.status !== 'Resolved' ? 'complaint-critical' : ''
                  }`}
                >
                  <div className="complaint-top">
                    <div>
                      <strong>{row.title}</strong>
                      <div className="cell-meta">
                        Reporter: {row.student_name} ({row.reporter_role || 'student'}) ·{' '}
                        {row.location || 'Campus'} · {new Date(row.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div className="complaint-meta">
                      {row.upvotes_count > 1 && (
                        <span className="badge badge-status-in-progress">
                          {row.upvotes_count} affected
                        </span>
                      )}
                      <span className={`badge badge-${(row.predicted_priority || 'medium').toLowerCase()}`}>
                        {row.predicted_priority}
                      </span>
                      <span className={`badge badge-status-${row.status.toLowerCase().replace(/\s+/g, '-')}`}>
                        {row.status}
                      </span>
                    </div>
                  </div>

                  <p className="complaint-desc">{row.description}</p>

                  <div className="med-edit-grid">
                    <div className="field">
                      <label htmlFor={`m-status-${row.id}`}>Status</label>
                      <select
                        id={`m-status-${row.id}`}
                        value={draft.status || 'Pending'}
                        onChange={(e) => updateDraft(row.id, 'status', e.target.value)}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor={`m-priority-${row.id}`}>Manual Priority</label>
                      <select
                        id={`m-priority-${row.id}`}
                        value={draft.priority || 'Medium'}
                        onChange={(e) => updateDraft(row.id, 'priority', e.target.value)}
                      >
                        {PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor={`m-reason-${row.id}`}>Priority Change Note (optional)</label>
                      <input
                        id={`m-reason-${row.id}`}
                        type="text"
                        placeholder="Reason if priority changed"
                        value={draft.priority_reason || ''}
                        onChange={(e) => updateDraft(row.id, 'priority_reason', e.target.value)}
                      />
                    </div>

                    <div className="field">
                      <label htmlFor={`m-file-${row.id}`}>Supporting Photo / Document</label>
                      <input
                        ref={(el) => {
                          fileInputRefs.current[row.id] = el;
                        }}
                        id={`m-file-${row.id}`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(e) =>
                          setFiles((prev) => ({ ...prev, [row.id]: e.target.files?.[0] || null }))
                        }
                      />
                    </div>
                  </div>

                  <div className="med-edit-grid">
                    <div className="field">
                      <label htmlFor={`m-remarks-${row.id}`}>Medical Staff Remarks</label>
                      <input
                        id={`m-remarks-${row.id}`}
                        type="text"
                        placeholder="Triage assessment or notes..."
                        value={draft.admin_remarks || ''}
                        onChange={(e) => updateDraft(row.id, 'admin_remarks', e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`m-treatment-${row.id}`}>Treatment / Resolution Details</label>
                      <input
                        id={`m-treatment-${row.id}`}
                        type="text"
                        placeholder="First aid given, prescription, or hospital referral..."
                        value={draft.treatment_details || ''}
                        onChange={(e) => updateDraft(row.id, 'treatment_details', e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="complaint-actions-row">
                    <button
                      type="button"
                      className="btn btn-save"
                      disabled={savingId === row.id}
                      onClick={() => handleSave(row.id)}
                    >
                      {savingId === row.id ? 'Saving...' : 'Save Medical Update'}
                    </button>
                    <SaveConfirm visible={savedId === row.id} label={savedLabel} tone={savedTone} />
                    {row.photo_path && (
                      <button
                        type="button"
                        className="link-btn photo-link"
                        onClick={() => setActivePhoto({ title: row.title, src: row.photo_path })}
                      >
                        Reporter photo
                      </button>
                    )}
                    {row.resolution_attachment_path && (
                      <a
                        href={row.resolution_attachment_path}
                        target="_blank"
                        rel="noreferrer"
                        className="photo-link"
                      >
                        Uploaded medical document
                      </a>
                    )}
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => toggleHistory(row.id)}
                    >
                      {openHistoryId === row.id ? 'Hide History' : 'Complaint History'}
                    </button>
                  </div>

                  {openHistoryId === row.id && (
                    <div className="history-panel">
                      {historyLoadingId === row.id ? (
                        <span className="muted-text">Loading history...</span>
                      ) : (historyMap[row.id] || []).length === 0 ? (
                        <span className="muted-text">No history entries yet.</span>
                      ) : (
                        historyMap[row.id].map((h) => (
                          <div key={h.id} className="history-row">
                            <span className="history-action">{h.action_type.replace(/_/g, ' ')}</span>
                            <span>
                              {h.old_value ? `${h.old_value} -> ` : ''}
                              {h.new_value || h.notes}
                            </span>
                            <span className="history-time">
                              {h.changed_by_name || 'System'} · {new Date(h.created_at).toLocaleString()}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <PhotoDialog photo={activePhoto} onClose={() => setActivePhoto(null)} />
    </div>
  );
}
