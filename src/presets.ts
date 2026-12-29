/** Quick picks shown above the searchable list. A key starting with "re:" is a regular expression. */
export type Option = readonly [label: string, key: string];

const weightClasses: Option[] = [
  "Heavyweight", "Cruiserweight", "Light heavyweight", "Super middleweight", "Middleweight",
  "Welterweight", "Lightweight", "Featherweight", "Bantamweight", "Flyweight",
].map(label => [label, `re:(?<!(super|light|junior|cruiser) )${label.toLowerCase()}`] as const);

const grandSlams: Option = ["Grand Slams", "re:australian open|french open|roland garros|wimbledon|us open"];

export const PRESETS: Record<string, Option[]> = {
  boxing: weightClasses,
  "mma/ufc": [["Numbered events (title cards)", "re:\\bufc \\d"], ["Fight Nights", "fight night"]],
  "hockey/nhl": [["Stanley Cup playoffs", "stanley cup"]],
  "golf/pga": [["Majors", "re:masters|pga championship|u\\.s\\. open|the open championship"]],
  "tennis/atp": [grandSlams],
  "tennis/wta": [grandSlams],
};
