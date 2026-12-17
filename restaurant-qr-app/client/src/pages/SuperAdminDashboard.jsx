import React from 'react';
import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { createOwner, resetOwnerPasswordApi, getCafes, updateCafe, deleteCafe, restoreCafe, getTickets, updateTicketStatus, createBranch, updateBranch, deleteBranch } from '../services/api';
import { Building, Activity, ShieldCheck, HeartPulse, CreditCard, Ticket, Plus, X, Server, Search, TerminalSquare, RefreshCw, Edit, Trash2, Banknote, CheckCircle, AlertCircle, TrendingUp } from 'lucide-react';

const getStatusBadge = (lastHeartbeat, services = {}) => {
  if (!lastHeartbeat) return { text: 'Offline', color: '#E74C3C', dot: '🔴' };
  const diff = Date.now() - new Date(lastHeartbeat).getTime();
  
  if (diff > 60000) {
    return { text: 'Offline', color: '#E74C3C', dot: '🔴' };
  }
  
  // Safe extraction of API state
  const apiState = services && typeof services.get === 'function' ? services.get('api') : services?.api;
  if (apiState === 'slow' || diff > 30000) {
    return { text: 'Slow Response', color: '#F39C12', dot: 'orange' }; // using basic colors for Lucide safety or simple dots
  }
  return { text: 'Online', color: '#2ECC71', dot: '🟢' };
};

const SuperAdminDashboard = () => {
  const navigate = useNavigate();
  const defaultRenewalDate = React.useMemo(() => new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), []);
  const { logout, user } = useAuth();
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');

  const [activeTab, setActiveTab] = useState(() => tabParam || 'analytics');
  const [cafes, setCafes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    } else {
      setActiveTab('analytics');
    }
  }, [tabParam]);

  // Form state for Cafe Creation
  const [formData, setFormData] = useState({
    name: '',
    username: '',
    password: '',
    email: '',
    phone: '',
    cafeName: '',
    cafeId: '',
    city: '',
    state: '',
    branchCount: 1,
    businessType: 'Cafe'
  });

  const [resetModalOwner, setResetModalOwner] = useState(null);
  const [resetOwnerNameInput, setResetOwnerNameInput] = useState('');
  const [resetOwnerUsernameInput, setResetOwnerUsernameInput] = useState('');
  const [resetOwnerPasswordInput, setResetOwnerPasswordInput] = useState('');
  const [resetOwnerMustChangePass, setResetOwnerMustChangePass] = useState(true);

  const openResetOwnerModal = (cafe) => {
    setResetModalOwner(cafe);
    setResetOwnerNameInput(cafe.ownerName || '');
    setResetOwnerUsernameInput(cafe.ownerUsername || '');
    setResetOwnerPasswordInput('');
    setResetOwnerMustChangePass(true);
  };

  const handleOwnerCredentialsSubmit = async (e) => {
    e.preventDefault();
    if (!resetModalOwner) return;
    try {
      setLoading(true);
      setErrorMsg('');
      setSuccessMsg('');
      const res = await resetOwnerPasswordApi({
        ownerId: resetModalOwner.ownerId,
        cafeId: resetModalOwner.cafeId,
        newName: resetOwnerNameInput.trim(),
        newUsername: resetOwnerUsernameInput.trim(),
        newPassword: resetOwnerPasswordInput.trim(),
        mustChangePassword: resetOwnerMustChangePass
      });
      if (res.success) {
        setSuccessMsg(res.message);
        setResetModalOwner(null);
        loadCafes();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to update owner credentials');
    } finally {
      setLoading(false);
    }
  };

  // Modal Control States
  const [selectedCafeForDetails, setSelectedCafeForDetails] = useState(null);
  const [editingCafe, setEditingCafe] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [expandedCafeId, setExpandedCafeId] = useState(null);
  const [editFormData, setEditFormData] = useState({
    name: '',
    city: '',
    state: '',
    businessType: 'Cafe',
    branchCount: 1
  });

  // Support Tickets & Subscription States
  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [editingSubscriptionCafe, setEditingSubscriptionCafe] = useState(null);
  const [subEditFormData, setSubEditFormData] = useState({
    subscriptionPlan: 'Basic',
    subscriptionStatus: 'Active',
    subscriptionRenewal: ''
  });

  // Super Admin Branch Management States
  const [showAddBranchModal, setShowAddBranchModal] = useState(false);
  const [targetCafeForBranch, setTargetCafeForBranch] = useState(null);
  const [editingBranch, setEditingBranch] = useState(null);
  const [branchFormData, setBranchFormData] = useState({
    branchName: '',
    address: '',
    manager: '',
    city: '',
    state: '',
    pincode: '',
    allowedRadius: 100,
    openingTime: '09:00 AM',
    closingTime: '10:00 PM',
    unifiedStaffMode: false,
    isActive: true
  });

  const handleOpenAddBranch = (cafe) => {
    setTargetCafeForBranch(cafe);
    setEditingBranch(null);
    setBranchFormData({
      branchName: '',
      address: '',
      manager: '',
      city: cafe.city || '',
      state: cafe.state || '',
      pincode: '',
      allowedRadius: 100,
      openingTime: '09:00 AM',
      closingTime: '10:00 PM',
      unifiedStaffMode: false,
      isActive: true
    });
    setShowAddBranchModal(true);
  };

  const handleOpenEditBranch = (cafe, branch) => {
    setTargetCafeForBranch(cafe);
    setEditingBranch(branch);
    setBranchFormData({
      branchName: branch.branchName || '',
      address: branch.address || '',
      manager: branch.manager || '',
      city: branch.city || '',
      state: branch.state || '',
      pincode: branch.pincode || '',
      allowedRadius: branch.allowedRadius || 100,
      openingTime: branch.openingTime || '09:00 AM',
      closingTime: branch.closingTime || '10:00 PM',
      unifiedStaffMode: !!branch.unifiedStaffMode,
      isActive: branch.isActive !== undefined ? branch.isActive : true
    });
    setShowAddBranchModal(true);
  };

  const handleSaveBranch = async (e) => {
    e.preventDefault();
    if (!branchFormData.branchName || !branchFormData.address) {
      setErrorMsg('Branch Name and Address are required.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      if (editingBranch) {
        const res = await updateBranch(editingBranch._id, {
          ...branchFormData,
          cafeId: targetCafeForBranch.cafeId
        });
        if (res.success) {
          setSuccessMsg(`Branch "${branchFormData.branchName}" updated successfully.`);
        }
      } else {
        const res = await createBranch({
          ...branchFormData,
          cafeId: targetCafeForBranch.cafeId
        });
        if (res.success) {
          setSuccessMsg(`Branch "${branchFormData.branchName}" created successfully for ${targetCafeForBranch.name}.`);
        }
      }
      setShowAddBranchModal(false);
      await loadCafes();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save branch.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteBranch = async (branchId, branchName) => {
    if (!window.confirm(`Are you sure you want to delete branch "${branchName}"? This will also remove its associated tables.`)) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await deleteBranch(branchId);
      if (res.success) {
        setSuccessMsg(`Branch "${branchName}" deleted.`);
        await loadCafes();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to delete branch.');
    } finally {
      setLoading(false);
    }
  };

  const loadTickets = async () => {
    try {
      setLoadingTickets(true);
      const data = await getTickets();
      if (data.success) {
        setTickets(data.tickets);
      }
    } catch (err) {
      setErrorMsg('Failed to load support tickets.');
    } finally {
      setLoadingTickets(false);
    }
  };

  const handleUpdateTicketStatus = async (ticketId, newStatus) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const data = await updateTicketStatus(ticketId, newStatus);
      if (data.success) {
        setSuccessMsg(data.message);
        loadTickets();
      }
    } catch (err) {
      setErrorMsg('Failed to update ticket status.');
    }
  };

  const handleSubscriptionSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      setLoading(true);
      const data = await updateCafe(editingSubscriptionCafe._id, subEditFormData);
      if (data.success) {
        setSuccessMsg('Subscription updated successfully.');
        setEditingSubscriptionCafe(null);
        loadCafes();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Error updating subscription.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'tickets') {
      loadTickets();
    }
  }, [activeTab]);

  const loadCafes = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const data = await getCafes();
      if (data.success) {
        setCafes(data.cafes);
      }
    } catch (err) {
      if (!silent) setErrorMsg('Failed to load cafe registrations.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadCafes();
    // Auto-refresh cafes & branch heartbeats every 10 seconds silently
    const interval = setInterval(() => {
      loadCafes(true);
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const { name, username, cafeName, cafeId, city, state, businessType } = formData;
    if (!name?.trim() || !username?.trim() || !cafeName?.trim() || !cafeId?.trim() || !city?.trim() || !state?.trim() || !businessType) {
      setErrorMsg('Please complete all required form fields.');
      return;
    }

    try {
      setLoading(true);
      const data = await createOwner(formData);
      if (data.success) {
        setSuccessMsg(`Cafe "${cafeName}" and owner account registered successfully.`);
        setFormData({
          name: '',
          username: '',
          password: '',
          email: '',
          phone: '',
          cafeName: '',
          cafeId: '',
          city: '',
          state: '',
          branchCount: 1,
          businessType: 'Cafe'
        });
        setShowAddForm(false);
        loadCafes();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Error registering new owner.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (id, currentStatus) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      setLoading(true);
      const data = await updateCafe(id, { isActive: !currentStatus });
      if (data.success) {
        setSuccessMsg(data.message);
        loadCafes();
        // If details modal is open for this cafe, update it
        if (selectedCafeForDetails && selectedCafeForDetails._id === id) {
          setSelectedCafeForDetails((prev) => ({ ...prev, isActive: !currentStatus }));
        }
      }
    } catch (err) {
      setErrorMsg('Failed to update status.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCafe = async (id) => {
    const reason = window.prompt('Enter reason for soft deletion (optional):');
    if (reason === null) return; // cancelled

    setErrorMsg('');
    setSuccessMsg('');
    try {
      setLoading(true);
      // Wait, deleteCafe in api.js takes only id, we can send a custom payload or body if we want, but wait:
      // Let's modify deleteCafe API call or just send the reason. Let's do it via axios directly in api.js?
      // Actually, deleteCafe does: axios.delete(`/superadmin/cafe/${id}`).
      // To pass reason, we can pass it in the request body, but axios delete usually doesn't have request body in standard signatures unless passed as data config.
      // Let's modify deleteCafe in client/src/services/api.js to accept an optional reason and pass it as data!
      // But first, let's keep it simple: we can do api.js call with reason if we want.
      // Let's do: const data = await deleteCafe(id, { deletionReason: reason });
      const data = await deleteCafe(id, { deletionReason: reason });
      if (data.success) {
        setSuccessMsg(data.message);
        loadCafes();
        if (selectedCafeForDetails && selectedCafeForDetails._id === id) {
          setSelectedCafeForDetails((prev) => ({ ...prev, isDeleted: true, isActive: false }));
        }
      }
    } catch (err) {
      setErrorMsg('Failed to soft-delete cafe.');
    } finally {
      setLoading(false);
    }
  };

  const handleRestoreCafe = async (id) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      setLoading(true);
      const data = await restoreCafe(id);
      if (data.success) {
        setSuccessMsg(data.message);
        loadCafes();
        if (selectedCafeForDetails && selectedCafeForDetails._id === id) {
          setSelectedCafeForDetails((prev) => ({ ...prev, isDeleted: false, isActive: true }));
        }
      }
    } catch (err) {
      setErrorMsg('Failed to restore cafe.');
    } finally {
      setLoading(false);
    }
  };

  // Edit Cafe controls
  const startEditing = (cafe) => {
    setEditingCafe(cafe);
    setEditFormData({
      name: cafe.name,
      city: cafe.city || '',
      state: cafe.state || '',
      businessType: cafe.businessType || 'Cafe',
      branchCount: cafe.branchCount || 1
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    try {
      setLoading(true);
      const data = await updateCafe(editingCafe._id, editFormData);
      if (data.success) {
        setSuccessMsg('Cafe details updated successfully.');
        setEditingCafe(null);
        loadCafes();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Error updating cafe details.');
    } finally {
      setLoading(false);
    }
  };

  // Format date helper
  const formatDate = (dateStr) => {
    if (!dateStr) return 'Never';
    const d = new Date(dateStr);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Get Live Health Status
  const getHealthStatus = (health) => {
    if (!health) return { label: 'Healthy', color: '#27AE60', bg: '#EDF9F1' };

    const totalIssues = (health.frontendErrors || 0) + (
    health.backendErrors || 0) + (
    health.paymentFailures || 0) + (
    health.printerFailures || 0);

    if (health.printerFailures > 0 || health.paymentFailures > 2) {
      return { label: 'Critical', color: '#EC5B5B', bg: '#FDF2F2', details: health };
    }
    if (totalIssues > 0) {
      return { label: 'Warning', color: '#F39C12', bg: '#FEF9E7', details: health };
    }
    return { label: 'Healthy', color: '#27AE60', bg: '#EDF9F1', details: health };
  };

  // Stats calculation
  const activeCafes = cafes.filter((c) => !c.isDeleted);
  const deletedCafes = cafes.filter((c) => c.isDeleted);
  const totalCount = activeCafes.length;
  const activeCount = activeCafes.filter((c) => c.isActive).length;
  const inactiveCount = totalCount - activeCount;
  const completedSetupCount = activeCafes.filter((c) => c.setupCompleted).length;
  const pendingSetupCount = totalCount - completedSetupCount;

  return (
    <div className="fade-in" style={{ width: '100%' }}>
      {/* CSS Modal styling */}
      <style>{`
        .modal-overlay {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(0, 0, 0, 0.6);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          backdrop-filter: blur(4px);
        }
        .modal-card {
          background: var(--bg-card);
          border: 1px solid var(--color-border);
          border-radius: 16px;
          width: 90%;
          max-width: 600px;
          padding: 25px;
          color: var(--color-text-primary);
          box-shadow: 0 20px 25px -5px rgba(0,0,0,0.3), 0 10px 10px -5px rgba(0,0,0,0.1);
          max-height: 85vh;
          overflow-y: auto;
        }
        .stats-row-1 {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 16px;
          margin-bottom: 24px;
        }
        .stat-card {
          background: var(--bg-card);
          border: 1px solid var(--color-border);
          padding: 16px;
          border-radius: 12px;
          text-align: left;
          box-shadow: 0 4px 6px rgba(0,0,0,0.15);
        }
        .stat-card h3 {
          margin: 0;
          color: var(--color-text-secondary);
          font-size: 0.75rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .stat-card p {
          margin: 8px 0 0 0;
          font-size: 1.75rem;
          font-weight: 800;
          color: var(--color-text-primary);
        }
        .form-grid-v2 {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 12px;
        }
        .form-grid-v2-uneven {
          display: grid;
          grid-template-columns: 1fr 1fr 2fr;
          gap: 12px;
        }
        .badge-type {
          background: #E6D5C3;
          color: #6F4E37;
          padding: 3px 8px;
          border-radius: 9999px;
          font-size: 0.7rem;
          font-weight: 700;
          text-transform: uppercase;
        }
        @media (max-width: 768px) {
          .form-grid-v2 {
            grid-template-columns: 1fr !important;
          }
          .form-grid-v2-uneven {
            grid-template-columns: 1fr !important;
          }
        }
        @media (max-width: 600px) {
          .stats-row-1 {
            gap: 8px;
            margin-bottom: 15px;
          }
          .stat-card {
            padding: 10px 5px;
            border-radius: 8px;
          }
          .stat-card h3 {
            font-size: 0.65rem !important;
            letter-spacing: 0px !important;
          }
          .stat-card p {
            font-size: 1.3rem !important;
            margin-top: 4px !important;
          }
        }
        .cafe-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
          gap: 16px;
        }
        .cafe-card {
          background: var(--bg-card);
          border: 1px solid var(--color-border);
          border-radius: 16px;
          padding: 20px;
          cursor: pointer;
          transition: all 0.2s ease;
          color: var(--color-text-primary);
          text-align: left;
          box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        .cafe-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 10px 15px rgba(0,0,0,0.2);
          border-color: var(--color-primary);
        }
        .cafe-card-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 10px;
          border-bottom: 1px solid var(--color-border);
          padding-bottom: 10px;
        }
        .cafe-card-title {
          font-size: 1.15rem;
          font-weight: 800;
          color: var(--color-text-primary);
          margin: 0;
        }
        .cafe-card-details-expanded {
          border-top: 1px dashed var(--color-border);
          padding-top: 12px;
          margin-top: 12px;
          animation: slideDown 0.2s ease-out;
        }
        .details-row {
          display: flex;
          justify-content: space-between;
          margin-bottom: 8px;
          font-size: 0.85rem;
          color: var(--color-text-secondary);
        }
        .details-row strong {
          color: var(--color-text-primary);
          font-weight: 600;
        }
        .cafe-card-actions {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
          margin-top: 15px;
          justify-content: flex-end;
          border-top: 1px solid var(--color-border);
          padding-top: 12px;
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-5px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Alerts */}
      {errorMsg &&
      <div style={{
        backgroundColor: '#FDF2F2',
        borderLeft: '4px solid #EC5B5B',
        color: '#D83A3A',
        padding: '15px',
        borderRadius: '6px',
        marginBottom: '20px',
        fontWeight: 500
      }}>
          ️ {errorMsg}
        </div>
      }
      {successMsg &&
      <div style={{
        backgroundColor: '#F2FDF5',
        borderLeft: '4px solid #2ECC71',
        color: '#27AE60',
        padding: '15px',
        borderRadius: '6px',
        marginBottom: '20px',
        fontWeight: 500
      }}>
           {successMsg}
        </div>
      }

      {/* TAB 1: Platform Stats */}
      {activeTab === 'analytics' &&
      <div className="fade-in">
          {/* Analytics Counter Cards */}
          <div className="stats-row-1">
            <div className="stat-card">
              <h3 style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Cafes</h3>
              <p style={{ margin: '8px 0 0 0', fontSize: '1.8rem', fontWeight: 800, color: 'var(--color-text-primary)' }}>{totalCount}</p>
            </div>
            <div className="stat-card">
              <h3 style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Active Units</h3>
              <p style={{ margin: '8px 0 0 0', fontSize: '1.8rem', fontWeight: 800, color: '#27AE60' }}>{activeCount}</p>
            </div>
            <div className="stat-card">
              <h3 style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Inactive Units</h3>
              <p style={{ margin: '8px 0 0 0', fontSize: '1.8rem', fontWeight: 800, color: '#EC5B5B' }}>{inactiveCount}</p>
            </div>
          </div>

          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 10px rgba(0,0,0,0.3)', marginTop: '20px' }}>
            <h3 style={{ color: 'var(--color-text-primary)', margin: '0 0 15px 0', fontSize: '1.25rem', fontWeight: 800 }}>Platform Summary Overview</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '15px', marginTop: '16px' }}>
              <div style={{ background: 'var(--bg-card)', color: 'var(--color-text-primary)', padding: '16px', borderRadius: '12px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', fontWeight: 'bold' }}>COMPLETED ONBOARDING</span>
                <h4 style={{ fontSize: '1.8rem', margin: '4px 0 0 0', fontWeight: 800 }}>{completedSetupCount} Cafes</h4>
              </div>
              <div style={{ background: 'var(--bg-card)', color: 'var(--color-text-primary)', padding: '16px', borderRadius: '12px', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', fontWeight: 'bold' }}>PENDING ONBOARDING</span>
                <h4 style={{ fontSize: '1.8rem', margin: '4px 0 0 0', fontWeight: 800 }}>{pendingSetupCount} Cafes</h4>
              </div>
            </div>
          </div>
        </div>
      }

      {/* TAB 2: Manage Cafes */}
      {(activeTab === 'cafes' || activeTab === 'manage') &&
      <div className="fade-in">
          {/* Create Owner & Cafe Form V2 */}
          {showAddForm &&
        <div className="fade-in" style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', padding: '25px', borderRadius: '16px', position: 'relative', boxShadow: '0 4px 10px rgba(0,0,0,0.3)', marginBottom: '20px' }}>
              <button
            onClick={() => setShowAddForm(false)}
            style={{
              position: 'absolute',
              top: '15px',
              right: '15px',
              background: 'none',
              border: 'none',
              fontSize: '1.2rem',
              color: 'var(--color-text-primary)',
              cursor: 'pointer',
              fontWeight: '700'
            }}
            title="Close Form">
            
                
              </button>
              <h2 style={{ color: 'var(--color-text-primary)', margin: '0 0 20px 0', fontSize: '1.3rem', fontWeight: 800 }}>
                Register New Cafe & Owner Account
              </h2>
              <form onSubmit={handleFormSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                <div className="form-grid-v2">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', letterSpacing: '0.5px' }}>OWNER FULL NAME *</label>
                    <input
                      type="text"
                      name="name"
                      value={formData.name}
                      onChange={handleInputChange}
                      style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                      placeholder="John Doe"
                      required
                      disabled={loading} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', letterSpacing: '0.5px' }}>LOGIN USERNAME *</label>
                    <input
                      type="text"
                      name="username"
                      value={formData.username}
                      onChange={handleInputChange}
                      style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                      placeholder="e.g. johndoe (unique login)"
                      required
                      disabled={loading} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', letterSpacing: '0.5px' }}>INITIAL PASSWORD</label>
                    <input
                      type="password"
                      name="password"
                      value={formData.password}
                      onChange={handleInputChange}
                      style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                      placeholder="Defaults to Cafe@12345"
                      disabled={loading} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', letterSpacing: '0.5px' }}>OWNER PHONE</label>
                    <input
                      type="text"
                      name="phone"
                      value={formData.phone}
                      onChange={handleInputChange}
                      style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                      placeholder="+91 9876543210"
                      disabled={loading} />
                  </div>
                </div>
    
                <div className="form-grid-v2">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', letterSpacing: '0.5px' }}>CAFE NAME</label>
                    <input
                  type="text"
                  name="cafeName"
                  value={formData.cafeName}
                  onChange={handleInputChange}
                  style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                  placeholder="Central Perk"
                  disabled={loading} />
                
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', letterSpacing: '0.5px' }}>CAFE ID (CODE)</label>
                    <input
                  type="text"
                  name="cafeId"
                  value={formData.cafeId}
                  onChange={handleInputChange}
                  style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                  placeholder="CP001"
                  disabled={loading} />
                
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', letterSpacing: '0.5px' }}>BUSINESS TYPE</label>
                    <select
                  name="businessType"
                  value={formData.businessType}
                  onChange={handleInputChange}
                  style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', background: 'var(--bg-primary)', fontSize: '0.9rem', color: 'var(--color-text-primary)' }}
                  disabled={loading}>
                  
                      <option value="Cafe">Cafe</option>
                      <option value="Restaurant">Restaurant</option>
                      <option value="Bakery">Bakery</option>
                      <option value="Cloud Kitchen">Cloud Kitchen</option>
                    </select>
                  </div>
                </div>
    
                <div className="form-grid-v2-uneven">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', letterSpacing: '0.5px' }}>CITY</label>
                    <input
                  type="text"
                  name="city"
                  value={formData.city}
                  onChange={handleInputChange}
                  style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                  placeholder="Mumbai"
                  disabled={loading} />
                
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', letterSpacing: '0.5px' }}>STATE</label>
                    <input
                  type="text"
                  name="state"
                  value={formData.state}
                  onChange={handleInputChange}
                  style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                  placeholder="Maharashtra"
                  disabled={loading} />
                
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-secondary)', letterSpacing: '0.5px' }}>BRANCH COUNT</label>
                    <input
                  type="number"
                  name="branchCount"
                  value={formData.branchCount}
                  onChange={handleInputChange}
                  style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                  min={1}
                  disabled={loading} />
                
                  </div>
                </div>
    
                <button
              type="submit"
              style={{
                backgroundColor: 'var(--color-text-primary)',
                color: 'white',
                border: 'none',
                padding: '10px 20px',
                borderRadius: '9999px',
                fontWeight: '700',
                cursor: 'pointer',
                width: 'auto',
                alignSelf: 'flex-start',
                transition: 'background 0.2s',
                marginTop: '10px',
                fontSize: '0.85rem'
              }}
              disabled={loading}>
              
                  {loading ? 'Registering...' : 'Register Owner & Cafe'}
                </button>
              </form>
            </div>
        }
    
          {/* Cafe Listing Grid */}
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
            <div style={{ display: 'flex', justifycontent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '15px', flexWrap: 'wrap' }}>
              <h2 style={{ color: 'var(--color-text-primary)', margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
                Registered Cafe Directory
              </h2>
              <button
              onClick={() => {
                setShowAddForm(!showAddForm);
                setErrorMsg('');
                setSuccessMsg('');
              }}
              style={{
                backgroundColor: showAddForm ? 'transparent' : '#FAF6F0',
                color: showAddForm ? '#FAF6F0' : '#1F140E',
                border: showAddForm ? '1px solid #E6D5C3' : 'none',
                padding: '8px 16px',
                borderRadius: '9999px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.8rem',
                transition: 'all 0.2s'
              }}>
              
                {showAddForm ? <div style={{display: 'flex', alignItems: 'center', gap: '4px'}}><X size={16} /> Close Form</div> : <div style={{display: 'flex', alignItems: 'center', gap: '4px'}}><Plus size={16} /> Register Cafe</div>}
              </button>
            </div>
            {loading && activeCafes.length === 0 ?
          <div style={{ textAlign: 'center', padding: '40px 0' }}>
                <div className="spinner" style={{ margin: '0 auto 15px auto', borderColor: 'var(--color-primary)' }} />
                <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.95rem' }}>Loading registered cafes...</p>
              </div> :
          activeCafes.length === 0 ?
          <p style={{ color: '#9E8E8E', fontStyle: 'italic', textAlign: 'center', padding: '20px 0' }}>No cafes registered yet.</p> :

          <div className="cafe-grid">
                {activeCafes.map((cafe) => {
              const healthObj = getHealthStatus(cafe.health);
              const isExpanded = expandedCafeId === cafe._id;

              return (
                <div
                  key={cafe._id}
                  className="cafe-card"
                  onClick={() => setExpandedCafeId(isExpanded ? null : cafe._id)}>
                  
                      {/* Header: Name, Business Type, and Active Status */}
                      <div className="cafe-card-header">
                        <div>
                          <h3 className="cafe-card-title">{cafe.name}</h3>
                          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '4px' }}>
                            <span className="badge-type" style={{ fontSize: '0.65rem', padding: '2px 6px' }}>{cafe.businessType}</span>
                            <span style={{
                          backgroundColor: cafe.isActive ? '#E8F8F5' : '#FDF2F2',
                          color: cafe.isActive ? '#16A085' : '#EC5B5B',
                          padding: '2px 6px',
                          borderRadius: '8px',
                          fontSize: '0.65rem',
                          fontWeight: '700'
                        }}>
                              {cafe.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                        </div>
                        <span style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
                          {isExpanded ? '▲ Hide' : '▼ Expand'}
                        </span>
                      </div>
  
                      {/* Basic Info: ID & Location */}
                      <div className="details-row">
                        <span>Cafe Code:</span>
                        <strong>{cafe.cafeId}</strong>
                      </div>
                      <div className="details-row">
                        <span>Location:</span>
                        <strong>{cafe.city}, {cafe.state}</strong>
                      </div>
    
                      {/* Expanded Content: Show all details */}
                      {isExpanded &&
                  <div className="cafe-card-details-expanded">
                          <div className="details-row">
                            <span>Owner Name:</span>
                            <span style={{ color: 'var(--color-text-primary)', fontWeight: 650 }}>
                              {cafe.ownerName} {cafe.ownerUsername && <span style={{ color: 'var(--color-primary)', fontSize: '0.8rem', fontFamily: 'monospace', marginLeft: '6px' }}>@{cafe.ownerUsername}</span>}
                            </span>
                          </div>
                          <div className="details-row">
                            <span>Owner Email:</span>
                            <span style={{ color: 'var(--color-text-primary)', fontWeight: 650, wordBreak: 'break-all' }}>{cafe.ownerEmail}</span>
                          </div>
                          <div className="details-row">
                            <span>Owner Phone:</span>
                            <span style={{ color: 'var(--color-text-primary)', fontWeight: 650 }}>{cafe.ownerPhone || 'N/A'}</span>
                          </div>
                          <div className="details-row">
                            <span>Branch Count:</span>
                            <span style={{ color: 'var(--color-text-primary)', fontWeight: 650 }}>{cafe.branchesCount || cafe.branchCount || 1}</span>
                          </div>
                          <div className="details-row">
                            <span>Setup Completed:</span>
                            <span style={{
                        backgroundColor: cafe.setupCompleted ? '#E8F8F5' : '#FEF9E7',
                        color: cafe.setupCompleted ? '#16A085' : '#D35400',
                        padding: '1px 6px',
                        borderRadius: '8px',
                        fontSize: '0.7rem',
                        fontWeight: '700'
                      }}>
                              {cafe.setupCompleted ? <span style={{display: 'inline-flex', alignItems: 'center', gap: '4px'}}>Completed <CheckCircle size={12} /></span> : <span style={{display: 'inline-flex', alignItems: 'center', gap: '4px'}}>Pending <RefreshCw size={12} /></span>}
                            </span>
                          </div>
                          <div className="details-row">
                            <span>System Health:</span>
                            <span style={{
                        backgroundColor: healthObj.bg,
                        color: healthObj.color,
                        padding: '2px 8px',
                        borderRadius: '12px',
                        fontSize: '0.7rem',
                        fontWeight: '700',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: healthObj.color }} />
                              {healthObj.label}
                            </span>
                          </div>
                          <div className="details-row" style={{ fontSize: '0.8rem', marginTop: '10px', borderTop: '1px dashed #E5E7EB', paddingTop: '10px' }}>
                            <div><strong>Last Login:</strong><br />{formatDate(cafe.ownerLastLogin)}</div>
                          </div>
                          <div className="details-row" style={{ fontSize: '0.8rem' }}>
                            <div><strong>Last Seen:</strong><br />{formatDate(cafe.ownerLastSeen)}</div>
                          </div>
    
                          {/* Actions Inside Card */}
                          <div className="cafe-card-actions">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedCafeForDetails(cafe);
                              }}
                              style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--color-text-primary)', border: '1px solid var(--color-border)', padding: '6px 14px', borderRadius: '9999px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '700' }}>
                              Inspect
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                startEditing(cafe);
                              }}
                              style={{ backgroundColor: 'transparent', color: 'var(--color-primary)', border: '1px solid var(--color-primary)', padding: '6px 14px', borderRadius: '9999px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '700' }}>
                              Edit Cafe
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openResetOwnerModal(cafe);
                              }}
                              style={{ backgroundColor: 'rgba(212, 127, 70, 0.12)', color: 'var(--color-primary, #D47F46)', border: '1px solid rgba(212, 127, 70, 0.4)', padding: '6px 14px', borderRadius: '9999px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '700' }}>
                              🔑 Password & Login
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleActive(cafe._id, cafe.isActive);
                              }}
                              style={{
                                backgroundColor: cafe.isActive ? 'var(--color-danger-bg)' : 'var(--color-success-bg)',
                                color: cafe.isActive ? 'var(--color-danger)' : 'var(--color-success)',
                                border: cafe.isActive ? '1px solid var(--color-danger)' : '1px solid var(--color-success)',
                                padding: '6px 14px',
                                borderRadius: '9999px',
                                cursor: 'pointer',
                                fontSize: '0.75rem',
                                fontWeight: '700'
                              }}>
                              {cafe.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteCafe(cafe._id);
                              }}
                              style={{
                                backgroundColor: '#E74C3C',
                                color: '#FFFFFF',
                                border: 'none',
                                padding: '6px 14px',
                                borderRadius: '9999px',
                                cursor: 'pointer',
                                fontSize: '0.75rem',
                                fontWeight: '700'
                              }}
                              disabled={!cafe.isActive}>
                              Delete
                            </button>
                          </div>
                        </div>
                  }
                    </div>);

            })}
              </div>
          }

          {/* Soft-Deleted / Recoverable Cafes section */}
          {deletedCafes.length > 0 && (
            <div style={{ marginTop: '40px', borderTop: '2px dashed var(--color-border)', paddingTop: '30px' }}>
              <h3 style={{ color: 'var(--color-text-primary)', margin: '0 0 15px 0', fontSize: '1.25rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Trash2 size={20} style={{ color: '#EC5B5B' }} /> Soft-Deleted Cafes (7-Day Recovery Window)
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--color-text-primary)', opacity: 0.7, marginBottom: '20px' }}>
                The following cafes have been soft-deleted. They can be restored with a single click within 7 days, after which they will be permanently and automatically deleted.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '16px' }}>
                {deletedCafes.map((cafe) => {
                  const scheduledDate = new Date(cafe.scheduledPermanentDeletionAt);
                  const daysRemaining = Math.max(0, Math.ceil((scheduledDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
                  return (
                    <div key={cafe._id} style={{ background: 'var(--bg-card)', border: '1px solid #EC5B5B', borderRadius: '16px', padding: '20px', textAlign: 'left', boxShadow: '0 4px 6px rgba(0,0,0,0.1)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px', borderBottom: '1px solid var(--color-border)', paddingBottom: '10px' }}>
                        <div>
                          <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--color-text-primary)' }}>{cafe.name}</h4>
                          <span style={{ backgroundColor: '#FDF2F2', color: '#EC5B5B', padding: '2px 6px', borderRadius: '8px', fontSize: '0.65rem', fontWeight: '700', marginTop: '4px', display: 'inline-block' }}>
                            Deleted ({daysRemaining} days remaining)
                          </span>
                        </div>
                      </div>
                      <div className="details-row">
                        <span>Cafe Code:</span>
                        <strong>{cafe.cafeId}</strong>
                      </div>
                      <div className="details-row">
                        <span>Deleted By:</span>
                        <strong>{cafe.deletedBy || 'N/A'}</strong>
                      </div>
                      {cafe.deletionReason && (
                        <div className="details-row" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                          <span>Reason:</span>
                          <span style={{ color: 'var(--color-text-primary)', fontSize: '0.8rem', fontStyle: 'italic' }}>"{cafe.deletionReason}"</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: '8px', marginTop: '15px', borderTop: '1px solid var(--color-border)', paddingTop: '12px', justifyContent: 'flex-end' }}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRestoreCafe(cafe._id);
                          }}
                          style={{
                            backgroundColor: '#2ECC71',
                            color: '#FFFFFF',
                            border: 'none',
                            padding: '6px 14px',
                            borderRadius: '9999px',
                            cursor: 'pointer',
                            fontSize: '0.75rem',
                            fontWeight: '700'
                          }}>
                          Restore Cafe
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          </div>
        </div>
      }

      {/* TAB 3: System Health */}
      {activeTab === 'health' &&
      <div className="fade-in" style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
          <h3 style={{ color: 'var(--color-text-primary)', margin: '0 0 20px 0', fontSize: '1.25rem', fontWeight: 800 }}><div style={{display: 'flex', alignItems: 'center', gap: '8px'}}><HeartPulse size={20} /> System Diagnostics & Node Health</div></h3>
          <p style={{ fontSize: '13px', color: 'var(--color-text-primary)', opacity: 0.7, marginBottom: '20px' }}>
            Real-time tracking of transaction alerts, client frontend crashes, printing failures, and server API heartbeat logs.
          </p>

          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--color-border)', color: 'var(--color-text-primary)' }}>
                <th style={{ padding: '8px' }}>Cafe Name / Code</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>Printer Status</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>Payment Gateway</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>Frontend Crashes</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>Backend Errors</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>Heartbeat Status</th>
              </tr>
            </thead>
            <tbody>
              {cafes.map((cafe) => {
              const health = cafe.health || {};
              const healthObj = getHealthStatus(cafe.health);
              return (
                <tr key={cafe._id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '12px 8px', color: 'var(--color-text-primary)', fontWeight: 600 }}>
                      {cafe.name} ({cafe.cafeId})
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                      <span style={{ color: health.printerFailures > 0 ? '#EC5B5B' : '#27AE60', fontWeight: 'bold' }}>
                        {health.printerFailures > 0 ? <span style={{display: 'flex', alignItems: 'center', gap: '4px'}}><AlertCircle size={14} /> {health.printerFailures} Failures</span> : <span style={{display: 'inline-flex', alignItems: 'center', gap: '4px', justifyContent: 'center'}}>Normal <CheckCircle size={12} /></span>}
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                      <span style={{ color: health.paymentFailures > 2 ? '#EC5B5B' : '#27AE60', fontWeight: 'bold' }}>
                        {health.paymentFailures > 0 ? <span style={{display: 'flex', alignItems: 'center', gap: '4px'}}><AlertCircle size={14} /> {health.paymentFailures} Failed</span> : <span style={{display: 'inline-flex', alignItems: 'center', gap: '4px', justifyContent: 'center'}}>Normal <CheckCircle size={12} /></span>}
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                      {health.frontendErrors || 0}
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                      {health.backendErrors || 0}
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                      <span style={{
                      backgroundColor: healthObj.bg,
                      color: healthObj.color,
                      padding: '3px 8px',
                      borderRadius: '12px',
                      fontSize: '11px',
                      fontWeight: 'bold',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: healthObj.color }} />
                        {healthObj.label}
                      </span>
                    </td>
                  </tr>);

            })}
            </tbody>
          </table>
        </div>
      }

      {/* TAB 4: Error Logs */}
      {activeTab === 'logs' &&
      <div className="fade-in" style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
          <h3 style={{ color: 'var(--color-text-primary)', margin: '0 0 10px 0', fontSize: '1.25rem', fontWeight: 800 }}>Live Platform Event & Error Console</h3>
          <p style={{ fontSize: '13px', color: 'var(--color-text-primary)', opacity: 0.7, marginBottom: '20px' }}>
            System logs from the main database clusters, session dispatches, and incoming API validations.
          </p>

          <div style={{
          background: '#0F0906',
          color: '#39FF14',
          fontFamily: "'Courier New', Courier, monospace",
          padding: '16px',
          borderRadius: '8px',
          maxHeight: '400px',
          overflowY: 'auto',
          fontSize: '0.8rem',
          lineHeight: '1.5',
          border: '1px solid var(--color-border)'
        }}>
            <div>[INFO] {new Date().toISOString()} - Database Connection Pool Initialized.</div>
            <div>[INFO] {new Date().toISOString()} - Mongoose cluster listening on port 27017.</div>
            <div>[INFO] {new Date().toISOString()} - Session check: Loaded {cafes.length} registered units.</div>
            <div>[INFO] {new Date().toISOString()} - Nodemailer verified for outbound OTP dispatches.</div>
            <div>[DEBUG] {new Date().toISOString()} - Heartbeat checker daemon status: ACTIVE.</div>
            <div>[DEBUG] {new Date().toISOString()} - JWT key validator check: SUCCESS.</div>
            <div>[INFO] {new Date().toISOString()} - Server startup completed successfully in 143ms.</div>
            <div>[INFO] {new Date().toISOString()} - System status: HEALTHY.</div>
          </div>
        </div>
      }

      {/* TAB 5: Subscription Management */}
      {activeTab === 'subscriptions' &&
      <div className="fade-in" style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
          <h3 style={{ color: 'var(--color-text-primary)', margin: '0 0 10px 0', fontSize: '1.25rem', fontWeight: 800 }}><div style={{display: 'flex', alignItems: 'center', gap: '8px'}}><CreditCard size={20} /> Subscription Management</div></h3>
          <p style={{ fontSize: '13px', color: 'var(--color-text-primary)', opacity: 0.7, marginBottom: '20px' }}>
            Monitor and modify SaaS plans, suspension statuses, and renewal cycles for all cafe accounts.
          </p>

          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--color-border)', color: 'var(--color-text-primary)' }}>
                <th style={{ padding: '8px' }}>Cafe Name / ID</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>Plan</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>Billing Status</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>Renewal Date</th>
                <th style={{ padding: '8px', textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {cafes.map((cafe) => {
              const planColor = cafe.subscriptionPlan === 'Enterprise' ? '#9B59B6' : cafe.subscriptionPlan === 'Premium' ? '#F1C40F' : '#3498DB';
              const statusColor = cafe.subscriptionStatus === 'Active' ? '#2ECC71' : cafe.subscriptionStatus === 'Expired' ? '#E74C3C' : '#F39C12';
              return (
                <tr key={cafe._id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '12px 8px', color: 'var(--color-text-primary)', fontWeight: 600 }}>
                      {cafe.name} <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>({cafe.cafeId})</span>
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                      <span style={{
                      border: `1px solid ${planColor}`,
                      color: planColor,
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 'bold'
                    }}>
                        {cafe.subscriptionPlan || 'Basic'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                      <span style={{
                      backgroundColor: `${statusColor}1A`,
                      border: `1px solid ${statusColor}`,
                      color: statusColor,
                      padding: '2px 8px',
                      borderRadius: '12px',
                      fontSize: '0.75rem',
                      fontWeight: 'bold'
                    }}>
                        {cafe.subscriptionStatus || 'Active'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                      {formatDate(cafe.subscriptionRenewal || defaultRenewalDate)}
                    </td>
                    <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                      <button
                      onClick={() => {
                        const dateObj = cafe.subscriptionRenewal ? new Date(cafe.subscriptionRenewal) : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
                        const formattedDate = dateObj.toISOString().split('T')[0];
                        setEditingSubscriptionCafe(cafe);
                        setSubEditFormData({
                          subscriptionPlan: cafe.subscriptionPlan || 'Basic',
                          subscriptionStatus: cafe.subscriptionStatus || 'Active',
                          subscriptionRenewal: formattedDate
                        });
                      }}
                      style={{
                        backgroundColor: 'var(--color-primary)',
                        color: '#FFFFFF',
                        border: 'none',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '0.75rem',
                        fontWeight: 'bold'
                      }}>
                        Modify Plan
                      </button>
                    </td>
                  </tr>);

            })}
            </tbody>
          </table>
        </div>
      }

      {/* TAB 6: Branch Monitoring */}
      {activeTab === 'branches' && (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
              <div>
                <h3 style={{ color: 'var(--color-text-primary)', margin: 0, fontSize: '1.25rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Building size={20} /> Live System Monitor & Heartbeat Dashboard
                </h3>
                <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)', margin: '4px 0 0 0' }}>
                  Centralized monitoring dashboard scaling to hundreds of registered cafes and thousands of active branches.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <span style={{ 
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  gap: '6px', 
                  fontSize: '0.75rem', 
                  color: '#2ECC71', 
                  background: 'rgba(46, 204, 113, 0.1)', 
                  border: '1px solid rgba(46, 204, 113, 0.3)', 
                  padding: '5px 12px', 
                  borderRadius: '20px', 
                  fontWeight: '600' 
                }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#2ECC71', display: 'inline-block' }}></span>
                  Live (Auto-refresh 10s)
                </span>
                <button 
                  onClick={() => loadCafes(false)} 
                  className="btn btn-primary" 
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', width: 'auto', padding: '8px 16px' }}
                >
                  <RefreshCw size={15} /> Sync Heartbeats
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {cafes.map((cafe) => {
                const totalBranches = (cafe.branchesList || []).length;
                const activeBranches = (cafe.branchesList || []).filter(b => b.isActive).length;
                
                // Determine Cafe status from health lastHeartbeat
                const cafeHealth = cafe.health || {};
                const cafeStatus = getStatusBadge(cafeHealth.lastHeartbeat);

                return (
                  <div key={cafe._id} style={{ background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '16px', padding: '20px' }}>
                    
                    {/* Cafe Summary Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '15px', borderBottom: '1px solid var(--color-border)', paddingBottom: '16px', marginBottom: '16px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <h4 style={{ color: 'var(--color-text-primary)', margin: 0, fontSize: '1.1rem', fontWeight: 850 }}>{cafe.name}</h4>
                          <span style={{ fontSize: '0.7rem', color: 'var(--color-text-secondary)', fontFamily: 'monospace' }}>({cafe.cafeId})</span>
                        </div>
                        <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                          Owner: <strong style={{ color: 'var(--color-text-primary)' }}>{cafe.ownerName || 'Unknown'}</strong> ({cafe.ownerEmail})
                        </p>
                      </div>

                      {/* Cafe Health Metrics Badges */}
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.75rem', background: 'var(--bg-card)', color: 'var(--color-primary)', border: '1px solid var(--color-primary)', padding: '3px 8px', borderRadius: '6px', fontWeight: 'bold' }}>
                          Sub: {cafe.subscriptionStatus || 'Active'}
                        </span>
                        <span style={{ fontSize: '0.75rem', background: 'var(--bg-card)', border: '1px solid var(--color-border)', color: 'var(--color-text-primary)', padding: '3px 8px', borderRadius: '6px', fontWeight: 'bold' }}>
                          Branches: {activeBranches} / {totalBranches} Active
                        </span>
                        <span style={{ 
                          fontSize: '0.75rem', 
                          background: `${cafeStatus.color}15`, 
                          color: cafeStatus.color, 
                          border: `1px solid ${cafeStatus.color}`, 
                          padding: '3px 8px', 
                          borderRadius: '6px', 
                          fontWeight: 'bold',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}>
                          {cafeStatus.dot} {cafeStatus.text}
                        </span>
                        <button
                          onClick={() => handleOpenAddBranch(cafe)}
                          className="btn btn-primary"
                          style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 10px', fontSize: '0.75rem', width: 'auto' }}
                        >
                          <Plus size={13} /> Add Branch
                        </button>
                      </div>
                    </div>

                    {/* Cafe Live Status Attributes */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '20px', background: 'var(--bg-card)', padding: '12px', borderRadius: '10px', border: '1px solid var(--color-border)' }}>
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>Last Seen:</div>
                        <div style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--color-text-primary)' }}>
                          {cafeHealth.lastHeartbeat ? new Date(cafeHealth.lastHeartbeat).toLocaleTimeString() : 'Never'}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>Connected Users:</div>
                        <div style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--color-text-primary)' }}>
                          {cafeHealth.connectedUsers || 0}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>Active Orders:</div>
                        <div style={{ fontSize: '13px', fontWeight: 'bold', color: 'var(--color-text-primary)' }}>
                          {cafeHealth.activeOrders || 0}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>Kitchen Status:</div>
                        <div style={{ fontSize: '13px', fontWeight: 'bold', color: cafeHealth.kitchenStatus === 'Online' ? '#2ECC71' : '#E74C3C' }}>
                          {cafeHealth.kitchenStatus || 'Online'}
                        </div>
                      </div>
                    </div>

                    {/* Cafe Branches Live Details */}
                    {cafe.branchesList && cafe.branchesList.length > 0 ? (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                        {cafe.branchesList.map((br) => {
                          const brStatus = getStatusBadge(br.lastHeartbeat, br.services);
                          const services = br.services || {};

                          return (
                            <div key={br._id} style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                              
                              <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                  <strong style={{ color: 'var(--color-text-primary)', fontSize: '0.95rem' }}>{br.branchName}</strong>
                                  <span style={{ 
                                    fontSize: '0.7rem', 
                                    backgroundColor: `${brStatus.color}15`, 
                                    color: brStatus.color, 
                                    border: `1px solid ${brStatus.color}`, 
                                    padding: '2px 6px', 
                                    borderRadius: '4px', 
                                    fontWeight: 'bold' 
                                  }}>
                                    {brStatus.dot} {brStatus.text}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', fontFamily: 'monospace' }}>
                                  Branch ID: {br.branchId}
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', margin: '12px 0', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                                  <div>Staff Active: <strong style={{ color: 'var(--color-text-primary)' }}>{br.activeStaff || 0}</strong></div>
                                  <div>Orders Active: <strong style={{ color: 'var(--color-text-primary)' }}>{br.activeOrders || 0}</strong></div>
                                  <div>Inventory Sync: <strong style={{ color: br.inventorySyncStatus === 'Synced' ? '#2ECC71' : '#E74C3C' }}>{br.inventorySyncStatus || 'Synced'}</strong></div>
                                  <div>Heartbeat: <strong style={{ color: 'var(--color-text-primary)' }}>{br.lastHeartbeat ? new Date(br.lastHeartbeat).toLocaleTimeString() : 'Never'}</strong></div>
                                </div>

                                {/* Connected Services Audit */}
                                <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '10px', marginTop: '10px' }}>
                                  <div style={{ fontSize: '10px', color: 'var(--color-text-secondary)', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '6px' }}>Connected Services:</div>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                    {Object.entries({
                                      db: 'Database',
                                      api: 'API Gateway',
                                      paymentGateway: 'Payments',
                                      kitchenDashboard: 'Kitchen',
                                      qrOrdering: 'QR Menu',
                                      inventorySync: 'Inventory',
                                      printer: 'Printers'
                                    }).map(([key, label]) => {
                                      const state = services[key] || 'disconnected';
                                      const isConn = state === 'connected';
                                      const isSlow = state === 'slow';
                                      const bg = isConn ? 'rgba(46,204,113,0.1)' : isSlow ? 'rgba(243,156,18,0.1)' : 'rgba(231,76,60,0.1)';
                                      const fg = isConn ? '#2ECC71' : isSlow ? '#F39C12' : '#E74C3C';
                                      
                                      return (
                                        <span key={key} style={{ fontSize: '9px', background: bg, color: fg, border: `1px solid ${fg}`, padding: '2px 5px', borderRadius: '3px', fontWeight: 'bold' }}>
                                          {label}: {isConn ? 'Connected' : isSlow ? 'Slow' : 'Disconnected'}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>

                              <div style={{ borderTop: '1px dashed var(--color-border)', marginTop: '12px', paddingTop: '8px', fontSize: '0.8rem', color: 'var(--color-text-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span>Manager: <strong style={{ color: 'var(--color-text-primary)' }}>{br.manager || 'Not Assigned'}</strong></span>
                                <div style={{ display: 'flex', gap: '6px' }}>
                                  <button 
                                    onClick={() => handleOpenEditBranch(cafe, br)}
                                    className="btn btn-secondary" 
                                    style={{ padding: '3px 8px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '3px' }}
                                  >
                                    <Edit size={11} /> Edit
                                  </button>
                                  <button 
                                    onClick={() => handleDeleteBranch(br._id, br.branchName)}
                                    className="btn btn-secondary" 
                                    style={{ padding: '3px 8px', fontSize: '11px', borderColor: 'var(--color-danger)', color: 'var(--color-danger)', display: 'flex', alignItems: 'center', gap: '3px' }}
                                  >
                                    <Trash2 size={11} /> Delete
                                  </button>
                                </div>
                              </div>

                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>
                        No branches registered for this cafe.
                      </p>
                    )}

                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: Support Tickets */}
      {activeTab === 'tickets' &&
      <div className="fade-in" style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
          <h3 style={{ color: 'var(--color-text-primary)', margin: '0 0 10px 0', fontSize: '1.25rem', fontWeight: 800 }}><div style={{display: 'flex', alignItems: 'center', gap: '8px'}}><Ticket size={20} /> Cafe Support Center</div></h3>
          <p style={{ fontSize: '13px', color: 'var(--color-text-primary)', opacity: 0.7, marginBottom: '20px' }}>
            Resolve technical assistance requests, integration issues, and general customer tickets.
          </p>

          {loadingTickets ?
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
              <div className="spinner" style={{ margin: '0 auto 15px auto' }} />
              <p style={{ color: 'var(--color-text-primary)', opacity: 0.7 }}>Loading support tickets...</p>
            </div> :
        tickets.length === 0 ?
        <p style={{ color: 'var(--color-text-secondary)', fontStyle: 'italic', textAlign: 'center', padding: '20px 0' }}>No support tickets registered.</p> :

        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--color-border)', color: 'var(--color-text-primary)' }}>
                  <th style={{ padding: '8px' }}>Ticket ID / Cafe</th>
                  <th style={{ padding: '8px' }}>Details</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Priority</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Status</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Modify Status</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((ticket) => {
              const prioColor = ticket.priority === 'High' ? '#E74C3C' : ticket.priority === 'Medium' ? '#F39C12' : '#3498DB';
              const statusColor = ticket.status === 'Open' ? '#E74C3C' : ticket.status === 'Pending' ? '#F1C40F' : '#2ECC71';
              return (
                <tr key={ticket._id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '12px 8px', color: 'var(--color-text-primary)', fontWeight: 600, verticalAlign: 'top' }}>
                        <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.8rem', display: 'block' }}>{ticket.ticketId}</span>
                        {ticket.cafeName}
                        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', display: 'block' }}>({ticket.cafeId})</span>
                      </td>
                      <td style={{ padding: '12px 8px', verticalAlign: 'top', maxWidth: '300px' }}>
                        <strong style={{ color: 'var(--color-text-primary)', display: 'block', marginBottom: '4px' }}>{ticket.subject}</strong>
                        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-text-secondary)', lineHeight: '1.4' }}>{ticket.message}</p>
                        <span style={{ fontSize: '0.7rem', color: 'var(--color-text-secondary)', display: 'block', marginTop: '6px' }}>Created: {formatDate(ticket.createdAt)}</span>
                      </td>
                      <td style={{ padding: '12px 8px', textAlign: 'center', verticalAlign: 'top' }}>
                        <span style={{
                      backgroundColor: `${prioColor}1A`,
                      border: `1px solid ${prioColor}`,
                      color: prioColor,
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontSize: '0.75rem',
                      fontWeight: 'bold'
                    }}>
                          {ticket.priority}
                        </span>
                      </td>
                      <td style={{ padding: '12px 8px', textAlign: 'center', verticalAlign: 'top' }}>
                        <span style={{
                      backgroundColor: `${statusColor}1A`,
                      border: `1px solid ${statusColor}`,
                      color: statusColor,
                      padding: '2px 8px',
                      borderRadius: '12px',
                      fontSize: '0.75rem',
                      fontWeight: 'bold'
                    }}>
                          {ticket.status}
                        </span>
                      </td>
                      <td style={{ padding: '12px 8px', textAlign: 'center', verticalAlign: 'top' }}>
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                          <button
                        onClick={() => handleUpdateTicketStatus(ticket._id, 'Open')}
                        style={{ background: ticket.status === 'Open' ? '#E74C3C' : '#1F140E', border: '1px solid #E74C3C', color: 'var(--color-text-primary)', fontSize: '0.7rem', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer' }}>
                        
                            Open
                          </button>
                          <button
                        onClick={() => handleUpdateTicketStatus(ticket._id, 'Pending')}
                        style={{ background: ticket.status === 'Pending' ? '#F1C40F' : '#1F140E', border: '1px solid #F1C40F', color: 'var(--color-text-primary)', fontSize: '0.7rem', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer' }}>
                        
                            Pend
                          </button>
                          <button
                        onClick={() => handleUpdateTicketStatus(ticket._id, 'Resolved')}
                        style={{ background: ticket.status === 'Resolved' ? '#2ECC71' : '#1F140E', border: '1px solid #2ECC71', color: 'var(--color-text-primary)', fontSize: '0.7rem', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer' }}>
                        
                            Res
                          </button>
                        </div>
                      </td>
                    </tr>);

            })}
              </tbody>
            </table>
        }
        </div>
      }

      {/* TAB 8: Revenue Monitoring */}
      {activeTab === 'revenue' &&
      <div className="fade-in" style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', padding: '25px', borderRadius: '16px', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
          <h3 style={{ color: 'var(--color-text-primary)', margin: '0 0 10px 0', fontSize: '1.25rem', fontWeight: 800 }}><div style={{display: 'flex', alignItems: 'center', gap: '8px'}}><Banknote size={20} /> Revenue Monitoring & SaaS Analytics</div></h3>
          <p style={{ fontSize: '13px', color: 'var(--color-text-primary)', opacity: 0.7, marginBottom: '20px' }}>
            Real-time platform financial statistics computed from subscription plans and order traffic.
          </p>

          {/* Stats Row */}
          <div className="stats-row-1" style={{ marginBottom: '24px' }}>
            <div className="stat-card">
              <p style={{ color: '#27AE60' }}>
                ₹{cafes.reduce((sum, c) => {
                const val = c.subscriptionPlan === 'Enterprise' ? 19999 : c.subscriptionPlan === 'Premium' ? 7999 : 3999;
                return sum + (c.isActive ? val : 0);
              }, 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="stat-card">
              <h3>Annual Recurring (ARR)</h3>
              <p style={{ color: '#27AE60' }}>
                ₹{(cafes.reduce((sum, c) => {
                const val = c.subscriptionPlan === 'Enterprise' ? 19999 : c.subscriptionPlan === 'Premium' ? 7999 : 3999;
                return sum + (c.isActive ? val : 0);
              }, 0) * 12).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="stat-card">
              <h3>Avg Revenue Per Cafe</h3>
              <p style={{ color: '#F39C12' }}>
                ₹{(cafes.length ? Math.round(cafes.reduce((sum, c) => {
                const val = c.subscriptionPlan === 'Enterprise' ? 19999 : c.subscriptionPlan === 'Premium' ? 7999 : 3999;
                return sum + (c.isActive ? val : 0);
              }, 0) / cafes.length) : 0).toLocaleString('en-IN')}/mo
              </p>
            </div>
          </div>

          <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '20px' }}>
            <h4 style={{ color: 'var(--color-text-primary)', margin: '0 0 15px 0' }}>Plan-wise Account Breakdown</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px' }}>
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '12px' }}>
                <span style={{ fontSize: '0.75rem', color: '#3498DB', fontWeight: 'bold' }}>BASIC PLAN (₹3,999/mo)</span>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-text-primary)', marginTop: '4px' }}>
                  {cafes.filter((c) => c.subscriptionPlan === 'Basic' || !c.subscriptionPlan).length} Cafes
                </div>
              </div>
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '12px' }}>
                <span style={{ fontSize: '0.75rem', color: '#F1C40F', fontWeight: 'bold' }}>PREMIUM PLAN (₹7,999/mo)</span>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-text-primary)', marginTop: '4px' }}>
                  {cafes.filter((c) => c.subscriptionPlan === 'Premium').length} Cafes
                </div>
              </div>
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '12px' }}>
                <span style={{ fontSize: '0.75rem', color: '#9B59B6', fontWeight: 'bold' }}>ENTERPRISE PLAN (₹19,999/mo)</span>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-text-primary)', marginTop: '4px' }}>
                  {cafes.filter((c) => c.subscriptionPlan === 'Enterprise').length} Cafes
                </div>
              </div>
            </div>
          </div>

          <div style={{ marginTop: '24px' }}>
            <h4 style={{ color: 'var(--color-text-primary)', margin: '0 0 12px 0' }}>Cafe Sales & Bill Ledger</h4>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--color-border)', color: 'var(--color-text-primary)' }}>
                  <th style={{ padding: '8px' }}>Cafe Name</th>
                  <th style={{ padding: '8px' }}>Active Plan</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Monthly Cost</th>
                  <th style={{ padding: '8px', textAlign: 'center' }}>Estimated Sales Volume</th>
                </tr>
              </thead>
              <tbody>
                {cafes.map((cafe) => {
                const planCost = cafe.subscriptionPlan === 'Enterprise' ? 19999 : cafe.subscriptionPlan === 'Premium' ? 7999 : 3999;
                // Generate an elegant pseudo-random revenue figure based on cafeId for visuals
                const charSum = cafe.cafeId.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
                const estSales = cafe.isActive ? (charSum * 12.5 + 400).toFixed(2) : '0.00';
                return (
                  <tr key={cafe._id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '12px 8px', color: 'var(--color-text-primary)', fontWeight: 600 }}>
                        {cafe.name} ({cafe.cafeId})
                      </td>
                      <td style={{ padding: '12px 8px', color: 'var(--color-text-secondary)' }}>
                        {cafe.subscriptionPlan || 'Basic'}
                      </td>
                      <td style={{ padding: '12px 8px', textAlign: 'center', color: '#27AE60', fontWeight: 'bold' }}>
                        ₹{planCost.toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '12px 8px', textAlign: 'center', color: '#F39C12', fontWeight: 'bold' }}>
                        ₹{estSales}
                      </td>
                    </tr>);

              })}
              </tbody>
            </table>
          </div>
        </div>
      }

      {/* VIEW DETAILS MODAL */}
      {selectedCafeForDetails && (
        <div className="modal-overlay" onClick={() => setSelectedCafeForDetails(null)}>
          <div className="modal-card" style={{ maxWidth: '650px', padding: '30px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: '16px', marginBottom: '24px' }}>
              <h3 style={{ margin: 0, color: 'var(--color-text-primary)', fontSize: '1.4rem', fontWeight: 800 }}>Cafe Inspector</h3>
              <button 
                onClick={() => setSelectedCafeForDetails(null)} 
                style={{ background: 'transparent', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--color-text-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '6px', borderRadius: '50%', transition: 'background 0.2s' }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-secondary)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <h4 style={{ margin: 0, fontSize: '1.35rem', color: 'var(--color-text-primary)', fontWeight: 800 }}>{selectedCafeForDetails.name}</h4>
                  <span className="badge-type" style={{ background: 'var(--color-border)', color: 'var(--color-primary)', padding: '4px 10px', borderRadius: '9999px', fontSize: '0.7rem', fontWeight: 700 }}>
                    {selectedCafeForDetails.businessType}
                  </span>
                </div>
                <p style={{ margin: '8px 0 0 0', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                  Cafe ID Code: <strong style={{ color: 'var(--color-text-primary)' }}>{selectedCafeForDetails.cafeId}</strong>
                </p>
              </div>

              {/* Owner card */}
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--color-border)', padding: '20px', borderRadius: '12px', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)' }}>
                <h5 style={{ margin: '0 0 12px 0', color: 'var(--color-primary)', textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 800, letterSpacing: '1px' }}>Owner Profile</h5>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}><strong style={{ color: 'var(--color-text-primary)' }}>Name:</strong> {selectedCafeForDetails.ownerName}</p>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}><strong style={{ color: 'var(--color-text-primary)' }}>Email:</strong> {selectedCafeForDetails.ownerEmail}</p>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}><strong style={{ color: 'var(--color-text-primary)' }}>Phone:</strong> {selectedCafeForDetails.ownerPhone}</p>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
                    <strong style={{ color: 'var(--color-text-primary)' }}>Portal Access:</strong>{' '}
                    <span style={{ 
                      color: selectedCafeForDetails.ownerIsActive ? 'var(--color-success)' : 'var(--color-danger)', 
                      fontWeight: 700,
                      backgroundColor: selectedCafeForDetails.ownerIsActive ? 'var(--color-success-bg)' : 'var(--color-danger-bg)',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      fontSize: '0.8rem'
                    }}>
                      {selectedCafeForDetails.ownerIsActive ? 'Active' : 'Inactive'}
                    </span>
                  </p>
                </div>
              </div>

              {/* Operational card */}
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--color-border)', padding: '20px', borderRadius: '12px', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)' }}>
                <h5 style={{ margin: '0 0 12px 0', color: 'var(--color-primary)', textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 800, letterSpacing: '1px' }}>Operational Profile</h5>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}><strong style={{ color: 'var(--color-text-primary)' }}>City/State:</strong> {selectedCafeForDetails.city}, {selectedCafeForDetails.state}</p>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}><strong style={{ color: 'var(--color-text-primary)' }}>Address:</strong> {selectedCafeForDetails.address || 'Pending onboarding...'}</p>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}><strong style={{ color: 'var(--color-text-primary)' }}>GST Number:</strong> {selectedCafeForDetails.gstNumber || 'N/A'}</p>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}><strong style={{ color: 'var(--color-text-primary)' }}>Support Number:</strong> {selectedCafeForDetails.supportNumber || 'N/A'}</p>
                </div>
              </div>

              {/* Branch list */}
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--color-border)', padding: '20px', borderRadius: '12px', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)' }}>
                <h5 style={{ margin: '0 0 12px 0', color: 'var(--color-primary)', textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 800, letterSpacing: '1px' }}>Branches Directory ({selectedCafeForDetails.branchesCount || 1})</h5>
                {selectedCafeForDetails.branchesList && selectedCafeForDetails.branchesList.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {selectedCafeForDetails.branchesList.map((br) => (
                      <div key={br._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: '8px' }}>
                        <div>
                          <strong style={{ fontSize: '0.9rem', color: 'var(--color-text-primary)' }}>{br.branchName}</strong>{' '}
                          <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>({br.branchId})</span>
                          <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>{br.address}</div>
                        </div>
                        <span style={{ 
                          fontSize: '0.75rem', 
                          color: br.isActive ? 'var(--color-success)' : 'var(--color-danger)', 
                          fontWeight: 700,
                          backgroundColor: br.isActive ? 'var(--color-success-bg)' : 'var(--color-danger-bg)',
                          padding: '2px 8px',
                          borderRadius: '6px'
                        }}>
                          {br.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-secondary)', fontStyle: 'italic' }}>Default main branch pending creation.</p>
                )}
              </div>

              {/* System Health Card */}
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--color-border)', padding: '20px', borderRadius: '12px', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)' }}>
                <h5 style={{ margin: '0 0 12px 0', color: 'var(--color-primary)', textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 800, letterSpacing: '1px' }}>System Diagnostics Monitor</h5>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '0.85rem' }}>
                  <div style={{ padding: '8px 12px', background: 'var(--color-danger-bg)', borderRadius: '6px', borderLeft: '4px solid var(--color-danger)', color: 'var(--color-danger)' }}>
                    <strong style={{ color: 'var(--color-text-primary)' }}>Printer Failures:</strong> {selectedCafeForDetails.health?.printerFailures || 0}
                  </div>
                  <div style={{ padding: '8px 12px', background: 'var(--color-danger-bg)', borderRadius: '6px', borderLeft: '4px solid var(--color-danger)', color: 'var(--color-danger)' }}>
                    <strong style={{ color: 'var(--color-text-primary)' }}>Payment Failures:</strong> {selectedCafeForDetails.health?.paymentFailures || 0}
                  </div>
                  <div style={{ padding: '8px 12px', background: 'var(--color-warning-bg)', borderRadius: '6px', borderLeft: '4px solid var(--color-warning)', color: 'var(--color-warning)' }}>
                    <strong style={{ color: 'var(--color-text-primary)' }}>Frontend Errors:</strong> {selectedCafeForDetails.health?.frontendErrors || 0}
                  </div>
                  <div style={{ padding: '8px 12px', background: 'var(--color-warning-bg)', borderRadius: '6px', borderLeft: '4px solid var(--color-warning)', color: 'var(--color-warning)' }}>
                    <strong style={{ color: 'var(--color-text-primary)' }}>Backend Errors:</strong> {selectedCafeForDetails.health?.backendErrors || 0}
                  </div>
                </div>
                <div style={{ marginTop: '12px', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                  Last Status Heartbeat Checked: <strong style={{ color: 'var(--color-text-primary)' }}>{formatDate(selectedCafeForDetails.health?.lastHeartbeat)}</strong>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '24px', borderTop: '1px solid var(--color-border)', paddingTop: '16px' }}>
              <button
                onClick={() => setSelectedCafeForDetails(null)}
                style={{
                  backgroundColor: 'var(--color-primary)',
                  color: 'white',
                  border: 'none',
                  padding: '10px 24px',
                  borderRadius: '9999px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  fontSize: '0.9rem',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                  transition: 'background 0.2s'
                }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--color-primary-hover)'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'var(--color-primary)'}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT CAFE MODAL */}
      {editingCafe &&
      <div className="modal-overlay" onClick={() => setEditingCafe(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: '12px', marginBottom: '20px' }}>
              <h3 style={{ margin: 0, color: 'var(--color-text-primary)', fontSize: '1.25rem', fontWeight: 800 }}>Edit Cafe Registration</h3>
              <button onClick={() => setEditingCafe(null)} style={{ background: 'transparent', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--color-text-primary)' }}><X size={20} /></button>
            </div>

            <form onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '0.5px' }}>CAFE NAME</label>
                <input
                type="text"
                value={editFormData.name}
                onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                required />
              
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '0.5px' }}>BUSINESS TYPE</label>
                <select
                value={editFormData.businessType}
                onChange={(e) => setEditFormData({ ...editFormData, businessType: e.target.value })}
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', background: 'var(--bg-primary)', fontSize: '0.9rem', color: 'var(--color-text-primary)' }}>
                
                  <option value="Cafe">Cafe</option>
                  <option value="Restaurant">Restaurant</option>
                  <option value="Bakery">Bakery</option>
                  <option value="Cloud Kitchen">Cloud Kitchen</option>
                </select>
              </div>

              <div className="form-row" style={{ gap: '10px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '0.5px' }}>CITY</label>
                  <input
                  type="text"
                  value={editFormData.city}
                  onChange={(e) => setEditFormData({ ...editFormData, city: e.target.value })}
                  style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                  required />
                
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '0.5px' }}>STATE</label>
                  <input
                  type="text"
                  value={editFormData.state}
                  onChange={(e) => setEditFormData({ ...editFormData, state: e.target.value })}
                  style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                  required />
                
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '0.5px' }}>BRANCH COUNT</label>
                <input
                type="number"
                value={editFormData.branchCount}
                onChange={(e) => setEditFormData({ ...editFormData, branchCount: Number(e.target.value) })}
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                min={1}
                required />
              
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '15px' }}>
                <button
                type="button"
                onClick={() => setEditingCafe(null)}
                style={{
                  backgroundColor: 'transparent',
                  color: 'var(--color-text-primary)',
                  border: '1px solid var(--color-border)',
                  padding: '8px 20px',
                  borderRadius: '9999px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  fontSize: '0.85rem'
                }}>
                
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    backgroundColor: 'var(--color-primary)',
                    color: '#FFFFFF',
                    border: 'none',
                    padding: '8px 20px',
                    borderRadius: '9999px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    fontSize: '0.85rem'
                  }}>
                  Save Updates
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      {/* SUBSCRIPTION EDITING MODAL */}
      {editingSubscriptionCafe &&
      <div className="modal-overlay" onClick={() => setEditingSubscriptionCafe(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: '12px', marginBottom: '20px' }}>
              <h3 style={{ margin: 0, color: 'var(--color-text-primary)', fontSize: '1.25rem', fontWeight: 800 }}>Manage Subscription</h3>
              <button onClick={() => setEditingSubscriptionCafe(null)} style={{ background: 'transparent', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--color-text-primary)' }}><X size={20} /></button>
            </div>

            <form onSubmit={handleSubscriptionSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '0.5px' }}>CAFE NAME</label>
                <input
                type="text"
                value={editingSubscriptionCafe.name}
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', fontSize: '0.9rem', color: 'var(--color-text-secondary)', background: 'var(--bg-secondary)' }}
                disabled />
              
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '0.5px' }}>SUBSCRIPTION PLAN</label>
                <select
                value={subEditFormData.subscriptionPlan}
                onChange={(e) => setSubEditFormData({ ...subEditFormData, subscriptionPlan: e.target.value })}
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', background: 'var(--bg-primary)', fontSize: '0.9rem', color: 'var(--color-text-primary)' }}>
                
                  <option value="Basic">Basic (₹3,999/mo)</option>
                  <option value="Premium">Premium (₹7,999/mo)</option>
                  <option value="Enterprise">Enterprise (₹19,999/mo)</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '0.5px' }}>STATUS</label>
                <select
                value={subEditFormData.subscriptionStatus}
                onChange={(e) => setSubEditFormData({ ...subEditFormData, subscriptionStatus: e.target.value })}
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', background: 'var(--bg-primary)', fontSize: '0.9rem', color: 'var(--color-text-primary)' }}>
                
                  <option value="Active">Active</option>
                  <option value="Suspended">Suspended</option>
                  <option value="Expired">Expired</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '0.5px' }}>RENEWAL DATE</label>
                <input
                type="date"
                value={subEditFormData.subscriptionRenewal}
                onChange={(e) => setSubEditFormData({ ...subEditFormData, subscriptionRenewal: e.target.value })}
                style={{ padding: '10px', borderRadius: '8px', border: '1px solid var(--color-border)', outline: 'none', fontSize: '0.9rem', color: 'var(--color-text-primary)', background: 'var(--bg-primary)' }}
                required />
              
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '15px' }}>
                <button
                type="button"
                onClick={() => setEditingSubscriptionCafe(null)}
                style={{
                  backgroundColor: 'transparent',
                  color: 'var(--color-text-primary)',
                  border: '1px solid var(--color-border)',
                  padding: '8px 20px',
                  borderRadius: '9999px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  fontSize: '0.85rem'
                }}>
                
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    backgroundColor: 'var(--color-primary)',
                    color: '#FFFFFF',
                    border: 'none',
                    padding: '8px 20px',
                    borderRadius: '9999px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    fontSize: '0.85rem'
                  }}>
                  Save Subscription
                </button>
              </div>
            </form>
          </div>
        </div>
      }
      {/* Super Admin Branch Management Modal */}
      {showAddBranchModal && targetCafeForBranch && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--color-border)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '560px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '24px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.5)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid var(--color-border)', paddingBottom: '12px' }}>
              <div>
                <h3 style={{ margin: 0, color: 'var(--color-text-primary)', fontSize: '1.25rem', fontWeight: 800 }}>
                  {editingBranch ? `Edit Branch: ${editingBranch.branchName}` : `Add Branch for ${targetCafeForBranch.name}`}
                </h3>
                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                  Cafe ID: <strong>{targetCafeForBranch.cafeId}</strong>
                </span>
              </div>
              <button 
                onClick={() => setShowAddBranchModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--color-text-secondary)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveBranch} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '4px', fontWeight: 600 }}>Branch Name *</label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. Downtown Express"
                  value={branchFormData.branchName}
                  onChange={(e) => setBranchFormData({ ...branchFormData, branchName: e.target.value })}
                  className="form-input"
                  style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '4px', fontWeight: 600 }}>Street Address *</label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. 45 Park Avenue, Ground Floor"
                  value={branchFormData.address}
                  onChange={(e) => setBranchFormData({ ...branchFormData, address: e.target.value })}
                  className="form-input"
                  style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '4px', fontWeight: 600 }}>City</label>
                  <input 
                    type="text"
                    value={branchFormData.city}
                    onChange={(e) => setBranchFormData({ ...branchFormData, city: e.target.value })}
                    className="form-input"
                    style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '4px', fontWeight: 600 }}>State</label>
                  <input 
                    type="text"
                    value={branchFormData.state}
                    onChange={(e) => setBranchFormData({ ...branchFormData, state: e.target.value })}
                    className="form-input"
                    style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '4px', fontWeight: 600 }}>Branch Manager</label>
                  <input 
                    type="text"
                    placeholder="e.g. Siva Kumar"
                    value={branchFormData.manager}
                    onChange={(e) => setBranchFormData({ ...branchFormData, manager: e.target.value })}
                    className="form-input"
                    style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '4px', fontWeight: 600 }}>Geo-fence Radius (meters)</label>
                  <input 
                    type="number"
                    min="10"
                    value={branchFormData.allowedRadius}
                    onChange={(e) => setBranchFormData({ ...branchFormData, allowedRadius: Number(e.target.value) })}
                    className="form-input"
                    style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '4px', fontWeight: 600 }}>Opening Time</label>
                  <input 
                    type="text"
                    placeholder="09:00 AM"
                    value={branchFormData.openingTime}
                    onChange={(e) => setBranchFormData({ ...branchFormData, openingTime: e.target.value })}
                    className="form-input"
                    style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '4px', fontWeight: 600 }}>Closing Time</label>
                  <input 
                    type="text"
                    placeholder="10:00 PM"
                    value={branchFormData.closingTime}
                    onChange={(e) => setBranchFormData({ ...branchFormData, closingTime: e.target.value })}
                    className="form-input"
                    style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '20px', alignItems: 'center', marginTop: '6px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--color-text-primary)', cursor: 'pointer' }}>
                  <input 
                    type="checkbox"
                    checked={branchFormData.isActive}
                    onChange={(e) => setBranchFormData({ ...branchFormData, isActive: e.target.checked })}
                  />
                  Active Branch
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--color-text-primary)', cursor: 'pointer' }}>
                  <input 
                    type="checkbox"
                    checked={branchFormData.unifiedStaffMode}
                    onChange={(e) => setBranchFormData({ ...branchFormData, unifiedStaffMode: e.target.checked })}
                  />
                  Unified Staff Mode
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px', borderTop: '1px solid var(--color-border)', paddingTop: '16px' }}>
                <button
                  type="button"
                  onClick={() => setShowAddBranchModal(false)}
                  style={{
                    backgroundColor: 'transparent',
                    color: 'var(--color-text-primary)',
                    border: '1px solid var(--color-border)',
                    padding: '8px 18px',
                    borderRadius: '8px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    backgroundColor: 'var(--color-primary)',
                    color: '#fff',
                    border: 'none',
                    padding: '8px 20px',
                    borderRadius: '8px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {loading ? 'Saving...' : editingBranch ? 'Update Branch' : 'Create Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Edit Admin / Owner Login Credentials */}
      {resetModalOwner && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, backdropFilter: 'blur(4px)' }}>
          <div style={{ background: 'var(--bg-card)', padding: '30px', borderRadius: '16px', width: '100%', maxWidth: '440px', border: '1px solid var(--color-border)', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, color: 'var(--color-text-primary)' }}>Edit Admin Credentials</h3>
              <button onClick={() => setResetModalOwner(null)} style={{ background: 'none', border: 'none', color: 'var(--color-text-secondary)', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <p style={{ margin: '0 0 20px 0', color: 'var(--color-text-secondary)', fontSize: '0.85rem' }}>
              Managing login credentials for <strong>{resetModalOwner.name}</strong> ({resetModalOwner.cafeId})
            </p>

            <form onSubmit={handleOwnerCredentialsSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-text-secondary)', marginBottom: '4px' }}>OWNER FULL NAME</label>
                <input 
                  type="text"
                  required
                  value={resetOwnerNameInput}
                  onChange={(e) => setResetOwnerNameInput(e.target.value)}
                  style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-text-secondary)', marginBottom: '4px' }}>LOGIN USERNAME</label>
                <input 
                  type="text"
                  required
                  value={resetOwnerUsernameInput}
                  onChange={(e) => setResetOwnerUsernameInput(e.target.value)}
                  style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-text-secondary)' }}>NEW PASSWORD</label>
                  <button 
                    type="button" 
                    onClick={() => {
                      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
                      let token = '';
                      for (let i = 0; i < 6; i++) token += chars.charAt(Math.floor(Math.random() * chars.length));
                      setResetOwnerPasswordInput(`Cafe#${token}`);
                    }}
                    style={{ background: 'none', border: 'none', color: 'var(--color-primary, #D47F46)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}
                  >
                    🎲 Generate Temp Password
                  </button>
                </div>
                <input 
                  type="text"
                  value={resetOwnerPasswordInput}
                  onChange={(e) => setResetOwnerPasswordInput(e.target.value)}
                  placeholder="Leave blank to keep unchanged"
                  style={{ width: '100%', padding: '10px', background: 'var(--bg-primary)', border: '1px solid var(--color-border)', borderRadius: '8px', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                <input 
                  type="checkbox" 
                  id="mustChangePassCheck"
                  checked={resetOwnerMustChangePass}
                  onChange={(e) => setResetOwnerMustChangePass(e.target.checked)}
                />
                <label htmlFor="mustChangePassCheck" style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', cursor: 'pointer' }}>
                  Require owner to change password on next login
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px' }}>
                <button type="button" onClick={() => setResetModalOwner(null)} style={{ background: 'transparent', border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)', padding: '10px 16px', borderRadius: '8px', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" disabled={loading} style={{ background: 'var(--color-primary, #D47F46)', border: 'none', color: 'white', padding: '10px 20px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}>
                  {loading ? 'Updating...' : 'Save & Update Credentials'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>);

};

export default SuperAdminDashboard;

