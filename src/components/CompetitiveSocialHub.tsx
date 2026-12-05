import { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CloudRain,
  Copy,
  Crown,
  Flag,
  LogOut,
  Medal,
  MessageSquare,
  Play,
  Plus,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Tv,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  GAME_MODES,
  GAME_MODE_BY_ID,
  LIVE_EVENTS,
  LOBBY_BACKGROUNDS,
  RANK_DIVISIONS,
  TV_ARTICLES,
} from '../game/catalog';
import type {
  ClanInfo,
  GameModeId,
  LeaderboardEntry,
  LiveEventDef,
  LobbyBgDef,
  TournamentInfo,
  UserProfile,
  WeatherType,
} from '../game/types';

// ============================================================================
// COMPETITIVE PANEL (Ranked, Leaderboard, Tournaments, Hall of Fame, Medals)
// ============================================================================
type CompeteProps = {
  profile: UserProfile;
  authToken: string | null;
  onNotify: (msg: string) => void;
  onOpenAuth: () => void;
  onPlayRanked: (modeId: GameModeId) => void;
};

export function CompetePanel({
  profile,
  authToken,
  onNotify,
  onOpenAuth,
  onPlayRanked,
}: CompeteProps) {
  const [sub, setSub] = useState<'ranked' | 'leaderboard' | 'tournaments' | 'medals'>('ranked');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [scopeNote, setScopeNote] = useState('');
  const [tournaments, setTournaments] = useState<TournamentInfo[]>([]);
  const [newName, setNewName] = useState('');
  const [newMode, setNewMode] = useState<GameModeId>('arena');
  const [newPrivate, setNewPrivate] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [lbRes, tRes] = await Promise.all([
        fetch('/api/competitive/leaderboard'),
        fetch('/api/tournaments'),
      ]);
      if (lbRes.ok) {
        const d = await lbRes.json();
        setEntries(Array.isArray(d.entries) ? d.entries : []);
        setScopeNote(d.scopeNote || '');
      }
      if (tRes.ok) {
        const d = await tRes.json();
        setTournaments(Array.isArray(d.tournaments) ? d.tournaments : []);
      }
    } catch {
      // keep silent
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const divIdx = Math.max(
    0,
    RANK_DIVISIONS.findIndex((d) => d.name === profile.rankDivision),
  );
  const currDiv = RANK_DIVISIONS[divIdx];
  const nextDiv = RANK_DIVISIONS[divIdx + 1];
  const progressPct = nextDiv
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(((profile.rankPoints - currDiv.minRp) / (nextDiv.minRp - currDiv.minRp)) * 100),
        ),
      )
    : 100;

  const createTournament = async () => {
    setErrMsg(null);
    if (profile.isGuest || !authToken) { onOpenAuth(); return; }
    try {
      const res = await fetch('/api/tournaments/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ name: newName.trim(), modeId: newMode, isPrivate: newPrivate }),
      });
      const d = await res.json();
      if (!res.ok) { setErrMsg(d.error || 'Erro ao criar torneio.'); return; }
      setTournaments(d.tournaments ?? []);
      setNewName('');
      onNotify(d.tournament?.code ? `Torneio criado! Código: ${d.tournament.code}` : 'Torneio aberto criado!');
    } catch {
      setErrMsg('Falha de ligação.');
    }
  };

  const joinTournament = async (tournamentId?: string, code?: string) => {
    setErrMsg(null);
    if (profile.isGuest || !authToken) { onOpenAuth(); return; }
    try {
      const res = await fetch('/api/tournaments/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ tournamentId, code }),
      });
      const d = await res.json();
      if (!res.ok) { setErrMsg(d.error || 'Não foi possível inscrever.'); return; }
      setTournaments(d.tournaments ?? []);
      setJoinCode('');
      onNotify('Inscrição confirmada no torneio!');
    } catch {
      setErrMsg('Falha de ligação.');
    }
  };

  const podium = entries.slice(0, 3);
  const medalList = Object.entries(profile.medals).sort((a, b) => b[1] - a[1]);

  return (
    <div className="flex h-full w-full items-stretch justify-center p-3 sm:p-5">
      <div className="hud-panel flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/18 bg-[#081223]/95">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Trophy className="h-6 w-6 text-orange-400" />
            <div>
              <h2 className="font-display text-2xl font-black tracking-wide text-white uppercase leading-none">
                Hub Competitivo & Ranked
              </h2>
              <p className="text-[11px] text-slate-300">
                7 Divisões (Bronze → Champion) · Torneios automáticos e privados · Hall of Fame real
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ranked', 'Ranked'],
                ['leaderboard', 'Classificação'],
                ['tournaments', 'Torneios'],
                ['medals', 'Medalhas & Títulos'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSub(id);
                  if (id === 'leaderboard' || id === 'tournaments') void loadData();
                }}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-extrabold uppercase ${
                  sub === id ? 'bg-orange-400 text-[#081223]' : 'bg-white/8 text-slate-200 hover:bg-white/15'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 fortday-scroll">
          {sub === 'ranked' && (
            <div className="space-y-5">
              {/* Current Division Card */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/15 bg-[#0e1f3a] p-5">
                <div className="flex items-center gap-4">
                  <div
                    className="flex h-16 w-16 items-center justify-center rounded-xl border-2"
                    style={{
                      backgroundColor: currDiv.badgeBg,
                      borderColor: currDiv.color,
                      color: currDiv.color,
                    }}
                  >
                    <Crown className="h-8 w-8" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold tracking-widest text-slate-400 uppercase">
                      Divisão Atual
                    </div>
                    <div
                      className="font-display text-4xl font-black uppercase leading-none"
                      style={{ color: currDiv.color }}
                    >
                      {currDiv.name}
                    </div>
                    <div className="mt-1 font-mono-num text-xs text-slate-300">
                      <strong className="text-white">{profile.rankPoints} RP</strong> · Pico:{' '}
                      <span className="text-[#f5b800]">{profile.peakRankPoints} RP</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onPlayRanked('arena')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f5b800] px-4 py-2.5 font-display text-lg font-black text-[#081223] uppercase hover:bg-[#ffca28]"
                  >
                    <Play className="h-4 w-4 fill-current" /> Jogar Arena
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayRanked('zone_wars')}
                    className="cursor-pointer rounded-lg border border-purple-400/50 bg-purple-500/20 px-3.5 py-2 text-xs font-extrabold text-purple-200 uppercase hover:bg-purple-500/30"
                  >
                    Zone Wars
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayRanked('build_1v1')}
                    className="cursor-pointer rounded-lg border border-amber-400/50 bg-amber-500/20 px-3.5 py-2 text-xs font-extrabold text-amber-200 uppercase hover:bg-amber-500/30"
                  >
                    1v1 Build
                  </button>
                </div>
              </div>

              {/* Division Ladder */}
              <div className="rounded-xl border border-white/12 bg-[#0c1a30] p-4">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200">
                    {nextDiv
                      ? `Progresso para ${nextDiv.name} (${nextDiv.minRp} RP)`
                      : 'Divisão máxima atingida — Champion!'}
                  </span>
                  <span className="font-mono-num font-black text-[#f5b800]">{progressPct}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full transition-all"
                    style={{ width: `${progressPct}%`, backgroundColor: currDiv.color }}
                  />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-7">
                  {RANK_DIVISIONS.map((d) => {
                    const active = d.name === profile.rankDivision;
                    return (
                      <div
                        key={d.name}
                        className={`rounded-lg border p-2 text-center ${
                          active ? 'ring-2 ring-[#f5b800]' : 'opacity-80'
                        }`}
                        style={{ backgroundColor: d.badgeBg, borderColor: d.color }}
                      >
                        <div className="text-xs font-black uppercase" style={{ color: d.color }}>
                          {d.name}
                        </div>
                        <div className="font-mono-num text-[10px] text-slate-200">{d.minRp}+ RP</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Hall of Fame Top 3 Podium */}
              <div>
                <h3 className="mb-2.5 font-display text-xl font-black tracking-wide text-white uppercase">
                  Hall of Fame · Top 3 do Servidor
                </h3>
                {podium.length === 0 ? (
                  <p className="rounded-xl border border-white/10 bg-white/5 p-4 text-xs text-slate-300">
                    Cria conta e joga a primeira partida para inaugurar o pódio real do servidor!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {podium.map((e, i) => (
                      <div
                        key={e.playerCode}
                        className={`rounded-xl border p-4 ${
                          i === 0
                            ? 'border-[#f5b800] bg-[#2a2109]/80'
                            : i === 1
                              ? 'border-slate-300/60 bg-slate-800/60'
                              : 'border-amber-700/70 bg-amber-950/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display text-2xl font-black text-white">#{e.rank}</span>
                          <span className="font-mono-num text-xs font-black text-[#f5b800]">
                            {e.rankPoints} RP
                          </span>
                        </div>
                        <div className="mt-1 text-base font-extrabold text-white">
                          {e.clanTag ? `[${e.clanTag}] ` : ''}
                          {e.username}
                        </div>
                        <div className="text-[11px] text-slate-300">
                          {e.division} · {e.wins} vitórias · {e.eliminations} elims
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {sub === 'leaderboard' && (
            <div className="space-y-3">
              {scopeNote && (
                <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                  {scopeNote}
                </div>
              )}
              <div className="overflow-x-auto rounded-xl border border-white/12 bg-[#0c1a30]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-[#091426] text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-4 py-2.5">Jogador</th>
                      <th className="px-4 py-2.5">Divisão</th>
                      <th className="px-4 py-2.5 text-right">RP</th>
                      <th className="px-4 py-2.5 text-right">Vitórias</th>
                      <th className="px-4 py-2.5 text-right">Elims</th>
                      <th className="px-4 py-2.5 text-right">Nív.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {entries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                          Ainda sem contas registadas na classificação.
                        </td>
                      </tr>
                    ) : (
                      entries.map((e) => (
                        <tr
                          key={e.playerCode}
                          className={
                            e.playerCode === profile.playerCode ? 'bg-[#f5b800]/12' : 'hover:bg-white/5'
                          }
                        >
                          <td className="px-4 py-2.5 font-mono-num font-black text-white">#{e.rank}</td>
                          <td className="px-4 py-2.5">
                            <span className="font-bold text-white">
                              {e.clanTag ? `[${e.clanTag}] ` : ''}
                              {e.username}
                            </span>
                            <span className="ml-2 font-mono-num text-[10px] text-slate-400">
                              {e.playerCode}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-bold text-sky-300">{e.division}</td>
                          <td className="px-4 py-2.5 text-right font-mono-num font-black text-[#f5b800]">
                            {e.rankPoints}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-emerald-300">
                            {e.wins}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-slate-200">
                            {e.eliminations}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-slate-300">
                            {e.level}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {sub === 'tournaments' && (
            <div className="space-y-4">
              {errMsg && (
                <div className="rounded-lg border border-rose-400/50 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {errMsg}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {/* Create Tournament */}
                <div className="rounded-xl border border-white/12 bg-[#0c1a30] p-4">
                  <div className="mb-2 text-xs font-extrabold tracking-wider text-orange-300 uppercase">
                    Criar Torneio (Aberto ou Privado)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      maxLength={42}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Nome (ex: Taça Aurora Solo)"
                      className="min-w-[180px] flex-1 rounded border border-white/15 bg-[#081223] px-2.5 py-1.5 text-xs text-white"
                    />
                    <select
                      value={newMode}
                      onChange={(e) => setNewMode(e.target.value as GameModeId)}
                      className="rounded border border-white/15 bg-[#081223] px-2 py-1.5 text-xs text-white"
                    >
                      {GAME_MODES.filter((m) => m.fcEligible).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.shortName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                      <input
                        type="checkbox"
                        checked={newPrivate}
                        onChange={(e) => setNewPrivate(e.target.checked)}
                        className="accent-orange-400"
                      />
                      Torneio privado (com código)
                    </label>
                    <button
                      type="button"
                      onClick={createTournament}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-orange-400 px-3 py-1.5 text-xs font-black text-[#081223] uppercase"
                    >
                      <Plus className="h-3.5 w-3.5" /> Criar
                    </button>
                  </div>
                </div>

                {/* Join by Code */}
                <div className="rounded-xl border border-white/12 bg-[#0c1a30] p-4">
                  <div className="mb-2 text-xs font-extrabold tracking-wider text-sky-300 uppercase">
                    Entrar por Código Privado
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={12}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="CUP-A1B2"
                      className="flex-1 rounded border border-white/15 bg-[#081223] px-2.5 py-1.5 font-mono-num text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => joinTournament(undefined, joinCode)}
                      className="cursor-pointer rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-black text-[#081223] uppercase"
                    >
                      Entrar
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">
                    Ao jogar partidas do modo do torneio inscrito, os teus pontos sobem automaticamente.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {tournaments.map((t) => {
                  const enrolled = t.participants.some((p) => p.playerCode === profile.playerCode);
                  const modeDef = GAME_MODE_BY_ID[t.modeId];
                  return (
                    <div
                      key={t.id}
                      className="flex flex-col rounded-xl border border-white/14 bg-[#0d1d35] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-orange-300 uppercase">
                            {modeDef?.shortName ?? t.modeId} · {t.isPrivate ? 'Privado' : 'Aberto'}
                          </span>
                          <h4 className="mt-1 font-display text-xl font-black text-white uppercase">
                            {t.name}
                          </h4>
                          <div className="text-[11px] text-slate-400">
                            Criado por {t.createdBy} · {t.participants.length} inscritos
                            {t.code && enrolled ? ` · Código: ${t.code}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            enrolled
                              ? onPlayRanked(t.modeId)
                              : void joinTournament(t.id, t.code)
                          }
                          className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-black uppercase ${
                            enrolled
                              ? 'bg-[#f5b800] text-[#081223]'
                              : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 hover:bg-emerald-500/35'
                          }`}
                        >
                          {enrolled ? 'Jogar' : 'Inscrever'}
                        </button>
                      </div>
                      <div className="mt-2 text-[11px] text-amber-300">{t.prizeLabel}</div>
                      {t.participants.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/10 pt-2 text-[10px]">
                          {[...t.participants]
                            .sort((a, b) => b.score - a.score)
                            .slice(0, 4)
                            .map((p, idx) => (
                              <span
                                key={p.playerCode}
                                className="rounded bg-white/8 px-2 py-0.5 font-mono-num text-slate-200"
                              >
                                #{idx + 1} {p.username}: {p.score}pts
                              </span>
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {sub === 'medals' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-white/12 bg-[#0c1a30] p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-extrabold text-[#f5b800] uppercase">
                  <Medal className="h-4 w-4" /> Medalhas Conquistadas
                </div>
                {medalList.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Ganha medalhas ao eliminar adversários, acertar headshots, construir e conquistar Victory Royales.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {medalList.map(([name, count]) => (
                      <span
                        key={name}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#f5b800]/35 bg-[#f5b800]/12 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Award className="h-3.5 w-3.5 text-[#f5b800]" />
                        {name}
                        <span className="font-mono-num text-[#f5b800]">×{count}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-white/12 bg-[#0c1a30] p-4">
                <div className="mb-3 flex items-center gap-2 text-xs font-extrabold text-sky-300 uppercase">
                  <Sparkles className="h-4 w-4" /> Títulos Desbloqueados
                </div>
                <div className="flex flex-wrap gap-2">
                  {profile.unlockedTitles.map((t) => (
                    <span
                      key={t}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                        profile.equipped.title === t
                          ? 'border-[#f5b800] bg-[#f5b800]/20 text-[#f5b800]'
                          : 'border-white/12 bg-white/5 text-slate-200'
                      }`}
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// SOCIAL, CLANS & FAIR-PLAY PANEL
// ============================================================================
type SocialProps = {
  profile: UserProfile;
  authToken: string | null;
  roomCode: string;
  onChangeRoomCode: (code: string) => void;
  onAddFriend: (query: string) => Promise<void>;
  onRemoveFriend: (playerCode: string) => Promise<void>;
  onProfileUpdate: (p: UserProfile) => void;
  onNotify: (msg: string) => void;
  onOpenAuth: () => void;
};

export function SocialPanel({
  profile,
  authToken,
  roomCode,
  onChangeRoomCode,
  onAddFriend,
  onRemoveFriend,
  onProfileUpdate,
  onNotify,
  onOpenAuth,
}: SocialProps) {
  const [sub, setSub] = useState<'friends' | 'clans' | 'fairplay'>('friends');
  const [friendQuery, setFriendQuery] = useState('');
  const [clans, setClans] = useState<ClanInfo[]>([]);
  const [clanName, setClanName] = useState('');
  const [clanTag, setClanTag] = useState('');
  const [clanColor, setClanColor] = useState('#f5b800');
  const [chatText, setChatText] = useState('');
  const [err, setErr] = useState<string | null>(null);

  // Report state
  const [repType, setRepType] = useState<'player' | 'map' | 'clan'>('player');
  const [repTarget, setRepTarget] = useState('');
  const [repReason, setRepReason] = useState('Comportamento impróprio');
  const [repDetails, setRepDetails] = useState('');

  const loadClans = async () => {
    try {
      const res = await fetch('/api/clans');
      if (res.ok) {
        const d = await res.json();
        setClans(Array.isArray(d.clans) ? d.clans : []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadClans();
  }, []);

  const myClan = profile.clanId ? clans.find((c) => c.id === profile.clanId) : undefined;

  const createClan = async () => {
    setErr(null);
    if (profile.isGuest || !authToken) { onOpenAuth(); return; }
    const res = await fetch('/api/clans/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ name: clanName, tag: clanTag, color: clanColor }),
    });
    const d = await res.json();
    if (!res.ok) { setErr(d.error || 'Erro ao criar clã.'); return; }
    setClans(d.clans ?? []);
    if (d.profile) onProfileUpdate(d.profile);
    setClanName('');
    setClanTag('');
    onNotify(`Clã [${d.clan?.tag}] criado!`);
  };

  const joinClan = async (clanId: string) => {
    setErr(null);
    if (profile.isGuest || !authToken) { onOpenAuth(); return; }
    const res = await fetch('/api/clans/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ clanId }),
    });
    const d = await res.json();
    if (!res.ok) { setErr(d.error || 'Erro ao entrar no clã.'); return; }
    setClans(d.clans ?? []);
    if (d.profile) onProfileUpdate(d.profile);
    onNotify('Entraste no clã!');
  };

  const leaveClan = async () => {
    if (!authToken) return;
    const res = await fetch('/api/clans/leave', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const d = await res.json();
    if (res.ok) {
      setClans(d.clans ?? []);
      if (d.profile) onProfileUpdate(d.profile);
      onNotify('Saíste do clã.');
    }
  };

  const sendClanChat = async () => {
    if (!authToken || !chatText.trim()) return;
    setErr(null);
    const res = await fetch('/api/clans/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ text: chatText.trim() }),
    });
    const d = await res.json();
    if (!res.ok) { setErr(d.error || 'Mensagem bloqueada.'); return; }
    setClans(d.clans ?? []);
    setChatText('');
  };

  const submitReport = async () => {
    setErr(null);
    if (!repTarget.trim()) { setErr('Indica o jogador, mapa ou clã.'); return; }
    const res = await fetch('/api/moderation/report', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        targetType: repType,
        targetId: repTarget.trim(),
        reason: repReason,
        details: repDetails.trim(),
      }),
    });
    const d = await res.json();
    if (!res.ok) { setErr(d.error || 'Falha ao enviar.'); return; }
    setRepTarget('');
    setRepDetails('');
    onNotify(d.message || 'Denúncia registada.');
  };

  const copyText = (txt: string, label: string) => {
    void navigator.clipboard?.writeText(txt);
    onNotify(`${label} copiado: ${txt}`);
  };

  return (
    <div className="flex h-full w-full items-stretch justify-center p-3 sm:p-5">
      <div className="hud-panel flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/18 bg-[#081223]/95">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Users className="h-6 w-6 text-sky-400" />
            <div>
              <h2 className="font-display text-2xl font-black tracking-wide text-white uppercase leading-none">
                Comunidade, Clãs & Fair Play
              </h2>
              <p className="text-[11px] text-slate-300">
                Amigos com estado online real · Clãs competitivos com chat moderado · Salas Online Beta
              </p>
            </div>
          </div>

          <div className="flex gap-1.5">
            {(
              [
                ['friends', 'Amigos & Grupo'],
                ['clans', 'Clãs'],
                ['fairplay', 'Fair Play'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSub(id);
                  if (id === 'clans') void loadClans();
                }}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-extrabold uppercase ${
                  sub === id ? 'bg-sky-400 text-[#081223]' : 'bg-white/8 text-slate-200 hover:bg-white/15'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 fortday-scroll">
          {err && (
            <div className="mb-3 rounded-lg border border-rose-400/50 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {err}
            </div>
          )}

          {sub === 'friends' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-white/12 bg-[#0c1a30] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">O teu ID de Jogador</div>
                    <div className="font-mono-num text-base font-black text-[#f5b800]">
                      {profile.playerCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(profile.playerCode, 'ID')}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/12"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copiar
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={friendQuery}
                    onChange={(e) => setFriendQuery(e.target.value)}
                    placeholder="Nome ou ID (ex: FD-A1B2C3)"
                    className="flex-1 rounded border border-white/15 bg-[#081223] px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (profile.isGuest) { onOpenAuth(); return; }
                      if (!friendQuery.trim()) return;
                      await onAddFriend(friendQuery.trim());
                      setFriendQuery('');
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-sky-400 px-3 py-1.5 text-xs font-black text-[#081223] uppercase"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Adicionar
                  </button>
                </div>

                <div className="space-y-1.5">
                  {profile.friends.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Lista vazia. Partilha o teu ID com amigos registados neste servidor.
                    </p>
                  ) : (
                    profile.friends.map((f) => (
                      <div
                        key={f.playerCode}
                        className="flex items-center justify-between rounded-lg border border-white/10 bg-[#081223] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              f.online ? 'bg-emerald-400' : 'bg-slate-500'
                            }`}
                            title={f.online ? 'Em sala online agora' : 'Offline'}
                          />
                          <div>
                            <div className="font-bold text-white">{f.username}</div>
                            <div className="font-mono-num text-[10px] text-slate-400">
                              {f.playerCode} · {f.online ? 'Online em sala' : 'Offline'}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveFriend(f.playerCode)}
                          className="cursor-pointer rounded p-1 text-rose-400 hover:bg-rose-500/20"
                          title="Remover amigo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Party / Online Beta Room */}
              <div className="rounded-xl border border-white/12 bg-[#0c1a30] p-4 space-y-3">
                <div className="text-xs font-extrabold text-emerald-300 uppercase">
                  Grupo & Sala Online (Beta WebSocket)
                </div>
                <p className="text-xs text-slate-300">
                  Escolhe o modo <strong>Online Beta</strong> no seletor de modos e partilha este código com amigos para entrarem na mesma instância 3D com sincronização em tempo real.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={12}
                    value={roomCode}
                    onChange={(e) =>
                      onChangeRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))
                    }
                    className="flex-1 rounded border border-emerald-400/40 bg-[#081223] px-3 py-2 font-mono-num text-sm font-black text-emerald-300"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(roomCode, 'Código da Sala')}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-black text-[#081223] uppercase"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copiar
                  </button>
                </div>
                <div className="rounded-lg border border-amber-400/25 bg-amber-500/8 p-3 text-[11px] text-amber-200">
                  <strong>Nota de transparência:</strong> Este servidor local suporta salas WebSocket experimentais com chat de texto moderado. Matchmaking global para 100 jogadores e chat de voz em tempo real requerem infraestrutura dedicada (WebRTC SFU / servidores regionais).
                </div>
              </div>
            </div>
          )}

          {sub === 'clans' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {myClan ? (
                <div className="flex flex-col rounded-xl border border-white/15 bg-[#0c1a30] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-lg font-display text-xl font-black text-[#081223]"
                        style={{ backgroundColor: myClan.color }}
                      >
                        {myClan.tag}
                      </div>
                      <div>
                        <h3 className="font-display text-2xl font-black text-white uppercase leading-none">
                          {myClan.name}
                        </h3>
                        <div className="text-xs text-slate-300">
                          {myClan.members.length}/30 membros · {myClan.totalRp} RP · {myClan.totalWins} vitórias
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={leaveClan}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sair
                    </button>
                  </div>

                  {/* Moderated Clan Chat */}
                  <div className="mt-4 flex flex-1 flex-col rounded-lg border border-white/10 bg-[#071121] p-3">
                    <div className="mb-2 flex items-center gap-1.5 text-[10px] font-extrabold text-sky-300 uppercase">
                      <MessageSquare className="h-3.5 w-3.5" /> Chat do Clã (Moderação automática)
                    </div>
                    <div className="max-h-48 flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs fortday-scroll">
                      {myClan.chat.map((c) => (
                        <div key={c.id} className="rounded bg-white/5 px-2.5 py-1.5">
                          <span className="font-bold text-[#f5b800]">{c.sender}: </span>
                          <span className="text-slate-200">{c.text}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      <input
                        type="text"
                        maxLength={140}
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') void sendClanChat(); }}
                        placeholder="Escreve para o teu clã..."
                        className="flex-1 rounded border border-white/15 bg-[#0c1a30] px-2.5 py-1.5 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={sendClanChat}
                        className="cursor-pointer rounded bg-sky-400 px-3 text-[#081223]"
                        aria-label="Enviar mensagem"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-white/12 bg-[#0c1a30] p-4 space-y-3">
                  <div className="text-xs font-extrabold text-[#f5b800] uppercase">
                    Fundar Clã Competitivo
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      maxLength={24}
                      value={clanName}
                      onChange={(e) => setClanName(e.target.value)}
                      placeholder="Nome do Clã"
                      className="col-span-2 rounded border border-white/15 bg-[#081223] px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      maxLength={4}
                      value={clanTag}
                      onChange={(e) =>
                        setClanTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                      }
                      placeholder="TAG"
                      className="rounded border border-white/15 bg-[#081223] px-2.5 py-1.5 font-mono-num text-xs font-black text-white uppercase"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs text-slate-300">
                      Cor do emblema:
                      <input
                        type="color"
                        value={clanColor}
                        onChange={(e) => setClanColor(e.target.value)}
                        className="h-7 w-10 cursor-pointer rounded border border-white/20 bg-transparent"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={createClan}
                      className="cursor-pointer rounded-lg bg-[#f5b800] px-4 py-1.5 text-xs font-black text-[#081223] uppercase"
                    >
                      Criar Clã
                    </button>
                  </div>
                </div>
              )}

              {/* Clans Directory */}
              <div className="rounded-xl border border-white/12 bg-[#0c1a30] p-4 space-y-2.5">
                <div className="text-xs font-extrabold text-slate-300 uppercase">
                  Clãs Registados ({clans.length})
                </div>
                {clans.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Nenhum clã criado ainda. Sê o primeiro a fundar uma equipa competitiva!
                  </p>
                ) : (
                  clans.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#081223] p-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-9 w-9 items-center justify-center rounded font-display text-sm font-black text-[#081223]"
                          style={{ backgroundColor: c.color }}
                        >
                          {c.tag}
                        </span>
                        <div>
                          <div className="text-xs font-extrabold text-white">{c.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {c.members.length} membros · {c.totalRp} RP · Líder: {c.leaderName}
                          </div>
                        </div>
                      </div>
                      {!profile.clanId && (
                        <button
                          type="button"
                          onClick={() => joinClan(c.id)}
                          className="cursor-pointer rounded bg-sky-500/25 px-3 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/35"
                        >
                          Entrar
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {sub === 'fairplay' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/20 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-300 uppercase">
                  <Shield className="h-4 w-4" /> Reputação Fair Play
                </div>
                <div className="font-display text-5xl font-black text-emerald-400">
                  {profile.fairPlayScore}/100
                </div>
                <p className="text-xs text-slate-300">
                  A tua conta cumpre os padrões de jogo justo. Recompensas de FORT COINS (+5 FC por Victory Royale) são validadas no servidor com tokens únicos anti-duplicação.
                </p>
              </div>

              <div className="rounded-xl border border-white/12 bg-[#0c1a30] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300 uppercase">
                  <ShieldAlert className="h-4 w-4" /> Enviar Denúncia / Moderação
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={repType}
                    onChange={(e) => setRepType(e.target.value as 'player' | 'map' | 'clan')}
                    className="rounded border border-white/15 bg-[#081223] px-2 py-1.5 text-xs text-white"
                  >
                    <option value="player">Jogador</option>
                    <option value="map">Mapa Studios</option>
                    <option value="clan">Clã</option>
                  </select>
                  <select
                    value={repReason}
                    onChange={(e) => setRepReason(e.target.value)}
                    className="rounded border border-white/15 bg-[#081223] px-2 py-1.5 text-xs text-white"
                  >
                    <option value="Comportamento impróprio">Comportamento impróprio</option>
                    <option value="Suspeita de batota">Suspeita de batota</option>
                    <option value="Nome ou texto ofensivo">Nome ou texto ofensivo</option>
                    <option value="Abuso de erro (exploit)">Abuso de erro</option>
                  </select>
                </div>
                <input
                  type="text"
                  maxLength={48}
                  value={repTarget}
                  onChange={(e) => setRepTarget(e.target.value)}
                  placeholder="Nome ou código (ex: FD-A1B2C3)"
                  className="w-full rounded border border-white/15 bg-[#081223] px-2.5 py-1.5 text-xs text-white"
                />
                <textarea
                  rows={2}
                  maxLength={200}
                  value={repDetails}
                  onChange={(e) => setRepDetails(e.target.value)}
                  placeholder="Detalhes adicionais (opcional)..."
                  className="w-full resize-none rounded border border-white/15 bg-[#081223] px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={submitReport}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-400 px-4 py-1.5 text-xs font-black text-[#081223] uppercase"
                >
                  <Flag className="h-3.5 w-3.5" /> Registar Denúncia
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// FORTDAY TV & LIVE EVENTS PANEL
// ============================================================================
type TvProps = {
  onPreviewEvent: (weather: WeatherType, bg: LobbyBgDef) => void;
  onPlayEvent: (ev: LiveEventDef) => void;
};

export function TvEventsPanel({ onPreviewEvent, onPlayEvent }: TvProps) {
  return (
    <div className="flex h-full w-full items-stretch justify-center p-3 sm:p-5">
      <div className="hud-panel flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/18 bg-[#081223]/95">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Tv className="h-6 w-6 text-purple-400" />
            <div>
              <h2 className="font-display text-2xl font-black tracking-wide text-white uppercase leading-none">
                FORTDAY TV & Eventos Sazonais
              </h2>
              <p className="text-[11px] text-slate-300">
                Notícias da Temporada 1, notas de atualização e pré-visualizações locais de eventos
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5 fortday-scroll">
          {/* News Feed */}
          <div>
            <h3 className="mb-3 font-display text-xl font-black tracking-wide text-white uppercase">
              Notícias & Notas de Patch
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {TV_ARTICLES.map((a) => (
                <article
                  key={a.id}
                  className="relative overflow-hidden rounded-xl border border-white/12 bg-[#0d1d35] p-4"
                >
                  <div
                    className="absolute top-0 bottom-0 left-0 w-1"
                    style={{ backgroundColor: a.accent }}
                  />
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase">
                    <span style={{ color: a.accent }}>{a.tag}</span>
                    <span className="text-slate-400">{a.date}</span>
                  </div>
                  <h4 className="mt-1 font-display text-xl font-black text-white uppercase leading-tight">
                    {a.title}
                  </h4>
                  <p className="mt-1.5 text-xs text-slate-300">{a.summary}</p>
                  <ul className="mt-2.5 space-y-1 text-[11px] text-slate-200">
                    {a.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-1.5">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: a.accent }}
                        />
                        {h}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>

          {/* Live Events Calendar */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-xl font-black tracking-wide text-white uppercase">
                <Calendar className="h-5 w-5 text-[#f5b800]" /> Calendário de Eventos (Pré-visualização Local)
              </h3>
              <span className="text-[11px] text-amber-200">
                Nota: Concertos globais sincronizados requerem infraestrutura dedicada; podes testar cada atmosfera localmente abaixo.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {LIVE_EVENTS.map((ev) => {
                const bg =
                  LOBBY_BACKGROUNDS.find((b) => b.id === ev.previewSky) ?? LOBBY_BACKGROUNDS[0];
                return (
                  <div
                    key={ev.id}
                    className="flex flex-col rounded-xl border border-white/14 bg-[#0d1d35] p-4"
                  >
                    <div className="flex items-center justify-between text-[10px] font-extrabold uppercase">
                      <span style={{ color: ev.accent }}>{ev.seasonTag}</span>
                      <span className="text-slate-400">{ev.dateLabel}</span>
                    </div>
                    <h4 className="mt-1 font-display text-lg font-black text-white uppercase">
                      {ev.title}
                    </h4>
                    <p className="mt-1 text-xs text-slate-300">{ev.description}</p>
                    <div className="mt-2 text-[11px] font-semibold text-[#f5b800]">
                      {ev.rewardLabel}
                    </div>
                    <div className="mt-auto flex gap-1.5 border-t border-white/10 pt-3">
                      <button
                        type="button"
                        onClick={() => onPreviewEvent(ev.previewWeather, bg)}
                        className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border border-white/15 bg-white/8 py-1.5 text-[10px] font-extrabold text-white uppercase hover:bg-white/15"
                      >
                        <CloudRain className="h-3 w-3" /> Pré-ver Lobby
                      </button>
                      <button
                        type="button"
                        onClick={() => onPlayEvent(ev)}
                        className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md bg-[#f5b800] py-1.5 text-[10px] font-black text-[#081223] uppercase hover:bg-[#ffca28]"
                      >
                        <Play className="h-3 w-3 fill-current" /> Jogar Local
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
