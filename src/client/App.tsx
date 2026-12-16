import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LocationProvider } from './context/LocationContext';
import { CartProvider } from './context/CartContext';
import { ChatProvider } from './context/ChatContext';
import { GlobalNotificationProvider } from './context/NotificationContext';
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
import { CommunityPage } from './pages/community/CommunityPage';
import { B2BWholesalePage } from './pages/b2b/B2BWholesalePage';
import { DriverPortalPage } from './pages/driver/DriverPortalPage';
import { PartnerPortalPage } from './pages/partner/PartnerPortalPage';
import { QrPosterPage } from './pages/seller/QrPosterPage';
import { MultiMarketSyncPage } from './pages/seller/MultiMarketSyncPage';
import { ShopeeOAuthConsentPage } from './pages/seller/ShopeeOAuthConsentPage';
import { ServicesPage } from './pages/services/ServicesPage';
import { AccountPage } from './pages/account/AccountPage';

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
      <AuthProvider>
        <LocationProvider>
          <CartProvider>
            <ChatProvider>
              <GlobalNotificationProvider>
                <Routes>
                  {/* Public & Buyer Routes */}
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<LoginPage initialMode="REGISTER" />} />
                  <Route path="/shopee-oauth-demo" element={<ShopeeOAuthConsentPage />} />
                <Route path="/" element={<HomePage />} />
                <Route path="/product/:id" element={<ProductDetailPage />} />
                <Route path="/shop/:id" element={<ShopPage />} />
                <Route path="/community" element={<CommunityPage />} />
                <Route path="/services" element={<ServicesPage />} />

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
                <Route
                  path="/account/*"
                  element={
                    <ProtectedRoute>
                      <AccountPage />
                    </ProtectedRoute>
                  }
                />

                {/* B2B Wholesale (Vendor & Admin only) */}
                <Route
                  path="/b2b-wholesale"
                  element={
                    <ProtectedRoute allowedRoles={['VENDOR', 'ADMIN']}>
                      <B2BWholesalePage />
                    </ProtectedRoute>
                  }
                />

                {/* Local Driver / Shipper Xã Portal */}
                <Route
                  path="/driver"
                  element={
                    <ProtectedRoute allowedRoles={['DRIVER']}>
                      <DriverPortalPage />
                    </ProtectedRoute>
                  }
                />

                {/* Regional Partner (SUB_ADMIN) Portal */}
                <Route
                  path="/partner/*"
                  element={
                    <ProtectedRoute allowedRoles={['SUB_ADMIN']}>
                      <PartnerPortalPage />
                    </ProtectedRoute>
                  }
                />

                {/* Seller Multi-Market Sync (Shopee / TikTok / Lazada) */}
                <Route
                  path="/seller/multi-market"
                  element={
                    <ProtectedRoute allowedRoles={['VENDOR']}>
                      <MultiMarketSyncPage />
                    </ProtectedRoute>
                  }
                />

                {/* Seller QR Counter Poster */}
                <Route
                  path="/seller/qr-poster"
                  element={
                    <ProtectedRoute allowedRoles={['VENDOR', 'STAFF']}>
                      <QrPosterPage />
                    </ProtectedRoute>
                  }
                />

                {/* Vendor / Staff Seller Portal */}
                <Route
                  path="/seller/*"
                  element={
                    <ProtectedRoute allowedRoles={['VENDOR', 'STAFF']}>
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

                <ChatDrawer />
              </GlobalNotificationProvider>
            </ChatProvider>
          </CartProvider>
        </LocationProvider>
      </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
