import { expect, it } from "vitest";
import { contactEmail, parseAccount, toggleClub, type Account } from "./account";

it("skiller «ikke spurt» fra «ikke medlem»", () => {
  expect(parseAccount({ navn: "Kari", epost: "k@x.no", leverandor: "apple", klubber: null })).toEqual({ name: "Kari", email: "k@x.no", provider: "apple", clubs: null });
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
  const a: Account = { name: "", email: "abc@privaterelay.appleid.com", provider: "apple", clubs: null };
  expect(contactEmail(a)).toBe("");
  expect(contactEmail({ ...a, email: "k@x.no" })).toBe("k@x.no");
});
