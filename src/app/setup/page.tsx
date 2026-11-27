import { Wordmark } from "@/components/brand/primitives"

export const metadata = { title: "Setup required" }

export default function SetupPage() {
  const supabaseOk = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const aiOk = !!process.env.AI_API_KEY
  return (
    <div className="mx-auto max-w-xl px-6 py-20">
      <Wordmark className="text-3xl" />
      <h1 className="mt-10 font-display text-5xl">Almost ready.</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        NoStylist needs a few environment variables before it can run. Copy <code>.env.example</code> to{" "}
        <code>.env.local</code>, fill in the values and restart the server.
      </p>
      <ul className="mt-8 space-y-3 text-sm">
        <li className="flex justify-between rounded-xl border border-border bg-card px-4 py-3">
          <span>Supabase (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY)</span>
          <span className={supabaseOk ? "text-foreground" : "text-destructive"}>{supabaseOk ? "Configured" : "Missing"}</span>
        </li>
        <li className="flex justify-between rounded-xl border border-border bg-card px-4 py-3">
          <span>AI provider (AI_API_KEY)</span>
          <span className={aiOk ? "text-foreground" : "text-destructive"}>{aiOk ? "Configured" : "Missing"}</span>
        </li>
      </ul>
      <p className="mt-8 text-xs text-muted-foreground">See README.md for the full setup guide, including the database migration.</p>
    </div>
  )
}
