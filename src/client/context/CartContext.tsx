import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../lib/api';
import { useAuth } from './AuthContext';

export interface CartGroupItem {
  id: number;
  productId: number;
  variantId: number | null;
  productName: string;
  variantName: string | null;
  imageUrl: string;
  unitPrice: number;
  stock: number;
  quantity: number;
}

export interface CartGroup {
  shopId: number;
  shopName: string;
  shopBadge: string | null;
  shopWardId: number;
  shopDistrictId: number;
  shippingFeeWard: number;
  shippingFeeDistrict: number;
  items: CartGroupItem[];
}

interface CartContextValue {
  groups: CartGroup[];
  vouchers: any[];
  totalItems: number;
  refreshCart: () => Promise<void>;
  addToCart: (productId: number, variantId?: number | null, quantity?: number) => Promise<void>;
  updateQty: (itemId: number, quantity: number) => Promise<void>;
  removeItem: (itemId: number) => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [groups, setGroups] = useState<CartGroup[]>([]);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [totalItems, setTotalItems] = useState(0);

  const refreshCart = useCallback(async () => {
    if (!user) {
      setGroups([]);
      setTotalItems(0);
      return;
    }
    try {
      const data = await apiFetch<{
        groups: CartGroup[];
        totalItems: number;
        vouchers: any[];
      }>('/api/cart');
      setGroups(data.groups || []);
      setTotalItems(data.totalItems || 0);
      setVouchers(data.vouchers || []);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const addToCart = async (productId: number, variantId?: number | null, quantity = 1) => {
    await apiFetch('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ productId, variantId: variantId || null, quantity }),
    });
    await refreshCart();
  };

  const updateQty = async (itemId: number, quantity: number) => {
    await apiFetch(`/api/cart/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    });
    await refreshCart();
  };

  const removeItem = async (itemId: number) => {
    await apiFetch(`/api/cart/items/${itemId}`, { method: 'DELETE' });
    await refreshCart();
  };

  return (
    <CartContext.Provider
      value={{ groups, vouchers, totalItems, refreshCart, addToCart, updateQty, removeItem }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
