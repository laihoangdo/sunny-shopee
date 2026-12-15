import React, { createContext, useContext, useState } from 'react';
import { apiFetch } from '../lib/api';

export interface PendingCardAttachment {
  type: 'PRODUCT_CARD' | 'ORDER_CARD' | 'PLAN_CARD';
  metadata: Record<string, any>;
}

interface ChatContextValue {
  isOpen: boolean;
  activeConversationId: number | null;
  pendingAttachment: PendingCardAttachment | null;
  openChat: () => void;
  closeChat: () => void;
  openChatWithShop: (shopId: number, attachment?: PendingCardAttachment) => Promise<void>;
  openChatWithAdmin: (shopId?: number, attachment?: PendingCardAttachment) => Promise<void>;
  setActiveConversationId: (id: number | null) => void;
  clearPendingAttachment: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<PendingCardAttachment | null>(null);

  const openChatWithShop = async (shopId: number, attachment?: PendingCardAttachment) => {
    const res = await apiFetch<{ conversation: { id: number } }>('/api/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({ type: 'USER_VENDOR', shopId }),
    });
    setActiveConversationId(res.conversation.id);
    if (attachment) setPendingAttachment(attachment);
    setIsOpen(true);
  };

  const openChatWithAdmin = async (shopId?: number, attachment?: PendingCardAttachment) => {
    const res = await apiFetch<{ conversation: { id: number } }>('/api/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({ type: 'VENDOR_ADMIN', shopId }),
    });
    setActiveConversationId(res.conversation.id);
    if (attachment) setPendingAttachment(attachment);
    setIsOpen(true);
  };

  return (
    <ChatContext.Provider
      value={{
        isOpen,
        activeConversationId,
        pendingAttachment,
        openChat: () => setIsOpen(true),
        closeChat: () => setIsOpen(false),
        openChatWithShop,
        openChatWithAdmin,
        setActiveConversationId,
        clearPendingAttachment: () => setPendingAttachment(null),
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}
