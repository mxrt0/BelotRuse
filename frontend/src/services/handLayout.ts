export function handLayout(index: number, count: number) {
    const spread = index - (count - 1) / 2;
    return {
        angle: spread * 3,
        offset: spread * Math.min(30, count > 1 ? 168 / (count - 1) : 0)
    };
}
