"use client";
// In-browser mock of the subset of the supabase-js client this app uses.
// Used only in demo mode: makes ZERO network requests; data lives in memory
// (a copy of the sample data) and resets on reload / sign out.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { buildDemoDb, DemoDb } from "./demoData";
import { clearDemoCookie } from "./demo";

let db: DemoDb | null = null;
const photos = new Map<string, string>(); // storage path -> data URL
const getDb = () => (db ??= buildDemoDb());

export function resetDemoDb() {
  db = null;
  photos.clear();
}

const DEMO_USER = {
  id: "demo-user",
  email: "reviewer@demo.local",
  identities: [{ provider: "email" }],
};

const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const ok = (data: any, extra: object = {}) => ({ data, error: null, ...extra });
const fail = (message: string) => ({ data: null, error: { message } });

// PostgREST-like order: nulls last for asc, first for desc
function compare(a: any, b: any, asc: boolean) {
  if (a == null && b == null) return 0;
  if (a == null) return asc ? 1 : -1;
  if (b == null) return asc ? -1 : 1;
  const r = a < b ? -1 : a > b ? 1 : 0;
  return asc ? r : -r;
}

class Query implements PromiseLike<any> {
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private payload: any = null;
  private upsertOpts: any = {};
  private selectStr = "*";
  private selectOpts: any = {};
  private filters: Array<(r: any) => boolean> = [];
  private orders: Array<{ col: string; asc: boolean }> = [];
  private lim: number | null = null;
  private wantSingle = false;

  constructor(private table: string) {}

  select(cols = "*", opts: any = {}) { this.selectStr = cols; this.selectOpts = opts ?? {}; return this; }
  insert(rows: any) { this.op = "insert"; this.payload = rows; return this; }
  update(values: any) { this.op = "update"; this.payload = values; return this; }
  upsert(rows: any, opts: any = {}) { this.op = "upsert"; this.payload = rows; this.upsertOpts = opts; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this; }
  lt(c: string, v: any) { this.filters.push((r) => r[c] < v); return this; }
  lte(c: string, v: any) { this.filters.push((r) => r[c] <= v); return this; }
  gte(c: string, v: any) { this.filters.push((r) => r[c] >= v); return this; }
  order(col: string, o: { ascending?: boolean } = {}) { this.orders.push({ col, asc: o.ascending !== false }); return this; }
  limit(n: number) { this.lim = n; return this; }
  single() { this.wantSingle = true; return this; }

  then<R1 = any, R2 = never>(
    onfulfilled?: ((v: any) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((e: any) => R2 | PromiseLike<R2>) | null
  ): PromiseLike<R1 | R2> {
    return Promise.resolve().then(() => this.run()).then(onfulfilled, onrejected);
  }

  private embed(row: any) {
    const out = clone(row);
    const m = this.selectStr.match(/employees\(([^)]*)\)/);
    if (m && this.table === "attendance") {
      const emp = getDb().employees.find((e) => e.id === row.employee_id);
      const cols = m[1].split(",").map((s) => s.trim());
      out.employees = emp
        ? Object.fromEntries(cols.map((c) => [c, (emp as any)[c] ?? null]))
        : null;
    }
    return out;
  }

  private finish(rows: any[], count?: number) {
    if (this.wantSingle) {
      return rows.length === 1
        ? ok(rows[0])
        : fail(rows.length === 0 ? "No rows found" : "Multiple rows returned");
    }
    return ok(rows, count === undefined ? {} : { count });
  }

  private run(): any {
    const T: any[] = (getDb() as any)[this.table];
    if (!T) return fail(`Unknown table ${this.table}`);
    const matches = () => T.filter((r) => this.filters.every((f) => f(r)));

    switch (this.op) {
      case "select": {
        let rows = matches();
        for (const { col, asc } of [...this.orders].reverse()) {
          rows = [...rows].sort((a, b) => compare(a[col], b[col], asc));
        }
        const total = rows.length;
        if (this.lim != null) rows = rows.slice(0, this.lim);
        if (this.selectOpts.head) return { data: null, error: null, count: total };
        const res = this.finish(rows.map((r) => this.embed(r)));
        return this.selectOpts.count ? { ...res, count: total } : res;
      }
      case "insert":
      case "upsert": {
        const incoming: any[] = Array.isArray(this.payload) ? this.payload : [this.payload];
        const keys: string[] = this.op === "upsert" && this.upsertOpts.onConflict
          ? String(this.upsertOpts.onConflict).split(",").map((s) => s.trim())
          : [];
        const saved: any[] = [];
        for (const row of incoming) {
          const existing = keys.length ? T.find((r) => keys.every((k) => r[k] === row[k])) : undefined;
          if (existing) {
            if (!this.upsertOpts.ignoreDuplicates) Object.assign(existing, row);
            continue;
          }
          if (this.table === "employees" && T.some((r) => r.owner_id === row.owner_id && r.name === row.name)) {
            return fail('duplicate key value violates unique constraint "employees_owner_id_name_key"');
          }
          if (this.table === "attendance" && T.some((r) => r.employee_id === row.employee_id && r.date === row.date)) {
            return fail('duplicate key value violates unique constraint "attendance_employee_id_date_key"');
          }
          const full = { id: uuid(), created_at: new Date().toISOString(), ...row };
          T.push(full);
          saved.push(full);
        }
        return this.finish(saved.map((r) => clone(r)));
      }
      case "update": {
        const rows = matches();
        rows.forEach((r) => Object.assign(r, this.payload));
        return this.finish(rows.map((r) => clone(r)));
      }
      case "delete": {
        const rows = matches();
        const ids = new Set(rows.map((r) => r.id));
        (getDb() as any)[this.table] = T.filter((r) => !ids.has(r.id));
        if (this.table === "employees") {
          const d = getDb();
          d.attendance = d.attendance.filter((a: any) => !ids.has(a.employee_id));
          d.monthly_reports = d.monthly_reports.filter((a: any) => !ids.has(a.employee_id));
        }
        return this.finish([]);
      }
    }
  }
}

const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => resolve("");
    fr.readAsDataURL(blob);
  });

export function createDemoClient(): any {
  return {
    from: (table: string) => new Query(table),
    auth: {
      getUser: async () => ok({ user: DEMO_USER }),
      signInWithPassword: async () => ok({ user: DEMO_USER, session: {} }),
      signUp: async () => fail("Sign-up is disabled in the demo workspace."),
      signOut: async () => {
        clearDemoCookie();
        resetDemoDb();
        return { error: null };
      },
    },
    storage: {
      from: (_bucket: string) => ({
        upload: async (path: string, blob: Blob) => {
          photos.set(path, await readAsDataUrl(blob));
          return ok({ path });
        },
        createSignedUrl: async (path: string) => {
          const url = path.startsWith("data:") ? path : photos.get(path);
          return url ? ok({ signedUrl: url }) : fail("Object not found");
        },
      }),
    },
    // delete_my_account: nothing real to delete in the demo
    rpc: async (_fn: string) => ok(null),
  };
}
