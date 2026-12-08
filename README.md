# BOO Talk Coach (Azure voice)

BOO is a little ghost with headphones that copies what you say, like Talking Tom, but fixes your English mistakes as it repeats you.

- **Voice:** Azure Speech. In Repeat mode BOO squeaks in a high-pitched voice. In Talk mode it uses its normal voice.
- **Mic:** Azure speech-to-text. There is no typing box or Send button: tap BOO once and talk. In Repeat and Talk modes BOO listens again by himself after he answers, and stops when you go quiet or tap him. In Read mode you tap for each try.
- **Grammar checks:** with an Anthropic API key, Claude checks your grammar and tone. Without one, BOO uses a short list of built-in rules.
- **Pronunciation:** Azure Pronunciation Assessment scores how you sound whenever you use the mic, and lists words to practise. Tap a word to hear BOO say it.
- **Read mode:** BOO shows a sentence and you read it aloud. Azure compares what you said with the sentence, so BOO can show the words you skipped and the words that were not clear. (BOO also shows extra words when Azure reports them, but in testing Azure usually ignored them.)

## Folder

```
kiki-talk-coach/
├── server.js          the server side; your keys stay here, never in the browser
├── api/               four tiny files Vercel uses to reach server.js
├── vercel.json        tells Vercel how to host the project
├── public/index.html  the BOO app
├── public/boo.webp    BOO's animation frames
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

`public/boo-character.png` is the updated cream-and-teal character atlas: four rows of four poses (listening/idle, talking, dancing, sleeping). The original `boo.webp` is retained.

The `ANIM` table in `public/index.html` selects poses while CSS adds continuous floating, swaying, dancing, and breathing. Talking follows voice playback; these are pose animations, not phoneme lip-sync. Tap **Let’s dance** for a six-second dance. Speech and listening take priority. BOO sleeps after 45 seconds without interaction and wakes on interaction. Reduced-motion preferences disable continuous movement and select still poses.

## Change the Read mode sentences

Edit the `SENTENCES` list in `public/index.html`. Keep each one short: Azure only spots skipped words on recordings under 30 seconds.

## Notes

- Never put your keys in `index.html` and never commit `.env`.
- The microphone only works on `localhost` or an `https://` address.
- Pronunciation scores use the same Azure Speech key and the same `STT_LANGUAGE`. No extra Azure resource is needed.
- The server limits how often each user can call it, so one person can't use up your Azure free tier.
- After upgrading the Azure speech package, run `npm run update-sdk` to refresh the copy in `public/sdk/`.
