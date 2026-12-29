// The evening around the app: which page the wall and your phone show, the line underneath, and the crowd's 87 lights.
// Every number said here is read from the wall or from the invented event (backend.js). It opens on a vote that is about to end.
(() => {
  if (window.name === "phone" && window.parent !== window) return void location.replace("/registrasi/"); // the app went "home" inside your phone
  const $ = (q) => document.querySelector(q), { body } = document, { formaDemo, formaFilm } = window;
  const stage = $("[name=stage]"), phone = $("[name=phone]"), wall = $(".wall"), lights = $(".lights"), sky = $(".sky"), line = $("#line"), next = $("#next"), marks = $("#marks"), you = $(".you");
  const upright = matchMedia("(max-aspect-ratio: 1/1)"), still = matchMedia("(prefers-reduced-motion: reduce)");
  const OUT = "cubic-bezier(0.23, 1, 0.32, 1)", BOTH = "cubic-bezier(0.77, 0, 0.175, 1)", SHEET = "cubic-bezier(0.32, 0.72, 0, 1)";
  const WHAT = "Forma runs the room at an event: check in, vote, draw.";
  const steps = { in: ["/admin/hasil-evote", "/registrasi"], vote: ["/admin/hasil-evote", "/vote"], draw: ["/admin/undian", "/registrasi"], report: ["/admin/laporan", "/registrasi"] }; // on the wall, on your phone
  const nothing = () => {};
  let film = $("#film"), ticker, count = nothing, looking = false, won; // film: the opening vote, while it is on. count: what to do when the wall's numbers change

  /* ---------- the two frames ---------- */
  const page = (frame) => {
    const { pathname } = frame.contentWindow.location;
    return pathname === "blank" ? "" : pathname.replace(/\/$/, "");
  };
  function go(frame, path) {
    if (page(frame) === path) return;
    frame.classList.remove("shown");
    you.classList.remove("on");
    if (frame === stage) fit(path);
    frame.contentWindow.location.replace(path + "/");
  }
  function reload(frame) {
    frame.classList.remove("shown");
    frame.contentWindow.location.reload();
  }

  // after a reload the app knows you again only where the browser stores something
  const known = () => {
    try {
      return !!localStorage.getItem("guestbook.checkouts");
    } catch {
      return false;
    }
  };
  // on a phone the sheet takes its new height at once and slides there
  function sheet(to, name = body.dataset.step) {
    const card = $(".yours"), from = body.dataset.sheet, was = card.getBoundingClientRect().top;
    Object.assign(body.dataset, { step: name, sheet: to });
    const by = was - card.getBoundingClientRect().top;
    if (upright.matches && !still.matches && by && from !== "down" && to !== "down") card.animate({ transform: [`translateY(${by}px)`, "none"] }, { duration: 500, easing: SHEET });
  }

  /* ---------- the line, and the one button beside it ---------- */
  function say(text, more = "", label, act) {
    const was = line.textContent;
    line.ariaLive = "polite";
    line.classList.remove("big");
    line.textContent = text;
    if (more) line.append(" ", Object.assign(document.createElement("small"), { textContent: more }));
    if (!still.matches && line.textContent !== was) line.animate({ opacity: [0.2, 1] }, 220);
    next.hidden = !label;
    next.textContent = label ?? "";
    next.onclick = act;
    clear();
  }
  // no phone shines through the words
  function clear() {
    const words = line.getBoundingClientRect().top - 8;
    for (const lamp of lights.children) lamp.classList.toggle("low", lamp.getBoundingClientRect().bottom > words);
  }
  const colour = (red, white) => {
    for (const e of document.querySelectorAll(".red")) e.style.opacity = red;
    for (const e of document.querySelectorAll(".white")) e.style.opacity = white;
    $(".glow i").style.opacity = 1 - red;
  };

  // at the door: what this is, and once the form is there and the opening vote is over, whose turn it is
  function door() {
    const running = film && !still.matches, over = film?.classList.contains("over");
    if (!running && phone.classList.contains("shown")) say("Your turn. Type a name.", WHAT);
    else say(WHAT, over ? "Sharks, 35\u00a0to\u00a034." : film ? "The hall is choosing tonight's film." : "");
  }

  /* ---------- where you are in the evening ---------- */
  function step(name) {
    end();
    hush();
    clearTimeout(ticker);
    count = nothing;
    looking = false;
    const me = formaDemo.you();
    sheet(name === "in" && !me.name ? "up" : name === "in" || (name === "vote" && me.vote === undefined && me.open) ? "tall" : "down", name);
    body.classList.toggle("tall", name !== "in" || !!me.name);
    body.classList.toggle("waiting", me.vote === undefined);
    if (me.vote === undefined) dark();
    marks.querySelector("[aria-current]").removeAttribute("aria-current");
    marks.querySelector(`[value=${name}]`).setAttribute("aria-current", "step");
    const [onWall, onPhone] = steps[name], apart = name === "draw" || name === "report"; // your phone has the event's page then, to write a word to the organisers
    if (!apart || (!upright.matches && (!me.name || known()))) go(phone, onPhone);
    if (!upright.matches || name !== "in" || me.name || page(stage)) go(stage, onWall); // on a phone the wall is a still until you are in
    colour(0, name === "report" ? 0.8 : 0);
    if (name === "in" && me.name) say(`You are checked in, ${me.name}.`, "", "Vote", () => step("vote"));
    else if (name === "in") door();
    else if (name === "vote" && me.vote === undefined && !me.open) say("The vote is closed.", "", "Open it again", () => go(stage, "/admin/evote"));
    else if (name === "vote" && me.vote === undefined) say("Pick one, send it, look up.");
    else if (name === "vote") race(me);
    else if (name === "draw") say(me.name ? "Your name is on the wheel. Press Spin." : "Press Spin.", me.name ? "" : "Check in, and your name is on it too.");
    else say("The evening, written by itself.", me.name ? `You are one of the ${me.guests} guests in it.` : "", me.name && "Find my name", () => find(me));
  }
  function find(me) {
    looking = me.name;
    go(stage, "/admin");
    say(`There you are: guest\u00a0${me.number}.`, "", "Ask the hall", () => go(stage, "/admin/evote"));
  }

  /* ---------- a vote: the bands on the wall, the phones and their lights ---------- */
  const bands = () => [...(film ? film.querySelectorAll("li") : stage.contentDocument?.querySelectorAll("[data-testid=result-row]") ?? [])];
  const number = (text) => parseInt(text?.replace(/\./g, "")) || 0; // the app writes 1.234
  const voters = () => number(stage.contentDocument?.querySelector("[data-testid=evote-stage]")?.textContent.match(/● ?([\d.]+)/)?.[1]);
  const onWall = () => bands().map((b) => number(b.querySelectorAll("span")[1]?.textContent));
  function place(k) {
    const b = bands()[k]?.getBoundingClientRect();
    if (!b || film) return b;
    const scale = +getComputedStyle(body).getPropertyValue("--k"), w = wall.getBoundingClientRect();
    return { left: w.left + b.left * scale, top: w.top + b.top * scale, width: b.width * scale, height: b.height * scale };
  }
  // your mark stands beside the last line of your band's name; where a long name leaves no room it covers the end of it, never the number
  function mark() {
    const { vote } = formaDemo.you(), band = vote !== undefined && bands()[vote];
    you.classList.toggle("on", !!band && stage.classList.contains("shown"));
    if (!band) return;
    const [name, count] = band.querySelectorAll("span"), scale = +getComputedStyle(body).getPropertyValue("--k"), words = stage.contentDocument.createRange();
    words.selectNodeContents(name);
    const lines = [...words.getClientRects()].filter((r) => r.top < name.getBoundingClientRect().bottom - 4), last = lines.at(-1);
    const x = Math.min(last.right * scale + wall.clientWidth * 0.016, count.getBoundingClientRect().left * scale - you.offsetWidth - 4);
    const y = last.top * scale + (lines.length > 1 ? 0 : (last.height * scale - you.offsetHeight) / 2);
    you.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  }
  // a light leaves a phone and lands on a band
  function fly(from, k, wait, mine) {
    const at = place(k);
    if (!at || still.matches) return;
    const x = at.left + at.width * (mine ? 0.3 : 0.06 + Math.random() * 0.34), y = at.top + at.height * (0.3 + Math.random() * 0.4), dot = sky.appendChild(document.createElement("i"));
    if (mine) dot.className = "mine";
    const middle = `translate(${from.x + (x - from.x) * 0.24}px, ${from.y + (y - from.y) * 0.62}px)`;
    dot.animate(
      [{ transform: `translate(${from.x}px, ${from.y}px)`, opacity: 0, easing: "cubic-bezier(0.3, 0, 0.7, 0.7)" }, { opacity: 1, offset: 0.12 }, { transform: middle, offset: 0.5, easing: "cubic-bezier(0.3, 0.3, 0.3, 1)" }, { opacity: 1, offset: 0.9 }, { transform: `translate(${x}px, ${y}px) scale(0.5)`, opacity: 0 }],
      { duration: mine ? 1000 : 1150, delay: wait },
    ).onfinish = () => dot.remove();
  }
  // the phones of a vote light up, each at its moment, and their lights fly to the wall
  function light(votes) {
    const words = line.getBoundingClientRect().top - 8;
    for (const { at, pick, phone: i } of votes) {
      const lamp = lights.children[i], wait = at - Date.now();
      if (!lamp) continue;
      lamp.firstChild.animate({ opacity: [0, 1, 1], scale: [2.6, 1.5, 1] }, { id: "vote", duration: still.matches ? 1 : 700, delay: wait, easing: OUT, fill: "both" });
      const r = lamp.getBoundingClientRect();
      if (wait > 0) fly({ x: r.left + r.width / 2, y: Math.min(r.top, words) }, pick, wait);
    }
  }
  function dark() {
    for (const a of lights.getAnimations({ subtree: true })) if (a.id === "vote") a.cancel();
    body.classList.remove("counted");
  }
  // nothing more flies to the wall, and nobody is waited for
  const hush = () => (sky.replaceChildren(), $(".last")?.classList.remove("last"));
  // one phone to go: this one
  const alone = (vote, on) => lights.children[vote.phone]?.classList.toggle("last", on);
  // the whole hall answers at once
  function cheer() {
    if (!still.matches) for (const lamp of lights.children) lamp.firstChild.animate({ scale: [1, 2.1, 1] }, { duration: 900, delay: lamp.style.getPropertyValue("--n") * 7, easing: OUT });
  }

  /* ---------- the vote that ends as you come in ---------- */
  function opening() {
    if (!film) return; // you were faster
    const start = Date.now() + 500, last = formaFilm.at(-1), rows = bands(), before = (v) => v.at < 0;
    let drawn = formaFilm.filter(before).length;
    const draw = (n) => {
      const votes = formaFilm.slice(0, (drawn = n)), counts = rows.map((_, k) => votes.filter((v) => v.pick === k).length), most = Math.max(...counts);
      rows.forEach((row, k) => {
        const share = Math.round((counts[k] * 100) / n), [number_, percent] = row.querySelector("b").childNodes;
        row.style.setProperty("--s", share / 100);
        row.classList.toggle("first", counts[k] === most);
        number_.nodeValue = counts[k];
        percent.textContent = ` · ${share}%`;
      });
      film.querySelector("p").textContent = `● ${n} voted so far · live`;
      alone(last, n === formaFilm.length - 1);
      if (n < formaFilm.length) return;
      clearInterval(ticker);
      film.classList.add("over");
      film.querySelector("em").textContent = "Vote closed";
      colour(1, 0);
      cheer();
      door();
      if (!still.matches) ticker = setTimeout(() => (end(), colour(0, 0), door()), 2600);
    };
    light(formaFilm.map((v) => ({ ...v, at: still.matches || before(v) ? 0 : start + v.at })));
    if (still.matches) return draw(formaFilm.length); // the result, as a still
    // a vote counts when its light lands
    ticker = setInterval(() => {
      const n = formaFilm.filter((v) => before(v) || start + v.at + 1000 <= Date.now()).length;
      if (n > drawn) draw(n);
    }, 50);
  }
  function end() {
    if (!film) return;
    const old = film;
    clearInterval(ticker); // the timeout too
    film = undefined;
    dark();
    hush();
    old.animate({ clipPath: ["inset(0)", "inset(0 0 100% 0)"] }, { duration: still.matches ? 1 : 650, easing: BOTH, fill: "forwards" }).onfinish = () => old.remove();
  }

  /* ---------- the race ---------- */
  function race(me) {
    const { options, vote, hall, open } = me, last = hall.at(-1), over = last.at < Date.now() - 2500 || (!open && last.at > Date.now()); // or closed by hand before the last phone
    dark();
    body.classList.toggle("counted", over);
    const result = (now) => {
      const n = onWall(), top = Math.max(...n), first = n.indexOf(top), second = Math.max(...n.filter((_, k) => k !== first)), close = n[vote] === top && top - second < 2;
      count = nothing;
      colour(1, 0);
      say(top > second ? `${options[first]}, ${top}\u00a0to\u00a0${second}.` : `Level at ${top}.`, !close ? "" : top > second ? "Without your vote it was a tie." : "Without your vote it was lost.", "On to the draw", () => step("draw"));
      line.classList.add("big");
      clear();
      if (!now) return;
      cheer();
      if (!still.matches) you.animate({ scale: [1, 1.35, 1] }, { duration: 900, easing: OUT });
    };
    if (over) {
      say("The hall has voted.", "", "On to the draw", () => step("draw"));
      count = () => voters() && result();
      return count();
    }

    say("Your vote is on its way.", "87 other phones answer.");
    let ahead, flying;
    count = () => {
      const n = onWall(), all = voters(), most = Math.max(...n), first = n.flatMap((c, k) => (c === most ? [k] : [])), rest = hall.length + 1 - all, togo = rest === 1 ? "One phone to go." : `${rest} phones to go.`;
      mark();
      // the lights need to know where the bands are
      if (n.length && !flying) {
        flying = true;
        light(hall);
      }
      if (!all) return;
      alone(last, rest === 1);
      clearTimeout(ticker);
      if (rest < 1) return result(true);
      if (all === 1) return say("Your vote is on the wall.", "87 other phones answer.");
      // a sentence for every turn of the race; between two turns only the phones to go are counted down, unheard by a screen reader
      if (first.length === 1 && first[0] !== ahead) return say(`${options[(ahead = first[0])]} took the lead.`, togo);
      if (first.length > 1) ticker = setTimeout(() => ((ahead = undefined), say(`Level at ${most}.`, togo)), rest === 1 ? 0 : 400); // on the way from one count to the next it is no news
      line.ariaLive = "off";
      line.lastChild.textContent = togo;
    };
    count();
  }

  /* ---------- what the frames report ---------- */
  addEventListener("message", ({ origin, data }) => {
    if (origin !== location.origin || !data?.forma) return;
    const me = formaDemo.you();
    if (data.forma === "shown") {
      if (data.frame === "stage") {
        stage.classList.add("shown");
        stage.tabIndex = page(stage) === steps.vote[0] ? -1 : 0; // the count is there to look at
        setTimeout(() => $(".poster").replaceChildren(), 400); // once it has faded in, the wall speaks for itself
        // the line is written in the same moment as the numbers on the wall
        eyes.disconnect();
        eyes.observe(stage.contentDocument, { subtree: true, childList: true, characterData: true });
        count();
      }
      if (data.frame === "phone") {
        phone.classList.add("shown");
        $("#early")?.remove();
        if (body.dataset.step === "in" && !me.name) door();
        if (!page(stage) && !upright.matches) go(stage, steps[body.dataset.step][0]);
      }
      if (looking && /^\/admin\/?$/.test(data.path)) stage.contentWindow.formaFind(looking);
      setTimeout(mark, 50);
    }
    if (data.forma === "check_in") {
      if (film) colour(0, 0);
      end();
      say(`Welcome, ${me.name}. You are guest\u00a0${me.number}.`);
      if (body.dataset.step === "in") sheet("tall");
      if (body.dataset.step === "draw") {
        say(`Welcome, ${me.name}. Your name is on the wheel.`);
        reload(stage);
      }
      setTimeout(() => body.dataset.step === "in" && step("vote"), 2800);
    }
    if (data.forma === "send_feedback" && body.dataset.step === "draw") say("That goes into the report.", "The wheel shows it too, if it picks you.", "To the report", () => step("report"));
    if (data.forma === "send_feedback" && page(stage) === steps.report[0]) reload(stage);
    if (data.forma === "cast_ballot" && data.body.status === "recorded") {
      const from = $(".yours").getBoundingClientRect();
      step("vote");
      setTimeout(() => fly({ x: from.left + from.width / 2, y: upright.matches ? innerHeight * 0.75 : from.top + from.height * 0.4 }, me.vote, 0, true), upright.matches ? 350 : 0);
    }
    if (data.forma === "wheel_spin" && data.body.entry) {
      won = data.body.entry;
      say("The winner is picked before the wheel moves.");
    }
    if (data.forma === "winner" && won) {
      colour(0, 0.5);
      say(won.mine ? `It is you, ${won.name}.` : `${won.name} wins.`, "Picked before the wheel moved.", "To the report", () => step("report"));
    }
    // a new question: the ballot on your phone, and the hall answers that one too
    if (/^(save|reset)_poll$/.test(data.forma)) {
      if (page(phone) === "/vote") reload(phone);
      setTimeout(step, 900, "vote");
    }
    // somebody walked to another page by the organiser's own menu
    if (data.forma === "shown" && data.frame === "stage") {
      const at = page(stage), name = Object.keys(steps).find((k) => k !== "in" && steps[k][0] === at);
      if (at !== "/admin") looking = false;
      if (name && at !== steps[marks.querySelector("[aria-current]").value][0]) step(name);
      if (!name) {
        // the organiser's other pages are laid out and lit as the report is
        Object.assign(body.dataset, { step: "report", sheet: "down" });
        colour(0, 0.8);
      }
      if (at === "/admin/evote") say("Change the question and the options, then open the vote.", "The 87 phones answer.");
      if (at === "/admin" && !looking) say("Everybody who checked in.", "", me.name && "Find my name", () => find(me));
    }
  });

  /* ---------- set the hall ---------- */
  async function crowd() {
    const list = await (await fetch(`/hall/${upright.matches ? "tall" : "wide"}-phones.json`)).json();
    lights.replaceChildren(
      ...list.map(([x, y, size, turn], n) => {
        const lamp = document.createElement("i");
        lamp.style.cssText = `left:${x * 100}%;margin-top:${y * 100}%;width:${size * 100}%;rotate:${turn}deg;--n:${Math.round(x * 87)};--r:${Math.random().toFixed(2)}`;
        lamp.append(document.createElement("b"));
        return lamp;
      }),
    );
  }
  // the count and the wheel fill any size; the organiser's pages are laid out for 960 px at least, and scaled down to a smaller wall
  const fit = (path = page(stage)) => {
    body.style.setProperty("--k", upright.matches || [steps.vote[0], steps.draw[0]].includes(path) ? 1 : Math.min(1, wall.clientWidth / 960));
    mark();
    clear();
  };
  marks.onclick = (e) => e.target.value && step(e.target.value);
  $("#again").onclick = formaDemo.again;
  // the hall has depth: the crowd is nearer than the wall, the room further away
  if (matchMedia("(hover: hover) and (pointer: fine)").matches)
    addEventListener("pointermove", ({ clientX, clientY }) => {
      if (still.matches) return;
      const x = clientX / innerWidth - 0.5, y = clientY / innerHeight - 0.5;
      $(".crowd").style.translate = lights.style.translate = `${-22 * x}px ${-9 * y}px`;
      $(".room").style.translate = `${8 * x}px ${4 * y}px`;
    });
  addEventListener("resize", () => fit());
  const eyes = new MutationObserver(() => count());
  const hall = () => Promise.race([crowd(), new Promise((r) => setTimeout(r, 1500))]).catch(nothing); // without its phones the hall is darker, and the evening goes on
  upright.addEventListener("change", () => hall().then(() => steps[body.dataset.step][0] === steps.vote[0] && step(body.dataset.step))); // the new phones light up as the old ones were
  fit();
  const me = formaDemo.you(), fresh = !me.name && me.vote === undefined;
  if (fresh) {
    go(phone, steps.in[1]);
    if (matchMedia("(hover: hover)").matches) $("#early input").focus({ preventScroll: true });
  } else {
    $("#early").remove();
    film = film.remove();
  }
  hall().then(() => {
    if (!fresh) step("vote");
    else if (document.hidden) document.addEventListener("visibilitychange", opening, { once: true });
    else opening();
  });
})();
