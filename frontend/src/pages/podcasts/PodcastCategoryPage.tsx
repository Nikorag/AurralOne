import { useParams } from "react-router";
import { Mic } from "../../components/icons";
import StatePanel from "../../components/StatePanel";
import { SkeletonSearchResults } from "../../components/Skeletons";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { usePodcastCategory, usePodcastHome } from "../../hooks/usePodcasts";
import { DirectoryResults, errorText, PodcastsHeader } from "./podcastShared";

function CategoryResults({ podcasts }: { podcasts: ReturnType<typeof usePodcastCategory> }) {
  if (podcasts.isPending) return <SkeletonSearchResults />;
  if (podcasts.isError) {
    return (
      <StatePanel
        role="alert"
        icon={<Mic />}
        title="Couldn't load this category"
        message={errorText(podcasts.error, "The podcast directories didn't respond.")}
        onRetry={() => void podcasts.refetch()}
        retrying={podcasts.isFetching}
      />
    );
  }
  if (podcasts.data.podcasts.length) return <DirectoryResults podcasts={podcasts.data.podcasts} />;
  return <StatePanel icon={<Mic />} title="No podcasts in this category right now" />;
}

export default function PodcastCategoryPage() {
  const { category = "" } = useParams();
  const home = usePodcastHome();
  const label = home.data?.categories.find((entry) => entry.id === category)?.label ?? "Category";
  useDocumentTitle(`${label} podcasts`);
  const podcasts = usePodcastCategory(category);
  return (
    <div className="podcast-page">
      <PodcastsHeader title={label} />
      <CategoryResults podcasts={podcasts} />
    </div>
  );
}
