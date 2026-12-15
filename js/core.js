// Pure logic (no DOM): dates, schedule, stats, goals, backup. Tested by test/core.test.mjs.
export const SCHEMA = 1;
export const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
export const nowISO = () => new Date().toISOString();

// ---- dates: local YYYY-MM-DD strings, never UTC ----
const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const weekday = s => ((parse(s).getDay() + 6) % 7) + 1; // 1=Senin … 7=Minggu
export const weekStart = (s, start = 'monday') => addDays(s, -(start === 'monday' ? weekday(s) - 1 : weekday(s) % 7));
export const localDay = iso => ymd(new Date(iso));

// ---- equipment ----
export const canDo = (st, ex) => (ex.equipment_ids || []).every(id => {
  const e = st.equipment.find(q => q.id === id);
  return e && e.owned && e.availability_status === 'available';
});

// ---- schedule ----
function addRow(st, r) {
  st.schedule.push({ id: uid(), status: 'scheduled', session_id: null, notes: '', created_at: nowISO(), ...r });
}

export function syncSchedule(st, t = today()) {
  const have = new Set(st.schedule.map(r => r.key));
  for (const p of st.programs) {
    if (p.status !== 'active' || p.schedule_mode === 'none' || !p.start_date) continue;
    const ws = st.workouts.filter(w => w.program_id === p.id);
    if (p.schedule_mode === 'sequential') {
      for (const w of ws) {
        if (!w.day_number || have.has(w.id)) continue;
        const date = addDays(p.start_date, w.day_number - 1);
        addRow(st, { key: w.id, program_id: p.id, program_workout_id: w.id, date, original_date: date, rest: !!w.is_rest_day });
        have.add(w.id);
      }
    } else {
      const weeks = ws.map(w => w.week_number || 0);
      const maxWeek = Math.max(0, ...weeks);
      let from = p.gen_from && p.gen_from > p.start_date ? p.gen_from : p.start_date;
      if (from < addDays(t, -90)) from = addDays(t, -90);
      for (let d = from; d <= addDays(t, 13); d = addDays(d, 1)) {
        const wk = Math.floor(diffDays(p.start_date, d) / 7) + 1;
        if (maxWeek && wk > maxWeek) break;
        for (const w of ws) {
          if (!(w.weekdays || []).includes(weekday(d))) continue;
          if (maxWeek && w.week_number && w.week_number !== wk) continue;
          const key = w.id + '@' + d;
          if (have.has(key)) continue;
          addRow(st, { key, program_id: p.id, program_workout_id: w.id, date: d, original_date: d, rest: !!w.is_rest_day });
          have.add(key);
        }
      }
    }
  }
  const active = new Set(st.programs.filter(p => p.status === 'active').map(p => p.id));
  for (const r of st.schedule)
    if (r.status === 'scheduled' && !r.rest && r.date < t && (!r.program_id || active.has(r.program_id))) r.status = 'missed';
}

// Drop future, never-moved, untouched rows so syncSchedule regenerates them from the edited program.
export function resetFuture(st, programId, t = today()) {
  st.schedule = st.schedule.filter(r => !(r.program_id === programId && r.status === 'scheduled' && r.date >= t && r.date === r.original_date));
}

// Sequential program: put the first unacknowledged missed day on today and push the rest forward.
export function shiftSequential(st, programId, t = today()) {
  const rows = st.schedule.filter(r => r.program_id === programId && (r.status === 'missed' || r.status === 'scheduled'));
  const first = rows.filter(r => r.status === 'missed' && !r.ack).sort((a, b) => a.date < b.date ? -1 : 1)[0];
  if (!first) return 0;
  const delta = diffDays(first.date, t), from = first.date;
  for (const r of rows) if (r.date >= from) { r.date = addDays(r.date, delta); r.status = 'scheduled'; }
  return delta;
}
export const ackMissed = (st, programId) => st.schedule.forEach(r => { if (r.program_id === programId && r.status === 'missed') r.ack = true; });

// Resume after pause: sequential shifts remaining days by the pause length; weekly regenerates from today.
export function resumeProgram(st, p, t = today()) {
  if (p.schedule_mode === 'sequential' && p.paused_at) {
    const delta = Math.max(0, diffDays(p.paused_at, t));
    for (const r of st.schedule)
      if (r.program_id === p.id && (r.status === 'scheduled' || r.status === 'missed') && r.date >= p.paused_at) { r.date = addDays(r.date, delta); r.status = 'scheduled'; }
  }
  if (p.schedule_mode === 'weekly') p.gen_from = t;
  p.status = 'active'; p.paused_at = null;
}
export function pauseProgram(st, p, t = today()) {
  p.status = 'paused'; p.paused_at = t;
  if (p.schedule_mode === 'weekly') resetFuture(st, p.id, t);
}

// ---- sessions & stats ----
export const doneSets = ex => (ex.sets || []).filter(s => s.done);
export function sessionDuration(s) {
  if (s.started_at && s.completed_at) {
    const sec = Math.round((new Date(s.completed_at) - new Date(s.started_at)) / 1000);
    if (sec > 0 && sec < 12 * 3600) return sec;
  }
  return s.duration_sec ?? null;
}
export const completedIn = (st, from, to) => st.sessions.filter(s => s.status === 'completed' && s.date >= from && s.date <= to);

export function consistency(st, from, to, t = today()) {
  const rows = st.schedule.filter(r => !r.rest && r.date >= from && r.date <= to && (r.status === 'completed' || r.status === 'missed'));
  if (!rows.length) return null;
  return rows.filter(r => r.status === 'completed').length / rows.length;
}

export function stats(st, from, to, t = today()) {
  const ss = completedIn(st, from, to);
  let dur = 0, durKnown = false, dist = 0;
  for (const s of ss) {
    const d = sessionDuration(s); if (d != null) { dur += d; durKnown = true; }
    for (const e of s.exercises) for (const x of doneSets(e)) if (x.distance_m) dist += Number(x.distance_m);
  }
  return {
    sessions: ss.length,
    duration_sec: durKnown ? dur : null,
    active_days: new Set(ss.map(s => s.date)).size,
    consistency: consistency(st, from, to, t),
    distance_m: dist || null,
  };
}

// Best value of one exercise in one session. Time (distance_time) is lower-is-better.
export function bestInSession(se) {
  const sets = doneSets(se), m = se.metric_type_snapshot;
  if (!sets.length) return null;
  const max = f => { const v = sets.map(f).filter(x => x != null && x !== '').map(Number); return v.length ? Math.max(...v) : null; };
  switch (m) {
    case 'reps': return max(s => s.reps);
    case 'weight_reps': return max(s => s.weight_kg);
    case 'duration': return max(s => s.duration_sec);
    case 'distance': return max(s => s.distance_m);
    case 'distance_time': { const v = sets.map(s => s.duration_sec).filter(x => x > 0).map(Number); return v.length ? Math.min(...v) : null; }
    case 'interval': return sets.length;
    default: return max(s => s.custom_value);
  }
}
export const lowerIsBetter = m => m === 'distance_time';

export function perfSeries(st, exerciseId, from = '0000', to = '9999') {
  const out = [];
  for (const s of completedIn(st, from, to).sort((a, b) => a.date < b.date ? -1 : 1))
    for (const se of s.exercises) if (se.exercise_id === exerciseId) {
      const v = bestInSession(se);
      if (v != null) out.push({ date: s.date, value: v, session_id: s.id, metric: se.metric_type_snapshot });
    }
  return out;
}

// ---- measurements ----
export const sortedMeasures = st => [...st.measurements].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.created_at < b.created_at ? -1 : 1));
export function measureSeries(st, field, from = '0000', to = '9999') {
  return sortedMeasures(st).filter(m => m[field] != null && m.date >= from && m.date <= to).map(m => ({ date: m.date, value: Number(m[field]), id: m.id }));
}
export function linearTrend(points) { // points: [{x,y}], needs >=3
  if (points.length < 3) return null;
  const n = points.length, sx = points.reduce((a, p) => a + p.x, 0), sy = points.reduce((a, p) => a + p.y, 0);
  const sxx = points.reduce((a, p) => a + p.x * p.x, 0), sxy = points.reduce((a, p) => a + p.x * p.y, 0);
  const den = n * sxx - sx * sx; if (!den) return null;
  const slope = (n * sxy - sx * sy) / den;
  return { slope, intercept: (sy - slope * sx) / n };
}

// ---- goals ----
export const GOAL_TYPES = {
  frequency: { label: 'Frekuensi', unit: 'sesi', dir: 'increase' },
  duration: { label: 'Durasi', unit: 'menit', dir: 'increase' },
  reps: { label: 'Repetisi', unit: 'repetisi', dir: 'increase' },
  distance: { label: 'Jarak', unit: 'km', dir: 'increase' },
  time: { label: 'Waktu', unit: 'detik', dir: 'decrease' },
  weight: { label: 'Beban', unit: 'kg', dir: 'increase' },
  habit: { label: 'Kebiasaan', unit: '%', dir: 'increase' },
  body_weight: { label: 'Berat badan', unit: 'kg', dir: 'decrease' },
  body_measure: { label: 'Ukuran tubuh', unit: 'cm', dir: 'decrease' },
};

export function goalProgress(st, g, t = today(), weekStartPref = 'monday') {
  let current = null, start = g.start_value ?? null;
  const since = g.start_date || '0000';
  if (g.type === 'frequency' || g.type === 'duration') {
    const from = g.period === 'month' ? t.slice(0, 8) + '01' : weekStart(t, weekStartPref);
    const ss = completedIn(st, from, t);
    current = g.type === 'frequency' ? ss.length : Math.round(ss.reduce((a, s) => a + (sessionDuration(s) || 0), 0) / 60);
    start = 0;
  } else if (['reps', 'distance', 'time', 'weight'].includes(g.type)) {
    const ser = perfSeries(st, g.exercise_id, since, t);
    if (ser.length) {
      const vals = ser.map(p => g.type === 'distance' ? p.value / 1000 : p.value);
      current = g.type === 'time' ? Math.min(...vals) : Math.max(...vals);
      if (start == null) start = vals[0];
    }
  } else if (g.type === 'habit') {
    const c = consistency(st, since, t, t);
    current = c == null ? null : Math.round(c * 100); start = 0;
  } else if (g.type === 'body_weight' || g.type === 'body_measure') {
    const field = g.type === 'body_weight' ? 'weight_kg' : (g.measure_field || 'waist_cm');
    const all = measureSeries(st, field);
    const after = all.filter(p => p.date >= since), before = all.filter(p => p.date < since);
    if (all.length) current = all[all.length - 1].value;
    if (start == null) start = after[0]?.value ?? before[before.length - 1]?.value ?? null;
  }
  if (current == null) return { current: null, start, pct: null, reached: false };
  const dec = g.direction === 'decrease', tgt = Number(g.target_value);
  const s0 = start ?? (dec ? current : 0);
  const span = dec ? s0 - tgt : tgt - s0;
  const done = dec ? s0 - current : current - s0;
  const reached = dec ? current <= tgt : current >= tgt;
  const pct = reached ? 1 : span > 0 ? Math.max(0, Math.min(1, done / span)) : 0;
  return { current, start: s0, pct, reached };
}

// kg per week needed; warn above 1 (PRD 5.4)
export function weightRate(g, start) {
  if (g.type !== 'body_weight' || !g.due_date || start == null) return null;
  const weeks = diffDays(g.start_date, g.due_date) / 7;
  return weeks > 0 ? Math.abs(start - g.target_value) / weeks : null;
}

// ---- backup ----
const TABLES = ['equipment', 'exercises', 'goals', 'programs', 'workouts', 'schedule', 'sessions', 'measurements'];
export function migrate(st) {
  st.meta = st.meta || {};
  for (const k of TABLES) st[k] = Array.isArray(st[k]) ? st[k] : [];
  st.profile = st.profile || {};
  st.profile.settings = { sound: true, vibrate: true, theme: 'system', ...(st.profile.settings || {}) };
  st.profile.week_start = st.profile.week_start || 'monday';
  // future: if (v < 2) {...}
  st.meta.schema_version = SCHEMA;
  return st;
}
export const exportBackup = st => JSON.stringify({ app: 'latihanku', exported_at: nowISO(), ...st });
export function parseBackup(text) {
  let o;
  try { o = JSON.parse(text); } catch { throw new Error('File bukan backup yang valid (JSON rusak).'); }
  if (!o || o.app !== 'latihanku' || !o.meta) throw new Error('File ini bukan backup dari aplikasi ini.');
  if (o.meta.schema_version > SCHEMA) throw new Error('Backup ini dari versi aplikasi yang lebih baru. Perbarui aplikasi dulu.');
  delete o.app; delete o.exported_at;
  return migrate(o);
}
export const backupSummary = st => ({
  programs: st.programs.length, sessions: st.sessions.filter(s => s.status === 'completed').length,
  measurements: st.measurements.length, goals: st.goals.length,
});
