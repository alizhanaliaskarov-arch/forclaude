// Seconds from one picture to the next. The moment at which the code runs jumps by some milliseconds,
// the pictures themselves come at an even pace: at 90 km/h three milliseconds are 7 cm of road, and the
// street would seem to shake. So the pace is learned and what is over or missing is handed out slowly.
const LONGEST = 0.1; // slow devices lose time rather than stability

export class FrameClock {
  constructor() {
    this.reset();
  }

  /** The time until the next picture does not count: loading, or a tab that was away. */
  reset() {
    this.last = null;
    this.pace = 0;
    this.debt = 0;
  }

  /** @param now ms @returns seconds to move the world on */
  tick(now) {
    if (this.last === null) {
      this.last = now;
      return 0;
    }
    const raw = Math.min(Math.max(0, now - this.last) / 1000, LONGEST);
    this.last = now;
    if (!this.pace) this.pace = raw;
    this.pace += (raw - this.pace) * 0.12;
    this.debt += raw - this.pace;
    // a real hitch, or another pace altogether: be right at once
    if (Math.abs(this.debt) > Math.max(0.012, this.pace * 0.8)) {
      const dt = Math.max(0, this.pace + this.debt);
      this.pace = raw;
      this.debt = 0;
      return Math.min(dt, LONGEST);
    }
    const back = this.debt * 0.08;
    this.debt -= back;
    return this.pace + back;
  }
}
