---
name: asd-ste100
description: Writes in ASD-STE100 Simplified Technical English, about 80% of the way (Karpathy's setting), so text is short, active and has one meaning. Use for every explanation, summary, plan, recap, commit message, pull request, doc, runbook and skill file written in this repository, and in strict form for player-facing instructions (the guide, HUD hints, controls, tutorials, error and warning text). Not for lore, dialogue, quest flavour or item descriptions, which keep their own voice. Also use when the user says STE, ASD-STE100, "Karpathy style", "aircraft manual style", or asks to make text simpler or clearer.
---

# ASD-STE100 writing

ASD-STE100 is the controlled English of aircraft maintenance manuals. It has one meaning for each word and short, active sentences. The standard is free from asd-ste100.org. This skill gives the rules in our own words. It does not include the ASD dictionary.

Use it **about 80% of the way**. Obey the sentence rules. Use the word rules where a simpler word exists. Keep a technical name when no approved word gives the same meaning. Examples are a file, a function or a game term like Will or Ember Step.

## Two levels

| Level | Use for | How |
| --- | --- | --- |
| **Strict** | Player-facing instructions: `src/game/story/guide.js` text, HUD hints, controls help, tutorial steps, error and warning toasts, settings labels | All rules below. Procedures 20 words maximum. |
| **80%** | Chat replies, recaps, plans, commit messages, PR text, `docs/`, skill files, code comments | Sentence rules always. Word rules where they do not cost meaning. |
| **Off** | Lore, NPC dialogue, quest flavour, item and creature descriptions, titles, announcements written as story | Their voice comes from `docs/world-lore.md` and `worldbuilding-and-lore`. Do not flatten them. A *how to do it* line inside a quest is Strict. |

## Sentence rules

1. **Short sentences.** A procedural sentence (an instruction) has 20 words maximum. A descriptive sentence has 25 words maximum. Split a long sentence. Do not join two sentences with a semicolon.
2. **One instruction in one sentence.** Two actions at the same time can share a sentence. Otherwise, write two sentences.
3. **Instructions use the imperative.** "Press E to open the door." Not "You should press E" or "The door can be opened with E."
4. **Active voice.** Name who or what does the action. "The save migration adds the field." Not "The field is added."
   You can use the passive in a description only when the doer is not known or not important.
5. **Simple tenses.** Use the present, the simple past and the simple future. Do not use "has been doing", "would have done" or "is being done".
6. **A warning or caution comes before the step it is about.** Start with the risk, then give the instruction. "Stop the dev server first. A full test run fails while it runs."
7. **Paragraphs are short.** A descriptive paragraph has 6 sentences maximum and one topic. Start with the most important fact.
8. **Lists for steps.** Write each step as one numbered item. Write a condition before the action: "If the save fails to load, open a new `*.localhost` name."
9. **Write the full noun.** Do not use "it", "this" or "that" when the reader can find two possible nouns. Write the noun again.
10. **No noun clusters longer than three words.** "the save version migration step" becomes "the step that migrates the save version".

## Word rules

1. **One word, one meaning.** Use a word only in its main sense. "Fire" is what burns. Do not use it for "start" or "remove".
2. **One name for one thing.** After you call something the "skill bar", do not call it the "hotbar" or the "action bar" later in the same text.
3. **Plain verbs, not phrasal verbs.** "Start", not "set up" or "kick off". "Find", not "figure out". "Stop", not "shut down". "Remove", not "get rid of".
4. **Verbs, not nouns made from verbs.** "Test the build", not "perform testing on the build".
5. **No -ing word as a noun or to start a clause** when a plain form works. "To save the game, press F5", not "Saving the game is done with F5".
6. **No idioms, slang or hedges that do not add meaning.** Remove "just", "simply", "basically", "actually", "pretty much". Keep a hedge that carries real doubt: "the test probably flakes under load" stays.
7. **Numbers as digits, with units.** "8 tiles", "300 ms", "level 12".

Common swaps (our list, not the ASD dictionary):

| Do not use | Use |
| --- | --- |
| utilize, make use of | use |
| perform, carry out, conduct | do (or the real verb) |
| ensure, make certain | make sure |
| prior to | before |
| subsequent to, following | after |
| in order to | to |
| commence, initiate | start |
| terminate, cease | stop |
| approximately, roughly | about |
| additional | more |
| sufficient | enough |
| obtain, acquire, retrieve | get |
| facilitate, enable | let, help |
| in the event that | if |
| due to the fact that | because |
| a number of | some, many (or the number) |
| at this point in time | now |
| leverage | use |
| figure out | find |
| set up | install, prepare, make |
| check out | examine, look at |

## Process

1. Find the level (Strict, 80% or Off) from the table above.
2. Write the text. Put the most important fact first.
3. Run the checker on a file you wrote or changed:

   ```powershell
   node .claude/skills/asd-ste100/scripts/ste-check.mjs path/to/file.md
   ```

   It flags long sentences, semicolons, likely passive voice, phrasal verbs and the swap words above. Add `--strict` for player-facing text (20-word maximum for every sentence). Add `--json` for a list a script can read. It reads Markdown and plain text. It skips code blocks, inline code and tables.
4. Fix each flag, or keep it on purpose. The checker uses patterns, not grammar. A flag on a technical name, a quoted string or a real hedge is a false positive. Keep the text and continue.
5. Do not change the meaning. Do not add facts. Do not remove a fact, a number, a condition or a doubt to make a sentence shorter. Split the sentence.

## Examples

Strict, a HUD hint:

> Before: "In order to make use of the Ember Step, you'll need to first be holding down sprint, and then the jump key can be tapped."
>
> After: "Hold sprint. Then press jump to use Ember Step."

80%, a recap:

> Before: "Basically I've gone ahead and set up the migration so that saves from older builds will be getting their missing fields filled in when they're loaded."
>
> After: "The migration adds the missing fields when a save from an older build loads."

80%, a commit message:

> Before: "fix: ensure that the camera doesn't end up getting stuck inside of walls when the player is climbing up terraces"
>
> After: "fix: stop the camera going into walls when the player climbs a terrace"

## Boundaries

- This skill changes the style of the text. It does not change what the game does.
- Do not rewrite lore, dialogue or names to obey it. See the Off row.
- Do not rewrite text that you did not write or change in this task, unless the user asks.
- The user can write to you in any language and style. Reply in English that obeys this skill, unless the user asks for another language.
