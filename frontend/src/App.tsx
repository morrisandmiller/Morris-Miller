import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { LiveStatsProvider } from "./context/LiveStatsContext";
import { ProductsProvider } from "./context/ProductsContext";
import { SettingsProvider } from "./context/SettingsContext";
import { StoreProvider } from "./context/StoreContext";
import { ScrollToTop } from "./components/ScrollToTop";
import { Layout } from "./components/Layout";
import { RequireAdmin, RequireAuth } from "./components/RouteGuards";
import { HomePage } from "./pages/HomePage";
import { CategoryPage } from "./pages/CategoryPage";
import { LoginPage } from "./pages/LoginPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { OAuthCallbackPage } from "./pages/OAuthCallbackPage";
import { SignupPage } from "./pages/SignupPage";
import { PolicyPage } from "./pages/PolicyPage";
import { AccountPage } from "./pages/AccountPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { ShoppingBagPage } from "./pages/ShoppingBagPage";
import { OrderSuccessPage } from "./pages/OrderSuccessPage";
import { MyOrdersPage } from "./pages/MyOrdersPage";
import { CustomerOrderDetailPage } from "./pages/CustomerOrderDetailPage";
import { ProfilePage } from "./pages/ProfilePage";
import { TrackOrderPage } from "./pages/TrackOrderPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { FavoritesPage } from "./pages/FavoritesPage";
import { ChangePasswordPage } from "./pages/ChangePasswordPage";

const AdminApp = lazy(() => import("./admin/AdminApp"));

export function App() {
  return (
    <AuthProvider>
      <LiveStatsProvider>
        <SettingsProvider>
          <ProductsProvider>
            <StoreProvider>
              <BrowserRouter>
                <ScrollToTop />
                <Routes>
                  <Route element={<RequireAdmin />}>
                    <Route
                      path="/admin/*"
                      element={
                        <Suspense fallback={<div className="min-h-screen bg-newsprintWarm p-8 text-center text-xs text-inkMuted">Loading administration…</div>}>
                          <AdminApp />
                        </Suspense>
                      }
                    />
                  </Route>
                  <Route element={<Layout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/men" element={<CategoryPage />} />
                    <Route path="/women" element={<CategoryPage />} />
                    <Route path="/accessories" element={<CategoryPage />} />
                    <Route path="/favorites" element={<FavoritesPage />} />
                    <Route path="/bag" element={<ShoppingBagPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/change-password" element={<ChangePasswordPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                    <Route path="/reset-password" element={<ResetPasswordPage />} />
                    <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
                    <Route path="/signup" element={<SignupPage />} />
                    <Route path="/track" element={<TrackOrderPage />} />
                    <Route path="/privacy" element={<PolicyPage kind="privacy" />} />
                    <Route path="/terms" element={<PolicyPage kind="terms" />} />
                    <Route path="/shipping-returns" element={<PolicyPage kind="shipping-returns" />} />

                    <Route element={<RequireAuth />}>
                      <Route path="/checkout" element={<CheckoutPage />} />
                      <Route path="/order-success/:orderId" element={<OrderSuccessPage />} />
                      <Route path="/account" element={<AccountPage />} />
                      <Route path="/account/orders" element={<MyOrdersPage />} />
                      <Route
                        path="/account/orders/:orderId"
                        element={<CustomerOrderDetailPage />}
                      />
                      <Route path="/account/profile" element={<ProfilePage />} />
                    </Route>

                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Routes>
              </BrowserRouter>
            </StoreProvider>
          </ProductsProvider>
        </SettingsProvider>
      </LiveStatsProvider>
    </AuthProvider>
  );
}

export default App;
