import { colors } from '../theme/colors';

export function timeAgo(ts) {
  if (!ts) return '—';
  const secs = Math.floor((Date.now() - new Date(ts)) / 1000);
  if (secs < 5) return 'just now';
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

export function formatDateTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function scoreColor(score) {
  if (score < 30) return colors.safe;
  if (score < 60) return colors.suspicious;
  return colors.dangerous;
}

export function riskColor(status) {
  const s = (status || '').toLowerCase();
  if (s === 'dangerous') return colors.dangerous;
  if (s === 'suspicious') return colors.suspicious;
  return colors.safe;
}

export function riskBgColor(status) {
  const s = (status || '').toLowerCase();
  if (s === 'dangerous') return colors.dangerousBg;
  if (s === 'suspicious') return colors.suspiciousBg;
  return colors.safeBg;
}

export function riskBorderColor(status) {
  const s = (status || '').toLowerCase();
  if (s === 'dangerous') return colors.dangerousBorder;
  if (s === 'suspicious') return colors.suspiciousBorder;
  return colors.safeBorder;
}
