import Link from "next/link";

export default function UserLink({ username, className = "" }: { username: string | null | undefined; className?: string }) {
  if (!username) return <span className="muted">Anonyme</span>;
  return <Link href={`/u/${encodeURIComponent(username)}`} className={`ac-user ${className}`.trim()}>{username}</Link>;
}
