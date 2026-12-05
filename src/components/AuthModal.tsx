import { useState } from 'react';
import { X } from 'lucide-react';
import type { UserProfile } from '../game/types';

type AuthMode = 'login' | 'register' | 'reset';

type AuthModalProps = {
  open: boolean;
  profile: UserProfile;
  onClose: () => void;
  onAuthSuccess: (token: string, profile: UserProfile) => void;
  onLogout: () => void;
};

export function AuthModal({ open, profile, onClose, onAuthSuccess, onLogout }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [localResetNotice, setLocalResetNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const clearFeedback = () => {
    setError(null);
    setSuccess(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!identifier.trim() || !password) {
      setError('Preenche o nome de jogador/email e a palavra-passe.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao iniciar sessão.');
      } else {
        onAuthSuccess(data.token, data.profile);
        setPassword('');
        onClose();
      }
    } catch {
      setError('Não foi possível contactar o servidor de contas.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!username.trim() || !email.trim() || !password) {
      setError('Todos os campos são obrigatórios.');
      return;
    }
    if (password.length < 6) {
      setError('A palavra-passe deve ter pelo menos 6 caracteres.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao criar conta.');
      } else {
        onAuthSuccess(data.token, data.profile);
        setPassword('');
        onClose();
      }
    } catch {
      setError('Não foi possível contactar o servidor de contas.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!email.trim()) {
      setError('Indica o email associado à conta.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao pedir recuperação.');
      } else {
        setResetRequested(true);
        setLocalResetNotice(`${data.localDevNotice} Código: ${data.localCode}`);
        setSuccess('Código gerado. Insere-o abaixo para definir a nova palavra-passe.');
      }
    } catch {
      setError('Erro de ligação ao servidor.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!resetCode.trim() || newPassword.length < 6) {
      setError('Indica o código de 6 dígitos e uma nova palavra-passe (mín. 6 caracteres).');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code: resetCode.trim(), newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Não foi possível atualizar a palavra-passe.');
      } else {
        setSuccess('Palavra-passe atualizada! Já podes iniciar sessão.');
        setResetRequested(false);
        setLocalResetNotice(null);
        setResetCode('');
        setNewPassword('');
        setMode('login');
      }
    } catch {
      setError('Erro de ligação ao servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040a14]/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md bg-[#0d192b] border border-white/15 rounded-lg p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 id="auth-modal-title" className="font-display text-2xl font-extrabold tracking-wide text-white uppercase">
            {profile.isGuest ? 'Conta FORTDAY' : 'Perfil da Conta'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de conta"
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!profile.isGuest ? (
          <div className="space-y-4">
            <div className="p-4 rounded bg-[#14243d] border border-white/10 space-y-1">
              <div className="text-lg font-bold text-white">{profile.username}</div>
              <div className="text-xs text-slate-300 font-mono-num">
                ID: {profile.playerCode} · Nível {profile.level} · {profile.xp} XP
              </div>
              {profile.email && <div className="text-xs text-slate-400">{profile.email}</div>}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              O teu progresso, cosméticos, missões, amigos e histórico de partidas são guardados no servidor local com palavra-passe encriptada (scrypt).
            </p>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={onLogout}
                className="flex-1 py-2.5 px-4 rounded bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition-colors"
              >
                Terminar Sessão
              </button>
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-4 rounded bg-white/10 hover:bg-white/15 text-slate-100 text-sm font-semibold transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1 p-1 rounded bg-[#08101e] mb-5">
              {([
                ['login', 'Entrar'],
                ['register', 'Registar'],
                ['reset', 'Recuperar'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => { setMode(key); clearFeedback(); }}
                  className={`py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                    mode === key ? 'bg-[#f5b800] text-[#091426]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {error && (
              <div className="mb-4 p-3 rounded bg-red-950/80 border border-red-500/40 text-red-200 text-xs" role="alert">
                {error}
              </div>
            )}
            {success && (
              <div className="mb-4 p-3 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-200 text-xs">
                {success}
              </div>
            )}
            {localResetNotice && (
              <div className="mb-4 p-3 rounded bg-amber-950/80 border border-amber-400/40 text-amber-100 text-xs font-mono-num">
                {localResetNotice}
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-3.5" noValidate>
                <div>
                  <label htmlFor="auth-id" className="block text-xs font-medium text-slate-300 mb-1">
                    Nome de jogador ou Email
                  </label>
                  <input
                    id="auth-id"
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Ex: AuroraPlayer"
                    className="w-full px-3 py-2.5 rounded bg-[#08101e] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#f5b800]"
                    autoComplete="username"
                  />
                </div>
                <div>
                  <label htmlFor="auth-pw" className="block text-xs font-medium text-slate-300 mb-1">
                    Palavra-passe
                  </label>
                  <input
                    id="auth-pw"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3 py-2.5 rounded bg-[#08101e] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#f5b800]"
                    autoComplete="current-password"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded bg-[#f5b800] hover:bg-[#ffc926] text-[#091426] font-display text-lg font-extrabold tracking-wide uppercase transition-colors disabled:opacity-60"
                >
                  {loading ? 'A entrar...' : 'Iniciar Sessão'}
                </button>
              </form>
            )}

            {mode === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5" noValidate>
                <div>
                  <label htmlFor="reg-user" className="block text-xs font-medium text-slate-300 mb-1">
                    Nome de jogador único
                  </label>
                  <input
                    id="reg-user"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="3-18 caracteres (letras, números, _ . -)"
                    className="w-full px-3 py-2.5 rounded bg-[#08101e] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#f5b800]"
                    autoComplete="username"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-medium text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="jogador@exemplo.com"
                    className="w-full px-3 py-2.5 rounded bg-[#08101e] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#f5b800]"
                    autoComplete="email"
                  />
                </div>
                <div>
                  <label htmlFor="reg-pw" className="block text-xs font-medium text-slate-300 mb-1">
                    Palavra-passe (mín. 6 caracteres)
                  </label>
                  <input
                    id="reg-pw"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3 py-2.5 rounded bg-[#08101e] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#f5b800]"
                    autoComplete="new-password"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded bg-[#f5b800] hover:bg-[#ffc926] text-[#091426] font-display text-lg font-extrabold tracking-wide uppercase transition-colors disabled:opacity-60"
                >
                  {loading ? 'A criar conta...' : 'Criar Conta'}
                </button>
                <p className="text-[11px] text-slate-400">
                  Ganha exatamente +5 FORT COINS (FC) por cada Victory Royale verificada e guarda XP, Ranked, clãs, mapas e cosméticos no servidor.
                </p>
              </form>
            )}

            {mode === 'reset' && (
              <form
                onSubmit={resetRequested ? handleResetConfirm : handleResetRequest}
                className="space-y-3.5"
                noValidate
              >
                <div>
                  <label htmlFor="rst-email" className="block text-xs font-medium text-slate-300 mb-1">
                    Email da conta
                  </label>
                  <input
                    id="rst-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="jogador@exemplo.com"
                    className="w-full px-3 py-2.5 rounded bg-[#08101e] border border-white/15 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#f5b800]"
                  />
                </div>
                {resetRequested && (
                  <>
                    <div>
                      <label htmlFor="rst-code" className="block text-xs font-medium text-slate-300 mb-1">
                        Código de 6 dígitos
                      </label>
                      <input
                        id="rst-code"
                        type="text"
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        placeholder="123456"
                        className="w-full px-3 py-2.5 rounded bg-[#08101e] border border-white/15 text-sm text-white font-mono-num focus:outline-none focus:border-[#f5b800]"
                      />
                    </div>
                    <div>
                      <label htmlFor="rst-pw" className="block text-xs font-medium text-slate-300 mb-1">
                        Nova palavra-passe
                      </label>
                      <input
                        id="rst-pw"
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="••••••"
                        className="w-full px-3 py-2.5 rounded bg-[#08101e] border border-white/15 text-sm text-white focus:outline-none focus:border-[#f5b800]"
                      />
                    </div>
                  </>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded bg-[#38bdf8] hover:bg-[#5ecbff] text-[#071324] font-display text-lg font-extrabold tracking-wide uppercase transition-colors disabled:opacity-60"
                >
                  {loading
                    ? 'A processar...'
                    : resetRequested
                      ? 'Confirmar Nova Palavra-passe'
                      : 'Gerar Código de Recuperação'}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
