/* Background music: the first 40 seconds of your piano song, on a loop.
   To change it, replace  music/song.m4a  (song.mp3, song.wav and song.ogg work too). */
const Music = (() => {
  const VOLUME = 0.4;
  const names = ["song.m4a", "song.mp3", "song.wav", "song.ogg"];
  const btn = document.getElementById("music");
  const song = new Audio();
  song.loop = true; song.preload = "auto"; song.volume = VOLUME;
  let ready = false, on = false, touched = false, i = 0;
  btn.hidden = true;

  const tryNext = () => { if (i < names.length) { song.src = "music/" + names[i++]; song.load(); } };
  song.addEventListener("error", tryNext);
  song.addEventListener("canplay", () => {
    if (ready) return;
    ready = true; btn.hidden = false;
    if (on) set(true);
  });
  tryNext();

  function set(v) {
    on = v;
    btn.setAttribute("aria-pressed", v);
    btn.setAttribute("aria-label", v ? "Pause music" : "Play music");
    if (!v) song.pause();
    else if (ready) song.play().catch(() => set(false));
  }
  btn.addEventListener("click", () => { touched = true; set(!on); });

  return {
    /* browsers only allow sound after the first tap or key press */
    begin() { if (!touched && !on) { touched = true; set(true); } },
    /* go quiet while the video plays */
    duck(v) { song.volume = v ? 0.05 : VOLUME; }
  };
})();
