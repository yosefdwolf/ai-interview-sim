# Problems in the AI Interview Simulator v1 spec

We built from the [v1 spec](https://claude.ai/artifact/KsMfwH1tKE1xGRuEuixY43) (Dec 8, 2026) and the assignment sheet. This lists what is contradictory, wrong, implausible, missing, or reads like AI output nobody checked. Each item says what we did about it.

**The five that matter most**

1. A turn "ends only" on Done answering, and also ends by itself at 3:00 ([1](#1-a-turn-ends-only-on-done-answering-except-when-it-doesnt)).
2. Follow-ups after *each* answer never stop, because the reply to a follow-up is also an answer ([2](#2-follow-ups-never-end)).
3. "Delete" deletes nothing ([13](#13-delete-does-not-delete)).
4. Recordings are "not used for anything else", except by the team, to improve the product ([5](#5-recordings-are-not-used-for-anything-else-but-they-are)).
5. The problem statement is about delivery, and feedback on delivery is out of scope ([6](#6-the-problem-it-solves-is-out-of-scope)).

---

## A. The spec contradicts itself

### 1. A turn ends only on Done answering, except when it doesn't

I2: "A turn ends **only** when the user clicks Done answering." The Screens section repeats it. I6: "the turn **ends at 3:00**." I7 lets End interview end it too. All three can't be true.

**We did:** Done answering, the 3-minute limit, or End interview. Silence never does. The screen says so.

### 2. Follow-ups never end

I3: "After **each answer** the interviewer asks 1 or 2 follow-ups." The reply to a follow-up is an answer, so it earns follow-ups too, and so on. I7's "when the questions run out" would never happen.

**We did:** one or two follow-ups per main question, then move on.

### 3. The mock-up has three answers where the rules require at least six

The report mock-up is a Short interview with Answer 1, 2 and 3, each a main question. With one or two follow-ups per question (I3), a Short interview has 6 to 9 answers, and F2 and F3 want a note and measures for each. The follow-ups vanish from the report. The spec never says whether "answer" includes them.

**We did:** every answer gets a note and measures. Follow-ups are labeled and indented under their question.

### 4. The fixes come first, and also last

Screens: "The report **leads** with the three fixes." F4: "The report **ends** with the top 3 things to fix."

**We did:** first, as in the mock-up. It is the part people came for.

### 5. Recordings are not used for anything else, but they are

P4: recordings and transcripts "go only to the AI services that process them. They are **not shared or used for anything else**." A4, A5, T1 and T2 share them with the team and the instructor, export them to a file, and use them to improve the product. P4 also overlooks the database and file storage companies that hold them.

**We did:** the notice and the Privacy page name everyone who can see or process a recording.

### 6. The problem it solves is out of scope

The stated problem is that AI voice modes "say nothing about your **delivery**." Then "Feedback on vocal tone and **delivery**" is listed as not required. Yet three of the four measures (fillers, length, time to start) are delivery.

**We did:** treated "vocal tone" as out of scope, and measurable delivery as the point of the product.

### 7. Role-specific interviews are excluded, and required

"Not required in v1: Technical or **role-specific** interviews." S2: "The questions **fit that role**."

**We did:** behavioral questions, with situations chosen to suit the role. No technical questions.

### 8. An answer is flagged before the user is warned

Answers over 2:00 are flagged as too long. The warning comes at 2:30. Someone who follows the on-screen timing exactly still gets marked down.

**We did:** kept both numbers, and show the running time throughout so 2:00 isn't a surprise. The two should match.

### 9. It invites pauses, then penalizes one

The pitch is that other tools "cut you off when you pause to think." The product then flags anyone who takes over 10 seconds to start, which is ordinary thinking time for "Tell me about a time you failed."

**We did:** kept the flag as specified. Pauses inside an answer are shown for information and never flagged.

### 10. Nothing works signed out beyond the landing page, which can't be true

A1 says only the landing page works signed out. The sign-in page must also work, and Google asks for a public privacy policy address before an app can be opened to everyone.

**We did:** the home, sign-in, guide, privacy and sample report pages are public. None shows any user's data.

### 11. "Six screens" leaves out some the spec describes

The six are sign-in, setup, interview, report, history and team view. The spec also needs a landing page (A1), the recording notice (A4), and a view of a past interview with transcript and audio (H2), which the report mock-up doesn't show.

**We did:** one page for report, transcript and audio, plus the missing screens.

### 12. The summary numbers don't add up

The Team view mock-up shows 42 started, 35 completed and 3 failed. The other four are nowhere. T3 asks for started, completed and failed, and forgets "ended early", a status the spec defines itself.

**We did:** added Ended early, and In progress when there are any, so the numbers add up.

---

## B. Wrong or misleading

### 13. Delete does not delete

H3: after the user confirms a delete, "**nothing is erased**." A confirmed Delete button that keeps a person's voice recording is misleading, even with a notice on day one. Privacy laws such as GDPR and California's CCPA give people erasure rights where they apply. The honest word is Hide or Remove, or the button should do what it says.

**We did:** kept the behavior as the default, because acceptance check 13 tests it. The confirmation says the team keeps a copy and adds a choice to erase the recordings for good. The Privacy page offers full erasure on request.

### 14. Failed interviews are free, so failing is a loophole

"A failed interview does not count toward the daily cap." If the browser could report a failure, anyone could cause one on purpose and get unlimited interviews at the team's cost.

**We did:** only the server can mark an interview failed, after its own two attempts. Losing the connection is "ended early" and counts.

### 15. The filler rule breaks on short answers

More than 5 a minute is flagged. One "um" in a 10-second answer is 6 a minute.

**We did:** at least two fillers are needed for a flag.

### 16. Only "like" is judged in context

The definition says "like" (as filler), but lists "you know", "I mean", "sort of" and "kind of" with no such limit. "What **kind of** bug was it?" and "**I mean** the second version" would count as fillers.

**We did:** um, uh and basically always count. The other five are judged in context.

### 17. Under 30 seconds is not a fault in a follow-up

"How many people were on the team?" deserves a short reply. The same 30-second minimum applies to every answer, so good follow-up replies get flagged.

**We did:** show the flag as specified, judge the content separately, and explain it in the Guide. Follow-ups need their own minimum.

### 18. "Answer length" is partly mouse speed

It runs "to Done answering", so it includes the silence after the last word while the user finds the button.

**We did:** followed the definition, and left long silences out of words a minute.

### 19. Laptops only conflicts with the assignment

The spec supports "Chrome, Edge and Safari on a laptop or desktop." The assignment scores the site on being "usable on a **phone** as well as a laptop." The browser list also reads like the support list for browsers' built-in speech recognition, a technology the spec never says to use.

**We did:** phones work. We check for the features we need, not for a browser's name.

### 20. "Nothing lives only in the browser" is impossible

D1. An answer being spoken lives only in the browser until it is sent. "Connection lost: answers already given stay saved" quietly admits the current one is lost.

**We did:** each answer is saved when it ends. If sending fails, the recording stays on the page with a button to send it again.

### 21. The export can't test the part most likely to be wrong

T2 exports "without audio, for offline evaluation." Transcription decides the filler counts and every quote, and it can't be checked without the audio. D2's rerun works only for the report step.

**We did:** the export includes word timings, so every measure can be recomputed. Recordings are played in Team view.

---

## C. Not realistic

### 22. Two time limits ignore the retry rule

I4: speak within 5 seconds of Done answering. In that time the site must upload audio, transcribe it, write a follow-up and generate speech. The failure table also says to retry once after an error or timeout. A timeout plus a retry can't fit in 5 seconds. F1's 60 seconds for the report has the same problem.

**We did:** treated both as targets for normal conditions, and started the follow-up from the live transcript to save time. Slow responses say so on screen.

### 23. Exactly three fixes, even when there aren't three

Check 5 demands "exactly 3 fixes", each tied to a specific answer. I7 promises a report after one answer. A strong 40-second answer still has to have three things wrong with it. Fixed counts like this push an AI to invent problems.

**We did:** always three, as the check requires. They can point to the same answer.

### 24. A Standard interview can last 45 minutes

Five questions with two follow-ups each is 15 answers. At 3 minutes each, that is 45 minutes of talking. The spec never gives a duration for either length.

**We did:** Setup shows an estimated time.

### 25. Any Google account, on the team's bill

Anyone in the world may sign in and start 3 interviews a day. The mock-up puts the average AI cost at $0.38, so 100 people could cost about $114 a day. There is no overall limit, and free accounts are easy to make. Cost is reported (T3) but never controlled.

**We did:** kept the per-account cap and documented setting a spend limit with the AI provider.

### 26. "Any Google account may sign in" isn't the default

A2. A new Google sign-in app starts in testing mode, where only hand-listed accounts get in. A team that follows the spec passes its own tests and locks out every reviewer.

**We did:** made publishing the app a bold step in SETUP.md.

### 27. "There is no realistic way to practice"

The opening claims "There is **no realistic way** to practice a behavioral interview alone." Interview practice apps, question banks and recording yourself all exist. It is an invented gap with no source.

**We did:** made no such claim on the site.

---

## D. Left out

### 28. Mid-answer pauses disappeared

The assignment's MVP lists feedback on "answer quality, filler words, rambling, **pauses**, top 3 things to fix." The v1 spec claims to be based on the MVP but measures only the pause before the first word.

**We did:** measure silences over 3 seconds and mark them on the timeline and transcript.

### 29. "Calendar day" in which time zone?

A3 limits interviews per calendar day and shows a reset time, but never says whose midnight. If it follows the browser's clock, changing the clock resets the limit.

**We did:** midnight New York time for everyone, shown in the user's own time.

### 30. Ending with no answers

I7 covers "the answers given", and no case covers zero. It also doesn't say whether that uses up one of the day's three.

**We did:** no report, and a message saying why. It counts, because A3 limits interviews *started*, and the confirmation says so first.

### 31. Reaching 3:00 without saying anything

I6 ends the turn at 3:00. The failure table says "never move on with an empty answer." Together they loop forever. It also isn't clear whether the 3 minutes start with the question or the first word.

**We did:** the clock starts at the first word. After 45 quiet seconds the page asks if you are still there.

### 32. No way back after a dropped connection

A closed tab or a Wi-Fi blip makes the interview "ended early" for good and uses up one of three. Reloading by accident is punished like quitting.

**We did:** it shows as ended early, and can be continued for 30 minutes.

### 33. Nothing about accuracy

The AI writes quotes and judgments, and nothing requires checking them. AI models do misquote.

**We did:** every quote is looked up in the transcript. One that was never said is replaced with words that were.

### 34. Consent covers the user, not the people they talk about

Behavioral answers are stories about coworkers and classmates, often by name. Those people never accepted the notice.

**We did:** the notice asks users to leave out other people's private details.

### 35. Nothing about accessibility

The answers are "by voice only", with no alternative and no mention of who that shuts out, such as people who can't speak or who stutter. A fixed filler threshold can also be unfair to people who stutter.

**We did:** kept voice only, as I2 requires. Questions always appear as text, and the pages work by keyboard and screen reader labels. This needs a real decision in v2.

---

## E. Signs that AI wrote it and nobody edited it

### 36. The author is "@Someone"

An unfilled placeholder next to the date, on the first line.

### 37. Ruling out things nobody asked for

"There is no passcode." "There is no typed answer." "It has no scores." "An animated avatar, video, or facial and emotion analysis." These answer questions from an earlier draft or chat. A reader who wasn't there is left wondering what passcode. Two of them didn't last: the class later asked for a key and typed answers, for one test account.

### 38. Two roles with no difference

A5 defines "three roles." Team and Instructor have the same permissions everywhere in the document. That is two roles and a label.

**We did:** kept both names, with one set of permissions.

### 39. The same rule stated many times

"Deleting keeps the team's copy" appears in A4, H3, T1, the History screen, the History mock-up and check 13. "Only Done answering ends a turn" appears in five places, and still contradicts I6. Repetition made the conflict harder to see.

### 40. Numbers with no reason given

5 fillers a minute, 30 seconds, 2 minutes, 10 seconds, 3 a day, 5 seconds, 60 seconds. All are round, precise and unsourced. They are stated as facts when they are guesses to be tested.

### 41. Acceptance checks that can't show what they claim

- Check 14 "passes" when a search for keys finds none. That can't show a key was never committed, and git history isn't mentioned.
- Check 10 tries one interview address. P1 promises "**any** link or address", which includes audio and report addresses.
- Check 6 accepts a count of 4 for five spoken "um"s, so a tool that is 20% wrong passes.
- I4 (5 seconds), I6 (time limit), T3 (summary) and the report's Retry button have no check at all, though v1 is "done when every check below passes."

**We did:** automated tests for the checks, and for the report's Retry button. Whether the wait is under five seconds can only be judged with the real AI, so that stays a manual step in SETUP.md.
