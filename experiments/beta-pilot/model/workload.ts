import type { Counts } from "./projection";

/**
 * Planning assumptions for the pilot: 25 authors and about 500 readers. Each is
 * a deliberate overestimate of a typical day, so the projection errs toward
 * exhausting an allowance rather than missing it.
 */
export const ASSUMPTIONS = {
  authors: 25,
  readersPerAuthor: 20,
  chapters: 50,
  pictures: 24,
  /** Version 1, a revision and a questionnaire-only change. */
  versionsPerRound: 3,
  /** Each reader answers every chapter, then the end-of-selection questionnaire. */
  submissionsPerReaderPerVersion: 51,
  /** Rounds held online at once: an active and a closed one per author. */
  storedRoundsPerAuthor: 2,
  /** The author app synchronizes every 15 minutes for 12 hours. */
  authorSyncsPerDay: 48,
  /** Busy reading day: three visits, ten chapters, everything answered. */
  busyDay: {
    visits: 3,
    chapters: 10,
    newRounds: 5,
    revisions: 25,
    archives: 2,
  },
} as const;

export interface Scenario {
  name: string;
  description: string;
  counts: Counts;
}

const readers = ASSUMPTIONS.authors * ASSUMPTIONS.readersPerAuthor;
const picturesPerChapter = ASSUMPTIONS.pictures / ASSUMPTIONS.chapters;

/**
 * Readers keep immutable, content-addressed chapters and pictures locally
 * once fetched, as the reader keeps its place today. A repeat visit then costs
 * one manifest request; "no local copies" shows the cost without that.
 */
export function scenarios(): Scenario[] {
  const busy = ASSUMPTIONS.busyDay;
  const busyReading = readers * busy.chapters;
  return [
    {
      name: "busy day",
      description:
        `All ${readers} readers visit ${busy.visits} times and read ${busy.chapters} chapters, answering each; ` +
        `all ${busy.revisions} authors share a revision, ${busy.newRounds} start rounds and ${busy.archives} archive one.`,
      counts: {
        createRound: busy.newRounds,
        inviteReader: busy.newRounds * ASSUMPTIONS.readersPerAuthor,
        shareFirstVersion: busy.newRounds,
        shareRevision: busy.revisions,
        openRound: readers * busy.visits,
        readChapter: busyReading,
        readPicture: Math.ceil(busyReading * picturesPerChapter),
        submitFeedback: busyReading + readers,
        authorSync: ASSUMPTIONS.authors * ASSUMPTIONS.authorSyncsPerDay,
        archiveRound: busy.archives,
        removeRound: busy.archives,
      },
    },
    {
      name: "everyone starts at once",
      description:
        `All ${ASSUMPTIONS.authors} authors share a first version on the same day and every reader reads the whole ` +
        `manuscript, answers everything and returns five times.`,
      counts: {
        createRound: ASSUMPTIONS.authors,
        inviteReader: readers,
        shareFirstVersion: ASSUMPTIONS.authors,
        openRound: readers * 6,
        readChapter: readers * ASSUMPTIONS.chapters,
        readPicture: readers * ASSUMPTIONS.pictures,
        submitFeedback: readers * ASSUMPTIONS.submissionsPerReaderPerVersion,
        authorSync: ASSUMPTIONS.authors * ASSUMPTIONS.authorSyncsPerDay,
      },
    },
    {
      name: "busy day without local copies",
      description:
        "The busy day if readers refetch every chapter and picture on each of their three visits.",
      counts: {
        createRound: busy.newRounds,
        inviteReader: busy.newRounds * ASSUMPTIONS.readersPerAuthor,
        shareFirstVersion: busy.newRounds,
        shareRevision: busy.revisions,
        openRound: readers * busy.visits,
        readChapter: busyReading * busy.visits,
        readPicture: Math.ceil(busyReading * picturesPerChapter * busy.visits),
        submitFeedback: busyReading + readers,
        authorSync: ASSUMPTIONS.authors * ASSUMPTIONS.authorSyncsPerDay,
        archiveRound: busy.archives,
        removeRound: busy.archives,
      },
    },
  ];
}

export const storedRounds = () =>
  ASSUMPTIONS.authors * ASSUMPTIONS.storedRoundsPerAuthor;
