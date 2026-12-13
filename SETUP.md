# Setup and deploy

About 30 minutes. You need five accounts; only Anthropic needs a card. Paste every value into Vercel (step 6), never into the repository or a chat.

| Service | What it does here | Cost |
|---|---|---|
| Supabase | Database and private recordings | Free |
| Google Cloud | Sign in with Google | Free |
| Deepgram | Interviewer's voice, live captions, transcription | $200 free credit, no card |
| Anthropic | Questions, follow-ups, reports | Pay as you go; add about $10 |
| Vercel | Hosting | Free |

## 1. Supabase

1. Create a project at [supabase.com](https://supabase.com). Save the database password it asks for.
2. Click **Connect** at the top, choose **Transaction pooler**, and copy the URL. Replace `[YOUR-PASSWORD]` with the password. This is `DATABASE_URL`.
3. In **Settings > API**, copy the project URL (`SUPABASE_URL`) and the secret key (`SUPABASE_SERVICE_KEY`).

There is no SQL to run. The site creates its tables and its private recordings bucket the first time it needs them.

## 2. Google sign-in

1. Open [Google Cloud Console](https://console.cloud.google.com), create a project, and go to **APIs & Services**.
2. Set up the consent screen: user type **External**, app name "Interview Simulator", your email. Privacy page: `https://YOUR-SITE/privacy`. The only scopes needed are `openid`, `email` and `profile`.
3. **Publish the app** (Audience > Publish app). If you skip this, only test users you list by hand can sign in, and your reviewers will be locked out.
4. **Credentials > Create credentials > OAuth client ID > Web application**. Add these redirect URIs:
   - `https://YOUR-SITE/auth/callback`
   - `http://localhost:3000/auth/callback`
5. Copy `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

You won't know YOUR-SITE until step 6. Come back and add it then.

## 3. Deepgram

Sign up at [console.deepgram.com](https://console.deepgram.com), then **API Keys > Create**. Choose the **Member** role: lower roles can't issue the short-lived tokens that live captions use. This is `DEEPGRAM_API_KEY`.

## 4. Anthropic

At [platform.claude.com](https://platform.claude.com), add credit, set a monthly spend limit, and create a key. This is `ANTHROPIC_API_KEY`. A claude.ai subscription does not include API credit.

If cost matters more than quality, set `INTERVIEW_MODEL` and `REPORT_MODEL` to `claude-haiku-5-5`, which is far cheaper. If the interviewer feels slow, try that on `INTERVIEW_MODEL` alone.

## 5. The rest

- `SESSION_SECRET`: run `openssl rand -base64 32` and use the output.
- `TEAM_EMAILS` and `INSTRUCTOR_EMAILS`: Google addresses that get Team view, separated by commas.

## 6. Vercel

1. At [vercel.com](https://vercel.com), choose **Add New > Project** and import the GitHub repository. Keep the detected Next.js settings.
2. Add every variable from `.env.example`. For `APP_URL`, use the address Vercel gives you, such as `https://ai-interview-sim.vercel.app`.
3. Deploy. Then add `https://YOUR-SITE/auth/callback` to the Google client from step 2.
4. Changed a variable later? Redeploy for it to take effect.

## 7. Check it before you post the link

1. Sign in with an account that isn't on the team list, in a private window.
2. Do a Short interview out loud on a laptop. Say a name and a number, and say "um" five times.
3. Check the report: a follow-up used the name, and the filler count is 4 to 6.
4. Do the same on a phone.
5. Open Team view with a team account, and look at the AI call log for errors and slow calls.

## Run it on your computer

```bash
npm install
```

With no keys, to look around (the AI is scripted and ignores what you say):

```bash
npm run demo
```

Then open `http://localhost:3000/auth/dev?email=team@demo.local`. This sign-in exists only in development.

With real keys, copy `.env.example` to `.env.local`, fill it in, and:

```bash
npm run dev
```

Locally you can leave the Supabase and Google values blank: the database and recordings go in `.data/`, and `/auth/dev` signs you in.
