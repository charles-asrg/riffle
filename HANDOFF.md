# Start here

Welcome. This gets you, and your Claude if you use one, from nothing to useful. No coding needed
for the first half.

**The idea:** a flipbook you hold, whose pages can become anything. Your wedding, your kid's
drawing, your dog. New pictures and a new song whenever you like, and the sound follows your thumb.

## Your first ten minutes

1. On your phone, open **https://charles-asrg.github.io/riffle/#wedding** and flick it.
2. Tap **Use a video or photos** and pick a clip you care about. Then **Use your own song**.
3. Write down your phone model, anything that felt off, and whether you wanted to do it again.
4. Read [the path to production](docs/production.md). It is the plan, with what each step costs
   and what would make us stop.

Everything you make stays in your own browser. To send someone a reel, tap **Save this reel** and
share the file.

## What is real and what is not

| | |
|---|---|
| Studio website | **Real.** Live, with tests. Not yet tried on a range of real phones |
| Reel file the book will play | **Real.** The website writes it and the book's code reads it |
| Book software | **Written and it compiles.** Never run on a board |
| The book itself | **Does not exist yet.** There is a parts list and a plan |

## Decided so far, and why

Reopen any of these with a reason. Write the new reason down here.

- **Window pages first, e-paper pages later.** 24 bendable e-paper pages cost about $335 in displays.
  Real pages with the middle cut out, falling over one $26 colour screen, test the feeling for
  about $65. [Details](docs/hardware.md)
- **24 pages, but up to 72 pictures.** The pages fall over one screen, so each can play several
  pictures. That is smoother and longer without a thicker book. A flick still lasts about two seconds.
- **Songs play at their own speed; sound effects bend with your thumb.** Bending a wedding song
  spoils it.
- **Customers' videos and songs are never uploaded.** They go from phone to book. Fewer privacy
  worries, and no servers to run.

## We need to decide

1. **Who is it for first?** The plan recommends weddings and family keepsakes, for adults.
   Related: do we lead with **ready-made animations** or **people's own videos**? Presets always look
   good and need no effort. Own videos are why someone would pay more. Our first tester leaned to presets,
   but was seeing a bug at the time.
2. **Who are the first ten testers,** and who asks them?
3. **Who builds the gate 1 test rig,** and who pays for the parts?
4. **Do we protect the idea?** The repo and site are public, so a clock may be running. See the patent
   line in [the checklist](docs/production.md#gate-4-checklist-before-anyone-pays).
5. **What do we each own?** Nothing is written down about shares, roles or money. Do that before
   anyone spends much.
6. **What is it called?** "Riffle" is a placeholder.

## Good first jobs

| No code | With Claude |
|---|---|
| Run gate 0: watch ten people use the link, say nothing, write down what they do | Fix whatever your phone test turned up |
| Ask three recently married couples what they would pay | Let people move and zoom the crop on upright videos |
| Buy a $35 printed flipbook and a video book, and use both | Add a preset reel: a birthday, a baby, a dog |
| Order the gate 1 parts from [hardware.md](docs/hardware.md) | Run the browser test on every push |

## Working with your Claude

**Claude Code** (desktop, terminal or [the web](https://claude.ai/code)): connect this repo or clone
it, and start there. It reads [CLAUDE.md](CLAUDE.md) by itself, which holds the commands and rules.

**Claude in an ordinary chat:** give it the link to this repo, or attach this file and
`docs/production.md`.

Paste this to begin:

> I'm joining the Riffle project: https://github.com/charles-asrg/riffle
> Read HANDOFF.md, CLAUDE.md and docs/production.md. Then tell me in plain words where the project
> stands, which gate we are at, and the three most useful things I could do this week. Ask me what I
> am good at and how much time I have before you suggest work. Don't change anything yet.

Then, for example:

> I tested on an iPhone and this happened: ... Find the cause, fix it on a new branch, run the tests,
> and open a pull request that explains the change in plain words.

### Two people, two Claudes, one repo

- **Pushing to `main` changes the live website within minutes.** Work on a branch and open a pull
  request. The other person looks before it goes in.
- You need to be [invited as a collaborator](https://github.com/charles-asrg/riffle/settings/access)
  to push a branch. Without that, fork the repo and open the pull request from your fork.
- Your Claudes cannot see each other's chats. If something matters, put it in the repo: results in
  the table at the end of `docs/production.md`, decisions in the list above.
- **The repo is public.** No customer photos, private names, supplier quotes or passwords.
