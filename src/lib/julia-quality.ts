import { renderDensity } from "./julia-presets";

const frameIntervals = [1000 / 60, 1000 / 45, 1000 / 30, 1000 / 24];
const iterationScales = [1, 0.85, 0.72];
const minimumScale = 0.65;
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
    let iterationLevel = 0;
    let cadence = 0;
    let averageFrameLoad = 1;
    let averageDrawLoad = 0;
    let slowTime = 0;
    let stableTime = 0;
    let activeTime = 0;
    let changeAfter = 0;
    let recoverAfter = 0;
    let lastIncrease = -Infinity;
    let useFallback = false;

    function resetTiming() {
        averageFrameLoad = 1;
        averageDrawLoad = 0;
        slowTime = 0;
        stableTime = 0;
    }

    function recordFrame(elapsed: number, drawTime: number, upperScale: number) {
        if (elapsed <= 0 || useFallback) return;
        scale = Math.min(scale, upperScale);

        const interval = frameIntervals[cadence];
        const frameLoad = Math.min(3, Math.max(elapsed, drawTime) / interval);
        const drawLoad = Math.min(3, drawTime / interval);
        averageFrameLoad += (frameLoad - averageFrameLoad) * 0.12;
        averageDrawLoad += (drawLoad - averageDrawLoad) * 0.12;

        // Advance the cooldowns with rendered frames so paused time never counts toward recovery.
        const sampleTime = Math.min(elapsed, 100);
        activeTime += sampleTime;
        slowTime = averageFrameLoad > 1.2 ? slowTime + sampleTime : 0;
        stableTime = averageFrameLoad < 1.09 && averageDrawLoad < 0.7 ? stableTime + sampleTime : 0;

        if (activeTime < changeAfter) return;

        if (slowTime >= 450) {
            const scaleFloor = Math.min(minimumScale, upperScale);
            if (scale > scaleFloor) scale = Math.max(scaleFloor, scale - 0.055);
            else if (iterationLevel < iterationScales.length - 1) iterationLevel++;
            else if (cadence < frameIntervals.length - 1) cadence++;
            else {
                useFallback = slowTime >= 2500;
                return;
            }

            // Give a failed increase more time before probing again.
            recoverAfter = activeTime + (activeTime - lastIncrease < 2500 ? 10000 : 3000);
            changeAfter = activeTime + 650;
            resetTiming();
        } else if (
            stableTime >= 1800 &&
            activeTime >= recoverAfter &&
            (cadence > 0 || iterationLevel > 0 || scale < upperScale)
        ) {
            if (cadence > 0) cadence--;
            else if (iterationLevel > 0) iterationLevel--;
            else scale = Math.min(upperScale, scale + 0.045);

            lastIncrease = activeTime;
            changeAfter = activeTime + 650;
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
        get iterationScale() {
            return iterationScales[iterationLevel];
        },
        get useFallback() {
            return useFallback;
        },
        recordFrame,
        resetTiming,
    };
}
