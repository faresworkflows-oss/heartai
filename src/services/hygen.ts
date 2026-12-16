import type { Behaviour } from "../types";

type VideoRequest = {
  childName: string;
  behaviour: Behaviour;
  script: string;
};

type VideoCreateResponse = {
  videoUrl?: unknown;
  jobId?: unknown;
};

type VideoJobResponse = {
  status: "queued" | "processing" | "completed" | "failed";
  videoUrl?: string;
  error?: string;
};

const API_URL = import.meta.env.VITE_API_URL;
const DEMO_VIDEO_URLS: Record<Behaviour, string> = {
  good: import.meta.env.VITE_SANTA_GOOD_VIDEO_URL || "/videos/santa.mp4",
  naughty: import.meta.env.VITE_SANTA_NAUGHTY_VIDEO_URL || "/videos/santa.mp4",
};
const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 60;

export async function generateSantaVideo(request: VideoRequest): Promise<string> {
  if (!API_URL) {
    await new Promise((resolve) => window.setTimeout(resolve, 1800));
    return DEMO_VIDEO_URLS[request.behaviour];
  }

  const baseUrl = API_URL.replace(/\/+$/, "");
  const response = await fetch(`${baseUrl}/videos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    throw new Error(await readError(response, "Santa's workshop couldn't create the video."));
  }

  const result = (await response.json()) as VideoCreateResponse;
  if (typeof result.videoUrl === "string" && result.videoUrl.length > 0) {
    return result.videoUrl;
  }
  if (typeof result.jobId !== "string" || !result.jobId) {
    throw new Error("The video service returned neither a video URL nor a job ID.");
  }

  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt += 1) {
    await new Promise((resolve) => window.setTimeout(resolve, POLL_INTERVAL_MS));
    const statusResponse = await fetch(`${baseUrl}/videos/${encodeURIComponent(result.jobId)}`);
    if (!statusResponse.ok) {
      throw new Error(await readError(statusResponse, "Santa's video status could not be checked."));
    }

    const job = (await statusResponse.json()) as VideoJobResponse;
    if (job.status === "failed") {
      throw new Error(job.error || "Santa's workshop couldn't finish the video. Please try again.");
    }
    if (job.status === "completed") {
      if (!job.videoUrl) {
        throw new Error("The completed video is missing its playback URL.");
      }
      return job.videoUrl;
    }
    if (job.status !== "queued" && job.status !== "processing") {
      throw new Error("The video service returned an unknown job status.");
    }
  }

  throw new Error("Santa's video is taking longer than expected. Please check your library shortly.");
}

async function readError(response: Response, fallback: string) {
  const details = await response.text();
  return details || fallback;
}
