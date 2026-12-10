import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AuthContext } from '../context/AuthContext';
import { colors } from '../theme/colors';
import HeaderBar from '../components/HeaderBar';

export default function SettingsScreen() {
  const { user, logout, changePassword } = useContext(AuthContext);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwStatus, setPwStatus] = useState(null); // { type: 'success'|'error', msg: '' }

  const handleChangePassword = async () => {
    setPwStatus(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPwStatus({ type: 'error', msg: 'All password fields are required.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwStatus({ type: 'error', msg: 'New passwords do not match.' });
      return;
    }
    if (newPassword.length < 8) {
      setPwStatus({ type: 'error', msg: 'New password must be at least 8 characters.' });
      return;
    }

    setPwLoading(true);
    try {
      const res = await changePassword(currentPassword, newPassword);
      setPwStatus({ type: 'success', msg: res.message || 'Password updated successfully ✅' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const msg =
        err.response?.data?.message || err.message || 'Failed to update password.';
      setPwStatus({ type: 'error', msg });
    } finally {
      setPwLoading(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of CTI Guard?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: logout },
    ]);
  };

  return (
    <View style={styles.container}>
      <HeaderBar
        title="Settings"
        subtitle="Account and security preferences"
        showRefresh={false}
        user={user}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Profile Card */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account Profile</Text>
          <View style={styles.card}>
            <View style={styles.profileRow}>
              <View style={styles.profileAvatar}>
                <Text style={styles.profileAvatarText}>
                  {user?.username ? user.username.slice(0, 2).toUpperCase() : 'CT'}
                </Text>
              </View>
              <View style={styles.profileInfo}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.profileUsername}>{user?.username || 'User'}</Text>
                  <View style={{
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    borderRadius: 4,
                    backgroundColor: user?.role === 'admin' ? 'rgba(0,255,213,0.15)' : user?.role === 'manager' ? 'rgba(56,189,248,0.15)' : 'rgba(148,163,184,0.15)',
                    borderWidth: 1,
                    borderColor: user?.role === 'admin' ? 'rgba(0,255,213,0.3)' : user?.role === 'manager' ? 'rgba(56,189,248,0.3)' : 'rgba(148,163,184,0.3)',
                  }}>
                    <Text style={{
                      fontSize: 10,
                      fontWeight: '800',
                      color: user?.role === 'admin' ? colors.primary : user?.role === 'manager' ? '#38bdf8' : '#94a3b8',
                      textTransform: 'uppercase',
                      letterSpacing: 0.5,
                    }}>
                      {user?.role || 'employee'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.profileEmail}>{user?.email || '—'}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Change Password */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Change Password</Text>
          <View style={styles.card}>
            <View style={styles.fieldWrap}>
              <Text style={styles.label}>Current Password</Text>
              <View style={styles.inputWrap}>
                <Feather name="lock" size={16} color={colors.textMuted} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textMuted}
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  secureTextEntry
                />
              </View>
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.label}>New Password</Text>
              <View style={styles.inputWrap}>
                <Feather name="lock" size={16} color={colors.textMuted} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Min. 8 characters"
                  placeholderTextColor={colors.textMuted}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                />
              </View>
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.label}>Confirm New Password</Text>
              <View style={styles.inputWrap}>
                <Feather name="lock" size={16} color={colors.textMuted} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textMuted}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                />
              </View>
            </View>

            {pwStatus && (
              <View
                style={[
                  styles.statusBox,
                  pwStatus.type === 'success' ? styles.statusSuccess : styles.statusError,
                ]}
              >
                <Feather
                  name={pwStatus.type === 'success' ? 'check-circle' : 'alert-triangle'}
                  size={16}
                  color={pwStatus.type === 'success' ? colors.safe : colors.dangerous}
                />
                <Text
                  style={[
                    styles.statusText,
                    { color: pwStatus.type === 'success' ? colors.safe : colors.dangerous },
                  ]}
                >
                  {pwStatus.msg}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={handleChangePassword}
              disabled={pwLoading}
              activeOpacity={0.8}
            >
              {pwLoading ? (
                <ActivityIndicator color={colors.bg} />
              ) : (
                <>
                  <Feather name="save" size={16} color={colors.bg} style={{ marginRight: 6 }} />
                  <Text style={styles.saveBtnText}>Update Password</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Security Parameters Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Security Architecture</Text>
          <View style={styles.card}>
            <View style={styles.infoRow}>
              <Feather name="clock" size={16} color={colors.primary} />
              <View style={styles.infoContent}>
                <Text style={styles.infoLabel}>Session Duration</Text>
                <Text style={styles.infoValue}>24 hours (JWT Token)</Text>
              </View>
            </View>

            <View style={styles.infoRow}>
              <Feather name="shield" size={16} color={colors.safe} />
              <View style={styles.infoContent}>
                <Text style={styles.infoLabel}>Password Protection</Text>
                <Text style={styles.infoValue}>bcrypt (10 salt rounds)</Text>
              </View>
            </View>

            <View style={styles.infoRow}>
              <Feather name="alert-circle" size={16} color={colors.suspicious} />
              <View style={styles.infoContent}>
                <Text style={styles.infoLabel}>Rate Limiter</Text>
                <Text style={styles.infoValue}>10 attempts / 15 min per IP</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Danger Zone */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.dangerous }]}>Session</Text>
          <View style={[styles.card, { borderColor: colors.dangerousBorder }]}>
            <Text style={styles.dangerLabel}>Sign Out</Text>
            <Text style={styles.dangerSub}>
              End active session on this device. You will need your credentials to log in again.
            </Text>
            <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout} activeOpacity={0.8}>
              <Feather name="log-out" size={16} color="#ffffff" style={{ marginRight: 8 }} />
              <Text style={styles.logoutBtnText}>Sign Out of CTI Guard</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 14,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  profileAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.cardElevated,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  profileAvatarText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '800',
  },
  profileInfo: {
    flex: 1,
  },
  profileUsername: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  profileEmail: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  fieldWrap: {
    gap: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.inputBg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    paddingHorizontal: 12,
    height: 44,
  },
  fieldIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    gap: 8,
  },
  statusSuccess: {
    backgroundColor: colors.safeBg,
  },
  statusError: {
    backgroundColor: colors.dangerousBg,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveBtnText: {
    color: colors.bg,
    fontSize: 14,
    fontWeight: '800',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  infoContent: {
    marginLeft: 12,
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    color: colors.textMuted,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    marginTop: 1,
  },
  dangerLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  dangerSub: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  logoutBtn: {
    backgroundColor: colors.dangerous,
    borderRadius: 10,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  logoutBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
