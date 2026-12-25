import { expect, it } from "vitest";
import { type Account, contactEmail, isConfirmedMember, memberClubs, OTHER_CLUB, parseAccount, toggleClub } from "./account";

it("skiller «ikke spurt» fra «ikke medlem»", () => {
  expect(parseAccount({ navn: "Kari", epost: "k@x.no", leverandor: "apple", klubber: null })).toEqual({ name: "Kari", email: "k@x.no", provider: "apple", clubs: null, memberships: {} });
  expect(parseAccount({ klubber: [] })!.clubs).toEqual([]);
  expect(parseAccount(null)).toBeNull();
});

it("kan velge flere klubber, og må selv si «ikke medlem»", () => {
  const two = toggleClub(toggleClub(null, "a"), "b");
  expect(two).toEqual(["a", "b"]);
  expect(toggleClub(two, "a")).toEqual(["b"]);
  expect(toggleClub(["b"], "b")).toBeNull();
  expect(toggleClub([], "a")).toEqual(["a"]);
});

it("foreslår ikke Apples skjulte adresse til klubben", () => {
  const a: Account = { name: "", email: "abc@privaterelay.appleid.com", provider: "apple", clubs: null, memberships: {} };
  expect(contactEmail(a)).toBe("");
  expect(contactEmail({ ...a, email: "k@x.no" })).toBe("k@x.no");
});

it("bare klubbens eget ja gjør en til medlem, aldri det man selv har valgt", () => {
  const a = parseAccount({ klubber: ["a", "b", "c", "d"], medlemskap: [{ klubb: "a", status: "bekreftet" }, { klubb: "b", status: "venter" }, { klubb: "c", status: "avslatt" }, { klubb: "d", status: "admin" }, null] });
  expect(["a", "b", "c", "d", "constructor"].map((k) => isConfirmedMember(a, k))).toEqual([true, false, false, false, false]);
  expect(a!.memberships).toEqual({ a: "bekreftet", b: "venter", c: "avslatt" });
  expect(isConfirmedMember(null, "a")).toBe(false);
});

it("viser alle klubbene man har valgt, med svaret fra hver av dem", () => {
  const clubs = [{ slug: "a", syntriq: { slug: "a-portal" } }, { slug: "b", syntriq: { slug: "b" } }, { slug: "c" }];
  const a = parseAccount({ klubber: ["c", "a", OTHER_CLUB], medlemskap: [{ klubb: "a-portal", status: "bekreftet" }] })!;
  expect(memberClubs(clubs, a)).toEqual({ list: [{ club: clubs[0], status: "bekreftet" }, { club: clubs[2], status: undefined }], other: true });
  expect(memberClubs(clubs, null)).toEqual({ list: [], other: false });
});
