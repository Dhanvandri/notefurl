"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const page = document.documentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
const today = new Date();
today.setHours(12, 0, 0, 0);
const shift = (date, delta) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta, 12);
const monthOf = (date, offset = 0) => new Date(date.getFullYear(), date.getMonth() + offset, 1, 12);
const dateText = (date, format) => date.toLocaleDateString("en-US", format);
const fullDay = date => dateText(date, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const categoryNames = ["Work", "Learning", "Personal", "Health", "Other"];
let paused = false;
const moving = () => !paused && !reduce.matches;

function element(name, className, text) {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function categoryMark(category, label) {
  const mark = element("span", label ? "tag" : "dot", label);
  mark.dataset.category = category;
  mark.setAttribute("aria-hidden", "true");
  return mark;
}

// A Mac user agent can say Intel on both chip families. Leave both choices
// visible unless the browser supplies an unambiguous architecture hint.
async function chooseDownload() {
  const hints = navigator.userAgentData;
  const platform = hints?.platform || navigator.platform || "";
  if (hints?.mobile || /Android|iPhone|iPad|iPod|CrOS/i.test(navigator.userAgent) ||
      (/Mac/i.test(platform) && navigator.maxTouchPoints > 1)) return;

  const id = { win: "windows", mac: "mac", lin: "linux" }[platform.slice(0, 3).toLowerCase()];
  if (!id) return;
  const cta = $("#primary");
  let options = $$(".platforms a").filter(link => link.dataset.os === id);
  let architecture;
  try {
    architecture = await hints?.getHighEntropyValues?.(["architecture", "bitness"]);
  } catch {
    // Browser policy can restrict hints. Keep the OS-level choice.
  }
  if (id === "mac" && ["x86", "arm"].includes(architecture?.architecture)) {
    options = options.filter(link => link.dataset.chip === architecture.architecture);
  }
  if (id === "linux" && (/arm|aarch64|i686/i.test(platform) || architecture?.architecture === "arm")) return;
  if (architecture?.bitness === "32") return;
  const names = { windows: "Windows", mac: "macOS", linux: "Linux" };
  $("span", cta).textContent = "Download for " + names[id];
  $("use", cta).setAttribute("href", "#" + id);
  if (options.length === 1) cta.href = options[0].href;
  for (const link of options) {
    link.classList.add("match");
    link.append(element("small", "", "Your OS"));
  }
}
chooseDownload();

// Short cell labels open full notes. The search index includes both.
const workNotes = [
  ["Work", "Kickoff", "Agreed on the first milestone and split the launch tasks."],
  ["Learning", "SQL", "Brushed up SQL skills. Practiced window functions on the report data."],
  ["Health", "Run", "Took the long route through the park before work."],
  ["Work", "Review", "Reviewed the dashboard. Waiting on the final sales figures."],
  ["Personal", "Coffee", "Met Sam for coffee and planned our weekend trip."],
  ["Learning", "Read", "Read a chapter on designing reliable systems."],
  ["Work", "Report", "Finished the weekly report, fixed a handoff issue, and noted what I need to follow up on tomorrow."],
  ["Personal", "Dinner", "Tried a new pasta recipe with friends."],
  ["Health", "Yoga", "A short stretch after a long afternoon of meetings."],
  ["Work", "Design", "Sketched a simpler sign-up flow and sent it to the team."],
  ["Learning", "Course", "Finished the lesson on accessible interfaces."],
  ["Other", "Prints", "Picked up the prints and dropped off the library books."],
  ["Work", "Sync", "Followed up on the release checklist with engineering."],
  ["Health", "Walk", "Walked to the market at lunchtime."],
  ["Learning", "Study", "Compared two ways to speed up the search query."],
  ["Personal", "Movie", "Caught the last screening at the neighborhood cinema."],
  ["Work", "Launch", "Shipped the calendar update and checked the release notes."]
];
const diaryNotes = [
  ["Personal", "Coffee", "Caught up with an old friend. We talked for hours and forgot our coffee had gone cold."],
  ["Health", "Hike", "We got to the top just as the mist lifted. I could see the sea from the trail."],
  ["Learning", "Guitar", "Finally played the whole song without stopping to look at my hands."],
  ["Personal", "Bake", "The second loaf came out golden. I saved the heel for breakfast."],
  ["Personal", "Family", "Mum found the old photo albums. We spent an hour trying to date a single picture."],
  ["Learning", "Sketch", "Drew the view from the train. By the time I finished the trees, the hills were gone."],
  ["Health", "Swim", "Ten quiet laps before the pool filled up. I want to do this again on Friday."],
  ["Other", "Grow", "The first tomato turned red today. Ate it right there in the garden."],
  ["Personal", "Trip", "Missed the bus and found a bookshop around the corner. Came home with three novels."],
  ["Health", "Run", "Took a new route along the water and ran all the way to the pier."]
];
const meeting = ["Work", "Sync", "Team sync at 9:00 AM. Bring the latest weekly report."];
const dailyNotes = [
  ["Work", "Outline", "Outlined the next report and organized my project notes."],
  ["Learning", "Study", "Finished a lesson on calendar design."],
  ["Work", "Draft", "Wrote the first draft of the team update."]
];
const pattern = [1,0,2,1,0,1,0,3,1,0,1,0,2,0,1,0,1,2,1,0,0,2,1,0,1,1,0,2,0,1,1];

function dayData(date, personal, loopIndex) {
  if (+date === +today) {
    return { notes: [personal ? diaryNotes[0] : dailyNotes[loopIndex]], tagged: true };
  }
  if (!personal && +date === +shift(today, 1)) return { notes: [meeting], tagged: true };
  const bank = personal ? diaryNotes : workNotes;
  const seed = date.getDate() - 1 + (date.getMonth() - today.getMonth()) * 7 + 217;
  const count = pattern[seed % pattern.length];
  const start = (seed * 3 + date.getMonth() * 4) % bank.length;
  const notes = Array.from({ length: count }, (_, i) => bank[(start + i) % bank.length]);
  return { notes, tagged: count === 1 };
}

const notification = $("#notification");
let dismissed = false;
function notify(show) {
  const visible = !dismissed && show;
  notification.classList.toggle("visible", visible);
  notification.inert = !visible;
}
$("button", notification).onclick = () => {
  dismissed = true;
  notify(false);
  $(".go-today", hero.root).focus({ preventScroll: true });
};

class Calendar {
  constructor(id, initialDate) {
    this.root = document.getElementById(id);
    this.root.append($("#calendar-ui").content.cloneNode(true));
    this.hero = id === "hero-calendar";
    this.personal = id === "personal";
    this.archive = id === "archive";
    this.selected = initialDate;
    this.month = monthOf(initialDate);
    this.index = 0;
    this.query = "";
    this.category = "";
    this.grid = $(".days", this.root);
    this.title = $(".toolbar h3", this.root);
    this.dialog = $("dialog", this.root);
    $("button", this.dialog).onclick = () => this.dialog.close();
    this.dialog.onclose = () => this.resume();
    $(".prev", this.root).onclick = () => this.browse(-1);
    $(".next", this.root).onclick = () => this.browse(1);
    $(".go-today", this.root).onclick = () => this.go(today);
    this.grid.onclick = event => {
      const cell = event.target.closest("button");
      if (!cell) return;
      this.go(new Date(Number(cell.dataset.day)), true);
      if (!this.personal) this.open();
    };
    this.grid.onkeydown = event => {
      const offsets = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 };
      if (Object.hasOwn(offsets, event.key)) {
        event.preventDefault();
        this.go(shift(this.selected, offsets[event.key]), true);
      }
    };
    this.render();
  }

  browse(offset) {
    const first = monthOf(this.month, offset);
    const last = shift(monthOf(first, 1), -1);
    this.go(shift(first, Math.min(last.getDate(), this.selected.getDate()) - 1));
  }

  go(date, focus = false) {
    this.selected = date;
    this.month = monthOf(date);
    this.render();
    if (focus) $('[tabindex="0"]', this.grid).focus({ preventScroll: true });
    this.resume();
  }

  notesFor(date) {
    const data = dayData(date, this.personal, this.index);
    if (!this.archive) return data;
    const notes = data.notes.filter(note => (!this.category || note[0] === this.category) &&
      note.join(" ").toLowerCase().includes(this.query));
    return { notes, tagged: notes.length === 1 };
  }

  render() {
    const first = this.month;
    const offset = (first.getDay() + 6) % 7;
    const total = shift(monthOf(first, 1), -1).getDate();
    const size = Math.max(35, Math.ceil((offset + total) / 7) * 7);
    this.title.replaceChildren(dateText(first, { month: "long" }) + " ", element("span", "", first.getFullYear()));
    this.grid.classList.toggle("six", size === 42);
    const fragment = document.createDocumentFragment();
    let matches = 0;
    for (let i = 0; i < size; i++) {
      const date = shift(first, i - offset);
      const outside = i < offset || i >= offset + total;
      const selected = +date === +this.selected;
      const cell = element("button", "day");
      cell.dataset.day = +date;
      cell.classList.toggle("outside", outside);
      cell.classList.toggle("selected", selected);
      cell.tabIndex = selected ? 0 : -1;
      cell.setAttribute("aria-pressed", selected);
      if (+date === +today) cell.setAttribute("aria-current", "date");
      cell.append(element("span", "num", date.getDate()));
      const { notes, tagged } = outside ? { notes: [] } : this.notesFor(date);
      matches += notes.length;
      const labels = notes.map(([category, title]) => category + ", " + title);
      cell.setAttribute("aria-label", [fullDay(date), ...labels].join(". "));
      if (tagged) {
        cell.append(categoryMark(notes[0][0], notes[0][1]));
      } else if (notes.length) {
        const dots = element("span", "dots");
        for (const category of new Set(notes.map(note => note[0]))) dots.append(categoryMark(category));
        cell.append(dots);
      }
      fragment.append(cell);
    }
    this.grid.replaceChildren(fragment);
    if (this.personal) {
      const note = this.notesFor(this.selected).notes[0];
      $(".journal h3").textContent = fullDay(this.selected);
      $(".journal blockquote").textContent = note ? "“" + note[2] + "”" : "No diary entry for this day.";
    }
    if (this.archive) {
      $("#matches").textContent = matches + (matches === 1 ? " entry in " : " entries in ") + this.title.textContent;
    }
    if (this.hero) notify(+this.selected === +today);
  }

  open() {
    const { notes } = this.notesFor(this.selected);
    $("h3", this.dialog).textContent = fullDay(this.selected);
    const body = $(".entries", this.dialog);
    body.replaceChildren();
    if (!notes.length) body.append(element("p", "", "No matching entries on this date."));
    for (const [category, title, detail] of notes) {
      const row = element("p");
      row.dataset.category = category;
      row.append(element("small", "", category + " · " + title), detail);
      body.append(row);
    }
    this.dialog.showModal();
    if (this.hero) stopCycle();
  }

  resume() {
    if (this.hero) startCycle();
  }
}

const hero = new Calendar("hero-calendar", today);
let onScreen = true;
let cycleTimer;
let typingTimer;

function stopCycle() {
  clearInterval(cycleTimer);
  clearInterval(typingTimer);
  const tag = $(".typing", hero.root);
  if (tag) {
    tag.classList.remove("typing");
    tag.textContent = dailyNotes[hero.index][1];
  }
  notify(+hero.selected === +today);
}

function cycle() {
  const cell = $('[aria-current="date"]', hero.grid);
  const tag = $(".tag", cell);
  if (notification.contains(document.activeElement)) return;
  notify(false);
  hero.index = (hero.index + 1) % dailyNotes.length;
  const [category, title] = dailyNotes[hero.index];
  cell.setAttribute("aria-label", [fullDay(today), category, title].join(". "));
  tag.dataset.category = category;
  tag.classList.add("typing");
  tag.textContent = "";
  let letters = 0;
  typingTimer = setInterval(() => {
    letters++;
    if (letters <= title.length) tag.textContent = title.slice(0, letters);
    if (letters === title.length + 2) {
      tag.classList.remove("typing");
      clearInterval(typingTimer);
      notify(true);
    }
  }, 135);
}

function startCycle() {
  stopCycle();
  if (!moving() || !onScreen || document.hidden || hero.dialog.open || +hero.selected !== +today) return;
  cycle();
  cycleTimer = setInterval(cycle, 12000);
}
startCycle();
document.addEventListener("visibilitychange", startCycle);
new IntersectionObserver(([entry]) => {
  if (onScreen === entry.isIntersecting) return;
  onScreen = entry.isIntersecting;
  page.classList.toggle("away", !onScreen);
  startCycle();
}).observe($(".hero"));

let archive;
function initArchive() {
  archive = new Calendar("archive", monthOf(today, -2));
  const filters = $(".filters");
  for (const category of ["All", ...categoryNames]) {
    const button = element("button");
    if (category !== "All") {
      button.dataset.category = category;
      button.append(categoryMark(category));
    }
    button.append(category);
    button.setAttribute("aria-pressed", category === "All");
    button.onclick = () => {
      for (const item of filters.children) item.setAttribute("aria-pressed", item === button);
      archive.category = button.dataset.category || "";
      archive.render();
    };
    filters.append(button);
  }
  $(".query input").oninput = event => {
    archive.query = event.target.value.trim().toLowerCase();
    archive.render();
  };
}

function initWeek() {
  const week = $(".week");
  let selected = 1;
  function schedule() {
    const repeat = $("fieldset input:checked").value;
    const first = shift(today, selected);
    const next = repeat === "weekly" ? shift(first, 7) : shift(first, 1);
    const label = date => dateText(date, { weekday: "short", month: "short", day: "numeric" });
    $("#repeat-preview").textContent = label(first) + " at 4:00 PM" +
      (repeat === "once" ? " · One-time alert" : " · Repeats " + repeat + " from " + label(next));
    Array.from(week.children).forEach((button, i) => {
      const enabled = i === selected || (repeat === "daily" && i > selected);
      button.classList.toggle("off", !enabled);
      button.setAttribute("aria-pressed", i === selected);
      button.setAttribute("aria-label", fullDay(shift(today, i)) + (enabled ? ", review at 4 PM" : ""));
    });
  }
  for (let i = 0; i < 7; i++) {
    const date = shift(today, i);
    const button = element("button");
    button.append(dateText(date, { weekday: "short" }), element("strong", "", date.getDate()), $(".toast .bell svg").cloneNode(true));
    button.onclick = () => {
      selected = i;
      schedule();
    };
    week.append(button);
  }
  $("fieldset").onchange = schedule;
  schedule();
}

const initializers = new Map([
  [$(".finder"), initArchive],
  [$(".reminders"), initWeek],
  [$(".diary"), () => new Calendar("personal", today)]
]);
function initialize(section) {
  if (!initializers.has(section)) return;
  initializers.get(section)();
  initializers.delete(section);
  lazy.unobserve(section);
  if (motionContext) {
    attachDemoMotion(section);
    ScrollTrigger.refresh(true);
  }
}
let motionContext;
const lazy = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) initialize(entry.target);
}, { rootMargin: "-1px 0px" });
for (const section of initializers.keys()) lazy.observe(section);
document.addEventListener("focusin", event => initialize(event.target.closest(".scene")));

// Resolve the intervening layout before a deep link computes its destination.
function prepareAnchor(hash) {
  const target = document.getElementById(hash.slice(1));
  if (!target) return;
  for (const section of initializers.keys()) {
    if (section === target || section.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING) {
      initialize(section);
    }
  }
}
prepareAnchor(location.hash);
document.addEventListener("click", event => {
  const link = event.target.closest('a[href^="#"]');
  if (link) prepareAnchor(link.hash);
}, true);

function attachDemoMotion(section) {
  motionContext.add(() => {
    if (section.matches(".reminders")) {
      gsap.from(".week button", {
        opacity: 0, y: 18, duration: .52, stagger: .075, ease: "power2.out",
        scrollTrigger: { trigger: ".agenda", start: "top 86%", once: true }
      });
    }
    if (section.matches(".finder") && page.classList.contains("scrub")) {
      let last = -1;
      ScrollTrigger.create({
        trigger: section,
        start() {
          const content = $(".sticky", section);
          const excess = Math.max(0, content.offsetHeight - innerHeight);
          content.style.setProperty("--pin-top", -excess + "px");
          return "top -=" + excess;
        },
        end: "bottom bottom",
        onUpdate(self) {
          const step = Math.min(2, Math.floor(self.progress * 3));
          if (last === step || archive.dialog.open || section.contains(document.activeElement)) return;
          last = step;
          archive.go(monthOf(today, step - 2));
          gsap.fromTo(archive.grid.children, { opacity: .35, y: 5 }, {
            opacity: 1, y: 0, duration: .32, stagger: .008, overwrite: true
          });
        }
      });
    }
  });
}

const mesh = $(".mesh");
const stage = $(".stage");
const magnets = $$(".magnetic");
function follow(event) {
  if (!moving() || !finePointer.matches || !onScreen) return;
  mesh.style.setProperty("--mx", (event.clientX / innerWidth - .5) * 26 + "px");
  mesh.style.setProperty("--my", (event.clientY / innerHeight - .5) * 18 + "px");
}
window.addEventListener("pointermove", follow, { passive: true });
stage.onpointermove = event => {
  if (!moving() || !finePointer.matches) return;
  const rect = stage.getBoundingClientRect();
  const tilt = fraction => Math.max(-6, Math.min(6, (fraction - .5) * 10)) + "deg";
  hero.root.style.setProperty("--ry", tilt((event.clientX - rect.left) / rect.width));
  hero.root.style.setProperty("--rx", tilt(1 - (event.clientY - rect.top) / rect.height));
};
stage.onpointerleave = () => {
  hero.root.style.removeProperty("--rx");
  hero.root.style.removeProperty("--ry");
};
for (const link of magnets) {
  link.onpointermove = event => {
    if (!moving() || !finePointer.matches) return;
    const rect = link.getBoundingClientRect();
    const x = (event.clientX - rect.left - rect.width / 2) * .06;
    const y = (event.clientY - rect.top - rect.height / 2) * .15;
    link.style.transform = "translate3d(" + x + "px," + y + "px,0)";
  };
  link.onpointerleave = () => link.style.removeProperty("transform");
}

let lenis;
const tick = seconds => lenis.raf(seconds * 1000);
const canPin = matchMedia("(min-height: 560px)");
function configureMotion() {
  page.classList.toggle("paused", paused);
  $("#motion span").textContent = paused ? "Resume motion" : "Pause motion";
  $("#motion path").setAttribute("d", paused ? "M7 4l12 8L7 20Z" : "M8 5v14M16 5v14");
  if (lenis) {
    gsap.ticker.remove(tick);
    lenis.destroy();
    lenis = null;
  }
  motionContext?.revert();
  motionContext = null;
  page.classList.remove("scrub");
  stage.onpointerleave();
  mesh.removeAttribute("style");
  for (const link of magnets) link.onpointerleave();
  if (!moving() || !window.gsap || !window.ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);
  if (window.Lenis) {
    lenis = new Lenis({ lerp: .14, autoRaf: false, anchors: true, syncTouch: false });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
  }
  // Native sticky positioning keeps the scene navigable with the keyboard.
  page.classList.toggle("scrub", canPin.matches);
  motionContext = gsap.context(() => {
    for (const node of $$(".scene h2, .device, .platforms, .disclosure")) {
      gsap.from(node, {
        y: 22, opacity: 0, duration: .76, ease: "power2.out",
        scrollTrigger: { trigger: node, start: "top 97%", once: true }
      });
    }
    gsap.fromTo(".diary", { "--warmth": 0 }, {
      "--warmth": 1, ease: "none",
      scrollTrigger: { trigger: ".diary", start: "top 95%", end: "center 55%", scrub: true }
    });
  });
  for (const section of $$(".scene")) if (!initializers.has(section)) attachDemoMotion(section);
  ScrollTrigger.refresh();
}

$("#motion").onclick = () => {
  paused = !paused;
  configureMotion();
  startCycle();
};
reduce.addEventListener("change", () => {
  configureMotion();
  startCycle();
});
canPin.addEventListener("change", configureMotion);
document.addEventListener("DOMContentLoaded", configureMotion);
