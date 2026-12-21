import { logout } from "@/app/actions";
import { getCurrentUser } from "@/lib/auth";

/** Sign out button. Use the light style on white pages, dark on the forge-surface headers. */
export function SignOutButton({ light = false, className = "" }: { light?: boolean; className?: string }) {
  return (
    <form action={logout} className={className}>
      <button className={light ? "btn-ghost py-1.5" : "btn border border-white/20 py-1.5 text-white hover:bg-white/10"}>Sign out</button>
    </form>
  );
}

/** For public pages: shows Sign out to signed-in visitors, otherwise the fallback. Wrap in Suspense. */
export async function SignOutIfSignedIn({ fallback = null }: { fallback?: React.ReactNode }) {
  return (await getCurrentUser()) ? <SignOutButton /> : fallback;
}
