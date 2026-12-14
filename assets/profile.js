"use strict";

const chinese = document.documentElement.lang === "zh-Hans";
const languageLink = document.querySelector("[data-language]");
const portableView = document.documentElement.dataset.portableView;
function syncLanguage(search = location.search, hash = location.hash) {
  const destination = new URL(languageLink.href);
  const targetView = destination.searchParams.get("view");
  destination.search = search;
  if (portableView) destination.searchParams.set("view", targetView);
  destination.hash = hash;
  languageLink.href = destination.href;
}
function saveView(parameters, hash = "") {
  const url = new URL(location.href);
  url.search = parameters.toString();
  if (portableView) url.searchParams.set("view", portableView);
  url.hash = hash;
  try { history.replaceState(null, "", url.href); } catch {}
  syncLanguage(url.search, url.hash);
}
syncLanguage();
window.addEventListener("hashchange", () => syncLanguage());

if (location.protocol === "file:") {
  document.querySelectorAll("[data-offline-bib]").forEach(link => {
    link.href = link.dataset.offlineBib;
  });
}
const detailsButton = document.querySelector("#info-toggle");
document.querySelector(".identity").classList.add("can-toggle");
detailsButton.addEventListener("click", () => {
  const expanded = document.querySelector(".identity").classList.toggle("show-details");
  detailsButton.setAttribute("aria-expanded", String(expanded));
});

function prepareCatalogue(catalog) {
  const sort = catalog.querySelector("#sort");
  const reset = catalog.querySelector("#reset");
  const filters = [...catalog.querySelectorAll("[data-filter]")];
  const records = [...catalog.querySelectorAll(".record")];
  const published = records.filter(record => record.classList.contains("published"));
  const groups = [...catalog.querySelectorAll(".record-group")];
  const datedLists = groups.filter(group => group.dataset.type !== "review")
    .map(group => group.querySelector(".records"));
  const parameters = new URLSearchParams(location.search);
  const oldFields = {predictive:"control", feeders:"control", drives:"control", wind:"energy"};
  let type = parameters.get("type") || "all";
  if (!filters.some(button => button.dataset.filter === type)) type = "all";
  let author = parameters.get("author") || "";
  if (author === "L. Yang") author = "Luwei Yang";
  let team = published.find(record => record.id === parameters.get("team"));
  const bylineKey = record => record.dataset.authors.split("|").sort().join("|");
  const teamByline = team ? bylineKey(team) : "";
  let linkedQuery = (parameters.get("q") || "").trim();
  const selected = parameters.get("topic") || "";
  const fieldLabels = new Map(records.map(record => [record.dataset.field, record.dataset.fieldLabel]));
  // Keep shared field-filtered URLs usable within the publication-type catalogue.
  let topic = oldFields[selected] || selected;
  if (!fieldLabels.has(topic)) topic = "";
  sort.value = parameters.get("sort") === "old" ? "old" : "new";
  let displayedOrder = "new";
  const index = records.map(record => {
    const data = record.dataset;
    const names = data.authors.split("|").map(name => name === "Y. Zhao" ? "Yunzheng Zhao" : name);
    const doi = data.doi ? "https://doi.org/"+data.doi : record.querySelector(".paper-actions a")?.href || "";
    const submissionVenue = record.querySelector(".submission-venue abbr")?.title || "";
    const words = [record.textContent, names.join(" "), doi, data.field, data.fieldLabel, submissionVenue]
      .join(" ").toLocaleLowerCase();
    return {record, data, names, words, byline:bylineKey(record)};
  });
  function applyOrder() {
    if (sort.value === displayedOrder) return;
    const direction = sort.value === "old" ? 1 : -1;
    for (const list of datedLists) {
      const ordered = [...list.children].sort((a,b) => direction * (Number(a.dataset.date) - Number(b.dataset.date)));
      list.append(...ordered);
    }
    displayedOrder = sort.value;
  }
  function refresh(save) {
    applyOrder();
    const words = linkedQuery.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const item of index) {
      const visible = (type === "all" || item.data.type === type)
        && (!topic || item.data.field === topic)
        && (!author || item.names.includes(author))
        && (!team || item.byline === teamByline)
        && words.every(word => item.words.includes(word));
      item.record.hidden = !visible;
      if (visible) count++;
    }
    for (const group of groups) group.hidden = !group.querySelector(".record:not([hidden])");
    filters.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.filter === type)));
    const status = chinese ? count + " 条记录" : count + (count === 1 ? " record" : " records");
    const authors = author || (team ? (chinese ? "相同署名组合" : "Shared byline") : "");
    catalog.querySelector("#result-count").textContent = [status, authors, fieldLabels.get(topic), linkedQuery].filter(Boolean).join(" · ");
    catalog.querySelector("#no-results").hidden = count !== 0;
    sort.disabled = !catalog.querySelector(".published:not([hidden])");
    reset.hidden = !(words.length || topic || author || team || type !== "all" || sort.value !== "new");
    if (save) {
      const params = new URLSearchParams();
      if (linkedQuery) params.set("q", linkedQuery);
      if (type !== "all") params.set("type", type);
      if (sort.value !== "new") params.set("sort", sort.value);
      if (topic) params.set("topic", topic);
      if (author) params.set("author", author);
      if (team) params.set("team", team.id);
      saveView(params);
    }
  }
  filters.forEach(button => button.addEventListener("click", () => {
    type = button.dataset.filter;
    refresh(true);
  }));
  sort.addEventListener("change", () => refresh(true));
  reset.addEventListener("click", () => {
    linkedQuery = ""; topic = ""; sort.value = "new"; author = ""; team = undefined; type = "all";
    refresh(true);
    filters[0].focus();
  });
  refresh(false);
  catalog.querySelector(".catalog-tools").hidden = false;
}

function prepareCollaborationMap(map) {
  // Older links selected authors or publication teams within the network.
  // The publication catalogue now serves those selections.
  const previous = new URLSearchParams(location.search);
  const selected = previous.has("author") ? "author" : "team";
  if (previous.get(selected)) {
    const destination = new URL(document.querySelector("[data-publication-link]").href);
    for (const key of ["author", "team", "type", "topic", "q", "sort"]) {
      if (previous.get(key)) destination.searchParams.set(key, previous.get(key));
    }
    location.replace(destination.href);
    return;
  }

  const svg = map.querySelector(".network-connections");
  const owner = map.querySelector(".owner-port");
  const cards = [...map.querySelectorAll(".collaborator")];
  function addPath(className) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("class", className);
    svg.append(path);
    return path;
  }
  const rail = addPath("network-rail");
  const connections = cards.map(card => {
    const path = addPath("network-connection " + card.dataset.status);
    path.style.strokeWidth = card.style.getPropertyValue("--edge-weight");
    return {card, path, port:card.querySelector(".connection-port"), badge:card.querySelector(".edge-badge"),
      panel:document.getElementById("joint-" + card.id)};
  });
  const section = map.closest(".network-section");
  const sharedPaths = document.createElementNS(svg.namespaceURI,"g");
  svg.prepend(sharedPaths);
  let selectedEdge;
  map.classList.add("has-connectors");

  function select() {
    const key = location.hash.slice(1).replace(/^joint-/, "");
    const active = connections.find(edge => edge.card.id === key) || connections[0];
    selectedEdge = active;
    for (const edge of connections) {
      const current = edge === active;
      edge.panel.hidden = !current;
      edge.path.classList.toggle("selected", current);
      edge.card.classList.toggle("selected", current);
      if (current) edge.badge.setAttribute("aria-current", "true");
      else edge.badge.removeAttribute("aria-current");
    }
    draw();
    return active.panel;
  }
  section.querySelectorAll('a[href^="#joint-"]').forEach(link => {
    link.addEventListener("click", event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.hash !== link.hash) {
        try { history.pushState(null, "", link.hash); }
        catch { location.hash = link.hash; }
      }
      const panel = select();
      syncLanguage();
      const heading = panel.querySelector("h3");
      heading.focus({preventScroll:true});
      if (panel.getBoundingClientRect().bottom > innerHeight || heading.getBoundingClientRect().top < 0)
        panel.scrollIntoView({block:"nearest"});
    });
  });
  window.addEventListener("hashchange", select);
  window.addEventListener("popstate", () => { select(); syncLanguage(); });
  select();

  function roundedRoute(points) {
    let d = "M" + points[0].join(" ");
    for (let i = 1; i < points.length-1; i++) {
      const [x,y] = points[i], [px,py] = points[i-1], [nx,ny] = points[i+1];
      const incoming = Math.hypot(px-x,py-y), outgoing = Math.hypot(nx-x,ny-y);
      if (!incoming || !outgoing) continue;
      const r = Math.min(6,incoming/2,outgoing/2);
      d += `L${x+r*(px-x)/incoming} ${y+r*(py-y)/incoming}Q${x} ${y} ${x+r*(nx-x)/outgoing} ${y+r*(ny-y)/outgoing}`;
    }
    return d+"L"+points.at(-1).join(" ");
  }

  function drawSharedBylines(box, stacked) {
    sharedPaths.replaceChildren();
    const source = selectedEdge.card;
    function outside(card) {
      const side = stacked || card.closest(".branch-east") ? 1 : -1;
      const bounds = card.getBoundingClientRect();
      return {side, x:(side>0?bounds.right:bounds.left)-box.left, y:(bounds.top+bounds.bottom)/2-box.top};
    }
    const start = outside(source);
    selectedEdge.panel.querySelectorAll("[data-peer]").forEach((link,index) => {
      const end = outside(document.getElementById(link.dataset.peer));
      const offset = 9+index*4;
      const x1 = start.x+start.side*offset, x2 = end.x+end.side*offset;
      const points = [[start.x,start.y],[x1,start.y]];
      if (start.side !== end.side) {
        const y = start.y+end.y < box.height ? 5+index*3 : box.height-5-index*3;
        points.push([x1,y],[x2,y]);
      }
      points.push([x2,end.y],[end.x,end.y]);
      const path = document.createElementNS(svg.namespaceURI,"path");
      path.setAttribute("class","shared-connection");
      path.setAttribute("d",roundedRoute(points));
      path.dataset.peer = link.dataset.peer;
      path.dataset.shared = link.dataset.shared;
      sharedPaths.append(path);
    });
  }

  function draw() {
    const box = svg.getBoundingClientRect();
    if (!box.width || !box.height) return;
    svg.setAttribute("viewBox", "0 0 "+box.width+" "+box.height);
    const hub = owner.getBoundingClientRect();
    const cx = (hub.left+hub.right)/2-box.left;
    const cy = (hub.top+hub.bottom)/2-box.top;
    const stacked = getComputedStyle(map).getPropertyValue("--stacked-network").trim() === "1";
    let lastY = cy;
    for (const {port,badge,path} of connections) {
      const node = port.getBoundingClientRect();
      const x = (node.left+node.right)/2-box.left;
      const y = (node.top+node.bottom)/2-box.top;
      if (stacked) {
        lastY = Math.max(lastY,y);
        path.setAttribute("d", `M${cx} ${y}H${x}`);
      } else {
        const number = badge.getBoundingClientRect();
        const bx = (number.left+number.right)/2-box.left;
        const distance = Math.hypot(bx-cx,y-cy);
        const r = hub.width/2;
        const sx = cx+r*(bx-cx)/distance, sy = cy+r*(y-cy)/distance;
        const dx = bx-sx;
        path.setAttribute("d", `M${sx} ${sy}C${sx+dx*.42} ${sy+(y-sy)*.24} ${bx-dx*.38} ${y} ${bx} ${y}H${x}`);
      }
    }
    rail.setAttribute("d", stacked ? `M${cx} ${hub.bottom-box.top}V${lastY}` : "");
    drawSharedBylines(box,stacked);
  }
  document.fonts.ready.then(draw);
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => requestAnimationFrame(draw));
    observer.observe(map);
    observer.observe(owner);
    cards.forEach(card => observer.observe(card));
  } else {
    window.addEventListener("resize",draw);
  }
}

const catalog = document.querySelector(".output-page");
if (catalog) prepareCatalogue(catalog);
const map = document.querySelector("[data-collaboration-map]");
if (map) prepareCollaborationMap(map);

function prepareFields(tablist) {
  const tabs = [...tablist.querySelectorAll("a")];
  const panels = tabs.map(tab => document.getElementById(tab.hash.slice(1)));
  tablist.setAttribute("role", "tablist");
  tabs.forEach((tab, i) => {
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panels[i].id);
    panels[i].setAttribute("role", "tabpanel");
    panels[i].setAttribute("aria-labelledby", tab.id);
  });
  function render() {
    const index = tabs.findIndex(tab => tab.hash === location.hash);
    const active = Math.max(index, 0);
    tabs.forEach((tab, i) => {
      tab.tabIndex = i === active ? 0 : -1;
      tab.setAttribute("aria-selected", String(i === active));
      panels[i].hidden = i !== active;
    });
    if (observeProse) {
      for (const paragraph of panels[active].querySelectorAll(".research-prose")) observeProse(paragraph);
    }
  }
  function activate(i) {
    // Push a navigable URL without a fragment scroll that hides the field selector.
    if (location.hash !== tabs[i].hash) {
      try { history.pushState(null, "", tabs[i].hash); }
      catch { location.hash = tabs[i].hash; }
    }
    render();
    syncLanguage();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      activate(i);
    });
    tab.addEventListener("keydown", event => {
      const columns = getComputedStyle(tablist).gridTemplateColumns.split(" ").length;
      const keys = {
        ArrowRight:(i+1)%tabs.length, ArrowLeft:(i+tabs.length-1)%tabs.length,
        Home:0, End:tabs.length-1
      };
      if (columns < tabs.length) {
        keys.ArrowDown = (i+columns)%tabs.length;
        keys.ArrowUp = (i+tabs.length-columns)%tabs.length;
      }
      if (!(event.key in keys)) return;
      event.preventDefault();
      activate(keys[event.key]);
      tabs[keys[event.key]].focus();
    });
  });
  window.addEventListener("hashchange", render);
  window.addEventListener("popstate", () => { render();syncLanguage(); });
  render();
}
const fieldTabs = document.querySelector("#field-tabs");
const biography = document.querySelector(".bio .reading-copy");

function prepareProseLayout() {
  if ((!fieldTabs && !biography && !catalog) || !window.ResizeObserver) return;
  const metrics = document.createElement("canvas").getContext("2d");
  if (!metrics) return;
  const range = document.createRange();
  const settings = new WeakMap();
  const originals = new WeakMap();
  const dictionary = new Map();
  const breaks = new Map();
  const paragraphs = new Set();
  const probe = document.createElement("span");
  probe.className = "hyphen-probe";
  probe.lang = "en";
  probe.setAttribute("aria-hidden", "true");

  function hyphens(word) {
    if (dictionary.has(word)) return dictionary.get(word);
    if (!probe.isConnected) document.body.append(probe);
    probe.textContent = word;
    const found = new Set();
    for (const width of ["1px", "2.65em"]) {
      probe.style.width = width;
      let top;
      for (let i = 0; i < word.length; i++) {
        range.setStart(probe.firstChild, i); range.setEnd(probe.firstChild, i + 1);
        // A glyph following a discretionary hyphen can have a rectangle on
        // each line. Its final rectangle is its own position.
        const boxes = range.getClientRects();
        const row = boxes[boxes.length - 1]?.top;
        if (top !== undefined && row !== top && i >= 3 && word.length - i >= 3) found.add(i);
        top = row;
      }
    }
    const positions = [...found].sort((a,b) => a-b);
    dictionary.set(word, positions);
    return positions;
  }

  function breakpoints(text) {
    if (breaks.has(text)) return breaks.get(text);
    const points = [{at: 0, hyphen: false}];
    for (const match of text.matchAll(/\s+|[-–]|[a-zA-Z]{7,}/g)) {
      const token = match[0];
      if (/^[\s–-]/.test(token)) {
        if (/^[–-]$/.test(token) && !/[a-zA-Z0-9]/.test(text[match.index + 1] || "")) continue;
        points.push({at: match.index + token.length, hyphen: false});
      } else if (token !== token.toUpperCase()) {
        for (const offset of hyphens(token)) points.push({at: match.index + offset, hyphen: true});
      }
    }
    if (points.at(-1).at !== text.length) points.push({at: text.length, hyphen: false});
    breaks.set(text, points);
    return points;
  }

  // Choose breaks across the whole paragraph, allowing small adjustments to
  // word and letter spacing. The last line keeps natural spacing.
  function compose(source, width, fontSize, space, tracking) {
    const text = source.textContent;
    const abbreviations = Array.from(source.querySelectorAll("abbr"), element => {
      range.selectNodeContents(source);
      range.setEndBefore(element);
      const start = range.toString().length;
      return {element, start, end: start + element.textContent.length};
    });
    const heading = source.matches("h3");
    const alignEdges = source.matches(".reading-copy, .research-prose, h3");
    const wholeWords = alignEdges || width >= 27 * fontSize;
    const maxTracking = (heading ? .012 : .028) * fontSize;
    const minTracking = (alignEdges ? -.021 : -.016) * fontSize;
    const points = breakpoints(text).filter(({at, hyphen}) =>
      !(wholeWords && hyphen) && abbreviations.every(mark => at <= mark.start || at >= mark.end));
    const end = points.length - 1;
    const best = new Array(points.length);
    best[end] = {cost: 0};
    for (let i = end - 1; i >= 0; i--) {
      for (let j = i + 1; j <= end; j++) {
        const slice = text.slice(points[i].at, points[j].at);
        const value = slice.trimEnd();
        if (!value) continue;
        const visible = value + (points[j].hyphen ? "‐" : "");
        const count = [...visible].length;
        const gaps = (value.match(/ /g) || []).length;
        const natural = metrics.measureText(visible).width + tracking * count;
        const slack = width - natural;
        const compression = -count * minTracking + gaps * space * .15;
        if (slack < -compression - fontSize) break;
        if (!best[j] || slack < -compression - .4) continue;
        const spare = j === end ? Math.min(0, slack) : slack;
        const maxExtra = space * (heading ? .4 : .58);
        const letters = spare >= 0
          ? Math.min(maxTracking, Math.max(0, (spare - gaps * maxExtra) / (count - gaps)))
          : Math.max(minTracking, spare / count);
        const words = gaps ? Math.min(maxExtra - letters, Math.max(-.15 * space, (spare - letters * count) / gaps)) : 0;
        const missed = spare - letters * count - words * gaps;
        // A small ragged edge is easier to read than a stretched title or
        // a single word left on the second line.
        const edgeCost = heading ? .012 : (alignEdges ? .095 : 2.5);
        let cost = best[j].cost + 24 + edgeCost * missed ** 2 + 7 * (words / space) ** 2 + 3500 * (letters / fontSize) ** 2;
        if (points[j].hyphen) cost += points[i].hyphen ? 42 : 18;
        if (j === end && i > 0 && gaps < 2) {
          if (heading) cost += gaps ? 125 : 700;
          else if (alignEdges) cost += gaps ? 450 : 1200;
          else cost += (gaps ? 360 : 900) + 2 * Math.max(0, .4 * width - natural) ** 2 + (points[i].hyphen ? 900 : 0);
        }
        // Correct subpixel rounding when a composed line can reach the margin
        // without opening conspicuous spaces between a handful of words.
        const flush = alignEdges && j !== end && missed <= Math.max(1, gaps * space * .18);
        const naturalSpacing = heading && !flush && spare > 0;
        if (!best[i] || cost < best[i].cost) {
          best[i] = {
            cost, next: j, value, trailing: slice.slice(value.length),
            hyphen: points[j].hyphen, flush,
            letters: naturalSpacing ? 0 : letters,
            words: naturalSpacing ? 0 : words
          };
        }
      }
    }
    if (!best[0]) return;
    const result = document.createDocumentFragment();
    for (let i = 0; i < end; i = best[i].next) {
      const row = best[i];
      const line = document.createElement("span");
      line.className = "prose-line";
      let cursor = points[i].at;
      const lineEnd = cursor + row.value.length;
      for (const mark of abbreviations) {
        if (mark.start < cursor || mark.end > lineEnd) continue;
        line.append(text.slice(cursor, mark.start), mark.element.cloneNode(true));
        cursor = mark.end;
      }
      line.append(text.slice(cursor, lineEnd));
      if (row.hyphen) line.dataset.hyphen = "";
      if (row.flush) line.dataset.flush = "";
      if (row.letters) line.style.letterSpacing = (tracking + row.letters) + "px";
      if (row.words) line.style.wordSpacing = row.words + "px";
      result.append(line, row.trailing);
    }
    return result;
  }

  function fitChinese(paragraph) {
    const ending = paragraph.querySelector(".phrase-tail");
    if (ending?.firstChild?.nodeType !== Node.TEXT_NODE) return;
    const node = ending.firstChild;
    const characters = [...node.data.matchAll(/\p{Script=Han}/gu)];
    if (characters.length < 3) return;
    const lineTop = match => {
      range.setStart(node, match.index); range.setEnd(node, match.index + match[0].length);
      return range.getBoundingClientRect().top;
    };
    // Keep a natural text measure first. Where the paragraph leaves one or two
    // characters on their own, a small tracking change can recover a full line.
    ending.style.display = "inline";
    for (const tracking of ["normal", "-.012em", "-.024em", ".018em", ".036em", "-.035em", ".055em", ".075em"]) {
      paragraph.style.letterSpacing = tracking;
      if (Math.abs(lineTop(characters.at(-3)) - lineTop(characters.at(-1))) < 2) return;
    }
    paragraph.style.letterSpacing = "normal";
    ending.style.display = "inline-block";
  }

  function fit(paragraph, force = false) {
    const style = getComputedStyle(paragraph);
    const width = paragraph.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (width <= 0) return;
    const text = paragraph.textContent;
    const font = [style.fontWeight, style.fontSize, style.fontFamily].join(" ");
    const previous = settings.get(paragraph);
    if (!force && previous?.width === width && previous.font === font && previous.text === text) return;
    settings.set(paragraph, {width, font, text});
    if (paragraph.matches(":lang(zh-Hans)")) {
      fitChinese(paragraph);
      return;
    }
    if (paragraph.querySelector(".prose-line")) {
      paragraph.replaceChildren(...[...originals.get(paragraph).childNodes].map(node => node.cloneNode(true)));
    }
    metrics.font = font;
    const space = metrics.measureText(" ").width;
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
    const checkEnding = paragraph === biography || paragraph.matches("h3, .research-prose");
    const ending = [];
    let loose = false;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      for (const {index} of node.data.matchAll(/ /g)) {
        range.setStart(node, index); range.setEnd(node, index + 1);
        if (range.getBoundingClientRect().width > space * 1.65 + .15) { loose = true; break; }
      }
      if (loose) break;
      if (checkEnding) {
        for (const match of node.data.matchAll(/\S*[a-zA-Z0-9]\S*/g)) ending.push([node,match.index]);
      }
    }
    if (!loose && ending.length >= 3) {
      range.setStart(...ending.at(-3));
      const [node, last] = ending.at(-1);
      range.setEnd(node, last+1);
      loose = range.getBoundingClientRect().height > parseFloat(style.lineHeight) + 2;
    }
    if (loose) {
      const result = compose(originals.get(paragraph), width, parseFloat(style.fontSize), space, parseFloat(style.letterSpacing) || 0);
      if (result) {
        paragraph.replaceChildren(result);
        // Fractional font sizes can round differently on a canvas and in the
        // text layout engine. Correct only lines that actually spill over.
        const corrections = [];
        for (const line of paragraph.children) {
          const overflow = line.scrollWidth - line.clientWidth;
          if (overflow > 0) {
            const spacing = parseFloat(getComputedStyle(line).letterSpacing) || 0;
            corrections.push([line, spacing - (overflow + .5) / line.textContent.length]);
          }
        }
        for (const [line, spacing] of corrections) line.style.letterSpacing = spacing + "px";
      }
    }
  }

  // Reflowing a line can change the observed height. Write on the next frame
  // so a resize notification never triggers another layout in the same cycle.
  const observer = new ResizeObserver(entries => {
    requestAnimationFrame(() => entries.forEach(({target}) => fit(target)));
  });
  function observe(paragraph, source = paragraph) {
    const original = originals.get(source) || source.cloneNode(true);
    if (original !== originals.get(paragraph)) settings.delete(paragraph);
    originals.set(paragraph, original);
    paragraphs.add(paragraph);
    observer.observe(paragraph);
    fit(paragraph);
  }
  document.fonts?.ready.then(() => paragraphs.forEach(paragraph => fit(paragraph, true)));
  return observe;
}
const observeProse = prepareProseLayout();
if (biography && observeProse) observeProse(biography);
if (catalog && observeProse) {
  for (const title of catalog.querySelectorAll(".record-body h3")) observeProse(title);
}
if (fieldTabs) prepareFields(fieldTabs);

function prepareFigureViewer(dialog) {
  if (typeof dialog.showModal !== "function") return;
  const body = dialog.querySelector(".viewer-body");
  const heading = dialog.querySelector("#viewer-heading");
  const closeButton = dialog.querySelector(".close-figure");
  const caption = document.createElement("p");
  caption.className = "viewer-caption research-prose";
  let opener;
  for (const button of document.querySelectorAll("[data-expand]")) {
    const figure = button.closest("figure");
    const plate = figure.querySelector(".plate-core");
    plate.addEventListener("click", () => button.click());
    button.hidden = false;
    button.addEventListener("click", () => {
      heading.textContent = document.getElementById(figure.getAttribute("aria-labelledby")).textContent;
      const description = figure.querySelector(".figure-detail");
      if (caption.textContent !== description.textContent) {
        caption.replaceChildren(...[...description.childNodes].map(node => node.cloneNode(true)));
      }
      body.replaceChildren(plate.cloneNode(true), caption);
      opener = button;
      dialog.showModal();
      observeProse?.(caption, description);
      body.scrollLeft = 0;
      dialog.scrollTop = 0;
    });
  }
  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener("close", () => {
    // A queued close event can arrive after another field's figure has opened.
    if (dialog.open) return;
    body.replaceChildren();
    opener?.focus({preventScroll: true});
  });
}
const figureViewer = document.querySelector("#figure-viewer");
if (figureViewer) prepareFigureViewer(figureViewer);
