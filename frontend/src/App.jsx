import React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api.js';

const paths = { customer: '/customer', vendor: '/vendor', admin: '/admin' };

function money(amount) {
  return '₱' + Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function roleTitle(role) {
  return { customer: 'Student', vendor: 'Vendor', admin: 'Administrator' }[role] || 'Guest';
}

function userRoleTitle(user) {
  if (user.role === 'customer') {
    return user.accountType === 'staff' ? (user.staffRole || 'Staff Customer') : 'Student Customer';
  }
  return roleTitle(user.role);
}

function orderItemsText(order) {
  return order.items.map((item) => `${item.quantity}x ${item.name}`).join(', ');
}

function StatusTag({ status }) {
  const classes = {
    Pending: 'tag-pending',
    Preparing: 'tag-preparing',
    Ready: 'tag-ready',
    Completed: 'tag-completed',
    Rejected: 'tag-rejected'
  };
  return <span className={`status-tag ${classes[status] || 'tag-completed'}`}>{status}</span>;
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('qk-token') || '');
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(localStorage.getItem('qk-token')));
  const [toast, setToast] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  const notify = useCallback((message) => {
    setToast(message);
    window.clearTimeout(notify.timeout);
    notify.timeout = window.setTimeout(() => setToast(''), 2600);
  }, []);

  useEffect(() => {
    if (!token) {
      setAuthLoading(false);
      setUser(null);
      return;
    }
    let active = true;
    api('/auth/me', { token })
      .then(({ user: currentUser }) => {
        if (active) setUser(currentUser);
      })
      .catch(() => {
        localStorage.removeItem('qk-token');
        if (active) {
          setToken('');
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  const handleLogin = (result) => {
    localStorage.setItem('qk-token', result.token);
    setToken(result.token);
    setUser(result.user);
    navigate(paths[result.user.role], { replace: true });
    notify(`Signed in as ${result.user.name}`);
  };

  const logout = () => {
    localStorage.removeItem('qk-token');
    setToken('');
    setUser(null);
    navigate('/login', { replace: true });
  };

  const currentRole = user?.role;
  const activeRole = Object.keys(paths).find((role) => location.pathname === paths[role]);
  const routeElement = (role, element) => (
    <ProtectedRoute user={user} role={role} loading={authLoading}>{element}</ProtectedRoute>
  );

  if (authLoading) {
    return <main className="page-container"><p className="panel">Restoring your session…</p></main>;
  }

  return (
    <>
      <div className="topbar">
        <div className="topbar-left">
          <span className="sys-badge">QUICKKANTEEN</span>
          <span className="sys-meta">Campus Food Ordering &amp; Classroom Delivery System • Capstone Build</span>
        </div>
        <nav className="portal-switch" aria-label="Portals">
          {Object.entries(paths).map(([role, path]) => (
            <button
              key={role}
              type="button"
              className={activeRole === role ? 'active' : ''}
              disabled={!user || user.role !== role}
              onClick={() => navigate(path)}
            >
              {role === 'customer' ? 'Customer Portal' : role === 'vendor' ? 'Vendor Console' : 'Admin Oversight'}
            </button>
          ))}
        </nav>
      </div>
      <header className="main-header">
        <div className="header-wrap">
          <div className="brand-box">
            <div className="brand-mark">QK</div>
            <div>
              <h1>QuickKanteen</h1>
              <p>Smart Canteen Ordering, Stall Queue &amp; Delivery Management</p>
            </div>
          </div>
          <div className="session-box">
            <div className="user-pill">
              <span className="online-dot"></span>
              <span>{user ? <>Logged in as: <strong>{user.name}</strong> ({userRoleTitle(user)})</> : 'Not signed in'}</span>
            </div>
            {user
              ? <button className="btn btn-gold btn-sm" onClick={logout}>Sign out</button>
              : <Link className="btn btn-gold btn-sm" to="/login">Account / Login</Link>}
          </div>
        </div>
      </header>

      <main className="page-container">
        <Routes>
          <Route path="/login" element={user ? <Navigate to={paths[currentRole]} replace /> : <LoginPage onLogin={handleLogin} />} />
          <Route path="/customer" element={routeElement('customer', <CustomerPage token={token} user={user} notify={notify} />)} />
          <Route path="/vendor" element={routeElement('vendor', <VendorPage token={token} user={user} notify={notify} />)} />
          <Route path="/admin" element={routeElement('admin', <AdminPage token={token} notify={notify} />)} />
          <Route path="*" element={<Navigate to={user ? paths[currentRole] : '/login'} replace />} />
        </Routes>
      </main>
      <footer className="site-footer">QuickKanteen • Campus Food Ordering &amp; Delivery</footer>
      <div className={`notice-toast ${toast ? 'show' : ''}`} role="status">{toast}</div>
    </>
  );
}

function ProtectedRoute({ user, role, loading, children }) {
  if (loading) return <p className="panel">Restoring your session…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={paths[user.role]} replace />;
  return children;
}

function LoginPage({ onLogin }) {
  const [mode, setMode] = useState('signin');
  const [hasUsers, setHasUsers] = useState(true);
  const [bootstrapAvailable, setBootstrapAvailable] = useState(false);
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [statusLoading, setStatusLoading] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');
  const [accountType, setAccountType] = useState('student');
  const [idNumber, setIdNumber] = useState('');
  const [course, setCourse] = useState('');
  const [staffRole, setStaffRole] = useState('');
  const [stallName, setStallName] = useState('');
  const [bootstrapKey, setBootstrapKey] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const isFirstAdmin = !hasUsers;

  useEffect(() => {
    api('/auth/registration-status')
      .then(({ hasUsers: foundUsers, bootstrapAvailable: canBootstrap, registrationEnabled: canRegister }) => {
        setHasUsers(foundUsers);
        setBootstrapAvailable(canBootstrap);
        setRegistrationEnabled(canRegister);
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => setStatusLoading(false));
  }, []);

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setMessage('');
  };

  const signInResult = async (result) => {
    if (result.pending) {
      setMessage(result.message);
      return;
    }
    onLogin(result);
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const registration = mode === 'signup';
      if (registration && !registrationEnabled) {
        setError('Account setup is not configured. Contact the system administrator.');
        return;
      }
      const payload = {
        email,
        ...(registration ? {
          password,
          name,
          role: isFirstAdmin ? 'customer' : role,
          accountType,
          idNumber,
          course,
          staffRole,
          stallName,
          bootstrapKey: isFirstAdmin ? bootstrapKey : undefined
        } : { password })
      };
      const result = await api(registration ? '/auth/register' : '/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      await signInResult(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const googleLogin = async (credential) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api('/auth/google', {
        method: 'POST',
        body: JSON.stringify({
          credential,
          ...(mode === 'signup' ? {
            name,
            role: isFirstAdmin ? 'customer' : role,
            accountType,
            idNumber,
            course,
            staffRole,
            stallName,
            bootstrapKey: isFirstAdmin ? bootstrapKey : undefined
          } : {})
        })
      });
      await signInResult(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="login-wrap">
      <div className="banner-card">
        <div className="banner-copy">
          <h2>Order Ahead. Beat the Canteen Rush.</h2>
          <p>Browse accredited stalls, customize pickup or building drop-off, and track your order.</p>
        </div>
        <div className="banner-chips"><span>📍 Main Campus Canteen</span><span>⏱️ Est. Prep: 8–12 mins</span><span>🧾 Digital Receipt</span></div>
      </div>
      <div className="panel login-card">
        <div className="auth-tabs" role="tablist" aria-label="Account access">
          <button type="button" className={mode === 'signin' ? 'active' : ''} onClick={() => changeMode('signin')}>Sign in</button>
          <button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => changeMode('signup')}>Create account</button>
        </div>
        <h2>{mode === 'signin' ? 'Welcome back' : isFirstAdmin ? 'Set up the administrator account' : 'Create your account'}</h2>
        <p className="muted-text">{mode === 'signin'
          ? 'Sign in with your email and password, or continue with Google.'
          : isFirstAdmin
            ? bootstrapAvailable
              ? 'The first account is the administrator. Enter the private setup key supplied by the deployment owner.'
              : 'Administrator setup is not configured yet. Ask the deployment owner to configure it.'
            : 'New accounts are reviewed by the administrator before access is enabled.'}</p>
        <form onSubmit={submit}>
          {mode === 'signup' && <>
            <div className="field"><label htmlFor="registerName">Full name</label><input id="registerName" className="input-field" value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} autoComplete="name" /></div>
            <div className="field"><label htmlFor="accountType">Campus affiliation</label><select id="accountType" className="input-field" value={accountType} onChange={(event) => setAccountType(event.target.value)}><option value="student">Student</option><option value="staff">Staff</option></select></div>
            {accountType === 'student' ? <>
              <div className="field"><label htmlFor="studentId">Student ID number</label><input id="studentId" className="input-field" value={idNumber} onChange={(event) => setIdNumber(event.target.value)} required maxLength={40} /></div>
              <div className="field"><label htmlFor="studentCourse">Course / program</label><input id="studentCourse" className="input-field" value={course} onChange={(event) => setCourse(event.target.value)} required maxLength={100} placeholder="e.g. BS Information Technology" /></div>
            </> : <div className="field"><label htmlFor="staffRole">Staff role / title</label><input id="staffRole" className="input-field" value={staffRole} onChange={(event) => setStaffRole(event.target.value)} required maxLength={100} placeholder="e.g. Faculty, Registrar" /></div>}
            {!isFirstAdmin && <>
              <div className="field"><label htmlFor="registerRole">Access type</label><select id="registerRole" className="input-field" value={role} onChange={(event) => setRole(event.target.value)}><option value="customer">Customer</option><option value="vendor">Vendor</option></select></div>
              {role === 'vendor' && <div className="field"><label htmlFor="stallName">Stall / business name</label><input id="stallName" className="input-field" value={stallName} onChange={(event) => setStallName(event.target.value)} required maxLength={100} /></div>}
            </>}
            {isFirstAdmin && bootstrapAvailable && <div className="field"><label htmlFor="bootstrapKey">Administrator setup key</label><input id="bootstrapKey" className="input-field" type="password" autoComplete="off" value={bootstrapKey} onChange={(event) => setBootstrapKey(event.target.value)} required /></div>}
          </>}
          <div className="field">
            <label htmlFor="loginEmail">Email</label>
            <input id="loginEmail" className="input-field" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="loginPassword">Password</label>
            <input id="loginPassword" className="input-field" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={mode === 'signup' ? 12 : undefined} />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          {message && <p className="form-success" role="status">{message}</p>}
          <button className="btn btn-primary full-w" type="submit" disabled={busy || statusLoading || mode === 'signup' && !registrationEnabled}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        </form>
        <div className="auth-divider"><span>or</span></div>
        {import.meta.env.VITE_GOOGLE_CLIENT_ID
          ? <div className="google-login"><GoogleLogin onSuccess={({ credential }) => credential && googleLogin(credential)} onError={() => setError('Google sign-in failed. Please try again.')} /></div>
          : <><button className="btn btn-ghost full-w" type="button" disabled>Continue with Google</button><p className="demo-hint">Configure <code>VITE_GOOGLE_CLIENT_ID</code> and the backend <code>GOOGLE_CLIENT_ID</code> to enable Google sign-in.</p></>}
      </div>
    </section>
  );
}

function useWorkspace(token, includeMetrics = false) {
  const [data, setData] = useState({ dishes: [], stalls: [], orders: [], sections: [], accounts: [], metrics: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const requests = [
      api('/dishes', { token }),
      api('/stalls', { token }),
      api('/orders', { token }),
      api('/stalls/sections', { token })
    ];
    if (includeMetrics) {
      requests.push(api('/stalls/metrics', { token }));
      requests.push(api('/auth/users', { token }));
    }
    Promise.all(requests)
      .then(([dishResult, stallResult, orderResult, sectionResult, metricsResult, accountResult]) => {
        if (active) {
          setData({
            dishes: dishResult.dishes,
            stalls: stallResult.stalls,
            orders: orderResult.orders,
            sections: sectionResult.sections,
            metrics: metricsResult || null,
            accounts: accountResult?.users || []
          });
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token, includeMetrics, reloadKey]);

  return { ...data, loading, error, refresh };
}

function LoadState({ loading, error, onRetry }) {
  if (loading) return <p className="panel state-message" role="status">Loading the latest data…</p>;
  if (error) return <div className="panel state-message"><p className="form-error">{error}</p><button className="btn btn-ghost btn-sm" onClick={onRetry}>Try again</button></div>;
  return null;
}

function CustomerPage({ token, notify }) {
  const { dishes, stalls, orders, sections, loading, error, refresh } = useWorkspace(token);
  const [term, setTerm] = useState('');
  const [activeStall, setActiveStall] = useState('All');
  const [cart, setCart] = useState([]);
  const [fulfillment, setFulfillment] = useState('pickup');
  const [sectionId, setSectionId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash on Handover');
  const [trackedId, setTrackedId] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [placing, setPlacing] = useState(false);
  const approvedStalls = stalls.filter((stall) => stall.approved);
  useEffect(() => {
    if (!sections.some((section) => section._id === sectionId)) {
      setSectionId(sections[0]?._id || '');
    }
  }, [sections, sectionId]);
  const visibleDishes = dishes.filter((dish) => {
    const stallName = dish.stall?.name || '';
    const query = term.trim().toLowerCase();
    return (activeStall === 'All' || stallName === activeStall) &&
      (!query || `${dish.name} ${dish.description} ${stallName}`.toLowerCase().includes(query));
  });
  const cartDetails = cart.map((entry) => ({ ...entry, dish: dishes.find((dish) => dish._id === entry.dishId) }))
    .filter((entry) => entry.dish);
  const subtotal = cartDetails.reduce((sum, entry) => sum + entry.dish.price * entry.quantity, 0);
  const deliveryFee = fulfillment === 'delivery' && cartDetails.length ? 10 : 0;
  const trackedOrder = orders.find((order) => order._id === trackedId) || orders[0];

  const addItem = (dish) => {
    if (cart.length && cart.some((item) => {
      const currentDish = dishes.find((entry) => entry._id === item.dishId);
      return currentDish && currentDish.stall?._id !== dish.stall?._id;
    })) {
      notify('Please place separate orders for each stall.');
      return;
    }
    setCart((items) => {
      const current = items.find((item) => item.dishId === dish._id);
      return current
        ? items.map((item) => item.dishId === dish._id ? { ...item, quantity: item.quantity + 1 } : item)
        : [...items, { dishId: dish._id, quantity: 1 }];
    });
    notify(`Added ${dish.name}`);
  };
  const adjustItem = (dishId, amount) => setCart((items) =>
    items.map((item) => item.dishId === dishId ? { ...item, quantity: item.quantity + amount } : item)
      .filter((item) => item.quantity > 0)
  );
  const placeOrder = async (event) => {
    event.preventDefault();
    if (!cartDetails.length) {
      notify('Add an item to your tray first.');
      return;
    }
    setPlacing(true);
    try {
      const { order } = await api('/orders', {
        token,
        method: 'POST',
        body: JSON.stringify({
          items: cart,
          fulfillment,
          sectionId: fulfillment === 'delivery' ? sectionId : '',
          paymentMethod
        })
      });
      setCart([]);
      setTrackedId(order._id);
      setReceipt(order);
      refresh();
      notify(`Order ${order.code} placed`);
    } catch (requestError) {
      notify(requestError.message);
    } finally {
      setPlacing(false);
    }
  };

  return (
    <>
      <div className="banner-card">
        <div className="banner-copy"><h2>Order Ahead. Beat the Canteen Rush.</h2><p>Browse accredited stalls, customize your pickup or building drop-off, and track every step.</p></div>
        <div className="banner-chips"><span>📍 Main Campus Canteen</span><span>⏱️ Est. Prep: 8–12 mins</span><span>🧾 Instant Digital Receipt</span></div>
      </div>
      <div className="filter-bar">
        <input className="search-input" type="search" placeholder="Search meals, drinks, or stalls…" value={term} onChange={(event) => setTerm(event.target.value)} aria-label="Search menu" />
        <div className="stall-filters">
          {['All', ...approvedStalls.map((stall) => stall.name)].map((name) =>
            <button key={name} className={`stall-chip ${activeStall === name ? 'active' : ''}`} onClick={() => setActiveStall(name)}>{name}</button>
          )}
        </div>
      </div>
      <LoadState loading={loading} error={error} onRetry={refresh} />
      {!loading && !error && <div className="grid-customer">
        <div>
          <div className="menu-grid">
            {visibleDishes.map((dish) =>
              <div className="panel dish-card" key={dish._id}>
                <div><div className="dish-top"><span className="stall-label">{dish.stall?.name}</span><span className="dish-icon">{dish.icon}</span></div><h3>{dish.name}</h3><p className="dish-desc">{dish.description}</p>{dish.stall?.building && <p className="dish-desc">📍 {dish.stall.building}{dish.stall.room ? ` · Room ${dish.stall.room}` : ''}</p>}</div>
                <div className="dish-foot"><span className="dish-price">{money(dish.price)}</span><button className="btn btn-primary btn-sm" disabled={!dish.available} onClick={() => addItem(dish)}>{dish.available ? '+ Add' : 'Unavailable'}</button></div>
              </div>
            )}
            {!visibleDishes.length && <div className="panel empty-menu">No menu items match your search.</div>}
          </div>
          <OrderTracker order={trackedOrder} />
          <div className="panel order-history">
            <h3>Your recent orders</h3>
            {!orders.length ? <p className="muted-text">No orders yet. Your placed orders will appear here.</p> :
              <div className="history-list">{orders.slice(0, 5).map((order) =>
                <button key={order._id} className="history-row" onClick={() => setTrackedId(order._id)}>
                  <span><strong>#{order.code}</strong><small>{new Date(order.createdAt).toLocaleString()}</small></span><StatusTag status={order.status} />
                </button>
              )}</div>}
          </div>
        </div>
        <form className="panel tray-panel" onSubmit={placeOrder}>
          <div className="panel-top border-bottom"><h3>Order Tray</h3><span className="count-badge">{cartDetails.reduce((n, item) => n + item.quantity, 0)}</span></div>
          {!cartDetails.length ? <p className="tray-empty">No items in tray yet.</p> : cartDetails.map(({ dish, quantity }) =>
            <div className="tray-row" key={dish._id}>
              <div><strong>{dish.name}</strong><div className="tray-sub">{money(dish.price)} each</div></div>
              <div className="tray-controls"><button type="button" aria-label={`Remove one ${dish.name}`} onClick={() => adjustItem(dish._id, -1)}>-</button><span>{quantity}</span><button type="button" aria-label={`Add one ${dish.name}`} onClick={() => adjustItem(dish._id, 1)}>+</button><span className="tray-line-total">{money(dish.price * quantity)}</span></div>
            </div>
          )}
          <div className="field"><label htmlFor="fulfillment">Fulfillment Method</label><select id="fulfillment" className="input-field" value={fulfillment} onChange={(event) => setFulfillment(event.target.value)}><option value="pickup">Canteen Counter Pickup (₱0.00)</option><option value="delivery">Building / Room Delivery (+₱10.00)</option></select></div>
          {fulfillment === 'delivery' && <div className="field"><label htmlFor="deliveryLocation">Available building &amp; room</label><select id="deliveryLocation" className="input-field" value={sectionId} onChange={(event) => setSectionId(event.target.value)} required disabled={!sections.length}><option value="">{sections.length ? 'Choose a destination' : 'No delivery destinations set'}</option>{sections.map((section) => <option key={section._id} value={section._id}>{section.building}, Room {section.room}</option>)}</select>{!sections.length && <p className="muted-text">The administrator has not added any delivery locations yet.</p>}</div>}
          <div className="field"><label htmlFor="payment">Payment Method</label><select id="payment" className="input-field" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option>Cash on Handover</option><option>Campus E-Wallet / GCash</option></select></div>
          <div className="bill-summary"><div className="bill-line"><span>Subtotal</span><span>{money(subtotal)}</span></div><div className="bill-line"><span>Delivery Fee</span><span>{money(deliveryFee)}</span></div><div className="bill-line grand"><span>Total</span><span>{money(subtotal + deliveryFee)}</span></div></div>
          <button className="btn btn-primary full-w" type="submit" disabled={placing || loading || !cartDetails.length}>{placing ? 'Placing order…' : 'Place Order'}</button>
        </form>
      </div>}
      {receipt && <ReceiptModal order={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}

function OrderTracker({ order }) {
  if (!order) return <div className="panel tracker-panel"><h3>Live Order Status Tracker</h3><p className="muted-text">Place an order to follow its progress here.</p></div>;
  const labels = ['Placed', 'Preparing', 'Ready', 'Completed'];
  const stage = { Pending: 0, Preparing: 1, Ready: 2, Completed: 3 }[order.status] ?? -1;
  return (
    <div className="panel tracker-panel">
      <div className="panel-top"><div><h3>Live Order Status Tracker</h3><p className="muted-text">Order #{order.code} • {order.customerName} • {order.fulfillmentLabel}</p></div><StatusTag status={order.status} /></div>
      <div className="tracker-steps">
        {order.status === 'Rejected'
          ? <><div className="t-step done">1. Placed</div><div className="t-step rejected">Order Declined by Stall</div></>
          : labels.map((label, index) => <div key={label} className={`t-step ${index < stage || index === stage && order.status === 'Completed' ? 'done' : index === stage ? 'active' : ''}`}>{index + 1}. {label}</div>)}
      </div>
      <p className="tracker-note">{order.status === 'Pending' ? 'Order sent to stall. Waiting for acceptance.' : order.status === 'Preparing' ? 'Your order is currently being prepared.' : order.status === 'Ready' ? 'Ready for pickup or classroom handover.' : order.status === 'Rejected' ? 'This order was declined. Please choose another item or stall.' : 'Order completed.'}</p>
    </div>
  );
}

function ReceiptModal({ order, onClose }) {
  return (
    <div className="modal-overlay open" role="presentation" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="receiptTitle">
        <div className="panel-top border-bottom"><h3 id="receiptTitle">Order Summary</h3><button className="icon-close" onClick={onClose} aria-label="Close">&times;</button></div>
        <div className="receipt-body"><p><strong>Order Code:</strong> #{order.code}</p><p><strong>Customer:</strong> {order.customerName}</p><p><strong>Items:</strong> {orderItemsText(order)}</p><p><strong>Fulfillment:</strong> {order.fulfillmentLabel}</p><p><strong>Payment:</strong> {order.paymentMethod}</p><p className="receipt-total"><strong>Total:</strong> {money(order.total)}</p></div>
        <button className="btn btn-primary full-w" onClick={onClose}>Done</button>
      </section>
    </div>
  );
}

function VendorPage({ token, user, notify }) {
  const { dishes, orders, loading, error, refresh } = useWorkspace(token);
  const [dishModal, setDishModal] = useState(false);
  const [savingDish, setSavingDish] = useState(false);
  const [formError, setFormError] = useState('');
  const [dishName, setDishName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('65');
  const [stallName, setStallName] = useState(user.stall?.name || '');
  const [building, setBuilding] = useState(user.stall?.building || '');
  const [room, setRoom] = useState(user.stall?.room || '');
  const [savingLocation, setSavingLocation] = useState(false);
  const pending = orders.filter((order) => order.status === 'Pending').length;
  const completedSales = orders.filter((order) => order.status === 'Completed')
    .reduce((sum, order) => sum + order.items
      .filter((item) => String(item.stall) === user.stall?.id)
      .reduce((lineSum, item) => lineSum + item.price * item.quantity, 0), 0);
  const topProducts = orders
    .filter((order) => order.status === 'Completed')
    .flatMap((order) => order.items)
    .filter((item) => String(item.stall) === user.stall?.id)
    .reduce((totals, item) => {
      const current = totals.get(item.name) || { name: item.name, quantity: 0, sales: 0 };
      current.quantity += item.quantity;
      current.sales += item.price * item.quantity;
      totals.set(item.name, current);
      return totals;
    }, new Map());
  const productAnalytics = [...topProducts.values()].sort((a, b) => b.sales - a.sales).slice(0, 5);
  const maxProductSales = Math.max(1, ...productAnalytics.map((item) => item.sales));

  const updateStatus = async (order, status) => {
    try {
      await api(`/orders/${order._id}/status`, { token, method: 'PATCH', body: JSON.stringify({ status }) });
      refresh();
      notify(`${order.code} → ${status}`);
    } catch (requestError) { notify(requestError.message); }
  };
  const toggleDish = async (dish) => {
    try {
      await api(`/dishes/${dish._id}/availability`, { token, method: 'PATCH', body: JSON.stringify({ available: !dish.available }) });
      refresh();
      notify(`${dish.name}: ${dish.available ? 'Unavailable' : 'Available'}`);
    } catch (requestError) { notify(requestError.message); }
  };
  const saveDish = async (event) => {
    event.preventDefault();
    setSavingDish(true);
    setFormError('');
    try {
      await api('/dishes', { token, method: 'POST', body: JSON.stringify({ name: dishName, description, price: Number(price) }) });
      setDishName('');
      setDescription('');
      setPrice('65');
      setDishModal(false);
      refresh();
      notify(`Added ${dishName}`);
    } catch (requestError) {
      setFormError(requestError.message);
    } finally { setSavingDish(false); }
  };
  const saveStallLocation = async (event) => {
    event.preventDefault();
    setSavingLocation(true);
    try {
      const { stall } = await api('/stalls/mine', {
        token,
        method: 'PATCH',
        body: JSON.stringify({ name: stallName, building, room })
      });
      setStallName(stall.name);
      setBuilding(stall.building);
      setRoom(stall.room);
      notify('Stall profile and location updated.');
    } catch (requestError) {
      notify(requestError.message);
    } finally {
      setSavingLocation(false);
    }
  };

  return (
    <>
      <div className="view-header"><div><h2>Vendor Order &amp; Menu Console</h2><p className="muted-text">Process incoming orders, advance preparation stages, and control item stock.</p></div><button className="btn btn-primary" onClick={() => setDishModal(true)}>+ Add Menu Item</button></div>
      <LoadState loading={loading} error={error} onRetry={refresh} />
      {!loading && !error && <>
        <div className="metrics-row">
          <Metric label="Orders Logged" value={orders.length} hint="Order queue" />
          <Metric label="Pending Approval" value={pending} hint="Needs response" valueClass="warn-text" />
          <Metric label="Completed Sales" value={money(completedSales)} hint="From completed orders" valueClass="ok-text" />
        </div>
        <form className="panel vendor-location" onSubmit={saveStallLocation}>
          <div className="panel-top border-bottom"><div><h3>Stall profile &amp; location</h3><p className="muted-text">Update where customers can find your stall.</p></div><span className={`status-tag ${user.stall?.approved ? 'tag-ready' : 'tag-pending'}`}>{user.stall?.approved ? 'Approved' : 'Awaiting approval'}</span></div>
          <div className="location-fields">
            <div className="field"><label htmlFor="vendorStallName">Stall name</label><input id="vendorStallName" className="input-field" value={stallName} onChange={(event) => setStallName(event.target.value)} required maxLength={100} /></div>
            <div className="field"><label htmlFor="vendorBuilding">Building</label><input id="vendorBuilding" className="input-field" value={building} onChange={(event) => setBuilding(event.target.value)} required maxLength={100} /></div>
            <div className="field"><label htmlFor="vendorRoom">Room / stall number</label><input id="vendorRoom" className="input-field" value={room} onChange={(event) => setRoom(event.target.value)} required maxLength={40} /></div>
            <button className="btn btn-primary location-save" type="submit" disabled={savingLocation}>{savingLocation ? 'Saving…' : 'Save location'}</button>
          </div>
        </form>
        <div className="panel table-panel"><h3>Incoming Order Queue</h3>{orders.length ? <div className="table-box"><table><thead><tr><th>Order ID</th><th>Customer</th><th>Items</th><th>Fulfillment</th><th>Amount</th><th>Status</th><th>Workflow Action</th></tr></thead><tbody>
          {orders.map((order) => <tr key={order._id}><td><strong>#{order.code}</strong></td><td>{order.customerName}</td><td>{orderItemsText(order)}</td><td>{order.fulfillmentLabel}</td><td><strong>{money(order.total)}</strong></td><td><StatusTag status={order.status} /></td><td><OrderActions order={order} onAdvance={updateStatus} /></td></tr>)}
        </tbody></table></div> : <p className="muted-text">No orders are waiting in your queue.</p>}</div>
        <div className="panel table-panel"><h3>Menu Availability Control</h3>{dishes.length ? <div className="table-box"><table><thead><tr><th>Dish / Drink</th><th>Stall</th><th>Price</th><th>Status</th><th>Toggle</th></tr></thead><tbody>
          {dishes.map((dish) => <tr key={dish._id}><td><strong>{dish.icon} {dish.name}</strong></td><td>{dish.stall?.name}</td><td>{money(dish.price)}</td><td><span className={`status-tag ${dish.available ? 'tag-ready' : 'tag-rejected'}`}>{dish.available ? 'Available' : 'Unavailable'}</span></td><td><button className="btn btn-ghost btn-sm" onClick={() => toggleDish(dish)}>{dish.available ? 'Set Unavailable' : 'Set Available'}</button></td></tr>)}
        </tbody></table></div> : <p className="muted-text">No menu items have been added.</p>}</div>
        <div className="panel table-panel"><h3>Best-selling products</h3><p className="muted-text chart-copy">Sales and quantity from completed orders.</p>{productAnalytics.length ? <div className="bars-list">{productAnalytics.map((item) => <div className="bar-item" key={item.name}><strong>{item.name}</strong><div className="bar-rail"><div className="bar-fill" style={{ width: `${Math.round(item.sales / maxProductSales * 100)}%` }} /></div><span className="bar-val">{item.quantity} sold · {money(item.sales)}</span></div>)}</div> : <p className="muted-text">Completed product sales will appear here.</p>}</div>
      </>}
      {dishModal && <div className="modal-overlay open" role="presentation" onClick={(event) => event.target === event.currentTarget && setDishModal(false)}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="dishModalTitle">
        <div className="panel-top border-bottom"><h3 id="dishModalTitle">Add Menu Item</h3><button className="icon-close" onClick={() => setDishModal(false)} aria-label="Close">&times;</button></div>
        <form onSubmit={saveDish}>
          <div className="field"><label htmlFor="dishName">Item Name</label><input id="dishName" className="input-field" value={dishName} onChange={(event) => setDishName(event.target.value)} required maxLength={120} /></div>
          <div className="field"><label htmlFor="dishDescription">Description</label><input id="dishDescription" className="input-field" value={description} onChange={(event) => setDescription(event.target.value)} required maxLength={500} /></div>
          <div className="field"><label htmlFor="dishPrice">Price (₱)</label><input id="dishPrice" className="input-field" type="number" min="1" step="1" value={price} onChange={(event) => setPrice(event.target.value)} required /></div>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          <button className="btn btn-primary full-w modal-submit" disabled={savingDish}>{savingDish ? 'Saving…' : 'Save Item'}</button>
        </form>
      </section></div>}
    </>
  );
}

function OrderActions({ order, onAdvance }) {
  if (order.status === 'Pending') return <div className="row-actions"><button className="btn btn-primary btn-sm" onClick={() => onAdvance(order, 'Preparing')}>Accept</button><button className="btn btn-err btn-sm" onClick={() => onAdvance(order, 'Rejected')}>Decline</button></div>;
  if (order.status === 'Preparing') return <button className="btn btn-ok btn-sm" onClick={() => onAdvance(order, 'Ready')}>Ready</button>;
  if (order.status === 'Ready') return <button className="btn btn-gold btn-sm" onClick={() => onAdvance(order, 'Completed')}>Complete</button>;
  return <span className="muted-text">Closed</span>;
}

function Metric({ label, value, hint, valueClass = '' }) {
  return <div className="panel metric-card"><span className="metric-label">{label}</span><strong className={`metric-val ${valueClass}`}>{value}</strong><span className="metric-hint">{hint}</span></div>;
}

function AdminPage({ token, notify }) {
  const { stalls, metrics, accounts, sections, loading, error, refresh } = useWorkspace(token, true);
  const [building, setBuilding] = useState('');
  const [room, setRoom] = useState('');
  const [savingSection, setSavingSection] = useState(false);
  const salesByStall = useMemo(() => new Map((metrics?.stalls || []).map((stall) => [stall._id, stall.sales])), [metrics]);
  const topSale = Math.max(1, ...stalls.map((stall) => salesByStall.get(stall._id) || 0));
  const toggleApproval = async (stall) => {
    try {
      await api(`/stalls/${stall._id}/approval`, { token, method: 'PATCH', body: JSON.stringify({ approved: !stall.approved }) });
      refresh();
      notify(`${stall.name}: ${stall.approved ? 'Pending' : 'Approved'}`);
    } catch (requestError) { notify(requestError.message); }
  };
  const setAccountApproval = async (account, approvalStatus) => {
    try {
      await api(`/auth/users/${account.id}/approval`, {
        token,
        method: 'PATCH',
        body: JSON.stringify({ approvalStatus })
      });
      refresh();
      notify(`${account.name}: ${approvalStatus}`);
    } catch (requestError) {
      notify(requestError.message);
    }
  };
  const setAccountRole = async (account, role) => {
    try {
      await api(`/auth/users/${account.id}/role`, {
        token,
        method: 'PATCH',
        body: JSON.stringify({ role })
      });
      refresh();
      notify(`${account.name} is now ${role}.`);
    } catch (requestError) {
      notify(requestError.message);
      refresh();
    }
  };
  const addSection = async (event) => {
    event.preventDefault();
    setSavingSection(true);
    try {
      await api('/stalls/sections', {
        token,
        method: 'POST',
        body: JSON.stringify({ building, room })
      });
      setBuilding('');
      setRoom('');
      refresh();
      notify('Delivery location added.');
    } catch (requestError) {
      notify(requestError.message);
    } finally {
      setSavingSection(false);
    }
  };
  const toggleSection = async (section) => {
    try {
      await api(`/stalls/sections/${section._id}`, {
        token,
        method: 'PATCH',
        body: JSON.stringify({ active: !section.active })
      });
      refresh();
      notify(`${section.building}, Room ${section.room} ${section.active ? 'disabled' : 'enabled'}.`);
    } catch (requestError) {
      notify(requestError.message);
    }
  };
  const roleCount = (role) => accounts.filter((account) => account.role === role && account.approvalStatus === 'approved').length;
  const pendingAccounts = accounts.filter((account) => account.approvalStatus === 'pending').length;

  return (
    <>
      <div className="view-header"><div><h2>System Administration</h2><p className="muted-text">Manage accounts, vendor approvals, delivery locations, stalls, and campus sales.</p></div></div>
      <LoadState loading={loading} error={error} onRetry={refresh} />
      {!loading && !error && metrics && <>
        <div className="metrics-row">
          <Metric label="Customers" value={roleCount('customer')} hint="Approved accounts" />
          <Metric label="Vendors" value={roleCount('vendor')} hint="Approved accounts" />
          <Metric label="Administrators" value={roleCount('admin')} hint="System access" />
          <Metric label="Awaiting review" value={pendingAccounts} hint="New account requests" valueClass="warn-text" />
          <Metric label="Completed sales" value={money(metrics.grossSales)} hint={`${metrics.approvedStalls} approved stalls`} valueClass="ok-text" />
        </div>
        <div className="panel table-panel"><div className="panel-top"><div><h3>Account management</h3><p className="muted-text">Approve new accounts and assign customer, vendor, or administrator access.</p></div></div>{accounts.length ? <div className="table-box"><table><thead><tr><th>Name &amp; email</th><th>Identity</th><th>Access</th><th>Status</th><th>Manage</th></tr></thead><tbody>
          {accounts.map((account) => <tr key={account.id}>
            <td><strong>{account.name}</strong><small className="table-subtext">{account.email}</small></td>
            <td>{account.accountType === 'student' ? `Student · ${account.course || 'Course not provided'}` : `Staff · ${account.staffRole || 'Role not provided'}`}{account.idNumber && <small className="table-subtext">ID: {account.idNumber}</small>}</td>
            <td><select className="input-field role-select" aria-label={`Role for ${account.name}`} value={account.role} onChange={(event) => setAccountRole(account, event.target.value)}><option value="customer">Customer</option><option value="vendor">Vendor</option><option value="admin">Admin</option></select></td>
            <td><span className={`status-tag ${account.approvalStatus === 'approved' ? 'tag-ready' : account.approvalStatus === 'pending' ? 'tag-pending' : 'tag-rejected'}`}>{account.approvalStatus}</span></td>
            <td>{account.approvalStatus === 'pending' ? <div className="row-actions"><button className="btn btn-ok btn-sm" onClick={() => setAccountApproval(account, 'approved')}>Approve</button><button className="btn btn-err btn-sm" onClick={() => setAccountApproval(account, 'rejected')}>Decline</button></div> : account.approvalStatus === 'rejected' ? <button className="btn btn-ghost btn-sm" onClick={() => setAccountApproval(account, 'approved')}>Restore</button> : <span className="muted-text">Active</span>}</td>
          </tr>)}
        </tbody></table></div> : <p className="muted-text">No accounts are registered.</p>}</div>
        <div className="panel table-panel"><div className="panel-top border-bottom"><div><h3>Customer delivery locations</h3><p className="muted-text">Manage building and room destinations offered at checkout.</p></div></div>
          <form className="location-fields section-form" onSubmit={addSection}>
            <div className="field"><label htmlFor="sectionBuilding">Building</label><input id="sectionBuilding" className="input-field" value={building} onChange={(event) => setBuilding(event.target.value)} required maxLength={100} /></div>
            <div className="field"><label htmlFor="sectionRoom">Room</label><input id="sectionRoom" className="input-field" value={room} onChange={(event) => setRoom(event.target.value)} required maxLength={40} /></div>
            <button className="btn btn-primary location-save" type="submit" disabled={savingSection}>{savingSection ? 'Adding…' : 'Add destination'}</button>
          </form>
          {sections.length ? <div className="table-box"><table><thead><tr><th>Building</th><th>Room</th><th>Status</th><th>Action</th></tr></thead><tbody>{sections.map((section) => <tr key={section._id}><td>{section.building}</td><td>{section.room}</td><td><span className={`status-tag ${section.active ? 'tag-ready' : 'tag-rejected'}`}>{section.active ? 'Available' : 'Disabled'}</span></td><td><button className="btn btn-ghost btn-sm" onClick={() => toggleSection(section)}>{section.active ? 'Disable' : 'Enable'}</button></td></tr>)}</tbody></table></div> : <p className="muted-text">No customer delivery destinations are configured.</p>}
        </div>
        <div className="grid-admin">
          <div className="panel table-panel"><h3>Stall Accreditation Directory</h3>{stalls.length ? <div className="table-box"><table><thead><tr><th>Stall</th><th>Operator</th><th>Location</th><th>Sales</th><th>Status</th><th>Action</th></tr></thead><tbody>
            {stalls.map((stall) => <tr key={stall._id}><td><strong>{stall.name}</strong></td><td>{stall.owner}</td><td>{stall.building ? `${stall.building}${stall.room ? ` · Room ${stall.room}` : ''}` : 'Not set'}</td><td>{money(salesByStall.get(stall._id) || 0)}</td><td><span className={`status-tag ${stall.approved ? 'tag-ready' : 'tag-pending'}`}>{stall.approved ? 'Approved' : 'Pending'}</span></td><td><button className={`btn ${stall.approved ? 'btn-ghost' : 'btn-ok'} btn-sm`} onClick={() => toggleApproval(stall)}>{stall.approved ? 'Revoke' : 'Approve'}</button></td></tr>)}
          </tbody></table></div> : <p className="muted-text">No stalls are registered.</p>}</div>
          <div className="panel"><h3>Revenue Distribution by Stall</h3><p className="muted-text chart-copy">Sales from completed orders across registered stalls.</p><div className="bars-list">
            {stalls.map((stall) => { const sales = salesByStall.get(stall._id) || 0; return <div className="bar-item" key={stall._id}><strong>{stall.name}</strong><div className="bar-rail"><div className="bar-fill" style={{ width: `${Math.round(sales / topSale * 100)}%` }} /></div><span className="bar-val">{money(sales)}</span></div>; })}
          </div></div>
        </div>
      </>}
    </>
  );
}

export default App;
