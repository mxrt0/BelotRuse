// Mirrors backend/BelotRuse.Api/Rooms/Appearance.cs; the server rejects anything else.
export const avatars = [
    { id: "fox", emoji: "🦊", label: "Лисица" },
    { id: "bear", emoji: "🐻", label: "Мечка" },
    { id: "panda", emoji: "🐼", label: "Панда" },
    { id: "frog", emoji: "🐸", label: "Жаба" },
    { id: "owl", emoji: "🦉", label: "Бухал" },
    { id: "tiger", emoji: "🐯", label: "Тигър" },
    { id: "octopus", emoji: "🐙", label: "Октопод" },
    { id: "lion", emoji: "🦁", label: "Лъв" },
    { id: "cat", emoji: "🐱", label: "Котка" },
    { id: "dog", emoji: "🐶", label: "Куче" },
    { id: "penguin", emoji: "🐧", label: "Пингвин" },
    { id: "unicorn", emoji: "🦄", label: "Еднорог" },
    { id: "spade", suit: "Spades", label: "Пика" },
    { id: "heart", suit: "Hearts", label: "Купа" },
    { id: "diamond", suit: "Diamonds", label: "Каро" },
    { id: "club", suit: "Clubs", label: "Спатия" }
] as const;

export const colors = [
    { id: "gold", hex: "#e5be78", label: "Златист" },
    { id: "ruby", hex: "#d4566a", label: "Рубин" },
    { id: "sapphire", hex: "#5b8de0", label: "Сапфир" },
    { id: "emerald", hex: "#3fb67f", label: "Смарагд" },
    { id: "violet", hex: "#a77de0", label: "Виолет" },
    { id: "teal", hex: "#3bb3b8", label: "Тюркоаз" },
    { id: "coral", hex: "#ee8a5e", label: "Корал" },
    { id: "slate", hex: "#9aa8b5", label: "Графит" }
] as const;

export type AvatarId = typeof avatars[number]["id"];
export type ColorId = typeof colors[number]["id"];

export const defaultLook = { avatar: "fox", color: "gold" } as const;

export function isAvatar(value: unknown): value is AvatarId {
    return avatars.some(avatar => avatar.id === value);
}

export function isColor(value: unknown): value is ColorId {
    return colors.some(color => color.id === value);
}

export function colorHex(id: string | undefined): string {
    return colors.find(color => color.id === id)?.hex ?? "#9aa8b5";
}
