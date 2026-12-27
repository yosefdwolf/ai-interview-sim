# Setup and deploy

About 30 minutes. One command asks for each key, checks that it works, and sends it to Railway. Never put keys in the repository or a chat.

| Service | What it does here | Cost |
|---|---|---|
| Railway | Runs the site, its database and the disk for recordings | Hobby plan, $5 a month including $5 of use |
| Google Cloud | Sign in with Google | Free |
| Deepgram | Interviewer's voice, live captions, transcription | $200 free credit, no card |
| OpenAI | Questions, follow-ups, reports | Pay as you go; add about $10 |

## 1. Railway

1. At [railway.com](https://railway.com), create a project from the GitHub repository, then add a **Postgres** database to the same project.
2. Install the command line tool:

   ```bash
   brew install railway
   ```

3. Sign in and link this folder. Choose the project, then the site's service (not Postgres). The site won't work yet, because it has no keys:

   ```bash
   railway login
   ```

   ```bash
   railway link
   ```

4. Add a disk for recordings. Without it the site refuses to save answers, because every deploy would erase them:

   ```bash
   railway volume add --mount-path /data
   ```

5. Get a web address. This one ends in `up.railway.app`:

   ```bash
   railway domain
   ```

**Using your own domain?** Run `railway domain interview.example.com` instead, and add the DNS records it prints at your registrar. Then set the address, so Google sends people back to the right place:

```bash
railway variable set APP_URL=https://interview.example.com
```

## 2. Google sign-in

1. Open [Google Cloud Console](https://console.cloud.google.com), create a project, and go to **APIs & Services**.
2. Set up the consent screen: user type **External**, app name "Interview Simulator", your email. Privacy page: `https://YOUR-SITE/privacy`, where YOUR-SITE is the address from step 1. The only scopes needed are `openid`, `email` and `profile`.
3. **Publish the app** (Audience > Publish app). If you skip this, only test users you list by hand can sign in, and your reviewers will be locked out.
4. **Credentials > Create credentials > OAuth client ID > Web application**. Add these redirect URIs, exactly:
   - `https://YOUR-SITE/auth/callback`
   - `http://localhost:3000/auth/callback`
5. Keep the client ID and client secret for step 5.

## 3. Deepgram

Sign up at [console.deepgram.com](https://console.deepgram.com), then **API Keys > Create**. Choose the **Member** role: lower roles can't issue the short-lived tokens that live captions use.

## 4. OpenAI

At [platform.openai.com](https://platform.openai.com), add credit under **Billing**, set a monthly budget, then create a key under **API keys**. A ChatGPT subscription does not include API credit.

## 5. Enter the keys

```bash
npm install
```

```bash
npm run setup
```

It hides keys as you paste them, tests the OpenAI and Deepgram ones, saves everything to `.env.local` (which git ignores), and offers to send it all to Railway. Run it again any time to change something: Enter keeps what you have.

To test the saved keys without changing anything:

```bash
npm run setup -- --check
```

## 6. Deploy

Railway deploys every push to `main`. To deploy new settings without a push:

```bash
railway redeploy
```

Then open `https://YOUR-SITE/api/health`. `{"ok":true}` means the settings, database and disk all work. If it says `false`, the reason is in the logs:

```bash
railway logs
```

The site creates its own tables. There is no SQL to run.

## 7. Check it before you post the link

1. Sign in with an account that isn't on the team list, in a private window.
2. Do a Short interview out loud on a laptop. Say a name and a number, and say "um" five times.
3. Check the report: a follow-up used the name, and the filler count is 4 to 6.
4. Do the same on a phone.
5. Open Team view with a team account, and look at the AI call log for errors and slow calls.

**Letting an AI reviewer in?** It can't use Google or a microphone. Set a key, and whoever types that key at `https://YOUR-SITE/grader` is signed in to a test account that types its answers. Without a key, that page lets nobody in. This command asks for the key, so it stays out of your terminal history. Type it, press Enter, then Ctrl+D:

```bash
railway variable set GRADER_KEY --stdin
```

**Want a different interviewer?** Pick an English voice from [Deepgram's list](https://developers.deepgram.com/docs/tts-models) and set it:

```bash
railway variable set VOICE_MODEL=aura-2-vesta-en
```

**Too slow or too expensive?** `gpt-6-luna` costs a twentieth as much, with weaker feedback. Try it on the interviewer first:

```bash
railway variable set INTERVIEW_MODEL=gpt-6-luna
```

## Run it on your computer

With no keys, to look around (the AI is scripted and ignores what you say):

```bash
npm run demo
```

With real keys, after `npm run setup`:

```bash
npm run dev
```

Either way, open `http://localhost:3000/auth/dev?email=team@demo.local`. This sign-in exists only in development. The database and recordings go in `.data/`.
