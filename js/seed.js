// Built-in equipment, exercises and the 30-day template. Built-in ids are stable so backups stay compatible.
import { uid, nowISO, SCHEMA, addDays } from './core.js';

const EQ = [
  ['matras', 'Matras', 'accessory'], ['lapangan', 'Lapangan / lintasan lari', 'location'],
  ['dumbbell', 'Dumbbell', 'weight'], ['barbell', 'Barbell + plate', 'weight'], ['band', 'Resistance band', 'accessory'],
  ['kettlebell', 'Kettlebell', 'weight'], ['pullup', 'Pull-up bar', 'accessory'], ['bench', 'Bench', 'accessory'],
  ['treadmill', 'Treadmill', 'cardio'], ['sepeda', 'Sepeda statis', 'cardio'], ['skipping', 'Jump rope', 'cardio'],
  ['mesin', 'Mesin gym', 'weight'],
];

// key, name, category, metric, equipment keys, substitute keys, instructions
const EX = [
  ['pushup_lutut', 'Push-up lutut', 'bodyweight', 'reps', [], ['pushup'], 'Lutut di lantai, badan lurus dari lutut ke kepala.'],
  ['pushup', 'Push-up', 'bodyweight', 'reps', [], ['pushup_lutut'], 'Tangan selebar bahu, badan lurus, dada turun hampir menyentuh lantai.'],
  ['pushup_diamond', 'Diamond push-up', 'bodyweight', 'reps', [], ['pushup'], 'Jari telunjuk dan jempol membentuk segitiga di bawah dada.'],
  ['pike_pushup', 'Pike push-up', 'bodyweight', 'reps', [], ['pushup'], 'Pinggul tinggi membentuk huruf V terbalik, kepala turun ke arah lantai.'],
  ['plank', 'Plank', 'bodyweight', 'duration', ['matras'], [], 'Bertumpu pada lengan bawah, perut dikencangkan, pinggul jangan turun.'],
  ['side_plank', 'Side plank', 'bodyweight', 'duration', ['matras'], ['plank'], 'Durasi per sisi.'],
  ['shoulder_tap', 'Plank shoulder tap', 'bodyweight', 'duration', ['matras'], ['plank'], 'Posisi push-up, sentuh bahu bergantian tanpa memutar pinggul.'],
  ['dead_bug', 'Dead bug', 'bodyweight', 'reps', ['matras'], ['leg_raise'], 'Repetisi per sisi. Punggung bawah tetap menempel ke lantai.'],
  ['superman', 'Superman hold', 'bodyweight', 'duration', ['matras'], [], 'Tengkurap, angkat lengan dan kaki bersamaan, tahan.'],
  ['squat', 'Squat', 'bodyweight', 'reps', [], [], 'Kaki selebar bahu, pinggul turun sampai paha sejajar lantai.'],
  ['jump_squat', 'Jump squat', 'bodyweight', 'reps', [], ['squat'], 'Squat lalu lompat, mendarat pelan.'],
  ['reverse_lunge', 'Reverse lunge', 'bodyweight', 'reps', [], ['squat'], 'Repetisi per kaki. Langkah ke belakang, lutut belakang hampir menyentuh lantai.'],
  ['glute_bridge', 'Glute bridge', 'bodyweight', 'reps', ['matras'], [], 'Telentang, angkat pinggul sampai lurus dengan paha.'],
  ['sl_glute_bridge', 'Single-leg glute bridge', 'bodyweight', 'reps', ['matras'], ['glute_bridge'], 'Repetisi per kaki.'],
  ['wall_sit', 'Wall sit', 'bodyweight', 'duration', [], ['squat'], 'Punggung menempel tembok atau tiang, paha sejajar lantai.'],
  ['calf_raise', 'Calf raise', 'bodyweight', 'reps', [], [], 'Jinjit pelan lalu turun.'],
  ['leg_raise', 'Leg raise', 'bodyweight', 'reps', ['matras'], ['dead_bug'], 'Telentang, angkat kaki lurus, turunkan pelan tanpa menyentuh lantai.'],
  ['bicycle', 'Bicycle crunch', 'bodyweight', 'reps', ['matras'], ['dead_bug'], 'Siku ke lutut berlawanan, hitung tiap sisi.'],
  ['burpee', 'Burpee', 'bodyweight', 'duration', [], ['jump_squat'], 'Squat, tendang kaki ke belakang, push-up opsional, lompat.'],
  ['mountain_climber', 'Mountain climber', 'bodyweight', 'duration', [], ['high_knees'], 'Posisi push-up, tarik lutut bergantian ke dada dengan cepat.'],
  ['high_knees', 'High knees', 'cardio', 'duration', [], ['jumping_jack'], 'Lari di tempat, lutut setinggi pinggul.'],
  ['jumping_jack', 'Jumping jack', 'cardio', 'duration', [], ['high_knees'], ''],
  ['lari_jalan', 'Lari–jalan selang-seling', 'cardio', 'interval', ['lapangan'], ['jalan_cepat'], 'Kerja = lari pelan, istirahat = jalan.'],
  ['lari_santai', 'Lari santai', 'cardio', 'duration', ['lapangan'], ['jalan_cepat'], 'Kecepatan yang masih bisa sambil ngobrol.'],
  ['lari_jauh', 'Lari jauh pelan', 'cardio', 'duration', ['lapangan'], ['jalan_cepat'], 'Durasi lebih penting dari kecepatan. Boleh diselingi jalan.'],
  ['sprint', 'Interval sprint', 'cardio', 'interval', ['lapangan'], ['high_knees'], 'Lari cepat sejauh target, lalu jalan/jogging untuk pulih. 1 putaran lapangan = 400 m.'],
  ['tes_lari', 'Tes lari 1,6 km', 'cardio', 'distance_time', ['lapangan'], [], '4 putaran lapangan secepat yang kamu bisa. Catat waktunya.'],
  ['lari_jarak', 'Lari (jarak)', 'cardio', 'distance', ['lapangan'], ['jalan_cepat'], ''],
  ['jalan_cepat', 'Jalan cepat', 'cardio', 'duration', [], [], 'Bisa di mana saja.'],
  ['stretching', 'Stretching', 'mobility', 'duration', [], [], 'Hamstring, paha depan, betis, child\'s pose, cobra. Tahan 20–30 detik tiap gerakan.'],
];

export function initialState() {
  const t = nowISO();
  return {
    meta: { schema_version: SCHEMA, last_backup_at: null, created_at: t },
    profile: { id: uid(), display_name: '', birth_year: null, height_cm: null, experience: null, main_goals: [], week_start: 'monday', onboarded_at: null,
      settings: { sound: true, vibrate: true, theme: 'system' }, created_at: t, updated_at: t },
    equipment: EQ.map(([key, name, category]) => ({ id: 'eq-' + key, key, name, category, is_builtin: true, owned: false, availability_status: 'available', quantity: null, notes: '', created_at: t, updated_at: t })),
    exercises: EX.map(([key, name, category, metric_type, eq, sub, instructions]) => ({
      id: 'ex-' + key, key, name, category, metric_type, custom_unit: null, description: '', instructions,
      equipment_ids: eq.map(k => 'eq-' + k), substitute_ids: sub.map(k => 'ex-' + k), is_builtin: true, is_archived: false, created_at: t, updated_at: t })),
    goals: [], programs: [], workouts: [], schedule: [], sessions: [], measurements: [],
  };
}

// ---- Template: Program 30 Hari Kurangi Lemak Perut ----
const r = (w, a) => a[Math.min(w, a.length - 1)];
const pe = (key, t) => ({ id: uid(), exercise_id: 'ex-' + key, target_sets: null, target_reps: null, target_duration_sec: null, target_rest_in_interval_sec: null, target_distance_m: null, target_weight_kg: null, rest_sec: null, notes: '', ...t });
const WARM = 'Pemanasan 5 menit: jogging pelan, putar lengan dan pinggul, 10 jumping jack. Tutup dengan pendinginan dan stretching 5 menit.';

const DAYS = {
  A: w => ({ name: 'Kekuatan atas + core', ex: [
    pe(r(w, ['pushup_lutut', 'pushup', 'pushup', 'pushup_diamond']), { target_sets: r(w, [3, 3, 4, 4]), target_reps: r(w, [8, 8, 10, 8]), rest_sec: r(w, [60, 60, 45, 45]) }),
    pe('pike_pushup', { target_sets: r(w, [3, 3, 4, 4]), target_reps: r(w, [6, 8, 10, 10]), rest_sec: r(w, [60, 60, 45, 45]) }),
    pe('plank', { target_sets: r(w, [3, 3, 4, 4]), target_duration_sec: r(w, [30, 40, 45, 60]), rest_sec: r(w, [60, 60, 45, 45]) }),
    pe('side_plank', { target_sets: r(w, [3, 3, 4, 4]), target_duration_sec: r(w, [20, 25, 30, 40]), rest_sec: 30, notes: 'Per sisi' }),
    pe('dead_bug', { target_sets: r(w, [3, 3, 4, 4]), target_reps: r(w, [8, 10, 12, 12]), rest_sec: r(w, [60, 60, 45, 45]), notes: 'Per sisi' }),
    pe('superman', { target_sets: r(w, [3, 3, 4, 4]), target_duration_sec: r(w, [20, 30, 30, 40]), rest_sec: r(w, [60, 60, 45, 45]) }),
  ] }),
  L: w => ({ name: 'Lari santai', ex: w < 3
    ? [pe('lari_jalan', { target_sets: r(w, [7, 6, 4]), target_duration_sec: r(w, [120, 180, 300]), target_rest_in_interval_sec: 60 })]
    : [pe('lari_santai', { target_sets: 1, target_duration_sec: 1500 })] }),
  B: w => ({ name: 'Kekuatan kaki + core', ex: [
    pe(w < 3 ? 'squat' : 'jump_squat', { target_sets: r(w, [3, 3, 4, 4]), target_reps: r(w, [15, 20, 25, 12]), rest_sec: r(w, [60, 60, 45, 45]) }),
    pe('reverse_lunge', { target_sets: r(w, [3, 3, 4, 4]), target_reps: r(w, [8, 10, 12, 12]), rest_sec: r(w, [60, 60, 45, 45]), notes: 'Per kaki' }),
    pe(w < 2 ? 'glute_bridge' : 'sl_glute_bridge', { target_sets: r(w, [3, 3, 4, 4]), target_reps: r(w, [15, 20, 10, 12]), rest_sec: r(w, [60, 60, 45, 45]), notes: w < 2 ? '' : 'Per kaki' }),
    pe('leg_raise', { target_sets: r(w, [3, 3, 4, 4]), target_reps: r(w, [10, 12, 15, 15]), rest_sec: r(w, [60, 60, 45, 45]) }),
    pe('bicycle', { target_sets: r(w, [3, 3, 4, 4]), target_reps: r(w, [16, 20, 24, 30]), rest_sec: r(w, [60, 60, 45, 45]) }),
    pe('wall_sit', { target_sets: r(w, [3, 3, 4, 4]), target_duration_sec: r(w, [30, 40, 50, 60]), rest_sec: r(w, [60, 60, 45, 45]) }),
  ] }),
  I: w => ({ name: 'Interval sprint', notes: 'Pemanasan 1 putaran jogging dulu, pendinginan 1 putaran jalan. Istirahat antar sprint: ' + (w < 2 ? 'jalan 200 m.' : 'jogging 200 m.'), ex: [
    pe('sprint', { target_sets: r(w, [6, 8, 5, 6]), target_distance_m: r(w, [200, 200, 400, 400]) }),
  ] }),
  H: w => ({ name: 'HIIT full body', circuit: { rounds: r(w, [3, 3, 4, 4]), work_sec: r(w, [30, 40, 40, 45]), rest_sec: r(w, [30, 20, 20, 15]) },
    ex: ['burpee', 'mountain_climber', 'jump_squat', 'pushup', 'high_knees', 'shoulder_tap'].map(k => pe(k, { target_sets: r(w, [3, 3, 4, 4]), target_duration_sec: r(w, [30, 40, 40, 45]) })) }),
  J: w => ({ name: 'Lari jauh pelan', ex: [pe('lari_jauh', { target_sets: 1, target_duration_sec: r(w, [30, 35, 40, 45]) * 60 })] }),
  R: () => ({ name: 'Istirahat', rest: true, notes: 'Jalan santai 20–30 menit kalau mau, lalu stretching 10 menit.', ex: [] }),
  T: () => ({ name: 'Tes kemajuan', notes: 'Bandingkan dengan Hari 1. Push-up dan plank: sebanyak/selama mungkin, 1 set.', ex: [
    pe('tes_lari', { target_distance_m: 1600 }), pe('pushup', { target_sets: 1, notes: 'Maksimal' }), pe('plank', { target_sets: 1, notes: 'Maksimal' }),
  ] }),
  F: () => ({ name: 'Lari santai + ukur akhir', notes: 'Hari terakhir. Catat berat dan lingkar perut, lalu bandingkan dengan Hari 1.', ex: [
    pe('lari_santai', { target_sets: 1, target_duration_sec: 1500 }), pe('stretching', { target_sets: 1, target_duration_sec: 600 }),
  ] }),
};

// Program types: one week pattern each (letters = DAYS above). All need only a mat and a running track.
export const TEMPLATES = [
  { key: 'fatloss', name: 'Kurangi Lemak Perut', goal: 'fat_loss', pattern: 'ALBIHJR',
    description: '6 latihan per minggu: kekuatan, lari, dan HIIT. Paling cepat membakar lemak.' },
  { key: 'strength', name: 'Kuat & Kencang', goal: 'strength', pattern: 'ABLABHR',
    description: '4 latihan kekuatan per minggu plus 1 lari dan 1 HIIT. Fokus otot dan core.' },
  { key: 'run', name: 'Stamina Lari', goal: 'cardio', pattern: 'LAIRLBJ',
    description: '4 lari per minggu (santai, sprint, jarak jauh) plus 2 latihan kekuatan.' },
  { key: 'easy', name: 'Pemula Santai', goal: 'habit', pattern: 'ARLRBRR',
    description: '3 latihan per minggu dengan banyak istirahat. Cocok untuk membangun kebiasaan.' },
];
export const TEMPLATE_DAYS = [14, 30, 60, 90];
export const TEMPLATE_EQUIPMENT = ['eq-matras', 'eq-lapangan'];

// key = '<type>-<days>', e.g. 'fatloss-30'
export function buildTemplate(key, startDate) {
  const [type, d] = key.split('-'), tp = TEMPLATES.find(x => x.key === type), len = +d;
  if (!tp || !TEMPLATE_DAYS.includes(len)) throw new Error('Template tidak dikenal');
  const t = nowISO(), pid = uid();
  // intensity climbs through 4 levels spread over the whole program (30 days: a level per week)
  const step = 7 * Math.max(1, Math.round(len / 28));
  const program = { id: pid, name: `${tp.name} ${len} Hari`, description: tp.description + ` Hari ${len - 1} tes kemajuan, Hari ${len} ukur akhir.`,
    template_key: key, schedule_mode: 'sequential', start_date: startDate, length_days: len, status: 'active', created_at: t, updated_at: t };
  const workouts = [];
  for (let i = 0; i < len; i++) {
    const k = i === len - 2 ? 'T' : i === len - 1 ? 'F' : tp.pattern[i % 7];
    const w = Math.min(3, Math.floor(i / step)), dd = DAYS[k](w), day = i + 1;
    workouts.push({ id: uid(), program_id: pid, name: dd.name, week_number: Math.floor(i / 7) + 1, day_number: day, weekdays: [],
      is_rest_day: !!dd.rest, is_measurement_day: (i % 7 === 0 && day < len - 1) || day === len, sort_order: day,
      notes: dd.notes || (dd.rest ? '' : WARM), circuit: dd.circuit || null,
      exercises: dd.ex.map((x, j) => ({ ...x, sort_order: j + 1 })), created_at: t, updated_at: t });
  }
  return { program, workouts, endDate: addDays(startDate, len - 1) };
}

// Default targets when an exercise is added to a session or program.
export function defaultTarget(ex) {
  const base = pe('x', {}); base.exercise_id = ex.id;
  switch (ex.metric_type) {
    case 'reps': return { ...base, target_sets: 3, target_reps: 10, rest_sec: 60 };
    case 'weight_reps': return { ...base, target_sets: 3, target_reps: 10, rest_sec: 90 };
    case 'duration': return { ...base, target_sets: 3, target_duration_sec: 30, rest_sec: 45 };
    case 'distance': return { ...base, target_distance_m: 1000 };
    case 'distance_time': return { ...base, target_distance_m: 1600 };
    case 'interval': return { ...base, target_sets: 6, target_duration_sec: 30, target_rest_in_interval_sec: 30 };
    default: return { ...base, target_sets: 3, target_reps: 10, rest_sec: 60 };
  }
}
