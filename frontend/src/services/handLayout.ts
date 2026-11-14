export function handLayout(index: number, count: number) {
    const spread = index - (count - 1) / 2;
    const intervals = count - 1;
    return {
        angle: spread * 3,
        position: intervals > 0 ? spread / intervals : 0,
        maxSpan: Math.min(238, intervals * (count === 2 ? 30 : 42))
    };
}
