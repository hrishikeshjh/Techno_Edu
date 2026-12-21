/**
 * Real daily study streak tracking backed by SQLite (`user_daily_activity`)
 * plus historical activity dates from learning, video, roadmap, and mock tables.
 * Uses stars (1 gold star earned per active day).
 */

const MILESTONES = [3, 7, 14, 30, 60, 100, 180, 365];

function toDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(dateKey, delta) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return toDateKey(dt);
}

function dayLabel(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getUTCDay()];
}

export function recordDailyActivity(db, userId) {
  if (!db || !userId) return;
  const today = toDateKey();
  const now = new Date().toISOString();
  try {
    db.prepare(`
      INSERT INTO user_daily_activity (user_id, activity_date, actions_count, last_action_at)
      VALUES (?, ?, 1, ?)
      ON CONFLICT(user_id, activity_date) DO UPDATE SET
        actions_count = user_daily_activity.actions_count + 1,
        last_action_at = excluded.last_action_at
    `).run(userId, today, now);
  } catch {
    // Non-fatal if caller uses a minimal/read-only DB handle.
  }
}

export function getUserStreak(db, userId) {
  const today = toDateKey();
  const dateSet = new Set();

  if (db && userId) {
    const queries = [
      ['SELECT activity_date AS d FROM user_daily_activity WHERE user_id = ?', [userId]],
      ['SELECT DISTINCT SUBSTR(last_accessed_at, 1, 10) AS d FROM user_learning_progress WHERE user_id = ? AND last_accessed_at IS NOT NULL', [userId]],
      ['SELECT DISTINCT SUBSTR(last_watched_at, 1, 10) AS d FROM user_video_progress WHERE user_id = ? AND last_watched_at IS NOT NULL', [userId]],
      ['SELECT DISTINCT SUBSTR(updated_at, 1, 10) AS d FROM user_roadmap_step_progress WHERE user_id = ? AND updated_at IS NOT NULL', [userId]],
      ['SELECT DISTINCT SUBSTR(attempted_at, 1, 10) AS d FROM user_mock_attempts WHERE user_id = ? AND attempted_at IS NOT NULL', [userId]],
    ];
    for (const [sql, params] of queries) {
      try {
        for (const row of db.prepare(sql).all(...params)) {
          if (row?.d && /^\d{4}-\d{2}-\d{2}$/.test(row.d)) {
            dateSet.add(row.d);
          }
        }
      } catch {
        // Ignore missing optional tables in isolated test DBs.
      }
    }
  }

  const sortedDates = Array.from(dateSet).sort();
  const activeToday = dateSet.has(today);

  // Current streak: consecutive days ending today (or yesterday if not active today yet)
  let currentStreak = 0;
  let cursor = activeToday ? today : addDays(today, -1);
  while (dateSet.has(cursor)) {
    currentStreak++;
    cursor = addDays(cursor, -1);
  }

  // Longest streak across all recorded dates
  let longestStreak = 0;
  let running = 0;
  let prev = null;
  for (const d of sortedDates) {
    if (prev && addDays(prev, 1) === d) {
      running++;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prev = d;
  }

  // Trailing 7 days star strip (oldest -> today)
  const last7Days = [];
  for (let i = -6; i <= 0; i++) {
    const dk = addDays(today, i);
    last7Days.push({
      date: dk,
      label: dayLabel(dk),
      active: dateSet.has(dk),
      isToday: i === 0,
    });
  }

  const milestoneNext =
    MILESTONES.find((m) => m > currentStreak) || currentStreak + 30;

  return {
    currentStreak,
    longestStreak,
    totalStars: dateSet.size,
    activeToday,
    last7Days,
    milestoneNext,
  };
}
