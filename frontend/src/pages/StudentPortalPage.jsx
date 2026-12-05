import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api/client';
import ScrollSelect from '../components/ScrollSelect';
import LoadingSkeleton from '../components/LoadingSkeleton';
import PhotoDialog from '../components/PhotoDialog';

const MEDICAL_SAFETY_NOTE =
  'In case of a medical emergency, immediately contact the college medical department and call an ambulance. Do not rely solely on the complaint management system for emergency medical assistance.';

const QUICK_TEMPLATES = [
  {
    label: 'Wi-Fi Down',
    title: 'Wi-Fi router down in classroom',
    area: 'Academic Block',
    unit: 'Block 3',
    room: 'Room 204',
    desc: 'Campus Wi-Fi signal is dropping continuously during lectures.',
  },
  {
    label: 'AC Not Working',
    title: 'AC not working',
    area: 'Academic Block',
    unit: 'Block 5',
    room: 'Seminar Room 2',
    desc: 'Split AC unit is blowing warm air and not cooling the room.',
  },
  {
    label: 'Broken Tile',
    title: 'Broken floor tile',
    area: 'Academic Block',
    unit: 'Block 2',
    room: 'Room 108',
    desc: 'A floor tile is broken near the front bench creating a trip hazard.',
  },
  {
    label: 'Water Leak',
    title: 'Pipe leak in washroom',
    area: 'Hostel',
    unit: 'Block B',
    room: '2nd Floor Washroom',
    desc: 'Water pipe joint is leaking continuously onto the corridor floor.',
  },
  {
    label: 'High Fever',
    title: 'High fever and dizziness',
    area: 'Hostel',
    unit: 'Block A',
    room: 'Room 114',
    desc: 'Student has high fever since morning and needs urgent medical checkup.',
  },
  {
    label: 'Security Alert',
    title: 'Unknown person in campus',
    area: 'Wing',
    unit: 'Wing 2',
    room: 'Ground Floor Gate',
    desc: 'Unverified outsider entered student residential wing without college ID.',
  },
];

const LOCATION_OPTIONS = {
  'Academic Block': Array.from({ length: 12 }, (_, i) => `Block ${i + 1}`),
  Hostel: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map((letter) => `Block ${letter}`),
  Wing: Array.from({ length: 5 }, (_, i) => `Wing ${i + 1}`),
};

function formatLocationValue(type, unit, room) {
  if (!type) return '';
  const base = type === 'Wing' ? unit : unit ? `${type.replace(' Block', '')} ${unit}` : type;
  const trimmedRoom = room.trim();
  return trimmedRoom ? `${base}, ${trimmedRoom}` : base;
}

export default function StudentPortalPage() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [locationType, setLocationType] = useState('');
  const [locationUnit, setLocationUnit] = useState('');
  const [locationRoom, setLocationRoom] = useState('');
  const [departments, setDepartments] = useState([]);
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [deptManuallyEdited, setDeptManuallyEdited] = useState(false);
  const [isEmergency, setIsEmergency] = useState(false);
  const [aiPreview, setAiPreview] = useState(null);
  const [predicting, setPredicting] = useState(false);

  const [photo, setPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const fileInputRef = useRef(null);
  const [complaints, setComplaints] = useState([]);
  const [myQuery, setMyQuery] = useState('');
  const [myStatusFilter, setMyStatusFilter] = useState('');
  const [similarMatches, setSimilarMatches] = useState([]);
  const [upvotingId, setUpvotingId] = useState(null);
  const [latestCreated, setLatestCreated] = useState(null);
  const [historyMap, setHistoryMap] = useState({});
  const [openHistoryId, setOpenHistoryId] = useState(null);
  const [historyLoadingId, setHistoryLoadingId] = useState(null);
  const [activePhoto, setActivePhoto] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const previewSeqRef = useRef(0);
  const similarSeqRef = useRef(0);

  async function loadInitial() {
    try {
      const [compData, deptData] = await Promise.all([
        apiRequest('/api/complaints/my'),
        apiRequest('/api/complaints/departments'),
      ]);
      setComplaints(compData.complaints || []);
      setDepartments(deptData.departments || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInitial();
  }, []);

  async function runPreview(manualTrigger = false) {
    if (!title.trim() || (!manualTrigger && description.trim().length < 8)) return;
    const seq = ++previewSeqRef.current;
    setPredicting(true);
    if (manualTrigger) setError('');
    try {
      const data = await apiRequest('/api/complaints/preview', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          location: formatLocationValue(locationType, locationUnit, locationRoom),
          is_emergency: isEmergency,
        }),
      });
      if (seq !== previewSeqRef.current) return;
      const pred = data.prediction;
      setAiPreview(pred);
      if (manualTrigger) {
        setDeptManuallyEdited(false);
      }
      if (pred?.department_id && (manualTrigger || !deptManuallyEdited)) {
        setSelectedDeptId(String(pred.department_id));
      }
    } catch (err) {
      if (manualTrigger && seq === previewSeqRef.current) {
        setError(err.message || 'Unable to preview AI routing right now.');
      }
    } finally {
      if (seq === previewSeqRef.current) {
        setPredicting(false);
      }
    }
  }

  useEffect(() => {
    if (title.trim().length < 4) {
      previewSeqRef.current += 1;
      setAiPreview(null);
      return;
    }
    const timer = setTimeout(() => {
      runPreview(false);
    }, 550);
    return () => clearTimeout(timer);
  }, [title, description, locationType, locationUnit, locationRoom, isEmergency]);

  useEffect(() => {
    if (title.trim().length < 3) {
      similarSeqRef.current += 1;
      setSimilarMatches([]);
      return;
    }
    const seq = ++similarSeqRef.current;
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({ title: title.trim() });
        const loc = formatLocationValue(locationType, locationUnit, '');
        if (loc) qs.set('location', loc);
        if (selectedDeptId) qs.set('department_id', selectedDeptId);
        const data = await apiRequest(`/api/complaints/similar?${qs.toString()}`);
        if (seq !== similarSeqRef.current) return;
        setSimilarMatches(data.matches || []);
      } catch (_err) {
        // Advisory duplicate lookup
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [title, locationType, locationUnit, selectedDeptId]);

  async function handleUpvote(matchId) {
    setUpvotingId(matchId);
    setError('');
    try {
      const res = await apiRequest(`/api/complaints/${matchId}/upvote`, { method: 'POST' });
      setSimilarMatches((prev) =>
        prev.map((m) =>
          m.id === matchId
            ? {
                ...m,
                upvotes_count: res.upvotes_count,
                predicted_priority: res.predicted_priority,
                user_has_upvoted: true,
              }
            : m
        )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setUpvotingId(null);
    }
  }

  const selectedDeptObj = departments.find((d) => String(d.id) === String(selectedDeptId));
  const isMedicalSelected =
    selectedDeptObj?.name === 'Medical Department' ||
    aiPreview?.department === 'Medical Department' ||
    isEmergency;

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handlePhotoChange(e) {
    const file = e.target.files?.[0] || null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPhoto(file);
    setPreviewUrl(file ? URL.createObjectURL(file) : '');
  }

  async function toggleHistory(id) {
    if (openHistoryId === id) {
      setOpenHistoryId(null);
      return;
    }
    setOpenHistoryId(id);
    if (!historyMap[id]) {
      setHistoryLoadingId(id);
      try {
        const data = await apiRequest(`/api/complaints/${id}/history`);
        setHistoryMap((prev) => ({ ...prev, [id]: data.history || [] }));
      } catch (err) {
        setOpenHistoryId((prev) => (prev === id ? null : prev));
        setError(err.message);
      } finally {
        setHistoryLoadingId((prev) => (prev === id ? null : prev));
      }
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (!locationType || !locationUnit) {
        setError('Please select both Location Area and Block / Wing Number.');
        setSubmitting(false);
        return;
      }
      if (!locationRoom.trim()) {
        setError('Please enter Room / Floor Details.');
        setSubmitting(false);
        return;
      }

      const formattedLocation = formatLocationValue(locationType, locationUnit, locationRoom);
      const formData = new FormData();
      formData.append('title', title);
      formData.append('description', description);
      if (formattedLocation) formData.append('location', formattedLocation);
      if (selectedDeptId) formData.append('department_id', selectedDeptId);
      formData.append('is_emergency', isEmergency ? 'true' : 'false');
      if (photo) formData.append('photo', photo);

      const data = await apiRequest('/api/complaints', {
        method: 'POST',
        body: formData,
      });

      previewSeqRef.current += 1;
      similarSeqRef.current += 1;
      setLatestCreated(data.complaint);
      setComplaints((prev) => [data.complaint, ...prev]);
      setTitle('');
      setDescription('');
      setLocationType('');
      setLocationUnit('');
      setLocationRoom('');
      setSelectedDeptId('');
      setDeptManuallyEdited(false);
      setIsEmergency(false);
      setAiPreview(null);
      setSimilarMatches([]);
      setPhoto(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="portal-grid">
      <div className="portal-left">
        <div className="card">
          <h2 className="form-title">Submit a Complaint</h2>
          <p className="form-sub">
            AI analyzes your issue to suggest the department and priority. You can correct the department before submitting.
          </p>

          {error && <div className="error-box" role="alert">{error}</div>}

          {latestCreated && (
            <div className="success-box">
              <strong>Submitted!</strong> Assigned to{' '}
              <span className="badge badge-category">
                {latestCreated.department_name || latestCreated.predicted_category}
              </span>{' '}
              with{' '}
              <span
                className={`badge badge-${(latestCreated.predicted_priority || 'medium').toLowerCase()}`}
              >
                {latestCreated.predicted_priority} Priority
              </span>
            </div>
          )}

          {isMedicalSelected && (
            <div className="medical-safety-banner" role="alert">
              <strong>Medical Safety Notice:</strong> {MEDICAL_SAFETY_NOTE}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="c-title">Complaint Title</label>
              <input
                id="c-title"
                type="text"
                required
                placeholder="e.g., High fever in Hostel B or Wi-Fi router down"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            {similarMatches.length > 0 && (
              <div className="similar-box" role="region" aria-label="Similar active complaints">
                <div className="similar-head">
                  <strong>Similar active complaints nearby — is this the same issue?</strong>
                </div>
                <div className="similar-list">
                  {similarMatches.map((m) => (
                    <div key={m.id} className="similar-item">
                      <div className="similar-info">
                        <div className="similar-title">{m.title}</div>
                        <div className="cell-meta">
                          {m.department_name || 'Pending'} · {m.location || 'Campus'} ·{' '}
                          {m.status} · {m.upvotes_count} affected
                        </div>
                      </div>
                      <button
                        type="button"
                        className={`btn ${m.user_has_upvoted ? 'btn-outline' : 'btn-save'}`}
                        disabled={m.user_has_upvoted || upvotingId === m.id}
                        onClick={() => handleUpvote(m.id)}
                      >
                        {m.user_has_upvoted
                          ? '✓ Affected'
                          : upvotingId === m.id
                          ? 'Saving...'
                          : 'Me Too (+1)'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="auth-grid-2">
              <div className="field">
                <label htmlFor="c-location-type">Location Area</label>
                <ScrollSelect
                  id="c-location-type"
                  value={locationType}
                  placeholder="Select area"
                  options={[
                    { value: 'Academic Block', label: 'Academic Block' },
                    { value: 'Hostel', label: 'Hostel' },
                    { value: 'Wing', label: 'Wing' },
                  ]}
                  onChange={(nextType) => {
                    setLocationType(nextType);
                    setLocationUnit('');
                  }}
                />
              </div>

              <div className="field">
                <label htmlFor="c-location-unit">
                  {locationType === 'Wing' ? 'Wing Number' : 'Block Number'}
                </label>
                <ScrollSelect
                  id="c-location-unit"
                  disabled={!locationType}
                  value={locationUnit}
                  placeholder={
                    locationType
                      ? `Select ${locationType === 'Wing' ? 'wing' : 'block'}`
                      : 'Select area first'
                  }
                  options={(LOCATION_OPTIONS[locationType] || []).map((opt) => ({
                    value: opt,
                    label: opt,
                  }))}
                  onChange={(val) => setLocationUnit(val)}
                />
              </div>
            </div>

            {locationType && (
              <div className="field">
                <label htmlFor="c-location-room">Room / Floor Details</label>
                <input
                  id="c-location-room"
                  type="text"
                  required
                  placeholder="e.g., Room 204, Ground Floor Corridor"
                  value={locationRoom}
                  onChange={(e) => setLocationRoom(e.target.value)}
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="c-desc">Description</label>
              <textarea
                id="c-desc"
                rows={2}
                required
                placeholder="Describe symptoms or issue details..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="ai-routing-box">
              <div className="ai-routing-head">
                <strong>AI Routing &amp; Department Selection</strong>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={!title.trim() || predicting}
                  onClick={() => runPreview(true)}
                >
                  {predicting ? 'Analyzing...' : 'Auto-Detect'}
                </button>
              </div>

              {aiPreview && (
                <div className="ai-suggestion-row">
                  <span>
                    Suggested: <strong>{aiPreview.department}</strong> (
                    {Math.round((aiPreview.category_confidence || 0) * 100)}%)
                  </span>
                  <span className={`badge badge-${(aiPreview.priority || 'medium').toLowerCase()}`}>
                    {aiPreview.priority}
                  </span>
                </div>
              )}

              <div className="field" style={{ marginTop: '0.6rem', marginBottom: '0.5rem' }}>
                <label htmlFor="c-dept">Department (auto-selected, change if needed)</label>
                <select
                  id="c-dept"
                  value={selectedDeptId}
                  onChange={(e) => {
                    setSelectedDeptId(e.target.value);
                    setDeptManuallyEdited(Boolean(e.target.value));
                  }}
                >
                  <option value="">Let AI auto-assign on submit</option>
                  {departments.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              {isMedicalSelected && (
                <label className="emergency-check">
                  <input
                    type="checkbox"
                    checked={isEmergency}
                    onChange={(e) => setIsEmergency(e.target.checked)}
                  />
                  <span>This is a medical emergency (routes immediately as Critical priority)</span>
                </label>
              )}
            </div>

            <div className="field">
              <label htmlFor="c-photo">Attach Photo (optional, JPG/PNG/WEBP)</label>
              <input
                ref={fileInputRef}
                id="c-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
              />
              {previewUrl && (
                <img src={previewUrl} alt="Complaint preview" className="photo-preview" />
              )}
            </div>

            <button className="btn btn-primary" type="submit" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </form>
        </div>
      </div>

      <div className="card portal-complaints-card">
        <div className="toolbar" style={{ marginBottom: '0.6rem' }}>
          <div>
            <h2 className="form-title">My Complaints</h2>
            <p className="form-sub" style={{ marginBottom: 0 }}>
              Track department assignment, staff updates, and complaint history.
            </p>
          </div>
        </div>

        <div className="portal-stats-row">
          <div className="portal-stat-chip">
            <span className="portal-stat-label">Total</span>
            <strong className="portal-stat-val">{complaints.length}</strong>
          </div>
          <div className="portal-stat-chip stat-pending">
            <span className="portal-stat-label">
              <span className="stat-dot dot-pending" aria-hidden="true" />
              Pending
            </span>
            <strong className="portal-stat-val">
              {complaints.filter((c) => c.status === 'Pending').length}
            </strong>
          </div>
          <div className="portal-stat-chip stat-progress">
            <span className="portal-stat-label">
              <span className="stat-dot dot-progress" aria-hidden="true" />
              In Progress
            </span>
            <strong className="portal-stat-val">
              {complaints.filter((c) => c.status === 'In Progress').length}
            </strong>
          </div>
          <div className="portal-stat-chip stat-resolved">
            <span className="portal-stat-label">
              <span className="stat-dot dot-resolved" aria-hidden="true" />
              Resolved
            </span>
            <strong className="portal-stat-val">
              {complaints.filter((c) => c.status === 'Resolved').length}
            </strong>
          </div>
        </div>

        <div className="student-filter-bar">
          <input
            type="search"
            className="search-input"
            aria-label="Search my complaints"
            placeholder="Search title, description, or location..."
            value={myQuery}
            onChange={(e) => setMyQuery(e.target.value)}
          />
          <select
            aria-label="Filter my complaints by status"
            value={myStatusFilter}
            onChange={(e) => setMyStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>

        {(() => {
          const term = myQuery.trim().toLowerCase();
          const filteredComplaints = complaints.filter((item) => {
            if (myStatusFilter && item.status !== myStatusFilter) return false;
            if (!term) return true;
            return (
              (item.title || '').toLowerCase().includes(term) ||
              (item.description || '').toLowerCase().includes(term) ||
              (item.location || '').toLowerCase().includes(term) ||
              (item.department_name || '').toLowerCase().includes(term)
            );
          });

          if (loading) return <LoadingSkeleton rows={3} />;
          if (complaints.length === 0) {
            return (
              <div className="portal-empty-state">
                <h3 className="empty-state-title">No complaints submitted yet</h3>
                <p className="empty-state-sub">
                  Fill out the form on the left, or choose a common campus issue below to prefill
                  details and preview AI department routing:
                </p>
                <div className="template-grid">
                  {QUICK_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      className="template-chip"
                      onClick={() => {
                        setTitle(tpl.title);
                        setLocationType(tpl.area);
                        setLocationUnit(tpl.unit);
                        setLocationRoom(tpl.room);
                        setDescription(tpl.desc);
                        setDeptManuallyEdited(false);
                      }}
                    >
                      <strong>{tpl.label}</strong>
                      <span>
                        {tpl.area} · {tpl.unit}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          }
          if (filteredComplaints.length === 0) {
            return <p className="muted-text">No complaints match your search or status filter.</p>;
          }

          return (
            <div className="complaint-list">
              {filteredComplaints.map((item) => (
              <div
                key={item.id}
                className={`complaint-item complaint-status-${item.status.toLowerCase().replace(/\s+/g, '-')} ${
                  item.predicted_priority === 'Critical' && item.status !== 'Resolved' ? 'complaint-critical' : ''
                }`}
              >
                <div className="complaint-top">
                  <strong>{item.title}</strong>
                  <span className={`badge badge-status-${item.status.toLowerCase().replace(/\s+/g, '-')}`}>
                    {item.status}
                  </span>
                </div>
                <p className="complaint-desc">{item.description}</p>
                <div className="complaint-meta">
                  <span className="badge badge-category">
                    {item.department_name || item.predicted_category}
                  </span>
                  <span
                    className={`badge badge-${(item.predicted_priority || 'medium').toLowerCase()}`}
                  >
                    {item.predicted_priority}
                  </span>
                  {item.upvotes_count > 1 && (
                    <span className="badge badge-status-in-progress">
                      {item.upvotes_count} affected
                    </span>
                  )}
                  {item.location && <span className="meta-note">{item.location}</span>}
                  {item.assigned_staff_name && (
                    <span className="meta-note">Staff: {item.assigned_staff_name}</span>
                  )}
                </div>

                {item.admin_remarks && (
                  <p className="meta-note" style={{ marginTop: '0.45rem' }}>
                    <strong>Remarks:</strong> {item.admin_remarks}
                  </p>
                )}
                {item.treatment_details && (
                  <p className="meta-note">
                    <strong>Treatment / Resolution:</strong> {item.treatment_details}
                  </p>
                )}

                <div className="complaint-actions-row">
                  {item.photo_path && (
                    <button
                      type="button"
                      className="link-btn photo-link"
                      onClick={() => setActivePhoto({ title: item.title, src: item.photo_path })}
                    >
                      Submitted photo
                    </button>
                  )}
                  {item.resolution_attachment_path && (
                    <a
                      href={item.resolution_attachment_path}
                      target="_blank"
                      rel="noreferrer"
                      className="photo-link"
                    >
                      Resolution document
                    </a>
                  )}
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => toggleHistory(item.id)}
                  >
                    {openHistoryId === item.id ? 'Hide History' : 'View History'}
                  </button>
                </div>

                {openHistoryId === item.id && (
                  <div className="history-panel">
                    {historyLoadingId === item.id ? (
                      <span className="muted-text">Loading history...</span>
                    ) : (historyMap[item.id] || []).length === 0 ? (
                      <span className="muted-text">No updates recorded yet.</span>
                    ) : (
                      historyMap[item.id].map((h) => (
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
              ))}
            </div>
          );
        })()}
      </div>

      <PhotoDialog photo={activePhoto} onClose={() => setActivePhoto(null)} />
    </div>
  );
}
