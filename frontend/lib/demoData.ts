// Pristine SAMPLE data for the reviewer demo workspace. Everything here is fictional.
/* eslint-disable @typescript-eslint/no-explicit-any */

const OWNER_ID = "demo-owner";

// Small deterministic PRNG so the sample looks the same on every load
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function avatar(name: string, hue: number) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">` +
    `<rect width="160" height="160" fill="hsl(${hue},55%,38%)"/>` +
    `<text x="80" y="80" text-anchor="middle" dominant-baseline="central" font-family="Arial,sans-serif" font-size="64" font-weight="700" fill="#fff">${initials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function descriptor(rand: () => number): number[] {
  return Array.from({ length: 128 }, () => (rand() - 0.5) * 0.4);
}

const PEOPLE: Array<[string, string, number | null, number, number]> = [
  // name, role, monthly_salary, paid_leaves_pm, joining days ago
  ["Orrin Vexley", "Sales Advisor", 32000, 2, 640],
  ["Linnea Harrowgate", "Service Manager", 52000, 2, 1100],
  ["Bastian Quillon", "Mechanic", 28000, 1, 420],
  ["Tamsin Verholt", "Front Desk", 24000, 2, 300],
  ["Dorian Ashcombe", "Parts Counter", 26000, 1, 520],
  ["Wrenna Kettleby", "Accounts", 38000, 2, 800],
  ["Fenwick Alderidge", "Detailing", 21000, 1, 200],
  ["Ilsa Marrowby", "Test Drive Coordinator", 27000, 2, 150],
];

const iso = (d: Date) => d.toISOString().slice(0, 10);

export function buildDemoDb() {
  const now = new Date();
  const rand = rng(20240607);

  const owners = [
    { id: OWNER_ID, user_id: "demo-user", email: "reviewer@demo.local", org_name: "Demo Motors (sample)", created_at: now.toISOString() },
  ];

  const employees = PEOPLE.map(([name, role, salary, leaves, joinedDaysAgo], i) => {
    const joined = new Date(now.getTime() - joinedDaysAgo * 86400000);
    return {
      id: `demo-emp-${i + 1}`,
      owner_id: OWNER_ID,
      name,
      role,
      photo_urls: [avatar(name, (i * 47 + 200) % 360)],
      face_descriptors: [descriptor(rand), descriptor(rand), descriptor(rand)],
      monthly_salary: salary,
      paid_leaves_pm: leaves,
      joining_date: iso(joined),
      created_at: new Date(now.getTime() - (PEOPLE.length - i) * 86400000 * 30).toISOString(),
    };
  });

  const settings = [
    {
      id: "demo-settings", owner_id: OWNER_ID, arrival_time: "09:00:00", departure_time: "17:00:00",
      report_frequency: "weekly", report_email: "", report_enabled: false,
      smtp_host: "smtp.gmail.com", smtp_user: "", smtp_pass: "", updated_at: now.toISOString(),
    },
  ];

  const local = (dateStr: string, h: number, m: number) => {
    const [y, mo, d] = dateStr.split("-").map(Number);
    return new Date(y, mo - 1, d, h, m, 0).toISOString();
  };

  const attendance: any[] = [];
  for (let back = 0; back <= 21; back++) {
    const day = new Date(now.getTime() - back * 86400000);
    const ds = iso(day);
    const dow = new Date(`${ds}T12:00:00Z`).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    employees.forEach((emp, i) => {
      if (back === 0 && i === 6) return; // one person absent today
      if (back > 0 && rand() < 0.08) return; // occasional absence
      const late = rand() < 0.22;
      let entry = late
        ? local(ds, 9, 5 + Math.floor(rand() * 35))
        : local(ds, 8, 40 + Math.floor(rand() * 20));
      let exit: string | null = null;
      if (back > 0) {
        const early = rand() < 0.1;
        exit = early ? local(ds, 15, 20 + Math.floor(rand() * 20)) : local(ds, 17, Math.floor(rand() * 50));
      } else if (new Date(entry) > now) {
        entry = new Date(now.getTime() - (i + 1) * 7 * 60000).toISOString();
      }
      attendance.push({
        id: `demo-att-${ds}-${i}`,
        employee_id: emp.id,
        owner_id: OWNER_ID,
        date: ds,
        entry_time: entry,
        exit_time: exit,
        is_late: late,
        // not a real column: marks sample check-ins as made by the face scanner
        method: "face_recognition",
        created_at: entry,
      });
    });
  }

  return { owners, employees, settings, attendance, monthly_reports: [] as any[] };
}

export type DemoDb = ReturnType<typeof buildDemoDb>;
