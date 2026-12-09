/**
 * The single source of truth for teaching credentials.
 *
 * Course titles, formats and dates were duplicated between the homepage and
 * the About page, which is how the homepage came to advertise a live session
 * that had already run. The homepage and /teaching both read from here, and
 * dates are filtered against build time, so an expired session disappears on
 * the next deploy instead of sitting there.
 *
 * About used to keep its own hardcoded copy of this list, which had already
 * frozen two course titles. It now states the totals and links to /teaching
 * instead of restating the entries, so this module is the only place a course,
 * talk or mentorship is written down.
 *
 * Sessions are stored as ISO 8601 with an explicit offset. O'Reilly schedules
 * in Pacific time; writing the offset out means the comparison is unambiguous
 * and no timezone maths happens at render. Upcoming O'Reilly sittings are
 * synced into `src/generated/course-sessions.json` by
 * `scripts/sync-course-sessions.mjs` (run daily in GitHub Actions) and merged
 * here with any optional manual `sessions` pinned directly on a course.
 */

import { LOCALE } from "@config";
import courseSessionsData from "../generated/course-sessions.json";

const syncedSessionsBySeries = courseSessionsData.series as Record<
  string,
  CourseSession[]
>;

const OREILLY_SERIES_PATTERN =
  /^https:\/\/learning\.oreilly\.com\/live-events\/[^/]+\/(\d+)\//;

function oreillySeriesId(url: string): string | null {
  return OREILLY_SERIES_PATTERN.exec(url)?.[1] ?? null;
}

export interface CourseSession {
  /** Start of the live session, ISO 8601 with offset. */
  start: string;
  /** End, same format and offset. Renders the "9:00am-1:00pm" range. */
  end: string;
}

export interface Course {
  title: string;
  url: string;
  /** On-demand courses are always available; live ones have dated sessions. */
  format: "on-demand" | "live";
  /** One line: what the course covers. Used on cards and on /teaching. */
  summary: string;
  /** Runtime for on-demand courses, e.g. "3 hours". */
  duration?: string;
  /**
   * Optional manual sittings for live courses (e.g. before O'Reilly publishes
   * them). Merged with synced O'Reilly dates from `course-sessions.json`, and
   * past ones are filtered at build.
   */
  sessions?: CourseSession[];
}

/**
 * A one-off speaking engagement — a university guest lecture or a conference
 * talk. The opposite shape to a Course, which is Sajal's own material,
 * bookable and repeatable; a talk happens once and has nothing to enrol in.
 *
 * Covers both kinds because they differ only by which optional fields are
 * filled: a guest lecture carries `hostCourse`, a conference talk does not.
 */
export interface Talk {
  venue: string;
  /**
   * The host's class the talk sat inside — Yale's MGT 899, not one of COURSES.
   * Named `hostCourse` because a bare `course` in this module reads as the
   * other kind. Absent for conference talks.
   */
  hostCourse?: string;
  /** The talk's own title, once it is known. */
  title?: string;
  year: number;
  /**
   * Month, 1-12, when it is known. Only a talk with an explicit month can be
   * identified as still ahead — a bare year is treated as past, so nothing is
   * ever wrongly advertised as upcoming.
   */
  month?: number;
  /** What it covered. Optional so a bare listing is still valid. */
  summary?: string;
}

/**
 * Long-running mentoring, which is neither a course nor a talk: no URL and no
 * single date, only a span of years and what was done inside it.
 */
export interface Mentorship {
  org: string;
  /** Inclusive range, e.g. "2017-2023". */
  years: string;
  /** One line: what the mentoring actually was. */
  summary: string;
}

export const COURSES: Course[] = [
  {
    title: "Building AI Agents with LangGraph",
    url: "https://learning.oreilly.com/course/building-ai-agents/0642572077884/",
    format: "on-demand",
    summary:
      "Agent concepts, multi-agent architectures, and the design patterns that hold up in production.",
    duration: "3 hours",
  },
  {
    title: "Agentic RAG with LangGraph",
    url: "https://learning.oreilly.com/live-events/-/0642572176174/",
    format: "live",
    summary:
      "Building retrieval systems that reason about what they retrieve, using agentic workflows.",
  },
  {
    title: "Building Integrated AI Agents with OpenClaw",
    url: "https://learning.oreilly.com/live-events/building-integrated-ai-agents-with-openclaw/0642572350437/0642572350420/",
    format: "live",
    summary:
      "Self-hosting a personal AI agent: OpenClaw's architecture, deployment, and what it can automate.",
  },
  {
    title: "Getting Started with Claude Agent SDK",
    url: "https://learning.oreilly.com/live-events/-/0642572273255/",
    format: "live",
    summary:
      "Building agents on the Claude Agent SDK, from first tool call to a working harness.",
  },
  {
    title: "Sandboxing an AI Agent",
    url: "https://learning.oreilly.com/live-events/-/0642572438159/",
    format: "live",
    summary:
      "Threat-modeling agent workloads and choosing the right isolation tier, from process restrictions and containers to userspace kernels and microVMs.",
  },
  {
    title: "Designing Agent Fleets",
    url: "https://learning.oreilly.com/live-events/-/0642572438173/",
    format: "live",
    summary:
      "Designing the control plane for agent workers: durable runs, queues, scheduling, verification, operational signals, and spend.",
  },
  {
    title: "Harness Engineering for Computer Use",
    url: "https://learning.oreilly.com/live-events/-/0642572438135/",
    format: "live",
    summary:
      "Building the computer half of an agent harness: screenshot economics, coordinate grounding, context management, and a real cloud desktop.",
  },
  {
    title: "Harness Engineering for Browser Agents",
    url: "https://learning.oreilly.com/live-events/-/0642572438197/",
    format: "live",
    summary:
      "Building a browser-agent harness with CDP, including perception, actions, verification, recovery, guardrails, and session isolation.",
  },
];

/** Guest lectures and conference talks, newest first. */
export const TALKS: Talk[] = [
  {
    venue: "ODSC West",
    title: "Building Self-Hosted Personal AI Agents with OpenClaw",
    year: 2026,
    month: 10,
    // Condensed from Sajal's own abstract, not from ODSC's speaker page: that
    // page currently publishes a different session under this title — hybrid
    // coding-harness workflows on SambaNova inference, traced with LangFuse —
    // which appears to be another speaker's abstract pasted under his slot.
    // Do not "correct" this line against their copy while that is still up.
    summary:
      "Designing the workspace that gives a self-hosted agent its identity, its skills, and a reason to start work on its own.",
  },
  {
    venue: "Yale University",
    hostCourse: "MGT 899: Generative AI & Entrepreneurship",
    title: "From Agentic Workflows to Agent Harness",
    year: 2026,
    summary:
      "The architectural shift from agentic workflows to agent harnesses, and what it changes about building AI applications.",
  },
  {
    venue: "Yale University",
    hostCourse: "MGT 899: Generative AI & Entrepreneurship",
    title: "Building Agentic Systems with LangGraph",
    year: 2025,
    summary:
      "How entrepreneurs can use graph-based AI workflows to build agentic products.",
  },
];

/**
 * Whether a talk is still ahead. Deliberately conservative: a talk with no
 * `month` is treated as past, so an undated historical entry can never be
 * advertised as upcoming. Compared at month granularity, which is as precise
 * as the data goes.
 */
export function isUpcomingTalk(talk: Talk, now: Date = new Date()): boolean {
  if (talk.month === undefined) return false;
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  return talk.year > year || (talk.year === year && talk.month >= month);
}

/** "October 2026" for a dated talk, or just the year when that is all there is. */
export function formatTalkDate(talk: Talk): string {
  if (talk.month === undefined) return String(talk.year);
  const month = new Date(Date.UTC(talk.year, talk.month - 1, 1)).toLocaleString(
    "en-GB",
    { month: "long", timeZone: "UTC" }
  );
  return `${month} ${talk.year}`;
}

/** Mentoring, oldest engagement last. Community proof, not the headline. */
export const MENTORSHIP: Mentorship[] = [
  {
    org: "Udacity",
    years: "2017-2023",
    summary:
      "Mentored learners across Udacity's Machine Learning and Data Science programs through project feedback and technical guidance.",
  },
  {
    org: "University of Melbourne",
    years: "2020-2023",
    summary:
      "Mentored University of Melbourne students through its STEM Industry Mentoring Program, offering career and technical guidance as they prepared to enter the industry.",
  },
];

/** Combine synced O'Reilly sittings with any manual sittings on the course. */
function allSessions(course: Course): CourseSession[] {
  const seriesId = oreillySeriesId(course.url);
  const synced = seriesId ? (syncedSessionsBySeries[seriesId] ?? []) : [];
  const manual = course.sessions ?? [];
  if (manual.length === 0) return synced;
  if (synced.length === 0) return manual;

  const deduped = new Map<string, CourseSession>();
  for (const session of [...synced, ...manual]) {
    const key = `${new Date(session.start).getTime()}|${new Date(session.end).getTime()}`;
    deduped.set(key, session);
  }
  return [...deduped.values()];
}

/**
 * Sessions still ahead of `now`, soonest first. Called at build time, so "now"
 * is the deploy — the daily workflow syncs O'Reilly dates and rebuilds so
 * newly scheduled sessions appear and past ones drop off automatically.
 */
export function upcomingSessions(
  course: Course,
  now: Date = new Date()
): CourseSession[] {
  return allSessions(course)
    .filter(session => new Date(session.start) > now)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
}

/** The next date to advertise for a course, or null for on-demand/expired. */
export function nextSession(
  course: Course,
  now: Date = new Date()
): CourseSession | null {
  return upcomingSessions(course, now)[0] ?? null;
}

/**
 * How long a course runs, for the card's meta row. On-demand courses store it
 * as `duration` because there is no sitting to measure; a live course's length
 * is derived from its own session times instead of typed alongside them, which
 * is the only version that cannot drift out of step with the "9:00 AM - 1:00 PM"
 * range printed directly beneath it.
 *
 * Returns null when the upcoming sittings do not all run the same length: one
 * number cannot honestly describe them, and every range is listed on /teaching
 * anyway. Same for a course whose sittings have all run — there is nothing left
 * to advertise the length of.
 */
export function courseDuration(
  course: Course,
  now: Date = new Date()
): string | null {
  if (course.duration) return course.duration;

  const lengths = upcomingSessions(course, now).map(
    session =>
      new Date(session.end).getTime() - new Date(session.start).getTime()
  );
  if (lengths.length === 0) return null;
  if (lengths.some(ms => ms <= 0 || ms !== lengths[0])) return null;

  const hours = lengths[0] / 3_600_000;
  const rounded = Math.round(hours * 2) / 2;
  return `${rounded} ${rounded === 1 ? "hour" : "hours"}`;
}

/**
 * Courses in the order a reader can actually attend them: whatever is happening
 * soonest first, then everything without a date.
 *
 * The undated tail is on-demand courses — always available, so nothing about
 * them is urgent — plus any live course whose sittings have all run, which
 * would otherwise sort unpredictably against dated ones. Within that tail the
 * declared order in COURSES is preserved.
 */
export function coursesByNextSession(
  courses: Course[] = COURSES,
  now: Date = new Date()
): Course[] {
  return courses
    .map((course, index) => ({ course, index, next: nextSession(course, now) }))
    .sort((a, b) => {
      if (a.next && b.next) {
        return (
          new Date(a.next.start).getTime() - new Date(b.next.start).getTime()
        );
      }
      if (a.next) return -1;
      if (b.next) return 1;
      return a.index - b.index;
    })
    .map(entry => entry.course);
}

/**
 * Session dates render in Pacific time, not UTC and not the visitor's zone,
 * because that is the date O'Reilly's own page shows — a reader comparing the
 * two should not see a mismatch. It matters: the 9:00pm sitting is already the
 * next day in UTC, so a UTC-pinned format would advertise the wrong date.
 *
 * This is deliberately not `formatPostDate`, which pins UTC for the opposite
 * reason (post dates are authored as UTC midnight). The locale is shared with
 * it, though: a hardcoded "en-GB" here printed day-first "27 Aug" beside the
 * month-first post dates on the same page.
 */
export function formatSessionDate(session: CourseSession): string {
  return new Date(session.start).toLocaleDateString(LOCALE.langTag, {
    month: "short",
    day: "numeric",
    timeZone: "America/Los_Angeles",
  });
}

const PACIFIC_TIME = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Los_Angeles",
});

/**
 * The full "27 Aug, 9:00 AM - 1:00 PM PT" line for a live sitting. This is what
 * `CourseSession.end` is stored for; the compact card shows only the date.
 *
 * The zone label is spelled out because a reader in another timezone otherwise
 * has no way to know which 9:00 AM is meant — and one sitting runs 9:00 PM to
 * 1:00 AM, so the times alone can span two calendar days.
 */
export function formatSessionRange(session: CourseSession): string {
  return `${formatSessionDate(session)}, ${PACIFIC_TIME.format(
    new Date(session.start)
  )} - ${PACIFIC_TIME.format(new Date(session.end))} PT`;
}
