import React from 'react';
import { useState, useEffect, Suspense, useCallback, useMemo } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useSearchParams, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { BranchProvider, useBranch } from './context/BranchContext';
import './styles/App.css';
import SaaSLayout from './components/SaaSLayout';

const CustomerMenu = React.lazy(() => import('./pages/CustomerMenu'));
const CartPage = React.lazy(() => import('./pages/CartPage'));
const OrderHistory = React.lazy(() => import('./pages/OrderHistory'));
const OwnerDashboard = React.lazy(() => import('./pages/OwnerDashboard'));
const Login = React.lazy(() => import('./pages/Login'));
const SuperAdminDashboard = React.lazy(() => import('./pages/SuperAdminDashboard'));
const StaffDashboard = React.lazy(() => import('./pages/StaffDashboard'));
const OwnerSetup = React.lazy(() => import('./pages/OwnerSetup'));
const OwnerProfilePage = React.lazy(() => import('./pages/OwnerProfilePage'));
const KitchenDashboard = React.lazy(() => import('./pages/KitchenDashboard'));
const WaiterDashboard = React.lazy(() => import('./pages/WaiterDashboard'));
const CashierDashboard = React.lazy(() => import('./pages/CashierDashboard'));
const ManagerDashboard = React.lazy(() => import('./pages/ManagerDashboard'));
const EmployeePayrollPage = React.lazy(() => import('./pages/EmployeePayrollPage'));
const Unauthorized = React.lazy(() => import('./pages/Unauthorized'));
const StaffOrderWorkspace = React.lazy(() => import('./pages/StaffOrderWorkspace'));

function HomeRoute({ cart, addToCart, increaseQuantity, decreaseQuantity }) {
  const [searchParams] = useSearchParams();
  const { user, loading } = useAuth();
  
  const hasQrParams = Boolean(searchParams.get('table') || searchParams.get('cafeId'));

  // 1. If QR scan with query params -> Customer Menu
  if (hasQrParams) {
    return (
      <CustomerMenu 
        cart={cart}
        addToCart={addToCart}
        increaseQuantity={increaseQuantity}
        decreaseQuantity={decreaseQuantity}
      />
    );
  }

  // 2. If Auth is still verifying session
  if (loading) {
    return (
      <div className="initial-splash">
        <div className="spinner" style={{ border: '2px solid #5C4331', borderTop: '2px solid #6F4E37', borderRadius: '50%', width: '30px', height: '30px', animation: 'spin 0.8s linear infinite' }}></div>
        <div style={{ marginTop: '10px', color: '#A0826C' }}>Loading Cafe Portal...</div>
      </div>
    );
  }

  // 3. If user is logged in -> redirect to their role dashboard
  if (user) {
    const role = (user.role || '').toLowerCase();
    if (role === 'super_admin') {
      return <Navigate to="/super-admin/dashboard" replace />;
    } else if (role === 'admin' || role === 'owner') {
      return <Navigate to="/owner/dashboard" replace />;
    } else if (role === 'manager') {
      return <Navigate to="/manager/dashboard" replace />;
    } else {
      // staff, chef, waiter, cashier, waiter_cashier
      return <Navigate to="/staff/workspace" replace />;
    }
  }

  // 4. If no QR query params and user is NOT logged in -> redirect to login
  return <Navigate to="/login" replace />;
}

function AppContent() {
  const { user } = useAuth();
  const [cart, setCart] = useState([]);
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { activeBranchId, switchBranch } = useBranch();
  const tableParam = searchParams.get('table');
  const cafeIdParam = searchParams.get('cafeId');
  const sourceParam = searchParams.get('source');
  const branchIdParam = searchParams.get('branchId');

  // Synchronously initialize table number state from query param or session/local storage
  const [tableNumber, setTableNumber] = useState(() => {
    const val = tableParam || sessionStorage.getItem('tableNumber') || localStorage.getItem('customerTableNumber') || '';
    if (tableParam) {
      sessionStorage.setItem('tableNumber', tableParam);
      localStorage.setItem('customerTableNumber', tableParam);
    }
    return val;
  });

  // Synchronously initialize cafe ID state from query param or session/local storage
  const [cafeId, setCafeId] = useState(() => {
    const val = cafeIdParam || sessionStorage.getItem('cafeId') || localStorage.getItem('customerCafeId') || '';
    if (cafeIdParam) {
      sessionStorage.setItem('cafeId', cafeIdParam);
      localStorage.setItem('customerCafeId', cafeIdParam);
    }
    return val;
  });

  // Synchronously initialize branch ID state from query param or session/local storage
  const [branchId, setBranchId] = useState(() => {
    const val = branchIdParam || sessionStorage.getItem('branchId') || localStorage.getItem('customerBranchId') || '';
    if (branchIdParam) {
      sessionStorage.setItem('branchId', branchIdParam);
      localStorage.setItem('customerBranchId', branchIdParam);
    }
    return val;
  });

  // Save source param to session storage if present
  useEffect(() => {
    if (sourceParam === 'staff') {
      sessionStorage.setItem('orderSource', 'staff');
    } else if (!sourceParam && (!user || !['admin', 'owner', 'manager', 'chef', 'waiter', 'cashier', 'waiter_cashier', 'staff', 'super_admin'].includes(user?.role?.toLowerCase()))) {
      sessionStorage.removeItem('orderSource');
    }
  }, [sourceParam, user]);

  // Sync tableNumber state when search parameter changes reactively
  useEffect(() => {
    if (tableParam) {
      setTableNumber(tableParam);
      sessionStorage.setItem('tableNumber', tableParam);
      
    }
  }, [tableParam]);

  // Sync cafeId state when search parameter changes reactively
  useEffect(() => {
    if (cafeIdParam) {
      setCafeId(cafeIdParam);
      sessionStorage.setItem('cafeId', cafeIdParam);
      
    }
  }, [cafeIdParam]);

  // Sync branchId state when search parameter changes reactively
  useEffect(() => {
    if (branchIdParam) {
      setBranchId(branchIdParam);
      sessionStorage.setItem('branchId', branchIdParam);
    }
    if (branchIdParam && branchIdParam !== activeBranchId) {
      switchBranch(branchIdParam);
    }
  }, [branchIdParam, activeBranchId, switchBranch]);

  // Cart operations
  const addToCart = useCallback((item) => {
    setCart((prevCart) => {
      const existing = prevCart.find((cartItem) => cartItem.item.id === item.id);
      if (existing) {
        return prevCart.map((cartItem) =>
          cartItem.item.id === item.id
            ? { ...cartItem, quantity: cartItem.quantity + 1 }
            : cartItem
        );
      }
      return [...prevCart, { item, quantity: 1 }];
    });
  }, []);

  const increaseQuantity = useCallback((id) => {
    setCart((prevCart) =>
      prevCart.map((cartItem) =>
        cartItem.item.id === id
          ? { ...cartItem, quantity: cartItem.quantity + 1 }
          : cartItem
      )
    );
  }, []);

  const decreaseQuantity = useCallback((id) => {
    setCart((prevCart) => {
      const existing = prevCart.find((cartItem) => cartItem.item.id === id);
      if (existing && existing.quantity === 1) {
        // Remove item if quantity becomes 0
        return prevCart.filter((cartItem) => cartItem.item.id !== id);
      }
      return prevCart.map((cartItem) =>
        cartItem.item.id === id
          ? { ...cartItem, quantity: cartItem.quantity - 1 }
          : cartItem
      );
    });
  }, []);

  const removeFromCart = useCallback((id) => {
    setCart((prevCart) => prevCart.filter((cartItem) => cartItem.item.id !== id));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const totalItemCount = useMemo(() => cart.reduce((acc, curr) => acc + curr.quantity, 0), [cart]);

  // Determine if we are on an administrative or auth portal page to hide customer elements
  const isAdminOrAuthRoute = 
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/owner') ||
    location.pathname.startsWith('/super-admin') ||
    location.pathname.startsWith('/staff') ||
    location.pathname.startsWith('/manager') ||
    location.pathname.startsWith('/kitchen') ||
    location.pathname.startsWith('/waiter') ||
    location.pathname.startsWith('/cashier') ||
    location.pathname.startsWith('/employee') ||
    location.pathname === '/owner-setup' ||
    location.pathname === '/unauthorized' ||
    location.pathname === '/login';

  // Standalone full-page routes (without SaaSLayout's inner scroll pane) need normal document scrolling
  const isStandaloneAdminOrAuth =
    location.pathname === '/owner-setup' ||
    location.pathname === '/unauthorized' ||
    location.pathname === '/login';
  const usesSaaSShellLock = isAdminOrAuthRoute && !isStandaloneAdminOrAuth;

  return (
    <div className={`app-container${usesSaaSShellLock ? ' admin-no-padding' : isStandaloneAdminOrAuth ? ' admin-scrollable' : ''}`}>
      {!isAdminOrAuthRoute && (
        <Navbar tableNumber={tableNumber} cafeId={cafeId} cartItemCount={totalItemCount} />
      )}
      
      <main className={`main-content${usesSaaSShellLock ? ' admin-full-width' : isStandaloneAdminOrAuth ? ' admin-scrollable-full' : ''}`}>
        <Suspense fallback={<div className="initial-splash"><div className="spinner" style={{ border: '2px solid #5C4331', borderTop: '2px solid #6F4E37', borderRadius: '50%', width: '30px', height: '30px', animation: 'spin 0.8s linear infinite' }}></div><div style={{ marginTop: '10px', color: '#A0826C' }}>Loading Cafe Portal...</div></div>}>
          <Routes>
            {/* Customer / Ordering Flow */}
          <Route 
            path="/" 
            element={
              <HomeRoute 
                cart={cart}
                addToCart={addToCart}
                increaseQuantity={increaseQuantity}
                decreaseQuantity={decreaseQuantity}
              />
            } 
          />
          <Route 
            path="/menu" 
            element={
              <CustomerMenu 
                cart={cart}
                addToCart={addToCart}
                increaseQuantity={increaseQuantity}
                decreaseQuantity={decreaseQuantity}
              />
            } 
          />
          <Route 
            path="/cart" 
            element={
              <CartPage 
                cart={cart}
                addToCart={addToCart}
                increaseQuantity={increaseQuantity}
                decreaseQuantity={decreaseQuantity}
                removeFromCart={removeFromCart}
                clearCart={clearCart}
                tableNumber={tableNumber}
                cafeId={cafeId}
                branchId={branchId}
              />
            } 
          />

          <Route path="/history" element={<OrderHistory cafeId={cafeId || sessionStorage.getItem('cafeId') || ''} />} />
          <Route path="/order-history" element={<OrderHistory cafeId={cafeId || sessionStorage.getItem('cafeId') || ''} />} />

          <Route path="/login" element={<Login />} />

           {/* Role Protected Admin Dashboards */}
          <Route 
            path="/super-admin/dashboard" 
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <SaaSLayout>
                  <SuperAdminDashboard />
                </SaaSLayout>
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/owner-setup" 
            element={
              <ProtectedRoute allowedRoles={['admin', 'owner']}>
                <OwnerSetup />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/owner/dashboard" 
            element={
              <ProtectedRoute allowedRoles={['admin', 'owner']}>
                <SaaSLayout>
                  <OwnerDashboard />
                </SaaSLayout>
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/owner/profile" 
            element={
              <ProtectedRoute allowedRoles={['admin', 'owner']}>
                <SaaSLayout>
                  <OwnerProfilePage />
                </SaaSLayout>
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/owner/payroll" 
            element={
              <Navigate to="/owner/dashboard?tab=staff&sub=salary" replace />
            } 
          />
          <Route 
            path="/employee/payroll" 
            element={
              <ProtectedRoute allowedRoles={['admin', 'owner', 'manager', 'waiter', 'chef', 'cashier', 'waiter_cashier', 'staff']}>
                <SaaSLayout>
                  <EmployeePayrollPage />
                </SaaSLayout>
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/manager/dashboard" 
            element={
              <ProtectedRoute allowedRoles={['admin', 'owner', 'manager']}>
                <SaaSLayout>
                  <ManagerDashboard />
                </SaaSLayout>
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/staff/workspace" 
            element={
              <ProtectedRoute allowedRoles={['admin', 'owner', 'manager', 'chef', 'waiter', 'cashier', 'waiter_cashier', 'staff']}>
                <SaaSLayout>
                  <StaffOrderWorkspace />
                </SaaSLayout>
              </ProtectedRoute>
            } 
          />
          <Route path="/kitchen/dashboard" element={<Navigate to="/staff/workspace" replace />} />
          <Route path="/waiter/dashboard" element={<Navigate to="/staff/workspace" replace />} />
          <Route path="/cashier/dashboard" element={<Navigate to="/staff/workspace" replace />} />
          <Route 
            path="/staff/attendance" 
            element={
              <ProtectedRoute allowedRoles={['admin', 'owner', 'manager', 'waiter', 'chef', 'cashier', 'waiter_cashier', 'staff']}>
                <SaaSLayout>
                  <StaffDashboard />
                </SaaSLayout>
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/unauthorized" 
            element={<Unauthorized />} 
          />

          {/* Shorthand / Compatibility Redirects */}
          <Route path="/super-admin" element={<Navigate to="/super-admin/dashboard" replace />} />
          <Route path="/admin" element={<Navigate to="/owner/dashboard" replace />} />
          <Route path="/staff/dashboard" element={<Navigate to="/staff/workspace" replace />} />
          <Route path="/staff" element={<Navigate to="/staff/workspace" replace />} />

          {/* Legacy & Demo routes */}
          <Route 
            path="/dashboard" 
            element={<Navigate to="/admin" replace />} 
          />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}

function App() {
  return (
    <Router>
      <AuthProvider>
        <ThemeProvider>
          <BranchProvider>
            <AppContent />
          </BranchProvider>
        </ThemeProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;


