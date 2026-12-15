import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router';
import { AuthProvider } from './context/AuthContext';
import { LocationProvider } from './context/LocationContext';
import { CartProvider } from './context/CartContext';
import { ChatProvider } from './context/ChatContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ChatDrawer } from './components/ChatDrawer';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/buyer/HomePage';
import { ProductDetailPage } from './pages/buyer/ProductDetailPage';
import { ShopPage } from './pages/buyer/ShopPage';
import { CartPage } from './pages/buyer/CartPage';
import { CheckoutPage } from './pages/buyer/CheckoutPage';
import { OrdersPage } from './pages/buyer/OrdersPage';
import { SellerPortalPage } from './pages/seller/SellerPortalPage';
import { AdminPortalPage } from './pages/admin/AdminPortalPage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <LocationProvider>
          <CartProvider>
            <ChatProvider>
              <Routes>
                {/* Public & Buyer Routes */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/" element={<HomePage />} />
                <Route path="/product/:id" element={<ProductDetailPage />} />
                <Route path="/shop/:id" element={<ShopPage />} />

                {/* Authenticated Buyer Routes */}
                <Route
                  path="/cart"
                  element={
                    <ProtectedRoute>
                      <CartPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/checkout"
                  element={
                    <ProtectedRoute>
                      <CheckoutPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/orders"
                  element={
                    <ProtectedRoute>
                      <OrdersPage />
                    </ProtectedRoute>
                  }
                />

                {/* Vendor / Seller Portal */}
                <Route
                  path="/seller/*"
                  element={
                    <ProtectedRoute allowedRoles={['VENDOR']}>
                      <SellerPortalPage />
                    </ProtectedRoute>
                  }
                />

                {/* Admin SaaS Revenue Portal */}
                <Route
                  path="/admin/*"
                  element={
                    <ProtectedRoute allowedRoles={['ADMIN']}>
                      <AdminPortalPage />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>

              {/* Global Floating 2-Way Chat Drawer (User<->Vendor & Vendor<->Admin) */}
              <ChatDrawer />
            </ChatProvider>
          </CartProvider>
        </LocationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
