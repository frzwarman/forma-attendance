// How the hall votes once you have: 87 more phones, every moment and pick worked out from the vote's id, so nothing has to
// run or be kept. Among them your option and one rival end level, so your own vote decides; the rival leads most of the way,
// and the last phone, which makes your option pass it, takes its time.
globalThis.formaRace = (id, options, mine, phones = 87, ms = 15e3) => {
  let seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7) || 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const others = [...Array(options).keys()].filter((k) => k !== mine).sort((a, b) => a - b);
  const rival = others.splice(Math.floor(r() * others.length), 1)[0];
  // the end result: the two level at about two in five, the rest shared out in falling sizes
  const end = Array(options).fill(0);
  end[mine] = end[rival] = others.length ? Math.round(phones * 0.39) : Math.floor(phones / 2);
  for (let left = phones - 2 * end[mine]; left > 0; left--) end[others.length ? others.reduce((a, b, j) => ((end[b] + 1) * (j + 1) < (end[a] + 1) * (others.indexOf(a) + 1) ? b : a)) : rival]++;
  // where every option stands when a share u of the phones has voted: the rival's lead opens and closes twice
  const lead = (u) => (u < 0.5 ? 6 : 4) * Math.abs(Math.sin(2 * Math.PI * u));
  const at = (k, u) => end[k] * u + (k === rival ? lead(u) / 2 : k === mine ? -lead(u) / 2 : 0);
  const now = Array(options).fill(0), order = [...Array(phones).keys()].map((phone) => [r(), phone]).sort((a, b) => a[0] - b[0]);
  return order.map(([, phone], i) => {
    const last = i === phones - 1, due = (k) => (now[k] < end[k] - (k === mine && !last) ? at(k, (i + 1) / phones) - now[k] + r() * 0.8 : -99);
    const score = now.map((_, k) => due(k)), pick = score.indexOf(Math.max(...score));
    now[pick]++;
    // slowly at first, all at once in the middle, a few late ones
    const u = (i + r()) / phones;
    return { at: last ? ms + 3000 : Math.round(ms * (u < 0.5 ? Math.sqrt(u / 2) : 1 - Math.sqrt((1 - u) / 2))), pick, phone };
  });
};
// The vote that ends as the page opens (#film in index.html): the last six seconds of such a race, won 35 to 34 by the third
// option. A vote before 0 is in already.
globalThis.formaFilm = [{ at: -1, pick: 2, phone: 86 }, ...globalThis.formaRace("film-31", 4, 2, 86).map((v) => ({ ...v, at: Math.round((v.at - 7900) * 0.6) }))];
