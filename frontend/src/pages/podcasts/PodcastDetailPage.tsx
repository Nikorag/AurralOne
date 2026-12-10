import { useMemo, useState } from "react";
import { useLocation, useParams } from "react-router";
import { AlertCircle, Mic, Play, RefreshCw, Settings, Share } from "../../components/icons";
import { LibraryItemMenu } from "../../components/LibraryItemMenu";
import { Select } from "../../components/Select";
import StatePanel from "../../components/StatePanel";
import TooltipButton from "../../components/TooltipButton";
import { SkeletonFeedPage } from "../../components/Skeletons";
import { EpisodeRow, PodcastArt } from "../../components/podcasts/podcastUi";
import { formatPublished } from "../../components/podcasts/podcastFormat";
import { usePodcastPlayer } from "../../contexts/podcastPlayerContext";
import { useToast } from "../../contexts/ToastContext";
import { getAppBasePath } from "../../utils/basePath";
import { copyText, sharedEpisodeId, showLink } from "../../utils/podcastLinks";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import {
  useFollowPodcast,
  usePodcast,
  usePodcastEpisode,
  usePodcastEpisodes,
  useRefreshPodcast,
  type EpisodeFilter,
  type Podcast,
  type PodcastEpisode,
  type EpisodeSort,
} from "../../hooks/usePodcasts";
import { PodcastSettingsDialog, UnfollowDialog } from "./PodcastSettingsDialog";
import { PodcastsHeader } from "./podcastShared";

const FILTERS: { value: EpisodeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unplayed", label: "Unplayed" },
  { value: "in_progress", label: "In progress" },
  { value: "downloaded", label: "Downloaded" },
  { value: "played", label: "Played" },
];

const SORTS: { value: EpisodeSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
];

const EMPTY_MESSAGES: Record<EpisodeFilter, string> = {
  all: "This feed has no episodes yet.",
  unplayed: "You're all caught up.",
  in_progress: "Nothing in progress.",
  downloaded: "No episodes of this show are on the server for you.",
  played: "You haven't finished any episodes yet.",
};

type Dialog = "settings" | "unfollow" | null;

const playLabel = (resume: boolean, next: boolean) => {
  if (resume) return "Continue";
  if (next) return "Play next episode";
  return "Play latest";
};

function pickTarget(episodes: PodcastEpisode[]) {
  const next = episodes.find((episode) => !episode.progress.played);
  const resume = episodes.find(
    (episode) => !episode.progress.played && episode.progress.positionSeconds > 5,
  );
  return { next, resume, target: resume ?? next ?? episodes[0] };
}

function PlayTargetButton({
  target,
  resume,
  next,
}: {
  target: PodcastEpisode | undefined;
  resume: boolean;
  next: boolean;
}) {
  const player = usePodcastPlayer();
  if (!target) return null;
  return (
    <button type="button" className="btn btn-primary" onClick={() => player.play(target)}>
      <Play className="artist-icon-sm" aria-hidden="true" />
      {playLabel(resume, next)}
    </button>
  );
}

function SharedEpisode({ episode }: { episode: PodcastEpisode }) {
  return (
    <section className="podcast-section" aria-label="Shared episode">
      <h2 className="podcast-section__title">Shared with you</h2>
      <EpisodeRow episode={episode} />
    </section>
  );
}

function PodcastDialogs({
  dialog,
  podcast,
  onClose,
}: {
  dialog: Dialog;
  podcast: Podcast;
  onClose: () => void;
}) {
  if (dialog === "settings" && podcast.follow) {
    return <PodcastSettingsDialog podcast={podcast} follow={podcast.follow} onClose={onClose} />;
  }
  if (dialog === "unfollow") return <UnfollowDialog podcast={podcast} onClose={onClose} />;
  return null;
}

function HeroDescription({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div>
      <p className={`podcast-hero__description${expanded ? "" : " is-clamped"}`}>{text}</p>
      {text.length > 220 ? (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      ) : null}
    </div>
  );
}

function FollowActions({
  podcast,
  onDialog,
}: {
  podcast: Podcast;
  onDialog: (dialog: Dialog) => void;
}) {
  const follow = useFollowPodcast();
  if (!podcast.follow) {
    return (
      <button
        type="button"
        className="btn btn-secondary"
        disabled={follow.isPending}
        onClick={() => follow.mutate({ id: podcast.id })}
      >
        Follow
      </button>
    );
  }
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => onDialog("unfollow")}>
        Following
      </button>
      <button type="button" className="btn btn-ghost" onClick={() => onDialog("settings")}>
        <Settings className="artist-icon-sm" aria-hidden="true" />
        Download settings
      </button>
    </>
  );
}

function ShareMenu({ podcast }: { podcast: Podcast }) {
  const { showError, showSuccess } = useToast();
  return (
    <LibraryItemMenu
      label={podcast.title}
      contextMenu={false}
      triggerIcon={<Share aria-hidden="true" />}
      triggerLabel="Share"
      triggerClassName="btn btn-ghost btn-icon"
      items={[
        {
          id: "copy-feed",
          label: "Copy RSS feed URL",
          description: "Works in any podcast app",
          onSelect: async () => {
            if (podcast.feed.url && (await copyText(podcast.feed.url))) {
              showSuccess("Feed URL copied");
            } else showError("Couldn't copy the feed URL");
          },
        },
        {
          id: "copy-link",
          label: "Copy link to this show",
          description: "Opens it for people on this server",
          onSelect: async () => {
            const link = showLink(window.location.origin, getAppBasePath(), podcast.id);
            if (await copyText(link)) showSuccess("Link copied");
            else showError("Couldn't copy the link");
          },
        },
      ]}
    />
  );
}

function FeedStatus({ feed, categories }: Pick<Podcast, "feed" | "categories">) {
  const feedFailed = Boolean(feed.error);
  return (
    <p className="podcast-feed-status" data-tone={feedFailed ? "danger" : undefined}>
      {feedFailed ? (
        <>
          <AlertCircle className="artist-icon-xs" aria-hidden="true" /> Last refresh failed:{" "}
          {feed.error}.{" "}
        </>
      ) : null}
      {feed.lastSuccessAt
        ? `Last updated ${formatPublished(feed.lastSuccessAt)}`
        : "Not refreshed yet"}
      {categories.length ? ` · ${categories.join(", ")}` : ""}
    </p>
  );
}

function EpisodeResults({
  query,
  episodes,
  filter,
}: {
  query: ReturnType<typeof usePodcastEpisodes>;
  episodes: PodcastEpisode[];
  filter: EpisodeFilter;
}) {
  if (query.isPending) return <SkeletonFeedPage label="Loading episodes" />;
  if (query.isError) {
    return (
      <StatePanel
        role="alert"
        icon={<AlertCircle />}
        title="Couldn't load episodes"
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  if (!episodes.length) return <StatePanel icon={<Mic />} title={EMPTY_MESSAGES[filter]} />;
  return (
    <>
      <div className="podcast-episodes" role="list">
        {episodes.map((episode) => (
          <div role="listitem" key={episode.id}>
            <EpisodeRow episode={episode} />
          </div>
        ))}
      </div>
      {query.hasNextPage ? (
        <button
          type="button"
          className="btn btn-secondary"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Show more episodes
        </button>
      ) : null}
    </>
  );
}

export default function PodcastDetailPage() {
  const { id: rawId } = useParams();
  const id = Number(rawId);
  const { search } = useLocation();
  const sharedId = sharedEpisodeId(search, id);
  const sharedEpisode = usePodcastEpisode(sharedId).data?.episode;
  const podcastQuery = usePodcast(id);
  const podcast = podcastQuery.data?.podcast;
  useDocumentTitle(podcast?.title ?? "Podcast");

  const [filter, setFilter] = useState<EpisodeFilter>("all");
  const [sort, setSort] = useState<EpisodeSort>("newest");
  const [dialog, setDialog] = useState<Dialog>(null);
  const episodesQuery = usePodcastEpisodes(id, filter, sort);
  const refresh = useRefreshPodcast();
  const episodes = useMemo(
    () => episodesQuery.data?.pages.flatMap((page) => page.episodes) ?? [],
    [episodesQuery.data],
  );

  if (podcastQuery.isPending) return <SkeletonFeedPage label="Loading podcast" />;
  if (podcastQuery.isError || !podcast) {
    return (
      <div className="podcast-page">
        <PodcastsHeader />
        <StatePanel
          role="alert"
          icon={<Mic />}
          title="Couldn't load this podcast"
          message="It may have been removed, or the server isn't reachable."
          onRetry={() => void podcastQuery.refetch()}
          retrying={podcastQuery.isFetching}
        />
      </div>
    );
  }

  const { next, resume, target } = pickTarget(episodes);

  return (
    <div className="podcast-page">
      <header className="podcast-hero">
        <PodcastArt src={podcast.imageUrl} className="podcast-hero__art" />
        <div className="podcast-hero__copy">
          <h1 className="page-title">{podcast.title}</h1>
          {podcast.publisher ? (
            <p className="podcast-hero__publisher">{podcast.publisher}</p>
          ) : null}
          {podcast.description ? <HeroDescription text={podcast.description} /> : null}
          <div className="podcast-hero__actions">
            <PlayTargetButton target={target} resume={Boolean(resume)} next={Boolean(next)} />
            <FollowActions podcast={podcast} onDialog={setDialog} />
            <ShareMenu podcast={podcast} />
            <TooltipButton
              label="Check for new episodes"
              className="btn btn-ghost btn-icon"
              disabled={refresh.isPending}
              onClick={() => refresh.mutate({ id: podcast.id })}
            >
              <RefreshCw className="artist-icon-sm" aria-hidden="true" />
            </TooltipButton>
          </div>
          <FeedStatus feed={podcast.feed} categories={podcast.categories} />
        </div>
      </header>

      {sharedEpisode?.podcastId === podcast.id ? <SharedEpisode episode={sharedEpisode} /> : null}

      <section className="podcast-section" aria-label="Episodes">
        <div className="podcast-toolbar">
          <div className="podcast-page__tabs" role="group" aria-label="Episode filter">
            {FILTERS.map((entry) => (
              <button
                key={entry.value}
                type="button"
                className={`artist-tab${entry.value === filter ? " is-active" : ""}`}
                aria-pressed={entry.value === filter}
                onClick={() => setFilter(entry.value)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <Select aria-label="Sort episodes" value={sort} options={SORTS} onChange={setSort} />
        </div>
        <EpisodeResults query={episodesQuery} episodes={episodes} filter={filter} />
      </section>

      <PodcastDialogs dialog={dialog} podcast={podcast} onClose={() => setDialog(null)} />
    </div>
  );
}
