"use client";
import { createBrowserClient } from "@supabase/ssr";
import { isDemoMode } from "./demo";
import { createDemoClient } from "./demoClient";

type Client = ReturnType<typeof createBrowserClient>;

export function createClient(): Client {
  // Demo (reviewer) mode: in-browser mock with sample data, no network calls
  if (isDemoMode()) return demoSingleton();
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

let _demo: Client | null = null;
function demoSingleton(): Client {
  return (_demo ??= createDemoClient() as Client);
}

// Convenience singleton for use in client components
let _client: Client | null = null;
export function supabase(): Client {
  if (isDemoMode()) return demoSingleton();
  if (!_client) _client = createClient();
  return _client;
}
