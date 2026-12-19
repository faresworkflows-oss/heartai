import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { SignInModal } from "./src/components/SignInModal";
import { SetPasswordModal } from "./src/components/SetPasswordModal";
import { authEnabled, fetchBalance, supabase } from "./src/lib/supabase";
import { paymentsEnabled, startCheckout } from "./src/lib/payments";
import { generateSantaVideo } from "./src/services/hygen";
import type { Behaviour, CreditPackage, VideoItem } from "./src/types";

const santaDemoVideo = "/videos/santa.mp4";
const goodDemoVideo = import.meta.env.VITE_SANTA_GOOD_VIDEO_URL || santaDemoVideo;
const naughtyDemoVideo = import.meta.env.VITE_SANTA_NAUGHTY_VIDEO_URL || santaDemoVideo;

const initialVideos: VideoItem[] = [
  {
    id: "emma",
    childName: "Emma",
    behaviour: "good",
    message: "Ho ho ho, Emma! I've seen how kind you've been all year.",
    createdAt: "Today",
    duration: "0:42",
    videoUrl: goodDemoVideo,
  },
  {
    id: "leo",
    childName: "Leo",
    behaviour: "naughty",
    message: "Hello Leo! Santa has a little reminder for you.",
    createdAt: "December 3",
    duration: "0:38",
    videoUrl: naughtyDemoVideo,
  },
];

const packages: CreditPackage[] = [
  { id: "one", title: "A little magic", credits: 1, price: "$4.99" },
  { id: "three", title: "Santa's favorite", credits: 3, price: "$11.99", featured: true },
  { id: "five", title: "Workshop bundle", credits: 5, price: "$17.99" },
];

function makeScript(name: string, behaviour: Behaviour) {
  const child = name.trim() || "little one";
  if (behaviour === "good") {
    return `Ho ho ho, ${child}! Santa has been watching, and I am so proud of how kind, helpful, and brave you've been this year. Keep that wonderful spirit shining, and get ready for a magical Christmas!`;
  }
  return `Hello ${child}! Santa has a little note for you. You've had some tricky moments this year, but I know there's a wonderful, kind child inside you. Let's make a fresh start, help others, and make the last days before Christmas sparkle!`;
}

function SantaScene({
  compact = false,
  videoUrl,
  muted = true,
  onToggleSound,
}: {
  compact?: boolean;
  videoUrl?: string;
  muted?: boolean;
  onToggleSound?: () => void;
}) {
  return (
    <div className={`santa-scene${compact ? " santa-scene--compact" : ""}${videoUrl ? " has-video" : ""}`}>
      {videoUrl && <video className="scene-video" src={videoUrl} muted={muted} loop autoPlay playsInline aria-label="Santa video preview" />}
      {!videoUrl && (
        <>
          <span className="scene-snow scene-snow--one" />
          <span className="scene-snow scene-snow--two" />
          <span className="scene-snow scene-snow--three" />
          <span className="scene-moon" aria-hidden="true">✦</span>
        </>
      )}
      <div className="santa-portrait" aria-label="Santa Claus">
        <span role="img" aria-label="Santa">🎅</span>
      </div>
      {!videoUrl && <div className="santa-live"><span /> Santa Claus</div>}
      {!compact && !videoUrl && <div className="scene-caption">A message straight from the North Pole</div>}
      {videoUrl && (
        <div className={`video-santa-badge${onToggleSound ? " video-santa-badge--with-controls video-santa-badge--live" : ""}`}>
          {onToggleSound ? (
            <><span className="video-live-dot" aria-hidden="true" /><strong>LIVE FROM THE NORTH POLE</strong></>
          ) : (
            <><span aria-hidden="true">🎅</span><strong>Santa Claus</strong></>
          )}
        </div>
      )}
      {videoUrl && onToggleSound && (
        <div className="preview-call-controls" role="group" aria-label="Call-style preview controls">
          <span className="preview-call-control" aria-hidden="true"><CallIcon name="mic" slashed /></span>
          <span className="preview-call-control" aria-hidden="true"><CallIcon name="video" slashed /></span>
          <button
            className="preview-call-control"
            onClick={onToggleSound}
            aria-label={muted ? "Turn preview sound on" : "Turn preview sound off"}
            aria-pressed={!muted}
          >
            <CallIcon name="speaker" slashed={muted} />
          </button>
          <span className="preview-call-control preview-call-control--end" aria-hidden="true"><CallIcon name="hangup" /></span>
        </div>
      )}
    </div>
  );
}

function CallIcon({ name, slashed = false }: { name: "mic" | "video" | "speaker" | "hangup"; slashed?: boolean }) {
  const paths = {
    mic: <><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 18v3m-4 0h8" /></>,
    video: <><rect x="3" y="6" width="13" height="12" rx="2.5" /><path d="m16 10 5-3v10l-5-3z" /></>,
    speaker: <><path d="M3 10v4h4l5 4V6l-5 4z" /><path d="M16 9a5 5 0 0 1 0 6m2.5-8.5a8.5 8.5 0 0 1 0 11" /></>,
    hangup: <path d="M3.3 14.1a14 14 0 0 1 17.4 0l-2.2 3.2a1.5 1.5 0 0 1-1.9.5l-2.2-1.1a1.5 1.5 0 0 1-.8-1.3v-.8a9.5 9.5 0 0 0-3.2 0v.8a1.5 1.5 0 0 1-.8 1.3l-2.2 1.1a1.5 1.5 0 0 1-1.9-.5z" />,
  };

  return (
    <svg className="call-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
      {slashed && <path d="m4 4 16 16" className="call-icon-slash" />}
    </svg>
  );
}

function playCallRingtone(context: AudioContext) {
  const startAt = context.currentTime;
  [0, 0.3].forEach((offset) => {
    [659.25, 830.61].forEach((frequency) => {
      const start = startAt + offset;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.025, start + 0.025);
      gain.gain.setValueAtTime(0.025, start + 0.19);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.25);
    });
  });
}

function App() {
  const [tab, setTab] = useState<"create" | "library">("create");
  const [childName, setChildName] = useState("");
  const [behaviour, setBehaviour] = useState<Behaviour>("good");
  const [message, setMessage] = useState(makeScript("", "good"));
  // Demo mode (no Supabase keys): 3 local credits. With auth: balance comes from the database.
  const [credits, setCredits] = useState(authEnabled ? 0 : 3);
  const [session, setSession] = useState<Session | null>(null);
  const [signInReason, setSignInReason] = useState<string | null>(null);
  const [recoveringPassword, setRecoveringPassword] = useState(false);
  const [videos, setVideos] = useState(initialVideos);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [incomingVideo, setIncomingVideo] = useState<VideoItem | null>(null);
  const [showCredits, setShowCredits] = useState(false);
  const [checkoutPackId, setCheckoutPackId] = useState<string | null>(null);
  const [awaitingCredits, setAwaitingCredits] = useState(
    () => new URLSearchParams(window.location.search).get("checkout") === "success",
  );
  const [toast, setToast] = useState("");
  const [previewMuted, setPreviewMuted] = useState(true);
  const [callSpeakerMuted, setCallSpeakerMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [isRequestingMedia, setIsRequestingMedia] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [ringtoneMuted, setRingtoneMuted] = useState(false);
  const [ringtoneUnavailable, setRingtoneUnavailable] = useState(false);
  const cameraPreviewRef = useRef<HTMLVideoElement>(null);
  const wasInCallRef = useRef(false);
  const ringtoneContextRef = useRef<AudioContext | null>(null);
  const ringtoneTimerRef = useRef<number | null>(null);

  function getRingtoneContext() {
    if (!window.AudioContext) {
      setRingtoneUnavailable(true);
      return null;
    }
    if (!ringtoneContextRef.current || ringtoneContextRef.current.state === "closed") {
      try {
        ringtoneContextRef.current = new window.AudioContext();
      } catch {
        setRingtoneUnavailable(true);
        return null;
      }
    }
    return ringtoneContextRef.current;
  }

  function prepareRingtoneAudio() {
    const context = getRingtoneContext();
    if (!context) return;
    void context.resume()
      .then(() => setRingtoneUnavailable(false))
      .catch(() => setRingtoneUnavailable(true));
  }

  function closeRingtoneAudio() {
    const context = ringtoneContextRef.current;
    ringtoneContextRef.current = null;
    if (context && context.state !== "closed") {
      void context.close().catch(() => setRingtoneUnavailable(true));
    }
  }

  const refreshBalance = useCallback(async () => {
    if (!authEnabled) return;
    try {
      setCredits(await fetchBalance());
    } catch {
      setToast("We couldn't load your credits. Please refresh the page.");
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === "PASSWORD_RECOVERY") {
        setSignInReason(null);
        setRecoveringPassword(true);
      } else if (event === "SIGNED_IN") {
        setSignInReason(null);
        setToast("You're signed in. Welcome to the workshop!");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) void refreshBalance();
    else if (authEnabled) setCredits(0);
  }, [session, refreshBalance]);

  // Pressing Back on Square's page restores this page from cache: re-enable the pack buttons.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setCheckoutPackId(null);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // Back from Square checkout: clean the URL and re-check the balance while the webhook lands.
  useEffect(() => {
    if (!awaitingCredits) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("checkout")) {
      url.searchParams.delete("checkout");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      setToast("Thank you! Your payment went through, and your credits are on their way.");
    }
    if (!session) return;
    let checks = 0;
    const timer = window.setInterval(() => {
      checks += 1;
      void refreshBalance();
      if (checks >= 8) {
        window.clearInterval(timer);
        setAwaitingCredits(false);
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [awaitingCredits, session, refreshBalance]);

  /** Returns true when the visitor may continue; otherwise opens the sign-in window. */
  function requireSignIn(reason: string) {
    if (!authEnabled || session) return true;
    setSignInReason(reason);
    return false;
  }

  async function signOut() {
    await supabase?.auth.signOut();
    setTab("create");
    setToast("You're signed out.");
  }

  function openLibrary() {
    if (!requireSignIn("Sign in to see the Santa videos saved to your account.")) return;
    setTab("library");
  }

  function openCredits() {
    if (!requireSignIn("Sign in to see and top up your credits.")) return;
    setShowCredits(true);
  }

  function openSantaCall(video: VideoItem) {
    setRingtoneUnavailable(false);
    prepareRingtoneAudio();
    setIncomingVideo(video);
  }

  useEffect(() => {
    if (cameraPreviewRef.current) {
      cameraPreviewRef.current.srcObject = mediaStream;
    }
  }, [mediaStream, activeVideo]);

  useEffect(() => {
    if (!incomingVideo || ringtoneMuted || isRequestingMedia) return;
    const context = getRingtoneContext();
    if (!context) return;
    let cancelled = false;
    const ring = () => {
      if (!cancelled && context.state === "running") playCallRingtone(context);
    };
    void context.resume().then(() => {
      if (cancelled) return;
      setRingtoneUnavailable(false);
      ring();
      ringtoneTimerRef.current = window.setInterval(ring, 2200);
    }).catch(() => {
      if (!cancelled) setRingtoneUnavailable(true);
    });
    return () => {
      cancelled = true;
      if (ringtoneTimerRef.current !== null) {
        window.clearInterval(ringtoneTimerRef.current);
        ringtoneTimerRef.current = null;
      }
    };
  }, [incomingVideo, isRequestingMedia, ringtoneMuted]);

  useEffect(() => {
    if (incomingVideo) return;
    closeRingtoneAudio();
  }, [incomingVideo]);

  useEffect(() => {
    if (wasInCallRef.current && !activeVideo) {
      mediaStream?.getTracks().forEach((track) => track.stop());
      setMediaStream(null);
      setCameraOff(false);
      setMicMuted(false);
      setMediaError("");
    }
    wasInCallRef.current = Boolean(activeVideo);
  }, [activeVideo, mediaStream]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setActiveVideo(null);
        setIncomingVideo(null);
        setShowCredits(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function updateName(name: string) {
    if (message === makeScript(childName, behaviour)) {
      setMessage(makeScript(name, behaviour));
    }
    setChildName(name);
  }

  function updateBehaviour(next: Behaviour) {
    if (message === makeScript(childName, behaviour)) {
      setMessage(makeScript(childName, next));
    }
    setBehaviour(next);
  }

  async function handleGenerate() {
    const name = childName.trim();
    if (!name) {
      setToast("Add your child's name first, then Santa can write to them.");
      document.getElementById("child-name")?.focus();
      return;
    }
    if (!message.trim()) {
      setToast("Add a little message for Santa to say.");
      return;
    }
    if (!requireSignIn("Sign in so we can save this Santa video to your account.")) return;
    if (credits < 1) {
      setShowCredits(true);
      setToast("You're out of credits. Choose a package to keep the magic going.");
      return;
    }

    setRingtoneUnavailable(false);
    prepareRingtoneAudio();
    setIsGenerating(true);
    try {
      const videoUrl = await generateSantaVideo({ childName: name, behaviour, script: message });
      const video: VideoItem = {
        id: `${Date.now()}`,
        childName: name,
        behaviour,
        message: message.trim(),
        createdAt: "Just now",
        duration: "0:45",
        videoUrl,
      };
      setVideos((current) => [video, ...current]);
      // With auth, credits are only spent on the server (backend step); demo mode spends locally.
      if (!authEnabled) setCredits((current) => current - 1);
      setMediaError("");
      setIncomingVideo(video);
    } catch (error) {
      closeRingtoneAudio();
      setToast(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  }

  async function buyPackage(pack: CreditPackage) {
    if (authEnabled) {
      if (!paymentsEnabled) {
        setShowCredits(false);
        setToast("Secure checkout is coming very soon. Thanks for your patience!");
        return;
      }
      if (checkoutPackId) return;
      setCheckoutPackId(pack.id);
      try {
        // Credits are added only by Square's signed webhook, never by the browser.
        window.location.assign(await startCheckout(pack.id));
      } catch (error) {
        setCheckoutPackId(null);
        setToast(error instanceof Error ? error.message : "Checkout is unavailable right now. Please try again.");
      }
      return;
    }
    setCredits((current) => current + pack.credits);
    setShowCredits(false);
    setToast(`${pack.credits} credit${pack.credits === 1 ? "" : "s"} added. (Demo checkout)`);
  }

  function declineSantaCall() {
    setIncomingVideo(null);
    setToast("Call declined. This video is still saved in your library.");
  }

  function toggleRingtone() {
    if (ringtoneUnavailable) {
      setRingtoneMuted(false);
      prepareRingtoneAudio();
      return;
    }
    setRingtoneMuted((muted) => !muted);
  }

  async function enableCameraAndMic(): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaError("Camera and microphone access requires a secure connection, such as HTTPS or localhost.");
      return false;
    }

    setIsRequestingMedia(true);
    setMediaError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: true,
      });
      setMediaStream((previous) => {
        previous?.getTracks().forEach((track) => track.stop());
        return stream;
      });
      setCameraOff(false);
      setMicMuted(false);
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        setMediaError("Camera or microphone permission was denied. Allow access in your browser settings, then try again.");
      } else if (error instanceof DOMException && error.name === "NotFoundError") {
        setMediaError("No camera or microphone was found on this device.");
      } else if (error instanceof DOMException && error.name === "NotReadableError") {
        setMediaError("Your camera or microphone is being used by another app. Close it and try again.");
      } else {
        setMediaError("We couldn't start the camera and microphone. Check your device permissions and try again.");
      }
      return false;
    } finally {
      setIsRequestingMedia(false);
    }
  }

  async function answerSantaCall() {
    if (!incomingVideo || isRequestingMedia) return;
    if (!await enableCameraAndMic()) return;
    setActiveVideo(incomingVideo);
    setIncomingVideo(null);
  }

  function watchWithoutCamera() {
    if (!incomingVideo) return;
    setMediaError("");
    setActiveVideo(incomingVideo);
    setIncomingVideo(null);
  }

  function toggleCamera() {
    const nextCameraOff = !cameraOff;
    mediaStream?.getVideoTracks().forEach((track) => {
      track.enabled = !nextCameraOff;
    });
    setCameraOff(nextCameraOff);
  }

  function toggleMic() {
    const nextMicMuted = !micMuted;
    mediaStream?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMicMuted;
    });
    setMicMuted(nextMicMuted);
  }

  function toggleSpeaker() {
    setCallSpeakerMuted((value) => !value);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setTab("create"); }} aria-label="Northstar home">
          <span className="brand-mark" aria-hidden="true">✳</span>
          <span className="brand-copy">
            <span className="brand-name">northstar</span>
            <span className="brand-tagline">SANTA MESSAGE STUDIO</span>
          </span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={`nav-link${tab === "create" ? " is-active" : ""}`} onClick={() => setTab("create")}>Create a video</button>
          <button className={`nav-link${tab === "library" ? " is-active" : ""}`} onClick={openLibrary}>My video library</button>
        </nav>
        <div className="topbar-actions">
          {authEnabled && !session ? (
            <button className="credits-pill signin-pill" onClick={() => setSignInReason("")}>Sign in</button>
          ) : (
            <>
              <button className="credits-pill" onClick={openCredits} aria-label={`${credits} credits available. Manage credits`}>
                <span className="credits-sparkle">✦</span>
                <strong>{credits}</strong>
                <span>credits</span>
                <span className="credits-plus" aria-hidden="true">+</span>
              </button>
              {session && (
                <button
                  className="account-button"
                  onClick={signOut}
                  title={`Signed in as ${session.user.email ?? "you"}. Click to sign out.`}
                  aria-label={`Signed in as ${session.user.email ?? "you"}. Sign out`}
                >
                  {(session.user.email ?? "?").charAt(0).toUpperCase()}
                </button>
              )}
            </>
          )}
        </div>
      </header>

      <main>
        {tab === "create" ? (
          <div className="page-wrap">
            <section className="hero">
              <div className="hero-copy">
                <div className="eyebrow"><span className="eyebrow-star">✦</span> A little Christmas magic</div>
                <h1>Make their Christmas<br /><em>feel like magic.</em></h1>
                <p>A personal message from Santa, made just for your little one. Ready in a few easy steps.</p>
                <div className="hero-proof"><span className="proof-avatars">🎄 🎁 ⭐</span><span>Made for magical little moments</span></div>
              </div>
              <div className="hero-art" aria-label="Santa at the North Pole">
                <div className="hero-art-stars">✦　·　✧<br />·　✦　·</div>
                <div className="hero-art-santa">🎅</div>
                <div className="hero-art-ground" />
                <div className="hero-art-caption"><span className="green-dot" /> Santa is in the workshop</div>
              </div>
            </section>

            <div className="journey">
              <div className="journey-step is-done">
                <span className="journey-number">1</span>
                <span>Little details</span>
              </div>
              <span className="journey-line" />
              <div className={`journey-step${childName ? " is-done" : ""}`}>
                <span className="journey-number">2</span>
                <span>Santa's words</span>
              </div>
              <span className="journey-line" />
              <div className={`journey-step${childName && message ? " is-done" : ""}`}>
                <span className="journey-number">3</span>
                <span>The big surprise</span>
              </div>
            </div>

            <div className="create-grid">
              <div className="form-column">
                <section className="form-card">
                  <div className="section-heading">
                    <span className="section-icon icon-red">01</span>
                    <div><h2>Who's on Santa's list?</h2><p>First, tell us who this special message is for.</p></div>
                  </div>
                  <label className="field-label" htmlFor="child-name">Your child's first name</label>
                  <input
                    id="child-name"
                    className="text-input"
                    value={childName}
                    onChange={(event) => updateName(event.target.value)}
                    placeholder="e.g. Olivia"
                    maxLength={32}
                    autoComplete="off"
                  />
                  <fieldset className="behaviour-fieldset">
                    <legend className="field-label">How's their year been?</legend>
                    <div className="behaviour-options">
                      <button type="button" className={`behaviour-option${behaviour === "good" ? " selected" : ""}`} onClick={() => updateBehaviour("good")} aria-pressed={behaviour === "good"}>
                        <span className="behaviour-emoji">🌟</span><span><strong>On the nice list</strong><small>Kind, helpful & bright</small></span><span className="radio-dot" />
                      </button>
                      <button type="button" className={`behaviour-option${behaviour === "naughty" ? " selected" : ""}`} onClick={() => updateBehaviour("naughty")} aria-pressed={behaviour === "naughty"}>
                        <span className="behaviour-emoji">🧦</span><span><strong>A few mischiefs</strong><small>Room to grow & sparkle</small></span><span className="radio-dot" />
                      </button>
                    </div>
                  </fieldset>
                  <div className="kindness-note"><span aria-hidden="true">💌</span><p>{behaviour === "good" ? "Santa's message will celebrate all the wonderful things they've done." : "Santa's note stays warm and encouraging. Everyone deserves a fresh start."}</p></div>
                </section>

                <section className="form-card script-card">
                  <div className="section-heading">
                    <span className="section-icon icon-gold">02</span>
                    <div><h2>Santa's special message</h2><p>We've written a little something. Make it yours.</p></div>
                  </div>
                  <div className="script-label-row"><label className="field-label" htmlFor="santa-script">Your message to {childName.trim() || "your little one"}</label><span className="character-count">{message.length}/500</span></div>
                  <textarea id="santa-script" className="script-input" value={message} onChange={(event) => setMessage(event.target.value.slice(0, 500))} maxLength={500} rows={6} />
                  <div className="script-tip"><span aria-hidden="true">✧</span> Add a favorite hobby or proud moment to make it extra personal.</div>
                </section>
              </div>

              <aside className="preview-column">
                <section className="preview-card">
                  <div className="preview-topline"><span className="preview-kicker">YOUR PREVIEW</span><span className="preview-quality">HD · PORTRAIT</span></div>
                  <SantaScene
                    videoUrl={behaviour === "good" ? goodDemoVideo : naughtyDemoVideo}
                    muted={previewMuted}
                    onToggleSound={() => setPreviewMuted((value) => !value)}
                  />
                  <div className="preview-message">
                    <div className="preview-message-label"><span className="green-dot" /> A sneak peek</div>
                    <p>“{message || "Santa's words will appear here..."}”</p>
                    <span className="preview-duration">About 45 seconds · Just for {childName.trim() || "them"}</span>
                  </div>
                  <button className="generate-button" onClick={handleGenerate} disabled={isGenerating}>
                    {isGenerating ? <><span className="button-spinner" /> Santa is making magic...</> : <>Create their Santa video <span aria-hidden="true">→</span></>}
                  </button>
                  <div className="credit-footnote"><span aria-hidden="true">✦</span> Uses 1 credit <span className="footnote-divider">·</span> You have {credits}</div>
                </section>
                <div className="privacy-note"><span aria-hidden="true">♧</span><span>A little magic, made with care. Your child's details stay private.</span></div>
              </aside>
            </div>
          </div>
        ) : (
          <div className="page-wrap library-page">
            <div className="library-heading">
              <div><div className="eyebrow"><span className="eyebrow-star">✦</span> Your magical moments</div><h1>Santa's video library</h1><p>All the special messages, ready to watch again.</p></div>
              <button className="secondary-button" onClick={() => setTab("create")}><span aria-hidden="true">＋</span> Make another video</button>
            </div>
            <div className="library-summary"><span><strong>{videos.length}</strong> {videos.length === 1 ? "little memory" : "little memories"}</span><span className="summary-separator" /><span>Saved just for your family</span></div>
            {videos.length ? (
              <div className="video-grid">
                {videos.map((video) => (
                  <article className="video-card" key={video.id}>
                    <button className="video-thumbnail" onClick={() => openSantaCall(video)} aria-label={`Play Santa's message for ${video.childName}`}>
                      <SantaScene compact videoUrl={video.videoUrl} />
                      <span className="thumbnail-play">▶</span>
                      <span className="thumbnail-duration">{video.duration}</span>
                    </button>
                    <div className="video-card-body">
                      <div className="video-date">{video.createdAt} <span>·</span> {video.behaviour === "good" ? "Nice list" : "A fresh start"}</div>
                      <h2>A little note for {video.childName}</h2>
                      <p>{video.message}</p>
                      <button className="replay-link" onClick={() => openSantaCall(video)}>Watch Santa's message <span aria-hidden="true">↗</span></button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-library"><div>🎁</div><h2>Your first bit of magic is waiting</h2><p>Create a Santa message and it will be saved here.</p><button className="generate-button" onClick={() => setTab("create")}>Create a video <span>→</span></button></div>
            )}
          </div>
        )}
      </main>

      <footer className="footer"><span>Made with a little North Pole magic <span aria-hidden="true">✦</span></span><span>For grown-ups making childhood magical</span></footer>

      {incomingVideo && (
        <div className="incoming-call-overlay" role="dialog" aria-modal="true" aria-label="Incoming Santa video call">
          <div className="incoming-call-backdrop" aria-hidden="true" />
          <div className="incoming-call-topbar">
            <span className="incoming-brand"><span>✦</span> NORTHSTAR</span>
            <span className="incoming-call-type">INCOMING VIDEO CALL</span>
            <button
              className="ringtone-toggle"
              onClick={toggleRingtone}
              aria-label={ringtoneUnavailable ? "Enable call ringtone" : ringtoneMuted ? "Turn ringtone on" : "Mute ringtone"}
              aria-pressed={!ringtoneMuted && !ringtoneUnavailable}
            >
              <CallIcon name="speaker" slashed={ringtoneMuted || ringtoneUnavailable} />
              <span>{ringtoneUnavailable ? "Enable sound" : ringtoneMuted ? "Sound off" : "Sound on"}</span>
            </button>
          </div>
          <div className="incoming-call-content">
            <div className="ringing-orbit" aria-hidden="true">
              <span className="ring ring-one" />
              <span className="ring ring-two" />
              <span className="ring ring-three" />
              <span className="incoming-santa-avatar">🎅</span>
            </div>
            <h2>Santa Claus</h2>
            <p className="incoming-subtitle">Calling from the North Pole</p>
            <div className="incoming-recipient"><span className="green-dot" /> A special message for <strong>{incomingVideo.childName}</strong></div>
            <div className="incoming-call-actions">
              <button className="incoming-action decline-action" onClick={declineSantaCall} aria-label="Decline Santa's call" disabled={isRequestingMedia}>
                <span><CallIcon name="hangup" /></span><small>Decline</small>
              </button>
              <button className="incoming-action answer-action" onClick={answerSantaCall} aria-label="Allow camera and microphone, then answer" disabled={isRequestingMedia}>
                <span>{isRequestingMedia ? <i className="button-spinner" /> : <CallIcon name="video" />}</span><small>{isRequestingMedia ? "Allowing..." : "Answer"}</small>
              </button>
            </div>
            <p className="incoming-hint">We'll ask to use your camera and microphone before the video starts.</p>
            {ringtoneUnavailable && <p className="ringtone-note" role="status">Sound is unavailable. Tap the sound control above to try again.</p>}
            {mediaError && (
              <div className="incoming-permission-error" role="alert">
                <p>{mediaError}</p>
                <button onClick={watchWithoutCamera}>Watch without camera</button>
              </div>
            )}
          </div>
        </div>
      )}

      {signInReason !== null && (
        <SignInModal reason={signInReason || undefined} onClose={() => setSignInReason(null)} />
      )}

      {recoveringPassword && (
        <SetPasswordModal
          onDone={() => {
            setRecoveringPassword(false);
            setToast("Your new password is saved. You're signed in.");
          }}
          onClose={() => setRecoveringPassword(false)}
        />
      )}

      {showCredits && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCredits(false); }}>
          <section className="credit-modal" role="dialog" aria-modal="true" aria-labelledby="credits-title">
            <button className="modal-close" onClick={() => setShowCredits(false)} aria-label="Close credit packages">×</button>
            <span className="modal-sparkle">✦</span>
            <div className="eyebrow">KEEP THE MAGIC GOING</div>
            <h2 id="credits-title">A little more Christmas?</h2>
            <p className="modal-intro">Each personal Santa video uses one credit. Pick a package for more moments.</p>
            <div className="package-list">
              {packages.map((pack) => (
                <button className={`package-option${pack.featured ? " package-featured" : ""}`} key={pack.id} onClick={() => void buyPackage(pack)} disabled={checkoutPackId !== null}>
                  {pack.featured && <span className="popular-tag">MOST LOVED</span>}
                  <span className="package-gift" aria-hidden="true">🎁</span>
                  <span className="package-details"><strong>{pack.title}</strong><small>{pack.credits} video credit{pack.credits === 1 ? "" : "s"}</small></span>
                  <span className="package-price"><strong>{pack.price}</strong><small>{checkoutPackId === pack.id ? "Opening…" : "Choose →"}</small></span>
                </button>
              ))}
            </div>
            <p className="demo-checkout">
              {paymentsEnabled
                ? "Secure checkout by Square · Card, Apple Pay & Google Pay"
                : authEnabled
                  ? "Secure checkout is coming very soon"
                  : "Prototype checkout · No payment will be taken"}
            </p>
          </section>
        </div>
      )}

      {activeVideo && (
        <div className="call-overlay">
          <div className="call-topbar">
            <button className="call-back" onClick={() => setActiveVideo(null)}><span aria-hidden="true">←</span> Back to {tab === "library" ? "library" : "your message"}</button>
            <span className="call-live"><span /> SANTA VIDEO CALL</span>
          </div>
          <div className="call-main">
            <div className="call-video-frame">
              {activeVideo.videoUrl && !activeVideo.videoUrl.startsWith("mock-") ? (
                <video className="generated-video" src={activeVideo.videoUrl} autoPlay loop playsInline muted={callSpeakerMuted} aria-label={`Santa's video message for ${activeVideo.childName}`} />
              ) : <SantaScene />}
              <div className="call-header"><span className="call-avatar">🎅</span><div><strong>Santa Claus</strong><small>From the North Pole, with love</small></div></div>
              <div className={`child-camera${cameraOff ? " camera-disabled" : ""}`}>
                {mediaStream && !cameraOff ? (
                  <video ref={cameraPreviewRef} className="camera-live-video" autoPlay playsInline muted aria-label="Your live camera preview" />
                ) : (
                  <span className={cameraOff ? "camera-off-icon" : "child-emoji"}>{cameraOff ? "◉" : "😊"}</span>
                )}
                <span className="camera-name">{cameraOff ? "Camera off" : mediaStream ? "You" : `${activeVideo.childName}'s camera`}</span>
                {!mediaStream && (
                  <button className="camera-permission-button" onClick={enableCameraAndMic} disabled={isRequestingMedia}>
                    {isRequestingMedia ? "Waiting..." : "Allow camera & mic"}
                  </button>
                )}
              </div>
              {mediaError && <div className="media-error" role="alert">{mediaError}</div>}
              <div className="media-consent-note">Camera and mic stay on this device. Nothing is sent or recorded.</div>
              <div className="call-caption"><span>Santa says...</span><p>“{activeVideo.message}”</p></div>
              <div className="call-control-bar" aria-label="Call controls">
                <button className={`call-control${micMuted ? " control-active" : ""}`} onClick={toggleMic} aria-label={micMuted ? "Unmute microphone" : "Mute microphone"} aria-pressed={micMuted} disabled={!mediaStream}><span><CallIcon name="mic" slashed={micMuted} /></span><small>{micMuted ? "Unmute" : "Mute"}</small></button>
                <button className={`call-control${cameraOff ? " control-active" : ""}`} onClick={toggleCamera} aria-label={cameraOff ? "Turn camera on" : "Turn camera off"} aria-pressed={cameraOff} disabled={!mediaStream}><span><CallIcon name="video" slashed={cameraOff} /></span><small>{cameraOff ? "Start video" : "Video"}</small></button>
                <button className={`call-control${callSpeakerMuted ? " control-active" : ""}`} onClick={toggleSpeaker} aria-label={callSpeakerMuted ? "Turn Santa's sound on" : "Mute Santa's sound"} aria-pressed={callSpeakerMuted}><span><CallIcon name="speaker" slashed={callSpeakerMuted} /></span><small>Speaker</small></button>
                <button className="call-control end-call" onClick={() => setActiveVideo(null)} aria-label="End call"><span><CallIcon name="hangup" /></span><small>End</small></button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast" role="status"><span>✦</span>{toast}<button onClick={() => setToast("")} aria-label="Dismiss message">×</button></div>}
    </div>
  );
}

export default App;
