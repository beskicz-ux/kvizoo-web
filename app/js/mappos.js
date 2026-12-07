// Where the student is on the map (pure, tested in tests/mappos.test.mjs). list: every level in map order, each with
// done / locked / pending. Sets on each level: cur (the "Start" bubble), next (drawn locked: not reached yet) and
// behind (left unfinished before a later level that is done: open, never locked). Returns
// { cur, last, focus }: cur the index of the "Start" level or -1, last the furthest finished level, focus the level the map
// scrolls to and names in its banner (-1: the end of the map, the exam).
//
// "You are here" is the first unfinished level after the furthest finished one (Anna, 2026-12-02). When nothing after the
// furthest finished level is left (the student reached the end), the "Start" goes to the first level left behind, but the
// map never jumps back to it and never draws a level before the furthest finished one locked. Anna (2026-12-06, exam in
// two days) had skipped chapter 3's last two lessons and its test on 2 Dec; the moment she finished the last test of
// chapter 8 the map scrolled back to chapter 3, drew the rest of it locked and read "1 of 4 done", so it looked as if
// the app had thrown her back into a chapter she had already finished.
//
// Jump to any chapter (Plus and Max, Marek 2026-12-06): the caller marks each chapter's first level `jump` when the student
// has a plan. It is drawn open, never "next". Nothing else changes: once a jumped-to level is finished, every level before
// it is behind it (open, never locked) and the Start moves to the level after it.
export function mapPosition(list) {
  let last = -1;
  list.forEach((n, i) => { if (n.done) last = i; });
  const ahead = list.findIndex((n, i) => i > last && !n.done);
  const cur = ahead >= 0 ? ahead : list.findIndex(n => !n.done);
  list.forEach((n, i) => {
    // A level still being written can be the current one (Marek, 2026-12-07: the next level is open the moment the one
    // before it is done, like Duolingo, never a padlock while it builds). Only a level behind the paywall gets no Start.
    n.cur = i === cur && !n.locked;
    n.behind = i < last && !n.done;
    n.next = cur >= 0 && i > cur && i > last && !n.done && !n.jump;
  });
  return { cur, last, focus: ahead >= 0 ? ahead : last >= 0 ? -1 : cur };
}
