import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  MessageCircle,
  X,
  Send,
  Image as ImageIcon,
  ShieldCheck,
  Store,
  Package,
  Crown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { apiFetch, uploadImageToR2 } from '../lib/api';
import { formatTime, formatVnd } from '../lib/format';

interface ConversationItem {
  id: number;
  type: 'USER_VENDOR' | 'VENDOR_ADMIN';
  shopId: number;
  peerName: string;
  lastMessageText: string;
  lastMessageAt: number;
}

interface ChatMessage {
  id: number;
  senderId: number;
  senderRole: 'USER' | 'VENDOR' | 'ADMIN';
  messageType: 'TEXT' | 'IMAGE' | 'PRODUCT_CARD' | 'ORDER_CARD' | 'PLAN_CARD';
  content: string;
  attachmentUrl?: string | null;
  metadata?: Record<string, any> | null;
  createdAt: number;
}

export function ChatDrawer() {
  const { user } = useAuth();
  const {
    isOpen,
    activeConversationId,
    pendingAttachment,
    openChat,
    closeChat,
    setActiveConversationId,
    clearPendingAttachment,
  } = useChat();

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const lastIdRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ conversations: ConversationItem[] }>('/api/chat/conversations');
      setConversations(data.conversations || []);
      if (!activeConversationId && data.conversations?.length > 0) {
        setActiveConversationId(data.conversations[0].id);
      }
    } catch {
      // ignore
    }
  }, [user, activeConversationId, setActiveConversationId]);

  const pollMessages = useCallback(
    async (reset = false) => {
      if (!activeConversationId || !user) return;
      try {
        const afterId = reset ? 0 : lastIdRef.current;
        const data = await apiFetch<{ messages: ChatMessage[] }>(
          `/api/chat/conversations/${activeConversationId}/messages?afterId=${afterId}`
        );
        if (reset) {
          setMessages(data.messages || []);
        } else if (data.messages?.length > 0) {
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const merged = [...prev];
            for (const m of data.messages) {
              if (!existingIds.has(m.id)) merged.push(m);
            }
            return merged;
          });
        }
        if (data.messages?.length > 0) {
          lastIdRef.current = data.messages[data.messages.length - 1].id;
        }
      } catch {
        // ignore
      }
    },
    [activeConversationId, user]
  );

  useEffect(() => {
    if (isOpen && user) {
      loadConversations();
    }
  }, [isOpen, user, loadConversations]);

  // Smart Polling (every 4s ONLY when drawer is open to save D1 Free reads)
  useEffect(() => {
    if (!isOpen || !activeConversationId || !user) return;
    lastIdRef.current = 0;
    pollMessages(true);
    const timer = setInterval(() => {
      pollMessages(false);
    }, 4000);
    return () => clearInterval(timer);
  }, [isOpen, activeConversationId, user, pollMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (
    payload: {
      messageType: ChatMessage['messageType'];
      content: string;
      attachmentUrl?: string;
      metadata?: Record<string, any>;
    }
  ) => {
    if (!activeConversationId || !user) return;
    // Optimistic UI message
    const tempId = -Date.now();
    const optimistic: ChatMessage = {
      id: tempId,
      senderId: user.id,
      senderRole: user.role,
      messageType: payload.messageType,
      content: payload.content,
      attachmentUrl: payload.attachmentUrl,
      metadata: payload.metadata,
      createdAt: Date.now(),
    };
    setMessages((prev) => [...prev, optimistic]);

    try {
      const res = await apiFetch<{ message: ChatMessage }>(
        `/api/chat/conversations/${activeConversationId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setMessages((prev) => prev.map((m) => (m.id === tempId ? res.message : m)));
      lastIdRef.current = Math.max(lastIdRef.current, res.message.id);
      loadConversations();
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !pendingAttachment) return;

    if (pendingAttachment) {
      await sendMessage({
        messageType: pendingAttachment.type,
        content: text.trim() || 'Mình muốn hỏi về mục này',
        metadata: pendingAttachment.metadata,
      });
      clearPendingAttachment();
      setText('');
      return;
    }

    const content = text.trim();
    setText('');
    await sendMessage({ messageType: 'TEXT', content });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeConversationId) return;
    setUploading(true);
    try {
      const url = await uploadImageToR2(file, 'chat');
      await sendMessage({ messageType: 'IMAGE', content: '', attachmentUrl: url });
    } catch (err: any) {
      alert(err?.message || 'Lỗi tải ảnh');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  if (!user) return null;

  const activeConv = conversations.find((c) => c.id === activeConversationId);

  return (
    <>
      {!isOpen && (
        <button
          onClick={openChat}
          className="fixed bottom-5 right-5 z-40 bg-[#ee4d2d] hover:bg-[#d73211] text-white px-4 py-3 rounded-full shadow-lg flex items-center gap-2 font-semibold text-sm transition cursor-pointer"
        >
          <MessageCircle className="w-5 h-5" />
          <span>Chat</span>
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-4 right-4 z-50 w-[95vw] sm:w-[680px] h-[520px] bg-white rounded-lg shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
          {/* Header */}
          <div className="shopee-gradient text-white px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <MessageCircle className="w-4 h-4" />
              <span>Trung Tâm Chat Chợ Xã (2 Chiều)</span>
            </div>
            <button onClick={closeChat} className="hover:bg-white/20 p-1 rounded cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 flex min-h-0">
            {/* Conversation Sidebar */}
            <div className="w-44 sm:w-56 border-r border-gray-200 overflow-y-auto bg-gray-50">
              {conversations.length === 0 ? (
                <div className="p-4 text-xs text-gray-500 text-center">
                  Chưa có cuộc trò chuyện nào.
                </div>
              ) : (
                conversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => setActiveConversationId(conv.id)}
                    className={`w-full text-left px-3 py-2.5 border-b border-gray-100 hover:bg-white transition cursor-pointer ${
                      conv.id === activeConversationId ? 'bg-white border-l-4 border-l-[#ee4d2d]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 truncate">
                      {conv.type === 'VENDOR_ADMIN' ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-[#ee4d2d] shrink-0" />
                      ) : (
                        <Store className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                      )}
                      <span className="truncate">{conv.peerName}</span>
                    </div>
                    <div className="text-[11px] text-gray-500 truncate mt-0.5">
                      {conv.lastMessageText || 'Bắt đầu chat...'}
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Active Chat Panel */}
            <div className="flex-1 flex flex-col min-w-0 bg-white">
              {activeConv ? (
                <>
                  <div className="px-3 py-2 border-b text-xs font-semibold text-gray-800 bg-gray-50 flex items-center justify-between">
                    <span>{activeConv.peerName}</span>
                    <span className="text-[10px] text-emerald-600 font-normal">● Trực tuyến</span>
                  </div>

                  {/* Messages List */}
                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-[#fafafa]">
                    {messages.map((m) => {
                      const isMine = m.senderId === user.id;
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[82%] rounded-lg px-3 py-2 text-xs shadow-sm ${
                              isMine
                                ? 'bg-[#ee4d2d] text-white'
                                : 'bg-white border border-gray-200 text-gray-800'
                            }`}
                          >
                            {m.messageType === 'IMAGE' && m.attachmentUrl && (
                              <img
                                src={m.attachmentUrl}
                                alt="chat"
                                className="max-w-[200px] rounded mb-1"
                              />
                            )}

                            {m.messageType === 'PRODUCT_CARD' && m.metadata && (
                              <div className="bg-white text-gray-800 rounded p-2 mb-1.5 border flex gap-2 items-center">
                                {m.metadata.image && (
                                  <img
                                    src={m.metadata.image}
                                    alt=""
                                    className="w-11 h-11 rounded object-cover shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="font-semibold text-[11px] line-clamp-2">
                                    {m.metadata.name}
                                  </div>
                                  <div className="text-[#ee4d2d] font-bold text-xs mt-0.5">
                                    {formatVnd(m.metadata.price)}
                                  </div>
                                </div>
                              </div>
                            )}

                            {m.messageType === 'ORDER_CARD' && m.metadata && (
                              <div className="bg-white text-gray-800 rounded p-2 mb-1.5 border">
                                <div className="flex items-center gap-1 font-bold text-[11px] text-[#ee4d2d]">
                                  <Package className="w-3.5 h-3.5" /> Đơn #{m.metadata.orderCode}
                                </div>
                                <div className="text-[11px] text-gray-600 mt-0.5">
                                  Tổng tiền: {formatVnd(m.metadata.totalAmount)} • {m.metadata.status}
                                </div>
                              </div>
                            )}

                            {m.messageType === 'PLAN_CARD' && m.metadata && (
                              <div className="bg-amber-50 text-gray-900 rounded p-2 mb-1.5 border border-amber-300">
                                <div className="flex items-center gap-1 font-bold text-[11px] text-amber-800">
                                  <Crown className="w-3.5 h-3.5" /> {m.metadata.name}
                                </div>
                                <div className="text-xs font-bold text-[#ee4d2d] mt-0.5">
                                  {formatVnd(m.metadata.priceMonthly)}/tháng
                                </div>
                                <div className="text-[10px] text-gray-600">
                                  {m.metadata.description}
                                </div>
                              </div>
                            )}

                            {m.content && <p className="whitespace-pre-wrap">{m.content}</p>}
                          </div>
                          <span className="text-[10px] text-gray-400 mt-0.5">
                            {formatTime(m.createdAt)}
                          </span>
                        </div>
                      );
                    })}
                    <div ref={bottomRef} />
                  </div>

                  {/* Pending Card Preview */}
                  {pendingAttachment && (
                    <div className="px-3 py-1.5 bg-orange-50 border-t border-orange-200 flex items-center justify-between text-xs">
                      <span className="truncate font-medium text-[#ee4d2d]">
                        Đính kèm:{' '}
                        {pendingAttachment.metadata.name ||
                          `Đơn #${pendingAttachment.metadata.orderCode}`}
                      </span>
                      <button onClick={clearPendingAttachment} className="text-gray-500 cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Input Bar */}
                  <form
                    onSubmit={handleSendText}
                    className="p-2 border-t border-gray-200 flex items-center gap-2"
                  >
                    <label
                      className="p-2 text-gray-500 hover:text-[#ee4d2d] cursor-pointer"
                      title="Gửi ảnh (R2 WebP)"
                    >
                      <ImageIcon className="w-4 h-4" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        disabled={uploading}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder={uploading ? 'Đang nén & tải ảnh...' : 'Nhập tin nhắn...'}
                      className="flex-1 text-xs border rounded-full px-3 py-2 outline-none focus:border-[#ee4d2d]"
                    />
                    <button
                      type="submit"
                      className="bg-[#ee4d2d] hover:bg-[#d73211] text-white p-2 rounded-full cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-gray-400 p-4 text-center">
                  Chọn một cuộc trò chuyện bên trái hoặc bấm "Chat ngay" trên sản phẩm/đại lý.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
