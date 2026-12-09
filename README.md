# BOO Talk Coach (Azure voice)

BOO is a little ghost with headphones that copies what you say, like Talking Tom, but fixes your English mistakes as it repeats you.

- **Voice:** Azure Speech. In Repeat mode BOO squeaks in a high-pitched voice. In Talk and Read modes it uses its normal voice.
- **Mic:** Azure speech-to-text. There is no typing box or Send button: tap BOO once and talk. In Repeat mode BOO listens again by himself after he answers, and stops when you go quiet or tap him. In Talk and Read modes you tap for each try.
- **Repeat mode:** BOO repeats what you said with the mistakes fixed. With an AI key (Azure OpenAI or Anthropic), the AI checks your grammar. Without one, BOO uses a short list of built-in rules.
- **Chat mode:** BOO answers what you said and asks something back, then listens again. With an AI key he really answers you. Without one he cannot understand you, so he reacts to a few common things (hello, your name, how are you) and asks the next question from a fixed list.
- **Talk mode:** a speaking task. BOO says the other person's line, you reply, and BOO scores your reply out of 10 using the Spoken Delivery Scoring Rules. See "Talk mode scoring rules" below.
- **Pronunciation:** in Repeat mode, Azure Pronunciation Assessment scores how you sound and lists words to practise. Tap a word to hear BOO say it.
- **Read mode:** BOO shows a sentence and you read it aloud. BOO marks the reading out of 10 using the Read-Aloud Scoring Rules: accuracy out of 4, pace out of 3 and phrasing out of 3. See "Read mode scoring rules" below.

## Folder

```
kiki-talk-coach/
├── server.js          the server side; your keys stay here, never in the browser
├── api/               four tiny files Vercel uses to reach server.js
├── vercel.json        tells Vercel how to host the project
├── public/index.html  the BOO app
├── public/read-rules.js  the Read-Aloud Scoring Rules (how Read mode marks a reading)
├── public/delivery-rules.js  the Spoken Delivery Scoring Rules (how Talk mode scores a reply)
├── public/voice.js    measures pitch and loudness from a recording
├── public/tasks.js    the Talk mode tasks and the 23 LO checklists
├── public/setup.html  the task setup screen
├── test/              the scoring rules' test cases (npm test)
├── public/boo-character.webp  BOO's 16 poses
├── public/sdk/        Azure's speech library for the browser
├── package.json
├── .env.example       copy to .env and add your keys
└── .gitignore         keeps .env and node_modules out of git
```

## Run it

You need Node.js 20.6 or newer (`node -v`).

1. Open this folder in VS Code and open a terminal.
2. Install the packages:
   ```
   npm install
   ```
3. Copy the settings file:
   - Windows: `copy .env.example .env`
   - Mac/Linux: `cp .env.example .env`
4. Open `.env` and fill in:
   - `SPEECH_KEY`: KEY 1 from Azure portal → your Speech resource → Keys and Endpoint
   - `SPEECH_REGION`: the Location/Region shown on that page, such as `centralindia` or `eastus`
   - `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_KEY`, `AZURE_OPENAI_DEPLOYMENT`: optional, so BOO can answer you in Chat mode and check grammar properly (see "Let BOO answer you" below)
   - `ANTHROPIC_API_KEY`: optional, does the same job with Claude if you have no Azure OpenAI
5. Start the server:
   ```
   npm start
   ```
6. Open **http://localhost:3000** and allow microphone access when the browser asks.

## Put BOO online with Vercel

1. Push this folder to GitHub and import the repository in Vercel.
2. In Vercel, open the project → **Settings → Environment Variables** and add:
   - `SPEECH_KEY`: your Azure Speech key
   - `SPEECH_REGION`: for example `centralindia`
   - `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_KEY`, `AZURE_OPENAI_DEPLOYMENT`: optional, so BOO can answer you in Chat mode and check grammar properly (see "Let BOO answer you" below)
   - `ANTHROPIC_API_KEY`: optional, does the same job with Claude if you have no Azure OpenAI
3. Redeploy (**Deployments → ⋯ → Redeploy**). Vercel only reads new variables on a new deployment.

Your `.env` file is never uploaded, which is why the keys have to be added in Vercel by hand. If they are missing, BOO's speech bubble says so.

## Change BOO's voice

Set `BOO_VOICE` in `.env`. Some good options:
- `en-US-AnaNeural`: a child's voice (the default)
- `en-IN-NeerjaNeural` or `en-IN-PrabhatNeural`: Indian English
- `en-US-JennyNeural`: an adult's voice

The squeak level is the `pitch="+45%"` value in `server.js`.

## BOO's animations

`public/boo-character.webp` holds BOO, the cream ghost with the teal scarf: four rows of four poses (listening/idle, talking, dancing, sleeping), each in a 320 × 320 pixel cell.

The `ANIM` table in `public/index.html` selects poses while CSS adds continuous floating, swaying, dancing, and breathing. Talking follows voice playback; these are pose animations, not phoneme lip-sync. Tap **Let’s dance** for a six-second dance. Speech and listening take priority. BOO sleeps after 45 seconds without interaction and wakes on interaction. Reduced-motion preferences disable continuous movement and select still poses.

## Read mode scoring rules

`public/read-rules.js` follows the "Read-Aloud Scoring Rules" doc. Every mistake lands in one of the doc's outcomes:

| Outcome | What BOO does | Examples it catches |
| --- | --- | --- |
| Error | Counts as 1 | skipped word, added word, another word said ("horse" for "house"), word order changed, ending dropped or added, tense changed, number or short form read wrongly, stopping before the end |
| Minor error | Counts as half | small-word swap ("a" for "the"), same-meaning word ("kids" for "children"), saying "comma" or "full stop" aloud |
| Only if unclear | Counts as 1 only when the word could not be understood; otherwise it becomes a word to practise | unclear sounds, extra vowels, dropped last sounds |
| Note only | Shown under "BOO noticed", never lowers the score | long pause, repeated words, fillers ("um"), sounding out letters |
| Not an error | Ignored, or praised | fixing your own mistake, "don't" for "do not", names, reading "Read this aloud" first, accents |

Pace and phrasing are marked separately: reading word by word, too fast or too slowly lowers pace; pausing in the middle of a phrase or running through a full stop lowers phrasing.

**How BOO hears it.** In Read mode two Azure listeners share the microphone. One knows the sentence, so it is good at skipped words, unclear sounds and timing. The other does not know the sentence, so it reports what was really said. The rules combine them, which is why an accent that is easy to understand is not marked as a mistake. This uses twice the Azure listening time of the other modes.

**Settings still to agree with the language expert.** The doc leaves these open. BOO uses the values in the `CFG` block at the top of `public/read-rules.js`; change them there.

| Open point | BOO's value for now |
| --- | --- |
| Weight of a minor error | half an error |
| Added words | count as one error each |
| "Hard to understand" | Azure's clearness score for the word is under 30 out of 100, or the listener that cannot see the sentence heard a different word |
| Pause lengths | 0.6 s or more inside a phrase lowers phrasing; 2 s or more is a long hesitation (note only) |
| Repeated mistakes of the same kind | each one counts |
| Accuracy marks | 95% of words right or more = 4, 85% = 3, 70% = 2, below = 1 |
| Pace marks | 80 to 270 words a minute = 3; 55 to 80 or 270 to 310 = 2; outside that = 1; word-by-word reading = 2 at most |
| Phrasing marks | starts at 3; minus 1 for a pause inside a phrase (minus 2 for three or more); minus 1 for running through a full stop; never below 1 |

**What BOO cannot judge yet.**
- A flat voice (no rise for a question, no stress on key words). Azure only measures this for US English.
- Running through commas. A fluent reader barely pauses at a comma, so only full stops, question marks and exclamation marks are checked.
- Saying silent letters ("k-nife") and reading a two-way word the wrong way ("read"). Azure hears these as the right word. If the word sounds unclear it is listed under words to practise, with a reminder about the silent letter.
- Small-word swaps are caught only when Azure also hears the word as slightly off, so some are missed.
- Same-meaning swaps use a short built-in list of word pairs (`SYNONYMS` in `public/read-rules.js`). Other swaps count as a normal error.
- Skipping a whole line and reading the title apply to longer passages; Read mode shows one sentence at a time.

## Let BOO answer you (Chat mode)

The Azure Speech key lets BOO hear and speak. It cannot write a reply. For that BOO needs a language model, and Azure's one is called Azure OpenAI. It is a separate resource in the same Azure account.

1. In the Azure portal, create an **Azure OpenAI** resource (it may be listed under Azure AI Foundry).
2. Open it in Azure AI Foundry and **deploy a model**. A small, fast one such as `gpt-4o-mini` is enough. Note the deployment name you give it.
3. From the resource's **Keys and Endpoint** page, copy the endpoint and one key.
4. Add three lines to `.env` (and the same three in Vercel > Settings > Environment Variables, then redeploy):

   ```
   AZURE_OPENAI_ENDPOINT=https://YOUR-RESOURCE-NAME.openai.azure.com
   AZURE_OPENAI_KEY=your-azure-openai-key
   AZURE_OPENAI_DEPLOYMENT=the-deployment-name
   ```

5. Restart with `npm start`. The start-up line should say `AI replies and grammar check: on (Azure OpenAI)`.

These keys stay on the server, like the Speech key. If both Azure OpenAI and `ANTHROPIC_API_KEY` are set, Azure OpenAI is used.

## Talk mode scoring rules

Talk mode is a speaking task scorer. It follows the "Spoken Delivery Scoring Rules" doc: it scores how the learner sounds (tone, pace, pauses) and how they come across (politeness, directness, firmness), with no human marking.

How a task runs:

1. The learner picks a task and reads the situation.
2. They tap BOO. BOO says the other person's line. The line and the learner's reply are shown as a dialogue on the task card. If the learner says "say it again", "repeat slowly", "I didn't understand" or "I have a problem with this line", BOO repeats only that line (slowly if asked) and listens again. That request is not scored and does not use up a try.
   After the score, the card also has **BOO's notes**: how the reply sounded to this listener (for example "too blunt"), the words to fix, and a good way to say it (the task's model answer, which BOO can speak). If the score is under 10, BOO says the model answer aloud.
3. BOO records the reply. The learner taps BOO to finish, or BOO stops after 4 quiet seconds (after 2 he asks "Finished?").
4. BOO shows the result: a score out of 10, the band (Secure 8–10, Developing 5–7, Beginning 0–4), what went well, the next step, and three tabs: the learner's words with marks, up to three points to work on, and tips. Voice points have a play button that plays the recording from that moment.

The score has four parts:

| Part | Marks | What is checked |
| --- | --- | --- |
| Manner | 5 | The required moves and their order (3 marks). Politeness, directness, firmness, register, not-allowed phrases, and whether the voice matches the words (2 marks) |
| Voice | 3 | Tone at the end of key sentences, stress on key words, pitch variety |
| Fluency | 1 | Pace, pauses inside phrases, fillers |
| Grammar | 1 | 1 × (1 − 4 × errors ÷ words) |

The total is rounded down. Three caps apply: Manner under 2 caps the score at 4, a far-too-short reply caps it at 4, and moves in the wrong order cap it at 7.

Before scoring, BOO runs the gate checks in order: poor recording (not scored, and the try is not counted), no answer, not English, off-task, far too short.

Where things are:

| File | What it holds |
| --- | --- |
| `public/delivery-rules.js` | Every rule. All thresholds are in the `SETTINGS` block at the top, so they can be tuned without touching the rules |
| `public/voice.js` | Measures pitch (in semitones, against the speaker's own voice) and loudness (in dB) from the recording |
| `public/tasks.js` | Five ready tasks (the doc's worked cases) and a starting checklist for each of the 23 Level 1 LOs |
| `public/setup.html` | The task setup screen for question setters |
| `test/delivery.test.js` | The doc's test cases. Run them with `npm test` |

### Teacher view

Add `?view=teacher` to the address (for example `http://localhost:3000/?view=teacher`). Each result then shows the measurements behind it (semitones, decibels, words a minute, move status) and a button to download the result as a file. Learners don't see these. Talk mode also shows a "Set up tasks" link in this view.

### Set up a task

Open `/setup.html`. Pick one of the 23 LOs to load its checklist, then add the scenario, the other person's lines, and the accepted phrases. "Check the model answer" shows whether your model answer meets every move. Saved tasks appear in Talk mode.

Tasks are saved in the browser you used. To use them on another device, download them and add the file there.

### What it can and can't do yet

- **Moves are matched by phrases, not by meaning.** The doc asks for matching by meaning. That needs a language model, and no Anthropic key is set. So a learner who does a move in words the setter didn't list gets "Missing". Give each move a generous list of accepted phrases.
- **Only Hindi is caught by the "not English" check.** Azure writes Hindi in Roman letters, and BOO looks for common Hindi words. Replies in other languages end as off-task (capped at 4), not as "Answer in English".
- **The other person's line is spoken by BOO's voice**, not a recording. A setter can't upload audio yet.
- **Tried with computer voices, not people.** All 25 of the doc's test replies give the expected score when spoken by synthesised voices. The doc asks for a tester's recordings, and for 30–50 real learner recordings to tune the thresholds before launch. Both still need doing.
- **One "um" in a short reply counts.** The doc's rule is "more than 5 fillers per 100 words", so one "um" in a 10-word reply loses a quarter mark. BOO rounds the rate to a whole number, which is how the doc's own filler test case works.
- **Results are not stored.** BOO counts tries per task in the browser, and a poor recording doesn't use one. There is no limit on tries and no teacher dashboard.
- Grammar is checked with a short list of common errors, each with one exact correction. Azure fixes some small slips itself, so some errors are missed.

## Change the Read mode sentences

Edit the `SENTENCES` list in `public/index.html`. Keep each one short: Azure only spots skipped words on recordings under 30 seconds. Numbers ("20") and short forms ("Dr.") are fine: BOO checks they are read as words.

## Notes

- Never put your keys in `index.html` and never commit `.env`.
- The microphone only works on `localhost` or an `https://` address.
- Pronunciation scores use the same Azure Speech key and the same `STT_LANGUAGE`. No extra Azure resource is needed.
- The server limits how often each user can call it, so one person can't use up your Azure free tier.
- After upgrading the Azure speech package, run `npm run update-sdk` to refresh the copy in `public/sdk/`.
