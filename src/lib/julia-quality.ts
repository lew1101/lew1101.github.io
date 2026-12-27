import { renderDensity } from "./julia-presets";

const frameIntervals = [1000 / 60, 1000 / 45, 1000 / 30, 1000 / 24];
const minimumScale = 0.78;
const maximumSide = 1536;
const maximumPixels = 1_700_000;

export function maximumResolutionScale(
    width: number,
    height: number,
    pixelRatio: number,
    baseDensity: number,
) {
    const density = Math.min(
        renderDensity(width, height, pixelRatio, maximumSide),
        Math.sqrt(maximumPixels / (width * height)),
    );
    return density / baseDensity;
}

export function createJuliaQuality() {
    let scale = 1;
    let cadence = 0;
    let averageLoad = 1;
    let slowTime = 0;
    let stableTime = 0;
    let changeAfter = 0;
    let recoverAfter = 0;
    let lastIncrease = -Infinity;

    function resetTiming() {
        averageLoad = 1;
        slowTime = 0;
        stableTime = 0;
    }

    function recordFrame(now: number, elapsed: number, drawTime: number, upperScale: number) {
        if (!elapsed) return;
        scale = Math.min(scale, upperScale);

        const interval = frameIntervals[cadence];
        const load = Math.min(3, Math.max(elapsed, drawTime) / interval);

        averageLoad += (load - averageLoad) * 0.12;

        const sampleTime = Math.min(elapsed, 100);

        slowTime = averageLoad > 1.2 ? slowTime + sampleTime : 0;
        stableTime = averageLoad < 1.09 && drawTime < interval * 0.7 ? stableTime + sampleTime : 0;

        if (now < changeAfter) return;

        if (slowTime >= 240) {
            if (scale > minimumScale) scale = Math.max(minimumScale, scale - 0.055);
            else cadence = Math.min(cadence + 1, frameIntervals.length - 1);

            // Give a failed increase more time before probing again.
            recoverAfter = now + (now - lastIncrease < 1500 ? 10000 : 3000);
            changeAfter = now + 320;

            resetTiming();
        } else if (
            stableTime >= 1600 &&
            now >= recoverAfter &&
            (cadence > 0 || scale < upperScale)
        ) {
            if (cadence > 0) cadence--;
            else scale = Math.min(upperScale, scale + 0.045);

            lastIncrease = now;
            changeAfter = now + 320;

            resetTiming();
        }
    }

    return {
        get scale() {
            return scale;
        },
        get frameInterval() {
            return frameIntervals[cadence];
        },
        recordFrame,
        resetTiming,
    };
}
