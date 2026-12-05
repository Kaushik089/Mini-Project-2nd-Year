import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api/client';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [actionError, setActionError] = useState('');
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const pendingReadIdsRef = useRef(new Set());

  async function fetchNotifications() {
    try {
      const data = await apiRequest('/api/notifications/my');
      setNotifications(data.notifications || []);
      setUnreadCount(Number(data.unread_count || 0));
      setActionError('');
    } catch (_err) {
      // Ignore transient background polling failures
    }
  }

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 25000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!open) return;
    popoverRef.current?.focus();

    function handleOutside(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleKey(e) {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  async function markAllRead() {
    setActionError('');
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
    } catch (err) {
      setActionError(err.message || 'Unable to mark notifications read.');
    }
  }

  async function markOneRead(id) {
    if (pendingReadIdsRef.current.has(id)) return;
    pendingReadIdsRef.current.add(id);
    setActionError('');
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setActionError(err.message || 'Unable to update notification.');
    } finally {
      pendingReadIdsRef.current.delete(id);
    }
  }

  return (
    <div className="notif-bell-wrap" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="notif-bell-btn"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) fetchNotifications();
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M15 17H20L18.5951 15.5951C18.2141 15.2141 18 14.6973 18 14.1585V11C18 8.38757 16.3304 6.16509 14 5.34142V5C14 3.89543 13.1046 3 12 3C10.8954 3 10 3.89543 10 5V5.34142C7.66962 6.16509 6 8.38757 6 11V14.1585C6 14.6973 5.78595 15.2141 5.40493 15.5951L4 17H9M15 17V18C15 19.6569 13.6569 21 12 21C10.3431 21 9 19.6569 9 18V17M15 17H9"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {unreadCount > 0 && (
          <span className="notif-bell-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
        )}
      </button>

      {open && (
        <div
          ref={popoverRef}
          className="notif-popover"
          role="dialog"
          aria-label="Notifications"
          tabIndex={-1}
        >
          <div className="notif-popover-head">
            <strong>Notifications</strong>
            {unreadCount > 0 && (
              <button type="button" className="link-btn" style={{ marginTop: 0 }} onClick={markAllRead}>
                Mark all read
              </button>
            )}
          </div>

          {actionError && (
            <div className="error-box" role="alert" style={{ marginBottom: '0.5rem', padding: '0.45rem 0.6rem', fontSize: '0.8rem' }}>
              {actionError}
            </div>
          )}

          <div className="notif-popover-list">
            {notifications.length === 0 ? (
              <p className="muted-text" style={{ margin: '0.5rem 0' }}>
                No notifications yet.
              </p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className={`notif-pop-item ${!n.is_read ? 'is-unread' : ''} notif-${
                    n.severity || 'info'
                  }`}
                  onClick={() => {
                    if (!n.is_read) markOneRead(n.id);
                  }}
                >
                  <div className="notif-pop-title">
                    <strong>{n.title}</strong>
                    {!n.is_read && <span className="notif-dot" aria-label="Unread" />}
                  </div>
                  <div className="notif-pop-msg">{n.message}</div>
                  <div className="notif-pop-time">
                    {new Date(n.created_at).toLocaleString()}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
