import * as C from './core.js';
import { initialState, buildTemplate, TEMPLATES, TEMPLATE_DAYS, TEMPLATE_EQUIPMENT, defaultTarget } from './seed.js';
import { load, save as persist } from './store.js';

const VERSION = '1.0.3';
let st;
const $ = s => document.querySelector(s);
const h = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const T = () => C.today();
const byId = (a, id) => a.find(x => x.id === id);
const exOf = id => byId(st.exercises, id);
const go = p => { if (location.hash === '#/' + p) render(); else location.hash = '#/' + p; };
const clone = o => JSON.parse(JSON.stringify(o));

// ---------- format ----------
const DN = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], DNL = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const WD = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const fDate = s => { const d = C.parse(s); return `${DN[d.getDay()]}, ${d.getDate()} ${MN[d.getMonth()]}`; };
const fDateL = s => { const d = C.parse(s); return `${DNL[d.getDay()]}, ${d.getDate()} ${MN[d.getMonth()]} ${d.getFullYear()}`; };
const fShort = s => { const d = C.parse(s); return `${d.getDate()}/${d.getMonth() + 1}`; };
const num = (v, dp = 1) => v == null ? '–' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: dp });
const pad = n => String(n).padStart(2, '0');
const clock = s => s == null ? '–' : `${Math.floor(s / 60)}:${pad(Math.round(s) % 60)}`;
const fDist = m => m == null ? '–' : m >= 1000 ? num(m / 1000, 2) + ' km' : num(m, 0) + ' m';
const fDur = (s, mul = 1) => s == null ? '–' : mul === 60 ? num(s / 60) + ' mnt' : s >= 600 ? num(s / 60) + ' mnt' : s + ' dtk';
const fTotal = s => s == null ? '–' : s >= 3600 ? `${Math.floor(s / 3600)} j ${Math.round(s % 3600 / 60)} m` : `${Math.round(s / 60)} mnt`;
const parseClock = raw => { if (!raw) return null; const p = raw.replace(',', '.').split(/[:.]/); if (raw.includes(':')) return (+p[0] || 0) * 60 + (+p[1] || 0); const n = Number(raw.replace(',', '.')); return Number.isFinite(n) ? Math.round(n * 60) : null; };
const showNum = (v, mul = 1) => v == null ? '' : String(Math.round(v / mul * 100) / 100).replace('.', ',');

const STATUS = { scheduled: 'Terjadwal', completed: 'Selesai', missed: 'Terlewat', cancelled: 'Dibatalkan', in_progress: 'Berjalan', abandoned: 'Tidak selesai', active: 'Aktif', paused: 'Dijeda', archived: 'Diarsipkan', finished: 'Selesai', achieved: 'Tercapai', pending: 'Belum', done: 'Selesai', skipped: 'Dilewati' };
const SCLS = { completed: 'ok', achieved: 'ok', done: 'ok', missed: 'bad', abandoned: 'bad', in_progress: 'acc', active: 'acc', skipped: 'warn' };
const METRIC = { reps: 'Repetisi', weight_reps: 'Beban × repetisi', duration: 'Durasi', distance: 'Jarak', distance_time: 'Jarak + waktu', interval: 'Interval', custom: 'Bebas' };
const CAT = { strength: 'Kekuatan', cardio: 'Cardio', bodyweight: 'Bodyweight', mobility: 'Mobilitas', other: 'Lainnya' };
const EQCAT = { weight: 'Beban', cardio: 'Cardio', accessory: 'Aksesori', location: 'Lokasi', custom: 'Custom' };
const GOALS_MAIN = { fat_loss: 'Turun berat / lemak', strength: 'Kekuatan', cardio: 'Lari / cardio', habit: 'Kebiasaan rutin' };
const MEAS = { weight_kg: ['Berat', 'kg'], waist_cm: ['Lingkar perut', 'cm'], hip_cm: ['Lingkar pinggul', 'cm'], chest_cm: ['Lingkar dada', 'cm'], arm_cm: ['Lingkar lengan', 'cm'], thigh_cm: ['Lingkar paha', 'cm'] };

const chip = (s, label) => `<span class="chip ${SCLS[s] || ''}">${h(label || STATUS[s] || s)}</span>`;
const bar = p => `<div class="bar"><i style="width:${Math.round((p || 0) * 100)}%"></i></div>`;
const data = o => Object.entries(o).map(([k, v]) => `data-${k}="${h(v)}"`).join(' ');
const empty = (t, cta = '') => `<div class="empty"><p>${t}</p>${cta}</div>`;
const durMul = ex => ex && ['cardio', 'mobility'].includes(ex.category) ? 60 : 1;

function targetText(t, m, mul = 1, unit = '') {
  const d = v => v == null ? null : fDur(v, mul), s = t.target_sets || 1, x = [];
  switch (m) {
    case 'reps': x.push(`${s} × ${t.target_reps ?? 'maks'}`); break;
    case 'weight_reps': x.push(`${s} × ${t.target_reps ?? 'maks'}${t.target_weight_kg != null ? ' @ ' + num(t.target_weight_kg) + ' kg' : ''}`); break;
    case 'duration': x.push(`${s > 1 ? s + ' × ' : ''}${d(t.target_duration_sec) ?? 'maks'}`); break;
    case 'distance': x.push(fDist(t.target_distance_m)); break;
    case 'distance_time': x.push(fDist(t.target_distance_m) + (t.target_duration_sec ? ' < ' + clock(t.target_duration_sec) : '')); break;
    case 'interval': x.push(`${s} × ${t.target_duration_sec ? d(t.target_duration_sec) : fDist(t.target_distance_m)}${t.target_rest_in_interval_sec ? ', istirahat ' + d(t.target_rest_in_interval_sec) : ''}`); break;
    default: x.push(`${s} × ${t.target_reps ?? '–'} ${unit || ''}`);
  }
  if (t.rest_sec && m !== 'interval') x.push(`istirahat ${t.rest_sec} dtk`);
  if (t.notes) x.push(t.notes);
  return x.join(' · ');
}
function resultText(se) {
  const ds = C.doneSets(se), m = se.metric_type_snapshot, mul = se.dur_mul || 1;
  if (!ds.length) return '–';
  switch (m) {
    case 'reps': return ds.map(s => s.reps ?? '✓').join(', ');
    case 'weight_reps': return ds.map(s => `${num(s.weight_kg)}kg×${s.reps ?? '?'}`).join(', ');
    case 'duration': return ds.map(s => fDur(s.duration_sec, mul)).join(', ');
    case 'distance': return fDist(ds[0].distance_m);
    case 'distance_time': return `${fDist(ds[0].distance_m)} · ${clock(ds[0].duration_sec)}`;
    case 'interval': return `${ds.length}/${se.sets.length} putaran`;
    default: return ds.map(s => num(s.custom_value)).join(', ') + ' ' + (se.unit || '');
  }
}

// ---------- save ----------
let saveT, saveBad = false;
function save(now) {
  clearTimeout(saveT);
  const run = () => persist(st).then(() => { if (saveBad) { saveBad = false; toast('Tersimpan lagi'); } })
    .catch(() => { saveBad = true; toast('Gagal menyimpan. Isianmu masih di layar, coba lagi sebentar.', true); });
  now ? run() : (saveT = setTimeout(run, 200));
}
const commit = () => { save(); render(); };
let toastT;
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = bad ? 'bad' : ''; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, bad ? 5000 : 2200); }

// ---------- helpers on state ----------
const live = () => st.sessions.find(s => s.status === 'in_progress');
const progWorkouts = pid => st.workouts.filter(w => w.program_id === pid).sort((a, b) => (a.day_number ?? 0) - (b.day_number ?? 0) || (a.week_number ?? 0) - (b.week_number ?? 0) || a.sort_order - b.sort_order);
const isRunEx = ex => ex?.category === 'cardio';
const missingEq = ex => (ex?.equipment_ids || []).filter(id => { const e = byId(st.equipment, id); return !e || !e.owned || e.availability_status !== 'available'; }).map(id => byId(st.equipment, id)?.name || '?');
const subsFor = ex => (ex.substitute_ids || []).map(exOf).filter(x => x && !x.is_archived && C.canDo(st, x));
const wsLabel = w => (w.weekdays || []).length ? w.weekdays.slice().sort().map(d => WD[d - 1]).join(', ') : 'Tanpa hari';

function reschedule(p) {
  if (p.schedule_mode === 'sequential') st.schedule = st.schedule.filter(r => !(r.program_id === p.id && (r.status === 'scheduled' || r.status === 'missed') && r.date === r.original_date));
  else st.schedule = st.schedule.filter(r => !(r.program_id === p.id && r.status === 'scheduled' && r.date >= T() && r.date === r.original_date));
  if (p.schedule_mode === 'sequential') p.length_days = Math.max(0, ...progWorkouts(p.id).map(w => w.day_number || 0)) || null;
  C.syncSchedule(st);
}
// a paused sequential program keeps its rows (they shift on resume) but they are not due
const due = r => r.status !== 'scheduled' || byId(st.programs, r.program_id)?.status === 'active';
function otherSequential(p) { return st.programs.find(q => q.id !== p.id && q.status === 'active' && q.schedule_mode === 'sequential'); }
function ensureOneSequential(p) {
  const o = otherSequential(p);
  if (!o) return true;
  if (!confirm(`Program "${o.name}" sedang aktif berurutan. Hanya satu program berurutan yang boleh aktif. Jeda program itu?`)) return false;
  C.pauseProgram(st, o); return true;
}

// ---------- timer, sound, wake lock ----------
let timer = null, ac = null, wake = null;
function unlockAudio() { if (!st.profile.settings.sound) return; try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch {} }
function beep(f = 880, ms = 180) {
  if (!ac || !st.profile.settings.sound) return;
  try { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(.3, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + ms / 1000); o.start(); o.stop(ac.currentTime + ms / 1000); } catch {}
}
const cue = kind => { beep(kind === 'work' ? 990 : 660, 260); if (st.profile.settings.vibrate) navigator.vibrate?.(250); };
async function keepAwake(on) {
  try {
    if (on && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); }
    if (!on && wake) { await wake.release(); wake = null; }
  } catch {}
}
function runPhases(phases) {
  if (!phases.length) return;
  unlockAudio(); keepAwake(true);
  timer = { phases, i: 0, endAt: Date.now() + phases[0].sec * 1000, paused: null };
  tick();
}
function stopwatch(label, onStop) { unlockAudio(); keepAwake(true); timer = { sw: true, start: Date.now(), label, onStop }; tick(); }
function nextPhase(runAfter = true) {
  const ph = timer.phases[timer.i];
  if (runAfter) ph.after?.();
  timer.i++;
  if (timer.i >= timer.phases.length) { timer = null; cue('rest'); save(); refresh(); return; }
  cue(timer.phases[timer.i].kind);
  timer.endAt = Date.now() + timer.phases[timer.i].sec * 1000; timer.paused = null;
  save(); refresh();
}
function tick() {
  const el = $('#timer');
  const s = live(); const e = $('#elapsed'); if (s && e) e.textContent = clock(Math.floor((Date.now() - new Date(s.started_at)) / 1000));
  if (!timer) { if (!el.hidden) el.hidden = true; return; }
  if (timer.sw) {
    const sec = Math.floor((Date.now() - timer.start) / 1000);
    el.className = 'work'; el.hidden = false;
    el.innerHTML = `<div class="lbl">${h(timer.label)}</div><div class="big">${clock(sec)}</div><div class="nx">Ketuk Stop saat selesai</div><div class="row"><button data-act="swStop" class="pri">■ Stop</button><button data-act="tCancel">Batal</button></div>`;
    return;
  }
  const ph = timer.phases[timer.i];
  const left = timer.paused != null ? timer.paused : Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
  if (timer.paused == null && left <= 0) return nextPhase();
  if (timer.paused == null && left <= 3 && left !== timer.lastBeep) { timer.lastBeep = left; beep(520, 90); }
  const nx = timer.phases[timer.i + 1];
  el.className = ph.kind; el.hidden = false;
  el.innerHTML = `<div class="lbl">${h(ph.label)}</div><div class="nx">${h(ph.sub || '')}</div><div class="big">${clock(left)}</div>
    <div class="nx">${nx ? 'Berikutnya: ' + h(nx.label) : 'Terakhir'}</div>
    <div class="row"><button data-act="tPause">${timer.paused != null ? '▶ Lanjut' : '❚❚ Jeda'}</button><button data-act="tSkip">Lewati ›</button><button data-act="tCancel">Stop</button></div>`;
}
function refresh() { const y = scrollY; render(); scrollTo(0, y); }

// ---------- session ops ----------
function makeSets(t, m, circuit) {
  const n = ['distance', 'distance_time'].includes(m) ? 1 : (t.target_sets || 1);
  return Array.from({ length: n }, (_, i) => ({
    set_number: i + 1, reps: t.target_reps ?? null, weight_kg: t.target_weight_kg ?? null,
    duration_sec: circuit ? circuit.work_sec : m === 'distance_time' ? null : t.target_duration_sec ?? null,
    distance_m: t.target_distance_m ?? null, custom_value: m === 'custom' ? t.target_reps ?? null : null, done: false, completed_at: null,
  }));
}
function sessionExercise(t, ex, i, circuit) {
  return { id: C.uid(), exercise_id: ex.id, name_snapshot: ex.name, metric_type_snapshot: ex.metric_type, unit: ex.custom_unit, dur_mul: durMul(ex),
    target_snapshot: clone(t), sort_order: i + 1, status: 'pending', notes: '', sets: makeSets(t, ex.metric_type, circuit) };
}
function startSession(workoutId, scheduledId) {
  const cur = live();
  if (cur) { toast('Selesaikan atau akhiri sesi yang sedang berjalan dulu.', true); return go('session'); }
  const w = workoutId && byId(st.workouts, workoutId);
  if (!scheduledId && w) scheduledId = st.schedule.find(r => r.program_workout_id === w.id && r.date === T() && r.status !== 'completed' && r.status !== 'cancelled')?.id;
  const s = { id: C.uid(), program_id: w?.program_id || null, scheduled_id: scheduledId || null, program_workout_id: w?.id || null,
    name_snapshot: w?.name || 'Latihan spontan', status: 'in_progress', started_at: C.nowISO(), date: T(), completed_at: null, duration_sec: null, notes: '',
    workout_notes: w?.notes || '', circuit: w?.circuit ? clone(w.circuit) : null, measurement_day: !!w?.is_measurement_day,
    exercises: (w?.exercises || []).slice().sort((a, b) => a.sort_order - b.sort_order).map((t, i) => sessionExercise(t, exOf(t.exercise_id) || { id: t.exercise_id, name: '(gerakan dihapus)', metric_type: 'reps' }, i, w.circuit)) };
  st.sessions.push(s); unlockAudio(); keepAwake(true); save(true); go('session');
}
function updExStatus(se) { if (se.status !== 'skipped') se.status = se.sets.length && se.sets.every(x => x.done) ? 'done' : 'pending'; }
function markSet(s, ei, si, extra = {}) {
  const se = s.exercises[ei]; if (!se) return;
  while (se.sets.length <= si) se.sets.push({ ...se.sets[se.sets.length - 1], set_number: se.sets.length + 1, done: false, completed_at: null });
  Object.assign(se.sets[si], { done: true, completed_at: C.nowISO(), ...extra });
  if (se.status === 'skipped') se.status = 'pending';
  updExStatus(se);
}
function finalize(s, status) {
  if (s.status !== 'in_progress') return;
  s.status = status; s.completed_at = C.nowISO(); s.duration_sec = C.sessionDuration(s);
  s.exercises.forEach(e => { if (e.status === 'pending') e.status = C.doneSets(e).length ? 'done' : 'skipped'; });
  const r = s.scheduled_id && byId(st.schedule, s.scheduled_id);
  if (r && status === 'completed') { r.status = 'completed'; r.session_id = s.id; }
  timer = null; keepAwake(false); save(true);
}

// ---------- charts (inline SVG) ----------
function barsChart(items, fmt = v => v) {
  if (!items.length || items.every(i => !i.v)) return empty('Belum ada data di periode ini.');
  const W = 320, H = 150, max = Math.max(...items.map(i => i.v)), bw = W / items.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${H + 18}" role="img">${items.map((it, i) => {
    const bh = max ? (it.v / max) * (H - 18) : 0, x = i * bw + bw * .15, w = bw * .7;
    return `<rect x="${x}" y="${H - bh}" width="${w}" height="${bh}" rx="3" fill="var(--acc)"><title>${h(it.l)}: ${h(fmt(it.v))}</title></rect>
      ${it.v ? `<text x="${x + w / 2}" y="${H - bh - 4}" text-anchor="middle">${h(fmt(it.v))}</text>` : ''}
      <text x="${x + w / 2}" y="${H + 13}" text-anchor="middle">${h(it.l)}</text>`;
  }).join('')}</svg>`;
}
function lineChart(pts, fmt, link) { // pts: [{date,value,href?}]
  if (!pts.length) return empty('Belum ada data.');
  const W = 320, H = 150, P = 26;
  const d0 = pts[0].date, span = Math.max(1, C.diffDays(d0, pts[pts.length - 1].date));
  let lo = Math.min(...pts.map(p => p.value)), hi = Math.max(...pts.map(p => p.value));
  if (lo === hi) { lo -= 1; hi += 1; }
  const X = d => P + (C.diffDays(d0, d) / span) * (W - 2 * P) + (pts.length === 1 ? (W - 2 * P) / 2 : 0);
  const Y = v => 12 + (1 - (v - lo) / (hi - lo)) * (H - 24);
  const tr = C.linearTrend(pts.map(p => ({ x: C.diffDays(d0, p.date), y: p.value })));
  const trend = tr ? `<line x1="${X(d0)}" y1="${Y(tr.intercept)}" x2="${X(pts[pts.length - 1].date)}" y2="${Y(tr.intercept + tr.slope * span)}" stroke="var(--mute)" stroke-dasharray="4 4"/>` : '';
  const dots = pts.map(p => { const c = `<circle cx="${X(p.date)}" cy="${Y(p.value)}" r="6" fill="var(--acc)"><title>${h(fDate(p.date))}: ${h(fmt(p.value))}</title></circle>`; return p.href ? `<a href="${h(p.href)}">${c}</a>` : c; }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H + 16}" role="img">
    <text x="2" y="${Y(hi) + 4}">${h(fmt(hi))}</text><text x="2" y="${Y(lo) + 4}">${h(fmt(lo))}</text>
    ${pts.length > 1 ? `<polyline fill="none" stroke="var(--acc)" stroke-width="2" points="${pts.map(p => X(p.date) + ',' + Y(p.value)).join(' ')}"/>` : ''}${trend}${dots}
    <text x="${P}" y="${H + 12}">${h(fShort(d0))}</text><text x="${W - P}" y="${H + 12}" text-anchor="end">${h(fShort(pts[pts.length - 1].date))}</text></svg>
    <p class="small mute">${pts.length < 3 ? 'Garis tren muncul setelah 3 data.' : 'Garis putus-putus = tren.'}${link ? ' Ketuk titik untuk membuka sesi.' : ''}</p>`;
}

// ---------- views ----------
const V = {};
const TABS = [['today', 'Hari Ini', 'M3 12l9-8 9 8M5 10v10h14V10'], ['programs', 'Program', 'M4 6h16M4 12h16M4 18h10'], ['schedule', 'Jadwal', 'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5'], ['progress', 'Progres', 'M4 20V10M10 20V4M16 20v-7M22 20H2'], ['profile', 'Profil', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6']];
const TABOF = { today: 'today', programs: 'programs', program: 'programs', workout: 'programs', pick: 'programs', usetpl: 'programs', schedule: 'schedule', progress: 'progress', history: 'progress', sd: 'progress', measures: 'progress', measure: 'progress' };

let lastRoute = '';
function render() {
  const raw = location.hash.replace(/^#\/?/, '') || 'today';
  const [r, ...a] = raw.split('/').map(decodeURIComponent);
  if (!st.profile.onboarded_at && r !== 'onboarding') return go('onboarding/0');
  const v = (V[r] || V.today)(...a);
  if (!v) return;
  document.title = v.title + ' · Latihanku';
  $('#top').innerHTML = `${v.back ? `<a href="#/${h(v.back)}" aria-label="Kembali">‹</a>` : ''}<h1>${h(v.title)}</h1>${v.right || ''}`;
  $('#view').innerHTML = v.body;
  document.body.classList.toggle('full', !!v.full);
  const tab = TABOF[r] || (r === 'onboarding' || r === 'session' || r === 'summary' ? null : 'profile');
  $('#tabs').hidden = !!v.full || r === 'onboarding';
  $('#tabs').innerHTML = TABS.map(([k, l, d]) => `<a href="#/${k}" class="${k === tab ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>${l}</a>`).join('');
  if (raw !== lastRoute) { lastRoute = raw; scrollTo(0, 0); }
  tick();
}

function banners() {
  let b = '';
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (isIOS && !standalone) b += `<div class="banner"><b>Pasang ke Layar Utama.</b> Ketuk tombol Share di Safari, lalu "Add to Home Screen", dan buka aplikasi dari ikon itu. Kalau dibuka dari Safari biasa, Safari bisa menghapus datamu otomatis.</div>`;
  const lb = st.meta.last_backup_at || st.meta.created_at;
  if ((st.sessions.length || st.measurements.length) && Date.now() - new Date(lb) > 14 * 864e5)
    b += `<div class="banner"><b>${st.meta.last_backup_at ? 'Backup terakhir lebih dari 14 hari lalu.' : 'Kamu belum pernah membuat backup.'}</b> Kalau HP hilang atau data Safari terhapus, semua catatan ikut hilang. <button class="sm" data-act="exportData">Buat backup sekarang</button></div>`;
  return b;
}

function goalCard(g) {
  const p = C.goalProgress(st, g, T(), st.profile.week_start), u = C.GOAL_TYPES[g.type]?.unit || g.unit;
  const val = v => g.type === 'time' ? clock(v) : num(v);
  return `<a class="item" href="#/goal/${h(g.id)}"><div class="grow"><b>${h(g.name)}</b>
    ${p.current == null ? '<small>Belum ada data</small>' : `${bar(p.pct)}<small>Sekarang ${h(val(p.current))} ${h(u)} · target ${h(val(g.target_value))} ${h(u)}${p.reached && g.status === 'active' ? ' · <b class="warnt">Tercapai! Ketuk untuk konfirmasi</b>' : ''}</small>`}</div>${g.status !== 'active' ? chip(g.status) : ''}</a>`;
}

V.today = () => {
  const t = T(), name = st.profile.display_name, s = live();
  let b = banners();
  b += `<p class="mute" style="margin:0">${h(fDateL(t))}</p><div class="hero">Halo${name ? ', ' + h(name) : ''}!</div>`;
  if (s) b += `<div class="card acc"><h3>Sesi sedang berjalan</h3><p>${h(s.name_snapshot)} · mulai ${new Date(s.started_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p><div class="row"><a class="btn pri" href="#/session">Lanjutkan sesi</a><button data-act="endSession">Akhiri</button></div></div>`;

  for (const p of st.programs.filter(p => p.status === 'active' && p.schedule_mode === 'sequential')) {
    const miss = st.schedule.filter(r => r.program_id === p.id && r.status === 'missed' && !r.ack);
    if (miss.length) b += `<div class="card warn"><h3>Ada ${miss.length} hari terlewat</h3><p class="small">Di "${h(p.name)}". Tidak apa-apa. Mau lanjut sesuai kalender, atau geser sisa program supaya hari yang terlewat dikerjakan mulai hari ini?</p>
      <div class="row"><button data-act="ackMissed" ${data({ p: p.id })}>Lanjut sesuai kalender</button><button class="pri" data-act="shiftProg" ${data({ p: p.id })}>Geser sisa program</button></div></div>`;
  }

  const rows = st.schedule.filter(r => r.date === t && r.status !== 'cancelled' && due(r));
  if (!st.programs.length) b += `<div class="card"><h3>Belum ada program</h3><p class="small mute">Mulai dari template atau susun programmu sendiri.</p><a class="btn pri" href="#/programs">Pilih program</a></div>`;
  else if (!rows.length) b += `<div class="card"><h3>Tidak ada jadwal hari ini</h3><p class="small mute">Mau latihan tetap? Mulai latihan spontan.</p><button data-act="spont">Latihan spontan</button></div>`;
  for (const r of rows) {
    const w = byId(st.workouts, r.program_workout_id), p = byId(st.programs, r.program_id);
    if (!w) continue;
    const dayInfo = p?.schedule_mode === 'sequential' && w.day_number ? `Hari ${w.day_number} dari ${p.length_days || '?'} · ` : '';
    if (r.rest) { b += `<div class="card"><p class="small mute">${dayInfo}${h(p?.name || '')}</p><h3>Hari istirahat</h3><p class="small">${h(w.notes)}</p><button class="sm" data-act="spont">Tetap mau latihan</button></div>`; continue; }
    const exs = w.exercises.map(x => exOf(x.exercise_id)?.name).filter(Boolean);
    b += `<div class="card ${r.status === 'completed' ? '' : 'acc'}"><p class="small mute">${dayInfo}${h(p?.name || '')}</p><h3>${h(w.name)}</h3>
      <p class="small mute">${h(exs.slice(0, 4).join(', '))}${exs.length > 4 ? ` +${exs.length - 4} lagi` : ''}</p>
      ${s?.scheduled_id === r.id ? `<a class="btn pri big" href="#/session">Sedang berjalan · lanjutkan</a>` : r.status === 'completed' ? `${chip('completed')} ${r.session_id ? `<a href="#/sd/${h(r.session_id)}">Lihat hasil</a>` : ''}`
        : `<button class="pri big" data-act="start" ${data({ w: w.id, r: r.id })}>▶ Mulai</button><p class="small" style="margin-top:8px"><a href="#/workout/${h(w.id)}" style="color:inherit">Lihat detail latihan</a></p>`}</div>`;
  }

  // measurement reminder
  const measToday = st.measurements.some(m => m.date === t);
  const measDay = rows.some(r => byId(st.workouts, r.program_workout_id)?.is_measurement_day);
  const anyMeasDays = st.workouts.some(w => w.is_measurement_day && byId(st.programs, w.program_id)?.status === 'active');
  const lastM = C.sortedMeasures(st).at(-1);
  if (!measToday && (measDay || (!anyMeasDays && (!lastM || C.diffDays(lastM.date, t) >= 7))))
    b += `<div class="card warn"><h3>${measDay ? 'Hari ini jadwal timbang' : 'Waktunya ukur mingguan'}</h3><p class="small">Timbang pagi hari setelah ke toilet, sebelum makan. Ukur lingkar perut sejajar pusar.</p><a class="btn pri" href="#/measure/new">Catat pengukuran</a></div>`;

  // week summary
  const ws = C.weekStart(t, st.profile.week_start);
  const wk = Array.from({ length: 7 }, (_, i) => C.addDays(ws, i));
  const wrows = st.schedule.filter(r => r.date >= ws && r.date <= wk[6] && !r.rest && r.status !== 'cancelled' && due(r));
  const done = wrows.filter(r => r.status === 'completed').length;
  const spont = st.sessions.filter(s => s.status === 'completed' && !s.scheduled_id && s.date >= ws && s.date <= wk[6]).length;
  b += `<h2>Minggu ini</h2><div class="card"><p><b>${done} dari ${wrows.length}</b> sesi terjadwal selesai${spont ? ` · +${spont} spontan` : ''}</p>
    <div class="dots">${wk.map(d => { const rs = wrows.filter(r => r.date === d); const c = rs.length && rs.every(r => r.status === 'completed') ? 'c' : rs.some(r => r.status === 'missed') ? 'm' : ''; return `<i class="${c} ${d === t ? 't' : ''}" title="${h(fDate(d))}">${WD[C.weekday(d) - 1]}</i>`; }).join('')}</div></div>`;

  const goals = st.goals.filter(g => g.status === 'active');
  b += `<h2>Target</h2>${goals.length ? `<div class="list">${goals.map(goalCard).join('')}</div>` : empty('Belum ada target.', '<a class="btn" href="#/goal/new">Buat target</a>')}`;

  const first = C.sortedMeasures(st)[0];
  if (lastM) {
    const d = (f) => lastM[f] != null && first[f] != null && first !== lastM ? ` <span class="small mute">(${lastM[f] - first[f] > 0 ? '+' : ''}${num(lastM[f] - first[f])} sejak ${fShort(first.date)})</span>` : '';
    b += `<h2>Pengukuran terakhir</h2><a class="item" href="#/measures"><div class="grow"><b>${lastM.weight_kg != null ? num(lastM.weight_kg) + ' kg' : '–'}${d('weight_kg')}</b><small>Lingkar perut ${lastM.waist_cm != null ? num(lastM.waist_cm) + ' cm' : '–'}${d('waist_cm')} · ${h(fDate(lastM.date))}</small></div>›</a>`;
  }
  return { title: 'Hari Ini', body: b };
};

// ----- onboarding -----
V.onboarding = (step = '0') => {
  const n = +step, P = st.profile, nav = (skip = true) => `<div class="row" style="margin-top:16px"><button class="pri big" type="submit">Lanjut</button>${skip ? `<button type="button" class="ghost" data-act="obNext" ${data({ n })}>Lewati</button>` : ''}</div>`;
  const head = `<p class="step">Langkah ${n + 1} dari 6</p>`;
  let b = '';
  if (n === 0) b = `<div class="hero">Latihanku</div><p>Aplikasi latihan pribadimu: program, jadwal, timer, catatan, dan progres.</p>
    <div class="card"><ul style="margin:0;padding-left:20px"><li><b>Tanpa login.</b> Semua data hanya tersimpan di HP ini, tidak dikirim ke mana pun.</li><li><b>Buat backup rutin</b> dari menu Profil. Kalau HP hilang atau data Safari terhapus, catatan tanpa backup tidak bisa dikembalikan.</li><li>Ini bukan alat medis. Kalau punya riwayat cedera atau penyakit jantung, konsultasi ke dokter dulu.</li></ul></div>
    <button class="pri big" data-act="obNext" ${data({ n })}>Mulai</button>`;
  if (n === 1) b = `${head}<form data-form="obName"><h2>Siapa nama panggilanmu?</h2><label>Nama panggilan<span class="hint">Dipakai untuk sapaan di layar Hari Ini.</span><input name="name" value="${h(P.display_name)}" autocomplete="nickname"></label>${nav()}</form>`;
  if (n === 2) b = `${head}<form data-form="obGoals"><h2>Apa tujuan utamamu?</h2><p class="small mute">Boleh pilih lebih dari satu. Dipakai untuk menyarankan template yang cocok.</p>
    ${Object.entries(GOALS_MAIN).map(([k, l]) => `<label class="cb"><input type="checkbox" name="g" value="${k}" ${P.main_goals.includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}${nav()}</form>`;
  if (n === 3) b = `${head}<form data-form="obEq"><h2>Alat apa yang kamu punya?</h2><p class="small mute">Gerakan dan program akan disesuaikan dengan alat ini. Tidak punya alat sama sekali? Biarkan semua kosong. Alat lain bisa ditambah nanti di Profil.</p>
    ${st.equipment.filter(e => e.is_builtin).map(e => `<label class="cb"><input type="checkbox" name="eq" value="${h(e.id)}" ${e.owned ? 'checked' : ''}> ${h(e.name)}</label>`).join('')}${nav()}</form>`;
  if (n === 4) b = `${head}<form data-form="obMeasure"><h2>Pengukuran awal</h2><p class="small mute">Titik awal untuk melihat progres. Timbang pagi hari setelah ke toilet, sebelum makan. Ukur lingkar perut sejajar pusar.</p>
    <div class="grid2"><label>Berat (kg)<input name="w" inputmode="decimal"></label><label>Lingkar perut (cm)<input name="p" inputmode="decimal"></label></div>${nav()}</form>`;
  if (n === 5) b = `${head}<h2>Pilih program</h2>${tplCards()}<button class="big ghost" data-act="obDone">Lewati, susun program sendiri nanti</button>`;
  return { title: 'Selamat datang', body: b, full: true };
};
function tplCards() {
  const goals = st.profile.main_goals || [], rec = TEMPLATES.find(tp => goals.includes(tp.goal))?.key || 'fatloss';
  const miss = TEMPLATE_EQUIPMENT.filter(id => { const e = byId(st.equipment, id); return !e?.owned || e.availability_status !== 'available'; }).map(id => byId(st.equipment, id)?.name);
  return `<form data-form="useTpl"><p class="small mute">Semua program hanya butuh matras dan lapangan lari. Intensitas naik pelan-pelan; menjelang akhir ada tes kemajuan dan ukur akhir.</p>
    ${TEMPLATES.map(tp => `<label class="opt"><input type="radio" name="type" value="${tp.key}" ${tp.key === rec ? 'checked' : ''}><b>${h(tp.name)}</b>${tp.key === rec && goals.length ? ' ' + chip('completed', 'Disarankan') : ''}<br><span class="small">${h(tp.description)}</span></label>`).join('')}
    <h3>Berapa hari?</h3><div class="seg">${TEMPLATE_DAYS.map(d => `<label><input type="radio" name="days" value="${d}" ${d === 30 ? 'checked' : ''}>${d} hari</label>`).join('')}</div>
    ${miss.length ? `<p class="warnt">Tidak ada di profilmu: ${h(miss.join(', '))}. Program tetap bisa dipakai; gerakan yang butuh alat itu diberi tanda ⚠ dan ditawari pengganti.</p>` : ''}
    <label>Tanggal mulai<input type="date" name="d" value="${T()}" required></label><button class="pri big" type="submit">Mulai program</button></form>`;
}

// ----- programs -----
V.programs = () => {
  const groups = ['active', 'paused', 'finished', 'archived'];
  let b = `<button class="pri big" data-act="newProgram">+ Buat program sendiri</button>`;
  for (const g of groups) {
    const ps = st.programs.filter(p => p.status === g);
    if (!ps.length) continue;
    const list = `<div class="list">${ps.map(p => { const ws = progWorkouts(p.id); const warn = ws.some(w => w.exercises.some(x => { const e = exOf(x.exercise_id); return e && !C.canDo(st, e); }));
      return `<a class="item" href="#/program/${h(p.id)}"><div class="grow"><b>${h(p.name)}</b><small>${ws.length} sesi · ${{ sequential: 'Berurutan', weekly: 'Mingguan', none: 'Tanpa jadwal' }[p.schedule_mode]}${p.start_date ? ' · mulai ' + h(fDate(p.start_date)) : ''}${warn ? ' · ⚠ butuh alat yang tidak ada' : ''}</small></div>${chip(p.status)}</a>`; }).join('')}</div>`;
    b += g === 'archived' ? `<details><summary>Diarsipkan (${ps.length})</summary>${list}</details>` : `<h2>${STATUS[g]}</h2>${list}`;
  }
  if (!st.programs.length) b += empty('Belum ada program. Pakai template di bawah atau buat sendiri.');
  b += `<h2>Program siap pakai</h2>${tplCards()}`;
  return { title: 'Program', body: b };
};

V.program = id => {
  const p = byId(st.programs, id);
  if (!p) return { title: 'Program', back: 'programs', body: empty('Program tidak ditemukan.') };
  const ws = progWorkouts(p.id), weeks = [...new Set(ws.map(w => w.week_number || 0))].sort((a, b) => a - b);
  const inp = (f, label, extra = '') => `<label>${label}<input data-bind="prog" ${data({ p: p.id, f })} value="${h(p[f] ?? '')}" ${extra}></label>`;
  let b = `${inp('name', 'Nama program')}
    <label>Deskripsi<textarea data-bind="prog" ${data({ p: p.id, f: 'description' })}>${h(p.description)}</textarea></label>
    <label>Mode jadwal<select data-bind="prog" ${data({ p: p.id, f: 'schedule_mode' })}>
      ${[['sequential', 'Berurutan (Hari 1–N)'], ['weekly', 'Mingguan (hari tertentu)'], ['none', 'Tanpa jadwal']].map(([v, l]) => `<option value="${v}" ${p.schedule_mode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${p.schedule_mode !== 'none' ? inp('start_date', 'Tanggal mulai', 'type="date"') : ''}
    <div class="row">${chip(p.status)}${p.status === 'active' ? `<button class="sm" data-act="progStatus" ${data({ p: p.id, s: 'pause' })}>Jeda</button>` : `<button class="sm pri" data-act="progStatus" ${data({ p: p.id, s: 'activate' })}>Aktifkan</button>`}
      ${p.status !== 'archived' ? `<button class="sm" data-act="progStatus" ${data({ p: p.id, s: 'archive' })}>Arsipkan</button>` : ''}
      <button class="sm" data-act="dupProgram" ${data({ p: p.id })}>Gandakan</button><button class="sm danger" data-act="delProgram" ${data({ p: p.id })}>Hapus</button></div>`;
  if (st.goals.length) b += `<details><summary>Target terkait</summary>${st.goals.map(g => `<label class="cb"><input type="checkbox" data-bind="goalprog" ${data({ g: g.id, p: p.id })} ${(g.program_ids || []).includes(p.id) ? 'checked' : ''}> ${h(g.name)}</label>`).join('')}</details>`;
  b += `<h2>Sesi (${ws.length})</h2>`;
  if (!ws.length) b += empty('Belum ada sesi. Tambahkan sesi, lalu isi gerakannya.');
  for (const wk of weeks) {
    const items = ws.filter(w => (w.week_number || 0) === wk);
    if (weeks.length > 1 || wk) b += `<div class="day">${wk ? 'Minggu ' + wk : 'Tanpa minggu'}</div>`;
    b += `<div class="list">${items.map(w => {
      const warn = w.exercises.some(x => { const e = exOf(x.exercise_id); return e && !C.canDo(st, e); });
      const when = p.schedule_mode === 'sequential' ? (w.day_number ? 'Hari ' + w.day_number : 'Tanpa hari') : p.schedule_mode === 'weekly' ? wsLabel(w) : '';
      return `<a class="item" href="#/workout/${h(w.id)}"><div class="grow"><b>${when ? h(when) + ' · ' : ''}${h(w.name)}</b><small>${w.is_rest_day ? 'Istirahat' : w.exercises.length + ' gerakan'}${w.circuit ? ' · sirkuit' : ''}${w.is_measurement_day ? ' · ukur tubuh' : ''}${warn ? ' · <span class="warnt">⚠ alat</span>' : ''}</small></div>›</a>`;
    }).join('')}</div>`;
  }
  b += `<div class="row" style="margin-top:12px"><button class="pri" data-act="addWorkout" ${data({ p: p.id })}>+ Tambah sesi</button>
    ${ws.length ? `<label style="margin:0" class="row">Gandakan minggu <select data-change="dupWeek" ${data({ p: p.id })}><option value="">Pilih…</option>${(weeks.some(Boolean) ? weeks : [1]).map(k => `<option value="${k}">Minggu ${k || 1}</option>`).join('')}</select></label>` : ''}</div>
    <p class="small mute">"Gandakan minggu" menyalin semua sesi satu minggu menjadi minggu baru di akhir program. Setelah itu naikkan targetnya.</p>`;
  return { title: p.name || 'Program', back: 'programs', body: b };
};

function pexFields(w, i, t, ex) {
  const m = ex?.metric_type || 'reps', mul = durMul(ex), du = mul === 60 ? 'mnt' : 'dtk';
  const f = (fld, label, k = {}) => `<label>${label}<input inputmode="decimal" data-num data-bind="pex" ${data({ w: w.id, i, f: fld, mul: k.mul || 1, ...(k.kind ? { kind: k.kind } : {}) })} value="${k.kind === 'time' ? (t[fld] ? clock(t[fld]) : '') : showNum(t[fld], k.mul || 1)}" placeholder="${k.ph || ''}"></label>`;
  const sets = f('target_sets', m === 'interval' ? 'Putaran' : 'Set'), rest = f('rest_sec', 'Istirahat (dtk)');
  const fields = {
    reps: [sets, f('target_reps', 'Repetisi', { ph: 'maks' }), rest],
    weight_reps: [sets, f('target_reps', 'Repetisi'), f('target_weight_kg', 'Beban (kg)'), rest],
    duration: [sets, f('target_duration_sec', `Durasi (${du})`, { mul, ph: 'maks' }), rest],
    distance: [f('target_distance_m', 'Jarak (km)', { mul: 1000 })],
    distance_time: [f('target_distance_m', 'Jarak (km)', { mul: 1000 }), f('target_duration_sec', 'Target waktu (mm:ss)', { kind: 'time', ph: '9:30' })],
    interval: [sets, f('target_duration_sec', `Kerja (${du})`, { mul }), f('target_distance_m', 'atau jarak (m)'), f('target_rest_in_interval_sec', `Istirahat (${du})`, { mul })],
    custom: [sets, f('target_reps', `Nilai (${ex?.custom_unit || 'satuan'})`), rest],
  }[m];
  return `<div class="grid2">${fields.join('')}</div>`;
}

V.workout = id => {
  const w = byId(st.workouts, id);
  if (!w) return { title: 'Sesi', back: 'programs', body: empty('Sesi tidak ditemukan.') };
  const p = byId(st.programs, w.program_id);
  const wb = (f, label, extra = '', v = w[f]) => `<label>${label}<input data-bind="wk" ${data({ w: w.id, f })} value="${h(v ?? '')}" ${extra}></label>`;
  let b = wb('name', 'Nama sesi');
  b += `<div class="grid2">`;
  if (p?.schedule_mode === 'sequential') b += wb('day_number', 'Hari ke-', 'inputmode="numeric" data-num');
  b += wb('week_number', 'Minggu ke- (opsional)', 'inputmode="numeric" data-num') + '</div>';
  if (p?.schedule_mode === 'weekly') b += `<p class="small" style="font-weight:600;margin-bottom:4px">Hari dalam minggu</p><div class="row" style="margin-bottom:12px">${WD.map((d, k) => `<label class="cb" style="min-height:36px"><input type="checkbox" data-bind="wkday" ${data({ w: w.id, d: k + 1 })} ${(w.weekdays || []).includes(k + 1) ? 'checked' : ''}>${d}</label>`).join('')}</div>`;
  b += `<label class="cb"><input type="checkbox" data-bind="wk" ${data({ w: w.id, f: 'is_rest_day' })} ${w.is_rest_day ? 'checked' : ''}> Hari istirahat</label>
    <label class="cb"><input type="checkbox" data-bind="wk" ${data({ w: w.id, f: 'is_measurement_day' })} ${w.is_measurement_day ? 'checked' : ''}> Hari ukur tubuh (muncul pengingat timbang)</label>
    <label class="cb"><input type="checkbox" data-bind="wkcirc" ${data({ w: w.id })} ${w.circuit ? 'checked' : ''}> Sirkuit (semua gerakan bergiliran dengan timer)</label>`;
  if (w.circuit) b += `<div class="grid2">${[['rounds', 'Putaran'], ['work_sec', 'Kerja (dtk)'], ['rest_sec', 'Istirahat (dtk)']].map(([f, l]) => `<label>${l}<input inputmode="numeric" data-num data-bind="circ" ${data({ w: w.id, f })} value="${h(w.circuit[f])}"></label>`).join('')}</div>`;
  b += `<label>Catatan sesi<textarea data-bind="wk" ${data({ w: w.id, f: 'notes' })}>${h(w.notes)}</textarea></label>`;
  if (!w.is_rest_day) {
    b += `<h2>Gerakan (${w.exercises.length})</h2>`;
    const exs = w.exercises.slice().sort((a, c) => a.sort_order - c.sort_order);
    b += exs.map(t => {
      const i = w.exercises.indexOf(t), ex = exOf(t.exercise_id), miss = missingEq(ex), subs = ex ? subsFor(ex) : [];
      return `<div class="ex"><div class="row sp"><h3 class="grow">${h(ex?.name || '(gerakan dihapus)')}</h3>
        <button class="sm" data-act="mvPex" ${data({ w: w.id, i, d: -1 })} aria-label="Naik">↑</button><button class="sm" data-act="mvPex" ${data({ w: w.id, i, d: 1 })} aria-label="Turun">↓</button><button class="sm danger" data-act="rmPex" ${data({ w: w.id, i })} aria-label="Hapus">✕</button></div>
        <p class="small mute">${h(METRIC[ex?.metric_type])} · ${h(targetText(t, ex?.metric_type, durMul(ex), ex?.custom_unit))}</p>
        ${miss.length ? `<p class="warnt">⚠ Butuh ${h(miss.join(', '))}, yang tidak tersedia.${subs.length ? '' : ' Belum ada gerakan pengganti.'}</p>${subs.map(sx => `<button class="sm" data-act="subPex" ${data({ w: w.id, i, x: sx.id })}>Ganti dengan ${h(sx.name)}</button>`).join(' ')}` : ''}
        ${w.circuit ? '<p class="small mute">Di sirkuit, durasi kerja dan jumlah putaran mengikuti pengaturan sirkuit.</p>' : pexFields(w, i, t, ex)}
        <label>Catatan<input data-bind="pex" ${data({ w: w.id, i, f: 'notes' })} value="${h(t.notes)}" placeholder="mis. per sisi"></label></div>`;
    }).join('') || empty('Belum ada gerakan.');
    b += `<a class="btn big" href="#/pick/w/${h(w.id)}">+ Tambah gerakan</a>`;
  }
  b += `<div class="row" style="margin-top:16px">${!w.is_rest_day && w.exercises.length ? `<button class="pri" data-act="start" ${data({ w: w.id })}>▶ Mulai sesi ini</button>` : ''}
    <button data-act="dupWorkout" ${data({ w: w.id })}>Gandakan sesi</button><button class="danger" data-act="delWorkout" ${data({ w: w.id })}>Hapus sesi</button></div>`;
  return { title: w.name || 'Sesi', back: 'program/' + w.program_id, body: b };
};

let pickF = { q: '', cat: '', can: true };
V.pick = (kind, id) => {
  const back = kind === 'w' ? 'workout/' + id : 'session';
  const list = st.exercises.filter(e => !e.is_archived && (!pickF.cat || e.category === pickF.cat) && (!pickF.can || C.canDo(st, e))).sort((a, b) => a.name.localeCompare(b.name));
  let b = `<input type="search" placeholder="Cari gerakan…" data-filter=".pk" value="${h(pickF.q)}" aria-label="Cari gerakan">
    <div class="row" style="margin:10px 0"><select data-change="pickCat" aria-label="Kategori" style="flex:1"><option value="">Semua kategori</option>${Object.entries(CAT).map(([k, l]) => `<option value="${k}" ${pickF.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label class="cb"><input type="checkbox" data-change="pickCan" ${pickF.can ? 'checked' : ''}> Bisa saya lakukan</label></div>
    <div class="list">${list.map(e => { const miss = missingEq(e); return `<button class="item pk" style="text-align:left;width:100%;border:0" data-act="pickEx" ${data({ k: kind, id, x: e.id })} data-name="${h(e.name.toLowerCase())}"><span class="grow"><b>${h(e.name)}</b><small>${h(CAT[e.category])} · ${h(METRIC[e.metric_type])}${miss.length ? ` · <span class="warnt">⚠ butuh ${h(miss.join(', '))}</span>` : ''}</small></span>+</button>`; }).join('') || empty('Tidak ada gerakan yang cocok.')}</div>
    <a class="btn" style="margin-top:12px" href="#/exercise/new">+ Buat gerakan baru</a>`;
  return { title: 'Pilih gerakan', back, body: b };
};

// ----- schedule -----
V.schedule = (off = '0') => {
  const o = +off || 0, t = T(), ws = C.addDays(C.weekStart(t, st.profile.week_start), 7 * o);
  const days = Array.from({ length: 7 }, (_, i) => C.addDays(ws, i));
  let b = `<div class="row sp"><a class="btn" href="#/schedule/${o - 1}" aria-label="Minggu sebelumnya">‹</a><b>${h(fShort(days[0]))} – ${h(fShort(days[6]))}${o === 0 ? ' (minggu ini)' : ''}</b><a class="btn" href="#/schedule/${o + 1}" aria-label="Minggu berikutnya">›</a></div>`;
  for (const d of days) {
    const rows = st.schedule.filter(r => r.date === d && due(r)).sort((a, c) => (byId(st.workouts, a.program_workout_id)?.day_number || 0) - (byId(st.workouts, c.program_workout_id)?.day_number || 0));
    const spont = st.sessions.filter(s => s.date === d && !s.scheduled_id && s.status !== 'in_progress');
    b += `<div class="day ${d === t ? 'today' : ''}">${h(fDate(d))}${d === t ? ' · hari ini' : ''}</div>`;
    if (!rows.length && !spont.length) { b += '<p class="small mute">—</p>'; continue; }
    b += rows.map(r => {
      const w = byId(st.workouts, r.program_workout_id), p = byId(st.programs, r.program_id);
      const name = w ? w.name : '(sesi dihapus)';
      if (r.rest) return `<div class="item"><div class="grow"><b>Istirahat</b><small>${h(p?.name || '')}</small></div></div>`;
      const acts = r.status === 'completed' ? (r.session_id ? `<a class="btn sm" href="#/sd/${h(r.session_id)}">Hasil</a>` : '')
        : r.status === 'cancelled' ? `<button class="sm" data-act="restoreRow" ${data({ r: r.id })}>Pulihkan</button>`
        : `${w ? `<button class="sm pri" data-act="start" ${data({ w: w.id, r: r.id })}>Mulai</button>` : ''}<button class="sm" data-act="doneRow" ${data({ r: r.id })}>Tandai selesai</button><button class="sm" data-act="cancelRow" ${data({ r: r.id })}>Batalkan</button>
           <label class="small" style="margin:0;flex-basis:100%">Pindah ke tanggal<input type="date" data-change="moveRow" ${data({ r: r.id })} value="${h(r.date)}"></label>`;
      return `<div class="card"><div class="row sp"><div class="grow"><b>${h(name)}</b><div class="small mute">${h(p?.name || '')}${w?.day_number && p?.schedule_mode === 'sequential' ? ' · Hari ' + w.day_number : ''}${r.date !== r.original_date ? ' · dipindah dari ' + h(fShort(r.original_date)) : ''}</div></div>${chip(r.status)}</div><div class="row" style="margin-top:8px">${acts}</div></div>`;
    }).join('');
    b += spont.map(s => `<a class="item" href="#/sd/${h(s.id)}"><div class="grow"><b>${h(s.name_snapshot)}</b><small>Spontan</small></div>${chip(s.status)}</a>`).join('');
  }
  b += `<button class="big" style="margin-top:16px" data-act="spont">+ Latihan spontan</button>`;
  return { title: 'Jadwal', body: b };
};

// ----- session -----
function setRow(s, ei, si, se) {
  const x = se.sets[si], m = se.metric_type_snapshot, mul = se.dur_mul || 1, du = mul === 60 ? 'mnt' : 'dtk';
  const inp = (f, ph, k = {}) => `<input aria-label="${h(ph)}" placeholder="${h(ph)}" ${k.kind === 'time' ? 'inputmode="numeric"' : 'inputmode="decimal" data-num'} data-bind="set" ${data({ sid: s.id, e: ei, s: si, f, mul: k.mul || 1, ...(k.kind ? { kind: k.kind } : {}) })} value="${k.kind === 'time' ? (x[f] ? clock(x[f]) : '') : showNum(x[f], k.mul || 1)}">`;
  let ins = '', play = '';
  const lab = m === 'interval' ? 'Ptr ' + (si + 1) : 'Set ' + (si + 1);
  if (s.circuit) ins = inp('reps', 'reps (opsional)');
  else switch (m) {
    case 'reps': ins = inp('reps', 'reps'); break;
    case 'weight_reps': ins = inp('weight_kg', 'kg') + inp('reps', 'reps'); break;
    case 'duration': ins = inp('duration_sec', du, { mul }); if (s.status === 'in_progress' && !x.done && x.duration_sec) play = `<button class="sm" data-act="runSet" ${data({ e: ei, s: si })} aria-label="Mulai timer">▶</button>`; break;
    case 'distance': ins = inp('distance_m', 'km', { mul: 1000 }); break;
    case 'distance_time': ins = inp('distance_m', 'km', { mul: 1000 }) + inp('duration_sec', 'mm:ss', { kind: 'time' }); if (s.status === 'in_progress' && !x.done) play = `<button class="sm" data-act="swSet" ${data({ e: ei, s: si })} aria-label="Stopwatch">⏱</button>`; break;
    case 'interval': ins = se.target_snapshot.target_duration_sec ? `<span class="small mute">${h(fDur(x.duration_sec, mul))}</span>` : inp('distance_m', 'm'); break;
    default: ins = inp('custom_value', se.unit || 'nilai');
  }
  return `<div class="set"><span class="lab">${lab}</span><div class="ins">${ins}${play}</div><button class="tick ${x.done ? 'on' : ''}" data-act="tickSet" ${data({ sid: s.id, e: ei, s: si })} aria-label="Tandai ${lab} selesai" aria-pressed="${x.done}">✓</button></div>`;
}

V.session = () => {
  const s = live();
  if (!s) return { title: 'Sesi', back: 'today', body: empty('Tidak ada sesi yang berjalan.', '<a class="btn pri" href="#/today">Ke Hari Ini</a>') };
  const doneN = s.exercises.filter(e => e.status !== 'pending').length;
  let b = `<p class="mute" style="margin:0">Waktu berjalan <b id="elapsed" class="clock">0:00</b> · ${doneN}/${s.exercises.length} gerakan</p>${bar(s.exercises.length ? doneN / s.exercises.length : 0)}`;
  if (s.workout_notes) b += `<p class="small mute">${h(s.workout_notes)}</p>`;
  if (s.circuit) {
    const c = s.circuit, names = s.exercises.filter(e => e.status !== 'skipped').map(e => e.name_snapshot);
    b += `<div class="card acc"><h3>Sirkuit</h3><p class="small">${c.rounds} putaran × ${names.length} gerakan · kerja ${c.work_sec} dtk, istirahat ${c.rest_sec} dtk. Timer otomatis pindah ke gerakan berikutnya.</p><button class="pri big" data-act="runCircuit">▶ Mulai sirkuit</button></div>`;
  }
  b += s.exercises.map((se, ei) => {
    const t = se.target_snapshot, intervalTimer = se.metric_type_snapshot === 'interval' && t.target_duration_sec && !s.circuit;
    return `<div class="ex ${se.status}"><div class="row sp"><h3 class="grow">${h(se.name_snapshot)}</h3>${se.status !== 'pending' ? chip(se.status) : ''}</div>
      <p class="small mute">Target: ${h(s.circuit ? `${s.circuit.rounds} × ${s.circuit.work_sec} dtk` : targetText(t, se.metric_type_snapshot, se.dur_mul, se.unit))}</p>
      ${intervalTimer && se.sets.some(x => !x.done) ? `<button class="pri" style="width:100%;margin-bottom:6px" data-act="runInterval" ${data({ e: ei })}>▶ Mulai interval</button>` : ''}
      ${se.status === 'skipped' ? '' : se.sets.map((_, si) => setRow(s, ei, si, se)).join('')}
      <div class="row" style="margin-top:6px">${se.status === 'skipped' ? `<button class="sm" data-act="skipEx" ${data({ e: ei })}>Batal lewati</button>` : `<button class="sm" data-act="addSet" ${data({ e: ei })}>+ Set</button><button class="sm ghost" data-act="skipEx" ${data({ e: ei })}>Lewati gerakan</button>`}
      <input style="flex:1;margin:0" placeholder="Catatan gerakan" data-bind="sexn" ${data({ e: ei })} value="${h(se.notes)}"></div></div>`;
  }).join('') || empty('Belum ada gerakan. Tambahkan gerakan yang mau kamu lakukan.');
  b += `<a class="btn big" href="#/pick/s/${h(s.id)}">+ Tambah gerakan</a>
    <label style="margin-top:14px">Catatan sesi<textarea data-bind="sessn">${h(s.notes)}</textarea></label>
    <button class="pri big" data-act="finish">✓ Selesai latihan</button>`;
  return { title: s.name_snapshot, body: b, full: true, right: `<button data-act="endSession">Akhiri</button>` };
};

function exTable(s, editable) {
  return s.exercises.map((se, ei) => `<div class="ex ${se.status}"><div class="row sp"><h3 class="grow">${h(se.name_snapshot)}</h3>${se.status === 'done' && se.sets.some(x => !x.done) ? chip('skipped', 'Sebagian') : chip(se.status)}</div>
    <p class="small"><span class="mute">Target:</span> ${h(s.circuit ? `${s.circuit.rounds} × ${s.circuit.work_sec} dtk` : targetText(se.target_snapshot, se.metric_type_snapshot, se.dur_mul, se.unit))}<br><span class="mute">Hasil:</span> <b>${h(resultText(se))}</b></p>
    ${se.notes ? `<p class="small mute">${h(se.notes)}</p>` : ''}
    ${editable && se.status !== 'skipped' ? `<details><summary class="small">Edit hasil</summary>${se.sets.map((_, si) => setRow(s, ei, si, se)).join('')}</details>` : ''}</div>`).join('');
}

V.summary = id => {
  const s = byId(st.sessions, id);
  if (!s) return { title: 'Ringkasan', back: 'today', body: empty('Sesi tidak ditemukan.') };
  const done = s.exercises.filter(e => e.status === 'done').length, skip = s.exercises.filter(e => e.status === 'skipped').length;
  let b = `<div class="card acc"><div class="hero" style="margin:0">${s.status === 'completed' ? 'Mantap, selesai! 💪' : 'Sesi disimpan'}</div><p>${h(s.name_snapshot)}</p>
    <div class="tiles" style="margin:0"><div class="tile" style="background:rgba(0,0,0,.2)"><b>${fTotal(C.sessionDuration(s))}</b><span style="color:inherit">durasi</span></div><div class="tile" style="background:rgba(0,0,0,.2)"><b>${done}/${s.exercises.length}</b><span style="color:inherit">gerakan selesai${skip ? ` · ${skip} dilewati` : ''}</span></div></div></div>`;
  if (s.measurement_day && !st.measurements.some(m => m.date === T())) b += `<div class="card warn"><h3>Hari ini jadwal ukur tubuh</h3><a class="btn pri" href="#/measure/new">Catat berat & lingkar perut</a></div>`;
  b += `<h2>Target vs hasil</h2>${exTable(s, false)}<div class="row"><a class="btn pri" href="#/today">Ke Hari Ini</a><a class="btn" href="#/progress">Lihat progres</a></div>`;
  return { title: 'Ringkasan', body: b, full: true };
};

V.sd = id => {
  const s = byId(st.sessions, id);
  if (!s) return { title: 'Detail sesi', back: 'history', body: empty('Sesi tidak ditemukan atau sudah dihapus.') };
  if (s.status === 'in_progress') { go('session'); return null; }
  let b = `<p class="mute">${h(fDateL(s.date))} · ${chip(s.status)} · ${fTotal(C.sessionDuration(s))}</p>
    ${exTable(s, true)}<label>Catatan sesi<textarea data-bind="hnote" ${data({ sid: s.id })}>${h(s.notes)}</textarea></label>
    <button class="danger" data-act="delSession" ${data({ sid: s.id })}>Hapus sesi ini</button>`;
  return { title: s.name_snapshot, back: 'history', body: b };
};

// ----- progress -----
let period = { d: 30, from: null, to: null };
function periodRange() {
  const t = T();
  if (period.d) return [C.addDays(t, -(period.d - 1)), t];
  return [period.from || C.addDays(t, -29), period.to || t];
}
let perfEx = null;
V.progress = () => {
  const [from, to] = periodRange(), s = C.stats(st, from, to);
  const plabel = `${fShort(from)} – ${fShort(to)}`;
  let b = `<div class="seg">${[[7, '7 hari'], [30, '30 hari'], [90, '90 hari'], [0, 'Kustom']].map(([d, l]) => `<button class="sm ${period.d === d ? 'on' : ''}" data-act="period" ${data({ d })}>${l}</button>`).join('')}</div>`;
  if (!period.d) b += `<div class="grid2"><label>Dari<input type="date" data-change="pfrom" value="${from}"></label><label>Sampai<input type="date" data-change="pto" value="${to}"></label></div>`;
  b += `<p class="small mute">Periode: ${h(plabel)}. Hanya sesi berstatus selesai yang dihitung.</p>
    <div class="tiles"><div class="tile"><b>${s.sessions}</b><span>sesi selesai</span></div><div class="tile"><b>${s.consistency == null ? '–' : Math.round(s.consistency * 100) + '%'}</b><span>konsistensi jadwal</span></div>
    <div class="tile"><b>${fTotal(s.duration_sec)}</b><span>total durasi</span></div><div class="tile"><b>${s.active_days}</b><span>hari aktif</span></div>
    <div class="tile"><b>${s.distance_m ? fDist(s.distance_m) : '–'}</b><span>total jarak lari</span></div><div class="tile"><b>${st.goals.filter(g => g.status === 'achieved').length}</b><span>target tercapai (semua waktu)</span></div></div>
    <div class="row"><a class="btn grow" href="#/history">Riwayat latihan</a><a class="btn grow" href="#/measures">Pengukuran tubuh</a></div>`;
  const weeks = [];
  for (let w = C.weekStart(from, st.profile.week_start); w <= to; w = C.addDays(w, 7)) {
    const ss = C.completedIn(st, w, C.addDays(w, 6));
    weeks.push({ l: fShort(w), v: ss.length, m: Math.round(ss.reduce((a, x) => a + (C.sessionDuration(x) || 0), 0) / 60) });
  }
  b += `<h2>Sesi per minggu</h2>${barsChart(weeks.map(w => ({ l: w.l, v: w.v })))}<h2>Durasi per minggu</h2>${barsChart(weeks.map(w => ({ l: w.l, v: w.m })), v => v + 'm')}`;
  b += `<h2>Berat badan</h2>${lineChart(C.measureSeries(st, 'weight_kg', from, to), v => num(v) + ' kg')}<h2>Lingkar perut</h2>${lineChart(C.measureSeries(st, 'waist_cm', from, to), v => num(v) + ' cm')}`;
  const withData = [...new Map(st.sessions.filter(x => x.status === 'completed').flatMap(x => x.exercises.filter(e => C.bestInSession(e) != null).map(e => [e.exercise_id, e.name_snapshot]))).entries()];
  b += `<h2>Performa gerakan</h2>`;
  if (!withData.length) b += empty('Belum ada data. Selesaikan latihan dulu.');
  else {
    if (!withData.some(([k]) => k === perfEx)) perfEx = withData[0][0];
    const ser = C.perfSeries(st, perfEx, from, to), m = ser[0]?.metric;
    const fmt = v => m === 'distance_time' ? clock(v) : m === 'duration' ? fDur(v) : m === 'distance' ? fDist(v) : m === 'weight_reps' ? num(v) + ' kg' : m === 'interval' ? v + ' ptr' : num(v);
    b += `<select data-change="perfEx" aria-label="Pilih gerakan">${withData.map(([k, n]) => `<option value="${h(k)}" ${k === perfEx ? 'selected' : ''}>${h(exOf(k)?.name || n)}</option>`).join('')}</select>
      <p class="small mute">${m === 'distance_time' ? 'Waktu tercepat per sesi (makin rendah makin baik).' : 'Hasil terbaik per sesi.'}</p>${lineChart(ser.map(p => ({ ...p, href: '#/sd/' + p.session_id })), fmt, true)}`;
  }
  return { title: 'Progres', body: b };
};

let histF = { p: '', s: '', from: '', to: '', n: 30 };
V.history = () => {
  const all = st.sessions.filter(s => (!histF.p || s.program_id === histF.p) && (!histF.s || s.status === histF.s) && (!histF.from || s.date >= histF.from) && (!histF.to || s.date <= histF.to))
    .sort((a, b) => a.started_at < b.started_at ? 1 : -1);
  let b = `<div class="grid2"><label>Program<select data-change="hist" data-k="p"><option value="">Semua</option>${st.programs.map(p => `<option value="${h(p.id)}" ${histF.p === p.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>
    <label>Status<select data-change="hist" data-k="s"><option value="">Semua</option>${['completed', 'abandoned', 'in_progress'].map(k => `<option value="${k}" ${histF.s === k ? 'selected' : ''}>${STATUS[k]}</option>`).join('')}</select></label>
    <label>Dari<input type="date" data-change="hist" data-k="from" value="${h(histF.from)}"></label><label>Sampai<input type="date" data-change="hist" data-k="to" value="${h(histF.to)}"></label></div>`;
  b += all.length ? `<div class="list">${all.slice(0, histF.n).map(s => `<a class="item" href="#/${s.status === 'in_progress' ? 'session' : 'sd/' + h(s.id)}"><div class="grow"><b>${h(s.name_snapshot)}</b><small>${h(fDate(s.date))} · ${fTotal(C.sessionDuration(s))} · ${s.exercises.filter(e => e.status === 'done').length}/${s.exercises.length} gerakan</small></div>${chip(s.status)}</a>`).join('')}</div>
    ${all.length > histF.n ? `<button class="big" style="margin-top:10px" data-act="histMore">Muat 30 lagi (${all.length - histF.n} tersisa)</button>` : ''}` : empty('Belum ada riwayat latihan.', '<a class="btn" href="#/today">Ke Hari Ini</a>');
  return { title: 'Riwayat', back: 'progress', body: b };
};

// ----- measurements -----
V.measures = () => {
  const ms = C.sortedMeasures(st), first = ms[0];
  let b = `<a class="btn pri big" href="#/measure/new">+ Catat pengukuran</a><p class="small mute" style="margin-top:8px">Timbang pagi hari setelah ke toilet, sebelum makan. Ukur lingkar perut sejajar pusar.</p>`;
  if (!ms.length) return { title: 'Pengukuran tubuh', back: 'progress', body: b + empty('Belum ada pengukuran.') };
  b += `<div class="list">${ms.slice().reverse().map(m => {
    const prev = ms[ms.indexOf(m) - 1];
    const d = (f, u) => m[f] == null ? null : `${MEAS[f][0]} <b>${num(m[f])} ${u}</b>${prev?.[f] != null ? ` <span class="mute">(${m[f] - prev[f] > 0 ? '+' : ''}${num(m[f] - prev[f])} dari sebelumnya${first !== prev && first[f] != null ? `, ${m[f] - first[f] > 0 ? '+' : ''}${num(m[f] - first[f])} dari awal` : ''})</span>` : ''}`;
    return `<a class="item" href="#/measure/${h(m.id)}"><div class="grow"><b>${h(fDate(m.date))}</b><small>${Object.entries(MEAS).map(([f, [, u]]) => d(f, u)).filter(Boolean).join('<br>') || '–'}</small></div>›</a>`;
  }).join('')}</div>`;
  return { title: 'Pengukuran tubuh', back: 'progress', body: b };
};
V.measure = id => {
  const m = id === 'new' ? { date: T() } : byId(st.measurements, id);
  if (!m) return { title: 'Pengukuran', back: 'measures', body: empty('Tidak ditemukan.') };
  const b = `<form data-form="measure"><input type="hidden" name="id" value="${h(m.id || '')}"><label>Tanggal<input type="date" name="date" value="${h(m.date)}" required></label>
    <div class="grid2">${Object.entries(MEAS).map(([f, [l, u]]) => `<label>${l} (${u})<input name="${f}" inputmode="decimal" value="${h(showNum(m[f]))}"></label>`).join('')}</div>
    <label>Catatan<input name="notes" value="${h(m.notes || '')}"></label><button class="pri big" type="submit">Simpan</button></form>
    ${m.id ? `<button class="danger" style="margin-top:12px" data-act="delMeasure" ${data({ id: m.id })}>Hapus pengukuran</button>` : ''}`;
  return { title: m.id ? 'Edit pengukuran' : 'Pengukuran baru', back: 'measures', body: b };
};

// ----- goals -----
V.goals = () => {
  const order = ['active', 'paused', 'achieved', 'cancelled'];
  let b = `<a class="btn pri big" href="#/goal/new">+ Target baru</a>`;
  for (const s of order) { const gs = st.goals.filter(g => g.status === s); if (gs.length) b += `<h2>${STATUS[s] || 'Dibatalkan'}</h2><div class="list">${gs.map(goalCard).join('')}</div>`; }
  if (!st.goals.length) b += empty('Belum ada target. Contoh: berat badan 65 kg, lari 5 km, atau 30 push-up.');
  return { title: 'Target', back: 'profile', body: b };
};
V.goal = id => {
  const g = id === 'new' ? { type: 'body_weight', direction: 'decrease', start_date: T(), status: 'active', program_ids: [] } : byId(st.goals, id);
  if (!g) return { title: 'Target', back: 'goals', body: empty('Tidak ditemukan.') };
  const exs = st.exercises.filter(e => !e.is_archived).sort((a, b) => a.name.localeCompare(b.name));
  const show = types => `data-for="${types}"`;
  const tv = g.type === 'time' ? (g.target_value ? clock(g.target_value) : '') : showNum(g.target_value);
  const sv = g.type === 'time' ? (g.start_value ? clock(g.start_value) : '') : showNum(g.start_value);
  let b = '';
  if (g.id) {
    const p = C.goalProgress(st, g, T(), st.profile.week_start), rate = C.weightRate(g, p.start);
    b += `<div class="card">${p.current == null ? '<p><b>Belum ada data.</b> Progres dihitung otomatis dari sesi atau pengukuran.</p>' : `${bar(p.pct)}<p>Sekarang <b>${g.type === 'time' ? clock(p.current) : num(p.current)}</b> · awal ${g.type === 'time' ? clock(p.start) : num(p.start)} · target ${g.type === 'time' ? clock(g.target_value) : num(g.target_value)} ${h(C.GOAL_TYPES[g.type].unit)}</p>`}
      ${rate > 1 ? `<p class="warnt">⚠ Butuh turun ${num(rate)} kg per minggu. Laju yang aman 0,5–1 kg per minggu. Pertimbangkan tenggat yang lebih panjang.</p>` : ''}
      ${p.reached && g.status === 'active' ? `<p><b>Target ini sudah tercapai!</b></p><button class="pri" data-act="goalStatus" ${data({ g: g.id, s: 'achieved' })}>Tandai tercapai</button>` : ''}</div>
      <div class="row" style="margin-bottom:12px">${chip(g.status)}${g.status === 'active' ? `<button class="sm" data-act="goalStatus" ${data({ g: g.id, s: 'paused' })}>Jeda</button><button class="sm" data-act="goalStatus" ${data({ g: g.id, s: 'achieved' })}>Tandai tercapai</button><button class="sm" data-act="goalStatus" ${data({ g: g.id, s: 'cancelled' })}>Batalkan</button>` : `<button class="sm" data-act="goalStatus" ${data({ g: g.id, s: 'active' })}>Aktifkan lagi</button>`}<button class="sm danger" data-act="delGoal" ${data({ g: g.id })}>Hapus</button></div>`;
  }
  b += `<form data-form="goal" data-t="${h(g.type)}"><input type="hidden" name="id" value="${h(g.id || '')}">
    <label>Jenis target<select name="type" data-change="goalType">${Object.entries(C.GOAL_TYPES).map(([k, v]) => `<option value="${k}" ${g.type === k ? 'selected' : ''}>${v.label} (${v.unit})</option>`).join('')}</select></label>
    <label>Nama target<input name="name" value="${h(g.name || '')}" placeholder="mis. Berat 65 kg" required></label>
    <label ${show('reps distance time weight')}>Gerakan<select name="exercise_id"><option value="">Pilih…</option>${exs.map(e => `<option value="${h(e.id)}" ${g.exercise_id === e.id ? 'selected' : ''}>${h(e.name)}</option>`).join('')}</select></label>
    <label ${show('body_measure')}>Ukuran<select name="measure_field">${Object.entries(MEAS).filter(([f]) => f !== 'weight_kg').map(([f, [l]]) => `<option value="${f}" ${g.measure_field === f ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label ${show('frequency duration')}>Periode<select name="period"><option value="week" ${g.period !== 'month' ? 'selected' : ''}>Per minggu</option><option value="month" ${g.period === 'month' ? 'selected' : ''}>Per bulan</option></select></label>
    <div class="grid2"><label>Nilai target<span class="hint" ${show('time')}>Format mm:ss</span><input name="target_value" inputmode="decimal" value="${h(tv)}" required></label>
    <label ${show('reps distance time weight body_weight body_measure')}>Nilai awal (opsional)<span class="hint">Kosongkan untuk memakai data pertama.</span><input name="start_value" inputmode="decimal" value="${h(sv)}"></label></div>
    <label>Arah<select name="direction"><option value="decrease" ${g.direction === 'decrease' ? 'selected' : ''}>Turun (makin kecil makin baik)</option><option value="increase" ${g.direction !== 'decrease' ? 'selected' : ''}>Naik (makin besar makin baik)</option></select></label>
    <div class="grid2"><label>Mulai<input type="date" name="start_date" value="${h(g.start_date || T())}" required></label><label>Tenggat (opsional)<input type="date" name="due_date" value="${h(g.due_date || '')}"></label></div>
    ${st.programs.length ? `<details><summary>Program terkait</summary>${st.programs.map(p => `<label class="cb"><input type="checkbox" name="prog" value="${h(p.id)}" ${(g.program_ids || []).includes(p.id) ? 'checked' : ''}> ${h(p.name)}</label>`).join('')}</details>` : ''}
    <label>Catatan<input name="notes" value="${h(g.notes || '')}"></label><button class="pri big" type="submit">Simpan target</button></form>`;
  return { title: g.id ? g.name : 'Target baru', back: 'goals', body: b };
};

// ----- profile & settings -----
V.profile = () => {
  const P = st.profile, S = P.settings;
  const sel = (k, opts, v) => `<select data-bind="pref" ${data({ k })}>${opts.map(([o, l]) => `<option value="${o}" ${v === o ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  let b = `<div class="hero">${h(P.display_name || 'Profil')}</div><div class="list">
    ${[['profileedit', 'Edit profil', 'Nama, tinggi, pengalaman, tujuan'], ['equipment', 'Peralatan', st.equipment.filter(e => e.owned).map(e => e.name).join(', ') || 'Tanpa alat'], ['goals', 'Target', st.goals.filter(g => g.status === 'active').length + ' aktif'], ['exercises', 'Daftar gerakan', st.exercises.filter(e => !e.is_archived).length + ' gerakan'], ['measures', 'Pengukuran tubuh', st.measurements.length + ' catatan'], ['history', 'Riwayat latihan', st.sessions.filter(s => s.status === 'completed').length + ' sesi selesai']]
      .map(([r, l, s]) => `<a class="item" href="#/${r}"><div class="grow"><b>${l}</b><small>${h(s)}</small></div>›</a>`).join('')}</div>
    <h2>Pengaturan</h2><div class="card">
      <label>Awal minggu${sel('week_start', [['monday', 'Senin'], ['sunday', 'Minggu']], P.week_start)}</label>
      <label>Tema${sel('theme', [['system', 'Ikut sistem'], ['light', 'Terang'], ['dark', 'Gelap']], S.theme)}</label>
      <label class="cb"><input type="checkbox" data-bind="pref" data-k="sound" ${S.sound ? 'checked' : ''}> Bunyi timer</label>
      <label class="cb"><input type="checkbox" data-bind="pref" data-k="vibrate" ${S.vibrate ? 'checked' : ''}> Getar timer <span class="small mute">(tidak didukung di iPhone)</span></label></div>
    <h2>Data & backup</h2><div class="card"><p class="small">Semua data hanya ada di HP ini. Backup terakhir: <b>${st.meta.last_backup_at ? h(fDateL(C.localDay(st.meta.last_backup_at))) : 'belum pernah'}</b>.</p>
      <div class="row"><button class="pri" data-act="exportData">Ekspor backup</button><label class="btn" style="margin:0">Impor backup<input type="file" accept="application/json,.json" data-change="importData" hidden></label></div>
      <p class="small mute" style="margin-top:8px">Simpan file backup ke Files atau Google Drive. Untuk pindah HP, impor file itu di HP baru.</p></div>
    <button class="danger" data-act="wipe">Hapus semua data</button>
    <p class="small mute" style="margin-top:16px">Latihanku v${VERSION}. Bukan alat medis; tidak untuk diagnosis.</p>`;
  return { title: 'Profil', body: b };
};
V.profileedit = () => {
  const P = st.profile;
  return { title: 'Edit profil', back: 'profile', body: `<form data-form="profile">
    <label>Nama panggilan<span class="hint">Untuk sapaan di layar Hari Ini.</span><input name="display_name" value="${h(P.display_name)}"></label>
    <div class="grid2"><label>Tahun lahir<span class="hint">Opsional.</span><input name="birth_year" inputmode="numeric" value="${h(P.birth_year ?? '')}"></label>
    <label>Tinggi (cm)<span class="hint">Opsional.</span><input name="height_cm" inputmode="decimal" value="${h(showNum(P.height_cm))}"></label></div>
    <label>Pengalaman olahraga<span class="hint">Membantu memilih template yang pas.</span><select name="experience"><option value="">–</option>${[['beginner', 'Pemula'], ['intermediate', 'Menengah'], ['advanced', 'Lanjut']].map(([k, l]) => `<option value="${k}" ${P.experience === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="small" style="font-weight:600;margin-bottom:0">Tujuan utama</p>${Object.entries(GOALS_MAIN).map(([k, l]) => `<label class="cb"><input type="checkbox" name="g" value="${k}" ${P.main_goals.includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}
    <p class="small mute">Berat badan dicatat di Pengukuran tubuh, bukan di profil, supaya riwayatnya tersimpan.</p>
    <button class="pri big" type="submit">Simpan</button></form>` };
};

V.equipment = () => {
  const owned = st.equipment.filter(e => e.owned);
  let b = `<p class="small mute">Daftar ini dipakai untuk menyaring gerakan dan menandai program yang butuh alat yang tidak kamu punya. Mengubahnya tidak mengubah riwayat.</p>
    <div class="card"><b>${owned.length ? 'Alat yang kamu punya: ' + h(owned.map(e => e.name).join(', ')) : 'Saat ini: tanpa alat (bodyweight)'}</b></div>`;
  for (const [cat, label] of Object.entries(EQCAT)) {
    const es = st.equipment.filter(e => e.category === cat);
    if (!es.length) continue;
    b += `<h2>${label}</h2>${es.map(e => `<div class="item"><label class="cb grow"><input type="checkbox" data-bind="eqown" ${data({ id: e.id })} ${e.owned ? 'checked' : ''}> ${h(e.name)}${e.quantity ? ` ×${e.quantity}` : ''}</label>
      ${e.owned ? `<select style="width:auto;margin:0" data-bind="eqavail" ${data({ id: e.id })}><option value="available">Tersedia</option><option value="temporarily_unavailable" ${e.availability_status !== 'available' ? 'selected' : ''}>Tidak tersedia sementara</option></select>` : ''}
      ${e.is_builtin ? '' : `<a class="btn sm" href="#/equip/${h(e.id)}">Edit</a>`}</div>`).join('')}`;
  }
  b += `<a class="btn big" style="margin-top:14px" href="#/equip/new">+ Tambah alat sendiri</a>`;
  return { title: 'Peralatan', back: 'profile', body: b };
};
V.equip = id => {
  const e = id === 'new' ? { category: 'custom', owned: true } : byId(st.equipment, id);
  if (!e) return { title: 'Alat', back: 'equipment', body: empty('Tidak ditemukan.') };
  return { title: e.id ? e.name : 'Alat baru', back: 'equipment', body: `<form data-form="equip"><input type="hidden" name="id" value="${h(e.id || '')}">
    <label>Nama alat<input name="name" value="${h(e.name || '')}" required></label>
    <label>Kategori<select name="category">${Object.entries(EQCAT).map(([k, l]) => `<option value="${k}" ${e.category === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="grid2"><label>Jumlah (opsional)<input name="quantity" inputmode="numeric" value="${h(e.quantity ?? '')}"></label></div>
    <label>Catatan<input name="notes" value="${h(e.notes || '')}"></label><button class="pri big" type="submit">Simpan</button></form>
    ${e.id ? `<button class="danger" style="margin-top:12px" data-act="delEquip" ${data({ id: e.id })}>Hapus alat</button>` : ''}` };
};

let exF = { cat: '', can: false, arch: false };
V.exercises = () => {
  const list = st.exercises.filter(e => e.is_archived === exF.arch && (!exF.cat || e.category === exF.cat) && (!exF.can || C.canDo(st, e))).sort((a, b) => a.name.localeCompare(b.name));
  return { title: 'Daftar gerakan', back: 'profile', body: `<a class="btn pri big" href="#/exercise/new">+ Gerakan baru</a>
    <input type="search" style="margin-top:10px" placeholder="Cari…" data-filter=".exi" aria-label="Cari gerakan">
    <div class="row" style="margin:10px 0"><select data-change="exCat" style="flex:1" aria-label="Kategori"><option value="">Semua kategori</option>${Object.entries(CAT).map(([k, l]) => `<option value="${k}" ${exF.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label class="cb"><input type="checkbox" data-change="exCan" ${exF.can ? 'checked' : ''}> Bisa saya lakukan</label><label class="cb"><input type="checkbox" data-change="exArch" ${exF.arch ? 'checked' : ''}> Arsip</label></div>
    <div class="list">${list.map(e => { const miss = missingEq(e); return `<a class="item exi" data-name="${h(e.name.toLowerCase())}" href="#/exercise/${h(e.id)}"><div class="grow"><b>${h(e.name)}</b><small>${h(CAT[e.category])} · ${h(METRIC[e.metric_type])}${e.is_builtin ? '' : ' · buatanmu'}${miss.length ? ` · <span class="warnt">⚠ ${h(miss.join(', '))}</span>` : ''}</small></div>›</a>`; }).join('') || empty('Tidak ada gerakan.')}</div>` };
};
V.exercise = id => {
  const e = id === 'new' ? { category: 'bodyweight', metric_type: 'reps', equipment_ids: [], substitute_ids: [] } : exOf(id);
  if (!e) return { title: 'Gerakan', back: 'exercises', body: empty('Tidak ditemukan.') };
  if (e.is_builtin) return { title: e.name, back: 'exercises', body: `<div class="card"><p>${h(CAT[e.category])} · ${h(METRIC[e.metric_type])}</p><p><b>Alat:</b> ${h(e.equipment_ids.map(i => byId(st.equipment, i)?.name).join(', ') || 'Tanpa alat')}</p>
    <p><b>Pengganti:</b> ${h(e.substitute_ids.map(i => exOf(i)?.name).filter(Boolean).join(', ') || '–')}</p>${e.instructions ? `<p>${h(e.instructions)}</p>` : ''}</div>
    <p class="small mute">Gerakan bawaan tidak bisa diedit, tapi bisa digandakan menjadi gerakan sendiri.</p><button class="pri" data-act="dupEx" ${data({ id: e.id })}>Duplikat jadi gerakan sendiri</button>` };
  const used = st.sessions.some(s => s.exercises.some(x => x.exercise_id === e.id)) || st.workouts.some(w => w.exercises.some(x => x.exercise_id === e.id));
  return { title: e.id ? e.name : 'Gerakan baru', back: 'exercises', body: `<form data-form="exercise"><input type="hidden" name="id" value="${h(e.id || '')}">
    <label>Nama<input name="name" value="${h(e.name || '')}" required></label>
    <div class="grid2"><label>Kategori<select name="category">${Object.entries(CAT).map(([k, l]) => `<option value="${k}" ${e.category === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Jenis metrik<select name="metric_type">${Object.entries(METRIC).map(([k, l]) => `<option value="${k}" ${e.metric_type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <label>Satuan (untuk metrik bebas)<input name="custom_unit" value="${h(e.custom_unit || '')}" placeholder="mis. lantai"></label>
    <details><summary>Alat yang dibutuhkan</summary>${st.equipment.map(q => `<label class="cb"><input type="checkbox" name="eq" value="${h(q.id)}" ${e.equipment_ids.includes(q.id) ? 'checked' : ''}> ${h(q.name)}</label>`).join('')}</details>
    <details><summary>Gerakan pengganti</summary>${st.exercises.filter(x => x.id !== e.id && !x.is_archived).sort((a, b) => a.name.localeCompare(b.name)).map(x => `<label class="cb"><input type="checkbox" name="sub" value="${h(x.id)}" ${e.substitute_ids.includes(x.id) ? 'checked' : ''}> ${h(x.name)}</label>`).join('')}</details>
    <label>Deskripsi<input name="description" value="${h(e.description || '')}"></label><label>Instruksi<textarea name="instructions">${h(e.instructions || '')}</textarea></label>
    <button class="pri big" type="submit">Simpan</button></form>
    ${e.id ? `<div class="row" style="margin-top:12px"><button data-act="archEx" ${data({ id: e.id })}>${e.is_archived ? 'Keluarkan dari arsip' : 'Arsipkan'}</button>${used ? '<span class="small mute">Sudah dipakai di program/riwayat, jadi hanya bisa diarsipkan.</span>' : `<button class="danger" data-act="delEx" ${data({ id: e.id })}>Hapus</button>`}</div>` : ''}` };
};

// ---------- actions ----------
const A = {};
A.obNext = d => { const n = +d.n + 1; n > 5 ? A.obDone() : go('onboarding/' + n); };
A.obDone = () => { st.profile.onboarded_at = C.nowISO(); save(true); go('today'); };
A.start = d => startSession(d.w, d.r);
A.spont = () => startSession(null, null);
A.ackMissed = d => { C.ackMissed(st, d.p); commit(); };
A.shiftProg = d => { const n = C.shiftSequential(st, d.p); toast(`Sisa program digeser ${n} hari.`); commit(); };
A.newProgram = () => { const t = C.nowISO(), p = { id: C.uid(), name: 'Program baru', description: '', template_key: null, schedule_mode: 'weekly', start_date: T(), length_days: null, status: 'active', created_at: t, updated_at: t }; st.programs.push(p); save(); go('program/' + p.id); };
A.progStatus = d => {
  const p = byId(st.programs, d.p);
  if (d.s === 'pause') C.pauseProgram(st, p);
  if (d.s === 'archive') { if (!confirm('Arsipkan program ini? Jadwal yang belum dikerjakan akan dihapus. Riwayat tetap tersimpan.')) return; p.status = 'archived'; st.schedule = st.schedule.filter(r => !(r.program_id === p.id && r.status === 'scheduled')); }
  if (d.s === 'activate') {
    if (p.schedule_mode === 'sequential' && !ensureOneSequential(p)) return;
    if (p.status === 'paused') C.resumeProgram(st, p); else { p.status = 'active'; if (!p.start_date) p.start_date = T(); }
  }
  C.syncSchedule(st); commit();
};
A.dupProgram = d => {
  const p = byId(st.programs, d.p), np = { ...clone(p), id: C.uid(), name: p.name + ' (salinan)', status: 'paused', paused_at: null, start_date: T(), created_at: C.nowISO() };
  st.programs.push(np);
  progWorkouts(p.id).forEach(w => st.workouts.push({ ...clone(w), id: C.uid(), program_id: np.id, exercises: w.exercises.map(x => ({ ...clone(x), id: C.uid() })) }));
  toast('Program digandakan (dijeda). Aktifkan kalau mau dipakai.'); save(); go('program/' + np.id);
};
A.delProgram = d => {
  const p = byId(st.programs, d.p);
  if (!confirm(`Hapus "${p.name}"? Jadwal yang belum dikerjakan ikut terhapus. Sesi yang sudah selesai tetap ada di riwayat. Tindakan ini tidak bisa dibatalkan.`)) return;
  st.programs = st.programs.filter(x => x.id !== p.id); st.workouts = st.workouts.filter(w => w.program_id !== p.id);
  st.schedule = st.schedule.filter(r => !(r.program_id === p.id && r.status !== 'completed'));
  st.goals.forEach(g => g.program_ids = (g.program_ids || []).filter(x => x !== p.id));
  save(); go('programs');
};
A.addWorkout = d => {
  const p = byId(st.programs, d.p), ws = progWorkouts(p.id), t = C.nowISO();
  const w = { id: C.uid(), program_id: p.id, name: 'Sesi baru', week_number: ws.at(-1)?.week_number || null, day_number: p.schedule_mode === 'sequential' ? Math.max(0, ...ws.map(x => x.day_number || 0)) + 1 : null,
    weekdays: [], is_rest_day: false, is_measurement_day: false, sort_order: ws.length + 1, notes: '', circuit: null, exercises: [], created_at: t, updated_at: t };
  st.workouts.push(w); reschedule(p); save(); go('workout/' + w.id);
};
A.dupWorkout = d => {
  const w = byId(st.workouts, d.w), p = byId(st.programs, w.program_id), ws = progWorkouts(p.id);
  const n = { ...clone(w), id: C.uid(), name: w.name + ' (salinan)', day_number: w.day_number ? Math.max(...ws.map(x => x.day_number || 0)) + 1 : null, exercises: w.exercises.map(x => ({ ...clone(x), id: C.uid() })) };
  st.workouts.push(n); reschedule(p); save(); go('workout/' + n.id);
};
A.delWorkout = d => {
  const w = byId(st.workouts, d.w);
  if (!confirm(`Hapus sesi "${w.name}" dari program? Riwayat yang sudah selesai tetap ada.`)) return;
  st.workouts = st.workouts.filter(x => x.id !== w.id); st.schedule = st.schedule.filter(r => !(r.program_workout_id === w.id && r.status !== 'completed'));
  reschedule(byId(st.programs, w.program_id)); save(); go('program/' + w.program_id);
};
A.mvPex = d => {
  const w = byId(st.workouts, d.w), arr = w.exercises.slice().sort((a, b) => a.sort_order - b.sort_order), it = w.exercises[+d.i], k = arr.indexOf(it), j = k + +d.d;
  if (j < 0 || j >= arr.length) return;
  [arr[k], arr[j]] = [arr[j], arr[k]]; arr.forEach((x, n) => x.sort_order = n + 1); commit();
};
A.rmPex = d => { const w = byId(st.workouts, d.w); w.exercises.splice(+d.i, 1); w.exercises.sort((a, b) => a.sort_order - b.sort_order).forEach((x, n) => x.sort_order = n + 1); commit(); };
A.subPex = d => { const w = byId(st.workouts, d.w); w.exercises[+d.i].exercise_id = d.x; toast('Gerakan diganti.'); commit(); };
A.pickEx = d => {
  const ex = exOf(d.x), miss = missingEq(ex);
  if (miss.length && !confirm(`${ex.name} butuh ${miss.join(', ')}, yang tidak tersedia di profilmu. Tetap tambahkan?`)) return;
  if (d.k === 'w') {
    const w = byId(st.workouts, d.id);
    w.exercises.push({ ...defaultTarget(ex), sort_order: w.exercises.length + 1 }); save(); go('workout/' + w.id);
  } else {
    const s = byId(st.sessions, d.id);
    if (!s || s.status !== 'in_progress') return go('today');
    const t = defaultTarget(ex); s.exercises.push(sessionExercise(t, ex, s.exercises.length, s.circuit)); save(); go('session');
  }
};

// schedule rows
A.doneRow = d => { const r = byId(st.schedule, d.r); r.status = 'completed'; toast('Ditandai selesai (tanpa catatan hasil).'); commit(); };
A.cancelRow = d => { byId(st.schedule, d.r).status = 'cancelled'; commit(); };
A.restoreRow = d => { const r = byId(st.schedule, d.r); r.status = r.date < T() && !r.rest ? 'missed' : 'scheduled'; commit(); };

// session
A.tickSet = d => {
  const s = byId(st.sessions, d.sid); if (!s) return;
  const se = s.exercises[+d.e], x = se.sets[+d.s];
  if (x.done) { x.done = false; x.completed_at = null; updExStatus(se); return commit(); }
  markSet(s, +d.e, +d.s);
  const rest = se.target_snapshot.rest_sec, more = s.exercises.some(e => e.status !== 'skipped' && e.sets.some(q => !q.done));
  if (s.status === 'in_progress' && !s.circuit && rest > 0 && more) runPhases([{ label: 'Istirahat', sub: se.name_snapshot, sec: rest, kind: 'rest' }]);
  commit();
};
A.addSet = d => { const s = live(), se = s.exercises[+d.e], last = se.sets.at(-1) || makeSets(se.target_snapshot, se.metric_type_snapshot, s.circuit)[0]; se.sets.push({ ...last, set_number: se.sets.length + 1, done: false, completed_at: null }); updExStatus(se); commit(); };
A.skipEx = d => { const se = live().exercises[+d.e]; se.status = se.status === 'skipped' ? 'pending' : 'skipped'; updExStatus(se); commit(); };
A.runSet = d => {
  const s = live(), ei = +d.e, si = +d.s, se = s.exercises[ei], sid = s.id;
  const ph = [{ label: se.name_snapshot, sub: 'Set ' + (si + 1), sec: se.sets[si].duration_sec, kind: 'work', after: () => markSet(byId(st.sessions, sid), ei, si) }];
  if (se.target_snapshot.rest_sec) ph.push({ label: 'Istirahat', sub: se.name_snapshot, sec: se.target_snapshot.rest_sec, kind: 'rest' });
  runPhases(ph);
};
A.swSet = d => { const s = live(), ei = +d.e, si = +d.s, sid = s.id; stopwatch(s.exercises[ei].name_snapshot, sec => markSet(byId(st.sessions, sid), ei, si, { duration_sec: sec })); };
A.swStop = () => { const sec = Math.floor((Date.now() - timer.start) / 1000), f = timer.onStop; timer = null; f(sec); cue('rest'); save(); refresh(); };
A.runInterval = d => {
  const s = live(), ei = +d.e, se = s.exercises[ei], t = se.target_snapshot, sid = s.id, ph = [];
  se.sets.forEach((x, si) => {
    if (x.done) return;
    if (ph.length && t.target_rest_in_interval_sec) ph.push({ label: 'Istirahat', sub: se.name_snapshot, sec: t.target_rest_in_interval_sec, kind: 'rest' });
    ph.push({ label: se.name_snapshot, sub: `Putaran ${si + 1} dari ${se.sets.length}`, sec: x.duration_sec || t.target_duration_sec, kind: 'work', after: () => markSet(byId(st.sessions, sid), ei, si) });
  });
  runPhases(ph);
};
A.runCircuit = () => {
  const s = live(), c = s.circuit, sid = s.id, ph = [];
  const exs = s.exercises.map((e, i) => [e, i]).filter(([e]) => e.status !== 'skipped');
  for (let r = 0; r < c.rounds; r++) for (const [e, i] of exs) {
    if (e.sets[r]?.done) continue;
    if (ph.length && c.rest_sec) ph.push({ label: 'Istirahat', sub: `Putaran ${r + 1} dari ${c.rounds}`, sec: c.rest_sec, kind: 'rest' });
    ph.push({ label: e.name_snapshot, sub: `Putaran ${r + 1} dari ${c.rounds}`, sec: c.work_sec, kind: 'work', after: () => markSet(byId(st.sessions, sid), i, r, { duration_sec: c.work_sec }) });
  }
  if (!ph.length) return toast('Semua putaran sudah selesai.');
  runPhases(ph);
};
A.tPause = () => { if (timer.paused != null) { timer.endAt = Date.now() + timer.paused * 1000; timer.paused = null; } else timer.paused = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000)); tick(); };
A.tSkip = () => nextPhase(true);
A.tCancel = () => { timer = null; tick(); };
A.finish = (d, b) => {
  const s = live(); if (!s || b.disabled) return;
  b.disabled = true;
  const pending = s.exercises.filter(e => e.status === 'pending' && !C.doneSets(e).length).length;
  if (pending && !confirm(`${pending} gerakan belum dikerjakan dan akan dicatat sebagai dilewati. Selesaikan sesi?`)) { b.disabled = false; return; }
  finalize(s, 'completed'); go('summary/' + s.id);
};
A.endSession = () => {
  const s = live(); if (!s) return;
  if (confirm('Akhiri sesi sekarang dan simpan hasil sejauh ini sebagai "tidak selesai"?\n\nOK = simpan, Batal = pilihan lain')) { finalize(s, 'abandoned'); toast('Disimpan sebagai tidak selesai.'); return go('sd/' + s.id); }
  if (confirm('Buang sesi ini? Semua isian sesi ini akan hilang dan tidak bisa dikembalikan.')) { timer = null; keepAwake(false); st.sessions = st.sessions.filter(x => x.id !== s.id); save(true); go('today'); }
};
A.delSession = d => {
  const s = byId(st.sessions, d.sid);
  const affected = st.goals.filter(g => g.status === 'active' && (['frequency', 'duration', 'habit'].includes(g.type) || s.exercises.some(e => e.exercise_id === g.exercise_id))).map(g => g.name);
  if (!confirm(`Hapus sesi ${s.name_snapshot} (${fDate(s.date)})? Statistik periode yang mencakup tanggal itu akan berubah${affected.length ? ', begitu juga progres target: ' + affected.join(', ') : ''}. Tidak bisa dibatalkan.`)) return;
  st.sessions = st.sessions.filter(x => x.id !== s.id);
  const r = st.schedule.find(x => x.session_id === s.id); if (r) { r.session_id = null; r.status = r.date < T() ? 'missed' : 'scheduled'; }
  save(); go('history');
};

// progress & filters
A.period = d => { period.d = +d.d; refresh(); };
A.histMore = () => { histF.n += 30; refresh(); };

// goals, measures, equipment, exercises
A.goalStatus = d => { const g = byId(st.goals, d.g); g.status = d.s; g.achieved_at = d.s === 'achieved' ? C.nowISO() : null; g.updated_at = C.nowISO(); commit(); };
A.delGoal = d => { if (!confirm('Hapus target ini? Riwayat latihan tidak ikut terhapus.')) return; st.goals = st.goals.filter(g => g.id !== d.g); save(); go('goals'); };
A.delMeasure = d => { if (!confirm('Hapus pengukuran ini? Tidak bisa dibatalkan.')) return; st.measurements = st.measurements.filter(m => m.id !== d.id); save(); go('measures'); };
A.delEquip = d => {
  const e = byId(st.equipment, d.id);
  const inUse = st.workouts.some(w => byId(st.programs, w.program_id)?.status === 'active' && w.exercises.some(x => exOf(x.exercise_id)?.equipment_ids.includes(e.id)));
  if (!confirm(`${inUse ? 'Alat ini dipakai gerakan di program aktif; gerakan itu akan ditandai ⚠. ' : ''}Hapus "${e.name}"?`)) return;
  st.equipment = st.equipment.filter(x => x.id !== e.id); st.exercises.forEach(x => x.equipment_ids = x.equipment_ids.filter(i => i !== e.id)); save(); go('equipment');
};
A.dupEx = d => { const e = exOf(d.id), n = { ...clone(e), id: C.uid(), key: null, name: e.name + ' (saya)', is_builtin: false, created_at: C.nowISO() }; st.exercises.push(n); save(); go('exercise/' + n.id); };
A.archEx = d => { const e = exOf(d.id); e.is_archived = !e.is_archived; commit(); };
A.delEx = d => { if (!confirm('Hapus gerakan ini? Tidak bisa dibatalkan.')) return; st.exercises = st.exercises.filter(e => e.id !== d.id); st.exercises.forEach(x => x.substitute_ids = x.substitute_ids.filter(i => i !== d.id)); save(); go('exercises'); };

// data
A.exportData = async () => {
  const name = `workout-backup-${T()}.json`, file = new File([C.exportBackup(st)], name, { type: 'application/json' });
  try {
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    st.meta.last_backup_at = C.nowISO(); save(true); toast('Backup dibuat. Simpan filenya di tempat aman.'); refresh();
  } catch (e) { if (e.name !== 'AbortError') toast('Gagal membuat backup.', true); }
};
A.wipe = () => {
  if (prompt('Semua data (program, riwayat, pengukuran, target) akan dihapus dari HP ini dan tidak bisa dikembalikan tanpa backup.\n\nKetik HAPUS untuk melanjutkan.') !== 'HAPUS') return toast('Dibatalkan.');
  timer = null; st = initialState(); save(true); go('onboarding/0');
};

// ---------- change handlers ----------
const CH = {};
CH.dupWeek = el => {
  const k = +el.value; if (!k && el.value !== '0') return;
  const p = byId(st.programs, el.dataset.p), ws = progWorkouts(p.id);
  if (!ws.some(w => w.week_number)) ws.forEach(w => w.week_number = 1);
  const src = ws.filter(w => (w.week_number || 1) === (k || 1)), nk = Math.max(...ws.map(w => w.week_number || 1)) + 1;
  const off = Math.max(0, ...ws.map(w => w.day_number || 0)) - Math.min(...src.map(w => w.day_number || 1)) + 1;
  src.forEach(w => st.workouts.push({ ...clone(w), id: C.uid(), week_number: nk, day_number: w.day_number ? w.day_number + off : null, exercises: w.exercises.map(x => ({ ...clone(x), id: C.uid() })) }));
  reschedule(p); toast(`Minggu ${nk} dibuat. Naikkan targetnya di tiap sesi.`); commit();
};
CH.moveRow = el => { const r = byId(st.schedule, el.dataset.r); if (!el.value) return; r.date = el.value; r.status = r.date < T() && !r.rest ? 'missed' : 'scheduled'; toast('Jadwal dipindah ke ' + fDate(r.date)); commit(); };
CH.pickCat = el => { pickF.cat = el.value; refresh(); };
CH.pickCan = el => { pickF.can = el.checked; refresh(); };
CH.exCat = el => { exF.cat = el.value; refresh(); };
CH.exCan = el => { exF.can = el.checked; refresh(); };
CH.exArch = el => { exF.arch = el.checked; refresh(); };
CH.pfrom = el => { period.from = el.value; refresh(); };
CH.pto = el => { period.to = el.value; refresh(); };
CH.perfEx = el => { perfEx = el.value; refresh(); };
CH.hist = el => { histF[el.dataset.k] = el.value; histF.n = 30; refresh(); };
CH.goalType = el => { const f = el.form; f.dataset.t = el.value; showFor(f); const gt = C.GOAL_TYPES[el.value]; f.direction.value = gt.dir; };
CH.importData = async el => {
  const file = el.files[0]; if (!file) return;
  try {
    const next = C.parseBackup(await file.text()), s = C.backupSummary(next);
    if (!confirm(`Impor backup ini?\n\nIsinya: ${s.programs} program, ${s.sessions} sesi selesai, ${s.measurements} pengukuran, ${s.goals} target.\n\nSemua data di HP ini sekarang akan DIGANTI dengan isi backup.`)) return;
    timer = null; st = next; C.syncSchedule(st); save(true); applyTheme(); toast('Backup berhasil diimpor.'); go('today');
  } catch (e) { toast(e.message || 'Gagal membaca file.', true); }
  el.value = '';
};
function showFor(form) { form.querySelectorAll('[data-for]').forEach(x => x.hidden = !x.dataset.for.split(' ').includes(form.dataset.t)); }

// ---------- binders (inputs edit state in place; no re-render while typing) ----------
function readVal(el) {
  if (el.type === 'checkbox') return el.checked;
  const raw = el.value.trim();
  if (el.dataset.kind === 'time') return parseClock(raw);
  if (el.hasAttribute('data-num')) { if (!raw) return null; const n = Number(raw.replace(',', '.')); return Number.isFinite(n) ? Math.round(n * (+el.dataset.mul || 1) * 1000) / 1000 : null; }
  return el.value;
}
const B = {};
B.prog = (el, v) => {
  const p = byId(st.programs, el.dataset.p), f = el.dataset.f;
  if (f === 'schedule_mode' && v === 'sequential' && p.status === 'active' && !ensureOneSequential(p)) { el.value = p.schedule_mode; return; }
  if (f === 'schedule_mode') st.schedule = st.schedule.filter(r => !(r.program_id === p.id && r.status !== 'completed'));
  p[f] = v; p.updated_at = C.nowISO();
  if (['schedule_mode', 'start_date'].includes(f)) { reschedule(p); refresh(); }
  if (f === 'name') $('#top h1').textContent = v;
};
B.wk = (el, v) => {
  const w = byId(st.workouts, el.dataset.w), f = el.dataset.f;
  w[f] = f === 'day_number' || f === 'week_number' ? (v == null ? null : Math.max(1, Math.round(v))) : v; w.updated_at = C.nowISO();
  if (['day_number', 'week_number', 'is_rest_day'].includes(f)) { reschedule(byId(st.programs, w.program_id)); if (f === 'is_rest_day') refresh(); }
  if (f === 'name') $('#top h1').textContent = v;
};
B.wkday = el => { const w = byId(st.workouts, el.dataset.w), d = +el.dataset.d; w.weekdays = el.checked ? [...new Set([...(w.weekdays || []), d])] : (w.weekdays || []).filter(x => x !== d); reschedule(byId(st.programs, w.program_id)); };
B.wkcirc = el => { const w = byId(st.workouts, el.dataset.w); w.circuit = el.checked ? { rounds: 3, work_sec: 40, rest_sec: 20 } : null; refresh(); };
B.circ = (el, v) => { const w = byId(st.workouts, el.dataset.w); w.circuit[el.dataset.f] = Math.max(1, Math.round(v || 1)); };
B.pex = (el, v) => { const w = byId(st.workouts, el.dataset.w); w.exercises[+el.dataset.i][el.dataset.f] = v; w.updated_at = C.nowISO(); };
B.goalprog = el => { const g = byId(st.goals, el.dataset.g), p = el.dataset.p; g.program_ids = el.checked ? [...new Set([...(g.program_ids || []), p])] : (g.program_ids || []).filter(x => x !== p); };
B.set = (el, v) => { const s = byId(st.sessions, el.dataset.sid), x = s.exercises[+el.dataset.e].sets[+el.dataset.s]; x[el.dataset.f] = v; };
B.sexn = (el, v) => { live().exercises[+el.dataset.e].notes = v; };
B.sessn = (el, v) => { live().notes = v; };
B.hnote = (el, v) => { byId(st.sessions, el.dataset.sid).notes = v; };
B.pref = (el, v) => {
  const k = el.dataset.k;
  if (k === 'week_start') st.profile.week_start = v; else st.profile.settings[k] = v;
  if (k === 'theme') applyTheme();
};
B.eqown = el => { const e = byId(st.equipment, el.dataset.id); e.owned = el.checked; if (el.checked) e.availability_status = 'available'; refresh(); };
B.eqavail = el => { byId(st.equipment, el.dataset.id).availability_status = el.value; refresh(); };

// ---------- forms ----------
const nOrNull = v => { const s = String(v ?? '').trim(); if (!s) return null; const n = Number(s.replace(',', '.')); return Number.isFinite(n) ? n : null; };
const F = {};
F.obName = fd => { st.profile.display_name = fd.get('name').trim(); save(); go('onboarding/2'); };
F.obGoals = fd => { st.profile.main_goals = fd.getAll('g'); save(); go('onboarding/3'); };
F.obEq = fd => { const ids = fd.getAll('eq'); st.equipment.forEach(e => { if (e.is_builtin) e.owned = ids.includes(e.id); }); save(); go('onboarding/4'); };
F.obMeasure = fd => {
  const w = nOrNull(fd.get('w')), p = nOrNull(fd.get('p'));
  if (w != null || p != null) st.measurements.push({ id: C.uid(), date: T(), weight_kg: w, waist_cm: p, hip_cm: null, chest_cm: null, arm_cm: null, thigh_cm: null, notes: 'Pengukuran awal', created_at: C.nowISO(), updated_at: C.nowISO() });
  save(); go('onboarding/5');
};
F.useTpl = fd => {
  const { program, workouts } = buildTemplate(`${fd.get('type')}-${fd.get('days')}`, fd.get('d') || T());
  if (!ensureOneSequential(program)) return;
  st.programs.push(program); st.workouts.push(...workouts); C.syncSchedule(st);
  if (!st.profile.onboarded_at) st.profile.onboarded_at = C.nowISO();
  toast('Program dibuat. Selamat berlatih!'); save(true); go('today');
};
F.measure = (fd, form) => {
  const v = {}; for (const f of Object.keys(MEAS)) v[f] = nOrNull(fd.get(f));
  if (Object.values(v).every(x => x == null)) return toast('Isi minimal satu angka.', true);
  const odd = [];
  if (v.weight_kg != null && (v.weight_kg < 30 || v.weight_kg > 300)) odd.push(`berat ${v.weight_kg} kg`);
  for (const f of Object.keys(MEAS).filter(f => f !== 'weight_kg')) if (v[f] != null && (v[f] < 40 || v[f] > 200)) odd.push(`${MEAS[f][0].toLowerCase()} ${v[f]} cm`);
  if (odd.length && !confirm(`Angka ini tidak biasa: ${odd.join(', ')}. Yakin benar?`)) return;
  const id = fd.get('id'), t = C.nowISO();
  if (id) Object.assign(byId(st.measurements, id), v, { date: fd.get('date'), notes: fd.get('notes'), updated_at: t });
  else st.measurements.push({ id: C.uid(), ...v, date: fd.get('date'), notes: fd.get('notes'), created_at: t, updated_at: t });
  toast('Pengukuran disimpan.'); save(); go('measures');
};
F.goal = fd => {
  const type = fd.get('type'), isTime = type === 'time';
  const val = k => isTime ? parseClock(fd.get(k)) : nOrNull(fd.get(k));
  const g = { name: fd.get('name').trim(), type, exercise_id: fd.get('exercise_id') || null, measure_field: type === 'body_measure' ? fd.get('measure_field') : null,
    period: ['frequency', 'duration'].includes(type) ? fd.get('period') : null, direction: fd.get('direction'), start_value: val('start_value'), target_value: val('target_value'),
    unit: C.GOAL_TYPES[type].unit, start_date: fd.get('start_date'), due_date: fd.get('due_date') || null, program_ids: fd.getAll('prog'), notes: fd.get('notes'), updated_at: C.nowISO() };
  if (g.target_value == null) return toast('Isi nilai target.', true);
  if (['reps', 'distance', 'time', 'weight'].includes(type) && !g.exercise_id) return toast('Pilih gerakan untuk target ini.', true);
  const id = fd.get('id');
  if (id) Object.assign(byId(st.goals, id), g); else st.goals.push({ id: C.uid(), status: 'active', achieved_at: null, created_at: C.nowISO(), ...g });
  const saved = id ? byId(st.goals, id) : st.goals.at(-1), rate = C.weightRate(saved, C.goalProgress(st, saved).start);
  toast(rate > 1 ? `Disimpan. ⚠ Butuh ${num(rate)} kg/minggu; yang aman 0,5–1 kg/minggu.` : 'Target disimpan.', rate > 1); save(); go('goal/' + saved.id);
};
F.profile = fd => {
  Object.assign(st.profile, { display_name: fd.get('display_name').trim(), birth_year: nOrNull(fd.get('birth_year')), height_cm: nOrNull(fd.get('height_cm')), experience: fd.get('experience') || null, main_goals: fd.getAll('g'), updated_at: C.nowISO() });
  toast('Profil disimpan.'); save(); go('profile');
};
F.equip = fd => {
  const id = fd.get('id'), v = { name: fd.get('name').trim(), category: fd.get('category'), quantity: nOrNull(fd.get('quantity')), notes: fd.get('notes'), updated_at: C.nowISO() };
  if (id) Object.assign(byId(st.equipment, id), v); else st.equipment.push({ id: C.uid(), key: null, is_builtin: false, owned: true, availability_status: 'available', created_at: C.nowISO(), ...v });
  save(); go('equipment');
};
F.exercise = fd => {
  const id = fd.get('id'), v = { name: fd.get('name').trim(), category: fd.get('category'), metric_type: fd.get('metric_type'), custom_unit: fd.get('custom_unit') || null,
    equipment_ids: fd.getAll('eq'), substitute_ids: fd.getAll('sub'), description: fd.get('description'), instructions: fd.get('instructions'), updated_at: C.nowISO() };
  if (id) Object.assign(exOf(id), v); else st.exercises.push({ id: C.uid(), key: null, is_builtin: false, is_archived: false, created_at: C.nowISO(), ...v });
  toast('Gerakan disimpan.'); save(); history.back();
};

// ---------- events ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const f = A[b.dataset.act]; if (!f) return;
  e.preventDefault(); f(b.dataset, b, e);
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.bind && B[el.dataset.bind]) { B[el.dataset.bind](el, readVal(el)); save(); return; }
  if (el.dataset.change && CH[el.dataset.change]) CH[el.dataset.change](el);
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.filter) { const q = el.value.toLowerCase().trim(); if (el.dataset.filter === '.pk') pickF.q = q; document.querySelectorAll(el.dataset.filter).forEach(x => x.hidden = q && !x.dataset.name.includes(q)); return; }
  // text fields save while typing so nothing is lost if the app closes
  if (el.dataset.bind && el.type !== 'checkbox' && el.tagName !== 'SELECT' && el.type !== 'date' && B[el.dataset.bind]) { B[el.dataset.bind](el, readVal(el)); save(); }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault(); F[f.dataset.form](new FormData(f), f);
});
document.addEventListener('visibilitychange', () => {
  if (!st) return;
  if (document.hidden) return save(true);
  const before = st.schedule.length; C.syncSchedule(st);
  if (live()) keepAwake(true);
  navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); // iPhone often resumes the app without reloading it
  if (st.schedule.length !== before || lastRoute === 'today') refresh();
});
new MutationObserver(() => document.querySelectorAll('form[data-t]').forEach(showFor)).observe($('#view'), { childList: true });

function applyTheme() { const t = st.profile.settings.theme; if (t === 'system') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t; }

async function boot() {
  try { st = await load(); }
  catch { $('#view').innerHTML = '<div class="card warn"><h3>Penyimpanan tidak bisa dibuka</h3><p>Browser ini memblokir penyimpanan (misalnya mode Private di Safari). Buka aplikasi dari ikon di layar utama, atau matikan mode Private.</p></div>'; return; }
  st = st ? C.migrate(st) : initialState();
  C.syncSchedule(st); save(true); applyTheme();
  navigator.storage?.persist?.();
  addEventListener('hashchange', render);
  render();
  setInterval(tick, 250);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
    // a new version took over: reload once to use it, but never in the middle of a running timer
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !timer) location.reload(); });
  }
}
boot();
