export function getDelta(logs, filterFn, daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const dateStr = d.toDateString();
  return logs.filter(l => filterFn(l) && new Date(l.timestamp).toDateString() === dateStr).length;
}

export function buildDays(logs) {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const dateStr = d.toDateString();
    const dayLogs = logs.filter(l => new Date(l.timestamp).toDateString() === dateStr);
    days.push({
      date: label,
      day: d.toLocaleDateString('en-US', { weekday: 'narrow' }),
      Safe: dayLogs.filter(l => l.riskStatus === 'Safe').length,
      Suspicious: dayLogs.filter(l => l.riskStatus === 'Suspicious').length,
      Dangerous: dayLogs.filter(l => l.riskStatus === 'Dangerous').length,
      total: dayLogs.length,
    });
  }
  return days;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegisterForm({ username, email, password, confirmPassword }) {
  const errors = {};
  if (!username || username.trim().length < 2 || username.trim().length > 50) {
    errors.username = 'Username must be 2–50 characters';
  }
  if (!email || !EMAIL_RE.test(email)) {
    errors.email = 'Enter a valid email address';
  }
  if (!password || password.length < 8) {
    errors.password = 'Password must be at least 8 characters';
  }
  if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match';
  }
  return errors;
}
