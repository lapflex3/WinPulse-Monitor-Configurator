import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import type { SuperuserAuthState } from '../core/types';

interface SuperuserModalProps {
  authState: SuperuserAuthState;
  onClose: () => void;
  onAuthenticated: (username: string, token: string) => void;
}

export function SuperuserModal({
  authState,
  onClose,
  onAuthenticated,
}: SuperuserModalProps) {
  const isSetupMode = !authState.claimed && !authState.envConfigured;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Enter both Administrator ID and password.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isSetupMode ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        username?: string;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.token || !data.username) {
        setError(data.error || 'Authentication failed.');
      } else {
        setPassword('');
        onAuthenticated(data.username, data.token);
      }
    } catch {
      setError('Network error contacting authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="superuser-modal-title"
    >
      <div className="solid-surface rounded-xl border border-[var(--wp-border-strong)] shadow-2xl max-w-md w-full p-6">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[var(--wp-surface-active)] text-[var(--wp-accent)] flex items-center justify-center shrink-0">
              {isSetupMode ? <ShieldCheck className="w-5 h-5" aria-hidden="true" /> : <Lock className="w-5 h-5" aria-hidden="true" />}
            </div>
            <div>
              <h2 id="superuser-modal-title" className="font-display font-semibold text-base text-[var(--wp-ink)]">
                {isSetupMode ? 'First-Run Superuser Setup' : 'Superuser Administrator Sign-In'}
              </h2>
              <p className="text-xs text-[var(--wp-ink-muted)] mt-0.5">
                {isSetupMode
                  ? 'Claim your administrator ID and password (hashed on the server).'
                  : 'Verify credentials to unlock elevated WinPulse controls.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close administrator modal"
            onClick={onClose}
            className="p-1 rounded hover:bg-[var(--wp-surface-hover)] text-[var(--wp-ink-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="admin-id" className="block text-xs font-medium text-[var(--wp-ink)] mb-1.5">
              Administrator ID
            </label>
            <input
              id="admin-id"
              type="text"
              autoComplete="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter administrator ID"
              className="w-full h-10 px-3 text-sm rounded-md bg-[var(--wp-surface-alt)] border border-[var(--wp-border-strong)] text-[var(--wp-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--wp-accent)]"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs font-medium text-[var(--wp-ink)] mb-1.5">
              Password (hidden)
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full h-10 pl-3 pr-10 text-sm rounded-md bg-[var(--wp-surface-alt)] border border-[var(--wp-border-strong)] text-[var(--wp-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--wp-accent)]"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--wp-ink-subtle)] hover:text-[var(--wp-ink)] cursor-pointer p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="text-xs text-[var(--wp-alert)] border border-[var(--wp-alert)]/40 rounded-md px-3 py-2 bg-[var(--wp-surface-alt)]">
              {error}
            </div>
          )}

          <div className="text-[11px] text-[var(--wp-ink-subtle)] leading-relaxed">
            {isSetupMode
              ? 'Credentials are hashed with scrypt on the server and never hardcoded or stored in browser storage. Set ADMIN_USERNAME / ADMIN_PASSWORD in Settings > Secrets for persistent deployment.'
              : 'Session bearer tokens stay in memory only and expire after 4 hours. OS Tamper-Protected Windows Security processes remain safeguarded.'}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium rounded-md bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] hover:bg-[var(--wp-accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Verifying...' : isSetupMode ? 'Claim & Sign In' : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
