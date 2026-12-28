/** Påminnelsen klubben viser når appen åpnes (ReminderPopup). */
export type ReminderRule = "everyone" | "nonMembers";

/**
 * Skal boksen komme opp? `everyone`: hver gang appen åpnes. `nonMembers`: første gang for alle, og så hver gang for dem
 * klubben ikke har bekreftet som medlem (også dem som ikke er logget inn).
 */
export const showsReminder = (rule: ReminderRule, { member, seen }: { member: boolean; seen: boolean }): boolean => rule === "everyone" || !member || !seen;
