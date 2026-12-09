/**
 * Syncs upcoming O'Reilly live course sessions into src/generated/course-sessions.json.
 *
 * O'Reilly publishes its upcoming live-event catalog at a public JSON endpoint
 * (learning.oreilly.com/api/v1/live-events/). Rather than hand-editing session
 * dates in src/data/teaching.ts whenever O'Reilly schedules or moves a sitting,
 * this script pulls the live schedule, matches every live course in teaching.ts
 * by its O'Reilly series identifier, converts timestamps into Pacific time with
 * an explicit offset, and writes a deterministic JSON file.
 *
 * No volatile timestamp is written into the output file so unchanged daily runs
 * produce zero git diff and zero noisy commits.
 *
 * Usage:
 *   node scripts/sync-course-sessions.mjs            fetch and write
 *   node scripts/sync-course-sessions.mjs --dry-run  fetch and print without writing
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const API_URL = "https://learning.oreilly.com/api/v1/live-events/?limit=100";
const TEACHING_PATH = join(process.cwd(), "src/data/teaching.ts");
const OUTPUT_PATH = join(process.cwd(), "src/generated/course-sessions.json");
const INSTRUCTOR_NAME = "sajal sharma";
const MAX_PAGES = 50;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_RETRIES = 2;

const dryRun = process.argv.includes("--dry-run");

const PACIFIC_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZoneName: "longOffset",
});

/** Convert a UTC/ISO timestamp to ISO 8601 with explicit America/Los_Angeles offset. */
function toPacificIso(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ISO timestamp from O'Reilly API: ${isoString}`);
  }
  const parts = Object.fromEntries(
    PACIFIC_PARTS.formatToParts(date).map(part => [part.type, part.value])
  );
  const offsetMatch = /^GMT([+-]\d{2}:\d{2})$/.exec(parts.timeZoneName ?? "");
  if (!offsetMatch) {
    throw new Error(
      `Could not determine Pacific offset for ${isoString} (got "${parts.timeZoneName}")`
    );
  }
  const formatted = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offsetMatch[1]}`;
  if (new Date(formatted).getTime() !== date.getTime()) {
    throw new Error(
      `Pacific conversion round-trip mismatch: ${isoString} -> ${formatted}`
    );
  }
  return formatted;
}

/**
 * Extract O'Reilly live-event series identifiers declared in src/data/teaching.ts.
 * Live URLs follow /live-events/<slug-or-dash>/<seriesId>/...
 */
function readTrackedSeriesIds() {
  const source = readFileSync(TEACHING_PATH, "utf8");
  const ids = new Set();
  const pattern = /https:\/\/learning\.oreilly\.com\/live-events\/[^/]+\/(\d+)\//g;
  for (const match of source.matchAll(pattern)) {
    ids.add(match[1]);
  }
  if (ids.size === 0) {
    throw new Error(`No O'Reilly live-event series IDs found in ${TEACHING_PATH}`);
  }
  return [...ids].sort();
}

async function fetchJsonWithRetry(url) {
  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "sajalsharma.com-course-sync/1.0",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        const retryable = response.status >= 500 || response.status === 429;
        const err = new Error(`HTTP ${response.status} fetching ${url}`);
        if (!retryable || attempt === MAX_RETRIES) throw err;
        lastError = err;
      } else {
        return await response.json();
      }
    } catch (error) {
      lastError = error;
      if (attempt === MAX_RETRIES) throw error;
    }
    const backoffMs = 1000 * 2 ** attempt;
    await new Promise(resolve => setTimeout(resolve, backoffMs));
  }
  throw lastError;
}

async function fetchAllLiveEvents() {
  const events = [];
  let nextUrl = API_URL;
  let pages = 0;

  while (nextUrl) {
    pages += 1;
    if (pages > MAX_PAGES) {
      throw new Error(`Exceeded pagination safety limit (${MAX_PAGES} pages)`);
    }
    const page = await fetchJsonWithRetry(nextUrl);
    if (
      !page ||
      typeof page.count !== "number" ||
      !Array.isArray(page.results)
    ) {
      throw new Error(`Unexpected O'Reilly API payload shape from ${nextUrl}`);
    }
    events.push(...page.results);
    nextUrl = typeof page.next === "string" && page.next.length > 0 ? page.next : null;
  }

  if (events.length === 0) {
    throw new Error("O'Reilly API returned zero live events; refusing to overwrite schedule");
  }

  return events;
}

function extractEventSittings(event) {
  const rawSessions =
    Array.isArray(event.sessions) && event.sessions.length > 0
      ? event.sessions.map(session => ({
          start: session.start_time,
          end: session.end_time,
        }))
      : event.start_datetime && event.end_datetime
        ? [{ start: event.start_datetime, end: event.end_datetime }]
        : [];

  return rawSessions.filter(
    sitting => typeof sitting.start === "string" && typeof sitting.end === "string"
  );
}

function isInstructorEvent(event) {
  return (
    Array.isArray(event.contributors) &&
    event.contributors.some(
      contributor =>
        typeof contributor?.full_name === "string" &&
        contributor.full_name.trim().toLowerCase() === INSTRUCTOR_NAME
    )
  );
}

function writeStepSummary(lines) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  appendFileSync(summaryPath, `${lines.join("\n")}\n`, "utf8");
}

async function main() {
  const now = new Date();
  const trackedIds = readTrackedSeriesIds();
  const trackedSet = new Set(trackedIds);

  const events = await fetchAllLiveEvents();
  const bySeries = new Map(trackedIds.map(id => [id, new Map()]));
  const titlesBySeries = new Map();
  const untrackedInstructorEvents = [];

  for (const event of events) {
    if (event.cancelled) continue;
    const seriesId =
      typeof event.series_identifier === "string"
        ? event.series_identifier.trim()
        : "";
    if (!seriesId) continue;

    if (!trackedSet.has(seriesId)) {
      if (isInstructorEvent(event)) {
        const sittings = extractEventSittings(event).filter(
          sitting => new Date(sitting.start) > now
        );
        if (sittings.length > 0) {
          untrackedInstructorEvents.push({
            title: event.title ?? "(untitled)",
            seriesId,
            url: `https://learning.oreilly.com/live-events/-/${seriesId}/`,
            sessions: sittings.map(sitting => ({
              start: toPacificIso(sitting.start),
              end: toPacificIso(sitting.end),
            })),
          });
        }
      }
      continue;
    }

    if (typeof event.title === "string" && event.title.trim()) {
      titlesBySeries.set(seriesId, event.title.trim());
    }

    const bucket = bySeries.get(seriesId);
    for (const sitting of extractEventSittings(event)) {
      const startDate = new Date(sitting.start);
      const endDate = new Date(sitting.end);
      if (
        Number.isNaN(startDate.getTime()) ||
        Number.isNaN(endDate.getTime()) ||
        endDate <= startDate ||
        startDate <= now
      ) {
        continue;
      }
      const key = `${startDate.getTime()}|${endDate.getTime()}`;
      bucket.set(key, {
        startMs: startDate.getTime(),
        start: toPacificIso(sitting.start),
        end: toPacificIso(sitting.end),
      });
    }
  }

  const series = {};
  let totalSessions = 0;
  for (const id of trackedIds) {
    const sorted = [...bySeries.get(id).values()]
      .sort((a, b) => a.startMs - b.startMs)
      .map(({ start, end }) => ({ start, end }));
    series[id] = sorted;
    totalSessions += sorted.length;
  }

  const payload = { series };
  const serialized = `${JSON.stringify(payload, null, 2)}\n`;

  let previous = null;
  try {
    previous = readFileSync(OUTPUT_PATH, "utf8");
  } catch {
    previous = null;
  }
  const changed = previous !== serialized;

  if (!dryRun && changed) {
    mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
    writeFileSync(OUTPUT_PATH, serialized, "utf8");
  }

  console.log(
    `courses: fetched ${events.length} O'Reilly live events; found ${totalSessions} upcoming session(s) across ${trackedIds.length} tracked live courses (${changed ? (dryRun ? "would update" : "updated") : "no changes"}).`
  );
  for (const id of trackedIds) {
    const sessions = series[id];
    if (sessions.length === 0) continue;
    const label = titlesBySeries.get(id) ?? id;
    for (const session of sessions) {
      console.log(`  - ${label} (${id}): ${session.start} -> ${session.end}`);
    }
  }

  const summaryLines = [
    "### O'Reilly Course Schedule Sync",
    "",
    `- Scanned **${events.length}** live events across O'Reilly`,
    `- Found **${totalSessions}** upcoming session(s) across **${trackedIds.length}** tracked courses`,
    `- Status: **${changed ? (dryRun ? "Changes detected (dry run)" : "Updated `src/generated/course-sessions.json`") : "Up to date (no changes)"}**`,
  ];

  if (totalSessions > 0) {
    summaryLines.push("", "| Course | Series ID | Start (PT) | End (PT) |");
    summaryLines.push("| --- | --- | --- | --- |");
    for (const id of trackedIds) {
      const label = titlesBySeries.get(id) ?? id;
      for (const session of series[id]) {
        summaryLines.push(
          `| ${label} | \`${id}\` | \`${session.start}\` | \`${session.end}\` |`
        );
      }
    }
  }

  if (untrackedInstructorEvents.length > 0) {
    summaryLines.push(
      "",
      "#### Untracked O'Reilly courses detected",
      "",
      "Add these to `src/data/teaching.ts` to show them on the site:"
    );
    for (const item of untrackedInstructorEvents) {
      const message = `Untracked O'Reilly course by Sajal Sharma: "${item.title}" (${item.url})`;
      if (process.env.GITHUB_ACTIONS === "true") {
        console.log(`::warning::${message}`);
      } else {
        console.warn(`courses: WARNING: ${message}`);
      }
      summaryLines.push(`- **${item.title}** — ${item.url}`);
    }
  }

  writeStepSummary(summaryLines);
}

main().catch(error => {
  console.error(`courses: sync failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
