import React, { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { MessageSquare, Send } from "lucide-react";
import { LoadingState } from "../../components/AppPrimitives";
import { studentService } from "../../lib/services";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";

export default function StudentMessagesPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [messages, setMessages] = useState<any[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(
      () => bottomRef.current?.scrollIntoView({ behavior: "smooth" }),
      50,
    );
  }, []);

  const loadMessages = useCallback(() => {
    studentService
      .getMessages()
      .then((rows) => {
        setMessages(rows || []);
        scrollToBottom();
      })
      .finally(() => setLoading(false));
  }, [scrollToBottom]);

  useEffect(() => {
    loadMessages();
    // Poll for new messages every 5 seconds
    const interval = setInterval(loadMessages, 5000);
    return () => clearInterval(interval);
  }, [loadMessages]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = message.trim();
    if (!text) return;
    setSending(true);
    try {
      await studentService.sendMessage(text);
      setMessage("");
      inputRef.current?.focus();
      loadMessages();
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

  if (loading) {
    return <LoadingState label={t("loading")} />;
  }

  return (
    <div className="chat-container">
      <div className="chat-header">
        <div className="chat-header-left">
          <div className="chat-avatar">
            <MessageSquare size={18} />
          </div>
          <div>
            <strong>{t("conversation")}</strong>
            <p className="chat-subtitle">{t("live")}</p>
          </div>
        </div>
        <span className="chat-msg-count">
          {messages.length} {t("messages")}
        </span>
      </div>

      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <MessageSquare size={40} />
            <p>{t("no_messages_yet")}</p>
            <span>{t("start_encadreur_chat")}</span>
          </div>
        ) : (
          messages.map((item) => {
            const isMe = item.fromRole === "student";
            return (
              <div
                key={item.id}
                className={`chat-bubble-wrap ${isMe ? "me" : "them"}`}
              >
                {!isMe && (
                  <div className="chat-bubble-avatar">
                    {(item.author || "E")[0]}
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
    </div>
  );
}
