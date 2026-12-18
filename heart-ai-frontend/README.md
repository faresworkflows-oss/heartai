# Northstar — Santa Message Studio

A responsive React + Vite prototype for personalized Santa video messages.

## Run locally

### Prerequisites

- Node.js 18 or newer
- npm (included with Node.js)

### Start the development server

1. Open a terminal in the project directory.
2. Install the dependencies:

   ```bash
   npm install
   ```

3. Start Vite:

   ```bash
   npm run dev
   ```

4. Open the local URL printed by Vite (usually
   `http://localhost:5173`). The terminal remains running while the app is open.

### Optional configuration

To customize the app, copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Edit `.env.local` if needed, then restart the development server. The default
configuration uses mock generation and no environment variables are required.

### Build and preview the production version

Create a production build:

```bash
npm run build
```

Preview the built app locally:

```bash
npm run preview
```

## Prototype features

- Personalized Good/Naughty scripts with an editable message
- Simulated video generation and one-credit-per-video balance
- Sample video library with FaceTime-inspired replay
- Incoming Santa call with ringtone, answer/decline, and camera permission flow
- Mock credit package checkout

Tapping **Answer** on the incoming-call screen requests camera and microphone access
before Santa's video starts. Permission requires HTTPS or localhost. If access is
denied, the user can retry or watch without the camera. This prototype shows the
camera locally; it does not transmit or record the camera or microphone. Ending the
call stops the local media tracks.
The incoming call also plays an original two-tone ringtone when browser audio is
available. Use the speaker control to mute it; if the browser blocks audio, tap the
sound control to retry.

Generation and purchases use local mock behavior by default. To connect generation to
the FastAPI service, set `VITE_API_URL` in a local `.env` file. The app sends
`childName`, `behaviour`, and `script` to `POST /videos`. The endpoint may return an
immediate `{ "videoUrl": "..." }` or `{ "jobId": "..." }`; for a job ID, the app polls
`GET /videos/{jobId}` until it returns a completed video URL or a clear error.

The supplied Santa clip is included at `public/videos/santa.mp4` and used by default
in the preview and both sample library entries. To use different clips, set
`VITE_SANTA_GOOD_VIDEO_URL` and/or `VITE_SANTA_NAUGHTY_VIDEO_URL` in `.env.local`
to paths served from `public/` (for example, `/videos/santa-good.mp4`), then restart
the development server.

Hygen and payment secrets belong in the backend, never in the frontend.
