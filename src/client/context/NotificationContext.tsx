import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { useAuth } from './AuthContext';
import { useChat } from './ChatContext';
import { apiFetch } from '../lib/api';

export interface LatestChatMessage {
  id: number;
  sender_name: string;
  content: string;
  conversation_id: number;
  created_at: number;
}

interface UnreadSummaryResponse {
  unread_chat_count: number;
  unread_system_count: number;
  latest_message: LatestChatMessage | null;
}

interface NotificationContextValue {
  unreadChatCount: number;
  unreadSystemCount: number;
  latestMessage: LatestChatMessage | null;
  refreshSummary: () => Promise<void>;
  setUnreadSystemCount: (n: number) => void;
}

const NotificationContext = createContext<NotificationContextValue>({
  unreadChatCount: 0,
  unreadSystemCount: 0,
  latestMessage: null,
  refreshSummary: async () => {},
  setUnreadSystemCount: () => {},
});

const DEFAULT_TITLE = 'Chợ Xã - Shopee Địa Phương';

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Gentle 2-tone chime (880Hz -> 1174Hz)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1174.66, now + 0.11);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Browser autoplay policy may block until user interacts
  }
}

export function GlobalNotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { isOpen: isChatOpen, activeConversationId, openChat, setActiveConversationId } = useChat();

  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [unreadSystemCount, setUnreadSystemCount] = useState(0);
  const [latestMessage, setLatestMessage] = useState<LatestChatMessage | null>(null);
  const [toastMsg, setToastMsg] = useState<LatestChatMessage | null>(null);

  const lastSeenMsgIdRef = useRef<number | null>(null);
  const initializedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const baseTitleRef = useRef<string>(DEFAULT_TITLE);

  // Capture base document.title once
  useEffect(() => {
    if (document.title && !document.title.startsWith('(')) {
      baseTitleRef.current = document.title;
    }
  }, []);

  // Sync browser tab title with unread chat count
  useEffect(() => {
    if (!user) {
      document.title = baseTitleRef.current;
      return;
    }
    if (unreadChatCount > 0) {
      document.title = `(${unreadChatCount}) Tin nhắn mới - ${baseTitleRef.current}`;
    } else {
      document.title = baseTitleRef.current;
    }
  }, [unreadChatCount, user]);

  // Reset tracking when user changes / logs out
  useEffect(() => {
    if (!user) {
      setUnreadChatCount(0);
      setUnreadSystemCount(0);
      setLatestMessage(null);
      setToastMsg(null);
      lastSeenMsgIdRef.current = null;
      initializedRef.current = false;
    }
  }, [user]);

  const refreshSummary = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<UnreadSummaryResponse>('/api/notifications/unread-summary');
      setUnreadChatCount(data.unread_chat_count || 0);
      setUnreadSystemCount(data.unread_system_count || 0);
      setLatestMessage(data.latest_message || null);

      const incoming = data.latest_message;
      if (!initializedRef.current) {
        initializedRef.current = true;
        lastSeenMsgIdRef.current = incoming?.id ?? 0;
        return;
      }

      if (incoming && incoming.id > (lastSeenMsgIdRef.current || 0)) {
        lastSeenMsgIdRef.current = incoming.id;
        const viewingThisConv = isChatOpen && activeConversationId === incoming.conversation_id;
        if (!viewingThisConv) {
          playNotificationChime();
          setToastMsg(incoming);
          if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = window.setTimeout(() => {
            setToastMsg(null);
          }, 7000);
        }
      }
    } catch {
      // silent polling failure
    }
  }, [user, isChatOpen, activeConversationId]);

  // 4-second polling that automatically pauses when document.hidden === true
  useEffect(() => {
    if (!user) return;

    let timer: number | null = null;

    const startPolling = () => {
      if (timer) window.clearInterval(timer);
      if (document.hidden) return;
      refreshSummary();
      timer = window.setInterval(() => {
        if (!document.hidden) {
          refreshSummary();
        }
      }, 4000);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (timer) {
          window.clearInterval(timer);
          timer = null;
        }
      } else {
        startPolling();
      }
    };

    startPolling();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (timer) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user, refreshSummary]);

  const handleReplyFromToast = () => {
    if (!toastMsg) return;
    setActiveConversationId(toastMsg.conversation_id);
    openChat();
    setToastMsg(null);
  };

  return (
    <NotificationContext.Provider
      value={{
        unreadChatCount,
        unreadSystemCount,
        latestMessage,
        refreshSummary,
        setUnreadSystemCount,
      }}
    >
      {children}

      {/* Global Top Sliding In-App Push Notification Toast Banner */}
      {toastMsg && (
        <div className="fixed top-3 right-3 left-3 sm:left-auto sm:w-[380px] z-[90] animate-bounce-once">
          <div className="bg-white border-l-4 border-[#ee4d2d] rounded-xl shadow-2xl border border-orange-200 p-3.5 flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-[#ee4d2d] text-white flex items-center justify-center shrink-0 shadow">
              <MessageCircle className="w-5 h-5" />
            </div>
            <button
              type="button"
              onClick={handleReplyFromToast}
              className="flex-1 min-w-0 text-left cursor-pointer"
            >
              <div className="text-xs font-black text-gray-900 truncate">
                💬 {toastMsg.sender_name}
              </div>
              <div className="text-xs text-gray-600 line-clamp-2 mt-0.5">{toastMsg.content}</div>
              <div className="text-[11px] font-bold text-[#ee4d2d] mt-1">
                Bấm để trả lời ngay →
              </div>
            </button>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              className="text-gray-400 hover:text-gray-700 p-1 cursor-pointer shrink-0"
              aria-label="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </NotificationContext.Provider>
  );
}

export function useRealtimeNotifications() {
  return useContext(NotificationContext);
}
