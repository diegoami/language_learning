import profile from "../study.json" with { type: "json" };
import demo from "../data/demo.json" with { type: "json" };

const { language, name, includeDemoCards } = profile;
if (
  typeof language !== "string" ||
  typeof name !== "string" ||
  !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(language) ||
  language.length > 20 ||
  !/^\p{L}[\p{L}\p{M} -]{0,48}$/u.test(name) ||
  typeof includeDemoCards !== "boolean"
)
  throw Error("Check language, name and includeDemoCards in study.json");
const sample = demo.decks.find((d) => d.language === language);
if (includeDemoCards && !sample)
  throw Error("Choose uk, sv or ja, or set includeDemoCards to false");
export const deck = {
  language,
  name,
  translation: "en",
  cards: includeDemoCards ? sample.cards : [],
};
export const scope = "wayword-v1/study/" + language + "/en";
export const examples = {
  sv: ["nyckel", "key", "Jag har en **nyckel**."],
  uk: ["ключ", "key", "Це мій **ключ**."],
  ja: ["鍵", "key", "これは私の**鍵**です。"],
}[language] ?? ["", "", ""];
