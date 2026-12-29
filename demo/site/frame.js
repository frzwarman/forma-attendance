// What the demo adds around the app inside a frame. window.name says which one: "stage" (the wall) or "phone" (yours).
(() => {
  const inHall = window.parent !== window && /^(stage|phone)$/.test(window.name);
  const tell = (type, more) => inHall && window.parent.postMessage({ forma: type, frame: window.name, path: location.pathname, ...more }, location.origin);
  const style = (css) => document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
  const watch = (look) => new MutationObserver(look).observe(document, { childList: true, subtree: true });
  const type = (input, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const scroller = (e) => {
    while (e && !(e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
    return e;
  };

  if (window.name === "stage") {
    // The count and the wheel have a full-screen view of their own. A real full screen needs a click, so here it is shown
    // over the page in the browser's top layer, and the page behind it is put out of reach.
    style("[popover]{margin:0;border:0;padding:0;inset:-1px;width:calc(100% + 2px)!important;height:calc(100% + 2px)!important;max-width:none;max-height:none;aspect-ratio:auto!important;border-radius:0!important}");
    // Your row in the guest list makes room for the mark itself, so it covers nothing at any width.
    style("[data-you]{white-space:pre-wrap}[data-you]::after{content:'You';display:inline-block;margin:-4px 0;padding:3px 9px 3px 25px;border-radius:99px;background:radial-gradient(circle at 14px 50%,#ec1c24 3px,#fff 3.5px 6.5px,transparent 7px),#00243f;color:#fff;font:800 13px/1.4 'Plus Jakarta Sans',system-ui,sans-serif;white-space:nowrap;vertical-align:middle;animation:forma-you .45s .3s cubic-bezier(.23,1,.32,1) backwards}@keyframes forma-you{from{opacity:0;scale:.8}}@media(prefers-reduced-motion:reduce){[data-you]::after{animation:none}}");
    let shown = "", won = false, wanted;
    watch(() => {
      // the newest guest of that name is you
      const row = wanted && !document.querySelector("[data-you]") && [...document.querySelectorAll("div")].find((e) => !e.childElementCount && e.textContent === wanted);
      if (row) {
        row.dataset.you = "";
        row.append("  "); // the gap before the mark, gone where the mark wraps
      }
      const view = document.querySelector("[data-testid=evote-stage],[data-testid=wheel-stage]");
      if (view?.showPopover && !view.popover) {
        view.popover = "manual";
        view.showPopover();
        for (let e = view; e !== document.body; e = e.parentElement) for (const other of e.parentElement.children) if (other !== e) other.inert = true;
      }
      const ready = view ? view.querySelector("[data-testid=result-row],[data-testid=wheel]") : document.querySelector("[data-testid=stat-attendees],input");
      if (ready && shown !== location.pathname) tell("shown", { path: (shown = location.pathname) });
      const winner = !!document.querySelector("[data-testid=winner-panel]");
      if (winner && !won) tell("winner");
      won = winner;
    });
    // The hall page looks somebody up in the guest list.
    window.formaFind = (name) => {
      const search = document.querySelector("input"), page = search && scroller(search);
      wanted = name;
      if (search) type(search, name);
      if (page) page.scrollTop += search.getBoundingClientRect().top - 60;
    };
  }

  if (window.name === "phone") {
    // Two of the three questions are answered: only the name is left to type. The button that sends stays in reach.
    // (Not example.com: the report leaves that out as a rehearsal, src/domain/report.ts.)
    const answers = [[/tel/, "0812 0000 9999"], [/email/, "you@example.org"]];
    // On a long ballot the options pass behind it, so it is never see-through.
    style("[data-send]{position:sticky;bottom:12px;z-index:3}[data-send='']{box-shadow:0 0 0 12px #fff!important}[data-send=''][aria-disabled=true]{opacity:1!important;border-color:transparent!important;background-image:linear-gradient(rgb(255 255 255/.5) 0 0)}[data-send=form]::before{content:'';position:absolute;inset:-26px -20px -12px;background:linear-gradient(transparent,#fff 14px);pointer-events:none;z-index:-1}@media(max-height:300px){[data-send=form]::before{inset:-24px -20px -12px;background:#fff}}");
    let shown = "", send, touched = false;
    for (const what of ["pointerdown", "keydown", "wheel"]) addEventListener(what, () => (touched = true), { capture: true });
    // In a short frame the page starts at its question, not at its logo, until you scroll yourself. Never through a line of text.
    const start = () => {
      const name = document.querySelector("input[autocomplete=name]"), card = document.querySelector("[role=radiogroup]")?.parentElement, field = name ?? card, view = field && scroller(field);
      if (touched || !view || innerHeight > 700) return;
      const top = (e) => e.getBoundingClientRect().top + view.scrollTop, head = [...document.querySelectorAll("[role=heading],h1,h2")].filter((h) => top(h) < top(field)).at(-1);
      const need = card ? top(card) + card.offsetHeight + 14 - innerHeight : 0;
      view.scrollTop = name ? (innerHeight < 430 || !head ? top(name) - 41 : top(head) - 20) : [0, head ? top(head) - 14 : 0, top(card) - 14].find((y) => y >= need) ?? top(card) - 14;
    };
    addEventListener("load", start, true); // pictures too
    watch(() => {
      start();
      // the hall page's own first form (index.html) stays until the name field is here, which takes over what you typed into it
      const early = inHall && /^\/registrasi/.test(location.pathname) && window.parent.document.querySelector("#early input");
      if (shown !== location.pathname && document.querySelector(early ? "input[autocomplete=name]" : "input,[data-testid=my-picks],h1,[role=heading]")) tell("shown", { path: (shown = location.pathname) });
      for (const input of document.querySelectorAll("input:not([data-demo])")) {
        input.dataset.demo = "";
        const answer = answers.find(([kind]) => kind.test(input.autocomplete));
        if (answer && !input.value) type(input, answer[1]);
        if (input.autocomplete !== "name") continue;
        input.enterKeyHint = "send";
        if (early?.value) type(input, early.value);
        if (matchMedia("(hover: hover)").matches || early?.matches(":focus")) input.focus({ preventScroll: true });
      }
      // In a short frame the card of thanks leaves out what to do when you go home, so that its button is in sight.
      if (innerHeight < 580) for (const e of document.querySelectorAll("[role=dialog] div:not([hidden])")) if (!e.childElementCount && /^(Saat pulang|When you leave),/.test(e.textContent)) Object.assign(e, { hidden: true }).style.display = "none";
      for (const button of document.querySelectorAll("[role=button]:not([data-demo]),button:not([data-demo])"))
        if (/^(Kirim|Check in|Kirim suara|Send my vote)$/.test(button.textContent.trim())) {
          const form = !/suara|vote/.test(button.textContent); // there the button has a box of its own, on the ballot it stands among the options
          (form ? button.parentElement : button).dataset.send = form ? "form" : "";
          button.dataset.demo = "";
          send = button;
        }
    });
    // Enter sends, as on a phone's own keyboard. (Captured: React Native Web lets no key out of its inputs.)
    addEventListener("keydown", (e) => e.key === "Enter" && e.target.matches?.("input[data-demo]") && send?.isConnected && send.click(), true);
  }

  // The stand-in says what happened; the hall page moves the evening on.
  const ask = window.fetch;
  window.fetch = async (input, init) => {
    const answer = await ask(input, init), what = String(input?.url ?? input).match(/rpc\/guestbook_(check_in|cast_ballot|wheel_spin|save_poll|reset_poll|send_feedback)$/);
    if (what && answer.ok) tell(what[1], { body: await answer.clone().json() });
    return answer;
  };

  // A page of the app opened by itself keeps the line that the hall shows, above its dialogs (9999) too.
  if (!inHall)
    addEventListener("DOMContentLoaded", () => {
      style("body{display:flex;flex-direction:column}#root{height:auto!important;min-height:0}.forma-line{position:relative;z-index:10000;order:1;margin:0;padding:11px 16px;background:#07080b;color:#f1efe9;font:600 13px/1.5 'Plus Jakarta Sans',system-ui,sans-serif;text-align:center;text-wrap:balance}.forma-line a{display:inline-block;margin:-13px 0;padding:13px 6px;color:#fff}");
      document.body.insertAdjacentHTML("beforeend", '<p class="forma-line">The real app, an invented event. Nothing you type leaves this browser. <a href="/">Back to the hall</a></p>');
    });
})();
