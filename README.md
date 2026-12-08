# BOO Talk Coach (Azure voice)

BOO is a little ghost with headphones that copies what you say, like Talking Tom, but fixes your English mistakes as it repeats you.

- **Voice:** Azure Speech. In Repeat mode BOO squeaks in a high-pitched voice. In Talk mode it uses its normal voice.
- **Mic:** Azure speech-to-text. There is no typing box or Send button: tap BOO once and talk. In Repeat and Talk modes BOO listens again by himself after he answers, and stops when you go quiet or tap him. In Read mode you tap for each try.
- **Grammar checks:** with an Anthropic API key, Claude checks your grammar and tone. Without one, BOO uses a short list of built-in rules.
- **Pronunciation:** Azure Pronunciation Assessment scores how you sound whenever you use the mic, and lists words to practise. Tap a word to hear BOO say it.
- **Read mode:** BOO shows a sentence and you read it aloud. BOO marks the reading out of 10 using the Read-Aloud Scoring Rules: accuracy out of 4, pace out of 3 and phrasing out of 3. See "Read mode scoring rules" below.

## Folder

```
kiki-talk-coach/
├── server.js          the server side; your keys stay here, never in the browser
├── api/               four tiny files Vercel uses to reach server.js
├── vercel.json        tells Vercel how to host the project
├── public/index.html  the BOO app
├── public/read-rules.js  the Read-Aloud Scoring Rules (how Read mode marks a reading)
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
   - `ANTHROPIC_API_KEY`: optional, for smart grammar checks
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
   - `ANTHROPIC_API_KEY`: optional, for smart grammar checks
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

## Change the Read mode sentences

Edit the `SENTENCES` list in `public/index.html`. Keep each one short: Azure only spots skipped words on recordings under 30 seconds. Numbers ("20") and short forms ("Dr.") are fine: BOO checks they are read as words.

## Notes

- Never put your keys in `index.html` and never commit `.env`.
- The microphone only works on `localhost` or an `https://` address.
- Pronunciation scores use the same Azure Speech key and the same `STT_LANGUAGE`. No extra Azure resource is needed.
- The server limits how often each user can call it, so one person can't use up your Azure free tier.
- After upgrading the Azure speech package, run `npm run update-sdk` to refresh the copy in `public/sdk/`.
