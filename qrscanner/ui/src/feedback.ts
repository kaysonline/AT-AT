// Audio + haptic feedback so the teacher doesn't have to watch the screen.
let ctx: AudioContext | undefined;

function tone(freq: number, start: number, dur: number) {
	ctx ??= new AudioContext();
	const osc = ctx.createOscillator();
	const gain = ctx.createGain();
	osc.frequency.value = freq;
	gain.gain.setValueAtTime(0.15, ctx.currentTime + start);
	gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
	osc.connect(gain).connect(ctx.destination);
	osc.start(ctx.currentTime + start);
	osc.stop(ctx.currentTime + start + dur);
}

export function feedback(kind: "ok" | "dup" | "error") {
	try {
		if (kind === "ok") {
			tone(880, 0, 0.12);
			tone(1320, 0.12, 0.15);
			navigator.vibrate?.(80);
		} else if (kind === "dup") {
			tone(660, 0, 0.18);
			navigator.vibrate?.([60, 40, 60]);
		} else {
			tone(220, 0, 0.3);
			navigator.vibrate?.([200, 80, 200]);
		}
	} catch {
		// audio can be blocked until a user gesture; never let feedback break scanning
	}
}
