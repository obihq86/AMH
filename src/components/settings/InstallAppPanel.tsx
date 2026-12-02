
import { useEffect, useState } from "react";
import "./InstallAppPanel.css";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
}

export default function InstallAppPanel() {
  const [installEvent, setInstallEvent] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [installed, setInstalled] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [message, setMessage] = useState("");

  const isIOS =
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" &&
      navigator.maxTouchPoints > 1);

  useEffect(() => {
    const checkInstalled = () => {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean })
          .standalone === true;

      setInstalled(standalone);
    };

    checkInstalled();

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();

      setInstallEvent(
        event as BeforeInstallPromptEvent
      );
    };

    const handleInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
      setShowGuide(false);
      setMessage("অ্যাপ সফলভাবে ইনস্টল হয়েছে!");
    };

    window.addEventListener(
      "beforeinstallprompt",
      handleBeforeInstall
    );

    window.addEventListener(
      "appinstalled",
      handleInstalled
    );

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstall
      );

      window.removeEventListener(
        "appinstalled",
        handleInstalled
      );
    };
  }, []);

  const handleInstall = async () => {
    if (installed) return;

    if (installEvent) {
      try {
        await installEvent.prompt();

        const choice = await installEvent.userChoice;

        if (choice.outcome === "accepted") {
          setMessage("ইনস্টলেশন গ্রহণ করা হয়েছে।");
        } else {
          setMessage("ইনস্টলেশন বাতিল করা হয়েছে।");
        }

        setInstallEvent(null);
      } catch {
        setMessage(
          "ইনস্টলেশন চালু করা যায়নি। আবার চেষ্টা করুন।"
        );
      }

      return;
    }

    setShowGuide((previous) => !previous);
  };

  const toggleGuide = () => {
    setShowGuide((previous) => !previous);
  };

  return (
    <section className="install-glass-panel">

      <div className="install-glass-reflection" />

      <div className="install-glass-orb install-orb-one" />
      <div className="install-glass-orb install-orb-two" />

      <div className="install-panel-content">

        <div className="install-icon-box">
          <div className="install-icon-inner">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="5"
                y="2"
                width="14"
                height="20"
                rx="3"
                stroke="currentColor"
                strokeWidth="1.7"
              />
              <path
                d="M9 6h6M10 18h4"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
              <path
                d="M12 9v6m-3-3 3-3 3 3"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <span className="install-icon-glow" />
        </div>

        <div className="install-panel-info">

          <span className="install-eyebrow">
            APP EXPERIENCE
          </span>

          <h3>মোবাইল অ্যাপ হিসেবে ইনস্টল করুন</h3>

          <p>
            আপনার মোবাইল বা কম্পিউটারে অ্যাপটি
            ইনস্টল করে দ্রুত ব্যবহার করুন।
            বারবার ব্রাউজার খুলতে হবে না।
          </p>

          <div className="install-feature-list">

            <span>
              <span className="install-check">✓</span>
              দ্রুত অ্যাক্সেস
            </span>

            <span>
              <span className="install-check">✓</span>
              Home Screen
            </span>

            <span>
              <span className="install-check">✓</span>
              App Experience
            </span>

          </div>

          <div className="install-actions">

            <button
              className="install-primary-btn"
              onClick={handleInstall}
              disabled={installed}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 3v12m-5-5 5 5 5-5M5 17v3h14v-3"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              {installed
                ? "অ্যাপ ইনস্টল করা আছে"
                : "অ্যাপ ইনস্টল করুন"}

              <span className="install-btn-arrow">›</span>
            </button>

            <button
              className="install-guide-btn"
              onClick={toggleGuide}
            >
              ইনস্টল গাইড
            </button>

          </div>

          {message && (
            <div className="install-status" role="status">
              {message}
            </div>
          )}

          {showGuide && !installed && (
            <div className="install-guide" aria-live="polite">
              <strong>আপনার ডিভাইসে ইনস্টল করার নিয়ম</strong>

              {isIOS ? (
                <p>
                  Safari-তে Share বাটনে চাপ দিন।
                  এরপর Add to Home Screen নির্বাচন করুন।
                  তারপর Add চাপুন।
                </p>
              ) : (
                <p>
                  Chrome-এর Menu (⋮) খুলুন।
                  Install app অথবা Add to Home Screen
                  নির্বাচন করুন। এরপর Install চাপুন।
                </p>
              )}
            </div>
          )}

          <div className="install-secure-note">
            <span className="install-secure-dot" />
            নিরাপদ ও দ্রুত অ্যাক্সেস
          </div>

        </div>
      </div>

      <div className="install-glass-bottom-edge" />

    </section>
  );
}
