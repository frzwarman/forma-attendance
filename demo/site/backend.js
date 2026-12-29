// The invented event's database, in this browser only. It answers the app's own requests to /rest and /storage; shapes and
// rules follow tests/e2e/supabase-stub.ts. Loaded before the app's scripts. Nothing here can reach a network: a request to
// any other address than this site's own files is refused.
(() => {
  const KEY = "forma.demo", DAY = 864e5, WIB = 7 * 36e5, HALL_AFTER = 2400; // longer than the wall's own 2 s, so your vote stands there alone first
  const files = window.fetch.bind(window);
  const iso = (t) => new Date(t).toISOString();
  const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

  /* ---------- the invented event ---------- */
  const FIRST = "Budi Siti Agus Dewi Rudi Nina Hendra Wulan Joko Ratna Fajar Intan Bayu Lestari Dimas Putri".split(" ");
  const LAST = "Santoso Rahmawati Wijaya Kusuma Hartono Pratiwi Saputra Nugroho Wibowo Siregar Hasibuan Simanjuntak".split(" ");
  const person = (i) => `${FIRST[i % 16]} ${LAST[(i * 5 + (i >> 4)) % 12]}`;
  const pick = (list, i) => list[(i * 7 + (i >> 3)) % list.length];
  const NOTES = [
    "The coffee is good, the chairs are not.",
    "Very cold in here. Bringing a jacket tomorrow.",
    "Lunch was too short.",
    "The car park is far. Good exercise.",
    "The microphone died once. We could still hear you.",
    "See you next year.",
  ];
  const POLL = { options: ["Round tables", "Classroom", "Theatre", "U-shape"], max_picks: 1, is_open: true, title: "How should we sit tomorrow?", subtitle: "One phone, one vote." };
  function seed() {
    const t0 = Date.now(), today = Math.floor((t0 + WIB) / DAY) * DAY - WIB;
    const at = (day, minute) => today + day * DAY + minute * 6e4;
    const minute = (n) => 445 + [0, 12, 25, 31, 40, 48, 55, 63, 72, 90, 118, 150, 165, 215, 230, 290][(n * 11) % 16] + (n % 9);
    // 118 people over three days; the last ones walk in while you watch
    const checkins = Array.from({ length: 132 }, (_, i) => {
      const day = i < 67 ? -2 : i < 101 ? -1 : 0, again = i < 96;
      const first = day ? at(day, minute(i % 67)) : i < 118 ? t0 - (118 - i) * 97e3 : t0 + (i - 117) * 9e3;
      return {
        id: id(1000 + i), created_at: iso(first), name: person(i), phone: `0812 0000 ${String(i).padStart(4, "0")}`, email: `guest${i + 1}@example.org`, jabatan: null, address: null, latitude: null, longitude: null,
        divisi: pick(["Legal", "Press", "Office", "Legal", "Data", "Press", "Legal", "People", "Office"], i), room_number: i % 3 ? null : String(501 + (i % 40)),
        answers: { "T-shirt size": pick(["L", "M", "XL", "L", "M", "S", "L"], i), Lunch: pick(["Grilled chicken", "Fish", "Grilled chicken", "Vegetables", "Fish", "Grilled chicken"], i) }, file_path: null,
        check_in_date: iso(first + WIB).slice(0, 10), check_out_date: null, checked_out_at: day && i % 11 ? iso(at(day, 1020)) : null,
        last_checked_in_at: again ? iso(Math.min(at(day === -2 ? -1 : 0, 470 + ((i * 13) % 80)), t0 - 6e5 - i * 4e3)) : null, checkin_count: again ? 2 : 1,
      };
    });
    return {
      t0, checkins, tokens: {}, ballots: [], n: 5000,
      sessions: [{ label: "Sesi 1", started_at: iso(t0 - 6e5) }],
      polls: [{ id: id(1), created_at: iso(t0 - 3e5), ...POLL }],
      wheel: Array.from({ length: 14 }, (_, i) => ({ id: id(2000 + i), position: i + 1, name: person(i + 3), note: NOTES[i % 6], prize: ["Umbrella", "Thermos"][i - 12] ?? "", won_at: i > 11 ? iso(t0 - (20 - i) * 6e4) : null })),
      feedback: NOTES.map((message, i) => ({ id: id(3000 + i), created_at: iso(t0 - (i + 2) * 17 * 6e4), checkin_id: id(1000 + i * 9), message })),
      settings: {
        id: 1, event_name: "Guest book", welcome_text: "Any name will do. Nothing leaves this browser.", logo_path: "forma-logo.svg", background_path: null, accent_color: "#e51921" /* the app's red, a shade darker: white words on it reach 4.5:1 */, background_color: "#00243f",
        surface_color: "#ffffff", text_color: "#1e1e1e", whatsapp_number: null, updated_at: iso(t0), illustration_hidden: true, form_fields: [],
        event_content: { banner: false, opening: [], closing: [], rundown: [], speakers: [], materials: [] },
      },
    };
  }

  /* ---------- where it is kept ---------- */
  // Storage where the browser allows it. Where it does not (cookies blocked), the hall page's memory, which both frames reach.
  let home = window;
  try {
    if (window.parent.location.origin === location.origin) home = window.parent;
  } catch {
    /* another site's page around this one: keep to ourselves */
  }
  const kept = () => {
    try {
      return localStorage.getItem(KEY) ?? home.formaMemory;
    } catch {
      return home.formaMemory;
    }
  };
  function store(s) {
    home.formaMemory = JSON.stringify(s);
    try {
      localStorage.setItem(KEY, home.formaMemory);
    } catch {
      /* blocked: the memory above does */
    }
    return s;
  }
  // Everything goes, also what the app itself keeps on a phone: who checked in and what they voted.
  function forget() {
    home.formaMemory = undefined;
    try {
      for (const key of Object.keys(localStorage)) if (/^(forma\.demo|guestbook\.)/.test(key)) localStorage.removeItem(key);
    } catch {
      /* nothing was kept */
    }
  }
  const load = () => JSON.parse(kept() ?? "null") ?? store(seed());
  // An event lasts half a day. Later, or when it cannot be read, the page starts afresh; never under a frame of a running one.
  if (home === window)
    try {
      if (Date.now() - JSON.parse(kept() ?? "null")?.t0 > DAY / 2) forget();
    } catch {
      forget();
    }

  /* ---------- the vote ---------- */
  const open = ({ hall: _hall, lead: _lead, closed: _closed, over: _over, ...poll }) => poll;
  // The hall answers once you have voted: 87 more phones (race.js), each at its moment.
  const hall = (p) => (p.hall ? window.formaRace(p.id, p.options.length, p.lead).map((v) => ({ ...v, at: p.hall + v.at })) : []);
  // The vote under way. The organiser closes it, once, when the hall's last phone is in.
  function latest(s) {
    const p = s.polls.at(-1), end = p.is_open && !p.over && hall(p).at(-1)?.at;
    return end && end <= Date.now() ? Object.assign(p, { is_open: false, closed: end, over: true }) : p;
  }
  function count(s, p) {
    const picks = [...hall(p).filter((v) => v.at <= Math.min(Date.now(), p.closed ?? Infinity)).map((v) => [v.pick]), ...s.ballots.filter((b) => b.poll_id === p.id).map((b) => b.picks)];
    return { poll: open(p), voters: picks.length, counts: p.options.map((_, i) => picks.filter((b) => b.includes(i)).length) };
  }

  /* ---------- the functions of the database ---------- */
  const no = (message, code = "P0001", status = 400) => ({ status, body: { code, message } });
  const digits = (v) => String(v).replace(/\D/g, "").replace(/^62(?=\d{7})/, "0");
  const here = (s) => s.checkins.filter((c) => Date.parse(c.created_at) <= Date.now());
  const rpc = {
    guestbook_official_stays: () => [],
    guestbook_check_in(s, b) {
      const now = Date.now(), token = crypto.randomUUID();
      const row = here(s).find((c) => digits(c.phone) === digits(b.p_phone));
      if (row) {
        // the same number again is the same person: one row, one more check-in
        Object.assign(row, { last_checked_in_at: iso(now), checkin_count: row.checkin_count + 1, checked_out_at: null, email: b.p_email });
        s.tokens[token] = row.id;
        return { status: "returning", created_at: row.created_at, last_checked_in_at: row.last_checked_in_at, checkout_token: token };
      }
      const made = {
        id: id(++s.n), created_at: iso(now), name: b.p_name, phone: b.p_phone, email: b.p_email, jabatan: null, divisi: b.p_divisi ?? null, room_number: b.p_room_number ?? null, answers: b.p_answers ?? null,
        address: null, latitude: null, longitude: null, file_path: b.p_file_path ?? null, check_in_date: iso(now + WIB).slice(0, 10), check_out_date: null, checked_out_at: null, last_checked_in_at: null, checkin_count: 1, mine: true,
      };
      s.checkins.push(made);
      s.tokens[token] = made.id;
      s.wheel.push({ id: id(++s.n), position: s.wheel.length + 1, name: b.p_name, note: "", prize: "", won_at: null, mine: true }); // you are in the draw too
      return { status: "created", created_at: made.created_at, checkout_token: token };
    },
    guestbook_check_out(s, b) {
      const row = s.checkins.find((c) => c.id === s.tokens[b.p_token]);
      if (!row) return no("This check-out code is not known");
      const status = row.checked_out_at ? "already" : "checked_out";
      row.checked_out_at ??= iso(Date.now());
      return { status, name: row.name, checked_out_at: row.checked_out_at };
    },
    guestbook_send_feedback(s, b) {
      const checkin_id = s.tokens[b.p_token], message = String(b.p_message ?? "").trim();
      if (!checkin_id) return no("This check-in is not known");
      if (!message) return no("Write something first");
      const created_at = iso(Date.now());
      s.feedback.unshift({ id: id(++s.n), created_at, checkin_id, message });
      for (const entry of s.wheel) if (entry.mine) entry.note = message; // shown beside the winner
      return { status: "sent", created_at };
    },
    guestbook_admin_check_out(s, b) {
      const row = s.checkins.find((c) => c.id === b.p_checkin_id);
      return row ? (row.checked_out_at = b.p_undo ? null : row.checked_out_at ?? iso(Date.now())) : no("This guest is not known");
    },
    guestbook_check_out_all(s) {
      const rows = here(s).filter((c) => !c.checked_out_at);
      for (const row of rows) row.checked_out_at = iso(Date.now());
      return rows.length;
    },
    guestbook_start_session(s, b) {
      const started_at = iso(Date.now());
      s.sessions.push({ label: b.p_label, started_at });
      return started_at;
    },
    guestbook_save_poll(s, b) {
      const options = b.p_options.map((o) => String(o).trim()), last = latest(s);
      const words = { title: String(b.p_title ?? "").trim(), subtitle: String(b.p_subtitle ?? "").trim() };
      if (options.length < 2 || options.length > 20) return no("2 to 20 options, please");
      if (last.max_picks === b.p_max_picks && last.options.join("\n") === options.join("\n")) Object.assign(last, { is_open: true, closed: undefined, ...words });
      else s.polls.push({ id: id(++s.n), created_at: iso(Date.now()), options, max_picks: b.p_max_picks, is_open: true, ...words });
      return open(latest(s));
    },
    guestbook_close_poll: (s) => open(Object.assign(latest(s), { is_open: false, closed: Date.now(), over: true })),
    guestbook_reset_poll(s) {
      s.polls.push({ ...open(latest(s)), id: id(++s.n), created_at: iso(Date.now()) });
      return open(latest(s));
    },
    guestbook_cast_ballot(s, b) {
      const p = latest(s), old = s.ballots.find((x) => x.poll_id === p.id && x.device_id === b.p_device_id);
      if (p.id !== b.p_poll_id) return { status: "changed" };
      if (old) return { status: "already", picks: old.picks };
      if (!p.is_open) return { status: "closed" };
      const picks = [...b.p_picks].sort((x, y) => x - y);
      s.ballots.push({ poll_id: p.id, device_id: b.p_device_id, picks });
      p.lead ??= picks[0];
      p.hall ??= Date.now() + HALL_AFTER;
      return { status: "recorded", picks };
    },
    guestbook_poll_results: (s) => count(s, latest(s)),
    guestbook_poll_history: (s) => (latest(s), s.polls.map((p) => count(s, p)).reverse()),
    guestbook_wheel_import(s, b) {
      s.wheel = b.p_entries.map((e, i) => ({ id: id(++s.n), position: i + 1, name: String(e.name).trim(), note: String(e.note ?? "").trim(), prize: "", won_at: null }));
      return s.wheel.length;
    },
    guestbook_wheel_spin(s, b) {
      const left = s.wheel.filter((e) => !e.won_at);
      if (!left.length) return { status: "empty" };
      const entry = left[Math.floor(Math.random() * left.length)];
      Object.assign(entry, { won_at: iso(Date.now()), prize: String(b.p_prize ?? "").trim() });
      return { status: "drawn", entry };
    },
  };
  const tables = {
    guestbook_settings: (s) => [s.settings],
    guestbook_sessions: (s) => s.sessions.slice(-1),
    guestbook_polls: (s) => [open(latest(s))],
    guestbook_feedback: (s) => s.feedback,
    // The app sets every name on the wheel as small as the longest one needs, so a long one is cut there.
    guestbook_wheel_entries: (s) => s.wheel.map((e) => (e.name.length > 20 ? { ...e, name: `${e.name.slice(0, 19).trimEnd()}…` } : e)),
    guestbook_checkins: (s, q) => here(s).sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(+(q.get("offset") ?? 0), +(q.get("offset") ?? 0) + +(q.get("limit") ?? 1000)),
  };
  function answer(method, url, body, one) {
    const [, kind, , name, fn] = url.pathname.split("/");
    if (kind === "storage") return { status: 200, body: { Key: url.pathname } };
    const s = load();
    let out;
    if (name === "rpc") out = rpc[fn] ? rpc[fn](s, body ?? {}) : no("not in the demo: " + fn, "PGRST202", 404);
    else {
      const rows = (tables[name] ?? (() => []))(s, url.searchParams), hit = (url.searchParams.get("id") ?? "").replace(/^eq\./, "");
      if (method === "PATCH") for (const row of rows) if (String(row.id) === hit) Object.assign(row, body);
      if (method === "DELETE" && name === "guestbook_wheel_entries") s.wheel = s.wheel.filter((e) => e.id !== hit);
      out = !one ? rows : rows[0] ?? no("no rows", "PGRST116", 406);
    }
    store(s);
    return out?.status > 99 ? out : { status: 200, body: out };
  }

  window.fetch = async (input, init = {}) => {
    const request = input instanceof Request ? input : null, url = new URL(request ? request.url : input, location.href);
    if (/^\/(rest|storage)\/v1\//.test(url.pathname) && !url.pathname.includes("/object/public/")) {
      const headers = new Headers(init.headers ?? request?.headers);
      let body;
      try {
        body = JSON.parse(init.body ?? (await request?.clone().text()));
      } catch {
        /* a file, or nothing */
      }
      await new Promise((done) => setTimeout(done, 120 + Math.random() * 180)); // as a phone on 4G would wait
      const out = answer((init.method ?? request?.method ?? "GET").toUpperCase(), url, body, (headers.get("accept") ?? "").includes("object"));
      return new Response(JSON.stringify(out.body ?? null), { status: out.status, headers: { "Content-Type": "application/json" } });
    }
    if (url.origin !== location.origin && !/^(blob|data):/.test(url.protocol)) throw new TypeError("The demo talks to no server.");
    return files(input, init);
  };

  // What the hall page asks.
  window.formaDemo = {
    again() {
      forget();
      home.location.assign("/");
    },
    you() {
      const s = load(), p = latest(s), guests = here(s), me = guests.find((c) => c.mine);
      return { name: me?.name, number: me && guests.filter((c) => c.created_at <= me.created_at).length, guests: guests.length, options: p.options, open: p.is_open, vote: p.lead, hall: hall(p) };
    },
  };
})();
