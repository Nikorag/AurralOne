import type { ComponentProps } from "react";
import { Mic } from "../../components/icons";
import StatePanel from "../../components/StatePanel";
import { SkeletonFeedPage } from "../../components/Skeletons";
import { EpisodeList } from "../../components/podcasts/podcastUi";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { usePodcastHistory } from "../../hooks/usePodcasts";
import { PodcastsHeader } from "./podcastShared";

function HistoryList({
  history,
  episodes,
}: {
  history: ReturnType<typeof usePodcastHistory>;
  episodes: ComponentProps<typeof EpisodeList>["episodes"];
}) {
  if (history.isError) {
    return (
      <StatePanel
        role="alert"
        icon={<Mic />}
        title="Couldn't load your listening history"
        onRetry={() => void history.refetch()}
        retrying={history.isFetching}
      />
    );
  }
  if (!episodes.length) {
    return (
      <StatePanel
        icon={<Mic />}
        title="Nothing here yet"
        message="Episodes you listen to will show up here."
      />
    );
  }
  return (
    <>
      <EpisodeList episodes={episodes} showPodcast removable />
      {history.hasNextPage ? (
        <button
          type="button"
          className="btn btn-secondary"
          disabled={history.isFetchingNextPage}
          onClick={() => void history.fetchNextPage()}
        >
          Show more
        </button>
      ) : null}
    </>
  );
}

export default function PodcastHistoryPage() {
  useDocumentTitle("Podcast history");
  const history = usePodcastHistory();
  if (history.isPending) return <SkeletonFeedPage label="Loading your listening history" />;
  const episodes = history.data?.pages.flatMap((page) => page.episodes) ?? [];
  return (
    <div className="podcast-page">
      <PodcastsHeader />
      <HistoryList history={history} episodes={episodes} />
    </div>
  );
}
