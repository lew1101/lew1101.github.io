export function compareNewestFirst(left: Date | undefined, right: Date | undefined): number {
    const leftTime = left?.getTime() ?? Number.MIN_SAFE_INTEGER;
    const rightTime = right?.getTime() ?? Number.MIN_SAFE_INTEGER;
    return rightTime - leftTime;
}
