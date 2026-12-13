/** Minuts entre dues hores del mateix dia (`2027-03-11T07:45`). */
export const minutesBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 60_000)
