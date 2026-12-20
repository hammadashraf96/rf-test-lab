// Exercises show one question at a time. The labs rebuild #questions on every new exercise, so watch for that.
(function () {
  const box = document.getElementById('questions');
  if (!box) return;
  function split() {
    const qs = box.querySelectorAll(':scope > .q');
    if (qs.length < 2 || box.querySelector('.pick-tabs')) return;
    qs.forEach((q, i) => { q.dataset.name = i + 1; });
    box.dataset.pick = 'Questions';
    pick(box);
  }
  new MutationObserver(split).observe(box, { childList: true });
  split();
})();
