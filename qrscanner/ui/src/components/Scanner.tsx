import QrScanner from "qr-scanner";
import { useEffect, useRef, useState } from "preact/hooks";

type Props = {
	onScan: (text: string) => void;
};

export function Scanner({ onScan }: Props) {
	const videoRef = useRef<HTMLVideoElement>(null);
	const scannerRef = useRef<QrScanner | null>(null);
	const onScanRef = useRef(onScan);
	onScanRef.current = onScan;

	const [error, setError] = useState<string | null>(null);
	const [hasTorch, setHasTorch] = useState(false);
	const [torchOn, setTorchOn] = useState(false);
	const [attempt, setAttempt] = useState(0);

	useEffect(() => {
		const video = videoRef.current;
		if (!video) return;
		setError(null);
		const scanner = new QrScanner(video, (r) => onScanRef.current(r.data), {
			preferredCamera: "environment",
			returnDetailedScanResult: true,
			maxScansPerSecond: 8,
			highlightScanRegion: true,
		});
		scannerRef.current = scanner;
		let cancelled = false;
		scanner
			.start()
			.then(async () => {
				if (!cancelled) setHasTorch(await scanner.hasFlash());
			})
			.catch((e) => {
				if (cancelled) return;
				const msg = String(e?.message ?? e);
				setError(
					/denied|NotAllowed|Permission/i.test(msg)
						? "Camera access was blocked. Allow camera permission for this site, then retry."
						: /no camera/i.test(msg)
							? "No camera found on this device."
							: `Couldn't start the camera: ${msg}`,
				);
			});
		return () => {
			cancelled = true;
			scanner.destroy();
			scannerRef.current = null;
			setHasTorch(false);
			setTorchOn(false);
		};
	}, [attempt]);

	async function toggleTorch() {
		const s = scannerRef.current;
		if (!s) return;
		await s.toggleFlash().catch(() => {});
		setTorchOn(s.isFlashOn());
	}

	return (
		<div class="relative h-full w-full overflow-hidden bg-black">
			<video ref={videoRef} class="h-full w-full object-cover" muted playsInline />
			{hasTorch && (
				<button
					type="button"
					onClick={toggleTorch}
					aria-pressed={torchOn}
					class={`absolute right-3 top-3 rounded-full px-4 py-2 text-sm font-medium backdrop-blur ${
						torchOn ? "bg-amber-400 text-slate-900" : "bg-slate-900/70 text-white"
					}`}
				>
					{torchOn ? "Light on" : "Light"}
				</button>
			)}
			{error && (
				<div class="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-900 p-8 text-center">
					<p class="text-lg">{error}</p>
					<button
						type="button"
						onClick={() => setAttempt((n) => n + 1)}
						class="rounded-xl bg-sky-500 px-6 py-3 font-semibold text-white active:bg-sky-600"
					>
						Retry
					</button>
				</div>
			)}
		</div>
	);
}
