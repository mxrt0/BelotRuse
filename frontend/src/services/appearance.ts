// Mirrors backend/BelotRuse.Api/Rooms/Appearance.cs; the server rejects anything else.
import { t } from "./i18n.ts";
export const avatars = [
    { id: "fox", emoji: "🦊", label: t("Лисица") },
    { id: "bear", emoji: "🐻", label: t("Мечка") },
    { id: "panda", emoji: "🐼", label: t("Панда") },
    { id: "frog", emoji: "🐸", label: t("Жаба") },
    { id: "owl", emoji: "🦉", label: t("Бухал") },
    { id: "tiger", emoji: "🐯", label: t("Тигър") },
    { id: "octopus", emoji: "🐙", label: t("Октопод") },
    { id: "lion", emoji: "🦁", label: t("Лъв") },
    { id: "cat", emoji: "🐱", label: t("Котка") },
    { id: "dog", emoji: "🐶", label: t("Куче") },
    { id: "penguin", emoji: "🐧", label: t("Пингвин") },
    { id: "unicorn", emoji: "🦄", label: t("Еднорог") },
    { id: "spade", suit: "Spades", label: t("Пика##avatar") },
    { id: "heart", suit: "Hearts", label: t("Купа##avatar") },
    { id: "diamond", suit: "Diamonds", label: t("Каро##avatar") },
    { id: "club", suit: "Clubs", label: t("Спатия##avatar") }
] as const;

export const colors = [
    { id: "gold", hex: "#e5be78", label: t("Златист") },
    { id: "ruby", hex: "#d4566a", label: t("Рубин") },
    { id: "sapphire", hex: "#5b8de0", label: t("Сапфир") },
    { id: "emerald", hex: "#3fb67f", label: t("Смарагд") },
    { id: "violet", hex: "#a77de0", label: t("Виолет") },
    { id: "teal", hex: "#3bb3b8", label: t("Тюркоаз") },
    { id: "coral", hex: "#ee8a5e", label: t("Корал") },
    { id: "slate", hex: "#9aa8b5", label: t("Графит") }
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
