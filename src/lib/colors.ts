const PALETTE = ['#e5482d', '#2f7d5b', '#2b5fb8', '#c4831a', '#8a4fb0', '#0f8a8a', '#b8436e', '#5b6b2f'];

export const personColor = (index: number): string => PALETTE[index % PALETTE.length];
