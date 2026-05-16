import React, { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { MessageSquare, Send, Users } from "lucide-react";
import { LoadingState } from "../../components/AppPrimitives";
import { supervisorService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";

export default function SupervisorMessagesPage() {
  const { t } = useLanguage();
  const [threads, setThreads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeThread, setActiveThread] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(
      () => bottomRef.current?.scrollIntoView({ behavior: "smooth" }),
      50,
    );
  }, []);

  const loadThreads = useCallback(() => {
    supervisorService
      .getThreads()
      .then((rows) => {
        setThreads(rows || []);
        if (!activeThread && rows?.length) setActiveThread(rows[0].studentId);
      })
      .finally(() => setLoading(false));
  }, [activeThread]);

  useEffect(() => {
    loadThreads();
    // Poll for new messages every 5 seconds
    const interval = setInterval(loadThreads, 5000);
    return () => clearInterval(interval);
  }, [loadThreads]);

  useEffect(() => {
    scrollToBottom();
  }, [activeThread, scrollToBottom]);

  const currentThread = threads.find((th) => th.studentId === activeThread);
  const currentMessages = currentThread?.messages || [];

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = message.trim();
    if (!text || !activeThread) return;
    setSending(true);
    try {
      await supervisorService.sendMessage({
        studentId: activeThread,
        message: text,
      });
      setMessage("");
      inputRef.current?.focus();
      loadThreads();
    } catch (error: any) {
      toast.error(error?.message || "Unable to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(e as any);
    }
  };

  if (loading) return <LoadingState label={t("loading")} />;

  return (
    <div className="chat-split">
      <div className="chat-sidebar">
        <div className="chat-sidebar-header">
          <Users size={16} />
          <strong>{t("threads")}</strong>
          <span className="chat-msg-count">{threads.length}</span>
        </div>
        <div className="chat-thread-list">
          {threads.length === 0 ? (
            <p className="chat-empty-small">{t("no_threads")}</p>
          ) : (
            threads.map((th) => {
              const last = (th.messages || []).slice(-1)[0];
              return (
                <button
                  key={th.studentId}
                  className={`chat-thread-item ${
                    th.studentId === activeThread ? "active" : ""
                  }`}
                  onClick={() => {
                    setActiveThread(th.studentId);
                    scrollToBottom();
                  }}
                >
                  <div className="chat-bubble-avatar">
                    {(th.studentName || "S")[0]}
                  </div>
                  <div className="chat-thread-info">
                    <strong>{th.studentName}</strong>
                    <span>
                      {last ? last.message?.slice(0, 40) : t("no_messages")}
                    </span>
                  </div>
                  {last && (
                    <span className="chat-thread-time">
                      {String(last.sentAt || "").slice(11, 16)}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="chat-container">
        <div className="chat-header">
          <div className="chat-header-left">
            <div className="chat-avatar">
              <MessageSquare size={18} />
            </div>
            <div>
              <strong>
                {currentThread?.studentName || t("select_thread")}
              </strong>
              <p className="chat-subtitle">{t("live")}</p>
            </div>
          </div>
          <span className="chat-msg-count">
            {currentMessages.length} {t("messages")}
          </span>
        </div>

        <div className="chat-messages">
          {!activeThread ? (
            <div className="chat-empty">
              <MessageSquare size={40} />
              <p>{t("select_thread")}</p>
            </div>
          ) : currentMessages.length === 0 ? (
            <div className="chat-empty">
              <MessageSquare size={40} />
              <p>{t("no_messages_yet")}</p>
              <span>{t("send_first_message")}</span>
            </div>
          ) : (
            currentMessages.map((item: any) => {
              const isMe = item.fromRole === "supervisor";
              return (
                <div
                  key={item.id}
                  className={`chat-bubble-wrap ${isMe ? "me" : "them"}`}
                >
                  {!isMe && (
                    <div className="chat-bubble-avatar">
                      {(item.author || "S")[0]}
                    </div>
                  )}
                  <div
                    className={`chat-bubble ${
                      isMe ? "bubble-me" : "bubble-them"
                    }`}
                  >
                    {!isMe && (
                      <span className="bubble-author">{item.author}</span>
                    )}
                    <p className="bubble-text">{item.message}</p>
                    <span className="bubble-time">
                      {String(item.sentAt || "")
                        .replace("T", " ")
                        .slice(11, 16)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {activeThread && (
          <form className="chat-input-bar" onSubmit={send}>
            <textarea
              ref={inputRef}
              className="chat-input"
              placeholder={t("type_message")}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
            />
            <button
              type="submit"
              className="chat-send-btn"
              disabled={sending || !message.trim()}
            >
              <Send size={18} />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
