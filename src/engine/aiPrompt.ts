import { z } from 'zod';
import { levelSchema } from '../types/level.schema';

export function buildAiPrompt(idea: string): string {
  const schema = JSON.stringify(z.toJSONSchema(levelSchema, { io: 'input', unrepresentable: 'any' }));
  return `You are designing a playable point-and-click escape room for Quoppa Escape Studio.

THE ROOM
${idea.trim() || 'Surprise me. Pick a specific place, a specific person who used it, and a reason the door is locked.'}

REPLY WITH ONE JSON OBJECT AND NOTHING ELSE. It must match the JSON Schema at the end.

HOW THE ENGINE WORKS
- The stage is 16:9. Every coordinate is a percentage from 0 to 100, with x from the left and y from the top.
- "views" are camera positions. Use 2 or 3 with kind "room", linked through nav.left and nav.right, plus "closeup" views that set parentId.
- Each view needs at least one layer with depth "background". Write a relative path such as "assets/images/library.svg" for every src. The studio draws placeholder art for each one, so do not embed images and do not use web addresses.
- "hotspots" are polygons with a visible label. Name them after the object ("Iron safe", "Torn letter"), because the drawing is chosen from the label.
- Keep hotspots between x 6 and 94 and between y 12 and 82, at least 7 wide and 9 tall, and do not let them overlap. The inventory covers the bottom of the screen.
- A hotspot runs its first rule whose "when" conditions all pass. Put the most specific rule first and end with one that has an empty "when", so every click gets a response.
- To use an item on something, test {"type":"itemEquipped","itemId":"..."}. Add a second rule with hasItem that tells the player to take it in hand.
- When an item is picked up, give the item, set a flag, and hide the hotspot with visibleWhen: [{"type":"flagEquals","flag":"...","value":false}].
- "journal" is optional. For a mystery with suspects, list the people and clues there and write each clue down with {"type":"addClue","clueId":"..."}. Set said to true when the text is a person's own words.
- "map" is optional and suits buildings with several rooms. Draw each room as a polygon, link it to its views, and mark doors with {"type":"markDoor","doorId":"..."}. Give a room "secret": true to show a question mark until the player has been in it, and "when" conditions if it is only on the plan in one part of the story.
- "onEnter" on a view runs each time the player walks in. Use it with flags and layer states for things that change while they were away.
- {"type":"scare"} turns the screen black for a moment. Use it once or twice at most, and say what the room is about in "contentNote".
- A person in the journal can have "later": pages that replace theirs once some conditions pass. "victory" can have "endings" in the same way.
- "victory.report" is optional and suits a room with a real plot. It tells the whole story page by page after the end, for players who choose to open it, so nothing in it may be needed to finish.
- Declare every flag in "flags" with its starting value.

PUZZLES
- keypad: solution has up to 10 characters. mode is "numeric" or "alphanumeric". finish is "brass", "steel", or "voice" for a word that is said aloud and has no lock at all.
- dial: 3 to 5 rings. Built-in engravings: sun, moon, star, hourglass, eye, key, gear, crown, anchor, feather. Any other text is shown as letters.
- note: 1 to 5 pages of in-world writing. Its onSolve runs when the player puts it down.
- place: pieces go into places, such as guests into seats or letters into order. Each place names its answer. Put what the player needs to work it out in notes.
- tones: 3 to 8 stones to strike in order. Say the order in words or a carving, and set size so thicker ones have a lower hz.
- sluice: 2 to 5 gates that add or take away steps of water. start, goal and max are whole numbers, and some order of gates must reach goal without passing 0 or max.
- mirrors: a board of squares where the player turns mirrors to carry light from source to target. A mirror leans like / and like \\\\ once turned. Leave it unlit at the start. light is "moon" or "lamp".
- clutter: 5 to 8 targets, each a polygon inside the puzzle image.
- turn: a picture cut into squares or rings that have been turned round. crop picks the part of the picture, and its height is worked out from the pieces.
- rub: two pictures of the same place. Rubbing the upper one uncovers the lower one. spots are the things that are only in the upper one.
- tune: one to three sliders that bring a recording in. lines are the words that come clear.
- tell: the story, one step at a time. Give every wrong answer a reply that says why it is wrong and where to look.

DESIGN RULES
- Build one chain of 6 to 10 steps that can always be finished. Every code or symbol order must be discoverable inside the room.
- Include at least one combination of two items and at least three of the twelve puzzle types.
- One hotspot must end the game with {"type":"winGame"}.
- tasks is a checklist for each place: { id, text, viewIds, when, done }. A line is listed in viewIds once "when" passes and ticks itself off once "done" passes. Say what to do there in plain words, without giving the answer away.
- Notes can be written on torn spiral notebook pages with "paper": "spiral" and an "ink". Placing puzzles take the same "paper". journal.look can be "casefile" for a mystery.
- Write one hint per step, in order. viewIds says where the step is done. requiredFlagNotSet names the flag that step sets. The nudge points at an idea. The explicit text gives the exact action.
- Leave out audio unless you were given files. ambience entries may carry notIn: ids of rooms where they are silent.
- Write short, concrete lines with a dry sense of humour. Avoid purple prose.

Before replying, play it through in your head from the first click to winGame. Check that every id you mention exists.

JSON SCHEMA
${schema}`;
}
