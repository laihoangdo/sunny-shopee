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
  Mic,
  Square,
  FilePlus2,
  CheckCircle2,
  QrCode,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useRealtimeNotifications } from '../context/NotificationContext';
import { apiFetch, uploadAudioToR2, uploadImageToR2 } from '../lib/api';
import { formatTime, formatVnd } from '../lib/format';

interface ConversationItem {
  id: number;
  type: 'USER_VENDOR' | 'VENDOR_ADMIN';
  shopId: number;
  peerName: string;
  unreadCount?: number;
  lastMessageText: string;
  lastMessageAt: number;
}

interface ChatMessage {
  id: number;
  senderId: number;
  senderRole: 'USER' | 'VENDOR' | 'ADMIN' | 'DRIVER' | 'STAFF' | 'SUB_ADMIN';
  messageType:
    | 'TEXT'
    | 'IMAGE'
    | 'VOICE'
    | 'PRODUCT_CARD'
    | 'ORDER_CARD'
    | 'PLAN_CARD'
    | 'DRAFT_ORDER'
    | 'DEBT_QR';
  content: string;
  attachmentUrl?: string | null;
  metadata?: Record<string, any> | null;
  createdAt: number;
}

export function ChatDrawer() {
  const { user } = useAuth();
  const { unreadChatCount, refreshSummary } = useRealtimeNotifications();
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
  const [mobileShowList, setMobileShowList] = useState(false);
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  // Seller Quick Draft Order Modal inside Chat
  const [showDraftModal, setShowDraftModal] = useState(false);
  const [shopProducts, setShopProducts] = useState<any[]>([]);
  const [draftItems, setDraftItems] = useState<Record<number, number>>({});
  const [draftShipFee, setDraftShipFee] = useState(8000);
  const [draftNote, setDraftNote] = useState('');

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

  useEffect(() => {
    if (!isOpen || !activeConversationId || !user) return;
    lastIdRef.current = 0;
    pollMessages(true);
    // Explicitly reset unread counter on server & refresh global badge immediately
    apiFetch(`/api/chat/conversations/${activeConversationId}/read`, { method: 'POST' })
      .then(() => {
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConversationId ? { ...c, unreadCount: 0 } : c))
        );
        refreshSummary();
      })
      .catch(() => {});

    const timer = setInterval(() => {
      pollMessages(false);
    }, 4000);
    return () => clearInterval(timer);
  }, [isOpen, activeConversationId, user, pollMessages, refreshSummary]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (payload: {
    messageType: ChatMessage['messageType'];
    content: string;
    attachmentUrl?: string;
    metadata?: Record<string, any>;
  }) => {
    if (!activeConversationId || !user) return;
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

  // V2: Voice Note Recording -> Upload to R2
  const toggleVoiceRecording = async () => {
    if (recording && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setUploading(true);
        try {
          const url = await uploadAudioToR2(blob, 'voice');
          await sendMessage({
            messageType: 'VOICE',
            content: 'Tin nhắn thoại đặt hàng',
            attachmentUrl: url,
          });
        } catch (err: any) {
          alert(err?.message || 'Không thể gửi ghi âm');
        } finally {
          setUploading(false);
        }
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      alert('Trình duyệt không hỗ trợ hoặc chưa cấp quyền Micro.');
    }
  };

  // V2: Seller Quick Draft Order inside Chat
  const openDraftOrderModal = async () => {
    const res = await apiFetch<any>('/api/seller/products').catch(() => ({ products: [] }));
    setShopProducts(res.products || []);
    setDraftItems({});
    setShowDraftModal(true);
  };

  const sendDraftOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversationId) return;
    const selected = shopProducts
      .filter((p) => (draftItems[p.id] || 0) > 0)
      .map((p) => ({
        productId: p.id,
        name: p.name,
        price: p.price,
        quantity: draftItems[p.id],
        imageUrl: p.images?.[0] || '',
      }));
    if (selected.length === 0) return alert('Chọn ít nhất 1 sản phẩm');
    await apiFetch('/api/chat/draft-order', {
      method: 'POST',
      body: JSON.stringify({
        conversationId: activeConversationId,
        items: selected,
        shippingFee: draftShipFee,
        note: draftNote,
      }),
    });
    setShowDraftModal(false);
    pollMessages(true);
  };

  const confirmDraftOrder = async (messageId: number) => {
    try {
      const res = await apiFetch<any>(`/api/chat/draft-order/${messageId}/confirm`, {
        method: 'POST',
      });
      alert(`Đã chốt đơn #${res.order.orderCode} thành công!`);
      pollMessages(true);
    } catch (err: any) {
      alert(err?.message || 'Không thể xác nhận đơn');
    }
  };

  if (!user) return null;

  const activeConv = conversations.find((c) => c.id === activeConversationId);
  const canCreateDraft =
    (user.role === 'VENDOR' || user.role === 'STAFF') && activeConv?.type === 'USER_VENDOR';

  return (
    <>
      {!isOpen && (
        <button
          onClick={openChat}
          className="fixed bottom-20 md:bottom-5 right-4 md:right-5 z-30 bg-[#ee4d2d] hover:bg-[#d73211] text-white min-h-[46px] px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2 font-semibold text-sm transition cursor-pointer"
        >
          <div className="relative">
            <MessageCircle className="w-5 h-5" />
            {unreadChatCount > 0 && (
              <span className="absolute -top-2 -right-2.5 bg-red-600 ring-2 ring-white text-white text-[10px] font-black min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center animate-pulse">
                {unreadChatCount > 99 ? '99+' : unreadChatCount}
              </span>
            )}
          </div>
          <span>Chat</span>
        </button>
      )}

      {isOpen && (
        <div className="fixed inset-0 md:inset-auto md:bottom-4 md:right-4 z-50 w-full md:w-[700px] h-[100dvh] md:h-[550px] bg-white md:rounded-t-xl md:rounded-b-lg shadow-2xl md:border border-gray-200 flex flex-col overflow-hidden">
          <div className="shopee-gradient text-white px-3 md:px-4 py-2.5 pt-safe flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 font-bold text-sm min-w-0">
              {!mobileShowList && activeConv ? (
                <button
                  type="button"
                  onClick={() => setMobileShowList(true)}
                  className="md:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full hover:bg-white/20 cursor-pointer shrink-0"
                  aria-label="Danh sách hội thoại"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              ) : (
                <MessageCircle className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">
                {!mobileShowList && activeConv ? activeConv.peerName : 'Chat Chợ Xã (Ghi Âm • Chốt Đơn)'}
              </span>
            </div>
            <button
              onClick={closeChat}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center hover:bg-white/20 rounded-full cursor-pointer shrink-0"
              aria-label="Đóng chat"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 flex min-h-0">
            {/* Sidebar (Full-width on mobile when mobileShowList, fixed left on Desktop) */}
            <div
              className={`${
                mobileShowList || !activeConv ? 'flex' : 'hidden md:flex'
              } w-full md:w-52 flex-col border-r border-gray-200 overflow-y-auto bg-gray-50`}
            >
              {conversations.length === 0 ? (
                <div className="p-4 text-xs text-gray-500 text-center">Chưa có hội thoại.</div>
              ) : (
                conversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => {
                      setActiveConversationId(conv.id);
                      setMobileShowList(false);
                    }}
                    className={`w-full min-h-[56px] text-left px-3 py-2.5 border-b border-gray-100 hover:bg-white transition cursor-pointer ${
                      conv.id === activeConversationId ? 'bg-white border-l-4 border-l-[#ee4d2d]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 text-xs font-semibold text-gray-900">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {conv.type === 'VENDOR_ADMIN' ? (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#ee4d2d] shrink-0" />
                        ) : (
                          <Store className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                        )}
                        <span className="truncate">{conv.peerName}</span>
                      </div>
                      {(conv.unreadCount || 0) > 0 && (
                        <span className="bg-red-600 text-white text-[10px] font-black min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center shrink-0 animate-pulse">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-gray-500 truncate mt-0.5">
                      {conv.lastMessageText || 'Bắt đầu chat...'}
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Active Chat Panel */}
            <div
              className={`${
                !mobileShowList && activeConv ? 'flex' : 'hidden md:flex'
              } flex-1 flex-col min-w-0 bg-white`}
            >
              {activeConv ? (
                <>
                  <div className="px-3 py-2 border-b text-xs font-semibold text-gray-800 bg-gray-50 flex items-center justify-between gap-2">
                    <span className="truncate">{activeConv.peerName}</span>
                    {canCreateDraft && (
                      <button
                        onClick={openDraftOrderModal}
                        className="bg-[#ee4d2d] text-white px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" /> Tạo đơn ngay
                      </button>
                    )}
                  </div>

                  {/* Messages */}
                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-[#fafafa]">
                    {messages.map((m) => {
                      const isMine = m.senderId === user.id;
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-lg px-3 py-2 text-xs shadow-sm ${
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

                            {m.messageType === 'VOICE' && m.attachmentUrl && (
                              <div className="mb-1">
                                <audio controls src={m.attachmentUrl} className="h-8 max-w-[220px]" />
                              </div>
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
                              </div>
                            )}

                            {/* V2: Draft Order Card with 1-tap Confirm */}
                            {m.messageType === 'DRAFT_ORDER' && m.metadata && (
                              <div className="bg-white text-gray-900 rounded p-2.5 mb-1 border border-orange-300 space-y-1.5 min-w-[210px]">
                                <div className="font-bold text-xs text-[#ee4d2d] flex items-center gap-1">
                                  <Package className="w-3.5 h-3.5" /> ĐƠN HÀNG NHÁP TỪ SHOP
                                </div>
                                {(m.metadata.items || []).map((it: any, idx: number) => (
                                  <div key={idx} className="flex justify-between text-[11px]">
                                    <span className="truncate max-w-[140px]">
                                      {it.name} x{it.quantity}
                                    </span>
                                    <span className="font-semibold">
                                      {formatVnd(it.price * it.quantity)}
                                    </span>
                                  </div>
                                ))}
                                <div className="border-t pt-1 flex justify-between text-[11px]">
                                  <span>Phí ship thỏa thuận:</span>
                                  <span>{formatVnd(m.metadata.shippingFee)}</span>
                                </div>
                                <div className="flex justify-between font-black text-xs text-[#ee4d2d]">
                                  <span>TỔNG CỘNG:</span>
                                  <span>{formatVnd(m.metadata.totalAmount)}</span>
                                </div>
                                {m.metadata.confirmed ? (
                                  <div className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2 py-1 rounded flex items-center justify-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Đã chốt đơn #{m.metadata.orderCode}
                                  </div>
                                ) : (
                                  user.role === 'USER' && (
                                    <button
                                      onClick={() => confirmDraftOrder(m.id)}
                                      className="w-full bg-[#ee4d2d] hover:bg-[#d73211] text-white font-bold py-1.5 rounded text-xs cursor-pointer"
                                    >
                                      Xác nhận đặt hàng (1 chạm)
                                    </button>
                                  )
                                )}
                              </div>
                            )}

                            {/* V2: VietQR Debt Reminder Card */}
                            {m.messageType === 'DEBT_QR' && m.metadata && (
                              <div className="bg-white text-gray-900 rounded p-2.5 mb-1 border border-amber-300 text-center space-y-1.5">
                                <div className="font-bold text-xs text-[#ee4d2d] flex items-center justify-center gap-1">
                                  <QrCode className="w-3.5 h-3.5" /> SỔ NỢ: {formatVnd(m.metadata.totalDebt)}
                                </div>
                                {m.metadata.vietQrUrl && (
                                  <img
                                    src={m.metadata.vietQrUrl}
                                    alt="VietQR Debt"
                                    className="w-40 mx-auto rounded border"
                                  />
                                )}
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

                  <form
                    onSubmit={handleSendText}
                    className="p-2 pb-safe border-t border-gray-200 flex items-center gap-1.5 bg-white shrink-0"
                  >
                    <label
                      className="min-h-[42px] min-w-[42px] flex items-center justify-center text-gray-500 hover:text-[#ee4d2d] cursor-pointer shrink-0"
                      title="Chụp/Gửi ảnh danh sách đi chợ (R2)"
                    >
                      <ImageIcon className="w-5 h-5" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        disabled={uploading}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={toggleVoiceRecording}
                      className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full cursor-pointer shrink-0 ${
                        recording
                          ? 'bg-red-600 text-white animate-pulse'
                          : 'text-gray-500 hover:text-[#ee4d2d]'
                      }`}
                      title={recording ? 'Dừng & gửi ghi âm' : 'Ghi âm giọng nói đặt hàng'}
                    >
                      {recording ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
                    </button>
                    <input
                      type="text"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder={
                        recording
                          ? 'Đang ghi âm...'
                          : uploading
                            ? 'Đang tải...'
                            : 'Nhập tin nhắn...'
                      }
                      className="flex-1 min-w-0 min-h-[42px] text-sm border rounded-full px-3.5 py-2 outline-none focus:border-[#ee4d2d]"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] min-w-[42px] flex items-center justify-center bg-[#ee4d2d] hover:bg-[#d73211] text-white rounded-full cursor-pointer shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-gray-400 p-4 text-center">
                  Chọn cuộc trò chuyện bên trái hoặc bấm "Chat ngay".
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Seller Quick Draft Order */}
      {showDraftModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={sendDraftOrder}
            className="bg-white rounded-lg max-w-md w-full p-5 space-y-3"
          >
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="font-bold text-sm text-[#ee4d2d]">Tạo Đơn Hàng Nháp Trong Chat</h3>
              <button type="button" onClick={() => setShowDraftModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto divide-y border rounded">
              {shopProducts.map((p) => (
                <div key={p.id} className="p-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{p.name}</div>
                    <div className="text-[#ee4d2d] font-bold">{formatVnd(p.price)}</div>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={draftItems[p.id] || 0}
                    onChange={(e) =>
                      setDraftItems((prev) => ({ ...prev, [p.id]: Number(e.target.value) }))
                    }
                    className="w-16 border rounded px-2 py-1 text-center"
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-gray-500">Phí ship thỏa thuận (đ)</label>
                <input
                  type="number"
                  value={draftShipFee}
                  onChange={(e) => setDraftShipFee(Number(e.target.value))}
                  className="w-full border rounded px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] text-gray-500">Ghi chú đơn</label>
                <input
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Giao sau 15 phút"
                  className="w-full border rounded px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full bg-[#ee4d2d] text-white font-bold py-2 rounded text-xs cursor-pointer"
            >
              Gửi Thẻ Đơn Nháp Cho Khách Chốt 1 Chạm
            </button>
          </form>
        </div>
      )}
    </>
  );
}
