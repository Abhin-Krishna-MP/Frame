import type { Project } from "./model";

export const lines = (value: string) => value.split("\n").map(part => part.trim()).filter(Boolean);
export const tags = (value: string) => value.split(",").map(part => part.trim()).filter(Boolean);
export const imageUrl = (id: string) => "/api/media/" + id;
export const artwork = (value: string) => value.startsWith("/") ? value : `/art/${value}.webp`;

export const emptyProject: Project = {
  title: "", challenge: "custom-universe", customUniverse: "", scenario: "", description: "",
  live: "", repo: "", video: "", commit: "", technologies: [], thumbnail: "", screenshots: [], demo: "", agreed: false
};
export const formatDate = (date: string, timezone: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: timezone, timeZoneName: "short" }).format(new Date(date));
export const money = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);

export function colorRgb(hex: string) {
  return [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16)).join(", ");
}


export function hasValidProjectUrl(value: string, github = false) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return false;
    return !github || (["github.com", "www.github.com"].includes(url.hostname) && url.pathname.split("/").filter(Boolean).length >= 2);
  } catch {
    return false;
  }
}
