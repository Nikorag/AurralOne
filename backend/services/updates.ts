import * as v from "valibot";
import { desktopReleaseUrl } from "../../lib/desktop.ts";
import { asAppError } from "../../lib/errors.ts";
import {
  compareNightlyVersions,
  compareReleaseVersions,
  extractReleaseNoteItems,
  parseNightlyVersion,
  releaseChannel,
  versionLabel,
} from "../../lib/release-version.ts";
import { APP_VERSION } from "../config/constants.ts";
import { dbOps } from "../db/helpers/index.ts";
import { logger } from "./logger.ts";
import { SHARE_ORIGIN } from "./shareLinks/store.ts";

const UPSTREAM_REPOSITORY = "lklynet/aurral";
const REPOSITORY = process.env.GITHUB_REPO || UPSTREAM_REPOSITORY;
const FEED_SETTING = `updates:feed:${REPOSITORY}`;
const MAX_NIGHTLY_NOTES = 8;

const releaseSchema = v.object({
  tag_name: v.string(),
  html_url: v.string(),
  body: v.nullish(v.string()),
});

const feedSchema = v.object({
  stable: v.nullable(
    v.object({ version: v.string(), url: v.string(), notes: v.array(v.string()) }),
  ),
  nightly: v.nullable(
    v.object({
      version: v.string(),
      sha: v.string(),
      commits: v.array(v.object({ sha: v.string(), subject: v.string() })),
    }),
  ),
});

type UpdateFeed = v.InferOutput<typeof feedSchema>;

function selectNightlyUpdate(
  version: string,
  nightly: NonNullable<ReturnType<typeof parseNightlyVersion>>,
  feedNightly: NonNullable<UpdateFeed["nightly"]>,
) {
  const latest = parseNightlyVersion(feedNightly.version);
  if (!latest || compareNightlyVersions(latest, nightly) <= 0) return null;
  const { commits } = feedNightly;
  const installedSha = nightly.sha;
  const installedAt = installedSha
    ? commits.findIndex((commit) => commit.sha.startsWith(installedSha))
    : -1;
  const newer = installedAt === -1 ? commits : commits.slice(0, installedAt);
  const url =
    installedSha && latest.sha
      ? `https://github.com/${REPOSITORY}/compare/${installedSha}...${latest.sha}`
      : desktopReleaseUrl(feedNightly.version);
  return {
    channel: "nightly" as const,
    current: versionLabel(version),
    latest: versionLabel(feedNightly.version),
    url,
    notes: newer
      .slice(0, MAX_NIGHTLY_NOTES)
      .map((commit) => commit.subject)
      .reverse(),
  };
}

export function selectAvailableUpdate(version: string, feed: UpdateFeed | null) {
  const nightly = parseNightlyVersion(version);
  if (nightly) {
    return feed?.nightly ? selectNightlyUpdate(version, nightly, feed.nightly) : null;
  }
  if (!feed?.stable || compareReleaseVersions(feed.stable.version, version) <= 0) return null;
  return {
    channel: "stable" as const,
    current: version,
    latest: feed.stable.version,
    url: feed.stable.url,
    notes: feed.stable.notes,
  };
}

export const feedFromRelease = (release: v.InferOutput<typeof releaseSchema>): UpdateFeed => ({
  stable: {
    version: release.tag_name.replace(/^v/, ""),
    url: release.html_url,
    notes: extractReleaseNoteItems(release.body, MAX_NIGHTLY_NOTES),
  },
  nightly: null,
});

async function fetchFeed(everyHours: number) {
  const ownRepository = REPOSITORY !== UPSTREAM_REPOSITORY;
  const response = await fetch(
    ownRepository
      ? `https://api.github.com/repos/${REPOSITORY}/releases/latest`
      : `${SHARE_ORIGIN}/api/updates?version=${encodeURIComponent(APP_VERSION)}&every=${everyHours}`,
    {
      headers: {
        Accept: ownRepository ? "application/vnd.github+json" : "application/json",
      },
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok) {
    throw new Error(`${ownRepository ? "GitHub" : "aurral.org"} answered ${response.status}`);
  }
  const body: unknown = await response.json();
  return ownRepository ? feedFromRelease(v.parse(releaseSchema, body)) : v.parse(feedSchema, body);
}

export function getAvailableUpdate() {
  return selectAvailableUpdate(APP_VERSION, dbOps.getJSONSetting(FEED_SETTING, feedSchema));
}

export async function checkForUpdates(everyHours: number) {
  if (!releaseChannel(APP_VERSION)) return;
  try {
    dbOps.setJSONSetting(FEED_SETTING, await fetchFeed(everyHours));
  } catch (error) {
    logger.debug("system", "Could not check for updates:", {
      message: asAppError(error)?.message,
    });
  }
}
