import { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import LoadingSkeleton from '../components/LoadingSkeleton';
import SaveConfirm, { useSaveFeedback } from '../components/SaveConfirm';
import PhotoDialog from '../components/PhotoDialog';

const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
const STATUSES = ['Pending', 'In Progress', 'Resolved'];
const PAGE_SIZE = 10;

function csvCell(val) {
  const str = String(val ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

function formatDuration(minutes) {
  if (minutes === null || minutes === undefined) return '—';
  if (minutes < 60) return `${minutes} min`;
  return `${(minutes / 60).toFixed(1)} hrs`;
}

export default function AdminDashboardPage() {
  const [complaints, setComplaints] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [medicalData, setMedicalData] = useState(null);
  const [aiMetrics, setAiMetrics] = useState(null);
  const [workerRequests, setWorkerRequests] = useState([]);
  const [requestDepts, setRequestDepts] = useState({});
  const [actionUserId, setActionUserId] = useState(null);

  const [filters, setFilters] = useState({ category: '', priority: '', status: '', q: '' });
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState({});
  const [historyMap, setHistoryMap] = useState({});
  const [openHistoryId, setOpenHistoryId] = useState(null);
  const [historyLoadingId, setHistoryLoadingId] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const { savedId, savedLabel, savedTone, markSaved } = useSaveFeedback();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activePhoto, setActivePhoto] = useState(null);
  const [insightTab, setInsightTab] = useState('distribution');
  const [insightsExpanded, setInsightsExpanded] = useState(true);

  async function loadDashboard(activeFilters = filters) {
    setError('');
    try {
      const qs = new URLSearchParams();
      if (activeFilters.category) qs.set('category', activeFilters.category);
      if (activeFilters.priority) qs.set('priority', activeFilters.priority);
      if (activeFilters.status) qs.set('status', activeFilters.status);
      if (activeFilters.q) qs.set('q', activeFilters.q);

      const query = qs.toString() ? `?${qs.toString()}` : '';
      const [compData, deptData, staffData, statsData, medData, mlData, reqData] = await Promise.all([
        apiRequest(`/api/admin/complaints${query}`),
        apiRequest('/api/admin/departments'),
        apiRequest('/api/admin/staff'),
        apiRequest('/api/admin/analytics'),
        apiRequest('/api/admin/medical-monitoring'),
        apiRequest('/api/admin/ai-metrics'),
        apiRequest('/api/admin/worker-requests'),
      ]);

      const rows = compData.complaints || [];
      setComplaints(rows);
      setDepartments(deptData.departments || []);
      setStaffList(staffData.staff || []);
      setAnalytics(statsData);
      setMedicalData(medData);
      setAiMetrics(mlData);
      const reqRows = reqData.requests || [];
      setWorkerRequests(reqRows);

      const nextReqDepts = {};
      for (const reqUser of reqRows) {
        nextReqDepts[reqUser.id] = reqUser.department_id ? String(reqUser.department_id) : '';
      }
      setRequestDepts(nextReqDepts);

      const nextDrafts = {};
      for (const row of rows) {
        nextDrafts[row.id] = {
          status: row.status,
          priority: row.predicted_priority,
          department_id: row.department_id ? String(row.department_id) : '',
          assigned_staff_id: row.assigned_staff_id ? String(row.assigned_staff_id) : '',
          admin_remarks: row.admin_remarks || '',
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
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.q === searchInput.trim() ? prev : { ...prev, q: searchInput.trim() }));
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
    loadDashboard(filters);
  }, [filters.category, filters.priority, filters.status, filters.q]);

  function updateDraft(id, field, value) {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], [field]: value },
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
      (draft.department_id || '') !== (row.department_id ? String(row.department_id) : '') ||
      (draft.assigned_staff_id || '') !== (row.assigned_staff_id ? String(row.assigned_staff_id) : '') ||
      (draft.admin_remarks || '') !== (row.admin_remarks || '');

    if (!changed) {
      markSaved(id, 'No changes', 'neutral');
      return;
    }

    setSavingId(id);
    setError('');

    try {
      await apiRequest(`/api/admin/complaints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: draft.status,
          priority: draft.priority,
          department_id: draft.department_id ? Number(draft.department_id) : null,
          assigned_staff_id: draft.assigned_staff_id ? Number(draft.assigned_staff_id) : null,
          admin_remarks: draft.admin_remarks,
        }),
      });
      if (openHistoryId === id) {
        const hist = await apiRequest(`/api/complaints/${id}/history`);
        setHistoryMap((prev) => ({ ...prev, [id]: hist.history || [] }));
      }
      await loadDashboard(filters);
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

  async function handleWorkerRequest(userId, action) {
    setActionUserId(userId);
    setError('');
    try {
      await apiRequest(`/api/admin/worker-requests/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          action,
          department_id: requestDepts[userId] ? Number(requestDepts[userId]) : undefined,
        }),
      });
      await loadDashboard(filters);
    } catch (err) {
      setError(err.message);
    } finally {
      setActionUserId(null);
    }
  }

  function handleExportCsv() {
    const headers = [
      'ID',
      'Title',
      'Description',
      'Location',
      'Department',
      'Priority',
      'Status',
      'Affected Count',
      'Reporter',
      'Role',
      'Roll/ID',
      'Assigned Staff',
      'Remarks',
      'Treatment Details',
      'Created At',
      'Resolved At',
    ];
    const lines = [
      headers.map(csvCell).join(','),
      ...complaints.map((r) =>
        [
          r.id,
          r.title,
          r.description,
          r.location || '',
          r.department_name || r.predicted_category,
          r.predicted_priority,
          r.status,
          r.upvotes_count || 1,
          r.student_name,
          r.reporter_role || 'student',
          r.roll_no || r.student_email,
          r.assigned_staff_name || 'Unassigned',
          r.admin_remarks || '',
          r.treatment_details || '',
          r.created_at ? new Date(r.created_at).toISOString() : '',
          r.resolved_at ? new Date(r.resolved_at).toISOString() : '',
        ]
          .map(csvCell)
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `resolvenow-complaints-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function openPhoto(row) {
    setActivePhoto({ title: row.title, src: row.photo_path });
  }

  const summary = analytics?.summary || {
    total: 0,
    critical_priority: 0,
    high_priority: 0,
    pending: 0,
    in_progress: 0,
    resolved: 0,
  };
  const maxCategoryCount = Math.max(
    1,
    ...(analytics?.by_category || []).map((item) => item.count)
  );
  const medSummary = medicalData?.summary || {};
  const modelMetrics = aiMetrics?.model_metrics;
  const liveCls = aiMetrics?.live_classification;
  const totalPages = Math.max(1, Math.ceil(complaints.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedComplaints = complaints.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  return (
    <div className="admin-stack">
      <div>
        <h1 className="page-title">Admin Complaint &amp; Monitoring Console</h1>
        <p className="form-sub">
          Monitor campus complaints, medical emergencies, staff assignments, and AI classification metrics.
        </p>
      </div>

      {error && <div className="error-box" role="alert">{error}</div>}

      {workerRequests.length > 0 && (
        <section className="card">
          <div className="toolbar">
            <div>
              <h2 className="card-title">
                Worker Account Approval Requests (
                {workerRequests.filter((r) => r.approval_status === 'pending').length} pending)
              </h2>
              <p className="card-sub" style={{ marginBottom: 0 }}>
                Approve or reject staff registration requests before they can sign in.
              </p>
            </div>
          </div>

          <div className="table-wrap" tabIndex={0}>
            <table className="admin-table" aria-label="Worker account approval requests">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Staff ID</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {workerRequests.map((reqUser) => (
                  <tr key={reqUser.id}>
                    <td>
                      <div className="cell-title">{reqUser.name}</div>
                      <div className="cell-meta">{reqUser.email}</div>
                    </td>
                    <td>{reqUser.roll_no || '—'}</td>
                    <td>
                      <select
                        aria-label={`Department for ${reqUser.name}`}
                        value={requestDepts[reqUser.id] || ''}
                        onChange={(e) =>
                          setRequestDepts((prev) => ({ ...prev, [reqUser.id]: e.target.value }))
                        }
                      >
                        <option value="">Select department</option>
                        {departments.map((d) => (
                          <option key={d.id} value={String(d.id)}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          reqUser.approval_status === 'rejected'
                            ? 'badge-high'
                            : 'badge-status-in-progress'
                        }`}
                      >
                        {reqUser.approval_status}
                      </span>
                    </td>
                    <td>
                      <div className="action-btn-row">
                        <button
                          type="button"
                          className="btn btn-approve"
                          disabled={actionUserId === reqUser.id}
                          onClick={() => handleWorkerRequest(reqUser.id, 'approve')}
                        >
                          Approve
                        </button>
                        {reqUser.approval_status !== 'rejected' && (
                          <button
                            type="button"
                            className="btn btn-reject"
                            disabled={actionUserId === reqUser.id}
                            onClick={() => handleWorkerRequest(reqUser.id, 'reject')}
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="kpi-grid" aria-label="Complaint summary">
        <div className="kpi-box">
          <span className="kpi-label">Total Complaints</span>
          <strong className="kpi-value">{summary.total}</strong>
        </div>
        <div className="kpi-box kpi-box-critical">
          <span className="kpi-label">Critical / High</span>
          <strong className="kpi-value kpi-critical">
            {summary.critical_priority} / {summary.high_priority}
          </strong>
        </div>
        <div className="kpi-box">
          <span className="kpi-label">Pending / Active</span>
          <strong className="kpi-value">{summary.pending + summary.in_progress}</strong>
        </div>
        <div className="kpi-box">
          <span className="kpi-label">Resolved</span>
          <strong className="kpi-value kpi-success">{summary.resolved}</strong>
        </div>
      </section>

      {medicalData && (
        <section className="card medical-monitor-card">
          <div className="toolbar">
            <div>
              <h2 className="card-title">Medical Complaint Monitoring</h2>
              <p className="card-sub" style={{ marginBottom: 0 }}>
                Track critical cases, unresolved emergencies, medical staff assignments, and resolution times.
              </p>
            </div>
          </div>

          <div className="kpi-grid" style={{ marginBottom: '1rem' }}>
            <div className="kpi-box">
              <span className="kpi-label">Medical Cases</span>
              <strong className="kpi-value">{medSummary.total ?? 0}</strong>
            </div>
            <div className="kpi-box kpi-box-critical">
              <span className="kpi-label">Unresolved Critical</span>
              <strong className="kpi-value kpi-critical">
                {medSummary.unresolved_emergencies ?? 0}
              </strong>
            </div>
            <div className="kpi-box">
              <span className="kpi-label">Critical / High</span>
              <strong className="kpi-value kpi-danger">
                {medSummary.critical_count ?? 0} / {medSummary.high_count ?? 0}
              </strong>
            </div>
            <div className="kpi-box">
              <span className="kpi-label">Avg Resolution Time</span>
              <strong className="kpi-value">
                {formatDuration(medSummary.avg_resolution_minutes)}
              </strong>
            </div>
          </div>

          {(medicalData.complaints || []).length === 0 ? (
            <p className="muted-text">No medical complaints recorded yet.</p>
          ) : (
            <div className="table-wrap" tabIndex={0}>
              <table className="admin-table" aria-label="Medical complaint monitoring">
                <thead>
                  <tr>
                    <th>Medical Case</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Assigned Medical Staff</th>
                    <th>Elapsed / Resolution</th>
                    <th>Treatment Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {medicalData.complaints.map((mc) => (
                    <tr key={mc.id}>
                      <td>
                        <div className="cell-title">{mc.title}</div>
                        <div className="cell-meta">
                          {mc.student_name} · {mc.location || 'Campus'}
                        </div>
                      </td>
                      <td>
                        <span className={`badge badge-${(mc.predicted_priority || 'medium').toLowerCase()}`}>
                          {mc.predicted_priority || 'Medium'}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge badge-status-${(mc.status || 'pending')
                            .toLowerCase()
                            .replace(/\s+/g, '-')}`}
                        >
                          {mc.status || 'Pending'}
                        </span>
                      </td>
                      <td>{mc.assigned_staff_name || 'Unassigned'}</td>
                      <td className="tabular-cell">{formatDuration(mc.elapsed_minutes)}</td>
                      <td className="cell-sub">{mc.treatment_details || mc.admin_remarks || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(medicalData.priority_changes || []).length > 0 && (
            <div className="history-panel" style={{ marginTop: '1rem' }}>
              <strong>Recent Medical Priority Changes:</strong>
              {medicalData.priority_changes.map((chg) => (
                <div key={chg.id} className="history-row">
                  <span>{chg.complaint_title}</span>
                  <span>
                    {chg.old_value} -&gt; {chg.new_value} ({chg.notes || 'Manual change'})
                  </span>
                  <span className="history-time">{chg.changed_by_name || 'Staff'}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {analytics && (
        <section className="card">
          <div className="toolbar" style={{ marginBottom: '0.75rem' }}>
            <h2 className="card-title" style={{ margin: 0 }}>
              AI Model Performance
            </h2>
            {modelMetrics && (
              <span className="meta-note">
                Active model: {modelMetrics.selected_department_model}
              </span>
            )}
          </div>

          {modelMetrics ? (
            <div className="kpi-grid">
              <div className="kpi-box kpi-box-subtle">
                <span className="kpi-label">Department Accuracy / F1</span>
                <strong className="kpi-value kpi-value-sm">
                  {Math.round(
                    (modelMetrics.department_comparison?.[modelMetrics.selected_department_model]?.accuracy || 0) * 100
                  )}
                  % /{' '}
                  {Math.round(
                    (modelMetrics.department_comparison?.[modelMetrics.selected_department_model]?.f1_score || 0) * 100
                  )}
                  %
                </strong>
              </div>
              <div className="kpi-box kpi-box-subtle">
                <span className="kpi-label">Medical Urgency Accuracy</span>
                <strong className="kpi-value kpi-value-sm">
                  {Math.round((modelMetrics.medical_urgency_model?.accuracy || 0) * 100)}%
                </strong>
              </div>
              <div className="kpi-box kpi-box-critical">
                <span className="kpi-label">Critical Medical Recall</span>
                <strong className="kpi-value kpi-value-sm kpi-critical">
                  {Math.round((modelMetrics.medical_urgency_model?.critical_recall || 0) * 100)}%
                </strong>
              </div>
              <div className="kpi-box kpi-box-subtle">
                <span className="kpi-label">Live Routing Agreement</span>
                <strong className="kpi-value kpi-value-sm">
                  {liveCls?.ai_accepted ?? 0} / {(liveCls?.ai_accepted ?? 0) + (liveCls?.user_corrected ?? 0)}
                </strong>
              </div>
            </div>
          ) : (
            <p className="muted-text" style={{ margin: 0 }}>
              Run ML training to view held-out test metrics.
            </p>
          )}
        </section>
      )}

      {(analytics || liveCls?.department_breakdown?.length > 0 || modelMetrics?.department_confusion_matrix?.length > 0) && (
        <section className="card">
          <div className="toolbar insights-header">
            <div>
              <h2 className="card-title">Campus Analytics &amp; AI Insights</h2>
              <p className="card-sub" style={{ marginBottom: 0 }}>
                Department complaint distribution, live routing agreement, and held-out ML evaluation.
              </p>
            </div>

            <div className="insights-controls">
              <div
                className="insights-tabs"
                role="tablist"
                aria-label="Analytics views"
                onKeyDown={(e) => {
                  const tabs = [
                    analytics ? 'distribution' : null,
                    liveCls?.department_breakdown?.length > 0 ? 'live' : null,
                    modelMetrics?.department_confusion_matrix?.length > 0 ? 'matrix' : null,
                  ].filter(Boolean);
                  if (tabs.length < 2) return;
                  const idx = tabs.indexOf(insightTab);
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    setInsightTab(tabs[(idx + 1) % tabs.length]);
                    setInsightsExpanded(true);
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    setInsightTab(tabs[(idx - 1 + tabs.length) % tabs.length]);
                    setInsightsExpanded(true);
                  }
                }}
              >
                {analytics && (
                  <button
                    id="tab-distribution"
                    type="button"
                    role="tab"
                    aria-controls="insights-tabpanel"
                    aria-selected={insightTab === 'distribution'}
                    className={`insight-tab ${insightTab === 'distribution' ? 'is-active' : ''}`}
                    onClick={() => {
                      setInsightTab('distribution');
                      setInsightsExpanded(true);
                    }}
                  >
                    Department Load ({(analytics.by_category || []).length})
                  </button>
                )}
                {liveCls?.department_breakdown?.length > 0 && (
                  <button
                    id="tab-live"
                    type="button"
                    role="tab"
                    aria-controls="insights-tabpanel"
                    aria-selected={insightTab === 'live'}
                    className={`insight-tab ${insightTab === 'live' ? 'is-active' : ''}`}
                    onClick={() => {
                      setInsightTab('live');
                      setInsightsExpanded(true);
                    }}
                  >
                    Live AI Results ({liveCls.department_breakdown.length})
                  </button>
                )}
                {modelMetrics?.department_confusion_matrix?.length > 0 && (
                  <button
                    id="tab-matrix"
                    type="button"
                    role="tab"
                    aria-controls="insights-tabpanel"
                    aria-selected={insightTab === 'matrix'}
                    className={`insight-tab ${insightTab === 'matrix' ? 'is-active' : ''}`}
                    onClick={() => {
                      setInsightTab('matrix');
                      setInsightsExpanded(true);
                    }}
                  >
                    Confusion Matrix ({modelMetrics.department_labels?.length || 0})
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn btn-outline"
                aria-expanded={insightsExpanded}
                onClick={() => setInsightsExpanded((prev) => !prev)}
              >
                {insightsExpanded ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {insightsExpanded && (
            <div
              id="insights-tabpanel"
              className="insights-panel"
              role="tabpanel"
              aria-labelledby={`tab-${insightTab}`}
            >
              {insightTab === 'distribution' && analytics && (
                <div className="bar-list" style={{ marginTop: 0 }}>
                  {(analytics.by_category || []).length === 0 ? (
                    <p className="muted-text">No complaint data yet.</p>
                  ) : (
                    analytics.by_category.map((item) => (
                      <div key={item.category} className="bar-row">
                        <span className="bar-label">{item.category}</span>
                        <div className="bar-track">
                          <div
                            className="bar-fill"
                            style={{ width: `${Math.round((item.count / maxCategoryCount) * 100)}%` }}
                          />
                        </div>
                        <span className="bar-count">{item.count}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {insightTab === 'live' && liveCls?.department_breakdown?.length > 0 && (
                <div className="table-wrap" tabIndex={0}>
                  <table className="admin-table" aria-label="Live AI classification results">
                    <thead>
                      <tr>
                        <th>Predicted Department</th>
                        <th>Total</th>
                        <th>AI Accepted</th>
                        <th>User Corrected</th>
                        <th>Avg Confidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {liveCls.department_breakdown.map((d) => (
                        <tr key={d.department}>
                          <td>{d.department}</td>
                          <td className="tabular-cell">{d.total}</td>
                          <td className="tabular-cell">{d.accepted_count}</td>
                          <td className="tabular-cell">{d.corrected_count}</td>
                          <td className="tabular-cell">
                            {d.avg_confidence !== null ? `${Math.round(d.avg_confidence * 100)}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {insightTab === 'matrix' && modelMetrics?.department_confusion_matrix?.length > 0 && (
                <div>
                  {(modelMetrics.top_misclassifications || []).length > 0 && (
                    <div style={{ marginBottom: '1rem' }}>
                      <h3 className="card-title" style={{ fontSize: '0.95rem', marginBottom: '0.45rem' }}>
                        Top Misclassified Department Pairs (Test Set)
                      </h3>
                      <div className="table-wrap" tabIndex={0}>
                        <table className="admin-table" aria-label="Top misclassified department pairs">
                          <thead>
                            <tr>
                              <th>Actual Department</th>
                              <th>Predicted As</th>
                              <th>Count</th>
                            </tr>
                          </thead>
                          <tbody>
                            {modelMetrics.top_misclassifications.map((pair) => (
                              <tr key={`${pair.actual}-${pair.predicted}`}>
                                <td>{pair.actual}</td>
                                <td>{pair.predicted}</td>
                                <td className="tabular-cell">{pair.count}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <h3 className="card-title" style={{ fontSize: '0.95rem', marginBottom: '0.45rem' }}>
                    Confusion Matrix (Rows = Actual, Columns = Predicted)
                  </h3>
                  <div className="table-wrap" tabIndex={0}>
                    <table className="admin-table cm-table" aria-label="Department confusion matrix">
                      <thead>
                        <tr>
                          <th>Actual \ Pred</th>
                          {(modelMetrics.department_labels || []).map((lbl) => (
                            <th key={lbl} title={lbl}>
                              {lbl.replace(' Department', '').replace(' & Cleanliness', '')}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(modelMetrics.department_confusion_matrix || []).map((rowVals, i) => (
                          <tr key={modelMetrics.department_labels?.[i] || i}>
                            <th>{modelMetrics.department_labels?.[i] || i}</th>
                            {rowVals.map((val, j) => (
                              <td
                                key={j}
                                className={`tabular-cell cm-cell ${
                                  i === j ? 'cm-diag' : val > 0 ? 'cm-miss' : ''
                                }`}
                              >
                                {val}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <section className="card">
        <div className="toolbar">
          <h2 className="card-title">All Campus Complaints</h2>
          <div className="filter-group">
            <input
              type="search"
              className="search-input"
              aria-label="Search complaints"
              placeholder="Search title, reporter, location..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <select
              aria-label="Filter by department"
              value={filters.category}
              onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value }))}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by priority"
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
              aria-label="Filter by status"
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

            {(filters.category || filters.priority || filters.status || searchInput) && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setSearchInput('');
                  setFilters({ category: '', priority: '', status: '', q: '' });
                }}
              >
                Reset
              </button>
            )}

            <button
              type="button"
              className="btn btn-outline"
              disabled={complaints.length === 0}
              onClick={handleExportCsv}
            >
              Export CSV
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => window.print()}
            >
              Print Report
            </button>
          </div>
        </div>

        {loading ? (
          <LoadingSkeleton rows={4} compact />
        ) : complaints.length === 0 ? (
          <div className="empty-state-inline">
            <strong>No complaints match the current filters</strong>
            <p className="muted-text">Try clearing search terms or resetting filter selections.</p>
          </div>
        ) : (
          <>
          <div className="table-wrap" tabIndex={0}>
            <table className="admin-table" aria-label="All campus complaints">
              <thead>
                <tr>
                  <th>Complaint</th>
                  <th>Reporter</th>
                  <th>Department &amp; Staff</th>
                  <th>Priority &amp; Status</th>
                  <th>Remarks &amp; Action</th>
                </tr>
              </thead>
              <tbody>
                {paginatedComplaints.map((row) => {
                  const draft = drafts[row.id] || {};
                  return (
                    <tr key={row.id}>
                      <td>
                        <div className="cell-title">{row.title}</div>
                        <div className="cell-sub">{row.description}</div>
                        {row.location && <div className="cell-meta">Location: {row.location}</div>}
                        {row.upvotes_count > 1 && (
                          <div className="cell-meta">
                            <strong>{row.upvotes_count} affected users</strong>
                          </div>
                        )}
                        <div className="complaint-actions-row">
                          {row.photo_path && (
                            <button type="button" className="link-btn" onClick={() => openPhoto(row)}>
                              Photo
                            </button>
                          )}
                          {row.resolution_attachment_path && (
                            <a
                              href={row.resolution_attachment_path}
                              target="_blank"
                              rel="noreferrer"
                              className="photo-link"
                            >
                              Resolution doc
                            </a>
                          )}
                          <button type="button" className="link-btn" onClick={() => toggleHistory(row.id)}>
                            {openHistoryId === row.id ? 'Hide History' : 'History'}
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
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </td>
                      <td>
                        <div>{row.student_name}</div>
                        <div className="cell-meta">
                          {row.reporter_role || 'student'} · {row.roll_no || row.student_email}
                        </div>
                      </td>
                      <td>
                        <div className="status-edit">
                          <select
                            aria-label={`Department for ${row.title}`}
                            value={draft.department_id || ''}
                            onChange={(e) => updateDraft(row.id, 'department_id', e.target.value)}
                          >
                            <option value="">Unassigned</option>
                            {departments.map((d) => (
                              <option key={d.id} value={String(d.id)}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label={`Staff for ${row.title}`}
                            value={draft.assigned_staff_id || ''}
                            onChange={(e) => updateDraft(row.id, 'assigned_staff_id', e.target.value)}
                          >
                            <option value="">Unassigned Staff</option>
                            {[...staffList]
                              .sort((a, b) => {
                                const aMatch = String(a.department_id) === String(draft.department_id) ? 0 : 1;
                                const bMatch = String(b.department_id) === String(draft.department_id) ? 0 : 1;
                                return aMatch - bMatch;
                              })
                              .map((s) => (
                                <option key={s.id} value={String(s.id)}>
                                  {s.name} ({s.department_name || s.role})
                                </option>
                              ))}
                          </select>
                        </div>
                      </td>
                      <td>
                        <div className="status-edit">
                          <select
                            aria-label={`Priority for ${row.title}`}
                            value={draft.priority || 'Medium'}
                            onChange={(e) => updateDraft(row.id, 'priority', e.target.value)}
                          >
                            {PRIORITIES.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label={`Status for ${row.title}`}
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
                      </td>
                      <td>
                        <div className="status-edit">
                          <input
                            type="text"
                            placeholder="Admin remarks"
                            aria-label={`Remarks for ${row.title}`}
                            value={draft.admin_remarks || ''}
                            onChange={(e) => updateDraft(row.id, 'admin_remarks', e.target.value)}
                          />
                          <div className="save-action-row">
                            <button
                              type="button"
                              className="btn btn-save"
                              disabled={savingId === row.id}
                              onClick={() => handleSave(row.id)}
                            >
                              {savingId === row.id ? 'Saving...' : 'Save'}
                            </button>
                            <SaveConfirm visible={savedId === row.id} label={savedLabel} tone={savedTone} />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="pagination-bar">
            <span className="meta-note">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, complaints.length)} of{' '}
              {complaints.length} complaints
            </span>
            <div className="action-btn-row">
              <button
                type="button"
                className="btn btn-outline"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <span className="meta-note" style={{ alignSelf: 'center' }}>
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-outline"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
          </>
        )}
      </section>

      <PhotoDialog photo={activePhoto} onClose={() => setActivePhoto(null)} />
    </div>
  );
}
