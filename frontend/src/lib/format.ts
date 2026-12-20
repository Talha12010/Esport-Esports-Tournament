import { format, formatDistanceToNow, parseISO } from 'date-fns';

export function formatCurrency(value?: number | string | null, currency = 'USD'): string {
  const amount = typeof value === 'string' ? Number(value) : value;

  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '—';
  }

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Number(amount));
}

export function formatNumber(value?: number | string | null): string {
  const amount = typeof value === 'string' ? Number(value) : value;

  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '—';
  }

  return new Intl.NumberFormat('en-US').format(Number(amount));
}

export function safeDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = parseISO(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value?: string | null, pattern = 'MMM d, yyyy'): string {
  const date = safeDate(value);
  return date ? format(date, pattern) : '—';
}

export function formatDateTime(value?: string | null): string {
  return formatDate(value, 'MMM d, yyyy · HH:mm');
}

export function timeAgo(value?: string | null): string {
  const date = safeDate(value);
  return date ? formatDistanceToNow(date, { addSuffix: true }) : '—';
}

export function countdown(value?: string | null): string {
  const date = safeDate(value);
  if (!date) return '—';

  const diff = date.getTime() - Date.now();
  if (diff <= 0) return 'Started';

  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function labelize(value?: string | null): string {
  if (!value) return '—';
  return value.replace(/[_-]/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export function initials(name?: string | null): string {
  if (!name) return '?';
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function countryFlag(country?: string | null): string {
  if (!country || country.length !== 2) return '';
  try {
    return String.fromCodePoint(...country.toUpperCase().split('').map((char) => 127397 + char.charCodeAt(0)));
  } catch {
    return '';
  }
}
