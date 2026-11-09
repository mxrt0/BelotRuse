export function handLayout(index: number, count: number) {
    const spread = index - (count - 1) / 2;
    return {
        angle: spread * 3.5,
        offset: spread * Math.min(30, count > 1 ? 128 / (count - 1) : 0)
    };
}
