// Run: node app/test/core.test.mjs
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import { initialState, buildTemplate } from '../js/seed.js';

const T = '2026-12-15'; // Tuesday
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };

ok('dates are local and weekday is Mon=1', () => {
  assert.equal(C.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(C.weekday('2026-12-14'), 1);
  assert.equal(C.weekStart(T), '2026-12-14');
  assert.equal(C.weekStart(T, 'sunday'), '2026-12-13');
  assert.equal(C.diffDays('2026-12-01', T), 14);
});

const fresh = (start = T, syncOn = T) => {
  const st = initialState(); const { program, workouts } = buildTemplate('fatloss-30', start);
  st.programs.push(program); st.workouts.push(...workouts); C.syncSchedule(st, syncOn); return { st, program };
};

ok('template: 30 rows, rest days flagged, measurement days 1/8/15/22/30, week 4 harder than week 1', () => {
  const { st } = fresh();
  assert.equal(st.schedule.length, 30);
  assert.equal(st.schedule.filter(r => r.rest).length, 4);
  assert.deepEqual(st.workouts.filter(w => w.is_measurement_day).map(w => w.day_number), [1, 8, 15, 22, 30]);
  const d1 = st.workouts.find(w => w.day_number === 1), d22 = st.workouts.find(w => w.day_number === 22);
  assert.equal(d1.exercises[0].exercise_id, 'ex-pushup_lutut');
  assert.equal(d22.exercises[0].exercise_id, 'ex-pushup_diamond');
  assert.ok(st.workouts.find(w => w.day_number === 5).circuit);
  C.syncSchedule(st, T); assert.equal(st.schedule.length, 30, 'sync is idempotent');
});

ok('past unfinished days become missed, rest days never missed', () => {
  const { st } = fresh('2026-12-05');
  const missed = st.schedule.filter(r => r.status === 'missed');
  assert.equal(missed.length, 9); // days 1-10 before T, minus day 7 rest
  assert.ok(st.schedule.filter(r => r.rest && r.date < T).every(r => r.status === 'scheduled'));
});

ok('shift moves first missed day to today and keeps order', () => {
  const { st, program } = fresh('2026-12-12'); // days 1-3 missed
  C.shiftSequential(st, program.id, T);
  const byDay = d => st.schedule.find(r => r.program_workout_id === st.workouts.find(w => w.day_number === d).id);
  assert.equal(byDay(1).date, T); assert.equal(byDay(1).status, 'scheduled');
  assert.equal(byDay(30).date, C.addDays(T, 29));
  assert.equal(byDay(1).original_date, '2026-12-12');
});

ok('ack keeps missed rows missed and no longer prompts', () => {
  const { st, program } = fresh('2026-12-12');
  C.ackMissed(st, program.id);
  assert.equal(C.shiftSequential(st, program.id, T), 0);
  assert.equal(st.schedule.filter(r => r.status === 'missed').length, 3);
});

ok('pause/resume sequential shifts remaining days by pause length', () => {
  const { st, program } = fresh('2026-12-10', '2026-12-12');
  C.pauseProgram(st, program, '2026-12-12');
  C.syncSchedule(st, T); // paused rows must not be marked missed
  assert.equal(st.schedule.filter(r => r.date >= '2026-12-12' && r.status === 'missed').length, 0);
  C.resumeProgram(st, program, T);
  const d3 = st.schedule.find(r => r.program_workout_id === st.workouts.find(w => w.day_number === 3).id);
  assert.equal(d3.date, T);
});

ok('weekly program: rows per weekday, 14 days ahead, unique', () => {
  const st = initialState(); const pid = 'p1';
  st.programs.push({ id: pid, status: 'active', schedule_mode: 'weekly', start_date: T });
  st.workouts.push({ id: 'w1', program_id: pid, weekdays: [1, 3, 5], exercises: [] });
  C.syncSchedule(st, T); C.syncSchedule(st, T);
  assert.deepEqual(st.schedule.map(r => r.date), ['2026-12-16', '2026-12-18', '2026-12-21', '2026-12-23', '2026-12-25', '2026-12-28']);
  C.resetFuture(st, pid, T); assert.equal(st.schedule.length, 0);
});

const session = (over, exs) => ({ id: C.uid(), status: 'completed', date: T, started_at: '2026-12-15T05:00:00.000Z', completed_at: '2026-12-15T05:30:00.000Z', exercises: exs, ...over });
const se = (exercise_id, metric, sets) => ({ exercise_id, metric_type_snapshot: metric, sets: sets.map(s => ({ done: true, ...s })) });

ok('stats count only completed sessions; unknown values stay null', () => {
  const st = initialState();
  st.sessions.push(session({}, [se('ex-sprint', 'interval', [{ distance_m: 200 }, { distance_m: 200 }])]));
  st.sessions.push(session({ status: 'abandoned' }, []), session({ status: 'in_progress' }, []));
  const s = C.stats(st, '2026-12-01', T, T);
  assert.equal(s.sessions, 1); assert.equal(s.duration_sec, 1800); assert.equal(s.distance_m, 400);
  assert.equal(s.consistency, null);
  const e = C.stats(initialState(), '2026-12-01', T, T);
  assert.equal(e.duration_sec, null); assert.equal(e.distance_m, null);
});

ok('best per session: max reps, min time for distance_time, undone sets ignored', () => {
  assert.equal(C.bestInSession({ metric_type_snapshot: 'reps', sets: [{ done: true, reps: 8 }, { done: true, reps: 12 }, { done: false, reps: 50 }] }), 12);
  assert.equal(C.bestInSession({ metric_type_snapshot: 'distance_time', sets: [{ done: true, duration_sec: 600 }, { done: true, duration_sec: 570 }] }), 570);
  assert.equal(C.bestInSession({ metric_type_snapshot: 'reps', sets: [{ done: false }] }), null);
});

ok('goal: body weight from measurements, rate warning, reached', () => {
  const st = initialState();
  const g = { type: 'body_weight', direction: 'decrease', target_value: 65, start_date: '2026-12-01', due_date: '2026-12-31' };
  assert.equal(C.goalProgress(st, g, T).current, null);
  st.measurements.push({ date: '2026-12-01', weight_kg: 75, created_at: 'a' }, { date: '2026-12-08', weight_kg: 73, created_at: 'b' });
  const p = C.goalProgress(st, g, T);
  assert.equal(p.current, 73); assert.equal(p.start, 75); assert.ok(Math.abs(p.pct - 0.2) < 1e-9);
  assert.ok(C.weightRate(g, 75) > 1);
  st.measurements.push({ date: T, weight_kg: 64.5, created_at: 'c' });
  assert.equal(C.goalProgress(st, g, T).reached, true);
});

ok('goal: reps from linked exercise, frequency this week', () => {
  const st = initialState();
  st.sessions.push(session({}, [se('ex-pushup', 'reps', [{ reps: 18 }])]), session({ date: '2026-12-01' }, [se('ex-pushup', 'reps', [{ reps: 10 }])]));
  const r = C.goalProgress(st, { type: 'reps', exercise_id: 'ex-pushup', direction: 'increase', target_value: 30, start_date: '2026-11-01' }, T);
  assert.equal(r.current, 18); assert.equal(r.start, 10);
  assert.equal(C.goalProgress(st, { type: 'frequency', period: 'week', direction: 'increase', target_value: 5 }, T).current, 1);
});

ok('backup round-trip; newer or foreign files rejected', () => {
  const { st } = fresh();
  const back = C.parseBackup(C.exportBackup(st));
  assert.equal(back.schedule.length, 30); assert.equal(back.app, undefined);
  assert.throws(() => C.parseBackup('{bad'), /JSON/);
  assert.throws(() => C.parseBackup('{"x":1}'), /bukan backup/);
  assert.throws(() => C.parseBackup(JSON.stringify({ app: 'latihanku', meta: { schema_version: 99 } })), /lebih baru/);
});

ok('canDo respects owned + availability', () => {
  const st = initialState(); const plank = st.exercises.find(e => e.key === 'plank');
  assert.equal(C.canDo(st, plank), false);
  st.equipment.find(e => e.key === 'matras').owned = true; assert.equal(C.canDo(st, plank), true);
  st.equipment.find(e => e.key === 'matras').availability_status = 'temporarily_unavailable'; assert.equal(C.canDo(st, plank), false);
  assert.equal(C.canDo(st, st.exercises.find(e => e.key === 'squat')), true);
});

ok('every program type and length builds, ends with test + final day, and ramps up slowly', () => {
  for (const tp of ['fatloss', 'strength', 'run', 'easy']) for (const len of [14, 30, 60, 90]) {
    const { program, workouts } = buildTemplate(`${tp}-${len}`, T);
    assert.equal(workouts.length, len); assert.equal(program.length_days, len);
    assert.equal(workouts[len - 2].name, 'Tes kemajuan'); assert.equal(workouts[len - 1].is_measurement_day, true);
    assert.equal(workouts[len - 2].is_measurement_day, false);
  }
  const a60 = buildTemplate('fatloss-60', T).workouts;
  assert.equal(a60[7].exercises[0].exercise_id, 'ex-pushup_lutut'); // 60 days: still level 1 in week 2
  assert.equal(a60[56].exercises[0].exercise_id, 'ex-pushup_diamond');
  assert.throws(() => buildTemplate('fatloss-45', T)); assert.throws(() => buildTemplate('x-30', T));
});

console.log(`\n${n} tests passed`);
