import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  MessageSquare,
  FileCheck2,
  UserCheck,
  AlertCircle,
  X,
} from "lucide-react";
import { apiRequest } from "../lib/api";

interface Notification {
  id?: number;
  type: string;
  title: string;
  message: string;
  isRead?: boolean;
  createdAt?: string;
  timestamp?: string;
  from?: string;
}

const typeIcons: Record<string, React.ReactNode> = {
  message: <MessageSquare size={14} />,
  student_request: <FileCheck2 size={14} />,
  document_uploaded: <FileCheck2 size={14} />,
  note_sent: <Check size={14} />,
  attestation_uploaded: <UserCheck size={14} />,
  request_accepted: <UserCheck size={14} />,
  documents_complete: <Check size={14} />,
};

const typeColors: Record<string, string> = {
  message: "#3b82f6",
  student_request: "#f59e0b",
  document_uploaded: "#22c55e",
  note_sent: "#8b5cf6",
  attestation_uploaded: "#22c55e",
  request_accepted: "#22c55e",
  documents_complete: "#22c55e",
};

export default function NotificationsDropdown() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await apiRequest<Notification[]>("/notifications");
      setNotifications(data || []);
      setUnreadCount((data || []).filter((n) => !n.isRead).length);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    // Poll every 10 seconds for new notifications
    const interval = setInterval(loadNotifications, 10000);
    return () => clearInterval(interval);
  }, [loadNotifications]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const markAllRead = async () => {
    try {
      await apiRequest("/notifications/read-all", { method: "POST" });
    } catch {
      // endpoint may not exist yet, just clear locally
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const timeAgo = (dateStr?: string) => {
    if (!dateStr) return "";
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "now";
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    return `${Math.floor(hrs / 24)}d`;
  };

  return (
    <div className="notif-dropdown-wrap" ref={dropdownRef}>
      <button
        className="button button-ghost icon-text notif-bell"
        onClick={() => setOpen((v) => !v)}
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="notif-badge">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-dropdown">
          <div className="notif-header">
            <strong>Notifications</strong>
            <div className="notif-header-actions">
              {unreadCount > 0 && (
                <button className="notif-mark-read" onClick={markAllRead}>
                  <Check size={14} /> Mark all read
                </button>
              )}
              <button className="notif-close" onClick={() => setOpen(false)}>
                <X size={14} />
              </button>
            </div>
          </div>
          <div className="notif-list">
            {notifications.length === 0 ? (
              <div className="notif-empty">
                <AlertCircle size={20} />
                <p>No notifications yet</p>
              </div>
            ) : (
              notifications.slice(0, 20).map((n, i) => (
                <div
                  key={n.id || `rt-${i}`}
                  className={`notif-item ${n.isRead ? "" : "unread"}`}
                >
                  <div
                    className="notif-icon"
                    style={{
                      background: `${typeColors[n.type] || "#6b7280"}20`,
                      color: typeColors[n.type] || "#6b7280",
                    }}
                  >
                    {typeIcons[n.type] || <Bell size={14} />}
                  </div>
                  <div className="notif-body">
                    <strong>{n.title}</strong>
                    <p>{n.message}</p>
                    {n.from && (
                      <span className="notif-from">from {n.from}</span>
                    )}
                  </div>
                  <span className="notif-time">
                    {timeAgo(n.createdAt || n.timestamp)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
