// Bootstrap stub (T0.1): pinta el canvas de negro. Sin imports (el bundler real llega en T4.5/T4.6).
(function main() {
  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
})();
