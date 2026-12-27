(function () {
  const $ = (id) => document.getElementById(id);
  const DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
  const PAGE = 20;
  let db = null, shown = PAGE, sort = "nearest";

  const store = {
    get(k, d) { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  const AWAY_MS = 30 * 60 * 1000; // back after this long: the chosen day and time are dropped
  let isCustomTime = false, meta = null;

  // the time on campus, whatever time zone the phone is set to
  const israelTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jerusalem", hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  function nowParts(ms = Date.now()) {
    const p = {};
    for (const { type, value } of israelTime.formatToParts(ms)) p[type] = value;
    const date = p.year + "-" + p.month + "-" + p.day;
    return { date, day: new Date(date + "T00:00Z").getUTCDay(), min: p.hour * 60 + +p.minute };
  }
  function setNow() {
    isCustomTime = false;
    const now = nowParts();
    const min = Math.min(now.min, 23 * 60 + 58); // so the end is always after the start
    const end = Math.min(min + 120, 23 * 60 + 59);
    $("today").textContent = "יום " + DAYS[now.day];
    $("day").value = String(now.day);
    $("start").value = Finder.fmt(min);
    $("end").value = Finder.fmt(end);
  }
  function durText(min) {
    if (min >= 600) return "כל היום";
    const h = Math.floor(min / 60), m = min % 60;
    if (!h) return m + " דק׳";
    if (!m) return h === 1 ? "שעה" : h === 2 ? "שעתיים" : h + " שעות";
    return h + ":" + String(m).padStart(2, "0") + " שעות";
  }
  function distText(d) {
    if (d == null) return "";
    if (d === 0) return "באותו בניין";
    return "~" + d + " מ׳";
  }

  // the coming date of a weekday (today counts)
  function dateOf(day) {
    const now = nowParts();
    const d = new Date(now.date + "T00:00Z");
    d.setUTCDate(d.getUTCDate() + ((day - now.day + 7) % 7));
    return d.toISOString().slice(0, 10);
  }
  const dateText = (iso) => { const [y, m, d] = iso.split("-"); return +d + "." + +m + "." + y; };

  // What the timetable cannot know about this day and time
  function notices(day, start) {
    const out = [];
    const state = meta && Finder.semesterState(meta, dateOf(day));
    if (state === "before") {
      out.push("הנתונים הם של " + meta.semester + ", שמתחיל ב-" + dateText(meta.valid_from) + ". עד אז הרשימה לא מדויקת.");
    } else if (state === "exams") {
      out.push("תקופת בחינות: השיעורים הסתיימו ב-" + dateText(meta.valid_to) + ", וכיתות עשויות לשמש לבחינות. הרשימה עדיין לפי מערכת השעות של הסמסטר.");
    } else if (state === "after") {
      out.push("הנתונים ישנים: הם של " + meta.semester + ", שהסתיים ב-" + dateText(meta.valid_to) + ". הרשימה לא מתאימה לסמסטר הנוכחי.");
    }
    if (day === 6) out.push("בשבת ייתכן שהבניינים סגורים.");
    else if (day === 5 && start >= 14 * 60) out.push("ביום שישי אחר הצהריים ייתכן שהבניינים סגורים.");
    else if (start >= Finder.DAY_END || start < 6 * 60) out.push("בשעות הלילה ייתכן שהבניינים סגורים.");
    return out;
  }
  function showNotices(texts) {
    const box = $("notice");
    if (!box) return;
    box.replaceChildren(...texts.map((t) => {
      const p = document.createElement("p");
      p.textContent = t;
      return p;
    }));
    box.hidden = !texts.length;
  }

  function render() {
    if (!db) return;
    const building = +$("building").value;
    const start = Finder.toMin($("start").value);
    const end = Finder.toMin($("end").value);
    const day = +$("day").value;
    const list = $("list"), summary = $("summary");
    list.textContent = "";
    store.set("building", building);
    store.set("sort", sort);
    if (isNaN(start) || isNaN(end) || end <= start) {
      summary.textContent = isNaN(start) || isNaN(end) ? "בחרו שעות" : "שעת הסיום צריכה להיות אחרי שעת ההתחלה, באותו יום.";
      showNotices([]);
      $("more").hidden = true;
      return;
    }
    showNotices(notices(day, start));

    const rows = Finder.findRooms(db, { day, start, end, building, sort });
    summary.textContent = rows.length
      ? rows.length + " כיתות פנויות · ⁦" + Finder.fmt(start) + "–" + Finder.fmt(end) + "⁩"
      : "";
    if (!rows.length) {
      const e = document.createElement("div");
      e.className = "empty";
      e.textContent = "לא נמצאו כיתות פנויות בטווח הזה. נסו לקצר את הטווח.";
      list.appendChild(e);
      $("more").hidden = true;
      return;
    }
    const frag = document.createDocumentFragment();
    rows.slice(0, shown).forEach((r) => {
      const li = document.createElement("li");
      const left = document.createElement("div");
      const t = document.createElement("div");
      t.className = "room";
      t.innerHTML = "בניין <bdi></bdi> · חדר <bdi></bdi>";
      const b = t.querySelectorAll("bdi");
      b[0].textContent = r.building;
      b[1].textContent = r.room;
      if (r.tag) {
        const tag = document.createElement("small");
        tag.textContent = r.tag;
        t.appendChild(tag);
      }
      const u = document.createElement("div");
      u.className = "until";
      u.textContent = r.next_start == null
        ? "פנויה עד סוף היום"
        : "פנויה עד " + Finder.fmt(r.freeUntil) + " (" + durText(r.freeFor) + ")";
      left.append(t, u);
      li.appendChild(left);
      const dt = distText(r.dist);
      if (dt) { const c = document.createElement("span"); c.className = "chip"; c.textContent = dt; li.appendChild(c); }
      frag.appendChild(li);
    });
    list.appendChild(frag);
    $("more").hidden = rows.length <= shown;
  }

  function rerun() { shown = PAGE; render(); }

  function setSort(s) {
    sort = s;
    $("s-nearest").setAttribute("aria-pressed", s === "nearest");
    $("s-longest").setAttribute("aria-pressed", s === "longest");
    rerun();
  }

  async function init() {
    DAYS.forEach((d, i) => { const o = document.createElement("option"); o.value = i; o.textContent = d; $("day").appendChild(o); });
    setNow();

    const SQL = await initSqlJs({ locateFile: (f) => "vendor/" + f });
    const buf = await fetch("bgu_rooms.db").then((r) => r.arrayBuffer());
    db = new SQL.Database(new Uint8Array(buf));

    if (Finder.readMeta) meta = Finder.readMeta(db); // missing if the phone still holds the previous finder.js
    if (meta && $("data-info")) {
      $("data-info").textContent = meta.semester + " (" + dateText(meta.valid_from) + " עד " + dateText(meta.valid_to)
        + ") · הנתונים מ-" + dateText(meta.scraped_at);
    }

    const bs = Finder.listBuildings(db);
    bs.forEach((b) => { const o = document.createElement("option"); o.value = b; o.textContent = b; $("building").appendChild(o); });
    const saved = +store.get("building", "");
    $("building").value = String(bs.includes(saved) ? saved : bs[0]);
    setSort(store.get("sort", "nearest") === "longest" ? "longest" : "nearest");

    $("building").addEventListener("change", rerun);

    ["day", "end"].forEach((id) => $(id).addEventListener("change", () => {
      isCustomTime = true;
      rerun();
    }));

    $("start").addEventListener("change", () => {
      isCustomTime = true;
      const s = Finder.toMin($("start").value);
      if (!isNaN(s)) {
        const e = Math.min(s + 120, 23 * 60 + 59);
        $("end").value = Finder.fmt(e);
      }
      rerun();
    });

    $("s-nearest").onclick = () => setSort("nearest");
    $("s-longest").onclick = () => setSort("longest");
    $("go").onclick = () => { setNow(); rerun(); window.scrollTo({ top: 0, behavior: "smooth" }); };
    $("more").onclick = () => { shown += PAGE; render(); };

    // Back in the foreground: refresh to "now". A day or time the user chose is kept
    // only after a short break on the same date.
    let leftAt = Date.now();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { leftAt = Date.now(); return; }
      const shortBreak = Date.now() - leftAt < AWAY_MS && nowParts().date === nowParts(leftAt).date;
      if (isCustomTime && shortBreak) return;
      setNow();
      rerun();
    });
  }

  init().catch((e) => { $("summary").textContent = "שגיאה בטעינת הנתונים"; console.error(e); });

  if ("serviceWorker" in navigator) {
    // First visit: the worker takes over quietly. Later: a new version is ready, and the user
    // decides when to reload, so nothing they chose is lost.
    let hadWorker = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadWorker && $("update")) $("update").hidden = false;
      hadWorker = true;
    });
    if ($("update")) $("update").onclick = () => window.location.reload();
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
