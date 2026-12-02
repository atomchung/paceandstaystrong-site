// The film link also works as an ordinary anchor without JavaScript.
const featureLink = document.querySelector('[data-play-feature]');
const feature = document.getElementById('feature-player');
if (featureLink && feature) {
  featureLink.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    feature.play().catch(() => { /* Native controls remain available. */ });
  });
}
