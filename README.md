# Currently reading

A small personal website that shows the books, manhwa and comics I'm reading right now. A private admin page lets me add entries and move them between **reading now**, **on hold** and **finished** without touching the code.

## How it works

```
Visitor  ──▶  public/index.html  ──▶  /api/books   (read-only, cached 10s)
                                          │
Me (phone or laptop)                      ▼
   public/admin.html  ──▶  /api/admin  ──▶  Upstash Redis (serverless database)
        (password header)   │
                            └─ checks the password, rate-limits guesses,
                               validates every field, then reads/writes
```

- **`/api/books`**: public and read-only. Returns only the fields the page needs.
- **`/api/admin`**: every action (add, move, set date, delete) requires the admin password. Nothing can be changed without it.
- **`/api/cover`**: serves uploaded cover images with long-lived caching.

## Stack

- Plain HTML, CSS and JavaScript for both pages (no framework)
- Node.js serverless functions on Vercel
- Upstash Redis (free tier) for storage
- Deployed from GitHub; every push to `main` redeploys

## Security decisions

- **Password stays server-side.** It is an environment variable on Vercel, never in the repo or in page code. It is compared using a constant-time check on hashed values.
- **Guess limiting.** After 8 wrong attempts from one IP address, the admin API refuses further attempts for 15 minutes.
- **Public and private are separate.** The public endpoint is read-only and exposes only title, author, type, status, dates and cover.
- **Input validation on the server.** Text is length-limited and stripped of control characters, types and statuses come from fixed lists, dates must look like `2022` or `2022-05`, cover links must be `https://`, and uploaded images are size-checked and restricted to JPEG, PNG or WebP data.
- **No injected HTML.** Pages build content with `textContent`, so entries cannot inject markup or scripts.
- **Response headers.** A Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff` and a strict referrer policy are set in `vercel.json`.
- **Cost protection.** Public reads are cached for 10 seconds, so traffic spikes do not exhaust the free database allowance.

## Other design decisions

- Cover photos are resized to at most 400px in the browser before upload, which keeps them small and fast.
- Finish dates are optional and can be a year only, because books I finished years ago are logged later.
- Moving an item out of "finished" clears its date, so stale dates never show.
- The public background blurs the covers of what I'm reading and crossfades between them. It respects the "reduce motion" setting.

## Limitations

- One admin user, authenticated by a single shared password rather than accounts.
- The password is sent with each admin request over HTTPS and held in `sessionStorage` while the tab is open.
- The Content-Security-Policy allows inline scripts because each page is a single file. A stricter policy would move scripts into separate files.
- No editing of existing entries; to fix a typo I delete and re-add.
- Free-tier limits apply (Upstash: 500,000 commands per month).

## Setting up your own copy

1. Fork this repo and import it into Vercel.
2. In Vercel, add an Upstash for Redis database to the project. This sets the database environment variables for you.
3. Add an `ADMIN_PASSWORD` environment variable (12 or more characters).
4. Redeploy, then open `/admin`.
