import { notFound } from "next/navigation";
import ChangelogList from "@/components/ChangelogList";
import { getAppLive } from "@/lib/app-data";
import { getLocks } from "@/lib/locks";

export const metadata = { title: "Changelogs" };

export default async function ChangelogsPage({ params }) {
  const { slug } = await params;
  const app = await getAppLive(slug);
  if (!app) notFound();
  const locks = await getLocks();
  return <ChangelogList slug={slug} versions={app.versions} dlAll={locks.allDl} dlOld={locks.oldDl} />;
}
