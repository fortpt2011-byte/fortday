import { useEffect, useState } from 'react';
import {
  Copy,
  Eraser,
  Flag,
  Hammer,
  Heart,
  Play,
  RotateCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FEATURED_STUDIO_MAPS, STUDIO_PROP_META } from '../game/catalog';
import type { StudioMap, StudioObject, StudioPropKind, UserProfile, WeatherType } from '../game/types';

type Props = {
  profile: UserProfile;
  authToken: string | null;
  onPlayMap: (map: StudioMap) => void;
  onNotify: (msg: string) => void;
  onOpenAuth: () => void;
};

const GRID_MIN = -8;
const GRID_MAX = 8;
const GRID_COORDS = Array.from({ length: GRID_MAX - GRID_MIN + 1 }, (_, i) => GRID_MIN + i);
const PROP_KINDS = Object.keys(STUDIO_PROP_META) as StudioPropKind[];

const makeBlankMap = (profile: UserProfile): StudioMap => ({
  id: '',
  code: 'RASCUNHO',
  title: 'Minha Arena Aurora',
  description: 'Arena personalizada criada no FORTDAY Studios.',
  authorId: profile.id,
  authorName: profile.username,
  published: true,
  likes: 0,
  plays: 0,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  rules: {
    baseMode: 'box_fights',
    allowBuild: true,
    startingMaterials: 500,
    botCount: 4,
    stormEnabled: false,
    weather: 'clear',
    targetScore: 10,
    floorTheme: 'concrete',
  },
  objects: [
    { id: 'sp1', kind: 'spawn_blue', gx: -4, gz: 0, gy: 0, rot: 1 },
    { id: 'sp2', kind: 'spawn_red', gx: 4, gz: 0, gy: 0, rot: 3 },
    { id: 'ch1', kind: 'chest', gx: 0, gz: 0, gy: 0, rot: 0 },
  ],
});

export function StudioEditor({ profile, authToken, onPlayMap, onNotify, onOpenAuth }: Props) {
  const [tab, setTab] = useState<'editor' | 'showcase'>('editor');
  const [draft, setDraft] = useState<StudioMap>(() => makeBlankMap(profile));
  const [selectedProp, setSelectedProp] = useState<StudioPropKind>('wall');
  const [eraseMode, setEraseMode] = useState(false);
  const [layerY, setLayerY] = useState(0);
  const [rot, setRot] = useState(0);
  const [maps, setMaps] = useState<StudioMap[]>(FEATURED_STUDIO_MAPS);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMaps = async () => {
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/studio/maps', { headers });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.maps)) setMaps(data.maps);
      }
    } catch {
      // Keep featured fallback
    }
  };

  useEffect(() => {
    void loadMaps();
  }, [authToken]);

  const handleCellClick = (gx: number, gz: number) => {
    setDraft((prev) => {
      const idx = prev.objects.findIndex(
        (o) => o.gx === gx && o.gz === gz && o.gy === layerY,
      );
      if (eraseMode) {
        if (idx === -1) return prev;
        return { ...prev, objects: prev.objects.filter((_, i) => i !== idx) };
      }
      if (idx !== -1 && prev.objects[idx].kind === selectedProp && prev.objects[idx].rot === rot) {
        // Toggle off if exact same object clicked
        return { ...prev, objects: prev.objects.filter((_, i) => i !== idx) };
      }
      if (prev.objects.length >= 160 && idx === -1) {
        onNotify('Limite de 160 objetos atingido.');
        return prev;
      }
      const nextObj: StudioObject = {
        id: `o_${gx}_${gz}_${layerY}_${Date.now().toString(36).slice(-3)}`,
        kind: selectedProp,
        gx,
        gz,
        gy: layerY,
        rot,
      };
      const objs = idx === -1 ? [...prev.objects, nextObj] : prev.objects.map((o, i) => (i === idx ? nextObj : o));
      return { ...prev, objects: objs };
    });
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (profile.isGuest || !authToken) {
      onOpenAuth();
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/studio/maps', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          id: draft.id || undefined,
          title: draft.title,
          description: draft.description,
          published: draft.published,
          rules: draft.rules,
          objects: draft.objects,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Erro ao guardar mapa.');
      } else if (data.map) {
        setDraft(data.map);
        onNotify(draft.published ? `Mapa publicado (${data.map.code})!` : 'Rascunho guardado!');
        await loadMaps();
      }
    } catch {
      setErrorMsg('Falha de ligação ao servidor.');
    } finally {
      setSaving(false);
    }
  };

  const handleLike = async (mapId: string) => {
    if (mapId.startsWith('official_')) {
      setMaps((prev) => prev.map((m) => (m.id === mapId ? { ...m, likes: m.likes + 1 } : m)));
      return;
    }
    try {
      const res = await fetch(`/api/studio/maps/${encodeURIComponent(mapId)}/like`, {
        method: 'POST',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (res.ok) await loadMaps();
    } catch {
      // ignore
    }
  };

  const handleDelete = async (mapId: string) => {
    if (!authToken) return;
    try {
      const res = await fetch(`/api/studio/maps/${encodeURIComponent(mapId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        onNotify('Mapa eliminado.');
        await loadMaps();
      }
    } catch {
      // ignore
    }
  };

  const handleReportMap = async (map: StudioMap) => {
    try {
      const res = await fetch('/api/moderation/report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          targetType: 'map',
          targetId: map.code || map.id,
          reason: 'Conteúdo impróprio',
          details: `Mapa: ${map.title}`,
        }),
      });
      const data = await res.json();
      onNotify(data.message || 'Denúncia enviada.');
    } catch {
      onNotify('Não foi possível enviar a denúncia.');
    }
  };

  const objAt = (gx: number, gz: number) =>
    draft.objects.find((o) => o.gx === gx && o.gz === gz && o.gy === layerY);
  const anyBelow = (gx: number, gz: number) =>
    draft.objects.some((o) => o.gx === gx && o.gz === gz && o.gy !== layerY);

  return (
    <div className="flex h-full w-full items-stretch justify-center p-3 sm:p-5">
      <div className="hud-panel flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/18 bg-[#081223]/95">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <Hammer className="h-6 w-6 text-teal-400" />
            <div>
              <h2 className="font-display text-2xl font-black tracking-wide text-white uppercase leading-none">
                FORTDAY Studios
              </h2>
              <p className="text-[11px] text-slate-300">
                Editor de arenas 3D · Cria, publica, partilha e testa instantaneamente
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('editor')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-extrabold uppercase ${
                tab === 'editor' ? 'bg-teal-400 text-[#06131f]' : 'bg-white/8 text-slate-200 hover:bg-white/15'
              }`}
            >
              Editor de Mapa
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('showcase');
                void loadMaps();
              }}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-extrabold uppercase ${
                tab === 'showcase' ? 'bg-teal-400 text-[#06131f]' : 'bg-white/8 text-slate-200 hover:bg-white/15'
              }`}
            >
              Vitrine ({maps.length})
            </button>
          </div>
        </div>

        {tab === 'editor' ? (
          <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[220px_1fr_270px] fortday-scroll">
            {/* Left: Prop Palette */}
            <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-[#0b182e] p-3">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-300 uppercase">
                <span>Peças (15)</span>
                <span className="font-mono-num text-teal-300">{draft.objects.length}/160</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 lg:grid-cols-2">
                {PROP_KINDS.map((k) => {
                  const meta = STUDIO_PROP_META[k];
                  const active = !eraseMode && selectedProp === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setEraseMode(false);
                        setSelectedProp(k);
                      }}
                      className={`flex cursor-pointer flex-col items-start rounded-md border px-2 py-1.5 text-left transition ${
                        active
                          ? 'border-teal-300 bg-teal-500/25 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      <span
                        className="mb-1 h-2 w-5 rounded-sm"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span className="text-[10px] font-extrabold leading-tight">{meta.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 space-y-2 border-t border-white/10 pt-2">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEraseMode((v) => !v)}
                    className={`flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border py-1.5 text-[11px] font-bold ${
                      eraseMode
                        ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                        : 'border-white/12 bg-white/5 text-slate-300'
                    }`}
                  >
                    <Eraser className="h-3.5 w-3.5" /> Apagar
                  </button>
                  <button
                    type="button"
                    onClick={() => setRot((r) => (r + 1) % 4)}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border border-white/12 bg-white/5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/12"
                  >
                    <RotateCw className="h-3.5 w-3.5" /> {rot * 90}°
                  </button>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-[10px] font-bold text-slate-400 uppercase">
                    <span>Andar (Altura Y)</span>
                    <span className="font-mono-num text-white">Piso {layerY}</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {[0, 1, 2, 3, 4].map((y) => (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setLayerY(y)}
                        className={`cursor-pointer rounded py-1 font-mono-num text-[11px] font-bold ${
                          layerY === y
                            ? 'bg-teal-400 text-[#06131f]'
                            : 'bg-white/8 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        {y}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, objects: [] }))}
                  className="w-full cursor-pointer rounded-md border border-rose-400/30 bg-rose-500/10 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20"
                >
                  Limpar Grelha
                </button>
              </div>
            </div>

            {/* Center: 17x17 Interactive Grid */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-[#060f1d] p-3">
              <div className="mb-2 flex w-full items-center justify-between text-[11px] text-slate-300">
                <span>
                  Grelha <strong>17×17</strong> (cada célula = 4m × 4m) · Piso {layerY}
                </span>
                <span className="font-mono-num text-teal-300">{draft.code}</span>
              </div>
              <div
                className="grid aspect-square w-full max-w-[460px] gap-[2px] rounded-lg border border-white/15 bg-[#0f213b] p-1.5"
                style={{ gridTemplateColumns: `repeat(${GRID_COORDS.length}, minmax(0, 1fr))` }}
              >
                {GRID_COORDS.map((gz) =>
                  GRID_COORDS.map((gx) => {
                    const obj = objAt(gx, gz);
                    const hasOther = anyBelow(gx, gz);
                    const isCenter = gx === 0 && gz === 0;
                    const meta = obj ? STUDIO_PROP_META[obj.kind] : null;
                    return (
                      <button
                        key={`${gx},${gz}`}
                        type="button"
                        onClick={() => handleCellClick(gx, gz)}
                        title={`(${gx}, ${gz}) ${meta ? meta.label : 'Vazio'}`}
                        className={`flex aspect-square cursor-pointer items-center justify-center rounded-[2px] text-[7px] font-black leading-none transition ${
                          meta
                            ? 'text-[#050d1a] ring-1 ring-white/40'
                            : isCenter
                              ? 'bg-white/14 hover:bg-teal-400/30'
                              : hasOther
                                ? 'bg-slate-600/45 hover:bg-teal-400/30'
                                : 'bg-[#081326] hover:bg-teal-400/25'
                        }`}
                        style={meta ? { backgroundColor: meta.color } : undefined}
                      >
                        {meta ? meta.short.slice(0, 2) : ''}
                      </button>
                    );
                  }),
                )}
              </div>
              <p className="mt-2 text-[10px] text-slate-400">
                Clica para colocar ou remover peças. Células cinzentas têm objetos noutro piso.
              </p>
            </div>

            {/* Right: Map Rules & Actions */}
            <div className="flex flex-col gap-2.5 rounded-xl border border-white/10 bg-[#0b182e] p-3">
              <div className="text-[11px] font-extrabold text-slate-300 uppercase">
                Regras & Publicação
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase">Título</label>
                <input
                  type="text"
                  maxLength={36}
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="mt-0.5 w-full rounded border border-white/15 bg-[#081223] px-2.5 py-1.5 text-xs text-white outline-none focus:border-teal-400"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase">Descrição</label>
                <textarea
                  rows={2}
                  maxLength={120}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="mt-0.5 w-full resize-none rounded border border-white/15 bg-[#081223] px-2.5 py-1.5 text-xs text-white outline-none focus:border-teal-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Modo Base</label>
                  <select
                    value={draft.rules.baseMode}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: {
                          ...draft.rules,
                          baseMode: e.target.value as StudioMap['rules']['baseMode'],
                        },
                      })
                    }
                    className="mt-0.5 w-full rounded border border-white/15 bg-[#081223] px-2 py-1 text-xs text-white"
                  >
                    <option value="creative">Creative</option>
                    <option value="box_fights">Box Fights</option>
                    <option value="build_1v1">1v1 Build</option>
                    <option value="tdm">TDM</option>
                    <option value="ctf">CTF</option>
                    <option value="zone_wars">Zone Wars</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Piso</label>
                  <select
                    value={draft.rules.floorTheme}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: {
                          ...draft.rules,
                          floorTheme: e.target.value as StudioMap['rules']['floorTheme'],
                        },
                      })
                    }
                    className="mt-0.5 w-full rounded border border-white/15 bg-[#081223] px-2 py-1 text-xs text-white"
                  >
                    <option value="concrete">Betão</option>
                    <option value="grass">Relva</option>
                    <option value="sand">Areia</option>
                    <option value="snow">Neve</option>
                    <option value="volcanic">Vulcânico</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Clima</label>
                  <select
                    value={draft.rules.weather}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: { ...draft.rules, weather: e.target.value as WeatherType },
                      })
                    }
                    className="mt-0.5 w-full rounded border border-white/15 bg-[#081223] px-2 py-1 text-xs text-white"
                  >
                    <option value="clear">Limpo</option>
                    <option value="rain">Chuva</option>
                    <option value="snow">Neve</option>
                    <option value="fog">Nevoeiro</option>
                    <option value="storm">Tempestade</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">
                    Bots ({draft.rules.botCount})
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    value={draft.rules.botCount}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: { ...draft.rules, botCount: Number(e.target.value) },
                      })
                    }
                    className="mt-2 w-full accent-teal-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">
                    Materiais ({draft.rules.startingMaterials})
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={999}
                    step={50}
                    value={draft.rules.startingMaterials}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: { ...draft.rules, startingMaterials: Number(e.target.value) },
                      })
                    }
                    className="mt-1.5 w-full accent-teal-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase">
                    Alvo Pontos
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={draft.rules.targetScore}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: {
                          ...draft.rules,
                          targetScore: Math.max(1, Math.min(30, Number(e.target.value) || 10)),
                        },
                      })
                    }
                    className="mt-0.5 w-full rounded border border-white/15 bg-[#081223] px-2 py-1 text-xs text-white"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5 text-xs text-slate-200">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.rules.allowBuild}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: { ...draft.rules, allowBuild: e.target.checked },
                      })
                    }
                    className="accent-teal-400"
                  />
                  Permitir Construção
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.rules.stormEnabled}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        rules: { ...draft.rules, stormEnabled: e.target.checked },
                      })
                    }
                    className="accent-teal-400"
                  />
                  Ativar Tempestade
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draft.published}
                    onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
                    className="accent-teal-400"
                  />
                  Publicar na Vitrine Comunitária
                </label>
              </div>

              {errorMsg && (
                <div className="rounded border border-rose-400/50 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200">
                  {errorMsg}
                </div>
              )}

              <div className="mt-auto space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() => onPlayMap(draft)}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#f5b800] py-2.5 font-display text-lg font-black tracking-wider text-[#081223] uppercase hover:bg-[#ffca28]"
                >
                  <Play className="h-4 w-4 fill-current" /> Testar Mapa em 3D
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-teal-400/50 bg-teal-500/20 py-2 text-xs font-extrabold text-teal-200 uppercase hover:bg-teal-500/30 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {profile.isGuest ? 'Entrar para Guardar' : saving ? 'A guardar...' : 'Guardar / Publicar'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-3 fortday-scroll">
            {maps.map((m) => {
              const isOwn = !profile.isGuest && m.authorId === profile.id;
              return (
                <div
                  key={m.id}
                  className="flex flex-col rounded-xl border border-white/14 bg-[#0d1d35] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded bg-teal-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-teal-300">
                        {m.featured && <Sparkles className="h-3 w-3" />}
                        {m.code}
                      </span>
                      <h3 className="mt-1.5 font-display text-xl font-black text-white uppercase leading-tight">
                        {m.title}
                      </h3>
                      <div className="text-[11px] text-slate-400">
                        por <span className="text-slate-200 font-semibold">{m.authorName}</span> ·{' '}
                        {m.rules.baseMode} · {m.objects.length} peças
                      </div>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-slate-300">{m.description}</p>

                  <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => onPlayMap(m)}
                      className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#f5b800] px-3 py-1.5 text-xs font-black text-[#081223] uppercase hover:bg-[#ffca28]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Jogar 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLike(m.id)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-1.5 font-mono-num text-xs font-bold text-rose-300 hover:bg-rose-500/20"
                      title="Gostar"
                    >
                      <Heart className="h-3.5 w-3.5" /> {m.likes}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft({
                          ...m,
                          id: isOwn ? m.id : '',
                          title: isOwn ? m.title : `${m.title} (Cópia)`.slice(0, 36),
                          code: isOwn ? m.code : 'CÓPIA',
                        });
                        setTab('editor');
                      }}
                      className="cursor-pointer rounded-lg border border-white/12 bg-white/5 p-1.5 text-slate-200 hover:bg-white/15"
                      title={isOwn ? 'Editar mapa' : 'Editar cópia'}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {isOwn ? (
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id)}
                        className="cursor-pointer rounded-lg border border-rose-400/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/25"
                        title="Eliminar mapa"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleReportMap(m)}
                        className="cursor-pointer rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-400 hover:text-amber-300"
                        title="Denunciar mapa"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
