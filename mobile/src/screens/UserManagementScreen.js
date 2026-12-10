import React, { useState, useEffect, useCallback, useContext, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Switch,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import API from '../api/client';
import { colors } from '../theme/colors';
import HeaderBar from '../components/HeaderBar';

const ROLE_FILTERS = ['all', 'manager', 'employee', 'admin'];
const STATUS_FILTERS = ['all', 'active', 'inactive'];

export default function UserManagementScreen() {
  const { user, logout } = useContext(AuthContext);
  const role = user?.role || 'employee';
  const isAdmin = role === 'admin';
  const currentUserEmail = (user?.email || '').toLowerCase();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Search & filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Create modal state
  const [addVisible, setAddVisible] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState(isAdmin ? 'manager' : 'employee');
  const [newManagerId, setNewManagerId] = useState('');
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Assign Manager modal state (Admin only)
  const [reassignTarget, setReassignTarget] = useState(null);
  const [selectedManagerId, setSelectedManagerId] = useState('');

  // Reset Password modal state (Admin only)
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetMustChange, setResetMustChange] = useState(true);

  const fetchUsers = useCallback(async (isPull = false) => {
    if (role === 'employee') return;
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const res = await API.get('/users');
      setUsers(res.data.users || []);
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
      } else {
        setError(err.response?.data?.message || 'Failed to load users. Tap to retry.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [logout, role]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const availableManagers = useMemo(
    () => users.filter((u) => u.role === 'manager' && u.isActive),
    [users]
  );

  const teamCountByManager = useMemo(() => {
    const counts = {};
    users.forEach((u) => {
      if (u.role === 'employee' && u.managerId) {
        const mid = typeof u.managerId === 'object' ? u.managerId._id : u.managerId;
        if (mid) counts[mid] = (counts[mid] || 0) + 1;
      }
    });
    return counts;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchSearch =
        !q ||
        u.username?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q);
      const matchRole = roleFilter === 'all' || u.role === roleFilter;
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && u.isActive) ||
        (statusFilter === 'inactive' && !u.isActive);
      return matchSearch && matchRole && matchStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  if (role === 'employee') {
    return (
      <View style={styles.restrictedWrap}>
        <Feather name="lock" size={40} color={colors.dangerous} />
        <Text style={styles.restrictedTitle}>Access Restricted</Text>
        <Text style={styles.restrictedDesc}>
          Employee accounts cannot access user management or administrative controls.
        </Text>
      </View>
    );
  }

  const openCreateModal = () => {
    setModalError('');
    setNewUsername('');
    setNewEmail('');
    setNewPassword('');
    setNewRole(isAdmin ? 'manager' : 'employee');
    setNewManagerId('');
    setAddVisible(true);
  };

  const handleCreateUser = async () => {
    setModalError('');
    setSuccessMsg('');

    if (newUsername.trim().length < 2) {
      setModalError('Username must be at least 2 characters.');
      return;
    }
    if (!newEmail.trim() || !newEmail.includes('@')) {
      setModalError('Please enter a valid email address.');
      return;
    }
    if (newPassword.length < 8) {
      setModalError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        username: newUsername.trim(),
        email: newEmail.trim().toLowerCase(),
        password: newPassword,
        role: isAdmin ? newRole : 'employee',
      };
      if (isAdmin && newRole === 'employee' && newManagerId) {
        payload.managerId = newManagerId;
      }

      const res = await API.post('/users', payload);
      setSuccessMsg(res.data?.message || 'Account created successfully.');
      setAddVisible(false);
      fetchUsers(false);
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
      } else {
        setModalError(err.response?.data?.message || 'Failed to create user.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (target) => {
    setError('');
    setSuccessMsg('');
    const nextActive = !target.isActive;
    try {
      await API.put(`/users/${target._id}`, { isActive: nextActive });
      setUsers((prev) =>
        prev.map((u) => (u._id === target._id ? { ...u, isActive: nextActive } : u))
      );
      setSuccessMsg(
        `${target.username} ${nextActive ? 'activated' : 'deactivated'} successfully.`
      );
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
      } else {
        setError(err.response?.data?.message || 'Failed to update account status.');
      }
    }
  };

  const handleReassignSubmit = async () => {
    if (!reassignTarget) return;
    setModalError('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      await API.put(`/users/${reassignTarget._id}`, {
        managerId: selectedManagerId || null,
      });
      setSuccessMsg(`Manager assignment updated for ${reassignTarget.username}.`);
      setReassignTarget(null);
      fetchUsers(false);
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
      } else {
        setModalError(err.response?.data?.message || 'Failed to assign manager.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async () => {
    if (!resetTarget) return;
    setModalError('');
    setSuccessMsg('');

    if (resetPassword.length < 8) {
      setModalError('Temporary password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await API.put(`/users/${resetTarget._id}`, {
        password: resetPassword,
        mustChangePassword: resetMustChange,
      });
      setSuccessMsg(`Password reset for ${resetTarget.username}.`);
      setResetTarget(null);
      setResetPassword('');
      fetchUsers(false);
    } catch (err) {
      if (err.response?.status === 401) {
        logout();
      } else {
        setModalError(err.response?.data?.message || 'Failed to reset password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const managersCount = users.filter((u) => u.role === 'manager').length;
  const employeesCount = users.filter((u) => u.role === 'employee').length;
  const activeCount = users.filter((u) => u.isActive).length;

  return (
    <View style={styles.container}>
      <HeaderBar
        title={isAdmin ? 'User Directory' : 'Team Members'}
        subtitle={isAdmin ? 'Manage hierarchy & access' : 'Your assigned employees'}
        onRefresh={() => fetchUsers(false)}
        loading={loading}
        user={user}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchUsers(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Summary & Add Button */}
        <View style={styles.topSummaryCard}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryMetric}>
              <Text style={styles.summaryVal}>{users.length}</Text>
              <Text style={styles.summaryLbl}>{isAdmin ? 'Total' : 'Team'}</Text>
            </View>
            {isAdmin && (
              <View style={styles.summaryMetric}>
                <Text style={[styles.summaryVal, { color: '#38bdf8' }]}>{managersCount}</Text>
                <Text style={styles.summaryLbl}>Managers</Text>
              </View>
            )}
            <View style={styles.summaryMetric}>
              <Text style={[styles.summaryVal, { color: colors.primary }]}>{employeesCount}</Text>
              <Text style={styles.summaryLbl}>Employees</Text>
            </View>
            <View style={styles.summaryMetric}>
              <Text style={[styles.summaryVal, { color: colors.safe }]}>{activeCount}</Text>
              <Text style={styles.summaryLbl}>Active</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.addBtn} onPress={openCreateModal} activeOpacity={0.8}>
            <Feather name="user-plus" size={16} color={colors.bg} style={{ marginRight: 8 }} />
            <Text style={styles.addBtnText}>
              {isAdmin ? 'Add Manager / Employee' : 'Add Team Employee'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Feedback Banners */}
        {error ? (
          <TouchableOpacity style={styles.errorBanner} onPress={() => fetchUsers(false)}>
            <Feather name="alert-triangle" size={16} color={colors.dangerous} />
            <Text style={styles.errorText}>{error}</Text>
          </TouchableOpacity>
        ) : null}

        {successMsg ? (
          <View style={styles.successBanner}>
            <Feather name="check-circle" size={16} color={colors.safe} />
            <Text style={styles.successText}>{successMsg}</Text>
          </View>
        ) : null}

        {/* Search */}
        <View style={styles.searchBar}>
          <Feather name="search" size={16} color={colors.textMuted} style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search username or email..."
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Feather name="x" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Role Filter (Admin only) */}
        {isAdmin && (
          <View style={styles.filterRow}>
            {ROLE_FILTERS.map((rf) => (
              <TouchableOpacity
                key={rf}
                style={[styles.filterTab, roleFilter === rf && styles.filterTabActive]}
                onPress={() => setRoleFilter(rf)}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    roleFilter === rf && styles.filterTabTextActive,
                  ]}
                >
                  {rf === 'all' ? 'All Roles' : rf.charAt(0).toUpperCase() + rf.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Status Filter */}
        <View style={styles.filterRow}>
          {STATUS_FILTERS.map((sf) => (
            <TouchableOpacity
              key={sf}
              style={[styles.filterTab, statusFilter === sf && styles.filterTabActive]}
              onPress={() => setStatusFilter(sf)}
            >
              <Text
                style={[
                  styles.filterTabText,
                  statusFilter === sf && styles.filterTabTextActive,
                ]}
              >
                {sf === 'all' ? 'All Status' : sf === 'active' ? 'Active' : 'Inactive'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Users List */}
        {loading && users.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 28 }} />
        ) : filteredUsers.length === 0 ? (
          <View style={styles.emptyState}>
            <Feather name="users" size={32} color={colors.textMuted} />
            <Text style={styles.emptyText}>
              {search || roleFilter !== 'all' || statusFilter !== 'all'
                ? 'No users match the selected filters.'
                : isAdmin
                ? 'No users found in directory.'
                : 'No employees assigned to your team yet.'}
            </Text>
          </View>
        ) : (
          filteredUsers.map((u) => {
            const isSelf = u.email?.toLowerCase() === currentUserEmail;
            const roleColor =
              u.role === 'admin'
                ? colors.primary
                : u.role === 'manager'
                ? '#38bdf8'
                : colors.textSecondary;
            const managerName =
              u.managerId && typeof u.managerId === 'object'
                ? u.managerId.username
                : null;
            const teamSize = teamCountByManager[u._id] || 0;

            return (
              <View key={u._id} style={styles.userCard}>
                <View style={styles.userHeader}>
                  <View style={[styles.avatar, { borderColor: roleColor }]}>
                    <Text style={[styles.avatarText, { color: roleColor }]}>
                      {(u.username || 'U').slice(0, 2).toUpperCase()}
                    </Text>
                  </View>

                  <View style={styles.userMeta}>
                    <View style={styles.nameRow}>
                      <Text style={styles.userName}>{u.username}</Text>
                      {isSelf && (
                        <View style={styles.youBadge}>
                          <Text style={styles.youBadgeText}>YOU</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.userEmail}>{u.email}</Text>
                  </View>

                  <View
                    style={[
                      styles.statusPill,
                      {
                        backgroundColor: u.isActive ? colors.safeBg : colors.dangerousBg,
                        borderColor: u.isActive ? colors.safeBorder : colors.dangerousBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        { color: u.isActive ? colors.safe : colors.dangerous },
                      ]}
                    >
                      {u.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </Text>
                  </View>
                </View>

                <View style={styles.hierarchyRow}>
                  <View style={[styles.roleBadge, { borderColor: roleColor }]}>
                    <Text style={[styles.roleBadgeText, { color: roleColor }]}>
                      {u.role.toUpperCase()}
                    </Text>
                  </View>

                  {isAdmin && u.role === 'employee' && (
                    <Text style={styles.hierarchyText}>
                      Reports to:{' '}
                      <Text style={{ color: managerName ? '#38bdf8' : colors.textMuted, fontWeight: '700' }}>
                        {managerName || 'Unassigned'}
                      </Text>
                    </Text>
                  )}

                  {isAdmin && u.role === 'manager' && (
                    <Text style={styles.hierarchyText}>
                      Team: <Text style={{ color: colors.text, fontWeight: '700' }}>{teamSize}</Text> employee
                      {teamSize === 1 ? '' : 's'}
                    </Text>
                  )}

                  {!isAdmin && u.role === 'employee' && (
                    <Text style={styles.hierarchyText}>Assigned to your team</Text>
                  )}
                </View>

                {!isSelf && (
                  <View style={styles.actionsRow}>
                    {isAdmin && u.role === 'employee' && (
                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => {
                          setModalError('');
                          setReassignTarget(u);
                          setSelectedManagerId(
                            u.managerId
                              ? typeof u.managerId === 'object'
                                ? u.managerId._id
                                : u.managerId
                              : ''
                          );
                        }}
                      >
                        <Feather name="git-branch" size={12} color="#38bdf8" />
                        <Text style={[styles.actionBtnText, { color: '#38bdf8' }]}>
                          Assign Manager
                        </Text>
                      </TouchableOpacity>
                    )}

                    {isAdmin && (
                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => {
                          setModalError('');
                          setResetTarget(u);
                          setResetPassword('');
                          setResetMustChange(true);
                        }}
                      >
                        <Feather name="key" size={12} color={colors.primary} />
                        <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                          Reset Pw
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => handleToggleStatus(u)}
                    >
                      <Feather
                        name={u.isActive ? 'user-x' : 'user-check'}
                        size={12}
                        color={u.isActive ? colors.dangerous : colors.safe}
                      />
                      <Text
                        style={[
                          styles.actionBtnText,
                          { color: u.isActive ? colors.dangerous : colors.safe },
                        ]}
                      >
                        {u.isActive ? 'Deactivate' : 'Activate'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* CREATE USER MODAL */}
      <Modal visible={addVisible} transparent animationType="fade" onRequestClose={() => setAddVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isAdmin ? 'Provision Account' : 'Add Team Employee'}
              </Text>
              <TouchableOpacity onPress={() => setAddVisible(false)}>
                <Feather name="x" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {isAdmin ? (
                <View style={styles.fieldWrap}>
                  <Text style={styles.label}>Account Role</Text>
                  <View style={styles.roleSwitchRow}>
                    <TouchableOpacity
                      style={[
                        styles.roleChoice,
                        newRole === 'manager' && styles.roleChoiceActiveCyan,
                      ]}
                      onPress={() => setNewRole('manager')}
                    >
                      <Text
                        style={[
                          styles.roleChoiceText,
                          newRole === 'manager' && { color: colors.primary },
                        ]}
                      >
                        Manager
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.roleChoice,
                        newRole === 'employee' && styles.roleChoiceActiveBlue,
                      ]}
                      onPress={() => setNewRole('employee')}
                    >
                      <Text
                        style={[
                          styles.roleChoiceText,
                          newRole === 'employee' && { color: '#38bdf8' },
                        ]}
                      >
                        Employee
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={styles.managerNoticeBox}>
                  <Feather name="briefcase" size={14} color="#38bdf8" />
                  <Text style={styles.managerNoticeText}>
                    New employee will be automatically assigned to your team.
                  </Text>
                </View>
              )}

              <View style={styles.fieldWrap}>
                <Text style={styles.label}>Username</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="e.g. jdoe"
                  placeholderTextColor={colors.textMuted}
                  value={newUsername}
                  onChangeText={setNewUsername}
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.fieldWrap}>
                <Text style={styles.label}>Email Address</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="user@example.com"
                  placeholderTextColor={colors.textMuted}
                  value={newEmail}
                  onChangeText={setNewEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>

              <View style={styles.fieldWrap}>
                <Text style={styles.label}>Initial Password (min. 8 chars)</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textMuted}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  autoCapitalize="none"
                />
              </View>

              {isAdmin && newRole === 'employee' && (
                <View style={styles.fieldWrap}>
                  <Text style={styles.label}>Assign to Manager (Optional)</Text>
                  <View style={styles.managerList}>
                    <TouchableOpacity
                      style={[
                        styles.managerOption,
                        newManagerId === '' && styles.managerOptionActive,
                      ]}
                      onPress={() => setNewManagerId('')}
                    >
                      <Text style={styles.managerOptionText}>No Manager (Unassigned)</Text>
                    </TouchableOpacity>
                    {availableManagers.map((m) => (
                      <TouchableOpacity
                        key={m._id}
                        style={[
                          styles.managerOption,
                          newManagerId === m._id && styles.managerOptionActive,
                        ]}
                        onPress={() => setNewManagerId(m._id)}
                      >
                        <Text style={styles.managerOptionText}>
                          {m.username} ({m.email})
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {modalError ? (
                <View style={styles.modalErrorBox}>
                  <Feather name="alert-triangle" size={14} color={colors.dangerous} />
                  <Text style={styles.errorText}>{modalError}</Text>
                </View>
              ) : null}

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setAddVisible(false)}
                  disabled={submitting}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.confirmBtn}
                  onPress={handleCreateUser}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color={colors.bg} />
                  ) : (
                    <Text style={styles.confirmBtnText}>Create Account</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ASSIGN MANAGER MODAL */}
      <Modal
        visible={Boolean(reassignTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setReassignTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Assign Manager · {reassignTarget?.username}
              </Text>
              <TouchableOpacity onPress={() => setReassignTarget(null)}>
                <Feather name="x" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.managerList}>
              <TouchableOpacity
                style={[
                  styles.managerOption,
                  selectedManagerId === '' && styles.managerOptionActive,
                ]}
                onPress={() => setSelectedManagerId('')}
              >
                <Text style={styles.managerOptionText}>No Manager (Unassigned)</Text>
              </TouchableOpacity>
              {availableManagers.map((m) => (
                <TouchableOpacity
                  key={m._id}
                  style={[
                    styles.managerOption,
                    selectedManagerId === m._id && styles.managerOptionActive,
                  ]}
                  onPress={() => setSelectedManagerId(m._id)}
                >
                  <Text style={styles.managerOptionText}>
                    {m.username} ({m.email})
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {modalError ? (
              <View style={styles.modalErrorBox}>
                <Feather name="alert-triangle" size={14} color={colors.dangerous} />
                <Text style={styles.errorText}>{modalError}</Text>
              </View>
            ) : null}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setReassignTarget(null)}
                disabled={submitting}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handleReassignSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.bg} />
                ) : (
                  <Text style={styles.confirmBtnText}>Save Assignment</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* RESET PASSWORD MODAL */}
      <Modal
        visible={Boolean(resetTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setResetTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Reset Password · {resetTarget?.username}
              </Text>
              <TouchableOpacity onPress={() => setResetTarget(null)}>
                <Feather name="x" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.label}>New Temporary Password (min. 8 chars)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="••••••••"
                placeholderTextColor={colors.textMuted}
                value={resetPassword}
                onChangeText={setResetPassword}
                secureTextEntry
                autoCapitalize="none"
              />
            </View>

            <View style={styles.switchControlRow}>
              <Text style={styles.switchLabel}>Require change on next login</Text>
              <Switch
                value={resetMustChange}
                onValueChange={setResetMustChange}
                trackColor={{ false: '#334155', true: colors.primaryGlow }}
                thumbColor={resetMustChange ? colors.primary : '#94a3b8'}
              />
            </View>

            {modalError ? (
              <View style={styles.modalErrorBox}>
                <Feather name="alert-triangle" size={14} color={colors.dangerous} />
                <Text style={styles.errorText}>{modalError}</Text>
              </View>
            ) : null}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setResetTarget(null)}
                disabled={submitting}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handleResetPasswordSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.bg} />
                ) : (
                  <Text style={styles.confirmBtnText}>Reset Password</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scrollContent: { padding: 16, paddingBottom: 32 },
  topSummaryCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
    gap: 14,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-around' },
  summaryMetric: { alignItems: 'center' },
  summaryVal: { fontSize: 20, fontWeight: '800', color: colors.text },
  summaryLbl: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  addBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: { color: colors.bg, fontSize: 14, fontWeight: '800' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerousBg,
    borderWidth: 1,
    borderColor: colors.dangerousBorder,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  errorText: { color: colors.dangerous, fontSize: 12, fontWeight: '600', flex: 1 },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.safeBg,
    borderWidth: 1,
    borderColor: colors.safeBorder,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  successText: { color: colors.safe, fontSize: 12, fontWeight: '600', flex: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 10,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 13 },
  filterRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  filterTab: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
  },
  filterTabActive: {
    backgroundColor: 'rgba(0, 255, 213, 0.12)',
    borderColor: colors.primary,
  },
  filterTabText: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  filterTabTextActive: { color: colors.primary, fontWeight: '700' },
  userCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 10,
  },
  userHeader: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.cardElevated,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: { fontSize: 13, fontWeight: '800' },
  userMeta: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  userName: { fontSize: 15, fontWeight: '700', color: colors.text },
  youBadge: {
    backgroundColor: 'rgba(0,255,213,0.14)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  youBadgeText: { fontSize: 9, fontWeight: '800', color: colors.primary },
  userEmail: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  statusPillText: { fontSize: 10, fontWeight: '800' },
  hierarchyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  roleBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  roleBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  hierarchyText: { fontSize: 12, color: colors.textSecondary },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  actionBtnText: { fontSize: 11, fontWeight: '700' },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 10,
    marginTop: 8,
  },
  emptyText: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  restrictedWrap: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
  },
  restrictedTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  restrictedDesc: { fontSize: 13, color: colors.textSecondary, textAlign: 'center' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 8, 23, 0.85)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: colors.text, flex: 1 },
  fieldWrap: { marginBottom: 12, gap: 6 },
  label: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  modalInput: {
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    color: colors.text,
    fontSize: 14,
  },
  roleSwitchRow: { flexDirection: 'row', gap: 10 },
  roleChoice: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.inputBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleChoiceActiveCyan: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(0, 255, 213, 0.12)',
  },
  roleChoiceActiveBlue: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  roleChoiceText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  managerNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  managerNoticeText: { color: '#38bdf8', fontSize: 12, flex: 1 },
  managerList: { gap: 6, maxHeight: 160 },
  managerOption: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  managerOptionActive: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(0, 255, 213, 0.12)',
  },
  managerOptionText: { fontSize: 12, color: colors.text },
  switchControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  switchLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  modalErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.dangerousBg,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: { color: colors.textSecondary, fontWeight: '700', fontSize: 13 },
  confirmBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: { color: colors.bg, fontWeight: '800', fontSize: 13 },
});
